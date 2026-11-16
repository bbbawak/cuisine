import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

// Shown for any address the app does not have (expo-router 2 uses a catch-all route for this). It replaces the developer "Unmatched Route" page.
export default function NotFound() {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, backgroundColor: colors.background }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 32, lineHeight: 40, textAlign: 'center' }}>This page isn't here</Text>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24, textAlign: 'center', maxWidth: 420 }}>The address may be old or mistyped. Search for the dish, or start from Home.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Go to Home" onPress={() => router.replace('/')} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.accentFill }}>
        <Text style={{ color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Go to Home</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Search for a dish" onPress={() => router.replace('/explore')} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Search for a dish</Text>
      </Pressable>
    </View>
  );
}
