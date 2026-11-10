import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { MenuRow, Page, Status, useLoad } from '@/features/menu/ui';
import { saveStudioYou, studioApi, studioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';

export default function ChefProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(async () => {
    const you = await studioYou();
    const body = await studioApi.profile(String(username), you);
    return { you, profile: body.profile };
  }, [username]);
  const { data, error, loading, reload } = useLoad(load);
  const profile = data?.profile;
  const [note, setNote] = React.useState('');
  const mine = Boolean(profile && data?.you.username && data.you.username === profile.username);

  async function remove(person: { id: string; name: string }) {
    if (!data?.you || !person.id) return;
    setNote('');
    try {
      await studioApi.removeFollower(data.you, person.id);
      setNote(`${person.name} is no longer following you.`);
      reload();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not remove that follower.');
    }
  }

  async function follow() {
    if (!data?.you.username || !profile || mine) return;
    setNote('');
    try {
      await studioApi.follow(data.you, profile.name, !(profile.youFollow || profile.youPending), profile.username);
      reload();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update that follow.');
    }
  }

  return (
    <Page title={profile?.name || 'Chef'} subtitle={profile ? `@${profile.username}` : ''}>
      <Status loading={loading} error={error ? "Couldn't load that chef." : ''} onRetry={reload}>
        {profile ? (
          <>
            <Text style={{ color: colors.text, lineHeight: 22 }}>{profile.bio || 'No bio yet.'}</Text>
            <Text style={{ color: colors.textMuted }}>{profile.followerCount} followers · {profile.followingCount} following</Text>
            {mine && (profile.followers || []).length ? <View style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Followers</Text>
              {(profile.followers || []).map((person) => <View key={person.username || person.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, color: colors.text }}>{person.name}{person.username ? ` · @${person.username}` : ''}</Text>
                <Button label="Remove" variant="secondary" onPress={() => remove(person)} />
              </View>)}
            </View> : null}
            {!mine && (profile.followers || []).length ? <Text style={{ color: colors.textMuted }}>{(profile.followers || []).map((person) => person.username ? `@${person.username}` : person.name).join(', ')}</Text> : null}
            {profile.isPrivate ? <Text style={{ color: colors.textMuted }}>This account approves new follows.</Text> : null}
            {note ? <Text style={{ color: colors.text }}>{note}</Text> : null}
            {data?.you.username && !mine ? (
              <Button label={profile.youFollow ? 'Unfollow' : profile.youPending ? 'Cancel request' : profile.isPrivate ? 'Request to follow' : 'Follow'} variant="secondary" onPress={follow} />
            ) : null}
            {data?.you.username && !mine ? (
              <Button label="Invite to co-host" onPress={() => router.push(`/studio/host?cohost=${encodeURIComponent(profile.name)}`)} />
            ) : null}
            <Text style={{ color: colors.textMuted, lineHeight: 20 }}>After you go live, turn your camera on. Your co-host joins, taps Join the stage, then turns their camera on. Four people can be on camera.</Text>
            {(profile.sessions || []).map((item) => (
              <MenuRow key={item.code} title={item.title} body={`${item.status} · ${item.cuisine}`} onPress={() => router.push(`/studio/${item.code}`)} />
            ))}
            {!profile.sessions.length ? <Text style={{ color: colors.textMuted }}>No public sessions yet.</Text> : null}
          </>
        ) : null}
      </Status>
    </Page>
  );
}
