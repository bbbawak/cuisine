import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { Sheet } from '@/kit/Sheet';
import { chefApi, Recipe } from '@/lib/chefApi';
import { CookbookFolder, kitchen } from '@/lib/kitchen';
import { useTheme } from '@/theme/ThemeProvider';

// One place to keep a recipe: Saved recipes and any collections, with a new collection made right
// here, so saving never sends you to another screen and back.
export function SaveSheet({ recipe, visible, onClose, onSaved }: { recipe: Recipe; visible: boolean; onClose: () => void; onSaved?: (saved: boolean) => void }) {
  const { colors } = useTheme();
  const [saved, setSaved] = useState(false);
  const [folders, setFolders] = useState<CookbookFolder[]>([]);
  const [inFolder, setInFolder] = useState<Set<string>>(new Set());
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const load = useCallback(async () => {
    const [ids, list] = await Promise.all([kitchen.saved(), kitchen.folders()]);
    const holding = await Promise.all(list.map(async (folder) => ((await kitchen.folderRecipes(folder.id)).some((item) => item.id === recipe.id) ? folder.id : '')));
    setSaved(ids.includes(recipe.id)); setFolders(list); setInFolder(new Set(holding.filter(Boolean)));
  }, [recipe.id]);
  useEffect(() => { if (visible) { setNote(''); load().catch(() => setNote('Your collections could not be opened.')); } }, [visible, load]);

  async function toggleSaved() {
    setBusy('saved');
    try { const ids = await kitchen.saved(); const next = ids.includes(recipe.id) ? ids.filter((id) => id !== recipe.id) : [...ids, recipe.id]; await kitchen.saveSaved(next); setSaved(next.includes(recipe.id)); onSaved?.(next.includes(recipe.id)); }
    catch { setNote('That change could not be saved.'); } finally { setBusy(''); }
  }
  async function toggleFolder(folder: CookbookFolder) {
    setBusy(folder.id);
    try {
      if (inFolder.has(folder.id)) { await kitchen.removeFolderRecipe(folder.id, recipe.id); setInFolder((set) => { const next = new Set(set); next.delete(folder.id); return next; }); }
      else { await chefApi.saveToFolder(folder.id, recipe); setInFolder((set) => new Set(set).add(folder.id)); }
    } catch { setNote(`${folder.name} could not be updated.`); } finally { setBusy(''); }
  }
  async function create() {
    const title = name.trim(); if (!title) return;
    setBusy('new');
    try { const { folder } = await chefApi.createFolder(title); await chefApi.saveToFolder(folder.id, recipe); setName(''); setFolders((list) => list.some((item) => item.id === folder.id) ? list : [...list, folder]); setInFolder((set) => new Set(set).add(folder.id)); setNote(`Added to ${folder.name}.`); }
    catch (error) { setNote(error instanceof Error && error.message ? error.message : 'That collection could not be created.'); } finally { setBusy(''); }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Save to…">
      <View style={{ gap: 14 }}>
        <View style={[styles.group, { borderColor: colors.line, backgroundColor: colors.surface }]}>
          <Row icon="bookmark" title="Saved recipes" on={saved} busy={busy === 'saved'} onPress={toggleSaved} first />
          {folders.map((folder) => <Row key={folder.id} icon="list" title={folder.name} on={inFolder.has(folder.id)} busy={busy === folder.id} onPress={() => toggleFolder(folder)} />)}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput accessibilityLabel="New collection name" value={name} onChangeText={setName} onSubmitEditing={create} placeholder="New collection, e.g. Weeknight dinners" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface }]} />
          <Pressable accessibilityRole="button" accessibilityLabel="Create collection and add this recipe" disabled={!name.trim() || busy === 'new'} onPress={create} style={[styles.add, { backgroundColor: name.trim() ? colors.accentFill : colors.skeleton }]}><Icon name="plus" size={20} color={name.trim() ? colors.onAccent : colors.textMuted} /></Pressable>
        </View>
        {note ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{note}</Text> : null}
      </View>
    </Sheet>
  );
}

function Row({ icon, title, on, busy, onPress, first }: { icon: IconName; title: string; on: boolean; busy: boolean; onPress: () => void; first?: boolean }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on, busy }} aria-checked={on} accessibilityLabel={title} disabled={busy} onPress={onPress} style={({ pressed }) => [styles.row, first ? null : { borderTopWidth: 1, borderTopColor: colors.line }, pressed ? { backgroundColor: colors.surfaceSoft } : null]}>
    <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}><Icon name={icon} size={17} color={colors.accent} /></View>
    <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
    <View style={[styles.check, { borderColor: on ? colors.accentFill : colors.line, backgroundColor: on ? colors.accentFill : 'transparent' }]}>{on ? <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>✓</Text> : null}</View>
  </Pressable>;
}

const styles = StyleSheet.create({
  group: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: 'Figtree_600SemiBold', fontSize: 15 },
  check: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontFamily: 'Figtree_400Regular', fontSize: 15 },
  add: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
