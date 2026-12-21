import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page } from '@/features/menu/ui';
import { Rise, Tap } from '@/kit/Motion';
import { Icon } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { GroceryCheckout } from '@/features/plan/GroceryCheckout';
import { kitchen, type ShopItem } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { MealMeDiscoveryPanel } from './MealMeDiscoveryPanel';
import { shoppingQuantityError } from '@/lib/shopping';

type CommerceKind = 'grocery' | 'restaurant';
type Restaurant = { id: string; name: string; address: string };
type Retailer = { key: string; name: string };
type Price = { retailer: string; store: string; item: string; product: string; amount: number; kind: string; size: string; checkedAt: string };
type Coverage = { places: { id: string; name: string; label: string }[]; quotes: Price[]; unavailable: string[]; notConnected: string[]; unsupported: string[]; checkedAt: string };
const errorText = (failure: unknown) => failure instanceof Error ? failure.message : 'Could not complete this request.';
const money = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
const api = <T,>(path: string, signal: AbortSignal) => requestJson<T>(getApiUrl() + path, { signal }, 'Search could not be completed.', 25000);

export function CommerceScreen({ kind }: { kind: CommerceKind }) {
  const { colors: c } = useTheme(); const router = useRouter(); const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ q?: string; area?: string }>();
  const [query, setQuery] = useState(typeof params.q === 'string' ? params.q : '');
  const [area, setArea] = useState(typeof params.area === 'string' ? params.area : '');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [retailers, setRetailers] = useState<Retailer[]>([]);
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [itemName, setItemName] = useState('');
  const [amount, setAmount] = useState('1');
  const [listError, setListError] = useState('');
  const [saving, setSaving] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const savingRef = useRef(false);
  const grocery = kind === 'grocery';
  useEffect(() => {
    let active = true;
    if (grocery) {
      kitchen.shop().then(rows => { if (active) setItems(rows.filter(row => !row.done)); }).catch(() => { if (active) setListError('Could not load your grocery list.'); });
      if (!params.area) kitchen.groceryZip().then(saved => { if (active && saved) setArea(old => old || saved.zip); }).catch(() => {});
    }
    return () => { active = false; controller.current?.abort(); };
  }, [kind]);
  const search = async () => {
    const location = area.trim();
    if (grocery ? !/^\d{5}$/.test(location) : !location || location.length > 80) {
      setErrors([grocery ? 'Enter a five-digit US ZIP code.' : 'Enter a city or ZIP code.']); return;
    }
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    setBusy(true); setErrors([]); setSearched(false); setRestaurants([]); setRetailers([]); setCoverage(null);
    try {
      if (!grocery) {
        const result = await api<{ restaurants: Restaurant[] }>('/api/dining/search?' + new URLSearchParams({ q: query.trim().slice(0,120), area: location }), request.signal);
        if (controller.current === request && !request.signal.aborted) setRestaurants(result.restaurants);
      } else {
        const names = [...new Set((query.trim() ? query.split(',') : items.map(row => row.name)).map(name => name.trim()).filter(name => name.length >= 2 && name.length <= 40))].slice(0,6);
        const results = await Promise.allSettled([
          api<{ retailers: Retailer[] }>('/api/shopping/retailers?' + new URLSearchParams({ zip: location, country: 'US' }), request.signal),
          api<Coverage>('/api/shopping/prices?' + new URLSearchParams({ zip: location, items: names.join(',') }), request.signal),
        ] as const);
        if (controller.current !== request || request.signal.aborted) return;
        if (results[0].status === 'fulfilled') setRetailers(results[0].value.retailers);
        if (results[1].status === 'fulfilled') setCoverage(results[1].value);
        setErrors(results.flatMap(result => result.status === 'rejected' ? [errorText(result.reason)] : []));
      }
    } catch (failure) {
      if (controller.current === request && !request.signal.aborted) setErrors([errorText(failure)]);
    } finally {
      if (controller.current === request && !request.signal.aborted) { setSearched(true); setBusy(false); }
    }
  };
  const open = (url: string) => void Linking.openURL(url).catch(() => setErrors(['Could not open the website.']));
  const maps = (name: string, address = '') => open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([name, address].filter(Boolean).join(' ')));
  const addItem = (name = itemName, quantity = amount) => {
    const clean = name.trim().slice(0,100); const problem = shoppingQuantityError(quantity);
    if (!clean || problem) { setListError(problem || 'Enter an item name.'); return; }
    setItems(previous => [...previous, { id: 'market:' + Date.now() + ':' + Math.random().toString(36).slice(2,9), name: clean, amount: quantity.trim().slice(0,80), done: false }]);
    setItemName(''); setAmount('1'); setListError('');
  };
  const save = async () => {
    if (savingRef.current || !items.length) return;
    savingRef.current = true; setSaving(true); setListError('');
    const id = 'market:' + Date.now() + ':' + Math.random().toString(36).slice(2,9);
    try {
      await kitchen.saveGroceryList({ id, title: 'Market groceries', savedAt: new Date().toISOString(), items });
      router.push({ pathname: '/cookbook/shopping', params: { list: id } });
    } catch { setListError('Could not save your list. Try again.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const panel = { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 24, padding: 20, gap: 14 } as const;
  const field = { backgroundColor: c.surfaceSoft, borderRadius: 16, padding: 14, color: c.text, minHeight: 48, fontSize: 16 } as const;
  const action = (label: string, run: () => void, primary = false, disabled = false) => <Tap disabled={disabled} onPress={run} style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 16, opacity: disabled ? 0.5 : 1, backgroundColor: primary ? c.accentFill : c.surfaceSoft }}><Text style={{ color: primary ? c.onAccent : c.text, fontFamily: 'Figtree_600SemiBold', textAlign: 'center' }}>{label}</Text></Tap>;
  const heading = (title: string) => <Text accessibilityRole="header" style={{ color: c.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 27 }}>{title}</Text>;
  return <Page title={grocery ? 'Market' : 'Dining'} bare wide>
    <Rise><View style={{ backgroundColor: c.accentFill, padding: 26, borderRadius: 28, gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: c.onAccent, fontFamily: 'Fraunces_600SemiBold', fontSize: width > 700 ? 46 : 34 }}>{grocery ? 'A smarter basket.' : 'A table worth sharing.'}</Text>
      <Text style={{ color: c.onAccent, opacity: 0.82, fontSize: 15, lineHeight: 22 }}>{grocery ? 'Find nearby stores and check available retailer prices. Build a grocery list and take it to an outside retailer; Chloe doesn’t place orders.' : 'Find restaurants by cuisine and location, then open Google Maps for details and directions. Chloe doesn’t take orders or reservations.'}</Text>
      <TextInput accessibilityLabel={grocery ? 'Search ingredients' : 'Search cuisine or restaurant'} placeholder={grocery ? 'Milk, chicken, rice…' : 'Italian, salmon, jollof…'} placeholderTextColor={c.textMuted} value={query} onChangeText={setQuery} style={{ ...field, backgroundColor: c.surface, color: c.text }} />
      <TextInput accessibilityLabel={grocery ? 'US ZIP code' : 'City or ZIP'} placeholder={grocery ? 'US ZIP code' : 'City or ZIP'} placeholderTextColor={c.textMuted} value={area} onChangeText={setArea} keyboardType={grocery ? 'number-pad' : 'default'} maxLength={grocery ? 5 : 80} style={{ ...field, backgroundColor: c.surface, color: c.text }} />
      <Tap disabled={busy} onPress={() => void search()} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 16, opacity: busy ? 0.6 : 1, backgroundColor: c.onAccent }}><Text style={{ color: c.accentFill, fontFamily: 'Figtree_700Bold', textAlign: 'center' }}>{busy ? 'Searching…' : 'Search nearby'}</Text></Tap>
    </View></Rise>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {action('Market', () => router.replace('/home/market' as never), grocery)}
      {action('Dining', () => router.replace('/home/dining' as never), !grocery)}
      {action('My grocery lists', () => router.push('/cookbook/shopping'))}
      {action('Open Maps', () => maps(query.trim() || (grocery ? 'grocery stores' : 'restaurants'), area.trim() || 'near me'))}
    </View>
    <MealMeDiscoveryPanel key={kind} kind={kind} area={area} query={query} />
    {busy ? <ActivityIndicator color={c.accent} /> : null}
    {errors.map((error, index) => <Text key={index} accessibilityLiveRegion="polite" style={{ color: c.error }}>{error}</Text>)}
    <View style={{ flexDirection: width >= 1150 && grocery ? 'row' : 'column', gap: 16, alignItems: 'stretch' }}>
      <View style={{ ...panel, flex: 1 }}>
        {heading(grocery ? 'Nearby stores & prices' : 'Restaurants')}
        {grocery ? <>
          {retailers.map(store => <View key={store.key} style={{ borderBottomWidth: 1, borderColor: c.line, paddingBottom: 12, gap: 6 }}><Text style={{ color: c.text, fontWeight: '700' }}>{store.name}</Text>{action('Find store on Maps', () => maps(store.name, area))}</View>)}
          {coverage?.places.map(place => <View key={place.id} style={{ gap: 6 }}><Text style={{ color: c.text }}>{place.label || place.name}</Text>{action('View location', () => maps(place.label || place.name, area))}</View>)}
          {coverage?.quotes.filter(quote => Number.isFinite(quote.amount) && quote.amount >= 0).map((quote, index) => <View key={quote.store + quote.product + index} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 14, gap: 6 }}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{quote.product}</Text>
            <Text style={{ color: c.textMuted }}>{quote.retailer} · {quote.store} · {quote.size}</Text>
            <Text style={{ color: c.text, fontSize: 23, fontWeight: '700' }}>{money(quote.amount)}</Text>
            <Text style={{ color: c.textMuted }}>{quote.kind} · Checked {new Date(quote.checkedAt).toLocaleString()}</Text>
            {action('Add to grocery list', () => addItem(quote.product, '1'), true)}
          </View>)}
          {coverage?.notConnected.length ? <Text style={{ color: c.textMuted }}>Price connection unavailable: {coverage.notConnected.join(', ')}.</Text> : null}
          {coverage?.unavailable.length ? <Text style={{ color: c.textMuted }}>No usable prices returned: {coverage.unavailable.join(', ')}.</Text> : null}
          {coverage?.unsupported.length ? <Text style={{ color: c.textMuted }}>Live price coverage not available for {coverage.unsupported.join(', ')}.</Text> : null}
          {searched && !busy && !retailers.length && !coverage?.places.length && !coverage?.quotes.length ? <Text style={{ color: c.textMuted }}>No live store results. You can still create a list and open a retailer or Maps.</Text> : null}
          {!searched && !busy ? <Text style={{ color: c.textMuted }}>Enter your ZIP to look for nearby stores and up to six grocery items. Only retailer-reported prices will be shown.</Text> : null}
        </> : <>
          {restaurants.map(place => <View key={place.id} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 14, gap: 8 }}>
            <Text style={{ color: c.text, fontSize: 20, fontWeight: '700' }}>{place.name}</Text>
            <Text style={{ color: c.textMuted }}>{place.address}</Text>
            {action('Open in Google Maps', () => open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place.name + ' ' + place.address) + '&query_place_id=' + encodeURIComponent(place.id)), true)}
          </View>)}
          {searched && !busy && !restaurants.length ? <Text style={{ color: c.textMuted }}>No restaurant results available. Try another search or open Maps.</Text> : null}
          {!searched && !busy ? <Text style={{ color: c.textMuted }}>Search for a restaurant or cuisine near a city or ZIP code. Check menus, hours and ordering options with the restaurant.</Text> : null}
        </>}
      </View>
      {grocery ? <View style={{ ...panel, flex: width >= 1150 ? 0.75 : undefined }}>
        {heading('Your grocery list')}
        <TextInput accessibilityLabel="Grocery item" placeholder="Item name" placeholderTextColor={c.textMuted} value={itemName} onChangeText={setItemName} style={field} />
        <TextInput accessibilityLabel="Quantity" placeholder="Quantity, e.g. 2 lb" placeholderTextColor={c.textMuted} value={amount} onChangeText={setAmount} style={field} />
        {action('Add item', () => addItem(), true)}
        {items.map(item => <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ flex: 1, color: c.text }}>{item.amount} × {item.name}</Text><Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + item.name} onPress={() => setItems(old => old.filter(row => row.id !== item.id))} style={{ padding: 12 }}><Icon name="close" color={c.text} /></Pressable></View>)}
        {listError ? <Text accessibilityLiveRegion="polite" style={{ color: c.error }}>{listError}</Text> : null}
        {action(saving ? 'Saving…' : 'Save grocery list', () => void save(), true, saving || !items.length)}
        <GroceryCheckout items={items} title="Market groceries" />
      </View> : null}
    </View>
  </Page>;
}
