import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, AppState, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MarketData, ageHours, fmtChange, fmtDateJa, fmtFx, fmtJxChange, fmtJxKg, fmtKg, fmtMd, fmtTon, fmtUsd,
  fmtWhen, fmtYen, sliceDays, todayJst,
} from './src/market';
import { ATTRIBUTION_URL, JX_URL } from './src/config';
import { loadCached, refreshWithFallback } from './src/storage';
import { syncWidgets } from './src/widget/sync';
import { PriceChart } from './src/PriceChart';
import { T, changeBg, changeColor } from './src/theme';

const RANGES = [
  { key: 3, label: '3日' },
  { key: 14, label: '2週' },
  { key: 60, label: '2か月' },
] as const;

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Main />
    </SafeAreaProvider>
  );
}

export function Main({ initial }: { initial?: MarketData } = {}) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<MarketData | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initial);
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<number>(14);
  const [showAll, setShowAll] = useState(false);
  const busy = useRef(false);

  const refresh = useCallback(async (pull = false) => {
    if (busy.current) return;
    busy.current = true;
    if (pull) setRefreshing(true);
    const r = await refreshWithFallback();
    if (r.data) setData(r.data);
    setError(r.error);
    setLoading(false);
    setRefreshing(false);
    busy.current = false;
    syncWidgets(r.data, r.error);
  }, []);

  useEffect(() => {
    if (initial) return; // 画面見本用
    loadCached().then((c) => {
      if (c) {
        setData(c);
        setLoading(false);
      }
      refresh();
    });
    // アプリに戻ってきたら最新を確認
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh, initial]);

  const l = data?.latest ?? null;
  const chartPoints = useMemo(() => (data ? sliceDays(data.history, range) : []), [data, range]);
  const history = data ? data.history.slice(0, showAll ? 100 : 12) : [];
  const old = l ? ageHours(l.at) > 30 : false;
  const jx = data?.jx ?? null;
  const jxToday = jx ? jx.date === todayJst() : false;
  const [showJxAll, setShowJxAll] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => refresh(true)} tintColor="#fff" colors={[T.hero]} />
        }
      >
        {/* ヒーロー */}
        <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
          <View style={styles.heroTop}>
            <Text style={styles.heroLabel}>銅相場（円/kg）</Text>
            <Text style={styles.heroSource}>COMEX × ドル円</Text>
          </View>

          {loading && !l ? (
            <ActivityIndicator color="#fff" style={{ marginVertical: 48 }} />
          ) : l ? (
            <>
              <View style={styles.dateRow}>
                <Text style={styles.heroDate}>{fmtWhen(l.at)} 時点</Text>
                {old && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>市場休み・前回値</Text>
                  </View>
                )}
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.price} adjustsFontSizeToFit numberOfLines={1}>
                  {fmtKg(l.jpyPerKg)}
                </Text>
                <Text style={styles.priceUnit}>円/kg</Text>
              </View>
              <View style={styles.heroBottom}>
                <Text style={styles.ton}>
                  ≒ {fmtTon(l.jpyPerKg)}
                  <Text style={styles.tonUnit}> 円/トン</Text>
                </Text>
                <View style={[styles.chgChip, { backgroundColor: changeBg(l.change) }]}>
                  <Text style={[styles.chgText, { color: changeColor(l.change) }]}>
                    {fmtChange(l.change, l.changePct)}
                  </Text>
                </View>
              </View>
              <View style={styles.formula}>
                <View style={styles.fItem}>
                  <Text style={styles.fLabel}>COMEX銅</Text>
                  <Text style={styles.fValue}>{fmtUsd(l.usdPerLb)}</Text>
                  <Text style={styles.fUnit}>USD/ポンド</Text>
                </View>
                <Text style={styles.fOp}>×</Text>
                <View style={styles.fItem}>
                  <Text style={styles.fLabel}>ドル円</Text>
                  <Text style={styles.fValue}>{fmtFx(l.usdJpy)}</Text>
                  <Text style={styles.fUnit}>{l.fxDate ? `${fmtMd(l.fxDate)} 参考レート` : '参考レート'}</Text>
                </View>
                <Text style={styles.fOp}>÷</Text>
                <View style={styles.fItem}>
                  <Text style={styles.fLabel}>換算</Text>
                  <Text style={styles.fValue}>0.4536</Text>
                  <Text style={styles.fUnit}>kg/ポンド</Text>
                </View>
              </View>
            </>
          ) : (
            <Text style={styles.heroError}>相場を取得できませんでした。{'\n'}下に引っぱって再読み込みしてください。</Text>
          )}
        </View>

        {error && (
          <View style={styles.warn}>
            <Text style={styles.warnText}>
              ⚠ {data ? `最新の取得に失敗したため、前回取得したデータを表示しています（${error}）` : error}
            </Text>
          </View>
        )}

        {jx && (
          /* JX金属 銅建値 */
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>JX金属 電気銅建値</Text>
              {jxToday ? (
                <View style={styles.todayBadge}>
                  <Text style={styles.todayText}>本日改定</Text>
                </View>
              ) : (
                <Text style={styles.jxDate}>{fmtDateJa(jx.date)} 改定</Text>
              )}
            </View>
            <View style={styles.jxRow}>
              <Text style={styles.jxPrice}>{fmtYen(jx.price)}</Text>
              <Text style={styles.jxUnit}>円/トン</Text>
            </View>
            <View style={styles.jxSubRow}>
              <Text style={styles.jxKg}>
                {fmtJxKg(jx.price)}
                <Text style={styles.jxKgUnit}> 円/kg</Text>
              </Text>
              <View style={[styles.chgChipLight, { backgroundColor: changeBg(jx.change) }]}>
                <Text style={[styles.chgText, { color: changeColor(jx.change) }]}>{fmtJxChange(jx.change)}</Text>
              </View>
            </View>
            {l && (
              <Text style={styles.jxDiff}>
                COMEX換算との差　建値 − 相場 ＝ {(jx.price / 1000 - l.jpyPerKg >= 0 ? '+' : '−') + fmtKg(Math.abs(jx.price / 1000 - l.jpyPerKg))} 円/kg
              </Text>
            )}
            {jx.revisions.length > 1 && (
              <View style={{ marginTop: 10 }}>
                {jx.revisions.slice(0, showJxAll ? 30 : 5).map((r, i) => {
                  const prev = jx.revisions[i + 1];
                  const c = prev ? r.price - prev.price : null;
                  return (
                    <View key={r.date} style={styles.row}>
                      <Text style={styles.cWhen}>
                        {r.date.slice(0, 4) !== jx.date.slice(0, 4) ? `${r.date.slice(0, 4)}年` : ''}
                        {fmtDateJa(r.date)}
                      </Text>
                      <Text style={[styles.cKg, { flex: 1.3 }]}>{fmtYen(r.price)}</Text>
                      <Text style={[styles.cUsd, { color: changeColor(c) }]}>
                        {c === null ? '' : c === 0 ? '±0' : `${c > 0 ? '▲' : '▼'}${fmtYen(Math.abs(c))}`}
                      </Text>
                    </View>
                  );
                })}
                {jx.revisions.length > 5 && (
                  <Pressable onPress={() => setShowJxAll((v) => !v)} style={styles.more}>
                    <Text style={styles.moreText}>{showJxAll ? '閉じる' : '改定履歴をもっと見る'}</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}

        {data && l && (
          <>
            {/* 推移グラフ */}
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>推移（円/kg）</Text>
                <View style={styles.seg}>
                  {RANGES.map((r) => (
                    <Pressable
                      key={r.key}
                      onPress={() => setRange(r.key)}
                      style={[styles.segBtn, range === r.key && styles.segOn]}
                    >
                      <Text style={[styles.segText, range === r.key && styles.segTextOn]}>{r.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <PriceChart points={chartPoints} />
            </View>

            {/* 取得履歴 */}
            <View style={styles.card}>
              <Text style={[styles.cardTitle, { marginBottom: 6 }]}>取得履歴</Text>
              <View style={[styles.row, { borderTopWidth: 0 }]}>
                <Text style={[styles.cWhen, styles.th]}>日時</Text>
                <Text style={[styles.cKg, styles.th]}>円/kg</Text>
                <Text style={[styles.cUsd, styles.th]}>USD/lb</Text>
                <Text style={[styles.cFx, styles.th]}>ドル円</Text>
              </View>
              {history.map((p, i) => {
                const prev = data.history[i + 1];
                const c = prev ? p.jpyPerKg - prev.jpyPerKg : null;
                return (
                  <View key={p.at} style={styles.row}>
                    <Text style={styles.cWhen}>{fmtWhen(p.at)}</Text>
                    <Text style={[styles.cKg, { color: changeColor(c === null ? null : Math.round(c * 10)) }]}>
                      {fmtKg(p.jpyPerKg)}
                    </Text>
                    <Text style={styles.cUsd}>{fmtUsd(p.usdPerLb)}</Text>
                    <Text style={styles.cFx}>{fmtFx(p.usdJpy)}</Text>
                  </View>
                );
              })}
              {data.history.length > 12 && (
                <Pressable onPress={() => setShowAll((v) => !v)} style={styles.more}>
                  <Text style={styles.moreText}>{showAll ? '閉じる' : 'もっと見る'}</Text>
                </Pressable>
              )}
            </View>

            <View style={styles.footer}>
              <Text style={styles.footText}>
                最終確認 {fmtWhen(data.fetchedAt)}
                {data.updatedAt ? `（サーバー取得 ${fmtWhen(data.updatedAt, false)}）` : ''}
              </Text>
              <Text style={styles.footText}>
                価格：
                <Text style={styles.link} onPress={() => Linking.openURL(ATTRIBUTION_URL)}>
                  Metal prices by MetalCharts
                </Text>
                （COMEX 銅先物）
              </Text>
              <Text style={styles.footText}>為替：欧州中央銀行（ECB）の参考レート（1日1回更新）</Text>
              <Text style={styles.footText}>
                建値：
                <Text style={styles.link} onPress={() => Linking.openURL(JX_URL)}>
                  JX金属「銅建値」
                </Text>
                （平日の日中に1時間おきに確認）
              </Text>
              <Text style={styles.footNote}>
                COMEX相場は平日の日中に約2時間おきに更新します。COMEX（ニューヨーク）の銅価格をドル円で換算した目安で、LME価格やJX金属の銅建値とは一致しません。取引の際は必ず公表元でご確認ください。
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: T.hero,
    paddingHorizontal: 22,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: '#fff', fontSize: 17, fontWeight: '700', letterSpacing: 1 },
  heroSource: { color: T.heroSoft, fontSize: 12 },
  dateRow: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  heroDate: { color: T.heroSoft, fontSize: 14 },
  badge: { backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  badgeText: { color: T.hero, fontSize: 11, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 },
  price: { color: '#fff', fontSize: 52, fontWeight: '800', fontVariant: ['tabular-nums'], flexShrink: 1 },
  priceUnit: { color: T.heroSoft, fontSize: 16, marginLeft: 6, marginBottom: 11 },
  heroBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  ton: { color: '#fff', fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  tonUnit: { fontSize: 12, fontWeight: '400', color: T.heroSoft },
  chgChip: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 8, flexShrink: 1 },
  chgText: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  formula: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  fItem: { flex: 1, alignItems: 'center' },
  fLabel: { color: T.heroSoft, fontSize: 10 },
  fValue: { color: '#fff', fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'], marginVertical: 1 },
  fUnit: { color: T.heroSoft, fontSize: 9 },
  fOp: { color: T.heroSoft, fontSize: 14, marginHorizontal: 2 },
  heroError: { color: '#fff', fontSize: 15, lineHeight: 22, marginVertical: 36 },
  warn: { marginHorizontal: 16, marginTop: 14, backgroundColor: '#FFF6DB', borderRadius: 12, padding: 12 },
  warnText: { color: '#6B5200', fontSize: 12, lineHeight: 18 },
  card: { backgroundColor: T.card, marginHorizontal: 16, marginTop: 16, borderRadius: 18, padding: 16 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: T.text },
  seg: { flexDirection: 'row', backgroundColor: T.bg, borderRadius: 10, padding: 2 },
  segBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  segOn: { backgroundColor: T.card },
  segText: { fontSize: 12, color: T.sub },
  segTextOn: { color: T.hero, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: T.line,
  },
  th: { fontSize: 11, color: T.sub, fontWeight: '400' },
  cWhen: { flex: 1.5, fontSize: 13, color: T.text },
  cKg: { flex: 1, fontSize: 14, color: T.text, fontWeight: '700', textAlign: 'right', fontVariant: ['tabular-nums'] },
  cUsd: { flex: 1, fontSize: 12, color: T.sub, textAlign: 'right', fontVariant: ['tabular-nums'] },
  cFx: { flex: 0.9, fontSize: 12, color: T.sub, textAlign: 'right', fontVariant: ['tabular-nums'] },
  more: { alignItems: 'center', paddingTop: 12 },
  todayBadge: { backgroundColor: T.copper, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  todayText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  jxDate: { fontSize: 12, color: T.sub },
  jxRow: { flexDirection: 'row', alignItems: 'flex-end' },
  jxPrice: { fontSize: 32, fontWeight: '800', color: T.text, fontVariant: ['tabular-nums'] },
  jxUnit: { fontSize: 13, color: T.sub, marginLeft: 4, marginBottom: 7 },
  jxSubRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  jxKg: { fontSize: 16, fontWeight: '600', color: T.text, fontVariant: ['tabular-nums'] },
  jxKgUnit: { fontSize: 12, fontWeight: '400', color: T.sub },
  chgChipLight: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  jxDiff: { fontSize: 11, color: T.sub, marginTop: 8 },
  moreText: { color: T.hero, fontSize: 14, fontWeight: '600' },
  footer: { paddingHorizontal: 22, paddingTop: 20, gap: 4 },
  footText: { fontSize: 12, color: T.sub },
  link: { color: T.copperDeep, textDecorationLine: 'underline' },
  footNote: { fontSize: 11, color: T.sub, marginTop: 8, lineHeight: 16 },
});
