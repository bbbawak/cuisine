import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ingredientLine, matchIngredient } from '../../../shared/ingredients';
import { useTheme } from '@/theme/ThemeProvider';

type Product = { code: string; name: string; brand: string; quantity: string; sourceUrl: string };

// The pantry, the kitchen, and the grocery list share one ingredient name.
// Packaged products are loaded only when asked. Store prices are never filled in.
export function IngredientLink({ name, products = false }: { name: string; products?: boolean }) {
  const { colors } = useTheme();
  const record = matchIngredient(name);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Product[] | null>(null);
  const [note, setNote] = useState('');
  if (!record) return null;
  async function load() {
    setOpen(true);
    setNote('');
    try {
      const body = await requestJson<{ products: Product[] }>(`${getApiUrl()}/api/ingredients/products?ingredient=${encodeURIComponent(record.name)}`, {}, 'Packaged products could not be loaded.', 12000);
      setRows(body.products || []);
    } catch (error) {
      setRows([]);
      setNote(error instanceof Error ? error.message : 'Packaged products could not be loaded.');
    }
  }
  return <View style={{ gap: 4 }}>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 12, lineHeight: 16 }}>{ingredientLine(record)}</Text>
    {products ? <Pressable accessibilityRole="button" accessibilityLabel={`Packaged products for ${record.name}`} onPress={load} style={{ minHeight: 32, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>Packaged products</Text></Pressable> : null}
    {open && note ? <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 16 }}>{note}</Text> : null}
    {open && rows && !rows.length && !note ? <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 16 }}>No packaged product matched {record.name}. Kroger, Walmart, and Publix prices are not connected.</Text> : null}
    {open && rows?.map((product) => <Text key={product.code} style={{ color: colors.textMuted, fontSize: 12, lineHeight: 16 }}>{[product.brand, product.name, product.quantity].filter(Boolean).join(' · ')}. Open Food Facts. Not a store price.</Text>)}
  </View>;
}
