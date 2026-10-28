import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Icon } from '@/kit/Icon';
import { GatherFoods } from '@/features/menu/GatherFoods';
import { FoodResults, useFoodSearch } from '@/features/menu/FoodResults';
import { Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function ExploreScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(String(params.q || ''));
  useEffect(() => {
    if (params.q) setQuery(String(params.q));
  }, [params.q]);
  const [active, setActive] = useState('');
  const [gathered, setGathered] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setActive(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);
  const food = useFoodSearch(active);
  const words = active.split(/\s+/).filter(Boolean);
  const showGather = words.length > 0 && gathered !== active;

  return (
    <Page title="Recipes" subtitle="Search any food. One dish can open into more recipes and variations.">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderColor: colors.line }}>
        <Icon name="search" color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search any food"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Search any food"
          style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15 }}
        />
        {query.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQuery(''); setActive(''); }}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Filter by time, diet, or cuisine" onPress={() => router.push('/home/filters')} style={{ height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderColor: colors.line }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Filter</Text>
      </Pressable>
      </View>
      {showGather ? <GatherFoods key={active} groups={[{ label: 'Search', items: words }]} onDone={() => setGathered(active)} /> : (
      <FoodResults active={active} query={query} base="/explore/recipe" idleEmpty="Search a food. Recipes open from what you type." food={food} />
      )}
    </Page>
  );
}
