import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_MAX, MONTHLY_BUDGET, allowedSoFar, canCall, currentUsage, findPrevClose, jstDate, merge, parseQuote,
} from '../lib.mjs';

// 料金ページ・ドキュメントの項目どおりの応答（currency=JPY 指定時）
function sample({ price = 4.5 * 155, unit = 'lb', rate = 155, at = '2026-12-03T05:00:00Z' } = {}) {
  return {
    success: true,
    count: 1,
    currency: 'JPY',
    timestamp: '2026-12-03T05:00:02Z',
    isStale: false,
    fx: { rate, date: '2026-12-02', source: 'ECB' },
    data: {
      HG: {
        symbol: 'HG', price, bid: price - 0.1, ask: price + 0.1,
        change24h: 3, changePercent24h: 0.4, exchange: 'COMEX', marketType: 'futures',
        timestamp: at, stale: false, currency: 'JPY', unit,
      },
    },
  };
}

test('ポンド建ての価格を円/kgに直す', () => {
  const q = parseQuote(sample());
  // 4.5 USD/lb × 155 円 ÷ 0.45359237 kg/lb ＝ 1537.73…
  assert.equal(q.jpyPerKg, 1537.7);
  assert.equal(q.usdPerLb, 4.5);
  assert.equal(q.usdJpy, 155);
  assert.equal(q.fxDate, '2026-12-02');
  assert.equal(q.at, '2026-12-03T05:00:00.000Z');
});

test('応答が kg 単位でも同じ値になる', () => {
  const perKg = (4.5 * 155) / 0.45359237;
  const q = parseQuote(sample({ price: perKg, unit: 'kg' }));
  assert.equal(q.jpyPerKg, 1537.7);
  assert.equal(q.usdPerLb, 4.5);
});

test('トン単位の応答も円/kgに直す', () => {
  const perT = ((4.5 * 155) / 0.45359237) * 1000;
  assert.equal(parseQuote(sample({ price: perT, unit: 'mt' })).jpyPerKg, 1537.7);
});

test('おかしな応答は例外にする', () => {
  assert.throws(() => parseQuote({ success: false, error: 'bad key' }), /エラー/);
  assert.throws(() => parseQuote({ ...sample(), data: {} }), /HG/);
  assert.throws(() => parseQuote({ ...sample(), fx: undefined }), /為替/);
  assert.throws(() => parseQuote(sample({ unit: 'bushel' })), /単位/);
  const usd = sample();
  usd.currency = 'USD';
  usd.data.HG.currency = 'USD';
  assert.throws(() => parseQuote(usd), /通貨/);
  // 1桁ずれた値（円/kg が 10,000 超）は書き込まない
  assert.throws(() => parseQuote(sample({ price: 4.5 * 155 * 100 })), /範囲外/);
});

test('日本時間の日付', () => {
  assert.equal(jstDate('2026-12-02T14:59:00Z'), '2026-12-02');
  assert.equal(jstDate('2026-12-02T15:00:00Z'), '2026-12-03');
});

test('履歴に追加し、前日（日本時間）の最後の値と比べる', () => {
  const now = new Date('2026-12-03T05:01:00Z');
  const prev = {
    history: [
      { at: '2026-12-03T01:00:00Z', jpyPerKg: 1530, usdPerLb: 4.47, usdJpy: 155 }, // 12/3 10:00 JST
      { at: '2026-12-02T11:00:00Z', jpyPerKg: 1520, usdPerLb: 4.45, usdJpy: 155 }, // 12/2 20:00 JST ← 前日の最後
      { at: '2026-12-02T09:00:00Z', jpyPerKg: 1510, usdPerLb: 4.42, usdJpy: 155 },
    ],
  };
  const d = merge(prev, parseQuote(sample()), now);
  assert.equal(d.history.length, 4);
  assert.equal(d.history[0].jpyPerKg, 1537.7);
  assert.equal(d.latest.prevClose.jpyPerKg, 1520);
  assert.equal(d.latest.change, 17.7);
  assert.equal(d.latest.changePct, 1.16);
  assert.equal(d.updatedAt, now.toISOString());
  assert.match(d.attribution, /MetalCharts/);
});

