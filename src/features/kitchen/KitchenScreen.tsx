import { DestinationHeading, HeroAction } from '@/kit/DestinationHeading';
import { useWindowDimensions } from '@/kit/appWindow';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { IngredientMark } from '@/lib/marks';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { AddGroceries } from '@/features/pantry/AddGroceries';
import { Button } from '@/kit/Button';
import { Icon } from '@/kit/Icon';
import { kitchen, type PantryLocation } from '@/lib/kitchen';
import { useTheme } from '@/theme/ThemeProvider';
import { cookHref } from '../../../shared/cook-flow';
import { pantryExpiries } from '../../../shared/pantry-expiry';
import { timerSeconds } from '../../../shared/cook-timer';

const SPICE = /pepper|salt|cumin|cinnamon|spice|herb|basil|thyme|oregano|paprika|turmeric|ginger|garlic|curry|nutmeg|clove|bay|seasoning/i;
const DRINK = /juice|soda|water|milk|tea|coffee|wine|beer|drink|cola|smoothie/i;

const locations = [
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Pantry' },
] as const;

export function KitchenScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const [limit, setLimit] = useState(24);
  const [location, setLocation] = useState<'all' | PantryLocation | 'spices' | 'drinks'>('all');
  const load = useCallback(async () => {
    const [pantry, cook, lists, shop] = await Promise.all([
      kitchen.pantry(), kitchen.cook(), kitchen.groceryLists(), kitchen.shop(),
    ]);
    return { pantry, cook, lists, hasChecklist: shop.some(item => !item.done) };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const seen = React.useRef(false);
  useFocusEffect(useCallback(() => {
    if (seen.current) reload();
    else seen.current = true;
  }, [reload]));
  const inventory = data?.pantry || [];
  const useSoon = pantryExpiries(inventory).filter(item => item.days >= 0).slice(0, 4);
  const needle = query.trim().toLocaleLowerCase();
  const itemsAt = (shelf: typeof location) => inventory.filter(item =>
    shelf === 'all' || (shelf === 'spices' ? SPICE.test(item.name)
      : shelf === 'drinks' ? DRINK.test(item.name) : (item.location || 'pantry') === shelf));
  const shownItems = itemsAt(location).filter(item => !needle || item.name.toLocaleLowerCase().includes(needle));
  React.useEffect(() => setLimit(24), [query, location]);
  const cook = data?.cook?.timersOnly ? null : data?.cook;
  const timers = cook ? (cook.timers || (cook.timer ? [cook.timer] : []))
    .filter(timer => (timerSeconds(timer) ?? 0) > 0 && (!timer.recipeId || timer.recipeId === cook.recipeId)) : [];
  const cookCard = cook ? (
    <View style={[styles.card, { backgroundColor: colors.accentSoft, borderColor: colors.line }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{cook.title}</Text>
      <Text style={{ color: colors.textMuted }}>Paused at step {cook.step + 1}</Text>
      {timers.map((timer, index) => <Text key={timer.id || index} style={{ color: colors.textMuted }}>
        {timer.purpose || 'Timer'} · {timer.endsAt ? 'Ends at ' + new Date(timer.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : `Paused with ${Math.ceil((timerSeconds(timer) ?? 0) / 60)} min left`}
      </Text>)}
      <Button label="Resume cook" onPress={() => router.push(cookHref(cook.recipeId, cook.plan, cook.servings, cook.revision) as never)} />
    </View>
  ) : null;

  return (
    <Page title="Digital Kitchen" bare wide>
      <View style={{gap:14}}><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10}}><View style={{gap:3,flex:1}}><Text style={{fontFamily:'Figtree_600SemiBold',fontSize:12,letterSpacing:1.2,color:colors.accent}}>YOUR INGREDIENTS</Text><Text accessibilityRole="header" style={{fontFamily:'Figtree_700Bold',fontSize:30,lineHeight:35,letterSpacing:-1,color:colors.text}}>My kitchen</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Add or scan groceries" disabled={!data} onPress={()=>{setNotice('');setAdding(true)}} style={{minHeight:48,paddingHorizontal:14,borderRadius:16,backgroundColor:colors.accentFill,flexDirection:'row',gap:7,alignItems:'center',opacity:data?1:.5}}><Icon name="camera" size={20} color={colors.onAccent}/><Text style={{fontFamily:'Figtree_700Bold',color:colors.onAccent}}>Scan</Text></Pressable></View><View style={{borderRadius:21,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,padding:16,gap:14}}><Text style={{fontFamily:'Figtree_600SemiBold',fontSize:13,color:colors.textMuted}}>Kitchen at a glance</Text><View style={{flexDirection:'row',alignItems:'center',gap:18}}><View style={{flex:1,gap:3}}><Text style={{fontFamily:'Figtree_700Bold',fontSize:42,lineHeight:47,letterSpacing:-1.8,color:colors.text}}>{data?inventory.length:'—'}</Text><Text style={{color:colors.textMuted,fontSize:13}}>Ingredients on hand</Text></View><View style={{width:1,height:52,backgroundColor:colors.line}}/><View style={{flex:1,gap:3}}><Text style={{fontFamily:'Figtree_700Bold',fontSize:34,lineHeight:41,color:colors.accent}}>{data?useSoon.length:'—'}</Text><Text style={{color:colors.textMuted,fontSize:13}}>Use soon</Text></View></View><Pressable accessibilityRole="button" accessibilityLabel="Cook with what I have" onPress={()=>{if(!openChloeMode({text:'What can I cook with what I have?',listen:false}))router.push('/home/ingredients-discovery?pantry=1')}} style={{minHeight:45,borderRadius:13,backgroundColor:colors.accentSoft,flexDirection:'row',alignItems:'center',paddingHorizontal:12,gap:9}}><Icon name="sparkle" size={20} color={colors.accent}/><Text style={{fontFamily:'Figtree_700Bold',flex:1,color:colors.text}}>Cook with what I have</Text><Icon name="chev" color={colors.accent}/></Pressable></View></View>
      {notice ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{notice}</Text> : null}
      <Status loading={loading && !data} error={error && !data ? 'Couldn’t load My Kitchen.' : ''} onRetry={reload}>
        <View style={[styles.layout, wide && styles.desktop]}>
          {!wide ? cookCard : null}
          <View style={[styles.column, wide && styles.inventory]}>
            <View style={styles.plain}>
              {inventory.length ? <TextInput accessibilityLabel="Search kitchen inventory" value={query}
                onChangeText={setQuery} placeholder="Search ingredients" placeholderTextColor={colors.textMuted}
                style={{ minHeight: 48, borderRadius: 999, paddingHorizontal: 16, color: colors.text, backgroundColor: colors.surface }} /> : null}
              <Text style={{fontFamily:'Figtree_700Bold',fontSize:20,color:colors.text}}>Inventory</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingBottom:4}}>
                {([
                  { id: 'all' as const, label: 'All ingredients', icon: 'basket' as const },
                  { id: 'fridge' as const, label: 'Fridge', icon: 'box' as const },
                  { id: 'freezer' as const, label: 'Freezer', icon: 'box' as const },
                  { id: 'pantry' as const, label: 'Pantry', icon: 'box' as const },
                  { id: 'spices' as const, label: 'Spices', icon: 'leaf' as const },
                  { id: 'drinks' as const, label: 'Drinks', icon: 'basket' as const },
                ]).map((room) => {
                  const selected = location === room.id;
                  const roomItems = itemsAt(room.id);
                  const count = roomItems.length;
                  return <Pressable key={room.id} accessibilityRole="button" accessibilityState={{ selected }}
                    accessibilityLabel={`${room.label}, ${count} ${count === 1 ? 'item' : 'items'}`}
                    onPress={() => setLocation(selected ? 'all' : room.id)}
                    style={{minHeight:44,borderRadius:16,paddingHorizontal:12,paddingVertical:8,gap:6,flexDirection:'row',alignItems:'center',backgroundColor:selected?colors.accentFill:colors.surfaceSoft}}>
                    <Icon name={room.icon} size={17} color={selected?colors.onAccent:colors.accent}/>
                    <Text style={{color:selected?colors.onAccent:colors.text,fontFamily:'Figtree_600SemiBold',fontSize:13}}>{room.label}</Text>
                    <Text style={{color:selected?colors.onAccent:colors.textMuted,fontSize:12}}>{count}</Text>
                  </Pressable>;
                })}
              </ScrollView>
              {!shownItems.length ? <View style={{ padding: 20, borderRadius: 20, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, gap: 8 }}><Icon name="basket" color={colors.accent} size={28} /><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 19 }}>{needle ? 'No matching ingredients' : inventory.length ? 'This section is empty' : 'Stock your kitchen'}</Text><Text style={{ color: colors.textMuted, lineHeight: 21 }}>{needle ? 'Try another ingredient name.' : 'Add groceries using a receipt, photo or manual entry.'}</Text></View> : (
                <View style={styles.grid}>
                  {shownItems.slice(0, limit).map((item) => (
                    <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`}
                      style={[styles.tile, { backgroundColor: colors.surface }]}
                      onPress={() => router.push({ pathname: '/profile/pantry', params: { edit: item.id } })}>
                      <IngredientMark name={item.name} />
                      <Text numberOfLines={2} style={[styles.tileName, { color: colors.text }]}>{item.name}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{item.amount ? [item.amount, item.unit].filter(Boolean).join(' ') : 'Amount unknown'}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 12, textTransform: 'capitalize' }}>{item.location || 'pantry'}{item.expires ? ' · Dated ' + item.expires : ''}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {shownItems.length > limit ? <Button label={'Show more (' + (shownItems.length - limit) + ' remaining)'} variant="secondary" onPress={() => setLimit(value => value + 24)} /> : null}
              {!inventory.length ? <Button label="Scan groceries or add manually" onPress={() => setAdding(true)} /> : null}
            </View>
            {useSoon.length ? <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Use soon</Text>
              {useSoon.map(item => (
                <Pressable key={item.id} accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/profile/pantry', params: { edit: item.id } })}
                  style={[styles.row, { borderTopColor: colors.line }]}>
                  <Text style={[styles.itemName, { color: colors.text }]}>{item.name}</Text>
                  <Text style={{ color: colors.textMuted }}>{item.days === 0 ? 'Dated today' : item.days === 1 ? 'Dated tomorrow' : `Dated in ${item.days} days`}</Text>
                  <Icon name="chev" size={16} color={colors.textMuted} />
                </Pressable>
              ))}
            </View> : null}
          </View>
          <View style={[styles.column, wide && styles.sidebar]}>
            {wide ? cookCard : null}
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Grocery Lists</Text>
              {data?.lists.slice(0, 3).map(list => {
                const count = list.items.filter(item => !item.done).length;
                return <Pressable key={list.id} accessibilityRole="button" style={[styles.row, { borderTopColor: colors.line }]}
                  onPress={() => router.push({ pathname: '/cookbook/shopping', params: { list: list.id } })}>
                  <Text style={[styles.itemName, { color: colors.text }]}>{list.title}</Text>
                  <Text style={{ color: colors.textMuted }}>{count} {count === 1 ? 'item' : 'items'} left</Text>
                </Pressable>;
              })}
              {!data?.lists.length ? <Text style={{ color: colors.textMuted }}>No lists yet</Text> : null}
              <Button label={data?.lists.length || data?.hasChecklist ? 'View lists' : 'Create a list'} variant="secondary" onPress={() => router.push({ pathname: '/cookbook/shopping', params: { create: data?.lists.length || data?.hasChecklist ? '' : '1' } })} />
            </View>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <View style={styles.header}>
                <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Your Recipes</Text>
                <Button label="Write a recipe" fill={false} compact variant="secondary" onPress={() => router.push('/cookbook/create')} />
              </View>
              {(['saved', 'mine', 'collections'] as const).map((section, index) => (
                <Pressable key={section} accessibilityRole="button" style={[styles.row, { borderTopColor: colors.line }]}
                  onPress={() => router.push({ pathname: '/cookbook', params: { section } })}>
                  <Text style={[styles.itemName, { color: colors.text }]}>{['Saved', 'My recipes', 'Collections'][index]}</Text>
                  <Icon name="chev" size={16} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Status>
      <AddGroceries open={adding} existing={inventory} defaultLocation={location === 'fridge' || location === 'freezer' || location === 'pantry' ? location : undefined}
        onClose={() => setAdding(false)} onSave={async (items, notes, key) => {
          try {
            const saved = await kitchen.commitPantry(items, 'Added groceries', key);
            setNotice(saved ? notes[0] || 'Items added.' : 'These groceries are already recorded.');
            setAdding(false);
            reload();
          } catch { setNotice('Couldn’t save these items. Try again.'); }
        }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  layout: { gap: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  desktop: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { gap: 12, minWidth: 0 },
  inventory: { flex: 2 },
  sidebar: { flex: 1 },
  card: { padding: 14, borderWidth: 1, borderRadius: 20, gap: 12 },
  plain: { gap: 12 },
  heading: { fontFamily: 'Figtree_700Bold', fontSize: 22 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: { minHeight: 88, flexBasis: '30%', flexGrow: 1, padding: 12, gap: 4, borderRadius: 16, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '47%', flexGrow: 1, minHeight: 132, borderRadius: 18, padding: 12, gap: 6 },
  tileName: { fontFamily: 'Figtree_600SemiBold', fontSize: 15, lineHeight: 20 },
  itemName: { flex: 1, fontFamily: 'Figtree_500Medium', fontSize: 15 },
});
