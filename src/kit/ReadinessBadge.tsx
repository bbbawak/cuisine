import { readinessOf } from '../../shared/readiness-status';
import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

type Review = { ready: boolean; missing: { name: string }[]; unknown: { name: string }[] };
export type Readiness = 'ready' | 'check' | 'missing';

// Three states, each with its own mark, colour and words, so none relies on colour alone:
// ready (everything and its amount is confirmed), check (the foods are there, an amount is not known),
// missing (named foods or amounts are short).
export { readinessOf } from '../../shared/readiness-status';

export function ReadinessBadge({ review, detail = false }: { review: Review; detail?: boolean }) {
  const { colors } = useTheme();
  const status = readinessOf(review);
  const look = status.state === 'ready' ? { mark: '✓', ink: colors.success, fill: colors.successSoft }
    : status.state === 'check' ? { mark: '?', ink: colors.text, fill: colors.goldSoft }
    : { mark: '!', ink: colors.warning, fill: colors.warningSoft };
  return <View accessible accessibilityLabel={`${status.label}${status.detail ? `: ${status.detail}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, borderWidth:1, borderColor:look.ink, backgroundColor: look.fill }}>
    <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: look.ink, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.surface, fontFamily: 'Figtree_700Bold', fontSize: 10, lineHeight: 12 }}>{look.mark}</Text>
    </View>
    <Text numberOfLines={1} style={{ flexShrink: 1, color: look.ink, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>{status.label}{detail && status.detail ? <Text style={{ fontFamily: 'Figtree_500Medium' }}>{` · ${status.detail}`}</Text> : null}</Text>
  </View>;
}
