import { DemoCommerce } from './DemoCommerce';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Share, Text, TextInput, View } from 'react-native';
import type { ShopItem } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';
import { groceryHandoffCatalog, groceryStoreId } from '../../../shared/grocery-handoff';

type StoreChoice = { id: string; name: string; mode: 'review-cart' | 'shopping-list' | 'copy-list'; label: string; detail: string; browse?: string };

export function GroceryCheckout({ items, title, preferredStore }: { items: ShopItem[]; title?: string; preferredStore?: string }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [postal, setPostal] = useState('');
  const [country, setCountry] = useState<'US' | 'CA'>('US');
  const [discovery, setDiscovery] = useState(false);
  const [mealmeMock, setMealmeMock] = useState(false);
  const [retailers, setRetailers] = useState<{ key: string; name: string }[] | null>(null);
  const [retailerError, setRetailerError] = useState('');
  const [retailerBusy, setRetailerBusy] = useState(false);
  const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery' | ''>('');
  const checkedLocation = useRef('');

  const [handoff, setHandoff] = useState<{ key: string; url: string }>();
  const [stores, setStores] = useState<StoreChoice[]>(() => groceryHandoffCatalog().filter(store => store !== null));
  const [storeId, setStoreId] = useState(() => groceryStoreId(preferredStore));
  const pending = useRef(false);
  const groceries = items.filter(item => !item.done && !item.inKitchen).map(({ name, amount }) => ({ name, amount }));
  const cartKey = JSON.stringify([title, groceries]);
  useEffect(() => { setCopied(false); }, [cartKey]);
  const picked = stores.find(store => store.id === storeId) || null;
  // Keep Review cart when Kroger is connected — never rewrite every store to Copy list.
  // Native apps still need the Cuisine browser origin for Kroger OAuth cookies.
  const selected = picked;
  const listUrl = handoff?.key === cartKey && selected?.mode === 'shopping-list' ? handoff.url : '';
  useEffect(() => {
    let live = true;
    requestJson<{ stores?: StoreChoice[]; retailerDiscovery?: boolean; mealmeMock?:boolean }>(`${getApiUrl()}/api/shopping/handoff`, {}, 'Could not check store handoff.', 8000)
      .then((result) => {
        if (!live || !Array.isArray(result.stores) || !result.stores.length) return;
        setDiscovery(Boolean(result.retailerDiscovery));
        setMealmeMock(Boolean(result.mealmeMock));
        setStores(result.stores.filter(store => store && store.id && store.mode && store.label && store.detail));
      })
      .catch(() => { /* The local catalog stays on Copy list. */ });
    return () => { live = false; };
  }, []);
  const findRetailers = async () => {
    if (retailerBusy) return;
    const location = country + ':' + postal.trim();
    checkedLocation.current = location;
    setRetailerBusy(true);
    setRetailerError('');
    setRetailers(null);
    try {
      const params = new URLSearchParams({ zip: postal.trim(), country });
      const result = await requestJson<{ retailers: { key: string; name: string }[] }>(
        `${getApiUrl()}/api/shopping/retailers?${params}`, {}, 'Could not check nearby retailers.', 12000);
      if (checkedLocation.current === location) setRetailers(result.retailers);
    } catch (problem) {
      if (checkedLocation.current === location) setRetailerError(problem instanceof Error ? problem.message : 'Could not check nearby retailers.');
    } finally { setRetailerBusy(false); }
  };
  const changeLocation = () => { checkedLocation.current = ''; setRetailers(null); setRetailerError(''); };
  if (!groceries.length) return null;

  const browse = (destination: string) => {
    setError('');
    void Linking.openURL(destination).catch(() => setError('Couldn’t open that store. Please try again.'));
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
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/shopping/kroger/start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: groceries.map(item => ({ ...item, amount: item.amount || '' })), ...(fulfillment ? { fulfillment } : {}), ...(country === 'US' && /^\d{5}$/.test(postal) ? { zip: postal } : {}) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Kroger cart setup could not start.');
      if (!result?.url) throw new Error('Kroger did not return a sign-in link.');
      const next = new URL(result.url);
      if (next.origin !== 'https://api.kroger.com' || next.pathname !== '/v1/connect/oauth2/authorize') {
        throw new Error('Kroger sign-in could not start.');
      }
      window.location.assign(next.href);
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
      setHandoff({ key: cartKey, url: result.url });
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
      <Text accessibilityLiveRegion="polite" style={{color:colors.textMuted}}>{groceries.length} {groceries.length===1?'item':'items'} left to buy</Text>
      <View style={{gap:8, padding:12, backgroundColor:colors.accentSoft, borderRadius:14}}>
        <Text style={{color:colors.text,fontFamily:'Figtree_700Bold'}}>Nearby stores</Text>
        <Text style={{color:colors.textMuted}}>Check which retailers are listed on Instacart for your area. Prices, stock and delivery times are confirmed in the store.</Text>
        {discovery ? <>
          <View style={{flexDirection:'row',gap:8}}>
            {(['US','CA'] as const).map(code => <Pressable key={code} accessibilityRole="button" accessibilityState={{selected:country===code}} onPress={()=>{setCountry(code);setPostal('');changeLocation();}} style={{padding:10,borderRadius:12,borderWidth:1,borderColor:country===code?colors.accent:colors.line}}><Text style={{color:colors.text}}>{code==='US'?'United States':'Canada'}</Text></Pressable>)}
          </View>
          <TextInput accessibilityLabel="Postal code" value={postal} onChangeText={value=>{setPostal(value);changeLocation();}} placeholder={country==='US'?'ZIP code':'Postal code'} placeholderTextColor={colors.textMuted} maxLength={10} autoCapitalize="characters" style={{padding:12,borderRadius:12,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface,color:colors.text}} />
          <Pressable accessibilityRole="button" disabled={!postal.trim()||retailerBusy} onPress={()=>void findRetailers()} style={{minHeight:44,justifyContent:'center',alignSelf:'flex-start'}}><Text style={{color:colors.accent,fontFamily:'Figtree_700Bold'}}>{retailerBusy?'Checking…':'Find nearby stores'}</Text></Pressable>
          {retailerError?<Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{retailerError}</Text>:null}
          {retailers!==null?<><Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{retailers.length?retailers.map(store=>store.name).join(' · '):'No retailers were returned for this area.'}</Text>
          {retailers.length>0&&stores.some(store=>store.id==='instacart'&&store.mode==='shopping-list')?<Pressable accessibilityRole="button" onPress={()=>setStoreId('instacart')}><Text style={{color:colors.accent,fontFamily:'Figtree_700Bold',paddingVertical:8}}>Shop participating stores on Instacart</Text></Pressable>:null}</>:null}
        </>:<Text style={{color:colors.textMuted}}>Nearby discovery is not connected. You can still shop from the options below.</Text>}
      </View>
      <Text style={{color:colors.text,fontFamily:'Figtree_700Bold'}}>How do you want to shop?</Text>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
        {(['','pickup','delivery'] as const).map(mode=><Pressable key={mode} accessibilityRole="button" accessibilityState={{selected:fulfillment===mode}} onPress={()=>setFulfillment(mode)} style={{borderWidth:1,borderColor:fulfillment===mode?colors.accent:colors.line,borderRadius:20,minHeight:44,paddingHorizontal:12,justifyContent:'center',backgroundColor:fulfillment===mode?colors.accentSoft:colors.surface}}><Text style={{color:colors.text}}>{mode==='pickup'?'Pickup':mode==='delivery'?'Delivery':'Any option'}</Text></Pressable>)}
      </View>
      {fulfillment?<Text style={{color:colors.textMuted}}>Confirm {fulfillment} availability and any fees in the store before checkout.</Text>:null}
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>
        {selected ? selected.detail : 'Choose a store. Cuisine uses Review cart, a shopping list, or a copy, depending on what that store can accept.'}
      </Text>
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
      {mealmeMock ? <DemoCommerce items={groceries}/> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text> : null}
    </View>
  );
}
