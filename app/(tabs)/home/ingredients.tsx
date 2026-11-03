import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Suggestions } from '@/features/menu/complete';
import { RecipeLookup } from '@/features/search/RecipeLookup';
import { Choice, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const STARTERS = ['Tomato', 'Onion', 'Rice', 'Spinach', 'Chicken', 'Eggs', 'Garlic'];

export default function IngredientsScreen() {
  const router = useRouter();
  const { colors, scheme } = useTheme();
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState('');

  function toggle(name: string) {
    setPicked((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  function addCustom() {
    const name = custom.trim();
    if (!name || picked.includes(name)) return;
    setPicked((current) => [...current, name]);
    setCustom('');
  }

  const extras = picked.filter((item) => !STARTERS.includes(item));

  return (
    <Page title="By ingredients" subtitle="Pick what you have. Next you'll see meals you can cook now, and meals that still need a few things.">
      <View
        style={{
          width: '100%',
          backgroundColor: colors.surface,
          borderColor: colors.line,
          borderWidth: 1,
          borderRadius: 28,
          padding: 20,
          gap: 16,
          shadowColor: '#2A1630',
          shadowOpacity: scheme === 'dark' ? 0 : 0.06,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 10 },
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>What you have</Text>
          {picked.length ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear ingredients" onPress={() => { setPicked([]); setCustom(''); }} hitSlop={8}>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STARTERS.concat(extras).map((item) => (
            <Choice key={item} label={item} selected={picked.includes(item)} onPress={() => toggle(item)} />
          ))}
        </View>
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Add your own</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              value={custom}
              onChangeText={setCustom}
              onSubmitEditing={addCustom}
              placeholder="Plantain"
              placeholderTextColor={colors.textMuted}
              style={{
                flex: 1,
                height: 48,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.background,
                color: colors.text,
                paddingHorizontal: 14,
                fontFamily: 'Figtree_400Regular',
                fontSize: 16,
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add ingredient"
              onPress={addCustom}
              style={{
                height: 48,
                paddingHorizontal: 18,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: custom.trim() ? colors.text : colors.surfaceSoft,
              }}
            >
              <Text style={{ color: custom.trim() ? colors.background : colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Add</Text>
            </Pressable>
          </View>
          <Suggestions value={custom} kind="ingredient" onPick={setCustom} />
          <RecipeLookup query={custom} onQuery={setCustom} label="Recipes for this dish" />
        </View>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>
          {picked.length ? picked.join(', ') : 'Nothing selected yet.'}
        </Text>
        <Button
          label="Find recipes"
          disabled={picked.length === 0}
          onPress={() => router.push({ pathname: '/home/results', params: { ingredients: picked.join(',') } })}
        />
      </View>
    </Page>
  );
}
