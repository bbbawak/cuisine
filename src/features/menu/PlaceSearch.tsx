import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { DishSuggestion, kitchen } from '@/lib/kitchen';
import { CountryMark } from '@/lib/marks';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';

export type Place = { code: string; name: string };
export type CatalogDish = { name: string; countries: string[]; shared: boolean; recipeId: string; recipe: boolean };

type Hits = { countries: Place[]; dishes: CatalogDish[]; country: Place | null };

const empty: Hits = { countries: [], dishes: [], country: null };

export function useDiscover(q: string, countryCode: string) {
  const [hits, setHits] = useState<Hits>(empty);
  useEffect(() => {
    const needle = q.trim();
    if (!needle && !countryCode) {
      setHits(empty);
      return undefined;
    }
    let live = true;
    const controller = new AbortController();
    setHits(empty);
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (needle) params.set('q', needle);
      if (countryCode) params.set('country', countryCode);
      fetch(`${getApiUrl()}/api/discover?${params.toString()}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error('Discovery unavailable');
          return response.json();
        })
        .then((body) => { if (live) setHits(body); })
        .catch(() => { if (live) setHits(empty); });
    }, 120);
    return () => {
      live = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [q, countryCode]);
  return hits;
}

export function PlaceSearch({
  query,
  country,
  hits,
  base,
  onCountry,
  onClearCountry,
}: {
  query: string;
  country: Place | null;
  hits: Hits;
  base: string;
  onCountry: (place: Place) => void;
  onClearCountry: () => void;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const [note, setNote] = useState('');
  const [ideas, setIdeas] = useState<DishSuggestion[]>([]);
  const [draft, setDraft] = useState('');
  useEffect(() => {
    kitchen.suggestions().then(setIdeas).catch(() => setIdeas([]));
  }, [country?.code]);
  const mine = country ? ideas.filter((idea) => idea.countryCode === country.code) : [];
  const countries = country ? [] : hits.countries;
  const dishes = hits.dishes;
  if (!query.trim() && !country) return null;

  function openDish(dish: CatalogDish) {
    if (dish.recipeId) {
      router.push(`${base}/${dish.recipeId}`);
      return;
    }
    setNote(`${dish.name} is in the catalog. A recipe is not written yet.`);
  }

  return (
    <View style={{ gap: 10 }}>
      {country ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: colors.accentFill }}>
            <CountryMark code={country.code} />
            <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold' }}>{country.name}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Clear country" onPress={onClearCountry}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>All countries</Text>
          </Pressable>
        </View>
      ) : null}
      {countries.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Countries</Text>
          {countries.map((place) => (
            <Pressable key={place.code} accessibilityRole="button" accessibilityLabel={`${place.name}, country`} onPress={() => { setNote(''); onCountry(place); }} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
              <CountryMark code={place.code} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{place.name}</Text>
                <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>Country</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
      {dishes.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Dishes</Text>
          {dishes.map((dish) => (
            <Pressable key={dish.name} accessibilityRole="button" accessibilityLabel={dish.recipe ? dish.name : `${dish.name}, no recipe yet`} onPress={() => openDish(dish)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{dish.name}</Text>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>
                {dish.recipe ? 'Recipe' : 'No recipe written yet'}
                {dish.shared ? ` · Cooked in ${dish.countries.join(', ')}` : ''}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {mine.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Your suggestions</Text>
          {mine.map((idea) => (
            <View key={idea.id} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{idea.name}</Text>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>Suggested by you. Not published in the recipe catalog. A recipe is not written yet.</Text>
            </View>
          ))}
        </View>
      ) : null}
      {country && !dishes.length ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{`No dish names are indexed for ${country.name}${query.trim() ? ' with that spelling' : ''} yet. Try another spelling or browse the published recipe catalog. A name you add stays on this device.`}</Text>
          <TextInput value={draft} onChangeText={setDraft} placeholder={`Suggest a ${country.name} dish`} placeholderTextColor={colors.textMuted} accessibilityLabel={`Suggest a ${country.name} dish`} style={{ minHeight: 44, color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontFamily: 'Figtree_500Medium', fontSize: 16 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Save dish suggestion" onPress={async () => {
            const name = draft.trim();
            if (!name) return;
            const next = await kitchen.saveSuggestion({ name, countryCode: country.code, countryName: country.name });
            setIdeas(next);
            setDraft('');
            setNote(`${name} is saved on this phone. It is not a verified catalog dish, and no recipe was written.`);
          }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.accentSoft }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Save suggestion</Text>
          </Pressable>
        </View>
      ) : null}
      {note ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>{note}</Text> : null}
    </View>
  );
}
