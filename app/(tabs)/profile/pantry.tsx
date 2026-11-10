import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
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

const PLACES: { id: 'all' | PantryLocation; label: string }[] = [
  { id: 'all', label: 'All food' },
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'pantry', label: 'Pantry' },
];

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
  const low = items.filter((item) => isLow(item));
  const shown = useMemo(() => items.filter((item) => {
    if (place !== 'all' && (item.location || 'pantry') !== place) return false;
    return !query.trim() || item.name.toLowerCase().includes(query.trim().toLowerCase());
  }), [items, place, query]);
  const groups = ['Produce', 'Protein', 'Dairy', 'Grains', 'Other'].filter((group) => shown.some((item) => foodGroup(item.name) === group));

  React.useEffect(() => {
    if (params.add !== 'shop') return;
    kitchen.shop().then((rows) => {
      // Only bought rows not already moved into My Kitchen, so a reload never offers the same purchase twice.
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
      // The bought rows are now in My Kitchen: mark them, and drop the add=shop instruction from the address.
      const rows = await kitchen.shop();
      await kitchen.saveShop(rows.map((row) => row.done ? { ...row, inKitchen: true } : row));
      router.setParams({ add: '' });
    }
    setAdding(false);
    setShopDrafts([]);
    setNotice(saved ? (notes[0] || 'Saved to My Kitchen.') : 'This receipt was already added. Nothing was counted twice.');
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
      setProposal({ ...action, recipeId: recipe.id, servings, lines, summary: `Cook ${recipe.title} for ${servings}. Review these amounts before anything is removed.`, confirm: true, key: `say-${Date.now()}` });
    } catch {
      setProposal({ ...action, blocked: true, summary: 'The recipe list did not respond. Nothing was changed.', key: `say-${Date.now()}` });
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
    setNotice(saved ? (result.notes[0] || result.summary || 'My Kitchen was updated.') : 'That change was already saved.');
    if (saved) kitchen.pantryLog().then(setChanges).catch(() => undefined);
    reload();
  }

  async function saveEdit() {
    if (!editing) return;
    if (editing.expires && !/^\d{4}-\d{2}-\d{2}$/.test(editing.expires)) {
      setNotice('Dates use the form YYYY-MM-DD.');
      return;
    }
    const next = items.map((item) => (item.id === editing.id ? { ...editing, updatedAt: new Date().toISOString() } : item));
    const saved = await kitchen.commitPantry(next, `Updated ${editing.name}`);
    if (saved) setStock(next);
    setEditing(null);
    setNotice(`${editing.name} was updated.`);
    if (saved) kitchen.pantryLog().then(setChanges).catch(() => undefined);
    reload();
  }

  async function remove(item: PantryItem) {
    const next = items.filter((row) => row.id !== item.id);
    const saved = await kitchen.commitPantry(next, `Removed ${item.name}`);
    if (saved) setStock(next);
    setEditing(null);
    setNotice(`${item.name} was removed.`);
    if (saved) kitchen.pantryLog().then(setChanges).catch(() => undefined);
    reload();
  }

  async function undo() {
    const entry = await kitchen.undoPantry();
    if (!entry) return;
    setStock(entry.before);
    setChanges(await kitchen.pantryLog());
    setNotice('The last kitchen change was undone.');
    setEditing(null);
    reload();
  }

  return (
    <Page title="Pantry" subtitle="What's in your fridge, freezer and cupboards.">
      <KitchenAdder items={items} onItems={setStock} onSaved={() => { kitchen.pantryLog().then(setChanges).catch(() => undefined); }} />
      <Button label="Add groceries" variant={items.length ? 'secondary' : 'primary'} onPress={() => { setShopDrafts([]); setAdding(true); }} />
      <View style={{ gap: 8 }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Tell your kitchen</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>Try “I bought 12 eggs” or “I used half the spinach.” Nothing changes until you confirm.</Text>
        <TextInput accessibilityLabel="Tell your kitchen" value={said} onChangeText={setSaid} placeholder="I bought 12 eggs" placeholderTextColor={colors.textMuted} style={field(colors)} />
        <Suggestions value={said} kind="ingredient" fill="word" onPick={setSaid} />
        <Button label={reading ? 'Checking the recipe…' : 'Review this'} disabled={!said.trim() || reading} onPress={() => reviewSentence()} />
        {proposal ? (
          <View style={{ gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, backgroundColor: colors.surface }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 16, lineHeight: 22 }}>{proposal.summary}</Text>
            {Array.isArray(proposal.lines) ? proposal.lines.map((line: { name: string; quantity: string; unit: string; inKitchen: boolean; checked?: boolean }, index: number) => (
              <Pressable key={`${line.name}-${index}`} accessibilityRole="checkbox" aria-checked={Boolean(line.checked)} accessibilityState={{ checked: Boolean(line.checked), disabled: !line.inKitchen }} onPress={() => {
                if (!line.inKitchen) return;
                setProposal({ ...proposal, lines: proposal.lines.map((item: { checked?: boolean }, place: number) => place === index ? { ...item, checked: !item.checked } : item) });
              }}>
                <Text style={{ color: line.inKitchen ? colors.text : colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{line.inKitchen ? (line.checked ? 'Use' : 'Skip') : 'Not in My Kitchen'} · {line.quantity} {line.unit} {line.name}</Text>
              </Pressable>
            )) : null}
            {proposal.confirm && !proposal.blocked ? <Button label="Confirm this change" onPress={applySentence} /> : null}
            <Button label="Leave it unchanged" variant="secondary" onPress={() => setProposal(null)} />
          </View>
        ) : null}
      </View>
      {items.length ? <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat value={String(items.length)} label="Food items" />
        <Stat value={String(soon.length)} label="Use soon" />
        <Stat value={String(low.length)} label="Low stock" />
      </View> : null}
      {soon.length ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Needs attention</Text>
          {soon.map((item) => <Text key={item.id} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>{item.name}. {attention(item)?.label}</Text>)}
        </View>
      ) : null}
      {items.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 19 }}>Use-soon dates come only from dates you enter.</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PLACES.map((item) => <Choice key={item.id} label={item.label} selected={place === item.id} onPress={() => setPlace(item.id)} />)}
      </View>
      <TextInput accessibilityLabel="Search your kitchen" value={query} onChangeText={setQuery} placeholder="Search your kitchen" placeholderTextColor={colors.textMuted} style={{ height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, fontFamily: 'Figtree_400Regular' }} />
      <Suggestions value={query} kind="ingredient" options={items.map((item) => item.name)} onPick={setQuery} />
      {loading ? <Text style={{ color: colors.textMuted }}>Loading…</Text> : null}
      {!loading && items.length === 0 ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 21 }}>Your saved pantry is empty. Add groceries here, or enter ingredients directly in Cook with ingredients.</Text> : null}
      {!loading && items.length > 0 && shown.length === 0 ? <Text style={{ color: colors.textMuted }}>Nothing in this part of the kitchen matches.</Text> : null}
      {groups.map((group) => (
        <View key={group} style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>{group}</Text>
          {shown.filter((item) => foodGroup(item.name) === group).map((item) => (
            <View key={item.id} style={{ gap: 6, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} onPress={() => setEditing(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <IngredientMark name={item.name} />
              <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{item.name}</Text>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{[item.amount, item.unit].filter(Boolean).join(' ') || 'Amount not set'} · {labelFor(item.location)}{item.purchased ? ` · Scanned ${item.purchased}` : ''}</Text>
              {item.note ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>{item.note}</Text> : null}
              {attention(item) ? <Text style={{ color: colors.warning, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{attention(item)?.label}</Text> : null}
              {isLow(item) ? <Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Low stock</Text> : null}
              </View>
            </Pressable>
            <IngredientLink name={item.name} products />
            </View>
          ))}
        </View>
      ))}
      {editing ? (
        <View style={{ gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 14, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Edit {editing.name}</Text>
          <TextInput accessibilityLabel="Pantry amount" value={editing.amount} onChangeText={(amount) => setEditing({ ...editing, amount })} placeholder="Amount" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <TextInput accessibilityLabel="Pantry unit" value={editing.unit} onChangeText={(unit) => setEditing({ ...editing, unit })} placeholder="Unit" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <Suggestions value={editing.unit} kind="any" options={UNITS} onPick={(unit) => setEditing({ ...editing, unit })} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PLACES.filter((item) => item.id !== 'all').map((item) => <Choice key={item.id} label={item.label} selected={editing.location === item.id} onPress={() => setEditing({ ...editing, location: item.id as PantryLocation })} />)}
          </View>
          <TextInput accessibilityLabel="Pantry best-before date" value={editing.expires || ''} onChangeText={(expires) => setEditing({ ...editing, expires })} placeholder="Best before YYYY-MM-DD" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <TextInput accessibilityLabel="Low-stock threshold" value={editing.lowAt || ''} onChangeText={(lowAt) => setEditing({ ...editing, lowAt })} placeholder="Low when the amount is at or below" placeholderTextColor={colors.textMuted} style={field(colors)} />
          <Button label="Save changes" onPress={saveEdit} />
          <Button label="Remove" variant="secondary" onPress={() => remove(editing)} />
        </View>
      ) : null}
      {notice ? <Text style={{ color: colors.success, fontFamily: 'Figtree_600SemiBold' }}>{notice}</Text> : null}
      {log.length ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Recent changes</Text>
          {log.slice(0, 4).map((entry) => <Text key={entry.id} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>{entry.label}</Text>)}
        </View>
      ) : null}
      {log.length ? <Button label="Undo last change" variant="secondary" onPress={undo} /> : null}
      <AddGroceries open={adding} existing={items} start={shopDrafts} onClose={() => { setAdding(false); setShopDrafts([]); }} onSave={save} />
    </Page>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 12, gap: 2 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28 }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{label}</Text>
    </View>
  );
}

function labelFor(location?: string) {
  if (location === 'fridge') return 'Fridge';
  if (location === 'freezer') return 'Freezer';
  return 'Pantry';
}

function field(colors: { text: string; surface: string; line: string }) {
  return { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, fontFamily: 'Figtree_400Regular' as const };
}

export default function ProfilePantry() {
  return <PantryScreen />;
}
