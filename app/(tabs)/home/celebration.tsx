import { pantryReadiness } from '../../../shared/pantry-match';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { quantity } from '@/lib/planGroceries';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, PlanDay } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { Choice, Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { formatMinutes } from '@/lib/time';

export default function CelebrationScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ occasion?: string }>();
  const [occasion, setOccasion] = useState(() => String(params.occasion || '').slice(0, 120));
  const [guests, setGuests] = useState('8');
  const [selectedDishes,setSelectedDishes]=useState<string[]>([]);
  const [adding,setAdding]=useState(false);
  const [plannedGuests,setPlannedGuests]=useState(0);
  const [saved, setSaved] = useState('');
  const [dishes, setDishes] = useState<PlanDay[]>([]);
  const [note, setNote] = useState('');
  const [countdown, setCountdown] = useState<{ when: string; text: string }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const chosen=dishes.filter(dish=>selectedDishes.includes(dish.id));
  async function plan() {
    if(!Number.isInteger(Number(guests))||Number(guests)<1||Number(guests)>100){setError('Enter a guest count from 1 to 100.');return;}
    setBusy(true);
    setError('');
    try {
      const life = await kitchen.life();
      const result = await chefApi.celebrate({ occasion, guests, life, maxMinutes: life.maxMinutes });
      setDishes(result.dishes || []);setSelectedDishes([]);setPlannedGuests(result.guests || Number(guests));setSaved('');
      setNote(result.note || '');
      setCountdown(result.countdown || []);
      if (!result.dishes?.length) setError('No recipes with an ingredient list fit this celebration.');
    } catch {
      setError('The celebration plan did not come back. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Plan an occasion" subtitle="Suggested dishes people commonly cook for this occasion. Not every tradition, and not kitchen-tested. Review the dishes and portions for your guests.">
      <Field label="Occasion" value={occasion} onChangeText={setOccasion} placeholder="Name your gathering" />
      <Field label="Guests" value={guests} onChangeText={setGuests} placeholder="8" />
      <Button label="Plan the menu" loading={busy} onPress={plan} />
      {error ? <Text style={{ color: colors.error, lineHeight: 20 }}>{error}</Text> : null}
      {note ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text> : null}
      {dishes.map((dish) => (
        <View key={dish.id} style={{gap:8}}><Choice label={`Include ${dish.title}`} selected={selectedDishes.includes(dish.id)} onPress={()=>{setSelectedDishes(old=>old.includes(dish.id)?old.filter(id=>id!==dish.id):[...old,dish.id]);setSaved('');}}/><Pressable key={dish.id} accessibilityRole="button" accessibilityLabel={dish.title} onPress={() => dish.id && router.push(`/home/recipe/${dish.id}`)} style={{ backgroundColor: colors.clearLight, borderColor: colors.glassLine, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22, lineHeight: 28 }}>{dish.title}</Text>
          <Text style={{ color: colors.textMuted }}>{[dish.cuisine, dish.minutes ? `${formatMinutes(dish.minutes)} total` : ''].filter(Boolean).join(' · ')}</Text>
          {dish.check ? <Text style={{ color: colors.warning, lineHeight: 20 }}>{dish.check}</Text> : null}
        </Pressable></View>
      ))}
      {countdown.map((item) => (
        <View key={item.when} style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item.when}</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{item.when==='On the day' ? chosen.length ? 'Follow the timing and any soaking or resting instructions on each selected recipe.' : 'Choose your dishes before scheduling preparation.' : item.text}</Text>
        </View>
      ))}
      {dishes.length ? <Button loading={adding} disabled={!selectedDishes.length} label={selectedDishes.length?`Add ingredients for ${selectedDishes.length} selected ${selectedDishes.length===1?'dish':'dishes'} · ${plannedGuests} guests`:'Select dishes to build your shopping list'} variant="secondary" onPress={async () => {
        if(adding)return;setAdding(true);
        try {
          const [pantry,preferences]=await Promise.all([kitchen.pantry(),kitchen.discoveryPrefs()]);
          const ingredients=dishes.filter(dish=>selectedDishes.includes(dish.id)).flatMap(dish=>(dish.ingredients||[]).map(item=>{const base=Number(dish.recipeServings);const amount=quantity(item.amount);return {...item,amount:base&&Number.isFinite(amount)?String(amount*plannedGuests/base):item.amount};}));
          setSaved(await addPantryGroceries('gathering',pantryReadiness({servings:1,ingredients},pantry,{assumeStaples:preferences.assumeStaples})));
        } catch {setSaved('Could not update your shopping list. Please try again.');}finally{setAdding(false);}
      }} /> : null}
      {saved ? <Text style={{ color: colors.accent, lineHeight: 20 }}>{saved}</Text> : null}
      {chosen.length===1 ? <Button label={`Cook ${chosen[0].title} together`} variant="secondary" onPress={() => router.push(`/studio/host?recipe=${encodeURIComponent(chosen[0].id)}`)} /> : null}
    </Page>
  );
}
