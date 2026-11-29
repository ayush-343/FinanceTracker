/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = () => ({
  type: 'widget',
  name: 'VoiceWidget',
  displayName: 'Log by voice',
  deploymentTarget: '16.0',
  frameworks: ['SwiftUI', 'WidgetKit'],
});
