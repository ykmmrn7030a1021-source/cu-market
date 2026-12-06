import AsyncStorage from '@react-native-async-storage/async-storage';
import { MarketData, fetchMarket } from './market';

const KEY = 'cumarket:data:v1';

export async function loadCached(): Promise<MarketData | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as MarketData;
    return data?.latest ? data : null;
  } catch {
    return null;
  }
}

export async function saveCached(data: MarketData): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // 保存できなくても表示は続ける
  }
}

export type LoadResult = {
  data: MarketData | null;
  /** 最新の取得に失敗した場合のメッセージ（前回の保存データを表示中） */
  error: string | null;
};

/** ネットから取得し、失敗したら前回保存したデータを返す */
export async function refreshWithFallback(): Promise<LoadResult> {
  try {
    const data = await fetchMarket();
    if (!data.latest) {
      // サーバー側でまだ1回も取得していない
      const cached = await loadCached();
      return { data: cached, error: 'まだ相場データがありません（GitHub の取得が1回も動いていません）' };
    }
    await saveCached(data);
    return { data, error: null };
  } catch (e: any) {
    const cached = await loadCached();
    return { data: cached, error: e?.message ?? '取得に失敗しました' };
  }
}
