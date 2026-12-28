import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowDimensions } from '@/kit/appWindow';
import { Icon, IconName } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';

// A destination's title block: a large headline with quiet supporting text. The "feature" tone lays its actions out in a row.
export function DestinationHeading({ title, detail, children, icon, kicker, tone = 'plain' }: {
  title: string;
  icon?: IconName;
  detail?: string;
  kicker?: string;
  tone?: 'plain' | 'feature';
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const feature = tone === 'feature';
  const compact = useWindowDimensions().width < 600;

  return (
    <View style={[styles.panel, compact && { gap: 16 }]}>
      <View style={styles.copy}>
        {icon ? <Icon name={icon} size={compact ? 30 : 38} color={colors.accent} strokeWidth={1.8} /> : null}
        {kicker ? <Text style={[styles.kicker, { color: colors.accent }]}>{kicker}</Text> : null}
        <Text accessibilityRole="header" style={[styles.title, compact ? { fontSize: 40, lineHeight: 43, letterSpacing: -1.6 } : null, { color: colors.text }]}>{title}</Text>
        {detail ? <Text style={[styles.detail, compact ? { fontSize: 18, lineHeight: 25 } : null, { color: colors.textMuted }]}>{detail}</Text> : null}
      </View>
      {children ? <View style={[styles.actions, feature && styles.featureActions]}>{children}</View> : null}
    </View>
  );
}

// A pill for the title block: blue for the main action, gray for the second.
export function HeroAction({ label, icon, onPress, primary = false, disabled = false, accessibilityLabel }: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const ink = primary ? colors.onAccent : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.action, {
        backgroundColor: primary ? colors.accentFill : pressed ? colors.line : colors.surfaceSoft,
        opacity: disabled ? 0.5 : pressed && primary ? 0.85 : 1,
      }]}>
      {icon ? <Icon name={icon} size={18} color={ink} /> : null}
      <Text style={[styles.actionText, { color: ink, fontFamily: primary ? 'Inter_700Bold' : 'Inter_600SemiBold' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { paddingTop: 12, paddingBottom: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 24 },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 8 },
  kicker: { fontFamily: 'Inter_600SemiBold', fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 64, lineHeight: 67, letterSpacing: -2.9 },
  detail: { fontFamily: 'Inter_600SemiBold', fontSize: 21, lineHeight: 29, letterSpacing: -0.4, maxWidth: 640 },
  actions: { flexShrink: 1, alignItems: 'flex-start' },
  featureActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  action: { minHeight: 48, borderRadius: 999, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionText: { fontSize: 16 },
});
