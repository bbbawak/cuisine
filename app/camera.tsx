import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function CameraScreen() {
  const { colors } = useTheme();
  const [seen, setSeen] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask() {
    if (!seen.trim()) return;
    setBusy(true);
    setError('');
    try {
      const result = await chefApi.assistant([
        { role: 'system', content: 'You are Chef Nala. The cook is describing what is in the pan. Give the next step.' },
        { role: 'user', content: seen.trim() },
      ]);
      setReply(result.reply);
    } catch {
      setError('Failed to get assistant reply.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Show your meal" subtitle="Describe what is in the pan. The camera itself is not available yet.">
      <Field label="What do you see?" value={seen} onChangeText={setSeen} placeholder="Browned onions and a red sauce" />
      <Button label="Ask Chef Nala" loading={busy} onPress={ask} />
      {error ? <Text style={{ color: colors.error }}>{error}</Text> : null}
      {reply ? <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 }}>{reply}</Text> : null}
    </Page>
  );
}
