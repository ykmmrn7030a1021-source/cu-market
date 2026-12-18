import { ageHours, fmtChange, fmtKg, fmtTon, fmtWhen, parseMarket, sliceDays } from '../src/market';

const sample = {
  version: 1,
  updatedAt: '2026-12-03T05:01:10.000Z',
  latest: {
    at: '2026-12-03T05:00:00.000Z', jpyPerKg: 1537.7, usdPerLb: 4.5, usdJpy: 155, fxDate: '2026-12-02',
    exchange: 'COMEX', stale: false, change: 17.7, changePct: 1.16,
    prevClose: { at: '2026-12-02T11:00:00.000Z', jpyPerKg: 1520 },
  },
  history: [
    { at: '2026-12-02T11:00:00.000Z', jpyPerKg: 1520, usdPerLb: 4.45, usdJpy: 155 },
    { at: '2026-12-03T05:00:00.000Z', jpyPerKg: 1537.7, usdPerLb: 4.5, usdJpy: 155 },
    { at: 'broken' },
  ],
  usage: { month: '2026-12', calls: 10, limit: 200 },
  attribution: 'Metal prices by MetalCharts (https://metalcharts.org)',
};

test('JSON を読み、履歴を新しい順にそろえて壊れた行を除く', () => {
  const d = parseMarket(sample, new Date('2026-12-03T06:00:00Z'));
  expect(d.latest?.jpyPerKg).toBe(1537.7);
  expect(d.history.map((h) => h.jpyPerKg)).toEqual([1537.7, 1520]);
  expect(d.fetchedAt).toBe('2026-12-03T06:00:00.000Z');
});

test('まだ取得していない初期ファイルも読める', () => {
  const d = parseMarket({ version: 1, updatedAt: null, latest: null, history: [] });
  expect(d.latest).toBeNull();
  expect(d.history).toEqual([]);
});

test('形式が違うものは例外', () => {
  expect(() => parseMarket(null)).toThrow();
  expect(() => parseMarket({ version: 2 })).toThrow();
});

test('表示の整形', () => {
  expect(fmtKg(1537.66)).toBe('1,537.7');
  expect(fmtTon(1537.66)).toBe('1,537,700');
  expect(fmtChange(17.7, 1.16)).toBe('前日比 ▲17.7（+1.16%）');
  expect(fmtChange(-3.25, -0.2)).toBe('前日比 ▼3.3（-0.20%）');
  expect(fmtChange(0)).toBe('前日比 ±0');
  expect(fmtChange(null)).toBe('前日比 —');
  // 日本時間で表示（UTC 05:00 → 14:00、木曜）
  expect(fmtWhen('2026-12-03T05:00:00.000Z')).toBe('12/3(木) 14:00');
});

test('期間の絞り込みと経過時間', () => {
  const d = parseMarket(sample);
  expect(sliceDays(d.history, 0.5, new Date('2026-12-03T06:00:00Z')).length).toBe(1);
  expect(sliceDays(d.history, 3, new Date('2026-12-03T06:00:00Z')).length).toBe(2);
  expect(Math.round(ageHours('2026-12-03T05:00:00.000Z', new Date('2026-12-03T08:00:00Z')))).toBe(3);
});

test('JX建値を読み、壊れた行は除く', () => {
  const d = parseMarket({
    ...sample,
    jx: {
      date: '2026-12-18', price: 2030000, change: 70000, prevDate: '2026-12-15', fetchedAt: '2026-12-18T01:23:00.000Z',
      revisions: [
        { date: '2026-12-15', price: 1960000 },
        { date: '2026-12-18', price: 2030000 },
        { date: 'x', price: 1 },
      ],
    },
  });
  expect(d.jx?.price).toBe(2030000);
  expect(d.jx?.change).toBe(70000);
  expect(d.jx?.revisions.map((r) => r.date)).toEqual(['2026-12-18', '2026-12-15']);
});

test('JX建値がない（古いデータ）ときは null', () => {
  expect(parseMarket(sample).jx).toBeNull();
  expect(parseMarket({ ...sample, jx: { date: 'bad', price: 0 } }).jx).toBeNull();
});

test('建値の表示', () => {
  const { fmtJxKg, fmtJxChange, fmtYen, fmtDateJa, todayJst } = require('../src/market');
  expect(fmtYen(2030000)).toBe('2,030,000');
  expect(fmtJxKg(2030000)).toBe('2,030');
  expect(fmtJxChange(70000)).toBe('前回比 ▲70,000');
  expect(fmtJxChange(-50000)).toBe('前回比 ▼50,000');
  expect(fmtJxChange(null)).toBe('前回比 —');
  expect(fmtDateJa('2026-12-18')).toBe('12月18日(金)');
  expect(todayJst(new Date('2026-12-17T15:00:00Z'))).toBe('2026-12-18');
});
