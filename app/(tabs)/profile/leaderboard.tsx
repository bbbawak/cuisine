import { ResultPager, useResultPage } from '@/kit/ResultPager';
import React from 'react';
import { Text, View } from 'react-native';
import { studioApi } from '@/lib/studio';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function LeaderboardScreen() {
  const { colors } = useTheme();
  const load = React.useCallback(() => studioApi.board(), []);
  const { data, error, loading, reload } = useLoad(load);
  const cooks = data?.cooks || [];
  const page = useResultPage(cooks, 12);
  return (
    <Page title="Leaderboard" subtitle="Accounts on this server, ordered by public cooks they hosted. There is no separate points score.">
      <Status loading={loading} error={error ? "Couldn't load cooks." : ''} empty={!loading && !error && cooks.length === 0 ? 'No accounts on this server yet.' : ''} onRetry={reload}>
        <View style={{ gap: 8 }}>
          {page.items.map((person, index) => (
            <View key={person.username} style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ width: 28, color: colors.text, fontFamily: 'Figtree_700Bold' }}>{page.index * 12 + index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{person.name}</Text>
                <Text style={{ color: colors.textMuted }}>@{person.username}</Text>
              </View>
              <Text style={{ color: colors.textMuted }}>{person.cooks} {person.cooks === 1 ? 'cook' : 'cooks'}</Text>
            </View>
          ))}
        </View>
        <ResultPager page={page} label="cooks" />
      </Status>
    </Page>
  );
}
