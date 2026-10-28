import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function CreateRecipeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [folder, setFolder] = useState('My recipes');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function save() {
    if (!title.trim()) {
      setMessage('Add a title.');
      return;
    }
    setBusy(true);
    try {
      const created = await chefApi.createFolder(folder.trim() || 'My recipes');
      await chefApi.saveToFolder(created.folder.id, {
        id: '',
        title: title.trim(),
        description: description.trim(),
        cuisine: '',
        diet: [],
        minutes: 0,
        servings: 1,
        difficulty: 'Easy',
        tags: [],
        image: '',
        author: 'You',
        ingredients: [],
        steps: [],
      });
      router.replace(`/cookbook/folder/${created.folder.id}`);
    } catch {
      setMessage("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Create a recipe">
      <Field label="Folder" value={folder} onChangeText={setFolder} />
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="Garden salad" suggest="food" />
      <Field label="Description" value={description} onChangeText={setDescription} />
      <Button label="Save recipe" loading={busy} onPress={save} />
      {message ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
    </Page>
  );
}
