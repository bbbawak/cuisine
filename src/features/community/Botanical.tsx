import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

// A plain ivory page behind every screen. The food photography carries the visual weight,
// so the backdrop stays quiet: no pattern, no tiles, no gradient blotches.
export function BotanicalBackdrop() {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
    />
  );
}
