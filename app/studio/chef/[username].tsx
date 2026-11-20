import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { MenuRow, Page, Status, useLoad } from '@/features/menu/ui';
import { studioApi, studioYou } from '@/lib/studio';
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
  const ink = { color: colors.text, fontFamily: 'Figtree_700Bold' as const, fontSize: 16 };
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular' as const, lineHeight: 22 };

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
      <Status loading={loading} loadingLabel="Opening this cook’s kitchen…" error={error ? "Couldn't load that chef." : ''} onRetry={reload}>
        {profile ? (
          <>
            <Text style={{ color: colors.text, lineHeight: 22 }}>{profile.bio || 'No bio yet.'}</Text>
            <Text style={{ color: colors.textMuted }}>{profile.followerCount} followers · {profile.followingCount} following</Text>
            {mine && (profile.followers || []).length ? <View style={{ gap: 8 }}>
              <Text style={ink}>Followers</Text>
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
            {(profile.collections || []).length ? <View style={{ gap: 8 }}>
              <Text style={ink}>{mine ? 'Your collections' : 'Collections'}</Text>
              <Text style={muted}>Named recipe playlists this cook keeps.</Text>
              {(profile.collections || []).map((folder) => (
                <View key={folder.id} style={{ minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{folder.name}</Text>
                  <Text style={muted}>{folder.count} {folder.count === 1 ? 'recipe' : 'recipes'}</Text>
                </View>
              ))}
            </View> : null}
            {(profile.saved || []).length ? <View style={{ gap: 8 }}>
              <Text style={ink}>{mine ? 'Recipes you saved' : 'Saved recipes'}</Text>
              <Text style={muted}>{mine ? 'Followers can open these from your profile.' : 'Recipes this cook bookmarked.'}</Text>
              {(profile.saved || []).map((recipe) => (
                <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}` as never)} style={{ minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
                  <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{recipe.title}</Text>
                </Pressable>
              ))}
            </View> : null}
            {(profile.hearted || []).length ? <View style={{ gap: 8 }}>
              <Text style={ink}>{mine ? 'Recipes you hearted' : 'Hearted recipes'}</Text>
              {(profile.hearted || []).map((recipe) => (
                <Pressable key={`heart-${recipe.id}`} accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}` as never)} style={{ minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: colors.line }}>
                  <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{recipe.title}</Text>
                </Pressable>
              ))}
            </View> : null}
            {!mine && !(profile.saved || []).length && !(profile.hearted || []).length && !(profile.collections || []).length ? (
              <Text style={muted}>{profile.youFollow || profile.isPrivate !== true ? 'No shared saves or collections yet.' : 'Follow to see saved recipes and collections when they share them.'}</Text>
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
