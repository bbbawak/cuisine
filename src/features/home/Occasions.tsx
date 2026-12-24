import { DestinationHeading } from '@/kit/DestinationHeading';
import { useWindowDimensions } from '@/kit/appWindow';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { recipes } from '../../../backend/data.js';
import { occasionMenus } from '../../../shared/occasion-menus.js';
import { Choice, DishPhoto, Page } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import type { Recipe } from '@/lib/chefApi';
import { canDisplayRecipePhoto } from '../../../shared/dish-photo-fit';
import { cardTime } from '@/lib/time';
import { Button } from '@/kit/Button';
import { VerificationNote } from '@/kit/VerifiedCreator';
import { useTheme } from '@/theme/ThemeProvider';

const groups = [
  { name: 'Celebrations', titles: ['Thanksgiving', 'Christmas', 'New Year\'s', 'Easter', 'Fourth of July', 'Halloween', 'Valentine\'s Day', 'St. Patrick\'s Day', 'Mardi Gras', 'Juneteenth', 'Kwanzaa', 'Super Bowl', 'Cinco de Mayo', 'Oktoberfest', 'Father\'s Day', 'Ramadan', 'Iftar', 'Suhoor', 'Eid', 'Lunar New Year', 'Diwali', 'Hanukkah', 'Passover', 'Nowruz'] },
  { name: 'Seasons', titles: ['Spring meals', 'Harvest cooking', 'Winter meals', 'Warming meals', 'Summer meals'] },
  { name: 'Gatherings', titles: ['Birthdays', 'Weddings', 'Anniversaries', 'Date night', 'Potlucks', 'Picnics', 'Barbecues'] },
  { name: 'Everyday occasions', titles: ['Family meals', 'Brunch'] },
];

const menus = occasionMenus as Record<string, [string, string[]][]>;
const dishCount = (title: string) => (menus[title] || []).flatMap(([, ids]) => ids).filter(id => byId.has(id)).length;
const byId = new Map((recipes as Recipe[]).map(recipe => [recipe.id, recipe]));
const slug = (title: string) => title.toLowerCase().replace(/ /g, '-');
const coverChoice: Record<string, string> = {
  Thanksgiving: 'hol-roast-turkey',
  Christmas: 'hol-mince-pies',
  Ramadan: 'hol-harira',
  Iftar: 'hol-fattoush',
  Suhoor: 'hol-ful-medames',
  Eid: 'hol-lamb-biryani',
  'Lunar New Year': 'hol-dumplings',
  Diwali: 'hol-gulab-jamun',
  Hanukkah: 'hol-latkes',
  Passover: 'hol-matzo-ball-soup',
  Nowruz: 'hol-kuku-sabzi',
};
const covers = (title: string) => {
  const ids = [coverChoice[title], ...(menus[title] || []).flatMap(([, entries]) => entries)].filter(Boolean);
  return ids.map(id => byId.get(id)).find((recipe): recipe is Recipe => Boolean(recipe && canDisplayRecipePhoto(recipe)));
};
const tableSpread = ['hol-roast-turkey', 'hol-baked-macaroni', 'hol-pumpkin-pie', 'hol-glazed-ham', 'hol-gingerbread-cookies', 'hol-hoppin-john'];
const linenOf = (background: string) => (background === '#171816' ? '#2A2D26' : '#E7DCCB');
const savedKey = 'cuisine.occasion.saved.';

function Spread({ ids }: { ids: string[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const columns = width >= 980 ? 3 : width >= 680 ? 2 : 1;
  const recipes = ids.map(id => byId.get(id)).filter((recipe): recipe is Recipe => Boolean(recipe));
  if (!recipes.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 8, borderRadius: 28, backgroundColor: linenOf(colors.background) }}>
    {recipes.map(recipe => <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={recipe.title} onPress={() => router.push(`/home/recipe/${recipe.id}`)}
      style={({ pressed }) => ({ width: columns === 1 ? '100%' : undefined, flexBasis: columns === 3 ? '32%' : columns === 2 ? '48.5%' : undefined, flexGrow: columns === 1 ? 1 : 0, gap: 8, opacity: pressed ? 0.92 : 1 })}>
      <DishPhoto recipe={recipe} style={{ width: '100%', aspectRatio: 1, borderRadius: 18 }} />
      <View style={{ paddingHorizontal: 4, paddingBottom: 6, gap: 2 }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{recipe.title}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{recipe.cuisine} · {cardTime(recipe)}</Text>
      </View>
    </Pressable>)}
  </View>;
}

export function OccasionHighlights() {
  const router = useRouter();
  const { colors } = useTheme();
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 25 }}>Seasons & celebrations</Text>
    <ThanksgivingLead />
    <OccasionCards titles={['Christmas', 'Eid', 'Lunar New Year', 'Diwali']} />
    <Button label="Browse celebrations" variant="secondary" onPress={() => router.push('/home/occasions')} />
  </View>;
}

