import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { G, Path, Ellipse } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

// A faint line drawing of kitchen tools, repeated behind every page.
// It sits under the cards and does not catch taps.
const UTENSILS = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240" fill="none" stroke="#183E2D" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" opacity="0.08">
  <ellipse cx="42" cy="36" rx="11" ry="15"/><path d="M42 51v40"/>
  <path d="M86 18v16M96 18v22M106 18v16M96 40v48"/>
  <path d="M168 20c10 12 10 30 0 44M168 20c-7 10-7 32 0 44M168 64v30"/>
  <path d="M48 150c-16 10-16 32 0 42 16-10 16-32 0-42zM48 192v32"/>
  <ellipse cx="150" cy="168" rx="16" ry="10"/><path d="M166 168h36"/>
</svg>`)}`;

function UtensilMark({ style, color }: { style: object; color: string }) {
  return (
    <Svg aria-hidden focusable={false} width={180} height={220} viewBox="0 0 180 220" style={style}>
      <G stroke={color} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Ellipse cx="36" cy="28" rx="12" ry="16" />
        <Path d="M36 44v52" />
        <Path d="M78 12v16M90 12v24M102 12v16M90 36v58" />
        <Path d="M140 16c12 14 12 34 0 50M140 16c-8 12-8 36 0 50M140 66v36" />
      </G>
    </Svg>
  );
}

export function BotanicalBackdrop() {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  const glow = dark
    ? 'radial-gradient(circle at 88% -8%, rgba(197,208,168,0.12), transparent 42%), radial-gradient(circle at -6% 108%, rgba(217,190,140,0.08), transparent 40%)'
    : 'radial-gradient(circle at 88% -8%, rgba(24,62,45,0.06), transparent 44%), radial-gradient(circle at -6% 108%, rgba(201,164,92,0.10), transparent 42%)';
  const ink = dark ? 'rgba(197,208,168,0.28)' : colors.accent;
  return (
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, overflow: 'hidden' }]}>
      {Platform.OS === 'web' ? (
        <View style={[StyleSheet.absoluteFill, { backgroundImage: `${glow}, url("${UTENSILS}")`, backgroundSize: 'auto, 240px 240px' } as object]} />
      ) : (
        <LinearGradient colors={[dark ? 'rgba(197,208,168,0.10)' : 'rgba(24,62,45,0.06)', 'transparent']} style={[StyleSheet.absoluteFill, { height: 420 }]} />
      )}
      {Platform.OS === 'web' ? null : (
        <>
          <UtensilMark color={ink} style={{ position: 'absolute', right: -30, top: 120, opacity: dark ? 0.05 : 0.07 }} />
          <UtensilMark color={ink} style={{ position: 'absolute', left: -40, bottom: 40, opacity: dark ? 0.04 : 0.06, transform: [{ rotate: '-18deg' }] }} />
        </>
      )}
    </View>
  );
}
