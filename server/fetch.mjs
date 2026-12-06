// GitHub Actions から呼ばれる取得スクリプト
//   METALCHARTS_API_KEY … MetalCharts の APIキー（GitHub の Secrets に登録）
//   FORCE=1             … 手動実行。自動取得の上限（185回）を超えていても、無料枠（200回）までは取得する
// 結果は data/cu.json に書き込み、ワークフローがコミットします。

import { readFile, writeFile } from 'node:fs/promises';
import { canCall, currentUsage, merge, parseQuote } from './lib.mjs';

const FILE = new URL('../data/cu.json', import.meta.url);
const URL_PRICES = 'https://api.metalcharts.org/v1/prices?symbols=HG&currency=JPY';

async function readPrev() {
  try {
    return JSON.parse(await readFile(FILE, 'utf8'));
  } catch {
    return null;
  }
}

async function main() {
  const key = process.env.METALCHARTS_API_KEY;
  if (!key) throw new Error('METALCHARTS_API_KEY が設定されていません（Settings → Secrets and variables → Actions）');

  const now = new Date();
  const prev = await readPrev();
  const usage = currentUsage(prev, now);
  const force = process.env.FORCE === '1';

  if (!canCall(usage, force)) {
    console.log(`今月の取得回数が上限に達したため、今回は取得しません（${usage.calls}/${usage.limit}回）`);
    return;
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

  const quote = parseQuote(JSON.parse(body));
  const next = merge(prev, quote, now);
  next.usage = { ...usage, calls: usage.calls + 1 };

  await writeFile(FILE, JSON.stringify(next, null, 1) + '\n', 'utf8');
  const l = next.latest;
  console.log(
    `銅 ${l.jpyPerKg}円/kg（COMEX ${l.usdPerLb}USD/lb × ${l.usdJpy}円）` +
      ` 前日比 ${l.change ?? '—'}　今月 ${next.usage.calls}/${next.usage.limit}回`,
  );
}

main().catch((e) => {
  console.error(`取得に失敗しました: ${e.message}`);
  process.exit(1);
});
