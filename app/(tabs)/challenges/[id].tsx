import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function ChallengeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = React.useCallback(() => chefApi.challenges(), []);
  const { data, error, loading, reload } = useLoad(load);
  const item = data?.challenges.find((challenge) => challenge.id === id);

  async function join() {
    setBusy(true);
    try {
      await chefApi.joinChallenge(String(id));
      setMessage('You joined this challenge.');
      reload();
    } catch {
      setMessage("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title={item?.title || 'Challenge'}>
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} empty={!loading && !error && !item ? 'That challenge is gone.' : ''} onRetry={reload}>
        {item ? (
          <>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 }}>{item.description}</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{item.starts} · {item.ends}</Text>
            {item.sample ? (
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', lineHeight: 22 }}>This is a sample idea. It is not a live challenge, and nobody has joined it.</Text>
            ) : (
              <>
                <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{item.members === 1 ? '1 cook' : `${item.members} cooks`} · Reward: {item.reward}</Text>
                <Button label={item.joined ? 'Joined' : 'Join challenge'} loading={busy} disabled={item.joined} onPress={join} />
              </>
            )}
            {message ? <Text style={{ color: colors.success, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
          </>
        ) : null}
      </Status>
    </Page>
  );
}
