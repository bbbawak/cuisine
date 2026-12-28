// The app never uses react-native-permissions, and it needs a newer Android SDK than this React Native builds with.
module.exports = { dependencies: { 'react-native-permissions': { platforms: { android: null } } } };
