import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { useReduceTransparency } from '@/kit/useReduceTransparency';

type Tone = 'light' | 'dark' | 'strong' | 'darkStrong';
type Kind = 'clear' | 'frosted';

// Clear glass preserves the actual background. Frosting uses web backdrop filtering
// only where available. Essential text and controls should use strong tones or solid panels.
export function Glass({
  children,
  tone = 'dark',
  kind = 'clear',
  style,
  blur = 18,
  radius: corner = radius.glass,
  ...viewProps
}: Omit<ViewProps, 'style'> & {
  tone?: Tone;
  kind?: Kind;
  style?: StyleProp<ViewStyle>;
  blur?: number;
  radius?: number;
}) {
  const { colors } = useTheme();
  const reduceTransparency = useReduceTransparency();
  const dark = tone.startsWith('dark');
  const canFrost = Platform.OS === 'web' && typeof CSS !== 'undefined'
    && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'));
  const solid = reduceTransparency || (kind === 'frosted' && !canFrost);
  const clearFill = tone === 'darkStrong' ? colors.clearDarkStrong
    : tone === 'dark' ? colors.clearDark : tone === 'strong' ? colors.clearLightStrong : colors.clearLight;
  const frostFill = tone === 'strong' ? colors.glassStrong
    : tone === 'dark' ? colors.glassDark : tone === 'darkStrong' ? colors.glassDarkStrong : colors.glass;
  const fill = solid ? (dark ? colors.midnight : colors.surface) : kind === 'clear' ? clearFill : frostFill;
  const border = dark ? colors.glassLineDark : colors.line;
  const amount = Math.max(0, Math.min(32, blur));
  const filter = !solid && kind === 'frosted' && canFrost
    ? `blur(${amount}px) saturate(1.15)` : 'none';
  const effect = Platform.OS === 'web' ? ({ backdropFilter: filter, WebkitBackdropFilter: filter } as object) : null;
  return <View {...viewProps} style={[styles.base, { borderRadius: corner, borderColor: border }, style, { backgroundColor: fill }, effect]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, overflow: 'hidden' },
});
