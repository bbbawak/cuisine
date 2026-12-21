import { canUseAccount } from '@/lib/accountAccess';
import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Rise, Tap } from '@/kit/Motion';
import { chefApi, CookingGroup, GroupMember } from '@/lib/chefApi';
import { studioApi, studioYou, StudioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';
import { RecipeLookup } from '@/features/search/RecipeLookup';

type Hit = { name: string; username: string; isPrivate: boolean; youFollow?: boolean; youPending?: boolean; reason?: string };

export function PeopleFinder({ you, initialQuery = '', embedded = false, hideEmpty = false }: { you?: StudioYou; initialQuery?: string; embedded?: boolean; hideEmpty?: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState(/^(find|find cooks?|cooks?)$/i.test(initialQuery.trim()) ? '' : initialQuery);
  const [people, setPeople] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState('');
  // Before anything is typed: real public cooks who have published something, and why they might suit you.
  const [suggested, setSuggested] = useState<Hit[] | null>(null);
  React.useEffect(() => {
    if (embedded) setQuery(initialQuery);
  }, [embedded, initialQuery]);
  React.useEffect(() => {
    if (embedded) return undefined;
    let live = true;
    studioApi.suggestedCooks(you?.id || '').then((body) => { if (live) setSuggested(body.cooks); }).catch(() => { if (live) setSuggested([]); });
    return () => { live = false; };
  }, [you?.id, embedded]);

  React.useEffect(() => {
    const q = query.trim().replace(/^@/, '');
    if (q.length < 2) {
      setPeople([]);
      setSearching(false);
      return undefined;
    }
    let live = true;
    setPeople([]);
    setSearching(true);
    setNote('');
    const timer = setTimeout(() => {
      studioApi.people(q, you?.id || '').then((body) => {
        if (!live) return;
        setPeople(body.people);
        setNote(body.people.length >= 200 ? 'Showing 200 matches. Keep typing the username to narrow them.' : '');
      }).catch(() => { if (live) setNote('People search did not respond.'); }).finally(() => { if (live) setSearching(false); });
    }, 150);
    return () => { live = false; clearTimeout(timer); };
  }, [query, you?.id]);

  async function follow(person: Hit) {
    if (!you || !await canUseAccount(you)) {
      setNote('This community action is unavailable in guest mode.');
      return;
    }
    const on = !(person.youFollow || person.youPending);
    try {
      const body = await studioApi.follow(you, person.name, on, person.username);
      setPeople((current) => current.map((item) => item.username === person.username ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item));
      setSuggested((current) => current ? current.map((item) => item.username === person.username ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item) : current);
      setNote(!on ? `You unfollowed ${person.name}.` : body.status === 'pending' ? `Request sent to ${person.name}. They approve new follows.` : `You follow ${person.name}.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update that follow.');
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {embedded ? null : <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Find a cook</Text>}
      {embedded ? null : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>Every account can be found by name or @username. Private profiles approve new followers.</Text>}
      {embedded ? null : <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Name or @username"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        accessibilityLabel="Search cooks by name or username"
        style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 12, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingHorizontal: 12, paddingVertical: 10 }}
      />}
      {note ? <Text style={{ color: colors.textMuted }}>{note}</Text> : null}
      {people.map((person, index) => (
        <Rise key={person.username} index={index}>
          <PersonRow person={person} mine={person.username === you?.username} onOpen={() => router.push(`/studio/chef/${person.username}`)} onFollow={() => follow(person)} />
        </Rise>
      ))}
      {query.trim().length < 2 && suggested?.length ? <View style={{ gap: 8 }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Cooks sharing recipes</Text>
        {suggested.map((person, index) => <Rise key={person.username} index={index}><View style={{ gap: 2 }}>
          <PersonRow person={person} mine={person.username === you?.username} onOpen={() => router.push(`/studio/chef/${person.username}`)} onFollow={() => follow(person)} />
          {person.reason ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, paddingLeft: 4 }}>{person.reason}</Text> : null}
        </View></Rise>)}
      </View> : null}
      {query.trim().length < 2 && suggested && !suggested.length ? <Text style={{ color: colors.textMuted, lineHeight: 21 }}>No public cooks have shared recipes or posts yet. Recipes from the Cuisine kitchen are in Explore while the community grows.</Text> : null}
      {searching ? <Text style={{ color: colors.textMuted }}>Finding cooks…</Text> : null}
      {!hideEmpty && !searching && !note && query.trim().length >= 2 && !people.length ? <Text style={{ color: colors.textMuted }}>No account uses that name or @{query.trim().replace(/^@/, '')}. A username appears after that person creates an account on this server.</Text> : null}
    </View>
  );
}

function PersonRow({ person, mine, onOpen, onFollow }: { person: Hit; mine: boolean; onOpen: () => void; onFollow: () => void }) {
  const { colors } = useTheme();
  const label = person.youFollow ? 'Following' : person.youPending ? 'Requested' : person.isPrivate ? 'Request' : 'Follow';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 12 }}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{person.name}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 14 }}>@{person.username}{person.isPrivate ? ' · Approves new follows' : ''}</Text>
      </Pressable>
      {mine ? <Text style={{ color: colors.textMuted }}>You</Text> : (
        <Tap accessibilityLabel={`${label} ${person.name}`} onPress={onFollow} style={{ backgroundColor: colors.accentSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{label}</Text>
        </Tap>
      )}
    </View>
  );
}

export function GroupsBoard() {
  const { colors } = useTheme();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [you, setYou] = useState<StudioYou | undefined>();
  const [groups, setGroups] = useState<CookingGroup[]>([]);
  const [openId, setOpenId] = useState('');
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [memberQuery, setMemberQuery] = useState('');
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [isPrivate, setPrivate] = useState(false);
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'discover' | 'joined'>('joined');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const current = await studioYou();
      setYou(current);
      const body = await chefApi.groups(current.id);
      setGroups(body.groups);
    } catch { setFailed(true); } finally { setLoading(false); }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    if (!openId || !you?.id) {
      setMembers([]);
      return undefined;
    }
    let live = true;
    setMembers([]);
    const timer = setTimeout(() => {
      chefApi.groupMembers(openId, you.id, memberQuery).then((body) => {
        if (!live) return;
        setMembers(body.members);
        setNote('');
      }).catch((err) => { if (live) setNote(err instanceof Error ? err.message : 'That member search did not respond.'); });
    }, 150);
    return () => { live = false; clearTimeout(timer); };
  }, [openId, memberQuery, you?.id]);

  async function create() {
    if (!you || !await canUseAccount(you)) {
      setNote('This community action is unavailable in guest mode.');
      return;
    }
    try {
      if (busy) return;
      setBusy(true);
      const created = await chefApi.createGroup(you.id, { name, about, isPrivate });
      setCreating(false);
      setScope('joined');
      setQuery('');
      setOpenId(created.group.id);
      setName('');
      setAbout('');
      setNote(isPrivate ? 'Private group created. New people send a request.' : 'Public group created. People can join.');
      await load();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The group could not be created.');
    } finally { setBusy(false); }
  }

  async function join(group: CookingGroup) {
    if (!you || !await canUseAccount(you)) {
      setNote('This community action is unavailable in guest mode.');
      return;
    }
    try {
      const body = await chefApi.joinGroup(group.id, you.id);
      setNote(body.status === 'pending' ? `Request sent to ${group.name}.` : `You joined ${group.name}.`);
      await load();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not join that group.');
    }
  }

  async function leave(group: CookingGroup) {
    if (!you) return;
    try {
      await chefApi.leaveGroup(group.id, you.id);
      if (openId === group.id) setOpenId('');
      setNote(`You left ${group.name}.`);
      await load();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not leave that group.');
    }
  }

  async function review(group: CookingGroup, memberId: string, accept: boolean) {
    if (!you) return;
    try {
      await chefApi.reviewGroup(group.id, you.id, memberId, accept);
      await load();
      if (openId === group.id) {
        const body = await chefApi.groupMembers(group.id, you.id, memberQuery);
        setMembers(body.members);
      }
    } catch (err) { setNote(err instanceof Error ? err.message : 'Could not review that request.'); }
  }

  async function followMember(member: GroupMember) {
    if (!you?.username || !member.username) return;
    try {
    const on = !(member.youFollow || member.youPending);
    const body = await studioApi.follow(you, member.name, on, member.username);
    setMembers((current) => current.map((item) => item.personId === member.personId ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item));
    setNote(body.status === 'pending' ? `Request sent to ${member.name}.` : on ? `You follow ${member.name}.` : `You unfollowed ${member.name}.`);
    } catch (err) { setNote(err instanceof Error ? err.message : 'Could not update that follow.'); }
  }

  const shown = groups.filter((group) => (scope === 'joined' ? group.you !== 'none' : group.you === 'none') && (!query.trim() || `${group.name} ${group.about}`.toLowerCase().includes(query.trim().toLowerCase())));
  const groupPage = useResultPage(shown, 12, `${scope}:${query}`);
  const open = groups.find((group) => group.id === openId);

  return (
    <View style={{ gap: 12 }}>
      {note ? <Text style={{ color: colors.text }}>{note}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 21 }}>Cooking groups</Text>
        <Tap accessibilityLabel={creating ? 'Close new group' : 'New group'} onPress={async () => {if(!await canUseAccount(you || null)){setNote('This community action is unavailable in guest mode.');return;}setCreating(value=>!value);}} style={{ backgroundColor: creating ? colors.accentSoft : colors.accentFill, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Text style={{ color: creating ? colors.text : '#fff', fontFamily: 'Figtree_700Bold' }}>{creating ? 'Cancel' : 'New group'}</Text>
        </Tap>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['joined', 'discover'] as const).map((item) => <Tap key={item} accessibilityLabel={item === 'joined' ? 'My groups' : 'Discover groups'} accessibilityState={{ selected: scope === item }} onPress={() => setScope(item)} style={{ minHeight: 44, justifyContent: 'center', borderRadius: 16, paddingHorizontal: 14, backgroundColor: scope === item ? colors.accentFill : colors.surfaceSoft }}><Text style={{ color: scope === item ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item === 'joined' ? 'My groups' : 'Discover groups'}</Text></Tap>)}
      </View>
      <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Search groups" placeholder="Search groups by name or interest" placeholderTextColor={colors.textMuted} style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 46, fontFamily: 'Figtree_400Regular', fontSize: 16 }} />
      {query.trim().length >= 2 && !shown.length ? <RecipeLookup query={query} onQuery={setQuery} label="Recipes" /> : null}
      {loading ? <Text style={{ color: colors.textMuted }}>Loading groups…</Text> : null}
      {failed ? <View style={{ gap: 8 }}><Text style={{ color: colors.text }}>Couldn't load groups.</Text><Tap accessibilityLabel="Retry groups" onPress={load}><Text style={{ color: colors.accent }}>Try again</Text></Tap></View> : null}
      {creating ? (
        <View style={{ gap: 10, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 }}>
      <TextInput value={name} onChangeText={setName} placeholder="Group name" placeholderTextColor={colors.textMuted} accessibilityLabel="Group name" style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: 'Figtree_500Medium', fontSize: 16 }} />
      <TextInput value={about} onChangeText={setAbout} placeholder="What this group cooks" placeholderTextColor={colors.textMuted} accessibilityLabel="What this group cooks" style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: 'Figtree_500Medium', fontSize: 16 }} />
      <Tap accessibilityLabel={isPrivate ? 'Private group, selected' : 'Public group'} accessibilityState={{ selected: isPrivate }} onPress={() => setPrivate((value) => !value)} style={{ alignSelf: 'flex-start', backgroundColor: isPrivate ? colors.accentFill : colors.accentSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text style={{ color: isPrivate ? '#fff' : colors.text, fontFamily: 'Figtree_700Bold' }}>{isPrivate ? 'Private · people request' : 'Public · people join'}</Text>
      </Tap>
      <Tap accessibilityLabel="Create group" disabled={busy || !name.trim()} accessibilityState={{ disabled: busy || !name.trim(), busy }} onPress={create} style={{ alignSelf: 'flex-start', backgroundColor: colors.accentFill, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Text style={{ color: '#fff', fontFamily: 'Figtree_700Bold' }}>{busy ? 'Creating…' : 'Create group'}</Text>
      </Tap>
        </View>
      ) : null}
      {shown.length ? groupPage.items.map((group, index) => (
        <Rise key={group.id} index={index}>
          <View style={{ gap: 8, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={group.name} onPress={() => { setOpenId(openId === group.id ? '' : group.id); setMemberQuery(''); }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{group.name}</Text>
              <Text style={{ color: colors.textMuted, marginTop: 4 }}>{group.isPrivate ? 'Private' : 'Public'} · {group.memberCount === 1 ? '1 cook' : `${group.memberCount} cooks`}{group.about ? ` · ${group.about}` : ''}</Text>
            </Pressable>
            {group.you === 'none' ? (
              <Tap accessibilityLabel={group.isPrivate ? `Request to join ${group.name}` : `Join ${group.name}`} onPress={() => join(group)} style={{ alignSelf: 'flex-start', backgroundColor: colors.accentSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{group.isPrivate ? 'Request to join' : 'Join'}</Text>
              </Tap>
            ) : null}
            {group.you === 'pending' ? <Text style={{ color: colors.textMuted }}>Request sent. The group approves new people.</Text> : null}
            {group.you === 'member' ? (
              <Tap accessibilityLabel={`Leave ${group.name}`} onPress={() => leave(group)} style={{ alignSelf: 'flex-start', backgroundColor: colors.accentSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Leave</Text>
              </Tap>
            ) : null}
            {group.you === 'owner' ? group.requests.map((item) => (
              <View key={item.personId} style={{ gap: 8 }}>
                <Text style={{ color: colors.text }}>{item.name} (@{item.username}) asked to join</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Tap accessibilityLabel={`Accept ${item.name}`} onPress={() => review(group, item.personId, true)} style={{ backgroundColor: colors.accentFill, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
                    <Text style={{ color: '#fff', fontFamily: 'Figtree_700Bold' }}>Accept</Text>
                  </Tap>
                  <Tap accessibilityLabel={`Decline ${item.name}`} onPress={() => review(group, item.personId, false)} style={{ backgroundColor: colors.accentSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Decline</Text>
                  </Tap>
                </View>
              </View>
            )) : null}
            {open?.id === group.id && group.you !== 'none' && group.you !== 'pending' ? (
              <View style={{ gap: 8 }}>
                <TextInput value={memberQuery} onChangeText={setMemberQuery} placeholder="Find a name or @username in this group" placeholderTextColor={colors.textMuted} autoCapitalize="none" accessibilityLabel={`Find a username in ${group.name}`} style={{ color: colors.text, borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontFamily: 'Figtree_500Medium' }} />
                {members.map((member) => (
                  <PersonRow key={member.personId} person={{ name: member.name, username: member.username, isPrivate: member.isPrivate === true, youFollow: member.youFollow, youPending: member.youPending }} mine={member.personId === you?.id} onOpen={() => member.username && router.push(`/studio/chef/${member.username}`)} onFollow={() => followMember(member)} />
                ))}
                {memberQuery.trim() && !members.length ? <Text style={{ color: colors.textMuted }}>Nobody in this group matches those letters.</Text> : null}
              </View>
            ) : null}
          </View>
        </Rise>
      )) : !loading && !failed ? <Text style={{ color: colors.textMuted, lineHeight: 22 }}>{query.trim() ? 'No groups match your search.' : scope === 'joined' ? 'Your groups will appear here. Explore Discover groups to find your cooking circle, or start one.' : 'No new groups to discover yet. Start a group around something you love to cook.'}</Text> : null}
      <ResultPager page={groupPage} label="groups" />
    </View>
  );
}
