import { askTimerNotifications } from '@/lib/timer-alert';
import { dateIndex, pantryExpiries } from '../../../shared/pantry-expiry';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { AddGroceries } from '@/features/pantry/AddGroceries';
import { KitchenAdder } from '@/features/pantry/KitchenAdder';
import { chefApi } from '@/lib/chefApi';
import { kitchen, PantryItem, PantryLocation, PantryLog } from '@/lib/kitchen';
import { applyStatement, attention, cookUsage, foodGroup, isLow, parseQuickAdd, parseStatement } from '@/lib/pantry';
import { Suggestions, UNITS } from '@/features/menu/complete';
import { IngredientMark } from '@/lib/marks';
import { IngredientLink } from '@/features/pantry/IngredientLink';
import { Choice, Page, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { openChloeMode } from '@/features/assistant/openAssistant';

const PLACES: { id: 'all' | PantryLocation; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Cupboard' },
];

/**
 * My Pantry — one clear job: know what you have, cook from it, buy what’s missing.
 * Advanced flows (sentence updates, scan) stay one tap away, not in the first viewport.
 */
export function PantryScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ add?: string }>();
  const router = useRouter();
  const [place, setPlace] = useState<(typeof PLACES)[number]['id']>('all');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<PantryItem | null>(null);
  const [notice, setNotice] = useState('');
  const [said, setSaid] = useState('');
  const [proposal, setProposal] = useState<any>(null);
  const [reading, setReading] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const applying = React.useRef(false);
  const [shopDrafts, setShopDrafts] = useState<ReturnType<typeof parseQuickAdd>>([]);
  useFocusEffect(useCallback(() => () => { setAdding(false); setShopDrafts([]); }, []));
  const load = useCallback(() => Promise.all([kitchen.pantry(), kitchen.pantryLog()]), []);
  const { data, loading, reload } = useLoad(load);
  const [stock, setStock] = useState<PantryItem[] | null>(null);
  const [changes, setChanges] = useState<PantryLog[] | null>(null);
  const items = stock || data?.[0] || [];
  useEffect(() => { if (data && stock === null) setStock(data[0]); }, [data, stock]);
  const log = changes || data?.[1] || [];
  const soon = items.filter((item) => attention(item));
  const shown = useMemo(() => items.filter((item) => {
    if (place !== 'all' && (item.location || 'pantry') !== place) return false;
    return !query.trim() || item.name.toLowerCase().includes(query.trim().toLowerCase());
  }), [items, place, query]);
  const groups = ['Produce', 'Protein', 'Dairy', 'Grains', 'Other'].filter((group) => shown.some((item) => foodGroup(item.name) === group));

  React.useEffect(() => {
    if (params.add !== 'shop') return;
    kitchen.shop().then((rows) => {
      const drafts = rows.filter((row) => row.done && !row.inKitchen).flatMap((row) => parseQuickAdd(`${row.amount} ${row.name}`.trim()).map((item) => ({ ...item, source: 'shop', uncertain: !item.quantity })));
      if (drafts.length) {
        setShopDrafts(drafts);
        setAdding(true);
      }
    });
  }, [params.add]);

  async function save(next: PantryItem[], notes: string[], key?: string) {
    const saved = await kitchen.commitPantry(next, 'Added groceries', key);
    if (saved) setStock(next);
    if (saved && shopDrafts.length) {
      const rows = await kitchen.shop();
      await kitchen.saveShop(rows.map((row) => row.done ? { ...row, inKitchen: true } : row));
      router.setParams({ add: '' });
    }
    setAdding(false);
    setShopDrafts([]);
    setNotice(saved ? (notes[0] || 'Saved.') : 'Already added — nothing counted twice.');
    if (saved) kitchen.pantryLog().then(setChanges).catch(() => undefined);
    reload();
  }

  async function reviewSentence(text = said) {
    const action = parseStatement(text, items);
    if (action.type !== 'cook' || action.lines) {
      setProposal({ ...action, key: `say-${Date.now()}` });
      return;
    }
    setReading(true);
    try {
      const found = await chefApi.search(action.title || '');
      const recipe = (found.recipes || []).find((item) => item.title.toLowerCase() === String(action.title || '').toLowerCase())
        || (found.recipes || []).find((item) => item.title.toLowerCase().includes(String(action.title || '').toLowerCase()));
      if (!recipe) {
        setProposal({ ...action, blocked: true, summary: `No saved recipe matches ${action.title}. Nothing was changed.`, key: `say-${Date.now()}` });
        return;
      }
      const servings = action.servings || recipe.servings || 1;
      const lines = cookUsage(recipe, servings, items).map((line: { inKitchen: boolean }) => ({ ...line, checked: line.inKitchen }));
      setProposal({ ...action, recipeId: recipe.id, servings, lines, summary: `Cook ${recipe.title} for ${servings}. Confirm before anything is removed.`, confirm: true, key: `say-${Date.now()}` });
    } catch {
      setProposal({ ...action, blocked: true, summary: 'Could not check that recipe. Nothing was changed.', key: `say-${Date.now()}` });
    } finally {
      setReading(false);
    }
  }

  async function applySentence() {
    if (applying.current || !proposal || proposal.blocked || !proposal.confirm) return;
    applying.current = true;
    const result = applyStatement(items, proposal);
    const saved = await kitchen.commitPantry(result.items, result.summary || proposal.summary, proposal.key);
    if (saved) setStock(result.items);
    applying.current = false;
    setProposal(null);
    setSaid('');
    setNotice(saved ? (result.notes[0] || result.summary || 'Updated.') : 'That change was already saved.');
    if (saved) kitchen.pantryLog().then(setChanges).catch(() => undefined);
    reload();
  }

  async function saveEdit() {
    if (!editing) return;
    if (editing.expires && dateIndex(editing.expires) === null) {
      setNotice('Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    const next = items.map((item) => (item.id === editing.id ? { ...editing, updatedAt: new Date().toISOString() } : item));
    const saved = await kitchen.commitPantry(next, `Updated ${editing.name}`);
    if (saved) setStock(next);
    setEditing(null);
    setNotice(`${editing.name} updated.`);
    if (saved) kitchen.pantryLog().then(setChanges).catch(() => undefined);
    reload();
  }

  async function remove(item: PantryItem) {
    const next = items.filter((row) => row.id !== item.id);
    const saved = await kitchen.commitPantry(next, `Removed ${item.name}`);
    if (saved) setStock(next);
    setEditing(null);
    setNotice(`${item.name} removed.`);
    if (saved) kitchen.pantryLog().then(setChanges).catch(() => undefined);
    reload();
  }

  async function undo() {
    const entry = await kitchen.undoPantry();
    if (!entry) return;
    setStock(entry.before);
    setChanges(await kitchen.pantryLog());
    setNotice('Last change undone.');
    setEditing(null);
    reload();
  }

  const cookHref = '/home/ingredients-discovery?pantry=1' as never;
  const countLabel = items.length === 0 ? 'Empty' : `${items.length} ingredient${items.length === 1 ? '' : 's'}`;

  return (
    <Page title="My Pantry" subtitle={loading ? 'Loading…' : countLabel}>
      {items.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="What can I cook from my pantry"
          onPress={() => router.push(cookHref)}
          style={{
            minHeight: 56,
            borderRadius: 18,
            paddingHorizontal: 18,
            justifyContent: 'center',
            backgroundColor: colors.accentFill,
          }}
        >
          <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>What can I cook?</Text>
          <Text style={{ color: colors.onAccent, opacity: 0.85, fontFamily: 'Figtree_400Regular', fontSize: 13, marginTop: 2 }}>
            Ready now · Missing a few
          </Text>
        </Pressable>
      ) : null}

      <View style={{ backgroundColor:colors.accentSoft,borderRadius:20,padding:14,gap:8 }}>
      <Text accessibilityRole="header" style={{fontFamily:'Fraunces_600SemiBold',fontSize:23,color:colors.text}}>Stock your kitchen</Text>
      <Text style={{color:colors.textMuted}}>Scan a receipt, add by hand or talk to Chloe.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label="Scan / receipt" onPress={() => { setShopDrafts([]); setAdding(true); }} />
        <Button
          label="Ask Chloe"
          variant="secondary" fill={false} compact icon="mic"
          onPress={() => {
            if (!openChloeMode({ text: items.length ? 'What can I cook with my pantry?' : 'Help me stock my pantry', listen: true })) {
              router.push('/home/assistant?voice=1' as never);
            }
          }}
        />
        {items.length ? <Button label="Shopping list" variant="secondary" fill={false} compact icon="cart" onPress={() => router.push('/cookbook/shopping' as never)} /> : null}
      </View>
      <KitchenAdder items={items} onItems={setStock} onSaved={() => { kitchen.pantryLog().then(setChanges).catch(() => undefined); }} />
      </View>

      {items.some((item) => dateIndex(item.expires) !== null) ? (
        <View style={{ gap: 6 }}>
          {pantryExpiries(items).filter((item) => item.days >= 0).slice(0, 3).map((item) => (
            <Text key={item.id} style={{ color: colors.warning }}>{item.name} · saved date {item.date}</Text>
          ))}
          {Platform.OS === 'web' ? <Button label="Enable pantry date alerts" variant="secondary" onPress={() => {
            void askTimerNotifications().then((status) => setNotice(status === 'granted'
              ? 'Browser alerts are enabled while Cuisine is open.'
              : 'Pantry dates still appear here. Browser alerts are unavailable.')).catch(() => setNotice('Could not enable browser alerts.'));
          }} /> : null}
        </View>
      ) : null}
      {soon.length ? (
        <Text style={{ color: colors.warning, fontFamily: 'Figtree_500Medium', fontSize: 13, lineHeight: 18 }}>
          {soon.length} to use soon{soon[0] ? ` · ${soon[0].name}` : ''}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PLACES.map((item) => <Choice key={item.id} label={item.label} selected={place === item.id} onPress={() => setPlace(item.id)} />)}
      </View>
      <TextInput
        accessibilityLabel="Search pantry"
        value={query}
        onChangeText={setQuery}
        placeholder="Search ingredients"
        placeholderTextColor={colors.textMuted}
        style={{ height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, fontFamily: 'Figtree_400Regular' }}
      />

      {!loading && items.length === 0 ? (
        <View style={{ gap: 10, paddingVertical: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Add a few foods</Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 21 }}>
            Type above, scan a receipt, or ask Chloe. Then tap What can I cook.
          </Text>
          <Button label="Add with scan or receipt" onPress={() => setAdding(true)} />
          <Button label="Match by ingredients" variant="secondary" onPress={() => router.push('/home/ingredients-discovery' as never)} />
        </View>
      ) : null}

      {!loading && items.length > 0 && shown.length === 0 ? (
        <Text style={{ color: colors.textMuted }}>Nothing matches this filter.</Text>
      ) : null}

      {groups.map((group) => (
        <View key={group} style={{ gap: 6 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' }}>{group}</Text>
          {shown.filter((item) => foodGroup(item.name) === group).map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${item.name}`}
              onPress={() => setEditing(editing?.id === item.id ? null : item)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 12,
                paddingHorizontal: 4,
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
              }}
            >
              <IngredientMark name={item.name} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{item.name}</Text>
                <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>
                  {[item.amount, item.unit].filter(Boolean).join(' ') || 'Amount optional'} · {labelFor(item.location)}
                  {attention(item) ? ` · ${attention(item)?.label}` : ''}
                  {isLow(item) ? ' · Low' : ''}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ))}

      {editing ? (
        <View style={{ gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{editing.name}</Text>
          <TextInput accessibilityLabel="Pantry amount" value={editing.amount} onChangeText={(amount) => setEditing({ ...editing, amount })} placeholder="Amount (optional)" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <TextInput accessibilityLabel="Pantry unit" value={editing.unit} onChangeText={(unit) => setEditing({ ...editing, unit })} placeholder="Unit" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <Suggestions value={editing.unit} kind="any" options={UNITS} onPick={(unit) => setEditing({ ...editing, unit })} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PLACES.filter((item) => item.id !== 'all').map((item) => <Choice key={item.id} label={item.label} selected={editing.location === item.id} onPress={() => setEditing({ ...editing, location: item.id as PantryLocation })} />)}
          </View>
          <TextInput accessibilityLabel="Best-before date" value={editing.expires || ''} onChangeText={(expires) => setEditing({ ...editing, expires })} placeholder="Best before YYYY-MM-DD (optional)" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <IngredientLink name={editing.name} products />
          <Button label="Save" onPress={saveEdit} />
          <Button label="Remove" variant="secondary" onPress={() => remove(editing)} />
        </View>
      ) : null}

      {notice ? <Text style={{ color: colors.success, fontFamily: 'Figtree_600SemiBold' }}>{notice}</Text> : null}

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: moreOpen }} onPress={() => setMoreOpen((open) => !open)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{moreOpen ? 'Hide advanced' : 'Advanced: type an update or undo'}</Text>
      </Pressable>

      {moreOpen ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
            Type “I bought 12 eggs” or “I used half the spinach.” Nothing changes until you confirm.
          </Text>
          <TextInput accessibilityLabel="Type a pantry update" value={said} onChangeText={setSaid} placeholder="I bought 12 eggs" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <Suggestions value={said} kind="ingredient" fill="word" onPick={setSaid} />
          <Button label={reading ? 'Checking…' : 'Review'} disabled={!said.trim() || reading} onPress={() => reviewSentence()} />
          {proposal ? (
            <View style={{ gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, backgroundColor: colors.surface }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 22 }}>{proposal.summary}</Text>
              {Array.isArray(proposal.lines) ? proposal.lines.map((line: { name: string; quantity: string; unit: string; inKitchen: boolean; checked?: boolean }, index: number) => (
                <Pressable key={`${line.name}-${index}`} accessibilityRole="checkbox" aria-checked={Boolean(line.checked)} accessibilityState={{ checked: Boolean(line.checked), disabled: !line.inKitchen }} onPress={() => {
                  if (!line.inKitchen) return;
                  setProposal({ ...proposal, lines: proposal.lines.map((item: { checked?: boolean }, place: number) => place === index ? { ...item, checked: !item.checked } : item) });
                }}>
                  <Text style={{ color: line.inKitchen ? colors.text : colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{line.inKitchen ? (line.checked ? 'Use' : 'Skip') : 'Not here'} · {line.quantity} {line.unit} {line.name}</Text>
                </Pressable>
              )) : null}
              {proposal.confirm && !proposal.blocked ? <Button label="Confirm" onPress={applySentence} /> : null}
              <Button label="Cancel" variant="secondary" onPress={() => setProposal(null)} />
            </View>
          ) : null}
          {log.length ? (
            <View style={{ gap: 4 }}>
              {log.slice(0, 3).map((entry) => <Text key={entry.id} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>{entry.label}</Text>)}
              <Button label="Undo last change" variant="secondary" onPress={undo} />
            </View>
          ) : null}
        </View>
      ) : null}

      <AddGroceries open={adding} existing={items} start={shopDrafts} onClose={() => { setAdding(false); setShopDrafts([]); }} onSave={save} />
    </Page>
  );
}

function labelFor(location?: string) {
  if (location === 'fridge') return 'Fridge';
  if (location === 'freezer') return 'Freezer';
  return 'Cupboard';
}

function field(colors: { text: string; surface: string; line: string }) {
  return { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, fontFamily: 'Figtree_400Regular' as const };
}

export default function ProfilePantry() {
  return <PantryScreen />;
}
