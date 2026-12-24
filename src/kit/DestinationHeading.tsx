import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Glass } from '@/kit/Glass';
import { LinearGradient } from 'expo-linear-gradient';
import { useWindowDimensions } from '@/kit/appWindow';
import { Icon, IconName } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';

// A destination's title block. The "feature" tone is the dark premium hero used on Home, Plan, Kitchen and Community.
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
    <Glass kind="frosted" tone={feature?'darkStrong':'strong'} blur={24} radius={28} style={[styles.panel,feature?styles.featurePanel:{borderColor:colors.line},compact&&{paddingVertical:18,paddingHorizontal:16,gap:12}]}>
      {feature?<LinearGradient pointerEvents="none" colors={[colors.wash,colors.washEnd,colors.wash]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFillObject}/>:null}
      <View style={styles.top}>
        {icon ? <View style={[styles.medallion, { backgroundColor: feature ? 'rgba(255,255,255,0.08)' : colors.accentSoft }]} accessible={false}>
          <Icon name={icon} size={23} color={feature ? colors.lime : colors.accent} />
        </View> : null}
        <View style={styles.copy}>
          {kicker ? <Text style={[styles.kicker, { color: feature ? colors.lime : colors.accent }]}>{kicker}</Text> : null}
          <Text accessibilityRole="header" style={[styles.title, compact && { fontSize: 30, lineHeight: 37 }, { color: feature ? colors.washInk : colors.text }]}>{title}</Text>
          {detail ? <Text style={[styles.detail, { color: feature ? colors.washMuted : colors.textMuted }]}>{detail}</Text> : null}
        </View>
      </View>
      {children ? <View style={[styles.actions, feature && styles.featureActions]}>{children}</View> : null}
    </Glass>
  );
}

// A button sized for the feature hero: lime for the main action, a soft glass fill for the second.
export function HeroAction({ label, icon, onPress, primary = false, disabled = false, accessibilityLabel }: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const ink = primary ? colors.wash : colors.washInk;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.action, {
        backgroundColor: primary ? colors.lime : pressed ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)',
        opacity: disabled ? 0.5 : pressed && primary ? 0.85 : 1,
      }]}>
      {icon ? <Icon name={icon} size={18} color={ink} /> : null}
      <Text style={[styles.actionText, { color: ink, fontFamily: primary ? 'Figtree_700Bold' : 'Figtree_600SemiBold' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 28, borderWidth: 1, paddingVertical: 22, paddingHorizontal: 22, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  featurePanel: { borderWidth: 1, borderRadius: 28, paddingVertical: 26, paddingHorizontal: 26, gap: 18 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, flexGrow: 1, flexShrink: 1, flexBasis: 220 },
  medallion: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 6 },
  kicker: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { fontFamily: 'Fraunces_600SemiBold', fontSize: 38, lineHeight: 45, letterSpacing: -0.8 },
  detail: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 },
  actions: { flexShrink: 1, alignItems: 'flex-start' },
  featureActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', flexBasis: '100%', flexShrink: 0 },
  action: { minHeight: 48, borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionText: { fontSize: 15 },
});
