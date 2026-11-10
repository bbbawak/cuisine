import { useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { studioApi } from '@/lib/studio';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function DuetScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(() => studioApi.board(), []);
  const { data, error, loading, reload } = useLoad(load);
  const people = data?.cooks || [];

  // An invite is a Cook Together room with that person as co-host; it is sent when the room is created.
  function invite(name: string) {
    router.push(`/studio/host?cohost=${encodeURIComponent(name)}`);
  }

  return (
    <Page title="Duet" subtitle="Pick someone to cook with. You choose the recipe next, and they get the invite when the room opens.">
      <Status loading={loading} error={error ? "Couldn't load cooks." : ''} empty={!loading && !error && !people.length ? 'No accounts on this server yet.' : ''} onRetry={reload}>
        <View style={{ gap: 10 }}>
          {people.map((person) => (
            <View key={person.name} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{person.name}</Text>
              <Text style={{ color: colors.textMuted }}>@{person.username} · {person.cooks} {person.cooks === 1 ? 'cook' : 'cooks'}</Text>
              <Button label="Invite to cook together" variant="secondary" onPress={() => invite(person.username ? `@${person.username}` : person.name)} />
            </View>
          ))}
        </View>
      </Status>
    </Page>
  );
}