test('価格の時刻が前回と同じ（市場が閉まっている）ときは行を増やさない', () => {
  const now = new Date('2026-12-05T01:00:00Z');
  const first = merge(null, parseQuote(sample({ at: '2026-12-04T22:00:00Z' })), now);
  const second = merge(first, parseQuote(sample({ at: '2026-12-04T22:00:00Z', rate: 156, price: 4.5 * 156 })), now);
  assert.equal(second.history.length, 1);
  assert.equal(second.history[0].usdJpy, 156);
});

test('最初の1回は前日比なし', () => {
  const d = merge(null, parseQuote(sample()), new Date('2026-12-03T05:01:00Z'));
  assert.equal(d.latest.change, null);
  assert.equal(d.latest.prevClose, null);
  assert.equal(findPrevClose([]), null);
});

test('履歴は上限件数まで', () => {
  const history = Array.from({ length: HISTORY_MAX + 20 }, (_, i) => ({
    at: new Date(Date.UTC(2026, 8, 1) + i * 7200e3).toISOString(),
    jpyPerKg: 1500, usdPerLb: 4.4, usdJpy: 155,
  })).reverse();
  const d = merge({ history }, parseQuote(sample({ at: '2026-12-31T00:00:00Z' })), new Date('2026-12-31T00:01:00Z'));
  assert.equal(d.history.length, HISTORY_MAX);
  assert.equal(d.history[0].at, '2026-12-31T00:00:00.000Z');
});

test('月ごとの取得回数と上限', () => {
  const now = new Date('2026-12-03T05:00:00Z');
  assert.deepEqual(currentUsage({ usage: { month: '2026-12', calls: 40 } }, now), { month: '2026-12', calls: 40, limit: 200 });
  // 月が変わったら 0 から
  assert.equal(currentUsage({ usage: { month: '2026-11', calls: 190 } }, now).calls, 0);
  const endOfMonth = new Date('2026-12-31T23:00:00Z');
  assert.equal(canCall({ calls: MONTHLY_BUDGET - 1 }, false, endOfMonth), true);
  assert.equal(canCall({ calls: MONTHLY_BUDGET }, false, endOfMonth), false);
  assert.equal(canCall({ calls: MONTHLY_BUDGET }, true, endOfMonth), true);
  assert.equal(canCall({ calls: 200 }, true), false);
});

test('月の配分：経過日数に応じて少しずつ使う', () => {
  // 月初でも余裕分（12回）は使える
  assert.equal(allowedSoFar(new Date('2026-12-01T00:00:00Z')), 12);
  // 月の半ば（12/16 12:00 UTC）なら 185 × 半分 ＋ 12
  assert.equal(allowedSoFar(new Date('2026-12-16T12:00:00Z')), Math.ceil(185 * 0.5) + 12);
  // 月末は上限 185 回まで
  assert.equal(allowedSoFar(new Date('2026-12-31T23:59:00Z')), 185);
  // 2月（28日）も同じ考え方
  assert.equal(allowedSoFar(new Date('2027-02-15T00:00:00Z')), Math.ceil(185 * 0.5) + 12);
  // 配分に達したら自動取得は止まる
  const mid = new Date('2026-12-16T12:00:00Z');
  assert.equal(canCall({ calls: 104 }, false, mid), true);
  assert.equal(canCall({ calls: 105 }, false, mid), false);
});

test('merge は JX建値の情報を引き継ぐ', () => {
  const jx = { date: '2026-12-18', price: 2030000 };
  const d = merge({ history: [], jx }, parseQuote(sample()), new Date('2026-12-18T05:01:00Z'));
  assert.deepEqual(d.jx, jx);
});
