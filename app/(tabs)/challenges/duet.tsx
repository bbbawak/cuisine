import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function DuetScreen() {
  const { colors } = useTheme();
  const [sent, setSent] = useState('');
  const load = React.useCallback(() => chefApi.leaderboard(), []);
  const { data, error, loading, reload } = useLoad(load);
  const people = (data?.leaderboard || []).filter((person) => !person.you);

  async function invite(name: string) {
    try {
      await chefApi.like(name);
      setSent(`Invite sent to ${name}.`);
    } catch {
      setSent("Couldn't save that.");
    }
  }

  return (
    <Page title="Duet" subtitle="Pick someone to cook with.">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <View style={{ gap: 10 }}>
          {people.map((person) => (
            <View key={person.name} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{person.name}</Text>
              <Text style={{ color: colors.textMuted }}>{person.points} points</Text>
              <Button label="Invite" variant="secondary" onPress={() => invite(person.name)} />
            </View>
          ))}
        </View>
      </Status>
      {sent ? <Text style={{ color: colors.success, fontFamily: 'Figtree_500Medium' }}>{sent}</Text> : null}
    </Page>
  );
}
