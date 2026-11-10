import { GeneratedDish } from '@/features/search/GeneratedDish';
import { Page } from '@/features/menu/ui';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';

export default function PreparingRecipe() {
  const params = useLocalSearchParams<{ q?: string }>();
  const query = String(params.q || '');
  return (
    <Page title="Recipe">
      <GeneratedDish query={query} enabled />
    </Page>
  );
}