function ThanksgivingLead() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const cover = covers('Thanksgiving');
  const count = dishCount('Thanksgiving');
  const wide = width >= 720;
  return <Pressable accessibilityRole="link" accessibilityLabel="Thanksgiving, November 26" onPress={() => router.push({ pathname: '/home/occasions', params: { collection: 'thanksgiving' } })} style={({ pressed }) => ({ borderRadius: 24, overflow: 'hidden', borderWidth: 0, backgroundColor: colors.accentSoft, opacity: pressed ? 0.94 : 1 })}>
    <View style={{ flexDirection: wide ? 'row' : 'column' }}>
      {cover ? <DishPhoto recipe={cover} style={{ width: wide ? 300 : '100%', aspectRatio: 1 }} /> : null}
      <View style={{ flex: 1, padding: 20, gap: 8, justifyContent: 'center' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>November 26</Text>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: wide ? 32 : 28, lineHeight: wide ? 38 : 34 }}>The Thanksgiving table</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>The turkey, stuffing, gravy, cranberry sauce, sides, and pies, plus appetizers and what to do with the leftovers.</Text>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Open the menu →</Text>
      </View>
    </View>
  </Pressable>;
}

// What a collection holds, in the words of its own menu: "Mains, sides, desserts".
function summary(title: string) {
  const parts = (menus[title] || []).filter(([, ids]) => ids.some(id => byId.has(id))).map(([category]) => category.toLowerCase());
  if (!parts.length) return 'Recipes are still being written';
  const named = parts.slice(0, 3);
  const line = named.length > 1 ? `${named.slice(0, -1).join(', ')} & ${named[named.length - 1]}` : named[0];
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function OccasionCards({ titles }: { titles: string[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const columns = width >= 980 ? 4 : width >= 680 ? 3 : 2;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 22 }}>
    {titles.map(title => {
      const cover = covers(title);
      const count = dishCount(title);
      return <Pressable key={title} accessibilityRole="link" accessibilityLabel={title} accessibilityHint={count === 1 ? '1 recipe' : `${count} recipes`}
        onPress={() => router.push({ pathname: '/home/occasions', params: { collection: slug(title) } })}
        style={({ pressed }) => ({ width: columns === 4 ? '23%' : columns === 3 ? '31%' : '47%', flexGrow: 1, minWidth: 0, gap: 4, opacity: pressed ? 0.92 : 1 })}>
        <View style={{ width: '100%', aspectRatio: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
          {cover ? <DishPhoto decorative recipe={cover} style={{ width: '100%', height: '100%' }} /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12, backgroundColor: colors.accentSoft }}><Icon name="cal" color={colors.accent} size={30} /><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16, textAlign: 'center', marginTop: 8 }}>{title}</Text></View>}
        </View>
        <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17, lineHeight: 22, marginTop: 10 }}>{title}</Text>
        <Text numberOfLines={2} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 20 }}>{count ? summary(title) : 'Recipes are still being written'}</Text>
      </Pressable>;
    })}
  </View>;
}

export function Occasions() {
  const params = useLocalSearchParams<{ collection?: string | string[] }>();
  const collection = Array.isArray(params.collection) ? params.collection[0] : params.collection;
  const title = groups.flatMap(group => group.titles).find(name => slug(name) === collection);
  return title ? <Collection key={title} title={title} /> : <Directory />;
}

function Directory() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('Celebrations');
  const [savedTitles, setSavedTitles] = useState<string[]>([]);
  const [savedError, setSavedError] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    const titles = groups.flatMap(item => item.titles);
    AsyncStorage.multiGet(titles.map(title => savedKey + slug(title))).then(values => {
      if (!active) return;
      setSavedTitles(titles.filter((_, index) => values[index]?.[1] === '1'));
      setSavedError(false);
    }).catch(() => { if (active) setSavedError(true); });
    return () => { active = false; };
  }, []));
  const needle = query.trim().toLowerCase();
  const visible = !needle && group === 'Saved' ? savedTitles : groups.flatMap(item => (needle || item.name === group ? item.titles.filter(title => title.toLowerCase().includes(needle)) : []));
  const hero = covers('Thanksgiving');
  const wide = width >= 720;
  return <Page title="Browse celebrations" bare wide>
    <DestinationHeading icon="cal" title="Occasions" />
    <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, borderWidth: 0, backgroundColor: colors.surface, borderRadius: 999 }}>
      <Icon name="search" size={18} color={colors.textMuted} />
      <TextInput accessibilityLabel="Search occasions" placeholder="Search any holiday, season or gathering..." placeholderTextColor={colors.textMuted}
        value={query} onChangeText={setQuery}
        style={[{ flex: 1, minWidth: 0, minHeight: 52, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16 }, { outlineStyle: 'none' } as object]} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: wide ? 0 : -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: wide ? 0 : 20 }}>
      {groups.map(item => <Choice key={item.name} label={item.name} selected={!needle && group === item.name} onPress={() => { setGroup(item.name); setQuery(''); }} />)}
      <Choice label="Saved" selected={!needle && group === 'Saved'} onPress={() => { setGroup('Saved'); setQuery(''); }} />
    </ScrollView>
    <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 24, lineHeight: 30, letterSpacing: -0.6 }}>{needle ? 'Matching occasions' : group === 'Celebrations' ? 'Explore by celebration' : group}</Text>
    {visible.length ? <OccasionCards titles={visible} /> : <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>{!needle && group === 'Saved' ? (savedError ? 'Could not load saved collections.' : 'No saved collections yet.') : 'No occasions match this search.'}</Text>}
  </Page>;
}

