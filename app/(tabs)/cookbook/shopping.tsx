import { DestinationHeading } from '@/kit/DestinationHeading';
import { activeShoppingItem, shoppingQuantityError } from '@/lib/shopping';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { GroceryCheckout } from '@/features/plan/GroceryCheckout';
import { GroceryList } from '@/features/plan/GroceryList';
import { SharedGroceryLists } from '@/features/plan/SharedGroceryLists';
import { kitchen, ShopItem } from '@/lib/kitchen';
import { Field, Page, Status, useLoad } from '@/features/menu/ui';
import { useWindowDimensions } from '@/kit/appWindow';
import { useTheme } from '@/theme/ThemeProvider';

// One shopping checklist, reached from Plan and individual recipes.
export default function ShoppingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const wide = useWindowDimensions().width >= 1024;
  const { list, store, create } = useLocalSearchParams<{ list?: string; store?: string; create?: string }>();
  const [name, setName] = useState('');
  const [listTitle, setListTitle] = useState('');
  const [amount,setAmount]=useState('');const [adding,setAdding]=useState(false);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [message, setMessage] = useState('');
  const [showShared, setShowShared] = useState(false);
  const load = useCallback(async () => {
    const [shop, prefs, lists] = await Promise.all([kitchen.shop(), kitchen.planPrefs(), kitchen.groceryLists()]);
    setItems(shop);
    return { currency: prefs.currency || 'USD', lists };
  }, []);
  const { data, loading, error, reload } = useLoad(load);
  const visited = React.useRef(false);
  useFocusEffect(useCallback(() => { if (visited.current) reload(); else visited.current = true; }, [reload]));

  const selected = data?.lists.find(item => item.id === list);
  const currentItems = selected?.items || items;

  async function save(next: ShopItem[]) {
    try {
      if (selected) {
        await kitchen.saveGroceryList({ ...selected, items: next });
        reload();
      } else {
        await kitchen.saveShop(next);
        setItems(next);
      }
      setMessage('');
      return true;
    } catch { setMessage('Could not save your shopping list. Please try again.'); return false; }
  }

  async function createList() {
    const title = listTitle.trim();
    if (!title || adding) return;
    setAdding(true);
    try {
      const id = `list:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
      await kitchen.saveGroceryList({ id, title, savedAt: new Date().toISOString(), items: [] });
      setListTitle('');
      reload();
      router.replace({ pathname: '/cookbook/shopping', params: { list: id } });
    } catch { setMessage('Could not create your list.'); }
    finally { setAdding(false); }
  }

  async function add() {
    const title = name.trim();
    if (!title || adding) return;
    const problem = amount.trim() ? shoppingQuantityError(amount) : '';
    if (problem) { setMessage(problem); return; }
    if (activeShoppingItem(currentItems, title)) { setMessage('Already on your list. Use Edit to review its quantity.'); return; }
    setAdding(true);
    try {
      if (await save([...currentItems, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: title, amount: amount.trim(), done: false }])) {
        setName('');
        setAmount('');
      }
    } finally { setAdding(false); }
  }

  const addFields = <View style={{ gap: 12, padding: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-start' : undefined }}>
    <View style={{ flex: wide ? 2 : undefined, minWidth: 0 }}><Field label="Add an item" value={name} onChangeText={setName} placeholder="Tomatoes" suggest="ingredient" /></View>
    <View style={{ flex: wide ? 1 : undefined, minWidth: 0 }}><Field label="Quantity (optional)" value={amount} onChangeText={setAmount} placeholder="3 pieces, 500 g…" /></View>
    <View style={{ marginTop: wide ? 24 : 0 }}><Button label="Add item" fill={!wide} icon="plus" loading={adding} disabled={!name.trim() || adding} onPress={add} /></View>
  </View>;
  return (
    <Page title="Groceries" bare wide>
      <DestinationHeading icon="cart" title={selected?.title || 'Groceries'} detail={`${currentItems.filter(item => !item.done).length} items left · ${currentItems.filter(item => item.done).length} bought`}>
        {!list && create !== '1' ? <Button label="New list" fill={false} compact onPress={() => router.setParams({ create: '1' })} /> : null}
      </DestinationHeading>
      {list && !selected ? (
        <View style={{ gap: 8 }}>
          <Button label="Back to grocery lists" variant="secondary" onPress={() => router.replace('/cookbook/shopping')} />
          <Status loading={loading} error={error ? "Couldn't load this grocery list." : ''} onRetry={reload}>
            <Text style={{ color: colors.textMuted }}>This grocery list isn’t available here.</Text>
          </Status>
        </View>
      ) : selected ? (
        <View style={{ gap: 8 }}>
          <Button label="Back to grocery lists" variant="secondary" onPress={() => router.replace('/cookbook/shopping')} />
          <Text style={{ color: colors.textMuted }}>{new Date(selected.savedAt).toLocaleString()}</Text>
          {addFields}
          <GroceryList items={selected.items} currency={data?.currency || 'USD'} onChange={save} onRemove={id => save(selected.items.filter(item => item.id !== id))} />
          {selected.items.some(item => !item.done) ? <GroceryCheckout items={selected.items} title={selected.title} preferredStore={store} /> : null}
        </View>
      ) : <>
      {data?.lists.map(item => (
        <Button key={item.id} variant="secondary" label={`${item.title} · ${new Date(item.savedAt).toLocaleString()}`}
          onPress={() => router.push({ pathname: '/cookbook/shopping', params: { list: item.id } })} />
      ))}
      {create === '1' ? <View style={{ gap: 10 }}>
        <Field label="List name" value={listTitle} onChangeText={setListTitle} placeholder="Sunday dinner" />
        <Button label="Create list" loading={adding} disabled={!listTitle.trim()} onPress={createList} />
      </View> : null}
      {create !== '1' ? addFields : null}
      <Status loading={loading} error={error ? "Couldn't load your shopping list." : ''} onRetry={reload}>
        <GroceryList items={items} currency={data?.currency || 'USD'} onChange={save} onRemove={(id) => save(items.filter((item) => item.id !== id))} />
      </Status>
      {items.some((item) => !item.done) ? <GroceryCheckout items={items} title="Grocery list" preferredStore={store} /> : null}
      {items.some((item) => item.done) ? <View style={{ gap: 10 }}>
        <Button label="Put bought items in pantry" onPress={() => router.push({ pathname: '/profile/pantry', params: { add: 'shop' } })} />
        <Button label="Open My Kitchen" variant="secondary" onPress={() => router.push('/kitchen')} />
        <Button label="Clear bought items" variant="secondary" onPress={() => save(items.filter((item) => !item.done))} />
      </View> : null}
      </>}
      <Button label={showShared ? 'Hide shared lists' : 'Open shared grocery lists'} variant="secondary" onPress={() => setShowShared(value => !value)} />
      {showShared ? <SharedGroceryLists source={currentItems} currency={data?.currency || 'USD'} /> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{message}</Text> : null}
    </Page>
  );
}
