import { DefaultTheme, ThemeProvider as NavTheme } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// Each weight is imported from its own file so the app ships only the six faces it uses,
// not every weight in the font packages.
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { BotanicalBackdrop } from '@/features/community/Botanical';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { ToastProvider } from '@/kit/Feedback';
import { useAuth, AuthProvider } from '@/lib/supabase';
import { startSync } from '@/lib/sync';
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

function RouteFade() {
  const pathname = usePathname();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    if (reduce) return undefined;
    opacity.setValue(0.18);
    const motion = Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: false });
    motion.start();
    return () => motion.stop();
  }, [pathname, reduce, opacity]);

  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.background, opacity }} />;
}

const clearNav = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

function RootStack() {
  const { scheme } = useTheme();
  return (
    <NavTheme value={clearNav}>
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <BotanicalBackdrop />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          animationDuration: 220,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <RouteFade />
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
    Fraunces_700Bold,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded]);

  if (!loaded) return null;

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
