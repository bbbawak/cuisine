import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Choice, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const DIETS = ['Any', 'Vegan', 'Vegetarian', 'Gluten-Free'];
const TIMES = ['Any', '5', '10', '15', '20', '30', '45', '60'];

export default function FiltersScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [diet, setDiet] = useState('Any');
  const [cuisine, setCuisine] = useState('');
  const [time, setTime] = useState('Any');
  const [difficulty, setDifficulty] = useState('');

  return (
    <Page title="Find by filters" subtitle="Minutes are the total time written on the recipe. Hands-on time is not stored. Saved allergies still apply.">
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Diet</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {DIETS.map((item) => <Choice key={item} label={item} selected={diet === item} onPress={() => setDiet(item)} />)}
      </View>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Cuisine</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>Type any cuisine. It does not have to be one already in the kitchen.</Text>
      <TextInput value={cuisine} onChangeText={setCuisine} placeholder="Any cuisine" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 18, paddingVertical: 8 }} />
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Minutes</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TIMES.map((item) => <Choice key={item} label={item === 'Any' ? 'Any' : `${item} min`} selected={time === item} onPress={() => setTime(item)} />)}
      </View>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Difficulty</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>Type any level, such as easy, beginner, intermediate, or advanced.</Text>
      <TextInput value={difficulty} onChangeText={setDifficulty} placeholder="Any difficulty" placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 18, paddingVertical: 8 }} />
      <Button label="Generate" onPress={() => router.push({ pathname: '/home/results', params: { diet, cuisine: cuisine.trim() || 'Any', time, difficulty: difficulty.trim() || 'Any' } })} />
    </Page>
  );
}
