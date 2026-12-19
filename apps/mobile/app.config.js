const palette = require('./palette.json');

module.exports = ({ config }) => ({
  ...config,
  plugins: config.plugins.map(plugin =>
    Array.isArray(plugin) && plugin[0] === 'expo-splash-screen'
      ? [plugin[0], { ...plugin[1], backgroundColor: palette.ink }]
      : plugin
  ),
  android: {
    ...config.android,
    adaptiveIcon: { ...config.android.adaptiveIcon, backgroundColor: palette.ink },
  },
});
