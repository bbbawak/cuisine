import React from 'react';
import { Text } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export function DeviceCheck() {
  const { colors } = useTheme();
  return <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>Open this page in the browser to check the camera and microphone. Nothing is broadcast until you start the session.</Text>;
}
