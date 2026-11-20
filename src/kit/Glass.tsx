import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { useReduceTransparency } from '@/kit/useReduceTransparency';

type Tone = 'light' | 'dark' | 'strong' | 'darkStrong';
type Kind = 'clear' | 'frosted';

// Clear = real alpha transparency (food shows through, no blur).
// Frosted = optional milky blur for rare cases that need it.
// Cook Mode, ingredients, steps, and safety stay on solid surfaces — never pass them through Glass.
export function Glass({
  children,
  tone = 'dark',
  kind = 'clear',
  style,
  blur = 16,
  radius: corner = radius.glass,
}: {
  children?: React.ReactNode;
  tone?: Tone;
  kind?: Kind;
  style?: StyleProp<ViewStyle>;
  blur?: number;
  radius?: number;
}) {
  const { colors } = useTheme();
  const reduceTransparency = useReduceTransparency();
  const dark = tone.startsWith('dark');

  if (reduceTransparency) {
    const solid = dark ? colors.midnight : colors.surface;
    return (
      <View style={[styles.base, { backgroundColor: solid, borderColor: dark ? colors.glassLineDark : colors.line, borderRadius: corner }, style]}>
        {children}
      </View>
    );
  }

  const clearFill =
    tone === 'darkStrong' ? colors.clearDarkStrong
      : tone === 'dark' ? colors.clearDark
        : tone === 'strong' ? colors.clearLightStrong
          : colors.clearLight;
  const frostFill =
    tone === 'strong' ? colors.glassStrong
      : tone === 'dark' ? colors.glassDark
        : tone === 'darkStrong' ? colors.glassDarkStrong
          : colors.glass;
  const fill = kind === 'clear' ? clearFill : frostFill;
  const border = dark ? colors.glassLine : colors.glassLine;
  const frost = kind === 'frosted' && Platform.OS === 'web'
    ? ({
        backdropFilter: `blur(${blur}px) saturate(1.1)`,
        WebkitBackdropFilter: `blur(${blur}px) saturate(1.1)`,
      } as object)
    : ({ backdropFilter: 'none', WebkitBackdropFilter: 'none' } as object);

  return (
    <View style={[styles.base, { backgroundColor: fill, borderColor: border, borderRadius: corner }, Platform.OS === 'web' ? frost : null, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    overflow: 'hidden',
  },
});
