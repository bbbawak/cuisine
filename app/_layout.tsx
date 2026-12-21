import { ChloeMode } from '@/features/assistant/ChloeMode';
import { PreviewAccessibility } from '@/kit/PreviewAccessibility';
import { DefaultTheme, ThemeProvider as NavTheme } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// Each weight is imported from its own file so the app ships only the six faces it uses,
// not every weight in the font packages.
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { BotanicalBackdrop } from '@/features/community/Botanical';
import { ToastProvider } from '@/kit/Feedback';
import { useAuth, AuthProvider } from '@/lib/supabase';
import { startSync } from '@/lib/sync';
import { AppStage } from '@/kit/AppStage';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Gate({ children }: { children: React.ReactNode }) {
  const { configured, ready, session } = useAuth();
  const userId = session?.user?.id || null;

  useEffect(() => {
    if (ready) startSync(userId).catch(() => undefined);
  }, [ready, userId]);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    const onAuth = segments[0] === '(auth)';
    if (configured && !session && !onAuth) {
      router.replace('/sign-in');
    }
    if (configured && session && onAuth) {
      router.replace('/home');
    }
  }, [configured, ready, session, segments, router]);

  return <>{children}</>;
}

const clearNav = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: '#FAFAF7', card: '#FAFAF7' },
};

function RootStack() {
  // Native screens fade gently unless the device asks for reduced motion.
  const [reduceMotion, setReduceMotion] = React.useState(true);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  const { scheme, colors } = useTheme();
  const { ready, session } = useAuth();
  const accountId = session?.user.id;
  const nav = { ...clearNav, colors: { ...clearNav.colors, background: colors.background, card: colors.background } };
  const surround = scheme === 'dark' ? '#070C0A' : '#F4F1EA';
  return (
    <NavTheme value={nav}>
    <View style={{ flex: 1, backgroundColor: surround }}>
      <AppStage surround={surround} canvas={colors.background}>
        <BotanicalBackdrop />
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: reduceMotion || Platform.OS === 'web' ? 'none' : 'fade',
            animationDuration: reduceMotion ? 0 : 220,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        <PreviewAccessibility />
        {ready ? <ChloeMode key={accountId || 'device'} accountId={accountId} /> : null}
      </AppStage>
    </View>
    </NavTheme>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Fraunces_600SemiBold,
  });

  const web = Platform.OS === 'web';
  useEffect(() => {
    if (web || loaded) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, web]);

  if (!web && !loaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <Gate>
                <RootStack />
              </Gate>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
