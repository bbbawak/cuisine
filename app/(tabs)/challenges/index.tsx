import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { PeopleStack } from '@/kit/PeopleStack';
import { chefApi } from '@/lib/chefApi';
import { playClick } from '@/kit/click';
import { readDeviceContacts } from '@/lib/deviceContacts';
import { saveStudioYou, StudioCard, studioApi, studioYou, StudioYou } from '@/lib/studio';
import { Suggestions } from '@/features/menu/complete';
import { MenuRow, Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const LABELS = { public: 'Public', followers: 'Followers', invite: 'Invite only' };

type ChefHit = { name: string; username: string; bio: string; isPrivate: boolean; youFollow?: boolean; youPending?: boolean; matchedBy?: 'phone' | 'name' };

function when(item: StudioCard) {
  if (item.status === 'live') return item.here === 1 ? '1 person here' : `${item.here} people here`;
  if (item.status === 'draft') return 'Draft';
  if (item.startsAt) return new Date(item.startsAt).toLocaleString();
  if (item.status === 'ended') return 'Ended';
  return 'Scheduled';
}

export default function CommunityScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ chef?: string }>();
  const [filter, setFilter] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [name, setName] = useState('');
  const [directory, setDirectory] = useState<ChefHit[]>([]);
  const [contacts, setContacts] = useState<ChefHit[]>([]);
  const [peopleNote, setPeopleNote] = useState('');
  const [note, setNote] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const load = React.useCallback(async () => {
    const you = await studioYou();
    const [board, notes, challenges, recipes] = await Promise.all([
      studioApi.sessions(you),
      you.name ? studioApi.inbox(you) : Promise.resolve({ invites: [], rsvps: [] as never[], notices: [], requests: [] }),
      chefApi.challenges(),
      chefApi.recipes(),
    ]);
    const images: Record<string, string> = {};
    recipes.recipes.forEach((recipe) => {
      if (recipe.image && recipe.imageStatus !== 'review') images[recipe.id] = recipe.image;
    });
    return { you, sessions: board.sessions, following: board.following, friends: board.friends || [], notes, challenges: challenges.challenges, images };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const you = data?.you;

  React.useEffect(() => {
    if (params.chef) setFriendQuery(String(params.chef));
  }, [params.chef]);

  React.useEffect(() => {
    const q = friendQuery.trim().replace(/^@/, '');
    if (!q) return undefined;
    const timer = setTimeout(() => {
      studioApi.people(q, you?.id || '').then((body) => {
        setDirectory(body.people);
        setPeopleNote('');
      }).catch(() => setPeopleNote('Chef search did not respond.'));
    }, 150);
    return () => clearTimeout(timer);
  }, [friendQuery, you?.id]);
  const sessions = data?.sessions || [];
  const query = filter.trim().toLowerCase();
  const match = (item: StudioCard) => !query || `${item.title} ${item.hostName} ${item.cuisine} ${item.language}`.toLowerCase().includes(query);
  const seen = new Set<string>();
  const once = (items: StudioCard[]) => items.filter((item) => {
    if (seen.has(item.code)) return false;
    seen.add(item.code);
    return true;
  });
  const liveAll = sessions.filter((item) => item.status === 'live' && match(item));
  const upcomingAll = sessions.filter((item) => item.status === 'scheduled' && match(item));
  const pastAll = sessions.filter((item) => item.status === 'ended' && match(item));
  const mineAll = you ? sessions.filter((item) => item.hostId === you.id) : [];
  const followed = new Set((data?.following || []).map((item) => item.toLowerCase()));
  const followingAll = sessions.filter((item) => followed.has(item.hostName.toLowerCase()));
  const live = once(liveAll);
  const upcoming = once(upcomingAll);
  const mine = once(mineAll);
  const following = once(followingAll);
  const past = once(pastAll);
  const notices = (data?.notes.notices || []).filter((item, index, list) => list.findIndex((row) => row.code === item.code && row.text === item.text) === index).slice(0, 3);

  async function saveName() {
    if (!you) return;
    await saveStudioYou(name || you.name);
    reload();
  }

  async function changeFollow(person: ChefHit, on: boolean) {
    if (!you?.username) {
      setNote('Create an account from Profile first. Then people can see who followed them.');
      return;
    }
    try {
      const body = await studioApi.follow(you, person.name, on, person.username);
      if (!on) setNote(`You unfollowed ${person.name}.`);
      else if (body.status === 'pending') setNote(`Request sent to ${person.name}. They approve new follows.`);
      else setNote(`You follow ${person.name}. When they go live or schedule a cook, it shows in Notifications.`);
      setDirectory((current) => current.map((item) => item.username === person.username ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item));
      setContacts((current) => current.map((item) => item.username === person.username ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item));
      reload();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update that follow.');
    }
  }

  async function findInContacts() {
    if (!you?.username) {
      setPeopleNote('Create an account from Profile first. Add your phone number on your chef profile so friends can find you too.');
      return;
    }
    setContactBusy(true);
    setPeopleNote('');
    try {
      const result = await readDeviceContacts();
      if (!result.ok) {
        if (result.reason) setPeopleNote(result.reason);
        return;
      }
      const phones = result.contacts.flatMap((item) => item.phones);
      const names = result.contacts.map((item) => item.name).filter(Boolean);
      if (!phones.length && !names.length) {
        setPeopleNote('No names or phone numbers were in the contacts you shared.');
        setContacts([]);
        return;
      }
      const body = await studioApi.contacts(you, phones, names);
      setContacts(body.people);
      setPeopleNote(body.people.length ? '' : 'None of those contacts match a ChefBuddy name or a phone number saved on a profile.');
    } catch (err) {
      setPeopleNote(err instanceof Error ? err.message : 'Contacts could not be checked.');
    } finally {
      setContactBusy(false);
    }
  }

  const friendNeedle = friendQuery.trim().toLowerCase().replace(/^@/, '');
  const people = friendNeedle ? directory.filter((person) => person.username.toLowerCase().includes(friendNeedle) || person.name.toLowerCase().includes(friendNeedle)) : [];

  return (
    <Page title="Cook Together" subtitle="Watch, cook along, or host. Your pantry stays private.">
      <Button label="Friends feed" onPress={() => router.push('/challenges/feed')} />
      <Button label="Host a session" onPress={() => router.push('/studio/host')} />
      <Button label="Library" variant="secondary" onPress={() => router.push('/studio/library')} />
      <View style={{ gap: 12, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18, lineHeight: 24 }}>Find a friend</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>
        A public profile follows right away. A private profile sends a request. Contacts stay on your phone.
      </Text>
      <TextInput
        value={friendQuery}
        onChangeText={setFriendQuery}
        placeholder="Name or @username"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        style={{ color: colors.text, backgroundColor: colors.background, borderColor: colors.line, borderWidth: 1, borderRadius: 12, fontFamily: 'Figtree_500Medium', fontSize: 16, lineHeight: 22, paddingHorizontal: 12, paddingVertical: 10 }}
      />
      <Suggestions value={friendQuery} kind="person" onPick={setFriendQuery} />
      <Button label="Find friends in contacts" variant="secondary" loading={contactBusy} onPress={findInContacts} />
      {peopleNote ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{peopleNote}</Text> : null}
      {people.map((person) => <ChefRow key={person.username} person={person} youName={you?.username} onFollow={changeFollow} onOpen={() => router.push(`/studio/chef/${person.username}`)} />)}
      {friendNeedle && !people.length ? <Text style={{ color: colors.textMuted }}>No chef matches those letters yet. They need an account on this server.</Text> : null}
      {contacts.length ? <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>From your contacts</Text> : null}
      {contacts.map((person) => <ChefRow key={`contact-${person.username}`} person={person} youName={you?.username} onFollow={changeFollow} onOpen={() => router.push(`/studio/chef/${person.username}`)} />)}
      {note ? <Text style={{ color: colors.text }}>{note}</Text> : null}
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>People you follow</Text>
      {(data?.friends || []).length ? (data?.friends || []).map((friend) => (
        <MenuRow key={`${friend.username}-${friend.name}`} title={friend.name} body={friend.username ? `@${friend.username}` : 'Followed by name'} onPress={() => friend.username && router.push(`/studio/chef/${friend.username}`)} />
      )) : <Text style={{ color: colors.textMuted, fontSize: 15, lineHeight: 22 }}>Nobody yet.</Text>}
      </View>
      <TextInput
        value={filter}
        onChangeText={setFilter}
        placeholder="Filter sessions"
        placeholderTextColor={colors.textMuted}
        style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingVertical: 8 }}
      />
      <Suggestions value={filter} kind="food" options={(data?.sessions || []).map((item) => item.title).filter(Boolean)} onPick={setFilter} />
      <Status loading={loading} error={error ? "Couldn't load cooking sessions." : ''} onRetry={reload}>
        <NameRow you={you} name={name} setName={setName} onSave={saveName} />
        {notices.map((item) => (
          <MenuRow key={item.id} title="For you" body={item.text} onPress={() => item.code && router.push(`/studio/${item.code}`)} />
        ))}
        {(data?.notes.requests || []).map((item) => (
          <View key={item.followerId} style={{ gap: 10, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 14 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16, lineHeight: 22 }}>{item.followerName} asked to follow you</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Button label="Accept" onPress={() => you && studioApi.reviewFollow(you, item.followerId, true).then(reload)} /></View>
              <View style={{ flex: 1 }}><Button label="Decline" variant="secondary" onPress={() => you && studioApi.reviewFollow(you, item.followerId, false).then(reload)} /></View>
            </View>
          </View>
        ))}
        <Section title="Live now" empty="Nobody is live right now. Host a session when you are ready to cook." items={live} images={data?.images || {}} onOpen={(code) => router.push(`/studio/${code}`)} />
        {upcoming.length ? <Section title="Upcoming" empty="" items={upcoming} images={data?.images || {}} onOpen={(code) => router.push(`/studio/${code}`)} /> : null}
        {mineAll.length === 0 ? <Section title="My studio" empty="Sessions you host will show up here." items={[]} images={{}} onOpen={() => undefined} /> : mine.length ? <Section title="My studio" empty="" items={mine} images={data?.images || {}} onOpen={(code) => router.push(`/studio/${code}`)} /> : null}
        {followingAll.length === 0 ? <Section title="Cooks from people you follow" empty="When someone you follow hosts a public cook, it shows here." items={[]} images={{}} onOpen={() => undefined} /> : following.length ? <Section title="Cooks from people you follow" empty="" items={following} images={data?.images || {}} onOpen={(code) => router.push(`/studio/${code}`)} /> : null}
        {past.length ? <Section title="Past sessions" empty="" items={past} images={data?.images || {}} onOpen={(code) => router.push(`/studio/${code}`)} /> : null}
        {(data?.notes.invites || []).map((item) => (
          <MenuRow key={item.code} title={`${item.from} invited you`} body={`${item.title} · ${item.role}`} onPress={() => router.push(`/studio/${item.code}`)} />
        ))}
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Any recipe, together</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
          Every cuisine in the kitchen. Send a code. The camera stays off.
        </Text>
        <Button label="Cook any recipe" variant="secondary" onPress={() => router.push('/explore/kitchen')} />
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Challenges</Text>
        {(data?.challenges || []).map((item) => (
          <MenuRow key={item.id} title={item.title} body={`${item.difficulty} · ${item.reward}`} onPress={() => router.push(`/challenges/${item.id}`)} />
        ))}
      </Status>
    </Page>
  );
}

