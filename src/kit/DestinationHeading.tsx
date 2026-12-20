import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';

export function DestinationHeading({ title, detail, children, icon }: {
  title: string;
  icon?: IconName;
  detail?: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();

  return (
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {icon ? <View style={[styles.medallion, { backgroundColor: colors.accentSoft }]} accessible={false}>
        <Icon name={icon} size={23} color={colors.accent} />
      </View> : null}
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
        {detail ? <Text style={[styles.detail, { color: colors.textMuted }]}>{detail}</Text> : null}
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 24, borderWidth: 1, padding: 20, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  medallion: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 6 },
  title: { fontFamily: 'Fraunces_600SemiBold', fontSize: 34, lineHeight: 40, letterSpacing: -0.9 },
  detail: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 },
  actions: { flexShrink: 1, alignItems: 'flex-start' },
});
