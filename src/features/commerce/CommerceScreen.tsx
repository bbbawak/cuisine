import { mergeNearbyRetailers } from '../../../shared/market-nearby.js';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useWindowDimensions } from '@/kit/appWindow';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page } from '@/features/menu/ui';
import { Rise, Tap } from '@/kit/Motion';
import { Icon } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { GroceryCheckout } from '@/features/plan/GroceryCheckout';
import { kitchen, type ShopItem } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { AccountCommerceCard } from './ChloeCommerceCard';
import { MealMeDiscoveryPanel, MealMeStoreResults } from './MealMeDiscoveryPanel';
import { searchDining, type DiningSearch } from './mealMeSearch';
import { shoppingQuantityError } from '@/lib/shopping';
import { marketSearchItems, marketSearchPath, marketHttpsUrl, marketMoney, marketMapsUrl } from '../../../shared/market-ui';

type CommerceKind = 'grocery' | 'restaurant';
type Channel = 'pickup' | 'delivery' | 'in-store';
type Retailer = { key: string; name: string };
type Price = { retailer: string; store: string; item: string; product: string; amount: number; kind: string; size: string; checkedAt: string; purchase?: { packages: number; total: number }; url?: string };
type Basket = { store: string; subtotal: number; complete: boolean; missing: string[] };
type Offer = { retailer: string; store: string; product: string; checkoutPrice: number | null; advertisedPrice: number | null; conditional: boolean; condition?: string; membership?: boolean; dealNote?: string; label?: string; priceUnit?: string; validTo?: string; link?: string };
type PublicPrice = { retailer: string; product: string; priceCents?: number; url?: string; evidence?: string; size?: string; fulfillment?: string };
type Coverage = { places?: { id: string; name: string; label: string }[]; quotes?: Price[]; baskets?: Basket[]; unavailable?: string[]; notConnected?: string[]; incomplete?: string[]; unsupported?: string[]; checkedAt?: string; comparison?: { winner?: { store: string; total: number; count: number } | null; partials?: { store: string; total: number; missing: string[] }[]; advertised?: Offer[]; publicSources?: PublicPrice[]; missing?: string[] } };
const errorText = (failure: unknown) => failure instanceof Error ? failure.message : 'Could not complete this request.';
const money = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
const api = <T,>(path: string, signal: AbortSignal) => requestJson<T>(getApiUrl() + path, { signal }, 'Search could not be completed.', 35000);
const modes: {key:Channel;label:string}[] = [{key:'pickup',label:'Pickup'},{key:'delivery',label:'Delivery'},{key:'in-store',label:'In store'}];
const cuisines = ['Italian','African','Mexican','Asian','American','Seafood'];

