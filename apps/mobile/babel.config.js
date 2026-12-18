const nativeBottomSheet = require('./scripts/babel/native-bottom-sheet');

module.exports = function (api) {
  const isNative = api.caller((caller) => caller?.platform === 'android' || caller?.platform === 'ios');
  return {
    presets: ['babel-preset-expo'],
    plugins: isNative ? [nativeBottomSheet] : [],
  };
};
