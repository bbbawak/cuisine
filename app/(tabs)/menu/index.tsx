import { DestinationHeading } from '@/kit/DestinationHeading';
import { useWindowDimensions } from '@/kit/appWindow';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { GroupRow, MenuGroup, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const groups = [
  { title: 'Cook', items: [
    { icon: 'utensils', title: 'Start cooking', body: 'Recipes and active sessions', href: '/home/cook' },
    { icon: 'cal', title: 'Plan Week', body: 'Choose meals for the week', href: '/home/meal-plan' },
    { icon: 'cart', title: 'Groceries', body: 'What is still missing', href: '/cookbook/shopping' },
    { icon: 'basket', title: 'My Kitchen', body: 'Fridge, freezer, and pantry', href: '/kitchen' },
    { icon: 'cart', title: 'Market', body: 'Nearby stores and retailer prices', href: '/home/market' },
    { icon: 'utensils', title: 'Dining out', body: 'Find restaurants near you', href: '/home/dining' },
  ] },
  { title: 'Discover', items: [
    { icon: 'explore', title: 'Discover food by place', body: 'Featured dishes by destination', href: '/home/discover?places=1' },
    { icon: 'explore', title: 'Countries & cuisines', body: 'Browse the world of food', href: '/home/atlas' },
    { icon: 'star', title: 'Occasions', body: 'Holiday and celebration menus', href: '/home/occasions' },
    { icon: 'play', title: 'Clips', body: 'Short cooking videos', href: '/home/discover' },
    { icon: 'users', title: 'Community', body: 'Posts and challenges from other cooks', href: '/challenges/feed' },
    { icon: 'users', title: 'Live rooms', body: 'Public cooks when a host goes live', href: '/challenges/feed?lane=live' },
  ] },
  { title: 'Create', items: [
    { icon: 'camera', title: 'Studio', body: 'Record, import, and edit cooking video', href: '/studio/create' },
    { icon: 'users', title: 'Host Cook Together', body: 'Invite friends into a private room', href: '/studio/host' },
    { icon: 'pen', title: 'Write a recipe', body: 'Add your own or adapt one you saved', href: '/cookbook/create' },
  ] },
  { title: 'You', items: [
    { icon: 'bookmark', title: 'Saved recipes', body: 'Your cookbook', href: '/cookbook?section=saved' },
    { icon: 'book', title: 'Collections', body: 'Your cookbook folders', href: '/cookbook/collections' },
    { icon: 'user', title: 'Profile', body: 'Your cooking activity and preferences', href: '/profile' },
    { icon: 'gear', title: 'Settings', body: 'Theme, installation, and account', href: '/profile/settings' },
    { icon: 'bell', title: 'Notifications', body: 'Replies, follows, and reminders', href: '/home/notifications' },
  ] },
] as const;

export default function MenuScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const visible = groups.map(group => ({
    ...group,
    items: group.items.filter(item => `${group.title} ${item.title} ${item.body}`.toLowerCase().includes(needle)),
  })).filter(group => group.items.length > 0);
  const columns = width >= 760;
  const groupStyle = columns ? styles.half : styles.full;
  const go = (href: string) => router.push(href as never);

  return (
    <Page title="All destinations" bare wide>
      <DestinationHeading icon="explore" title="All destinations" />
      <TextInput accessibilityLabel="Search destinations" placeholder="Search destinations…" placeholderTextColor={colors.textMuted}
        value={query} onChangeText={setQuery}
        style={[styles.search, { color: colors.text, backgroundColor: colors.surfaceSoft }]} />
      <View style={styles.groups}>
        {visible.map(group => (
          <View key={group.title} style={groupStyle}>
            <MenuGroup title={group.title}>
              {group.items.map(item => <GroupRow key={item.href} {...item} onPress={() => go(item.href)} />)}
            </MenuGroup>
          </View>
        ))}
        {!visible.length ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>No destinations match your search.</Text> : null}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 48, borderWidth: 0, borderRadius: 999, paddingHorizontal: 16, fontFamily: 'Inter_500Medium', fontSize: 15 },
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' },
  half: { flexBasis: '47%', flexGrow: 1, minWidth: 0 },
  full: { width: '100%' },
});
