import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function AddRecipeScreen() {
  const { folder } = useLocalSearchParams<{ folder?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [steps, setSteps] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function save() {
    if (!title.trim() || !folder) {
      setMessage(folder ? 'Add a title.' : 'Open a folder first.');
      return;
    }
    setBusy(true);
    try {
      await chefApi.saveToFolder(String(folder), {
        id: '',
        title: title.trim(),
        description: description.trim(),
        cuisine: '',
        diet: [],
        minutes: 0,
        servings: 0,
        difficulty: '',
        tags: [],
        image: '',
        author: 'You',
        ingredients: ingredients.split('\n').filter(Boolean).map((name) => ({ name, amount: '', unit: '' })),
        steps: steps.split('\n').filter(Boolean),
      });
      router.back();
    } catch {
      setMessage("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Add a recipe">
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="Sunday stew" suggest="food" />
      <Field label="Description" value={description} onChangeText={setDescription} />
      <Field label="Ingredients, one per line" value={ingredients} onChangeText={setIngredients} />
      <Field label="Steps, one per line" value={steps} onChangeText={setSteps} />
      <Button label="Save recipe" loading={busy} onPress={save} />
      {message ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
    </Page>
  );
}