function Collection({ title }: { title: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const key = savedKey + slug(title);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(value => {
      if (active) { setSaved(value === '1'); setReady(true); }
    }).catch(() => { if (active) setError('Could not load saved status.'); });
    return () => { active = false; };
  }, [key]);

  async function toggleSaved() {
    setSaving(true);
    setError('');
    try {
      if (saved) await AsyncStorage.removeItem(key);
      else await AsyncStorage.setItem(key, '1');
      setSaved(!saved);
    } catch {
      setError('Could not update this collection. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const count = dishCount(title);
  const cover = covers(title);
  const thanksgiving = title === 'Thanksgiving';
  const ask = (q: string) => router.push({ pathname: '/explore', params: { q, mode: 'all' } });
  const subtitle = count ? (thanksgiving ? `${count} recipes for the whole Thanksgiving table, from the turkey to the pies and the day after. Written for Cuisine, and not kitchen-tested.` : `${count} recipes in this collection. Written for Cuisine, and not kitchen-tested. Not every food served for this day.`) : 'This collection is awaiting curated recipes.';
  return <Page title={title} bare wide>
    {cover ? <View style={{ aspectRatio: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surfaceSoft, position: 'relative' }}>
      <DishPhoto decorative recipe={cover} style={{ width: '100%', aspectRatio: 1 }} />
      <View style={{ position: 'absolute', left: 14, right: 14, bottom: 14, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.clearDark, borderWidth: 1, borderColor: colors.glassLine }}>
        <Text style={{ color: '#F6F3EB', fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{title}</Text>
        <Text style={{ color: 'rgba(246,243,235,0.78)', fontFamily: 'Figtree_500Medium', fontSize: 13, marginTop: 2 }}>{count ? `${count} recipes` : 'Collection'}</Text>
      </View>
    </View> : null}
    <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 34, lineHeight: 40, letterSpacing: -0.8 }}>{thanksgiving ? 'Thanksgiving inspiration' : title}</Text>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 }}>{subtitle}</Text>
    {thanksgiving ? <View style={{ gap: 14 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 }}>Start with the bird, or a smaller one for a few people. Stuffing, sides, rolls, gravy, and pies follow below. A search with no stored recipe can still open a labeled AI draft.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Choice label="Small turkey for four" selected={false} onPress={() => ask('small turkey for four')} />
        <Choice label="No oven sides" selected={false} onPress={() => ask('no oven sides')} />
      </View>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>A smaller bird</Text>
      <Spread ids={['hol-turkey-legs', 'hol-roasted-turkey-breast', 'hol-bacon-wrapped-turkey-breast']} />
      <VerificationNote />
    </View> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {thanksgiving && byId.get('hol-roast-turkey') ? <View style={{ flexGrow: 1, flexBasis: 200 }}><Button label="Cook the turkey" onPress={() => router.push('/home/recipe/hol-roast-turkey')} /></View> : null}
      <View style={{ flexGrow: 1, flexBasis: 200 }}><Button label={saved ? 'Remove saved collection' : 'Save collection'} variant="secondary" disabled={!ready} loading={saving} onPress={toggleSaved} /></View>
      <View style={{ flexGrow: 1, flexBasis: 200 }}><Button label="Build a menu" onPress={() => router.push({ pathname: '/home/celebration', params: { occasion: title } })} /></View>
      <View style={{ flexGrow: 1, flexBasis: 200 }}><Button label="All celebrations" variant="secondary" onPress={() => router.push('/home/occasions')} /></View>
    </View>
    {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text> : null}
    {menus[title]?.map(([category, ids]) => <View key={category} style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>{category}</Text>
      <Spread ids={ids} />
    </View>)}
  </Page>;
}
