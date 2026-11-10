import {useRouter} from 'expo-router';
import {recipeHref} from '../../../shared/recipe-links';
import { editShoppingQuantity } from '@/lib/shopping';
import { Sheet } from '@/kit/Sheet';
import { Button } from '@/kit/Button';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ShopItem } from '@/lib/kitchen';
import { foodGroup } from '@/lib/pantry';
import { IngredientLink } from '@/features/pantry/IngredientLink';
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
  const [editing,setEditing]=useState<ShopItem|null>(null);const [amount,setAmount]=useState('');const [saving,setSaving]=useState(false);const [editError,setEditError]=useState('');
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
            {priced.length ? `${money(total, currency)} from your prices · ${priced.length} of ${items.length} priced` : 'Add your own prices to see a total. Kroger, Walmart, and Publix prices are not connected.'}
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
          <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            {rows.map((item, index) => (
              <View key={item.id} style={[styles.shopRow, index ? { borderTopWidth: 1, borderTopColor: colors.line } : null]}>
                <View style={{ flex: 1, gap: 2 }}>
                <Pressable accessibilityRole="checkbox" aria-checked={item.done} accessibilityState={{ checked: item.done }} accessibilityLabel={`${item.name} ${item.amount}`} onPress={() => toggle(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
                  <View style={[styles.check, { borderColor: item.done ? colors.accentFill : colors.line, backgroundColor: item.done ? colors.accentFill : 'transparent' }]}>
                    {item.done ? <Text style={{ color: colors.onAccent, fontSize: 13, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
                  </View>
                  <Text style={{ flex: 1, color: item.done ? colors.textMuted : colors.text, fontFamily: 'Figtree_600SemiBold', textDecorationLine: item.done ? 'line-through' : 'none' }}>{item.name}</Text>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>{item.amount}</Text>
                </Pressable>
                {(() => {
                  // The same food in the same unit from two places: say where each part comes from and the total to buy.
                  const unitOf = (row: ShopItem) => String(row.amount).replace(/^[\d.,\/\s¼½¾⅓⅔⅛]+/, '').trim().toLowerCase();
                  const numberOf = (row: ShopItem) => Number(String(row.amount).match(/^\d+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
                  const same = items.filter((row) => !row.done && row.name.trim().toLowerCase() === item.name.trim().toLowerCase() && unitOf(row) === unitOf(item));
                  if (item.done || same.length < 2 || same[0].id !== item.id) return same.length >= 2 && !item.done ? <Text style={[styles.meta, { color: colors.textMuted, paddingLeft: 34 }]}>{item.source === 'plan' ? 'For your meal plan' : 'Added from a recipe'}</Text> : null;
                  const total = same.reduce((sum, row) => sum + (numberOf(row) || 0), 0);
                  return <Text style={[styles.meta, { color: colors.text, paddingLeft: 34 }]}>{`${item.source === 'plan' ? 'For your meal plan' : 'Added from a recipe'} · ${same.length} rows for ${item.name.toLowerCase()} · buy ${total} ${unitOf(item)} in total`}</Text>;
                })()}
                {item.recipeRefs?.map(reference=><Pressable key={reference.id} accessibilityRole="button" accessibilityLabel={`Open source recipe ${reference.title||''}`} onPress={()=>router.push(recipeHref(reference.id) as never)} style={{minHeight:44,justifyContent:'center',paddingLeft:34}}><Text style={{color:colors.accent,fontFamily:'Figtree_600SemiBold',fontSize:13}}>{reference.title||'View source recipe'} →</Text></Pressable>)}
                <IngredientLink name={item.name} products />
                </View>
                {pricing ? (
                  <PriceInput label={`Price for ${item.name}`} value={item.price} currency={currency} onSave={(text) => price(item, text)} />
                ) : typeof item.price === 'number' ? (
                  <Text style={[styles.meta, { color: colors.text, marginLeft: 10 }]}>{money(item.price, currency)}</Text>
                ) : null}
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit quantity for ${item.name}`} onPress={()=>{setEditing(item);setAmount(item.amount);setEditError('');}} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Text style={{color:colors.accent,fontFamily:'Figtree_600SemiBold',fontSize:12}}>Edit</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} onPress={() => onRemove(item.id)} style={{ minHeight: 44, paddingLeft: 10, justifyContent: 'center' }}><Text style={{ color: colors.textMuted }}>Remove</Text></Pressable>
              </View>
            ))}
          </View>
        </View>
      ))}
      <Sheet visible={Boolean(editing)} onClose={()=>{if(!saving)setEditing(null);}} title={`Quantity for ${editing?.name||'item'}`}><View style={{gap:14}}><Text style={{color:colors.textMuted,lineHeight:22}}>Enter the amount you intend to buy, including its unit.</Text><TextInput accessibilityLabel="Shopping quantity" value={amount} onChangeText={setAmount} maxLength={80} placeholder="For example, 3 pieces or 500 g" placeholderTextColor={colors.textMuted} style={{minHeight:50,borderWidth:1,borderColor:colors.line,borderRadius:12,paddingHorizontal:14,color:colors.text,fontFamily:'Figtree_400Regular'}}/>{editError?<Text style={{color:colors.error}}>{editError}</Text>:null}<Button label="Save quantity" loading={saving} disabled={saving} onPress={async()=>{if(!editing||saving)return;setSaving(true);try{const accepted=await onChange(editShoppingQuantity(items,editing.id,amount));if(accepted!==false)setEditing(null);else setEditError('Could not save the quantity. Try again.');}catch(problem){setEditError(problem instanceof Error&&problem.message?problem.message:'Could not save the quantity. Try again.');}finally{setSaving(false);}}}/></View></Sheet>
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
  label: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase' },
  meta: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  price: { width: 76, height: 36, borderRadius: 10, paddingHorizontal: 10, marginLeft: 10, fontFamily: 'Figtree_600SemiBold', fontSize: 14, textAlign: 'right' },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1 },
  list: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
