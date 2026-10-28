import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function EventsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [going, setGoing] = useState<string[]>([]);
  const load = React.useCallback(() => chefApi.events(), []);
  const { data, error, loading, reload } = useLoad(load);
  const events = data?.events || [];

  return (
    <Page title="Events">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} empty={!loading && !error && events.length === 0 ? 'No events this week.' : ''} onRetry={reload}>
        <View style={{ gap: 10 }}>
          {events.map((event) => (
            <View key={event.id} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{event.title}</Text>
              <Text style={{ color: colors.textMuted }}>{event.group} · {event.when}</Text>
              <Text style={{ color: colors.textMuted }}>{event.place}</Text>
              {event.kitchenId ? (
                <Button label="Open session" variant="secondary" onPress={() => router.push(`/explore/kitchen?id=${event.kitchenId}`)} />
              ) : (
                <Button
                  label={going.includes(event.id) ? 'Going' : "I'll be there"}
                  variant="secondary"
                  onPress={() => setGoing((current) => (current.includes(event.id) ? current : [...current, event.id]))}
                />
              )}
            </View>
          ))}
        </View>
      </Status>
    </Page>
  );
}
