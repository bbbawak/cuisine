import {suggestText} from '../../../shared/search-text';
import {searchSuggestions} from '../../../shared/search-suggestions';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { chefApi } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { studioApi, studioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';

export type SuggestKind = 'food' | 'cuisine' | 'ingredient' | 'any' | 'person';

export const UNITS = ['bag', 'bottle', 'bowl', 'bunch', 'can', 'cup', 'g', 'kg', 'l', 'ml', 'pcs', 'piece', 'plate', 'tbsp', 'tsp'];

type Words = { foods: string[]; cuisines: string[]; ingredients: string[] };

const empty: Words = { foods: [], cuisines: [], ingredients: [] };

function unique(values: string[]) {
  const seen = new Set<string>();
  const next: string[] = [];
  values.forEach((value) => {
    const name = value.trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    next.push(name);
  });
  return next.sort((a, b) => a.localeCompare(b));
}

const catalogPromise: Promise<Words> = chefApi.recipes().then((body) => {
  const foods: string[] = [];
  const cuisines: string[] = [];
  const ingredients: string[] = [];
  (body.recipes || []).forEach((recipe) => {
    if (recipe.title) foods.push(recipe.title);
    if (recipe.cuisine) cuisines.push(recipe.cuisine);
    (recipe.ingredients || []).forEach((item) => item.name && ingredients.push(item.name));
  });
  return { foods: unique(foods), cuisines: unique(cuisines), ingredients: unique(ingredients) };
}).catch(() => empty);

function useWords() {
  const [catalog, setCatalog] = useState<Words>(empty);
  const [pantry, setPantry] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    catalogPromise.then((words) => { if (live) setCatalog(words); });
    kitchen.pantry().then((items) => { if (live) setPantry(items.map((item) => item.name)); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const ingredients = unique([...catalog.ingredients, ...pantry]);
  return {
    food: catalog.foods,
    cuisine: catalog.cuisines,
    ingredient: ingredients,
    any: unique([...catalog.foods, ...catalog.cuisines, ...ingredients]),
  };
}

function usePeople(token: string) {
  const [rows, setRows] = useState<string[]>([]);
  useEffect(() => {
    const needle = token.trim().replace(/^@/, '');
    if (needle.length < 1) {
      setRows([]);
      return undefined;
    }
    let live = true;
    const timer = setTimeout(() => {
      studioYou().then((you) => studioApi.people(needle, you?.id || '')).then((body) => {
        if (!live) return;
        setRows(unique(body.people.map((person) => (person.username ? `@${person.username}` : person.name))).slice(0, 6));
      }).catch(() => { if (live) setRows([]); });
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [token]);
  return rows;
}

function piece(value: string, fill: 'all' | 'word' | 'list') {
  if (fill === 'word') {
    const match = value.match(/^(.*\s)?(\S*)$/);
    return { head: match?.[1] || '', token: match?.[2] || '' };
  }
  if (fill === 'list') {
    const cut = value.lastIndexOf(',');
    if (cut === -1) return { head: '', token: value.trim() };
    return { head: `${value.slice(0, cut + 1)} `, token: value.slice(cut + 1).trim() };
  }
  return { head: '', token: value.trim() };
}

export function matches(options:string[],token:string,min=1){return token.trim().length<min?[]:suggestText(options,token,true,6);}

export function Suggestions({
  value,
  kind = 'any',
  fill = 'all',
  options,
  onPick,
}: {
  value: string;
  kind?: SuggestKind;
  fill?: 'all' | 'word' | 'list';
  options?: string[];
  onPick: (next: string) => void;
}) {
  const { colors } = useTheme();
  const words = useWords();
  const { head, token } = piece(value, fill);
  const people = usePeople(kind === 'person' ? token : '');
  const pool = options || (kind === 'person' ? people : words[kind]);
  const shortList = Boolean(options && options.length <= 12);
  const metadata=options||kind==='person'?[]:searchSuggestions(token,[],12).filter(item=>kind==='food'?['dish','recipe'].includes(item.kind):kind==='ingredient'?item.kind==='ingredient':kind==='cuisine'?['country','cuisine','region','tradition'].includes(item.kind):true).map(item=>item.label);
  const shown=[...new Set([...matches(pool,token,1),...metadata])].slice(0,6);
  if (!shown.length) return null;
  return (
    <View style={{ gap: 4 }}>
      {shown.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="button"
          accessibilityLabel={option}
          onPress={() => onPick(`${head}${option}`)}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surfaceSoft }}
        >
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{option}</Text>
        </Pressable>
      ))}
    </View>
  );
}
