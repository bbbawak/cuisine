import { useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { kitchen } from '@/lib/kitchen';
import { studioYou } from '@/lib/studio';
import { MenuRow, Page, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(async () => {
    const [memories, you] = await Promise.all([kitchen.memories(), studioYou()]);
    return { memories, you };
  }, []);
  const { data } = useLoad(load);
  const memories = data?.memories || [];
  const you = data?.you;

  return (
    <Page title="Profile">
      <View style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 26, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.background, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>You</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 28, letterSpacing: -0.6 }}>{you?.username ? you.name : 'Your kitchen'}</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{you?.username ? `@${you.username}` : 'Recipes, pantry, and cooking stay on this device.'}</Text>
          </View>
        </View>
      </View>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
        Global sessions ask you to confirm you are 18. A government ID check is not available yet. Your public name is a display name.
      </Text>
      {memories.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Cooked together</Text>
          {memories.slice(0, 3).map((memory) => (
            <Text key={memory.id} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>{memory.title} · {memory.when}</Text>
          ))}
        </View>
      ) : null}
      <MenuRow title={you?.username ? 'Your account' : 'Create an account'} body={you?.username ? 'People can find this name and invite you' : 'A username people can search and invite'} onPress={() => router.push(you?.username ? '/studio/me' : '/sign-in')} />
      <MenuRow title="Meal plan" onPress={() => router.push('/profile/plan')} />
      <MenuRow title="Cookbook" body="Folders for recipes you keep" onPress={() => router.push('/cookbook')} />
      <MenuRow title="Saved" body="Recipes you kept" onPress={() => router.push('/profile/saved')} />
      <MenuRow title="Recipe photos" body="Approve a picture before cooks see it" onPress={() => router.push('/profile/photos')} />
      <MenuRow title="Achievements" onPress={() => router.push('/profile/achievements')} />
      <MenuRow title="Leaderboard" onPress={() => router.push('/profile/leaderboard')} />
      <MenuRow title="Chef memory" body="Notes the assistant should remember" onPress={() => router.push('/profile/chef-memory')} />
      <MenuRow title="Settings" onPress={() => router.push('/profile/settings')} />
    </Page>
  );
}
