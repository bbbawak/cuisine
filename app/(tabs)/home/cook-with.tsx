import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { Page } from '@/features/menu/ui';
import { kitchen } from '@/lib/kitchen';
import { useTheme } from '@/theme/ThemeProvider';

export default function CookWithScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [note, setNote] = useState('');

  async function fromKitchen() {
    const items = await kitchen.pantry();
    const names = [...new Set(items.map((item) => item.name).filter(Boolean))];
    if (!names.length) {
      setNote('My Kitchen is empty. Add foods yourself, or open Pantry and put foods in first.');
      return;
    }
    router.push({ pathname: '/home/results', params: { ingredients: names.join(','), pantry: '1' } });
  }

  return (
    <Page title="Cook with what I have" subtitle="Add the foods yourself, or use what is already in My Kitchen.">
      <Button label="Add foods myself" onPress={() => router.push('/home/ingredients')} />
      <Button label="Use My Kitchen" variant="secondary" onPress={fromKitchen} />
      {note ? <Text style={{ color: colors.textMuted, lineHeight: 21 }}>{note}</Text> : null}
    </Page>
  );
}