export function CommerceScreen({ kind }: { kind: CommerceKind }) {
  const { colors: c } = useTheme();
  const router = useRouter(); const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ q?: string; area?: string; mode?: string }>();
  const [query, setQuery] = useState(typeof params.q === 'string' ? params.q : '');
  const [area, setArea] = useState(typeof params.area === 'string' ? params.area : '');
  const [channel, setChannel] = useState<Channel>('pickup');
  const [searchedChannel, setSearchedChannel] = useState<Channel>('pickup');
  const [dining, setDining] = useState<DiningSearch | null>(null);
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
  const [resultArea, setResultArea] = useState('');
  const [resultQuery, setResultQuery] = useState('');
  const [searchedCount, setSearchedCount] = useState(0);
  const [storeFilter, setStoreFilter] = useState('');
  const controller = useRef<AbortController | null>(null);
  const savingRef = useRef(false);
  const grocery = kind === 'grocery';
  useEffect(() => {
    let active = true;
    // Parameter updates on an existing route must not leave old search fields.
    setQuery(typeof params.q === 'string' ? params.q : '');
    setArea(typeof params.area === 'string' ? params.area : '');
    setBusy(false); setSearched(false); setCoverage(null); setDining(null); setRetailers([]); setErrors([]);
    if (grocery) {
      if (!params.area) kitchen.groceryZip().then(saved => { if (active && saved) setArea(old => old || saved.zip); }).catch(() => {});
    }
    return () => { active = false; controller.current?.abort(); };
  }, [kind, params.q, params.area]);

  useEffect(() => {
    let active = true;
    if (grocery) kitchen.shop().then(rows => { if (active) setItems(rows.filter(row => !row.done)); }).catch(() => { if (active) setListError('Could not load your grocery list.'); });
    return () => { active = false; };
  }, [grocery]);

  const search = async (selectedQuery = query) => {
    const location = area.trim();
    if (grocery ? !/^\d{5}$/.test(location) : !location || location.length > 80) {
      setErrors([grocery ? 'Enter a five-digit US ZIP code.' : 'Enter a city or ZIP code.']); return;
    }
    const needs = grocery ? marketSearchItems(selectedQuery, items) : {items:[],error:''};
    if (needs.error) { setErrors([needs.error]); return; }
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    setBusy(true); setErrors([]); setSearched(false); setDining(null); setRetailers([]); setCoverage(null);
    setResultArea(location); setResultQuery(selectedQuery.trim()); setSearchedChannel(channel); setSearchedCount(needs.items.length); setStoreFilter('');
    try {
      if (!grocery) {
        const result = await searchDining(requestJson, getApiUrl(), location, selectedQuery, request.signal, channel === 'delivery' ? 'delivery' : 'pickup');
        if (controller.current === request && !request.signal.aborted) setDining(result);
      } else {
        // No price request is necessary if the user only wants nearby stores.
        const results = await Promise.allSettled([
          api<{ retailers: Retailer[] }>('/api/shopping/retailers?' + new URLSearchParams({ zip: location, country: 'US' }), request.signal),
          needs.items.length ? api<Coverage>(marketSearchPath(location, needs.items, channel), request.signal) : Promise.resolve(null),
        ] as const);
        if (controller.current !== request || request.signal.aborted) return;
        if (results[0].status === 'fulfilled') setRetailers(Array.isArray(results[0].value.retailers) ? results[0].value.retailers : []);
        if (results[1].status === 'fulfilled') setCoverage(results[1].value);
        setErrors(results.flatMap(result => result.status === 'rejected' ? [errorText(result.reason)] : []));
      }
    } catch (failure) {
      if (controller.current === request && !request.signal.aborted) setErrors([errorText(failure)]);
    } finally {
      if (controller.current === request && !request.signal.aborted) { setSearched(true); setBusy(false); }
    }
  };

  const open = (destination: string) => {
    const url = marketHttpsUrl(destination);
    if (!url) { setErrors(['This link is not available.']); return; }
    void Linking.openURL(url).catch(() => setErrors(['Could not open the website.']));
  };
  const maps = (destination: string) => {
    if (Platform.OS === 'web') {
      window.location.assign(destination);
      return;
    }
    open(destination);
  };
  const addItem = (name = itemName, quantity = amount) => {
    const clean = name.trim().slice(0,100); const problem = shoppingQuantityError(quantity);
    if (!clean || problem) { setListError(problem || 'Enter an item name.'); return; }
    if (items.some(row => row.name.toLowerCase() === clean.toLowerCase() && row.amount === quantity.trim())) { setListError('This item and quantity are already in your list.'); return; }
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

  const panel = { backgroundColor: c.surface, borderRadius: 22, padding: 18, gap: 14, minWidth:0 } as const;
  const field = { fontFamily: 'Inter_400Regular', backgroundColor: c.surfaceSoft, borderRadius: 14, padding: 14, color: c.text, minHeight: 48, fontSize: 16, flexGrow:1 } as const;
  const action = (label: string, run: () => void, primary = false, disabled = false) => <Tap disabled={disabled} onPress={run} style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, opacity: disabled ? 0.5 : 1, backgroundColor: primary ? c.accentFill : c.surfaceSoft }}><Text style={{ color: primary ? c.onAccent : c.text, fontFamily: 'Inter_600SemiBold', textAlign: 'center' }}>{label}</Text></Tap>;
  const heading = (title: string) => <Text accessibilityRole="header" style={{ color: c.text, fontFamily: 'Inter_700Bold', fontSize: 24 }}>{title}</Text>;
  const label = (value:string) => <Text style={{color:c.textMuted,fontFamily:'Inter_500Medium',fontSize:13}}>{value}</Text>;
  const nearbyRetailers = mergeNearbyRetailers(retailers, coverage?.places || []);
  const quotes = (coverage?.quotes || []).filter(row => marketMoney(row.amount) !== null);
  const offers = coverage?.comparison?.advertised || [];
  const publicPrices = coverage?.comparison?.publicSources || [];
  const storeNames = [...new Set([...quotes.map(row=>row.retailer),...offers.map(row=>row.retailer),...publicPrices.map(row=>row.retailer)])].filter(Boolean);
  const visible = (name:string) => !storeFilter || name===storeFilter;
  const resultLabel = [resultQuery || (grocery ? 'Grocery list' : 'Restaurants'), resultArea].filter(Boolean).join(' · ');
  const desktop = width >= 1200;

  return <Page title={grocery ? 'Market' : 'Dining'} bare wide>
    <Rise><LinearGradient colors={[c.surface,c.surface,c.surface]} start={{x:0,y:0}} end={{x:1,y:1}} style={{ padding: desktop ? 22 : 16, borderRadius: 22, gap: 14,borderWidth:1,borderColor:c.line }}>
      <View style={{flexDirection:'row',alignItems:'center',gap:12}}><Icon name={grocery?'cart':'utensils'} size={24} color={c.accent}/><Text accessibilityRole="header" style={{ color:c.text, fontFamily:'Inter_700Bold', fontSize:desktop?56:38,lineHeight:desktop?60:42,letterSpacing:desktop?-2.4:-1.5 }}>{grocery?'Market':'Dining out'}</Text></View>
      <Text style={{color:c.textMuted,fontSize:15,lineHeight:22}}>{grocery?'Compare groceries, review store availability and plan your basket.':'Find a restaurant by cuisine or name and check its details before you go.'}</Text>
      <View style={{flexDirection:desktop?'row':'column',gap:10}}>
        <View style={{gap:4,flex:desktop?2:undefined,minWidth:0}}>
        <Text style={{color:c.textMuted,fontFamily:'Inter_600SemiBold',fontSize:13}}>{grocery?'Ingredients and quantities':'Cuisine or restaurant'}</Text>
        <TextInput accessibilityLabel={grocery?'Search ingredients and quantities':'Search cuisine or restaurant'} placeholder={grocery?'2 lb chicken, 1 lb rice…':'Italian, jollof, pizza…'} placeholderTextColor={c.textMuted} value={query} maxLength={1000} onChangeText={setQuery} onSubmitEditing={()=>void search()} style={{...field,backgroundColor:c.background,borderWidth:1,borderColor:c.line,minWidth:0}}/>
        </View>
        <View style={{gap:4,flex:desktop?1:undefined,minWidth:0}}>
        <Text style={{color:c.textMuted,fontFamily:'Inter_600SemiBold',fontSize:13}}>{grocery?'US ZIP code':'City or ZIP'}</Text>
        <TextInput accessibilityLabel={grocery?'US ZIP code':'City or ZIP'} placeholder={grocery?'US ZIP code':'City or ZIP'} placeholderTextColor={c.textMuted} value={area} onChangeText={setArea} keyboardType={grocery?'number-pad':'default'} maxLength={grocery?5:80} onSubmitEditing={()=>void search()} style={{...field,backgroundColor:c.background,borderWidth:1,borderColor:c.line,minWidth:0}}/>
        </View>
      </View>
      {grocery?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{modes.map(mode=><Pressable key={mode.key} accessibilityRole="button" accessibilityState={{selected:channel===mode.key}} onPress={()=>setChannel(mode.key)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:14,borderRadius:100,backgroundColor:channel===mode.key?c.accentFill:c.surfaceSoft}}><Text style={{color:channel===mode.key?c.onAccent:c.text,fontFamily:'Inter_600SemiBold'}}>{mode.label}</Text></Pressable>)}</View>:<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{cuisines.map(cuisine=><Pressable key={cuisine} accessibilityRole="button" onPress={()=>{setQuery(cuisine);if(area.trim())void search(cuisine)}} style={{minHeight:44,paddingHorizontal:14,justifyContent:'center',borderRadius:100,backgroundColor:c.surfaceSoft}}><Text style={{color:c.text,fontFamily:'Inter_600SemiBold'}}>{cuisine}</Text></Pressable>)}</View>}
      {!grocery ? <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
        {modes.filter(mode=>mode.key !== 'in-store').map(mode => <Pressable key={mode.key} accessibilityRole="button" accessibilityLabel={'MealMe ' + mode.label} accessibilityState={{selected: channel === mode.key}} onPress={() => setChannel(mode.key)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:14,borderRadius:100,backgroundColor:channel===mode.key?c.accentFill:c.surfaceSoft}}><Text style={{color:channel===mode.key?c.onAccent:c.text,fontFamily:'Inter_600SemiBold'}}>{mode.label}</Text></Pressable>)}
        <Text style={{color:c.textMuted,fontSize:13,alignSelf:'center'}}>Applies when searching MealMe by ZIP</Text>
      </View> : null}
      <Tap accessibilityState={{busy,disabled:busy}} disabled={busy} onPress={()=>void search()} style={{minHeight:50,alignSelf:desktop?'flex-end':'stretch',minWidth:desktop?240:undefined,paddingHorizontal:20,justifyContent:'center',backgroundColor:c.accentFill,borderRadius:15,opacity:busy ? 0.65 : 1}}><Text style={{color:c.onAccent,textAlign:'center',fontFamily:'Inter_700Bold'}}>{busy?'Searching…':grocery?'Compare nearby prices':'Find restaurants'}</Text></Tap>
    </LinearGradient></Rise>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
      {action(grocery?'Dining out':'Market',()=>router.replace(grocery?'/home/dining':'/home/market'))}
      {grocery?action('My grocery lists',()=>router.push('/cookbook/shopping')):null}
      {action('Open Maps',()=>maps(marketMapsUrl(kind, query, area)))}
    </View>
    {!grocery && (params.mode === 'reserve' || params.mode === 'order') ? <Text style={{ color: c.textMuted }}>{params.mode === 'reserve' ? 'Open a restaurant’s listing to check availability and reserve a table.' : 'Review menus, delivery and pickup options with the restaurant.'} Chloe does not submit it for you.</Text> : null}
    <AccountCommerceCard />
    {grocery ? <MealMeDiscoveryPanel key={kind} kind={kind} area={area} query={query} preferredFulfillment={channel !== 'in-store' ? channel : undefined} /> : null}
    {busy?<View style={{flexDirection:'row',alignItems:'center',gap:9}}><ActivityIndicator color={c.accent}/><Text accessibilityLiveRegion="polite" style={{color:c.textMuted}}>Checking available providers…</Text></View>:null}
    {errors.map((error,index)=><Text key={index} accessibilityLiveRegion="polite" style={{color:c.error}}>{error}</Text>)}
    <View style={{flexDirection:desktop&&grocery?'row':'column',gap:16,alignItems:'stretch'}}>
      <View style={{...panel,flex:1}}>
        {heading(grocery?'Price comparison':'Restaurants')}
        {searched?label(resultLabel+(grocery?' · '+searchedChannel:'')):null}
        {grocery?<>
          {searched && searchedCount>0 && !coverage?.baskets?.some(row=>row.complete) && !coverage?.comparison?.winner ? <Text style={{color:c.textMuted,lineHeight:21}}>No verified complete basket total is available. Individual prices and advertised deals are shown separately. Compare up to 12 items; flyer coverage may be limited.</Text>:null}
          {coverage?.baskets?.filter(row=>marketMoney(row.subtotal)!==null).map((basket,index)=><View key={basket.store+index} style={{backgroundColor:basket.complete?c.accentSoft:c.surfaceSoft,padding:14,borderRadius:16,gap:6}}>
            {label(basket.complete?'Complete priced basket':'Partial subtotal')}
            <Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:18}}>{basket.store}</Text>
            <Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:28}}>{money(basket.subtotal)}</Text>
            {!!basket.missing?.length?label('Missing: '+basket.missing.join(', ')):label('Merchandise only; final fees and taxes may differ.')}
          </View>)}
          {coverage?.comparison?.winner && marketMoney(coverage.comparison.winner.total)!==null?<View style={{backgroundColor:c.accentSoft,padding:14,borderRadius:16,gap:6}}>{label('Verified complete comparison')}<Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:18}}>{coverage.comparison.winner.store}</Text><Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:28}}>{money(coverage.comparison.winner.total)}</Text>{label('Merchandise subtotal before final fees and taxes.')}</View>:null}
          {storeNames.length>1?<View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>{['',...storeNames].map(name=><Pressable key={name||'all'} accessibilityRole="button" accessibilityState={{selected:storeFilter===name}} onPress={()=>setStoreFilter(name)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:12,borderRadius:14,backgroundColor:storeFilter===name?c.accentSoft:c.surfaceSoft}}><Text style={{color:c.text}}>{name||'All stores'}</Text></Pressable>)}</View>:null}
          {quotes.length?heading('Retailer prices'):null}
          {quotes.filter(row=>visible(row.retailer)).map((quote,index)=><View key={quote.store+quote.product+index} style={{borderTopWidth:1,borderColor:c.line,paddingVertical:12,gap:7}}>
            <Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:17}}>{quote.product}</Text>
            {label([quote.retailer,quote.store,quote.size].filter(Boolean).join(' · '))}
            <Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:24}}>{money(quote.amount)}</Text>
            {label([quote.kind,quote.checkedAt?'Checked '+new Date(quote.checkedAt).toLocaleString():''].filter(Boolean).join(' · '))}
            {quote.purchase&&marketMoney(quote.purchase.total)!==null?label(quote.purchase.packages+' package(s) · '+money(quote.purchase.total)+' for requested amount'):null}
            {action('Add to grocery list',()=>addItem(quote.product,quote.purchase?.packages?String(quote.purchase.packages):'1'),true)}
          </View>)}
          {offers.length?heading('Advertised deals'):null}
          {offers.filter(row=>visible(row.retailer)).map((offer,index)=>{
            const price=marketMoney(offer.conditional?offer.advertisedPrice:offer.checkoutPrice??offer.advertisedPrice);
            return <View key={offer.store+offer.product+index} style={{borderTopWidth:1,borderColor:c.line,paddingVertical:12,gap:6}}>
              <Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:17}}>{offer.product}</Text>{label(offer.store+' · Stock unverified')}
              {price!==null?<Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:23}}>{money(price)}{offer.priceUnit?' / '+offer.priceUnit:''}</Text>:null}
              {offer.conditional?label(offer.condition||offer.dealNote||'Offer conditions apply; not a confirmed checkout price.'):offer.dealNote?label(offer.dealNote):null}
              {offer.membership?label('Membership required'):null}{offer.validTo?label('Valid through '+offer.validTo):null}
              {marketHttpsUrl(offer.link)?action('View retailer offer',()=>open(offer.link!)):null}
            </View>;
          })}
          {publicPrices.length?heading('Online product listings'):null}
          {publicPrices.filter(row=>visible(row.retailer)).map((row,index)=><View key={row.retailer+row.product+index} style={{borderTopWidth:1,borderColor:c.line,paddingVertical:12,gap:6}}><Text style={{color:c.text,fontFamily:'Inter_600SemiBold'}}>{row.product} · {row.retailer}</Text>{label('Online listing · Local availability not verified')}{typeof row.priceCents==='number'&&Number.isFinite(row.priceCents)&&row.priceCents>=0?<Text style={{color:c.text,fontSize:20,fontFamily:'Inter_700Bold'}}>{money(row.priceCents/100)}</Text>:null}{marketHttpsUrl(row.url)?action('View product',()=>open(row.url!)):null}</View>)}
          {nearbyRetailers.length?heading('Nearby retailers'):null}
          {nearbyRetailers.map(store=><View key={store.key} style={{flexDirection:'row',alignItems:'center',gap:10}}><Icon name="cart" color={c.accent}/><Text style={{flex:1,color:c.text,fontFamily:'Inter_600SemiBold'}}>{store.label}</Text>{action('Map',()=>maps(marketMapsUrl('retailer',store.label,resultArea)))}</View>)}
          {coverage?.notConnected?.length?label('Price connection unavailable: '+coverage.notConnected.join(', ')):null}
          {coverage?.incomplete?.length?label('Price connection incomplete: '+coverage.incomplete.join(', ')):null}
          {coverage?.unavailable?.length?label('No usable prices returned: '+coverage.unavailable.join(', ')):null}
          {coverage?.unsupported?.length?label('Live adapter unavailable: '+coverage.unsupported.join(', ')):null}
          {!searched&&!busy?label('Use quantities such as 2 lb chicken or add items to your grocery list. An empty search checks available retailers.'):null}
        </>:<>
          {dining?.source === 'mealme' ? <>
            {label('Source: MealMe · ' + (searchedChannel === 'delivery' ? 'Delivery' : 'Pickup') + ' · Search only')}
            {dining.stores.length ? <MealMeStoreResults stores={dining.stores} area={resultArea} query={resultQuery} fulfillment={searchedChannel === 'delivery' ? 'delivery' : 'pickup'} /> :
              label('No restaurants were returned by MealMe. Try another ZIP or cuisine, or open Maps.')}
          </> : null}
          {dining?.source === 'google' ? label('Source: Google Maps') : null}
          {dining?.source === 'google' ? dining.places.map(place=><View key={place.id} style={{borderTopWidth:1,borderColor:c.line,paddingVertical:14,gap:10}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{backgroundColor:c.accentSoft,borderRadius:15,padding:12}}><Icon name="utensils" size={22} color={c.accent}/></View><View style={{flex:1}}><Text style={{color:c.text,fontFamily:'Inter_700Bold',fontSize:19}}>{place.name}</Text>{label(place.address)}</View></View>
            {action('Menu, hours & directions',()=>maps(marketMapsUrl('restaurant', place.name, place.address, place.id)),true)}
          </View>) : null}
          {dining?.source === 'google' && !dining.places.length ? label('No restaurant results from Google Maps. Try another cuisine or open Maps.') : null}
          {searched && errors.length ? <View style={{gap:8}}>
            {label('CHLOE could not retrieve an in-app restaurant list for this search. You can still browse restaurant listings, menus and hours in Maps.')}
            {action('Browse restaurants in Maps',()=>maps(marketMapsUrl('restaurant',resultQuery,resultArea)),true)}
            {errors.some(error=>/sign in/i.test(error)) ? action('Sign in to use MealMe',()=>router.push('/sign-in')) : action('Retry restaurant search', () => void search())}
          </View> : null}
          {!searched&&!busy?label('Search nearby restaurants by city or ZIP code. Review menus and availability on the restaurant’s listing. Chloe does not place orders or reservations.'):null}
        </>}
      </View>
      {grocery?<View style={{...panel,flex:desktop ? 0.75 : undefined}}>
        {heading('Grocery list')}{label(items.length+' item'+(items.length===1?'':'s'))}
        <TextInput accessibilityLabel="Grocery item" placeholder="Item name" placeholderTextColor={c.textMuted} value={itemName} onChangeText={setItemName} style={field}/>
        <TextInput accessibilityLabel="Quantity" placeholder="Quantity, e.g. 2 lb" placeholderTextColor={c.textMuted} value={amount} onChangeText={setAmount} style={field}/>
        {action('Add item',()=>addItem(),true)}
        {items.map(item=><View key={item.id} style={{flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:1,borderColor:c.line,paddingVertical:5}}><Text style={{flex:1,color:c.text}}>{item.amount} · {item.name}</Text><Pressable accessibilityRole="button" accessibilityLabel={'Remove '+item.name} onPress={()=>setItems(old=>old.filter(row=>row.id!==item.id))} style={{padding:12}}><Icon name="close" color={c.textMuted}/></Pressable></View>)}
        {listError?<Text accessibilityLiveRegion="polite" style={{color:c.error}}>{listError}</Text>:null}
        {action('Compare this list',()=>{setQuery('');void search('')},false,busy||!items.length)}
        {action(saving?'Saving…':'Save grocery list',()=>void save(),true,saving||!items.length)}
        <GroceryCheckout items={items} title="Market groceries" checkoutZip={area} checkoutFulfillment={channel === 'in-store' ? undefined : channel} />
      </View>:null}
    </View>
  </Page>;
}
