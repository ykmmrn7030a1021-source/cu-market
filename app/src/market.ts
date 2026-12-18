// 銅相場データ（GitHub に置いた data/cu.json）の取得と表示用の整形

import { DATA_URL } from './config';

export type Point = {
  at: string; // ISO 日時（価格の時刻）
  jpyPerKg: number;
  usdPerLb: number;
  usdJpy: number;
};

export type Latest = Point & {
  fxDate: string | null; // 為替（ECB 参考レート）の日付
  exchange: string;
  stale: boolean;
  change: number | null; // 前日比（円/kg）
  changePct: number | null;
  prevClose: { at: string; jpyPerKg: number } | null;
};

/** JX金属の銅建値（円/トン） */
export type JxRevision = { date: string /* YYYY-MM-DD */; price: number };

export type Jx = JxRevision & {
  change: number | null; // 前回改定比（円/トン）
  prevDate: string | null;
  fetchedAt: string;
  revisions: JxRevision[]; // 新しい順
};

export type MarketData = {
  version: number;
  updatedAt: string | null; // サーバーが取得した時刻
  latest: Latest | null;
  history: Point[]; // 新しい順
  attribution?: string;
  /** JX金属の銅建値（まだ取得していなければ null） */
  jx: Jx | null;
  /** スマホで読み込んだ時刻 */
  fetchedAt: string;
};

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isPoint(p: any): p is Point {
  return p && typeof p.at === 'string' && isNum(p.jpyPerKg) && isNum(p.usdPerLb) && isNum(p.usdJpy);
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isRevision = (r: any): r is JxRevision => r && isDate(r.date) && isNum(r.price) && r.price > 0;

function parseJx(raw: unknown): Jx | null {
  if (!isRevision(raw)) return null;
  const j: any = raw;
  const revisions = Array.isArray(j.revisions) ? j.revisions.filter(isRevision) : [];
  revisions.sort((a: JxRevision, b: JxRevision) => (a.date < b.date ? 1 : -1));
  return {
    date: j.date,
    price: j.price,
    change: isNum(j.change) ? j.change : null,
    prevDate: isDate(j.prevDate) ? j.prevDate : null,
    fetchedAt: typeof j.fetchedAt === 'string' ? j.fetchedAt : '',
    revisions,
  };
}

/** 受け取った JSON を確かめて、表示に使える形にする */
export function parseMarket(json: any, fetchedAt = new Date()): MarketData {
  if (!json || typeof json !== 'object' || json.version !== 1) {
    throw new Error('データの形式が違います');
  }
  const history = Array.isArray(json.history) ? json.history.filter(isPoint) : [];
  history.sort((a: Point, b: Point) => (a.at < b.at ? 1 : -1));
  const latest = isPoint(json.latest) ? (json.latest as Latest) : null;
  return {
    version: 1,
    updatedAt: typeof json.updatedAt === 'string' ? json.updatedAt : null,
    latest: latest
      ? {
          ...latest,
          fxDate: latest.fxDate ?? null,
          exchange: latest.exchange ?? 'COMEX',
          stale: Boolean(latest.stale),
          change: isNum(latest.change) ? latest.change : null,
          changePct: isNum(latest.changePct) ? latest.changePct : null,
          prevClose: latest.prevClose && isNum(latest.prevClose.jpyPerKg) ? latest.prevClose : null,
        }
      : null,
    history,
    attribution: json.attribution,
    jx: parseJx(json.jx),
    fetchedAt: fetchedAt.toISOString(),
  };
}

export async function fetchMarket(url = DATA_URL): Promise<MarketData> {
  if (url.includes('YOUR_GITHUB_USER')) {
    throw new Error('データの置き場所が未設定です（README の手順4）');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    // GitHub 側のキャッシュを避けるため、時刻を付けて読みに行く
    const res = await fetch(`${url}?t=${Math.floor(Date.now() / 60000)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseMarket(await res.json());
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('通信がタイムアウトしました');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ---- 表示用 ----

const nf0 = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 1,537.7 */
export const fmtKg = (v: number) => nf1.format(v);
/** 1,537,700（円/トン） */
export const fmtTon = (jpyPerKg: number) => nf0.format(Math.round(jpyPerKg * 1000 / 100) * 100);
export const fmtUsd = (v: number) => v.toFixed(4);
export const fmtFx = (v: number) => v.toFixed(2);

/** ▲17.7（+1.16%）／▼…／±0 */
export function fmtChange(change: number | null, pct?: number | null): string {
  if (change === null) return '前日比 —';
  if (change === 0) return '前日比 ±0';
  const body = `${change > 0 ? '▲' : '▼'}${nf1.format(Math.abs(change))}`;
  const p = pct === null || pct === undefined ? '' : `（${pct > 0 ? '+' : ''}${pct.toFixed(2)}%）`;
  return `前日比 ${body}${p}`;
}

function jstParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return {
    y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
    hh: d.getUTCHours(), mm: d.getUTCMinutes(), wd: d.getUTCDay(),
  };
}

const WD = ['日', '月', '火', '水', '木', '金', '土'];

/** 12/3(水) 14:00（日本時間） */
export function fmtWhen(iso: string, withWeekday = true): string {
  const p = jstParts(iso);
  const w = withWeekday ? `(${WD[p.wd]})` : '';
  return `${p.m}/${p.d}${w} ${p.hh}:${String(p.mm).padStart(2, '0')}`;
}

/** 14:00 */
export function fmtTime(iso: string): string {
  const p = jstParts(iso);
  return `${p.hh}:${String(p.mm).padStart(2, '0')}`;
}

/** 12/2 */
export function fmtMd(isoDate: string): string {
  const [, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return `${m}/${d}`;
}

/** 2,030,000（円/トン） */
export const fmtYen = (v: number) => nf0.format(v);
/** 建値の円/kg（建値は1,000円/トン単位なので整数）2,030 */
export const fmtJxKg = (pricePerTon: number) => nf0.format(Math.round(pricePerTon / 1000));

/** 前回比 ▲70,000（円/トン） */
export function fmtJxChange(change: number | null): string {
  if (change === null) return '前回比 —';
  if (change === 0) return '前回比 ±0';
  return `前回比 ${change > 0 ? '▲' : '▼'}${nf0.format(Math.abs(change))}`;
}

/** 12月18日(金) */
export function fmtDateJa(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const wd = WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}月${d}日(${wd})`;
}

/** 日本時間の今日（YYYY-MM-DD） */
export function todayJst(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
}

/** 価格の時刻から何時間たったか（古いデータに注意を出すため） */
export function ageHours(iso: string, now = new Date()): number {
  return (now.getTime() - new Date(iso).getTime()) / 3600e3;
}

/** 期間で絞った履歴（新しい順） */
export function sliceDays(history: Point[], days: number | null, now = new Date()): Point[] {
  if (days === null || !history.length) return history;
  const base = Math.min(now.getTime(), new Date(history[0].at).getTime());
  const from = base - days * 86400e3;
  return history.filter((p) => new Date(p.at).getTime() >= from);
}
