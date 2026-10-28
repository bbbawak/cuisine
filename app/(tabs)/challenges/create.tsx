import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Choice, Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const LEVELS = ['Easy', 'Medium', 'Hard'];

export default function CreateChallenge() {
  const router = useRouter();
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState('Easy');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function save() {
    if (!title.trim()) {
      setMessage('Add a title.');
      return;
    }
    setBusy(true);
    try {
      const created = await chefApi.createChallenge({ title: title.trim(), description: description.trim(), difficulty });
      router.replace(`/challenges/${created.challenge.id}`);
    } catch {
      setMessage("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Create a challenge">
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="Week of soups" />
      <Field label="Description" value={description} onChangeText={setDescription} />
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Difficulty</Text>
      <ViewRow labels={LEVELS} selected={difficulty} onSelect={setDifficulty} />
      <Button label="Publish" loading={busy} onPress={save} />
      {message ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
    </Page>
  );
}

function ViewRow({ labels, selected, onSelect }: { labels: string[]; selected: string; onSelect: (value: string) => void }) {
  return (
    <React.Fragment>
      {labels.map((label) => (
        <Choice key={label} label={label} selected={selected === label} onPress={() => onSelect(label)} />
      ))}
    </React.Fragment>
  );
}
