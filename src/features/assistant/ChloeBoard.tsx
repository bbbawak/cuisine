import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PantryItem, ShopItem } from '@/lib/kitchen';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/tokens';

const SPICE = /pepper|salt|cumin|cinnamon|spice|herb|basil|thyme|oregano|paprika|turmeric|ginger|garlic|curry|nutmeg|clove|bay|seasoning/i;
const DRINK = /juice|soda|water|milk|tea|coffee|wine|beer|drink|cola|smoothie/i;

const PLACES = [
  { id: 'fridge', label: 'Refrigerator' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'spices', label: 'Spices' },
  { id: 'drinks', label: 'Drinks' },
] as const;

function atPlace(item: PantryItem, place: (typeof PLACES)[number]['id']) {
  if (place === 'spices') return SPICE.test(item.name);
  if (place === 'drinks') return DRINK.test(item.name);
  return (item.location || 'pantry') === place;
}

function money(value: number) {
  return `$${value.toFixed(2)}`;
}

export function KitchenGlance({ items }: { items: PantryItem[] }) {
  const {colors}=useTheme();const styles=React.useMemo(()=>boardStyles(colors),[colors]);
  const [place, setPlace] = useState<(typeof PLACES)[number]['id'] | ''>('');
  const shown = place ? items.filter((item) => atPlace(item, place)) : [];
  return (
    <View style={styles.block} accessibilityLabel="Your kitchen">
      <Text style={styles.kicker}>Your kitchen</Text>
      <Text style={styles.note}>Counts are what is stored on this account.</Text>
      {PLACES.map((entry) => {
        const count = items.filter((item) => atPlace(item, entry.id)).length;
        const open = place === entry.id;
        return (
          <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${entry.label}, ${count} ${count === 1 ? 'item' : 'items'}`} onPress={() => setPlace(open ? '' : entry.id)} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{entry.label}</Text>
              <Text style={styles.meta}>{count} {count === 1 ? 'item' : 'items'}</Text>
            </View>
            <Text style={styles.meta}>{open ? 'Hide' : 'Open'}</Text>
          </Pressable>
        );
      })}
      {place ? (shown.length ? shown.map((item) => (
        <View key={item.id} style={styles.item}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.meta}>{[item.amount, item.unit].filter(Boolean).join(' ') || 'Amount not written'}</Text>
        </View>
      )) : <Text style={styles.meta}>Nothing stored there.</Text>) : null}
    </View>
  );
}

export function BasketGlance({ title, items }: { title: string; items: ShopItem[] }) {
  const {colors}=useTheme();const styles=React.useMemo(()=>boardStyles(colors),[colors]);
  const priced = items.filter((item) => typeof item.price === 'number');
  const subtotal = priced.reduce((sum, item) => sum + Number(item.price), 0);
  return (
    <View style={styles.block} accessibilityLabel={`Cuisine list ${title}`}>
      <Text style={styles.kicker}>Cuisine list</Text>
      <Text style={styles.name}>{title}</Text>
      <Text style={styles.note}>Saved in Cuisine. This is not a store order.</Text>
      {items.map((item) => (
        <View key={item.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.meta}>{item.amount || 'Amount not written'}</Text>
          </View>
          <Text style={styles.name}>{typeof item.price === 'number' ? money(item.price) : 'Check price'}</Text>
        </View>
      ))}
      <Text style={styles.meta}>{items.length && priced.length === items.length ? `Subtotal ${money(subtotal)}` : 'A total appears when every line has a price you entered.'}</Text>
    </View>
  );
}

function boardStyles(colors:ThemeColors){return StyleSheet.create({
  block: { gap: 8, paddingVertical: 8 },
  kicker: { color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 13, letterSpacing: 0.3 },
  name: { color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 },
  meta: { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, marginTop: 2 },
  note: { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  item: { paddingHorizontal: 8, gap: 2 },
});
}
