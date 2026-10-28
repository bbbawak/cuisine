import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Field, MenuRow, Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function CookbookScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = React.useCallback(() => chefApi.folders(), []);
  const { data, error, loading, reload } = useLoad(load);

  async function create() {
    const title = name.trim();
    if (!title) return;
    setBusy(true);
    setMessage('');
    try {
      await chefApi.createFolder(title);
      setName('');
      setMessage('Folder created.');
      reload();
    } catch {
      setMessage("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  const folders = data?.folders || [];
  return (
    <Page title="My Cookbook" subtitle="Folders stay on this device.">
      <Field label="New folder" value={name} onChangeText={setName} placeholder="Weeknight dinners" />
      <Button label="Create folder" loading={busy} onPress={create} />
      {message ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} empty={!loading && !error && folders.length === 0 ? 'Your cookbook is empty.' : ''} onRetry={reload}>
        <View style={{ gap: 10 }}>
          {folders.map((folder) => (
            <MenuRow key={folder.id} title={folder.name} body="Open folder" onPress={() => router.push(`/cookbook/folder/${folder.id}`)} />
          ))}
        </View>
      </Status>
      <Button label="Create a recipe" variant="secondary" onPress={() => router.push('/cookbook/create')} />
    </Page>
  );
}
