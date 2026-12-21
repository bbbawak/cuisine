import { requestKrogerReview } from '@/lib/krogerHandoff';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Share, Text, TextInput, View } from 'react-native';
import { kitchen, type ShopItem } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';
import { marketHttpsUrl } from '../../../shared/market-ui';
import { groceryHandoffCatalog, groceryStoreId } from '../../../shared/grocery-handoff';

type StoreChoice = { id: string; name: string; mode: 'review-cart' | 'shopping-list' | 'copy-list'; label: string; detail: string; browse?: string };

export function GroceryCheckout({ items, title, preferredStore, checkoutZip, checkoutFulfillment }: { items: ShopItem[]; title?: string; preferredStore?: string; checkoutZip?: string; checkoutFulfillment?: 'pickup' | 'delivery' }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [handoff, setHandoff] = useState<{ key: string; url: string }>();
  const [stores, setStores] = useState<StoreChoice[]>(() => groceryHandoffCatalog().filter(store => store !== null));
  const [storeId, setStoreId] = useState(() => groceryStoreId(preferredStore));
  const [zip, setZip] = useState(checkoutZip && /^\d{5}$/.test(checkoutZip) ? checkoutZip : '');
  const [lookupZip, setLookupZip] = useState(checkoutZip && /^\d{5}$/.test(checkoutZip) ? checkoutZip : '');
  const pending = useRef(false);
  const groceries = items.filter(item => !item.done).map(({ name, amount }) => ({ name, amount }));
  const cartKey = JSON.stringify([title, groceries, zip, storeId, checkoutFulfillment]);
  const picked = stores.find(store => store.id === storeId) || null;
  // Keep Review cart when Kroger is connected — never rewrite every store to Copy list.
  // Native apps still need the Cuisine browser origin for Kroger OAuth cookies.
  const selected = picked;
  const listUrl = handoff?.key === cartKey && selected?.mode === 'shopping-list' ? handoff.url : '';
  useEffect(() => {
    let live = true;
    kitchen.groceryZip().then(location => {
      if (live && location) {
        setZip(current => current || location.zip);
        setLookupZip(current => current || location.zip);
      }
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (checkoutZip && /^\d{5}$/.test(checkoutZip)) { setZip(checkoutZip); setLookupZip(checkoutZip); }
  }, [checkoutZip]);
  useEffect(() => {
    let live = true;
    requestJson<{ stores?: StoreChoice[] }>(`${getApiUrl()}/api/shopping/handoff?zip=${encodeURIComponent(lookupZip)}`, {}, 'Could not check store handoff.', 8000)
      .then((result) => {
        if (!live || !Array.isArray(result.stores) || !result.stores.length) return;
        setStores(result.stores.filter(store => store && store.id && store.mode && store.label && store.detail));
      })
      .catch(() => { if (live) setStores(groceryHandoffCatalog().filter(store => store !== null)); });
    return () => { live = false; };
  }, [lookupZip]);
  if (!groceries.length) return null;

  const browse = (destination: string) => {
    setError('');
    const safe = marketHttpsUrl(destination);
    if (!safe) { setError('This store link is unavailable.'); return; }
    void Linking.openURL(safe).catch(() => setError('Couldn’t open that store. Please try again.'));
  };
  const shareList = async () => {
    const message = groceries.map(({ name, amount }) => amount ? `${amount} ${name}` : name).join('\n');
    setError('');
    try {
      if (Platform.OS === 'web' && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        setCopied(true);
      } else if (Platform.OS === 'web' && navigator.share) {
        await navigator.share({ title: 'Cuisine groceries', text: message });
      } else {
        await Share.share({ message });
      }
    } catch (problem) {
      if (!(problem instanceof Error && problem.name === 'AbortError')) setError('Couldn’t share your list. Please try again.');
    }
  };
  const startKroger = async () => {
    if (Platform.OS !== 'web') {
      setError('Kroger Review cart needs Cuisine in a browser for sign-in. Use Copy list here, or open this grocery list on the web to approve a cart add. Cuisine still never places or pays for the order.');
      return;
    }
    if (!/^\d{5}$/.test(zip)) { setError('Enter a five-digit ZIP code before reviewing a local cart.'); return; }
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      window.location.assign(await requestKrogerReview(groceries, checkoutFulfillment, zip));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Kroger sign-in could not start.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const prepare = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await requestJson<{ url: string }>(
        `${getApiUrl()}/api/shopping/instacart`,
        { method: 'POST', body: JSON.stringify({ items: groceries, title }) },
        'Couldn’t prepare your Instacart list.',
        16000,
      );
      const safe = marketHttpsUrl(result.url);
      if (!safe) throw new Error('The store returned an invalid shopping link.');
      setHandoff({ key: cartKey, url: safe });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Couldn’t prepare your Instacart list.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const runSelected = () => {
    if (!selected) return;
    if (selected.mode === 'review-cart') void startKroger();
    else if (selected.mode === 'shopping-list') { if (listUrl) browse(listUrl); else void prepare(); }
    else void shareList();
  };
  const actionLabel = !selected ? 'Choose a store' : selected.mode === 'shopping-list'
    ? (busy ? 'Preparing your list…' : listUrl ? 'Open shopping list' : 'Send shopping list')
    : selected.mode === 'review-cart' ? (busy ? 'Opening Kroger…' : 'Review cart')
      : (copied ? 'Copy list again' : 'Copy list');

  return (
    <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 10, backgroundColor: colors.surface }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Shop groceries</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>
        {selected ? selected.detail : 'Choose a store. Cuisine uses Review cart, a shopping list, or a copy, depending on what that store can accept.'}
      </Text>
      {checkoutFulfillment ? <Text style={{ color: colors.textMuted }}>Preferred: {checkoutFulfillment}. The retailer confirms availability, time, and fees.</Text> : null}
      {stores.some(store => store.mode === 'review-cart' || (store.id === 'instacart' && store.mode === 'shopping-list')) && (
        <TextInput accessibilityLabel="ZIP code for local stores" placeholder="ZIP code for local stores" keyboardType="number-pad"
          value={zip} maxLength={5} onChangeText={value => {
            const digits = value.replace(/\D/g, '');
            setZip(digits);
            if (lookupZip !== digits) {
              setStores(current => current.map(store => store.id !== 'instacart' && store.mode === 'shopping-list'
                ? groceryHandoffCatalog().find(local => local?.id === store.id) || store : store));
              setLookupZip(digits.length === 5 ? digits : '');
            }
          }} style={{ color: colors.text, borderColor: colors.line, borderWidth: 1, padding: 10, borderRadius: 10 }} />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {stores.map((store) => {
          const on = store.id === selected?.id;
          return (
            <Pressable key={store.id} accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityLabel={`${store.name}, ${store.label}`} onPress={() => { setError(''); setStoreId(store.id); }}
              style={{ borderWidth: 1, borderColor: on ? colors.accent : colors.line, borderRadius: 22, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: on ? colors.accentSoft : colors.surface }}>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{store.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !selected, busy }} disabled={busy || !selected}
        onPress={runSelected}
        style={{ backgroundColor: colors.cta, borderRadius: 24, minHeight: 44, paddingHorizontal: 16, alignSelf: 'flex-start', justifyContent: 'center', opacity: selected ? 1 : 0.55 }}>
        <Text style={{ color: colors.onCta, fontFamily: 'Figtree_700Bold' }}>{actionLabel}</Text>
      </Pressable>
      {selected?.mode === 'copy-list' && selected.browse ? (
        <Pressable accessibilityRole="link" onPress={() => { if (selected.browse) browse(selected.browse); }} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open {selected.name} ↗</Text>
        </Pressable>
      ) : null}
      {selected?.mode !== 'copy-list' ? (
        <Pressable accessibilityRole="button" onPress={() => void shareList()} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{copied ? 'Copy list again' : 'Copy list'}</Text>
        </Pressable>
      ) : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text> : null}
    </View>
  );
}
