import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Share, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Field } from '@/features/menu/ui';
import { GroceryList } from '@/features/plan/GroceryList';
import { GroceryCheckout } from '@/features/plan/GroceryCheckout';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import type { ShopItem } from '@/lib/kitchen';
import { useTheme } from '@/theme/ThemeProvider';

type SharedList = { id: string; title: string; items: ShopItem[]; revision: number; updatedAt: string; owner: boolean; memberCount: number; accepting: boolean };
const endpoint = () => getApiUrl() + '/api/shopping/shared';
export function SharedGroceryLists({ source, currency }: { source: ShopItem[]; currency: string }) {
  const { colors } = useTheme();
  const [lists, setLists] = useState<SharedList[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const selected = lists.find(list => list.id === selectedId);
  const replace = (list: SharedList) => setLists(existing => [list, ...existing.filter(row => row.id !== list.id)]);
  const refresh = useCallback(async () => {
    if (lock.current) return;
    const ticket = generation.current;
    try { const result = await requestJson<{ lists: SharedList[] }>(endpoint()); if (!lock.current && ticket === generation.current) setLists(result.lists); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to refresh lists.'); }
  }, []);
  // Poll only while this collaborative panel is mounted and visible. Mutations use a revision check.
  useEffect(() => { void refresh(); const timer = setInterval(() => void refresh(), 15000); return () => clearInterval(timer); }, [refresh]);
  async function action(run: () => Promise<void>) {
    if (lock.current) return false;
    lock.current = true; generation.current++; setBusy(true); setMessage('');
    try { await run(); return true; }
    catch (error) {
      const conflict = error as { status?: number; body?: { list?: SharedList }; message?: string };
      if (conflict.status === 409 && conflict.body?.list) replace(conflict.body.list);
      setMessage(conflict.message || 'Something went wrong. Please retry.');
      return false;
    } finally { lock.current = false; setBusy(false); }
  }
  async function create(copy: boolean) {
    if (!title.trim()) return;
    await action(async () => {
      const result = await requestJson<{ list: SharedList; inviteCode: string }>(endpoint(), { method: 'POST', body: JSON.stringify({ title: title.trim(), items: copy ? source : [] }) });
      replace(result.list); setSelectedId(result.list.id); setInvite(result.inviteCode); setTitle('');
    });
  }
  async function join() {
    await action(async () => {
      const result = await requestJson<{ list: SharedList }>(endpoint() + '/join', { method: 'POST', body: JSON.stringify({ code }) });
      replace(result.list); setSelectedId(result.list.id); setCode(''); setInvite('');
    });
  }
  async function save(items: ShopItem[]) {
    if (!selected) return false;
    return action(async () => {
      const result = await requestJson<{ list: SharedList }>(endpoint() + '/' + selected.id, { method: 'PUT', body: JSON.stringify({ revision: selected.revision, items }) });
      replace(result.list);
    });
  }
  async function add() {
    if (!selected || !name.trim()) return;
    if (await save([...selected.items, { id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10), name: name.trim(), amount: amount.trim(), done: false }])) { setName(''); setAmount(''); }
  }
  return <View style={{ gap: 12, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>Shared grocery lists</Text>
    <Text style={{ color: colors.textMuted }}>Invite another signed-in Chloe user to edit the same checklist. Changes refresh automatically; conflicting edits are never silently overwritten.</Text>
    <Button label="Refresh shared lists" variant="secondary" disabled={busy} onPress={refresh} />
    {lists.map(list => <Button key={list.id} label={list.title + ' · ' + list.memberCount + ' shopper(s)'} variant="secondary" onPress={() => { setSelectedId(list.id); setInvite(''); }} />)}
    <Field label="New shared list name" value={title} onChangeText={setTitle} placeholder="Weekend groceries" />
    <Button label="Create shared list" disabled={busy || !title.trim()} onPress={() => create(false)} />
    {source.length ? <Button label="Share a copy of current groceries" disabled={busy || !title.trim()} variant="secondary" onPress={() => create(true)} /> : null}
    <Field label="Invitation code" value={code} onChangeText={setCode} placeholder="Paste invitation code" />
    <Button label="Join shared list" variant="secondary" disabled={busy || !code.trim()} onPress={join} />
    {invite ? <View style={{ gap: 6 }}><Text selectable style={{ color: colors.text }}>{invite}</Text><Text style={{ color: colors.textMuted }}>Anyone with this code can join while invitations are open. Share it only with someone you trust.</Text><Button label="Share invitation code" onPress={() => Share.share({ message: 'Join my Chloe grocery list with this invitation code: ' + invite }).catch(() => setMessage('Copy the invitation code above.'))} /></View> : null}
    {selected ? <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 20, fontFamily: 'Figtree_700Bold' }}>{selected.title}</Text>
      <Text style={{ color: colors.textMuted }}>{selected.memberCount} shopper(s) · Last updated {new Date(selected.updatedAt).toLocaleString()}</Text>
      <Field label="Add an ingredient" value={name} onChangeText={setName} placeholder="Tomatoes" />
      <Field label="Quantity" value={amount} onChangeText={setAmount} placeholder="500 g" />
      <Button label="Add ingredient" disabled={busy || !name.trim()} onPress={add} />
      <GroceryList items={selected.items} currency={currency} onChange={save} onRemove={id => { void save(selected.items.filter(item => item.id !== id)); }} />
      {selected.items.some(item => !item.done) ? <GroceryCheckout items={selected.items} title={selected.title} /> : null}
      {selected.owner && selected.accepting ? <Button label="Close invitations" variant="secondary" disabled={busy} onPress={() => action(async () => { const result = await requestJson<{list:SharedList}>(endpoint() + '/' + selected.id + '/close', { method:'POST' }); replace(result.list); setInvite(''); })} /> : null}
    </View> : null}
    {message ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{message}</Text> : null}
  </View>;
}