function ChefRow({ person, youName, onFollow, onOpen }: { person: ChefHit; youName?: string; onFollow: (person: ChefHit, on: boolean) => void; onOpen: () => void }) {
  const { colors } = useTheme();
  const mine = Boolean(youName && person.username === youName);
  const label = person.youFollow ? 'Following' : person.youPending ? 'Cancel' : person.isPrivate ? 'Request' : 'Follow';
  const how = person.matchedBy === 'phone' ? 'Same saved phone number' : person.matchedBy === 'name' ? 'Name matches a contact' : person.isPrivate && !person.youFollow ? 'Approves new follows' : '';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable accessibilityRole="button" onPress={() => { playClick(); onOpen(); }} style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16, lineHeight: 22 }}>{person.name}</Text>
        <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 14, lineHeight: 20 }}>@{person.username}</Text>
        {how ? <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 18 }}>{how}</Text> : null}
      </Pressable>
      {mine ? <Text style={{ color: colors.textMuted }}>You</Text> : (
        <Pressable accessibilityRole="button" onPress={() => { playClick(); onFollow(person, !(person.youFollow || person.youPending)); }} style={{ backgroundColor: colors.accentSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{label}</Text>
        </Pressable>
      )}
    </View>
  );
}

function NameRow({ you, name, setName, onSave }: { you?: StudioYou; name: string; setName: (value: string) => void; onSave: () => void }) {
  const { colors } = useTheme();
  React.useEffect(() => {
    if (you?.name) setName(you.name);
  }, [you?.name, setName]);
  return (
    <View style={{ gap: 8 }}>
      {you?.username ? null : <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Your display name</Text>}
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
        {you?.username ? `Signed in as @${you.username}. Invites use ${you.name}.` : 'Create an account from Profile so people can find you and invite you. This name is not a legal name.'}
      </Text>
      {you?.username ? null : (
        <>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Display name"
            placeholderTextColor={colors.textMuted}
            style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 18, paddingVertical: 8 }}
          />
          <Button label="Save display name" variant="secondary" onPress={onSave} />
        </>
      )}
    </View>
  );
}

