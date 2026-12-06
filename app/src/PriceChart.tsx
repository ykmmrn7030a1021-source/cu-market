import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { Point, fmtKg, fmtWhen } from './market';
import { T } from './theme';

type Props = { points: Point[] /* 新しい順 */ };

const H = 170;
const PAD = { top: 14, bottom: 22, left: 4, right: 4 };

export function PriceChart({ points }: Props) {
  const [w, setW] = useState(0);
  const pts = useMemo(() => [...points].reverse(), [points]);

  const geom = useMemo(() => {
    if (w === 0 || pts.length < 2) return null;
    const vals = pts.map((p) => p.jpyPerKg);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(rawMax - rawMin, 10);
    const min = rawMin - span * 0.1;
    const max = rawMax + span * 0.1;
    // 横軸は時刻（週末・夜間の取得なしの区間はそのまま間があく）
    const t0 = new Date(pts[0].at).getTime();
    const t1 = new Date(pts[pts.length - 1].at).getTime();
    const iw = w - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    const x = (iso: string) => PAD.left + (iw * (new Date(iso).getTime() - t0)) / Math.max(t1 - t0, 1);
    const y = (v: number) => PAD.top + ih * (1 - (v - min) / (max - min));
    let line = `M${x(pts[0].at)},${y(pts[0].jpyPerKg)}`;
    for (let i = 1; i < pts.length; i++) line += ` L${x(pts[i].at)},${y(pts[i].jpyPerKg)}`;
    const area = `${line} V${H - PAD.bottom} H${x(pts[0].at)} Z`;
    return { line, area, x, y, rawMin, rawMax };
  }, [w, pts]);

  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width));
  const first = pts[0];
  const last = pts[pts.length - 1];

  return (
    <View>
      <View onLayout={onLayout} style={{ height: H }}>
        {geom ? (
          <>
            <Svg width={w} height={H}>
              <Defs>
                <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={T.copper} stopOpacity="0.28" />
                  <Stop offset="1" stopColor={T.copper} stopOpacity="0.02" />
                </LinearGradient>
              </Defs>
              <Line x1={0} x2={w} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke={T.line} strokeWidth={1} />
              <Path d={geom.area} fill="url(#fill)" />
              <Path d={geom.line} stroke={T.copperDeep} strokeWidth={2} fill="none" strokeLinejoin="round" />
              <Circle cx={geom.x(last.at)} cy={geom.y(last.jpyPerKg)} r={4} fill={T.copperDeep} stroke="#fff" strokeWidth={2} />
            </Svg>
            <Text style={[styles.axis, { left: 0 }]}>{fmtWhen(first.at, false)}</Text>
            <Text style={[styles.axis, { right: 0 }]}>{fmtWhen(last.at, false)}</Text>
          </>
        ) : (
          <Text style={styles.empty}>データがたまるとグラフを表示します</Text>
        )}
      </View>
      {geom && (
        <View style={styles.stats}>
          <Text style={styles.stat}>
            高値 <Text style={styles.statNum}>{fmtKg(geom.rawMax)}</Text>
          </Text>
          <Text style={styles.stat}>
            安値 <Text style={styles.statNum}>{fmtKg(geom.rawMin)}</Text>
          </Text>
          <Text style={styles.stat}>{pts.length}件</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  axis: { position: 'absolute', bottom: 2, fontSize: 11, color: T.sub },
  empty: { color: T.sub, fontSize: 13, textAlign: 'center', marginTop: 70 },
  stats: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  stat: { fontSize: 12, color: T.sub },
  statNum: { fontSize: 13, color: T.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
