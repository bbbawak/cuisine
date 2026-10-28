import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Icon } from '@/kit/Icon';
import { GatherFoods } from '@/features/menu/GatherFoods';
import { FoodResults, useFoodSearch } from '@/features/menu/FoodResults';
import { Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function SearchScreen() {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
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
    <Page title="Search" subtitle="Any food. A dish, then more recipes and variations.">
      <View style={{ height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderColor: colors.line }}>
        <Icon name="search" color={colors.textMuted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search any food" placeholderTextColor={colors.textMuted} style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15 }} />
        {query.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQuery(''); setActive(''); }}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {showGather ? <GatherFoods key={active} groups={[{ label: 'Search', items: words }]} onDone={() => setGathered(active)} /> : (
      <FoodResults active={active} query={query} base="/home/recipe" idleEmpty="Search a food. Recipes open from what you type." food={food} />
      )}
    </Page>
  );
}
