import React from 'react';
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { ExtensionStorage } from '@bacons/apple-targets';
import type { MarketData } from '../market';
import { CuMarketWidget } from './CuMarketWidget';

/** アプリで最新値を取得したら、ホーム画面のウィジェットも更新する */
export async function syncWidgets(data: MarketData | null, error: string | null) {
  try {
    if (Platform.OS === 'android') {
      await requestWidgetUpdate({
        widgetName: 'CuMarket',
        renderWidget: (info) => (
          <CuMarketWidget data={data} error={error} width={info.width} height={info.height} />
        ),
      });
    } else if (Platform.OS === 'ios') {
      // iOS のウィジェットは自分でデータを取得するので、再読み込みを依頼するだけ
      ExtensionStorage.reloadWidget();
    }
  } catch {
    // ウィジェットが置かれていない等は無視
  }
}
