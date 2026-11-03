const { withPlugins } = require('@expo/config-plugins');

const withLiveKit = (config) => {
  // Add required permissions for iOS
  config.ios = {
    ...config.ios,
    infoPlist: {
      ...config.ios?.infoPlist,
      NSCameraUsageDescription: 'Camera access is required for video streaming',
      NSMicrophoneUsageDescription: 'Microphone access is required for audio streaming',
    },
  };

  // Add required permissions for Android
  config.android = {
    ...config.android,
    permissions: [
      ...(config.android?.permissions || []),
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
    ],
  };

  return config;
};

module.exports = withLiveKit; 