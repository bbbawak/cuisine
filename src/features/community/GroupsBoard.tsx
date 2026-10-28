import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Rise, Tap } from '@/kit/Motion';
import { chefApi, CookingGroup, GroupMember } from '@/lib/chefApi';
import { studioApi, studioYou, StudioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';

type Hit = { name: string; username: string; isPrivate: boolean; youFollow?: boolean; youPending?: boolean };

export function PeopleFinder({ you }: { you?: StudioYou }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Hit[]>([]);
  const [note, setNote] = useState('');

  React.useEffect(() => {
    const q = query.trim().replace(/^@/, '');
    if (q.length < 2) {
      setPeople([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      studioApi.people(q, you?.id || '').then((body) => {
        setPeople(body.people);
        setNote('');
      }).catch(() => setNote('People search did not respond.'));
    }, 150);
    return () => clearTimeout(timer);
  }, [query, you?.id]);

  async function follow(person: Hit) {
    if (!you?.username) {
      setNote('Create an account from Profile first.');
      return;
    }
    const on = !(person.youFollow || person.youPending);
    try {
      const body = await studioApi.follow(you, person.name, on, person.username);
      setPeople((current) => current.map((item) => item.username === person.username ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item));
      setNote(!on ? `You unfollowed ${person.name}.` : body.status === 'pending' ? `Request sent to ${person.name}. They approve new follows.` : `You follow ${person.name}.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update that follow.');
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Find a cook</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>Search every account by name or @username. A public profile follows right away. A private profile sends a request.</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Name or @username"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        accessibilityLabel="Search cooks by name or username"
        style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 12, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingHorizontal: 12, paddingVertical: 10 }}
      />
      {note ? <Text style={{ color: colors.textMuted }}>{note}</Text> : null}
      {people.map((person, index) => (
        <Rise key={person.username} index={index}>
          <PersonRow person={person} mine={person.username === you?.username} onOpen={() => router.push(`/studio/chef/${person.username}`)} onFollow={() => follow(person)} />
        </Rise>
      ))}
      {query.trim().length >= 2 && !people.length ? <Text style={{ color: colors.textMuted }}>No cook matches those letters yet. They need an account on this server.</Text> : null}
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
  const [you, setYou] = useState<StudioYou | undefined>();
  const [groups, setGroups] = useState<CookingGroup[]>([]);
  const [openId, setOpenId] = useState('');
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [memberQuery, setMemberQuery] = useState('');
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [isPrivate, setPrivate] = useState(false);
  const [note, setNote] = useState('');
  const [requests, setRequests] = useState<{ followerId: string; followerName: string }[]>([]);

  const load = React.useCallback(async () => {
    const current = await studioYou();
    setYou(current);
    const body = await chefApi.groups(current.id);
    setGroups(body.groups);
    if (current.username) {
      const box = await studioApi.inbox(current);
      setRequests(box.requests || []);
    }
  }, []);

  React.useEffect(() => {
    load().catch(() => setNote('Groups could not be loaded.'));
  }, [load]);

  React.useEffect(() => {
    if (!openId || !you?.id) {
      setMembers([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      chefApi.groupMembers(openId, you.id, memberQuery).then((body) => {
        setMembers(body.members);
        setNote('');
      }).catch((err) => setNote(err instanceof Error ? err.message : 'That member search did not respond.'));
    }, 150);
    return () => clearTimeout(timer);
  }, [openId, memberQuery, you?.id]);

  async function create() {
    if (!you?.username) {
      setNote('Create an account from Profile before starting a group.');
      return;
    }
    try {
      await chefApi.createGroup(you.id, { name, about, isPrivate });
      setName('');
      setAbout('');
      setNote(isPrivate ? 'Private group created. New people send a request.' : 'Public group created. People can join.');
      await load();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The group could not be created.');
    }
  }

  async function join(group: CookingGroup) {
    if (!you?.username) {
      setNote('Create an account from Profile before joining.');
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

  async function review(group: CookingGroup, memberId: string, accept: boolean) {
    if (!you) return;
    await chefApi.reviewGroup(group.id, you.id, memberId, accept);
    await load();
    if (openId === group.id) {
      const body = await chefApi.groupMembers(group.id, you.id, memberQuery);
      setMembers(body.members);
    }
  }

  async function followMember(member: GroupMember) {
    if (!you?.username || !member.username) return;
    const on = !(member.youFollow || member.youPending);
    const body = await studioApi.follow(you, member.name, on, member.username);
    setMembers((current) => current.map((item) => item.personId === member.personId ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item));
    setNote(body.status === 'pending' ? `Request sent to ${member.name}.` : on ? `You follow ${member.name}.` : `You unfollowed ${member.name}.`);
  }

  const open = groups.find((group) => group.id === openId);

  return (
    <View style={{ gap: 12 }}>
      <PeopleFinder you={you} />
      {requests.map((item) => (
        <View key={item.followerId} style={{ gap: 8, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 12 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{item.followerName} asked to follow you</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Tap accessibilityLabel={`Accept ${item.followerName}`} onPress={() => you && studioApi.reviewFollow(you, item.followerId, true).then(load)} style={{ backgroundColor: colors.accent, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ color: '#fff', fontFamily: 'Figtree_700Bold' }}>Accept</Text>
            </Tap>
            <Tap accessibilityLabel={`Decline ${item.followerName}`} onPress={() => you && studioApi.reviewFollow(you, item.followerId, false).then(load)} style={{ backgroundColor: colors.accentSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Decline</Text>
            </Tap>
          </View>
        </View>
      ))}
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Start a group</Text>
      <TextInput value={name} onChangeText={setName} placeholder="Group name" placeholderTextColor={colors.textMuted} accessibilityLabel="Group name" style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: 'Figtree_500Medium', fontSize: 16 }} />
      <TextInput value={about} onChangeText={setAbout} placeholder="What this group cooks" placeholderTextColor={colors.textMuted} accessibilityLabel="What this group cooks" style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: 'Figtree_500Medium', fontSize: 16 }} />
      <Tap accessibilityLabel={isPrivate ? 'Private group, selected' : 'Public group'} accessibilityState={{ selected: isPrivate }} onPress={() => setPrivate((value) => !value)} style={{ alignSelf: 'flex-start', backgroundColor: isPrivate ? colors.accent : colors.accentSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text style={{ color: isPrivate ? '#fff' : colors.text, fontFamily: 'Figtree_700Bold' }}>{isPrivate ? 'Private · people request' : 'Public · people join'}</Text>
      </Tap>
      <Tap accessibilityLabel="Create group" onPress={create} style={{ alignSelf: 'flex-start', backgroundColor: colors.accent, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Text style={{ color: '#fff', fontFamily: 'Figtree_700Bold' }}>Create group</Text>
      </Tap>
      {note ? <Text style={{ color: colors.text }}>{note}</Text> : null}
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Groups</Text>
      {groups.length ? groups.map((group, index) => (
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
            {group.you === 'owner' ? group.requests.map((item) => (
              <View key={item.personId} style={{ gap: 8 }}>
                <Text style={{ color: colors.text }}>{item.name} (@{item.username}) asked to join</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Tap accessibilityLabel={`Accept ${item.name}`} onPress={() => review(group, item.personId, true)} style={{ backgroundColor: colors.accent, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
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
      )) : <Text style={{ color: colors.textMuted }}>No groups yet. Start one, then search the people who join.</Text>}
    </View>
  );
}
