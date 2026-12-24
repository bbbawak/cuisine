import { useRouter } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { AppearanceControl } from '@/kit/AppearanceControl';
import { Icon } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';

export function Wordmark({ color, leaf, size = 22 }: { color: string; leaf?: string; size?: number }) {
  const router = useRouter();
  const { colors } = useTheme();
  void leaf;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ color, fontFamily: 'Figtree_700Bold', fontSize: size + 3, letterSpacing: -1.4 }}>cuisine<Text style={{ color: colors.accent }}>.</Text></Text>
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
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',paddingHorizontal:0,paddingVertical:0 }}>
      <Wordmark color={colors.text} leaf={colors.lime} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 0 }}>
        <AppearanceControl />
        <Pressable accessibilityRole="button" accessibilityLabel="All destinations" onPress={() => router.push('/menu')} style={round}><Icon name="list" color={colors.text} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile and settings" onPress={() => router.push('/profile')} style={round}><View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.8, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><Icon name="user" size={16} color={colors.text} /></View></Pressable>
      </View>
    </View>
  );
}
