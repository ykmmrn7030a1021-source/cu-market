import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JX_REVISIONS_MAX, parseRevisions, summarizeJx } from '../jx.mjs';

const html = readFileSync(new URL('./jx-fixture.html', import.meta.url), 'utf8');

test('改定履歴を新しい順に読む（閉じタグ抜けの行・全角数字・円なしも読む）', () => {
  const r = parseRevisions(html);
  assert.deepEqual(r[0], { date: '2026-12-18', price: 2030000 });
  assert.deepEqual(r[1], { date: '2026-12-15', price: 1960000 });
  assert.equal(r.length, 10);
  assert.deepEqual(r.at(-2), { date: '2025-12-26', price: 1920000 });
  assert.deepEqual(r.at(-1), { date: '2025-12-24', price: 1900000 });
  // 月間平均の表やスクリプト内の文字は拾わない
  assert.ok(!r.some((x) => x.price === 9999999 || x.price === 2181100));
});

test('アプリに渡す形：最新・前回比・履歴', () => {
  const now = new Date('2026-12-18T01:30:00Z');
  const s = summarizeJx(parseRevisions(html), now);
  assert.equal(s.date, '2026-12-18');
  assert.equal(s.price, 2030000);
  assert.equal(s.change, 70000);
  assert.equal(s.prevDate, '2026-12-15');
  assert.equal(s.fetchedAt, now.toISOString());
  assert.equal(s.revisions.length, 10);
});

test('履歴は上限件数まで', () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ date: `2026-01-${String(i).padStart(3, '0')}`, price: 2000000 }));
  assert.equal(summarizeJx(many, new Date()).revisions.length, JX_REVISIONS_MAX);
});

test('読み取れないページは例外', () => {
  assert.throws(() => summarizeJx(parseRevisions('<html><body>メンテナンス中</body></html>'), new Date()), /読み取れません/);
});
