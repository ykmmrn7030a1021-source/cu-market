import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { MarketData, fmtJxKg, fmtKg, fmtMd, fmtTime, fmtWhen, todayJst } from '../market';

type Props = {
  data: MarketData | null;
  error?: string | null;
  loading?: boolean;
  width?: number;
  height?: number;
};

const C = {
  bgFrom: '#24476B',
  bgTo: '#0F2338',
  white: '#FFFFFF',
  soft: '#C9D6E3',
  copper: '#E9A47A',
  up: '#D0312D',
  down: '#1F5FBF',
  flat: '#555555',
} as const;

function jxChangeText(c: number | null) {
  if (c === null) return '';
  if (c === 0) return '±0';
  return `${c > 0 ? '▲' : '▼'}${Math.round(Math.abs(c) / 1000).toLocaleString('ja-JP')}`;
}

function changeText(c: number | null) {
  if (c === null) return '—';
  if (c === 0) return '±0';
  return `${c > 0 ? '▲' : '▼'}${fmtKg(Math.abs(c))}`;
}

export function CuMarketWidget({ data, error, loading, width = 250, height = 110 }: Props) {
  const compact = width < 200 || height < 100;
  const l = data?.latest ?? null;
  const bg = { from: C.bgFrom, to: C.bgTo, orientation: 'TL_BR' } as const;

  if (!data || !l) {
    return (
      <FlexWidget
        clickAction="REFRESH"
        style={{
          height: 'match_parent',
          width: 'match_parent',
          justifyContent: 'center',
          alignItems: 'center',
          borderRadius: 20,
          padding: 12,
          backgroundGradient: bg,
        }}
      >
        <TextWidget text="銅相場" style={{ fontSize: 13, color: C.soft }} />
        <TextWidget
          text={loading ? '取得中…' : error ? '取得できませんでした\nタップで再試行' : 'タップで取得'}
          style={{ fontSize: 14, color: C.white, textAlign: 'center', marginTop: 4 }}
        />
      </FlexWidget>
    );
  }

  const chg = l.change;
  const jx = data.jx;
  // 白い吹き出しの外（紺色の背景）に出すので、明るめの赤・青にする
  const jxColor = !jx || jx.change === null || jx.change === 0 ? C.soft : jx.change > 0 ? '#FF8A80' : '#8AB4FF';
  const chgColor = chg === null || chg === 0 ? C.flat : chg > 0 ? C.up : C.down;

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'space-between',
        borderRadius: 20,
        paddingHorizontal: compact ? 12 : 16,
        paddingVertical: compact ? 10 : 12,
        backgroundGradient: bg,
      }}
    >
      {/* 1行目：見出し・時点 */}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <TextWidget text="銅相場 COMEX" style={{ fontSize: 12, color: C.copper, fontWeight: '500' }} />
        <FlexWidget style={{ flex: 1 }} />
        <TextWidget text={`${fmtWhen(l.at, false)}時点`} style={{ fontSize: 11, color: C.soft }} />
      </FlexWidget>

      {/* 2行目：円/kg */}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <TextWidget
          text={fmtKg(l.jpyPerKg)}
          style={{ fontSize: compact ? 22 : jx ? 28 : 32, color: C.white, fontWeight: 'bold' }}
        />
        <TextWidget
          text=" 円/kg"
          style={{ fontSize: compact ? 11 : 13, color: C.soft, marginBottom: compact ? 3 : 5 }}
        />
      </FlexWidget>

      {/* JX建値（円/kg） */}
      {jx ? (
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          <TextWidget text={compact ? '建値 ' : 'JX建値 '} style={{ fontSize: compact ? 10 : 11, color: C.copper }} />
          <TextWidget
            text={`${fmtJxKg(jx.price)}円/kg`}
            style={{ fontSize: compact ? 12 : 14, color: C.white, fontWeight: 'bold' }}
          />
          <TextWidget
            text={` ${jxChangeText(jx.change)}`}
            style={{ fontSize: compact ? 10 : 11, color: jxColor, fontWeight: 'bold' }}
          />
          <FlexWidget style={{ flex: 1 }} />
          <TextWidget
            text={jx.date === todayJst() ? '本日改定' : `${fmtMd(jx.date)}改定`}
            style={{ fontSize: 10, color: jx.date === todayJst() ? C.copper : C.soft }}
          />
        </FlexWidget>
      ) : null}

      {/* 3行目：前日比・ドル建て・更新 */}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <FlexWidget
          style={{ backgroundColor: C.white, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}
        >
          <TextWidget text={changeText(chg)} style={{ fontSize: 11, color: chgColor, fontWeight: 'bold' }} />
        </FlexWidget>
        {compact ? null : (
          <TextWidget
            text={`  $${l.usdPerLb.toFixed(3)}/lb × ${l.usdJpy.toFixed(1)}`}
            style={{ fontSize: 10, color: C.soft }}
          />
        )}
        <FlexWidget style={{ flex: 1 }} />
        <FlexWidget clickAction="REFRESH" style={{ paddingLeft: 8, paddingVertical: 2 }}>
          <TextWidget
            text={loading ? '更新中…' : error ? '⚠ 再試行' : `↻ ${fmtTime(data.fetchedAt)}`}
            style={{ fontSize: 10, color: C.soft }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
