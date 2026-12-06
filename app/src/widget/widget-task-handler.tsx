import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { loadCached, refreshWithFallback } from '../storage';
import { CuMarketWidget } from './CuMarketWidget';

/**
 * Android ホーム画面ウィジェットの処理
 * - 追加時・定期更新時（約30分ごと）：GitHub に置いた相場データを読んで表示
 * - 「↻」をタップ：その場で再取得
 * - それ以外をタップ：アプリを開く
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, clickAction, renderWidget } = props;
  const size = { width: widgetInfo.width, height: widgetInfo.height };

  switch (widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      if (widgetAction === 'WIDGET_RESIZED') {
        // サイズ変更はまず保存データで即時に描き直す
        const cached = await loadCached();
        if (cached) {
          renderWidget(<CuMarketWidget data={cached} {...size} />);
          return;
        }
      }
      const { data, error } = await refreshWithFallback();
      renderWidget(<CuMarketWidget data={data} error={error} {...size} />);
      return;
    }
    case 'WIDGET_CLICK': {
      if (clickAction === 'REFRESH') {
        const cached = await loadCached();
        renderWidget(<CuMarketWidget data={cached} loading {...size} />);
        const { data, error } = await refreshWithFallback();
        renderWidget(<CuMarketWidget data={data} error={error} {...size} />);
      }
      return;
    }
    default:
      return;
  }
}
