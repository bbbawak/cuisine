import React from 'react';
import { Text } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export function WebStage(_props: { token: string; url: string; publish: boolean }) {
  const { colors } = useTheme();
  return <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>Open this session in the browser to use the camera. Comments and the recipe still work here.</Text>;
}
