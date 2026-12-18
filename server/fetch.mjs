// GitHub Actions から呼ばれる取得スクリプト
//   METALCHARTS_API_KEY … MetalCharts の APIキー（GitHub の Secrets に登録）
//   FORCE=1             … 手動実行。月の配分を超えていても、無料枠（200回）までは取得する
// 1) COMEX 銅（MetalCharts）と 2) JX金属の銅建値 を、それぞれ別に取得します。
//    片方が失敗しても、もう片方は更新します（失敗した方は前回の値を残します）。
// 結果は data/cu.json に書き込み、ワークフローがコミットします。

import { readFile, writeFile } from 'node:fs/promises';
import { allowedSoFar, canCall, currentUsage, merge, parseQuote } from './lib.mjs';
import { fetchJx } from './jx.mjs';

const FILE = new URL('../data/cu.json', import.meta.url);
const URL_PRICES = 'https://api.metalcharts.org/v1/prices?symbols=HG&currency=JPY';

async function readPrev() {
  try {
    return JSON.parse(await readFile(FILE, 'utf8'));
  } catch {
    return null;
  }
}

/** COMEX 銅。取得しなかったときは null */
async function fetchComex(prev, now, force) {
  const key = process.env.METALCHARTS_API_KEY;
  if (!key) throw new Error('METALCHARTS_API_KEY が設定されていません（Settings → Secrets and variables → Actions）');

  const usage = currentUsage(prev, now);
  if (!canCall(usage, force, now)) {
    console.log(`COMEX：今月の配分（${allowedSoFar(now)}回）に達したため、今回は取得しません（${usage.calls}/${usage.limit}回）`);
    return null;
  }

  const res = await fetch(URL_PRICES, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  const body = await res.text();
  if (!res.ok) {
    const hint =
      res.status === 401 ? '（APIキーが正しいか確認してください）'
      : res.status === 429 ? '（取得回数の上限です。翌月1日の午前9時以降に再開します）'
      : '';
    throw new Error(`MetalCharts から HTTP ${res.status}${hint}: ${body.slice(0, 200)}`);
  }

  const next = merge(prev, parseQuote(JSON.parse(body)), now);
  next.usage = { ...usage, calls: usage.calls + 1 };
  const l = next.latest;
  console.log(
    `COMEX：${l.jpyPerKg}円/kg（${l.usdPerLb}USD/lb × ${l.usdJpy}円） 前日比 ${l.change ?? '—'}` +
      `　今月 ${next.usage.calls}/${next.usage.limit}回`,
  );
  return next;
}

async function main() {
  const now = new Date();
  const prev = await readPrev();
  const force = process.env.FORCE === '1';
  const errors = [];

  let next = null;
  try {
    next = await fetchComex(prev, now, force);
  } catch (e) {
    errors.push(`COMEX：${e.message}`);
  }
  // COMEX を取得しなかった・失敗したときは前回の内容をもとにする
  if (!next) next = prev ? { ...prev } : null;

  try {
    const jx = await fetchJx(now);
    if (next) {
      const changed = next.jx?.date !== jx.date || next.jx?.price !== jx.price;
      // 建値が変わっていないときは確認時刻だけ更新（不要なコミットを増やさないため、時刻は日付単位）
      next.jx = changed ? jx : { ...jx, fetchedAt: next.jx?.fetchedAt ?? jx.fetchedAt };
      console.log(`JX建値：${jx.date} ${jx.price.toLocaleString('ja-JP')}円/t（前回比 ${jx.change ?? '—'}）${changed ? '　★更新' : ''}`);
    }
  } catch (e) {
    errors.push(`JX建値：${e.message}`);
  }

  if (next) {
    await writeFile(FILE, JSON.stringify(next, null, 1) + '\n', 'utf8');
  }

  if (errors.length) {
    for (const m of errors) console.error(`取得に失敗しました　${m}`);
    process.exit(1); // 失敗を GitHub のメールで知らせる（成功した方は書き込み済み）
  }
}

main().catch((e) => {
  console.error(`取得に失敗しました: ${e.message}`);
  process.exit(1);
});
