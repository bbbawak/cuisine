const { getDefaultConfig } = require('@expo/metro-config');

const defaultConfig = getDefaultConfig(__dirname);

defaultConfig.resolver.extraNodeModules = {
  'react-native': __dirname + '/node_modules/react-native',
  'react': __dirname + '/node_modules/react',
  '@babel/runtime': __dirname + '/node_modules/@babel/runtime',
};

defaultConfig.resolver.sourceExts = [...defaultConfig.resolver.sourceExts, 'mjs'];
defaultConfig.resolver.assetExts = [...defaultConfig.resolver.assetExts, 'lproj'];
defaultConfig.resolver.enableSymlinks = true;

module.exports = defaultConfig; 