import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Icon } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';

export function Wordmark({ color, leaf, size = 22 }: { color: string; leaf?: string; size?: number }) {
  const router = useRouter();
  const { colors } = useTheme();
  void leaf;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
      <View style={{ width: size > 20 ? 40 : 32, height: size > 20 ? 40 : 32, borderRadius: size > 20 ? 12 : 10, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' }}><Icon name="hat" color={colors.onAccent} size={size > 20 ? 20 : 16} /></View>
      <Text style={{ color, fontFamily: 'Figtree_700Bold', fontSize: size, letterSpacing: -0.6 }}>cuisine<Text style={{ color: colors.olive }}>.</Text></Text>
    </Pressable>
  );
}

export function BrandBar() {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  if (width >= 1024) return null;
  const round = { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Wordmark color={colors.text} leaf={colors.lime} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Saved recipes" onPress={() => router.push('/cookbook')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="bookmark" color={colors.text} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile and settings" onPress={() => router.push('/profile')} style={round}><View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.8, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><Icon name="user" size={16} color={colors.text} /></View></Pressable>
      </View>
    </View>
  );
}
