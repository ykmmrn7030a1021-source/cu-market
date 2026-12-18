// 銅相場データの計算（GitHub Actions で動かす取得スクリプトの中身）
// MetalCharts の /v1/prices（COMEX 銅 HG）を円/kg に直し、履歴と前日比をまとめます。

/** 各単位 1 つあたりの kg */
export const KG_PER_UNIT = {
  lb: 0.45359237,
  toz: 0.0311034768,
  oz: 0.0311034768,
  g: 0.001,
  kg: 1,
  mt: 1000,
  tola: 0.0116638038,
};

export const HISTORY_MAX = 600; // 2時間おきで約3か月分
export const MONTHLY_LIMIT = 200; // MetalCharts 無料枠（月）
export const MONTHLY_BUDGET = 185; // 手動実行の余裕を残して、自動取得はここで止める
export const PACE_MARGIN = 12; // 経過日数に応じた配分に上乗せする回数
export const ATTRIBUTION = 'Metal prices by MetalCharts (https://metalcharts.org)';

const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

/** UTC の年月（MetalCharts の無料枠は毎月1日 00:00 UTC にリセット） */
export function utcMonth(date) {
  return date.toISOString().slice(0, 7);
}

/** ISO 日時を日本時間の日付（YYYY-MM-DD）に */
export function jstDate(iso) {
  const t = new Date(iso).getTime() + 9 * 3600 * 1000;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * /v1/prices?symbols=HG&currency=JPY の応答から、必要な値を取り出す。
 * 応答の形がおかしいときは例外を投げる（壊れたデータを書き込まないため）。
 */
export function parseQuote(resp) {
  if (!resp || resp.success === false) {
    throw new Error(`APIがエラーを返しました: ${JSON.stringify(resp?.error ?? resp).slice(0, 200)}`);
  }
  const hg = resp.data?.HG;
  if (!hg || typeof hg.price !== 'number' || !(hg.price > 0)) {
    throw new Error('銅（HG）の価格が応答に含まれていません');
  }
  const currency = hg.currency ?? resp.currency;
  if (currency !== 'JPY') throw new Error(`想定外の通貨です: ${currency}`);
  const rate = resp.fx?.rate;
  if (typeof rate !== 'number' || !(rate > 50 && rate < 500)) {
    throw new Error(`為替レートが不正です: ${rate}`);
  }
  const unit = String(hg.unit ?? 'lb').toLowerCase();
  const kgPer = KG_PER_UNIT[unit];
  if (!kgPer) throw new Error(`想定外の単位です: ${hg.unit}`);

  const jpyPerKg = hg.price / kgPer;
  const usdPerLb = (hg.price / rate / kgPer) * KG_PER_UNIT.lb;
  if (!(jpyPerKg > 100 && jpyPerKg < 10000)) {
    throw new Error(`円/kg が想定範囲外です: ${jpyPerKg}`);
  }

  const at = hg.timestamp ?? resp.timestamp;
  if (!at || Number.isNaN(new Date(at).getTime())) throw new Error('価格の時刻がありません');

  return {
    at: new Date(at).toISOString(),
    jpyPerKg: round(jpyPerKg, 1),
    usdPerLb: round(usdPerLb, 4),
    usdJpy: round(rate, 2),
    fxDate: resp.fx?.date ?? null,
    exchange: hg.exchange ?? 'COMEX',
    stale: Boolean(hg.stale || resp.isStale),
  };
}

/** 前日（日本時間で前の日付）の最後の値 */
export function findPrevClose(history) {
  if (!history.length) return null;
  const today = jstDate(history[0].at);
  const p = history.find((h) => jstDate(h.at) < today);
  return p ? { at: p.at, jpyPerKg: p.jpyPerKg } : null;
}

/**
 * 前回のデータに新しい値を加える。
 * 市場が閉まっていて価格の時刻が前回と同じときは、行を増やさず差し替える（為替だけ変わることがあるため）。
 */
export function merge(prev, quote, now) {
  const point = { at: quote.at, jpyPerKg: quote.jpyPerKg, usdPerLb: quote.usdPerLb, usdJpy: quote.usdJpy };
  let history = Array.isArray(prev?.history) ? prev.history.filter((h) => h && h.at) : [];
  if (history[0]?.at === point.at) {
    history = [point, ...history.slice(1)];
  } else {
    history = [point, ...history.filter((h) => h.at !== point.at)];
  }
  history.sort((a, b) => (a.at < b.at ? 1 : -1));
  history = history.slice(0, HISTORY_MAX);

  const prevClose = findPrevClose(history);
  const latest = {
    ...quote,
    change: prevClose ? round(quote.jpyPerKg - prevClose.jpyPerKg, 1) : null,
    changePct: prevClose ? round(((quote.jpyPerKg - prevClose.jpyPerKg) / prevClose.jpyPerKg) * 100, 2) : null,
    prevClose,
  };

  return {
    version: 1,
    updatedAt: now.toISOString(),
    latest,
    history,
    usage: prev?.usage ?? { month: utcMonth(now), calls: 0, limit: MONTHLY_LIMIT },
    jx: prev?.jx ?? null,
    attribution: ATTRIBUTION,
  };
}

/** 今月の呼び出し回数（月が変わっていたら 0 から） */
export function currentUsage(prev, now) {
  const month = utcMonth(now);
  const u = prev?.usage;
  return u && u.month === month ? { month, calls: u.calls ?? 0, limit: MONTHLY_LIMIT } : { month, calls: 0, limit: MONTHLY_LIMIT };
}

/**
 * 自動取得してよいか。
 * 月の上限（185回）を、その月の経過日数に応じて少しずつ使う（月末に枠が尽きないようにするため）。
 * 手動実行（force）は無料枠（200回）いっぱいまで使える。
 */
export function canCall(usage, force = false, now = new Date()) {
  if (force) return usage.calls < MONTHLY_LIMIT;
  return usage.calls < allowedSoFar(now);
}

/** その時点までに使ってよい回数（月初でも少し余裕を持たせる） */
export function allowedSoFar(now) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const start = Date.UTC(y, m, 1);
  const end = Date.UTC(y, m + 1, 1);
  const elapsed = (now.getTime() - start) / (end - start);
  return Math.min(MONTHLY_BUDGET, Math.ceil(MONTHLY_BUDGET * elapsed) + PACE_MARGIN);
}
