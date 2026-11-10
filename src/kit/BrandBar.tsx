import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Icon } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';

export function Wordmark({ color, leaf, size = 22 }: { color: string; leaf: string; size?: number }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
      <View style={{ width: size > 20 ? 30 : 26, height: size > 20 ? 30 : 26, borderRadius: 15, backgroundColor: leaf, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="leaf" color="#17211A" size={size > 20 ? 16 : 14} />
      </View>
      <Text style={{ color, fontFamily: 'Figtree_700Bold', fontSize: size, letterSpacing: -0.6 }}>cuisine<Text style={{ color: colors.olive }}>.</Text></Text>
    </Pressable>
  );
}

export function BrandBar() {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  if (width >= 1024) return null;
  const round = { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Wordmark color={colors.text} leaf={colors.lime} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push('/home/notifications')} style={round}><Icon name="bell" color={colors.text} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile and settings" onPress={() => router.push('/profile')} style={round}><Icon name="user" color={colors.text} /></Pressable>
      </View>
    </View>
  );
}
