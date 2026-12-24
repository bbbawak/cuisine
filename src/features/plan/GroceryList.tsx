import {useRouter} from 'expo-router';
import {readAmount} from '../../../shared/grocery-merge';
import {recipeHref} from '../../../shared/recipe-links';
import { editShoppingQuantity } from '@/lib/shopping';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ShopItem } from '@/lib/kitchen';
import { foodGroup } from '@/lib/pantry';
import { IngredientLink } from '@/features/pantry/IngredientLink';
import { IngredientMark } from '@/lib/marks';
import { useTheme } from '@/theme/ThemeProvider';

function money(value: number, currency: string) {
  try {
    return value.toLocaleString(undefined, { style: 'currency', currency });
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function GroceryList({ items, currency, onChange, onRemove }: { items: ShopItem[]; currency: string; onChange: (items: ShopItem[]) => void | boolean | Promise<void | boolean>; onRemove: (id: string) => void }) {
  const { colors } = useTheme();
  const router=useRouter();
  const [priceError, setPriceError] = useState('');
  const [pricing, setPricing] = useState(false);
  if (!items.length) return <Text style={{ color: colors.textMuted }}>Your shopping list is empty. Add an item, or choose meals in Plan.</Text>;
  const toggle = (item: ShopItem) => onChange(items.map((row) => (row.id === item.id ? { ...row, done: !row.done } : row)));
  // A price is zero or more. A negative or unreadable price is refused and the total does not change.
  const price = (item: ShopItem, text: string) => {
    const value = Number(text.replace(',', '.'));
    if (text.trim() && (!Number.isFinite(value) || value < 0)) { setPriceError(`${item.name}: a price must be a number of zero or more.`); return; }
    setPriceError('');
    onChange(items.map((row) => (row.id === item.id ? { ...row, price: text.trim() ? value : undefined } : row)));
  };
  const priced = items.filter((item) => typeof item.price === 'number');
  const total = priced.reduce((sum, item) => sum + (item.price || 0), 0);
  const left = items.filter((item) => !item.done).length;
  const groups = ['Produce', 'Protein', 'Dairy', 'Grains', 'Other'].map((group) => ({ group, rows: items.filter((item) => foodGroup(item.name) === group) })).filter((entry) => entry.rows.length);
  return (
    <View style={{ gap: 16 }}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line, flexDirection: 'row', alignItems: 'center' }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>{left ? `${left} to buy` : 'All bought'}</Text>
          <Text style={[styles.meta, { color: colors.textMuted, marginTop: 2 }]}>
            {priced.length ? `${money(total, currency)} from your prices · ${priced.length} of ${items.length} priced` : 'Add your own prices to estimate the total.'}
          </Text>
          {priceError ? <Text accessibilityLiveRegion="polite" style={[styles.meta, { color: colors.error, marginTop: 2 }]}>{priceError}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" onPress={() => setPricing(!pricing)} style={[styles.action, { borderColor: colors.line, backgroundColor: pricing ? colors.accentSoft : colors.surface }]}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{pricing ? 'Done' : 'Prices'}</Text>
        </Pressable>
      </View>
      {groups.map(({ group, rows }) => (
        <View key={group} style={{ gap: 8 }}>
          <Text style={[styles.label, { color: colors.textMuted }]}>{group}</Text>
          <View style={{ gap: 10 }}>
            {rows.map((item) => (
              <View key={item.id} style={[styles.shopRow, { backgroundColor: colors.surface, borderRadius: 18, padding: 12 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                <Pressable accessibilityRole="checkbox" aria-checked={item.done} accessibilityState={{ checked: item.done }} accessibilityLabel={`${item.name} ${item.amount}`} onPress={() => toggle(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 }}>
                  <IngredientMark name={item.name} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: item.done ? colors.textMuted : colors.text, fontFamily: 'Figtree_600SemiBold', textDecorationLine: item.done ? 'line-through' : 'none' }}>{item.name}</Text>
                    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{item.amount || 'Amount not written'}</Text>
                  </View>
                  <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{typeof item.price === 'number' ? money(item.price, currency) : 'Check price'}</Text>
                </Pressable>
                {(() => {
                  // The same food in the same unit from two places: say where each part comes from and the total to buy.
                  const unitOf = (row: ShopItem) => readAmount(row.amount).unit;
                  const same = items.filter((row) => !row.done && row.name.trim().toLowerCase() === item.name.trim().toLowerCase() && unitOf(row) === unitOf(item));
                  if (item.done || same.length < 2 || same[0].id !== item.id) return same.length >= 2 && !item.done ? <Text style={[styles.meta, { color: colors.textMuted, paddingLeft: 34 }]}>{item.source === 'plan' ? 'For your meal plan' : 'On your list'}</Text> : null;
                  const amounts = same.map(row => readAmount(row.amount).amount);
                  const total = amounts.every((amount): amount is number => amount !== null && amount > 0)
                    ? Number(amounts.reduce((sum, amount) => sum + amount, 0).toPrecision(8))
                    : null;
                  return <Text style={[styles.meta, { color: colors.text, paddingLeft: 34 }]}>{`${item.source === 'plan' ? 'For your meal plan' : 'On your list'} · ${same.length} rows for ${item.name.toLowerCase()}${total === null ? ' · review quantities' : ' · buy ' + [total, unitOf(item)].filter(Boolean).join(' ') + ' in total'}`}</Text>;
                })()}
                {item.recipeRefs?.map(reference=><Pressable key={reference.id} accessibilityRole="button" accessibilityLabel={`Open source recipe ${reference.title||''}`} onPress={()=>router.push(recipeHref(reference.id) as never)} style={{minHeight:44,justifyContent:'center',paddingLeft:34}}><Text style={{color:colors.accent,fontFamily:'Figtree_600SemiBold',fontSize:13}}>{reference.title||'View source recipe'} →</Text></Pressable>)}
                <IngredientLink name={item.name} products />
                </View>
                {pricing ? (
                  <PriceInput label={`Price for ${item.name}`} value={item.price} currency={currency} onSave={(text) => price(item, text)} />
                ) : null}
                <AmountField item={item} onSave={async (text) => onChange(editShoppingQuantity(items, item.id, text))} />
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} onPress={() => onRemove(item.id)} style={{ minHeight: 44, paddingLeft: 10, justifyContent: 'center' }}><Text style={{ color: colors.textMuted }}>Remove</Text></Pressable>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function AmountField({ item, onSave }: { item: ShopItem; onSave: (amount: string) => Promise<void | boolean> | void | boolean }) {
  const { colors } = useTheme();
  const [text, setText] = useState(item.amount);
  const [error, setError] = useState('');
  React.useEffect(() => setText(item.amount), [item.amount, item.id]);
  return (
    <View style={{ width: 108 }}>
      <TextInput accessibilityLabel={`Amount for ${item.name}`} value={text} onChangeText={(value) => { setText(value); setError(''); }} onBlur={() => { if (text.trim() === item.amount) return; Promise.resolve().then(() => onSave(text)).then((accepted) => { if (accepted === false) setError('Could not save.'); }).catch((problem) => setError(problem instanceof Error && problem.message ? problem.message : 'Could not save.')); }} maxLength={80} placeholder="800 g" placeholderTextColor={colors.textMuted} style={{ minHeight: 40, borderWidth: 1, borderColor: error ? colors.error : colors.line, borderRadius: 10, paddingHorizontal: 10, color: colors.text, backgroundColor: colors.surface, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }} />
      {error ? <Text style={{ color: colors.error, fontSize: 11, marginTop: 2 }}>{error}</Text> : null}
    </View>
  );
}

function PriceInput({ label, value, currency, onSave }: { label: string; value?: number; currency: string; onSave: (text: string) => void }) {
  const { colors } = useTheme();
  const [text, setText] = useState(typeof value === 'number' ? String(value) : '');
  React.useEffect(() => setText(typeof value === 'number' ? String(value) : ''), [value]);
  return (
    <TextInput accessibilityLabel={label} value={text} onChangeText={setText} onBlur={() => onSave(text)} onSubmitEditing={() => onSave(text)} keyboardType="decimal-pad" placeholder={currency} placeholderTextColor={colors.textMuted} style={[styles.price, { color: colors.text, backgroundColor: colors.surfaceSoft }]} />
  );
}


const styles = StyleSheet.create({
  label: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  meta: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  price: { width: 76, height: 36, borderRadius: 10, paddingHorizontal: 10, marginLeft: 10, fontFamily: 'Figtree_600SemiBold', fontSize: 14, textAlign: 'right' },
  card: { borderWidth: 0, borderRadius: 20, padding: 4, gap: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1 },
  list: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
