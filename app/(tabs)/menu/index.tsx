import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { GroupRow, MenuGroup, Page } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Full Menu page — the hub that lived behind More before the four-tab redesign.
 * Primary tabs stay Today · Explore · Menu · You; Create/Studio live in this hub.
 */
export default function MenuScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const go = (href: string) => router.push(href as never);

  return (
    <Page title="Menu" subtitle="Cook, discover, create, and your kitchen. Studio lives here.">
      <Rise>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask Chloe"
          onPress={() => { if (!openChloeMode({ listen: true })) go('/home/assistant?voice=1'); }}
          style={({ pressed }) => ({
            minHeight: 84,
            borderRadius: 22,
            paddingHorizontal: 18,
            paddingVertical: 16,
            backgroundColor: colors.midnight,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            opacity: pressed ? 0.92 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          })}
        >
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.terracotta, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mic" size={22} color={colors.ivory} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.ivory, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Ask Chloe</Text>
            <Text style={{ color: colors.washMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>Talk through a dish, a plan, or what is in the fridge.</Text>
          </View>
          <Icon name="chev" size={18} color={colors.washMuted} />
        </Pressable>
      </Rise>

      <Rise index={1}><MenuGroup title="Cook">
        <GroupRow icon="utensils" title="Start cooking" body="Recipes and active sessions" onPress={() => go('/home/cook')} />
        <GroupRow icon="cal" title="Meal plan" body="Choose meals for the week" onPress={() => go('/home/meal-plan')} />
        <GroupRow icon="cart" title="Groceries" body="What is still missing" onPress={() => go('/cookbook/shopping')} />
        <GroupRow icon="basket" title="Pantry" body="Food you already have" onPress={() => go('/profile/pantry')} />
      </MenuGroup></Rise>

      <Rise index={2}><MenuGroup title="Discover">
        <GroupRow icon="explore" title="Countries & cuisines" body="Browse the world of food" onPress={() => go('/home/atlas')} />
        <GroupRow icon="star" title="Occasions" body="Holiday and celebration menus" onPress={() => go('/home/occasions')} />
        <GroupRow icon="play" title="Clips" body="Short cooking videos" onPress={() => go('/home/discover')} />
        <GroupRow icon="users" title="Community" body="Posts and challenges from other cooks" onPress={() => go('/challenges/feed')} />
        <GroupRow icon="users" title="Live rooms" body="Public cooks when a host goes live" onPress={() => go('/live')} />
      </MenuGroup></Rise>

      <Rise index={3}><MenuGroup title="Create">
        <GroupRow icon="camera" title="Studio" body="Record, import, and edit cooking video" onPress={() => go('/studio/create')} />
        <GroupRow icon="users" title="Host Cook Together" body="Invite friends into a private room" onPress={() => go('/studio/host')} />
        <GroupRow icon="pen" title="Write a recipe" body="Add your own or adapt one you saved" onPress={() => go('/cookbook/create')} />
      </MenuGroup></Rise>

      <Rise index={4}><MenuGroup title="You">
        <GroupRow icon="bookmark" title="Saved recipes" body="Your cookbook" onPress={() => go('/cookbook?section=saved')} />
        <GroupRow icon="book" title="Collections" body="Your cookbook folders" onPress={() => go('/cookbook')} />
        <GroupRow icon="user" title="Profile & settings" body="Preferences, privacy, measurements" onPress={() => go('/profile')} />
        <GroupRow icon="bell" title="Notifications" body="Replies, follows, and reminders" onPress={() => go('/home/notifications')} />
        <GroupRow icon="hat" title="My Kitchen" body="Pantry, plans, shopping, saved" onPress={() => go('/kitchen')} />
      </MenuGroup></Rise>
    </Page>
  );
}
