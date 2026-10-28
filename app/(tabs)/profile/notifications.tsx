import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { studioApi, studioYou } from '@/lib/studio';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

type Notice = { id: string; title: string; body: string; time: string; code: string };

export function NotificationsBody() {
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(async () => {
    const you = await studioYou();
    const box = await studioApi.inbox(you);
    const notices: Notice[] = [
      ...box.notices.map((notice) => ({
        id: notice.id,
        title: notice.kind === 'scheduled' ? 'Scheduled cook' : notice.kind === 'live' ? 'Live now' : notice.kind === 'follow' ? 'Follow request' : 'Cook Together',
        body: notice.startsAt ? `${notice.text} ${new Date(notice.startsAt).toLocaleString()}` : notice.text,
        time: notice.at ? new Date(notice.at).toLocaleString() : '',
        code: notice.code || '',
      })),
      ...box.invites.map((invite) => ({
        id: `${invite.code}-${invite.role}`,
        title: 'Invitation',
        body: `${invite.from} invited you to ${invite.title}.`,
        time: '',
        code: invite.code,
      })),
      ...box.requests.map((request) => ({
        id: request.followerId,
        title: 'Follow request',
        body: `${request.followerName} asked to follow you.`,
        time: '',
        code: '',
      })),
    ];
    return { notices };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const notices = data?.notices || [];
  return (
    <Status loading={loading} error={error ? "Couldn't load notifications." : ''} empty={!loading && !error && notices.length === 0 ? 'No notifications yet.' : ''} onRetry={reload}>
      <View style={{ gap: 10 }}>
        {notices.map((notice) => (
          <Pressable key={notice.id} accessibilityRole="button" onPress={() => (notice.code ? router.push(`/studio/${notice.code}`) : notice.title === 'Follow request' ? router.push('/challenges') : undefined)} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{notice.title}</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>{notice.body}</Text>
            {notice.time ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 12 }}>{notice.time}</Text> : null}
          </Pressable>
        ))}
      </View>
    </Status>
  );
}

export default function NotificationsScreen() {
  return (
    <Page title="Notifications">
      <NotificationsBody />
    </Page>
  );
}
