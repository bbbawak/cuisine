import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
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

  async function follow() {
    if (!data?.you.name) return;
    const you = await saveStudioYou(data.you.name);
    await studioApi.follow(you, profile?.name || '', !(profile?.youFollow || profile?.youPending), profile?.username || '');
    reload();
  }

  return (
    <Page title={profile?.name || 'Chef'} subtitle={profile ? `@${profile.username}` : ''}>
      <Status loading={loading} error={error ? "Couldn't load that chef." : ''} onRetry={reload}>
        {profile ? (
          <>
            <Text style={{ color: colors.text, lineHeight: 22 }}>{profile.bio || 'No bio yet.'}</Text>
            <Text style={{ color: colors.textMuted }}>{profile.followerCount} following this name on this server · {profile.followingCount} followed</Text>
            {profile.isPrivate ? <Text style={{ color: colors.textMuted }}>This account approves new follows.</Text> : null}
            {data?.you.name && data.you.name !== profile.name ? (
              <Button label={profile.youFollow ? 'Unfollow' : profile.youPending ? 'Cancel request' : profile.isPrivate ? 'Request to follow' : 'Follow'} variant="secondary" onPress={follow} />
            ) : null}
            {data?.you.name && data.you.name !== profile.name ? (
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
