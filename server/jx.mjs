// JX金属「銅建値」ページの読み取り
// 出典：https://www.jx-nmm.com/cuprice/
// 銅建値アプリ（cuprice-mobile）と同じ考え方で、タグ構造ではなく「画面に出る文字の並び」で解析します。
// ページの体裁が多少変わっても読めるようにするためです。

export const JX_URL = 'https://www.jx-nmm.com/cuprice/';
export const JX_REVISIONS_MAX = 60; // アプリに渡す改定履歴の件数

const FULL_WIDTH = {
  '０': '0', '１': '1', '２': '2', '３': '3', '４': '4',
  '５': '5', '６': '6', '７': '7', '８': '8', '９': '9',
  '，': ',', '　': ' ',
};

function normalize(text) {
  return text
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&yen;/gi, '円')
    .replace(/&amp;/gi, '&')
    .replace(/[０-９，　]/g, (c) => FULL_WIDTH[c] ?? c)
    .replace(/\s+/g, ' ')
    .trim();
}

/** HTML を「画面に出る文字のかたまり」の列にする */
export function tokenize(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .split(/<[^>]*>/)
    .map(normalize)
    .filter((t) => t !== '');
}

const pad2 = (n) => String(n).padStart(2, '0');
const toIso = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;

function parsePriceToken(t) {
  const m = t.replace(/\s/g, '').match(/^[¥￥]?(\d{1,3}(?:,\d{3})+|\d{5,})円?$/);
  if (!m) return null;
  const v = Number(m[1].replace(/,/g, ''));
  // 銅建値として現実的な範囲（10万〜1億円/トン）だけを採用
  return v >= 100_000 && v <= 100_000_000 ? v : null;
}

/** 改定履歴（新しい順）。price は円/トン */
export function parseRevisions(html) {
  const tokens = tokenize(html);
  const start = tokens.findIndex((t) => t.includes('改定の履歴'));
  const work = start >= 0 ? tokens.slice(start + 1) : tokens;

  const out = new Map();
  let year = null;
  let pending = null;

  for (const raw of work) {
    const t = raw.replace(/\s/g, '');

    const ym = t.match(/^(20\d{2})年$/);
    if (ym) {
      year = Number(ym[1]);
      pending = null;
      continue;
    }

    // 「11月4日」「2026年11月4日」「11月4日 2,340,000円」のいずれにも対応
    const dm = t.match(/^(?:(20\d{2})年)?(\d{1,2})月(\d{1,2})日(.*)$/);
    if (dm) {
      const y = dm[1] ? Number(dm[1]) : year;
      const m = Number(dm[2]);
      const d = Number(dm[3]);
      if (y && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        pending = { y, m, d };
        const inline = dm[4] ? parsePriceToken(dm[4]) : null;
        if (inline !== null) {
          out.set(toIso(y, m, d), inline);
          pending = null;
        }
      }
      continue;
    }

    if (pending) {
      const p = parsePriceToken(t);
      if (p !== null) {
        out.set(toIso(pending.y, pending.m, pending.d), p);
        pending = null;
      }
    }
  }

  return [...out.entries()]
    .map(([date, price]) => ({ date, price }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** アプリに渡す形にまとめる */
export function summarizeJx(revisions, now) {
  if (!revisions.length) {
    throw new Error('JX金属のページから建値を読み取れませんでした（ページの体裁が変わった可能性があります）');
  }
  const [latest, previous] = revisions;
  return {
    date: latest.date,
    price: latest.price,
    change: previous ? latest.price - previous.price : null,
    prevDate: previous?.date ?? null,
    fetchedAt: now.toISOString(),
    revisions: revisions.slice(0, JX_REVISIONS_MAX),
    source: JX_URL,
  };
}

export async function fetchJx(now = new Date()) {
  const res = await fetch(`${JX_URL}?t=${now.getTime()}`, {
    headers: {
      Accept: 'text/html',
      'Cache-Control': 'no-cache',
      'User-Agent': 'Mozilla/5.0 (compatible; CuMarketApp/1.1; +https://github.com)',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`JX金属のページから HTTP ${res.status}`);
  return summarizeJx(parseRevisions(await res.text()), now);
}