function Section({ title, empty, items, images, onOpen }: { title: string; empty: string; items: StudioCard[]; images: Record<string, string>; onOpen: (code: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{title}</Text>
      {items.length ? items.map((item) => {
        const photo = images[item.recipeId];
        const withWhom = (item.cohosts || []).join(', ');
        return (
          <Pressable
            key={`${title}-${item.code}`}
            accessibilityRole="button"
            accessibilityLabel={`${item.status === 'live' ? 'Watch' : 'Attend'} ${item.title}`}
            onPress={() => onOpen(item.code)}
            style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, overflow: 'hidden' }}
          >
            {photo ? <Image source={{ uri: photo }} style={{ width: '100%', height: 120 }} /> : null}
            <View style={{ padding: 14, gap: 4 }}>
              <Text style={{ color: item.status === 'live' ? colors.orange : colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>
                {item.status === 'live' ? 'LIVE' : LABELS[item.visibility]} · {when(item)}
              </Text>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{item.title}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <PeopleStack color={colors.accent} ring={colors.surface} fill={colors.accentSoft} size={22} />
                <Text numberOfLines={2} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20, flex: 1 }}>{item.hostName}{withWhom ? ` with ${withWhom}` : ''} · {item.cuisine || 'Home cooking'}</Text>
              </View>
            </View>
          </Pressable>
        );
      }) : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>{empty}</Text>}
    </View>
  );
}
