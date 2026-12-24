import { useRouter, useFocusEffect } from 'expo-router';
import React from 'react';
import { Icon } from '@/kit/Icon';
import { Pressable, Text, View } from 'react-native';
import { kitchen } from '@/lib/kitchen';
import { studioYou } from '@/lib/studio';
import { getSessionToken } from '@/lib/session';
import { getApiUrl } from '@/utils/api';
import { GroupRow, MenuGroup, Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(async () => {
    const [memories, you, session] = await Promise.all([kitchen.memories(), studioYou(), getSessionToken(`${getApiUrl()}/api/accounts/me`)]);
    return { memories, you, signedIn: Boolean(session) };
  }, []);
  const { data,loading,error,reload } = useLoad(load);
  useFocusEffect(React.useCallback(()=>{reload();},[reload]));
  const memories = data?.memories || [];
  const you = data?.you;

  return (
    <Page title="Profile">
      <Status loading={loading} error={error?'Could not load your profile. Please try again.':''} onRetry={reload}>
      <View style={{ gap: 18 }}>
        <View style={{ gap: 12, padding: 22, borderRadius: 24, backgroundColor: colors.wash, flexDirection: 'row', alignItems: 'center' }}>
          <View accessible={false} style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Icon name="user" color={colors.wash} size={27} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}><Text accessibilityRole="header" style={{ color: colors.washInk, fontFamily: 'Figtree_700Bold', fontSize: 30, lineHeight: 36 }}>{you?.username ? you.name : 'Guest'}</Text>
          <Text style={{ color: colors.washMuted, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>{you?.username ? `@${you.username}` : 'Recipes, pantry, and cooking stay on this device.'}</Text></View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([
            { label: 'My Kitchen', icon: 'basket', href: '/kitchen' },
            { label: 'Saved recipes', icon: 'bookmark', href: '/profile/saved' },
            { label: 'Groceries', icon: 'cart', href: '/cookbook/shopping' },
          ] as const).map(action => (
            <Pressable key={action.href} accessibilityRole="button" onPress={() => router.push(action.href)}
              style={({ pressed }) => ({ minHeight: 56, flex: 1, flexBasis: 84, gap: 5, alignItems: 'center', justifyContent: 'center',
                padding: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface })}>
              <Icon name={action.icon} color={colors.accent} size={18} />
              <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', textAlign: 'center' }}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {memories.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Cooked together</Text>
          {memories.slice(0, 3).map((memory) => (
            <Text key={memory.id} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>{memory.title} · {memory.when}</Text>
          ))}
        </View>
      ) : null}
      <MenuGroup title="In your kitchen">
        <GroupRow icon="box" title="Pantry" body="Ingredients, quantities, and expiry dates" onPress={()=>router.push('/profile/pantry')}/>
        <GroupRow icon="book" title="Your recipes" body="Saved recipes, your creations, drafts, and collections" onPress={()=>router.push('/cookbook')}/>
      </MenuGroup>
      <MenuGroup title="Preferences">
        {data?.signedIn && you?.username ? <GroupRow icon="user" title="Your account" body="Manage your profile" onPress={() => router.push('/studio/me')} /> : null}
        <GroupRow icon="heart" title="Household, diet, and allergies" body="Preferences for meal planning and ingredient matching" onPress={() => router.push('/profile/life')} />
        <GroupRow icon="sparkle" title="Chef memory" body="Notes the assistant should remember" onPress={() => router.push('/profile/chef-memory')} />
      </MenuGroup>
      <MenuGroup title="Your cooking">
        <GroupRow icon="trophy" title="Achievements" onPress={() => router.push('/profile/achievements')} />
        <GroupRow icon="star" title="Leaderboard" onPress={() => router.push('/profile/leaderboard')} />
        <GroupRow icon="image" title="Recipe photo credits" body="Photography sources and attribution" onPress={() => router.push('/profile/photos')} />
      </MenuGroup>
      <MenuGroup>
        <GroupRow icon="gear" title="Settings" body="Theme, notifications, privacy" onPress={() => router.push('/profile/settings')} />
      </MenuGroup>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 19 }}>
        Public cooking sessions are for adults (18+). Your public name is a display name.
      </Text>
      </Status>
    </Page>
  );
}
