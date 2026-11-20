import { useRouter, useFocusEffect } from 'expo-router';
import React from 'react';
import { Icon } from '@/kit/Icon';
import { Text, View } from 'react-native';
import { kitchen } from '@/lib/kitchen';
import { supabaseConfigured } from '@/lib/supabase';
import { syncLabel, useSyncState } from '@/lib/sync';
import { studioYou } from '@/lib/studio';
import { getSessionToken } from '@/lib/session';
import { getApiUrl } from '@/utils/api';
import { GroupRow, MenuGroup, Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const sync = useSyncState();
  const load = React.useCallback(async () => {
    const [memories, you, session] = await Promise.all([kitchen.memories(), studioYou(), getSessionToken(`${getApiUrl()}/api/accounts/me`)]);
    return { memories, you, signedIn: Boolean(session) };
  }, []);
  const { data,loading,error,reload } = useLoad(load);
  useFocusEffect(React.useCallback(()=>{reload();},[reload]));
  const memories = data?.memories || [];
  const you = data?.you;

  return (
    <Page title="Profile" subtitle="Your account, household and preferences.">
      <Status loading={loading} error={error?'Could not load your profile. Please try again.':''} onRetry={reload}>
      <View style={{ backgroundColor: 'transparent', borderWidth: 0, paddingVertical: 4, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.clearLightStrong, borderWidth: 1, borderColor: colors.glassLine, alignItems: 'center', justifyContent: 'center' }}>
            {you?.name ? <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{you.name.slice(0,1).toUpperCase()}</Text> : <Icon name="user" color={colors.accent} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 22, letterSpacing: -0.3 }}>{you?.username ? you.name : 'Not signed in'}</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{you?.username ? `@${you.username}` : 'Recipes, pantry, and cooking stay on this device.'}</Text>
          </View>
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
        <GroupRow icon="basket" title="Shopping list" body="The same list used by recipes and meal planning" onPress={()=>router.push('/cookbook/shopping')}/>
        <GroupRow icon="book" title="Your recipes" body="Saved recipes, your creations, drafts, and collections" onPress={()=>router.push('/cookbook')}/>
      </MenuGroup>
      <MenuGroup title="Account">
        {you?.username && !data?.signedIn ? <GroupRow icon="user" title="Sign in to your account" body="Use your existing account to publish, share, and join cooks." onPress={() => router.push('/sign-in')} /> : null}
        <GroupRow icon="user" title={you?.username ? 'Your account' : 'Create an account'} body={you?.username ? 'People can find this name and invite you' : 'A username friends can search and invite'} onPress={() => router.push(you?.username ? '/studio/me' : '/sign-in')} />
        <GroupRow icon="explore" title="Your kitchen on every device" body={syncLabel(sync, supabaseConfigured)} onPress={() => router.push(sync.on || !supabaseConfigured ? '/profile/settings' : '/sign-in')} />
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
