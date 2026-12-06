/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'CuMarketWidget',
  displayName: '銅相場',
  icon: '../../assets/icon.png',
  deploymentTarget: '17.0',
  colors: {
    $accent: '#17324D',
    $widgetBackground: '#17324D',
  },
  frameworks: ['SwiftUI', 'WidgetKit'],
  entitlements: {},
});
