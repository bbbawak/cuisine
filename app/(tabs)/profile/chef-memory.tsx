import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { kitchen } from '@/lib/kitchen';
import { Field, Page, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function ChefMemoryScreen() {
  const { colors } = useTheme();
  const [draft, setDraft] = useState('');
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const text = await kitchen.notes();
    return text;
  }, []);
  const { data, loading } = useLoad(load);

  React.useEffect(() => {
    if (!loading && data !== null && !ready) {
      setDraft(data);
      setReady(true);
    }
  }, [data, loading, ready]);

  async function save() {
    // "Saved" only after the note reads back the same from this device.
    try {
      await kitchen.saveNotes(draft);
      const back = await kitchen.notes();
      setMessage(back === draft ? 'Saved on this device.' : 'The note could not be saved on this device. Please try again.');
    } catch {
      setMessage('The note could not be saved on this device. Please try again.');
    }
  }

  return (
    <Page title="Chef memory" subtitle="Allergies, dislikes, and the way you like your rice.">
      <Field label="Notes" value={draft} onChangeText={setDraft} placeholder="No peanuts. Extra garlic." />
      <Button label="Save notes" onPress={save} />
      {message ? <Text style={{ color: colors.success, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
    </Page>
  );
}
