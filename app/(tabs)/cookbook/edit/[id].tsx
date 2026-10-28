import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, rememberedRecipe } from '@/lib/chefApi';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function EditRecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const existing = rememberedRecipe(String(id));
  const { colors } = useTheme();
  const [title, setTitle] = useState(existing?.title || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await chefApi.updateRecipe(String(id), title.trim());
      setMessage('Saved.');
    } catch {
      setMessage("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Edit recipe" subtitle={existing?.description}>
      <Field label="Title" value={title} onChangeText={setTitle} suggest="food" />
      <Button label="Save" loading={busy} onPress={save} />
      {message ? <Text style={{ color: message === 'Saved.' ? colors.success : colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
    </Page>
  );
}
