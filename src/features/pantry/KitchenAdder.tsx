import { ingredientChoices, placeIngredient, storageFor } from '../../../shared/kitchen-drop';
import { IngredientMark, ingredientPicture } from '@/lib/marks';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen, PantryItem, PantryLocation } from '@/lib/kitchen';
import { useReduceMotion } from '@/kit/useReduceMotion';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

const PLACES: { id: PantryLocation; label: string }[] = [
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Pantry' },
];
const SOUND_KEY = 'chefbuddy.kitchenSound';
let recipes: Recipe[] = [];
let recipesReady: Promise<void> | null = null;
let audio: AudioContext | null = null;
let lastSound = 0;

function loadRecipes() {
  recipesReady = recipesReady || chefApi.recipes().then((body) => { recipes = body.recipes || []; }).catch(() => undefined);
  return recipesReady;
}

function armAudio() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const Context = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return;
  audio = audio || new Context();
  void audio.resume();
}

function playPop() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const now = performance.now();
  if (now - lastSound < 160) return;
  lastSound = now;
  if (!audio || audio.state !== 'running') return;
  const time = audio.currentTime;
  const tone = audio.createOscillator();
  const level = audio.createGain();
  tone.type = 'sine';
  tone.frequency.setValueAtTime(620, time);
  level.gain.setValueAtTime(0.0001, time);
  level.gain.exponentialRampToValueAtTime(0.035, time + 0.02);
  level.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
  tone.connect(level).connect(audio.destination);
  tone.start(time);
  tone.stop(time + 0.13);
}

function dropIcon(from: HTMLElement, to: HTMLElement, picture: string) {
  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  const node = document.createElement('div');
  node.textContent = picture || '•';
  node.setAttribute('aria-hidden', 'true');
  node.style.cssText = `position:fixed;left:${start.left}px;top:${start.top}px;z-index:40;pointer-events:none;font-size:28px;transition:transform 320ms cubic-bezier(.2,.7,.2,1),opacity 320ms`;
  document.body.appendChild(node);
  requestAnimationFrame(() => { node.style.transform = `translate(${end.left - start.left}px,${end.top - start.top}px) scale(.72)`; });
  setTimeout(() => node.remove(), 380);
}

