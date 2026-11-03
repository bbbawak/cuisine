import { activeShoppingItem } from '@/lib/shopping';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { GroceryList } from '@/features/plan/GroceryList';
import { kitchen, ShopItem } from '@/lib/kitchen';
import { Field, Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

// One shopping checklist, reached from Plan and individual recipes.
export default function ShoppingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [name, setName] = useState('');
  const [amount,setAmount]=useState('');const [adding,setAdding]=useState(false);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const [list, prefs] = await Promise.all([kitchen.shop(), kitchen.planPrefs()]);
    setItems(list);
    return { currency: prefs.currency || 'USD' };
  }, []);
  const { data, loading, error, reload } = useLoad(load);
  const visited = React.useRef(false);
  useFocusEffect(useCallback(() => { if (visited.current) reload(); else visited.current = true; }, [reload]));

  async function save(next: ShopItem[]) {
    try { await kitchen.saveShop(next); setItems(next); setMessage(''); return true; }
    catch { setMessage('Could not save your shopping list. Please try again.'); return false; }
  }
  async function add() {
    const title = name.trim();
    if (!title) return;
    if(adding)return;if(activeShoppingItem(items,title)){setMessage('Already on your list. Use Edit to review its quantity.');return;}
    setAdding(true);try{if(await save([...items,{id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,name:title,amount:amount.trim(),done:false}])){setName('');setAmount('');}}finally{setAdding(false);}
  }
  return (
    <Page title="Shopping list" subtitle="Buy what your meals need. Planned meals and recipe additions share this list.">
      <View style={{ gap: 10 }}>
        <Field label="Add an item" value={name} onChangeText={setName} placeholder="Tomatoes" suggest="ingredient" />
        <Field label="Quantity (optional)" value={amount} onChangeText={setAmount} placeholder="3 pieces, 500 g…" />
        <Button label="Add item" variant="secondary" loading={adding} disabled={!name.trim()||adding} onPress={add} />
      </View>
      {message ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{message}</Text> : null}
      <Status loading={loading} error={error ? "Couldn't load your shopping list." : ''} onRetry={reload}>
        <GroceryList items={items} currency={data?.currency || 'USD'} onChange={save} onRemove={(id) => save(items.filter((item) => item.id !== id))} />
      </Status>
      {items.some((item) => item.done) ? <View style={{ gap: 10 }}>
        <Button label="Put bought items in My Kitchen" onPress={() => router.push({ pathname: '/profile/pantry', params: { add: 'shop' } })} />
        <Button label="Clear bought items" variant="secondary" onPress={() => save(items.filter((item) => !item.done))} />
      </View> : null}
    </Page>
  );
}
