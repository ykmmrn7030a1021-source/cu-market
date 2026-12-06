import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import App from './App';
import { widgetTaskHandler } from './src/widget/widget-task-handler';

registerRootComponent(App);

if (Platform.OS === 'android') {
  // ホーム画面ウィジェット（Android）の更新処理
  registerWidgetTaskHandler(widgetTaskHandler);
}