export function KitchenAdder({ items, onItems, onSaved }: { items: PantryItem[]; onItems: (items: PantryItem[]) => void; onSaved: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const input = useRef<TextInput>(null);
  const places = useRef<Partial<Record<PantryLocation, HTMLElement | null>>>({});
  const latest = useRef(items);
  const saving = useRef(Promise.resolve());
  const ownNote = useRef(false);
  latest.current = items;
  useEffect(() => { if (ownNote.current) { ownNote.current = false; return; } setNote(''); }, [items]);
  const [typed, setTyped] = useState('');
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<PantryLocation | ''>('');
  const [sound, setSound] = useState(true);
  const [pulse, setPulse] = useState<PantryLocation | ''>('');
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const choices = ingredientChoices(typed, recipes, 6);
  const ink = { color: colors.text, fontFamily: 'Figtree_600SemiBold' as const };
  const chip = { minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: colors.surface };

  useEffect(() => { void loadRecipes().then(() => setReady(true)); AsyncStorage.getItem(SOUND_KEY).then((value) => { if (value === 'off') setSound(false); }).catch(() => undefined); }, []);
  useEffect(() => { setActive(0); }, [typed]);

  function add(name: string, from?: HTMLElement | null) {
    armAudio();
    const location = picked || storageFor(name);
    const placeLabel = PLACES.find((place) => place.id === location)?.label || 'kitchen';
    const optimistic = placeIngredient(latest.current, { name, location, id: `pan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` });
    if (optimistic.status === 'already') {
      ownNote.current = true;
      setNote(`${optimistic.item?.name || name} is already in the ${placeLabel}.`);
      setTyped('');
      input.current?.focus();
      return;
    }
    if (optimistic.status !== 'added' || !optimistic.item) return;
    latest.current = optimistic.items;
    onItems(optimistic.items);
    setTyped('');
    setPulse(location);
    setTimeout(() => setPulse(''), 420);
    const target = places.current[location];
    if (!reduce && Platform.OS === 'web' && from?.getBoundingClientRect && target?.getBoundingClientRect) dropIcon(from, target, ingredientPicture(name));
    input.current?.focus();
    const item = optimistic.item;
    saving.current = saving.current.then(async () => {
      const stored = await kitchen.pantry();
      const result = placeIngredient(stored, { name: item.name, location, id: item.id });
      if (result.status !== 'added' || !result.item) {
        latest.current = stored;
        onItems(stored);
        ownNote.current = true;
        setNote(`${item.name} is already in the ${placeLabel}.`);
        return;
      }
      const saved = await kitchen.commitPantry(result.items, `Added ${result.item.name} to the ${location}`);
      if (!saved) {
        const fresh = await kitchen.pantry();
        latest.current = fresh;
        onItems(fresh);
        setPulse('');
        ownNote.current = true;
        setNote(`${item.name} was not saved.`);
        return;
      }
      latest.current = result.items;
      onItems(result.items);
      if (sound) playPop();
      ownNote.current = true;
      setNote(`${result.item.name} is in the ${placeLabel}. Amount is not set yet.`);
      onSaved();
    }).catch(async () => {
      const fresh = await kitchen.pantry().catch(() => latest.current);
      latest.current = fresh;
      onItems(fresh);
      setPulse('');
      ownNote.current = true;
      setNote(`${item.name} was not saved.`);
    });
  }

  function move(key: string, event?: { preventDefault: () => void }) {
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event?.preventDefault();
      if (!choices.length) return;
      setActive((value) => (value + (key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length);
    } else if (key === 'Enter' && choices[active]) {
      event?.preventDefault();
      add(choices[active].name);
    } else if (key === 'Escape') setTyped('');
  }

  const counts = { fridge: 0, freezer: 0, pantry: 0 };
  items.forEach((item) => { const place = item.location || 'pantry'; if (place in counts) counts[place] += 1; });

  return <View style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <Text style={{ ...ink, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Add ingredients</Text>
      <Pressable accessibilityRole="switch" aria-checked={sound} accessibilityState={{ checked: sound }} onPress={() => { const next = !sound; setSound(next); void AsyncStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); }} style={chip}><Text style={ink}>{sound ? 'Sound on' : 'Sound off'}</Text></Pressable>
    </View>
    <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Where should it go? The suggestion is a starting point.</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {PLACES.map((place) => <Pressable key={place.id} accessibilityRole="button" accessibilityState={{ selected: picked === place.id }} onPress={() => setPicked(picked === place.id ? '' : place.id)} ref={(node) => { places.current[place.id] = node as unknown as HTMLElement; }} style={[chip, (picked === place.id || pulse === place.id) ? { backgroundColor: colors.accentSoft, borderColor: colors.accent } : null]}><Text style={ink}>{place.label}</Text></Pressable>)}
    </View>
    <TextInput ref={input} value={typed} onChangeText={setTyped} blurOnSubmit={false} accessibilityLabel="Add an ingredient" placeholder="Type an ingredient" placeholderTextColor={colors.textMuted} onKeyPress={(event) => { const key = (event as { key?: string }).key || event.nativeEvent.key; move(key, event as { preventDefault: () => void }); }} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface, fontFamily: 'Figtree_400Regular' }} />
    {typed.trim() && !choices.length ? <Text style={{ color: colors.textMuted }}>{ready ? 'No matching ingredient is in the recipe catalog yet.' : 'Loading ingredients…'}</Text> : null}
    {choices.map((choice, index) => {
      const place = picked || choice.location;
      const label = PLACES.find((item) => item.id === place)?.label;
      return <Pressable key={choice.name} accessibilityRole="button" accessibilityState={{ selected: index === active }} accessibilityLabel={`${choice.name}, add to ${label}`} onPress={(event) => void add(choice.name, event.currentTarget as unknown as HTMLElement)} style={{ minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: index === active ? colors.accent : colors.line, backgroundColor: index === active ? colors.accentSoft : colors.surface, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IngredientMark name={choice.name} />
        <Text style={{ ...ink, flex: 1 }}>{choice.name}</Text>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add to {label}</Text>
      </Pressable>;
    })}
    {/* Counts appear once something is stored; three zeros only add noise. */}
    {items.length ? <View style={{ flexDirection: 'row', gap: 8 }}>
      {PLACES.map((place) => <View key={place.id} style={{ flex: 1, borderRadius: 16, borderWidth: 1, borderColor: pulse === place.id ? colors.accent : colors.line, backgroundColor: pulse === place.id ? colors.accentSoft : colors.surface, padding: 12 }}>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>{place.label}</Text>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28 }}>{counts[place.id]}</Text>
      </View>)}
    </View> : null}
    {note ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>{note}</Text> : null}
  </View>;
}
