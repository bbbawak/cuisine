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
// Import only the Inter weights that Chloe actually uses.
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { BotanicalBackdrop } from '@/features/community/Botanical';
import { ToastProvider } from '@/kit/Feedback';
import { useAuth, AuthProvider } from '@/lib/supabase';
import { onStudioVoiceAccountChange, studioVoiceAccount } from '@/lib/studio';
import { startSync } from '@/lib/sync';
import { AppStage } from '@/kit/AppStage';
import { ScrollEffects } from '@/kit/ScrollEffects';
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
    if (configured && session && onAuth) {
      router.replace('/home');
    }
  }, [configured, ready, session, segments, router]);

  return <>{children}</>;
}

const clearNav = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: '#000000', card: '#1C1C1E' },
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
  const [backendAccountId, setBackendAccountId] = React.useState<string | undefined>(undefined);
  const [voiceIdentityReady, setVoiceIdentityReady] = React.useState(false);
  useEffect(() => {
    let active = true, revision = 0;
    const stop = onStudioVoiceAccountChange(id => {
      revision += 1;
      setBackendAccountId(id);
      setVoiceIdentityReady(true);
    });
    studioVoiceAccount().then(id => {
      if (active && revision === 0) { setBackendAccountId(id); setVoiceIdentityReady(true); }
    }).catch(() => { if (active && revision === 0) setVoiceIdentityReady(true); });
    return () => { active = false; stop(); };
  }, []);
  const accountId = session?.user.id || backendAccountId;
  const nav = { ...clearNav, dark: scheme === 'dark', colors: { ...clearNav.colors, background: colors.background, card: colors.surface, text: colors.text, border: colors.line, primary: colors.accent, notification: colors.error } };
  const surround = scheme === 'dark' ? '#000000' : '#FFFFFF';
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
            animationDuration: reduceMotion ? 0 : 280,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        <ScrollEffects />
        <PreviewAccessibility />
        {ready && voiceIdentityReady ? <ChloeMode key={accountId || 'guest'} accountId={accountId} /> : null}
      </AppStage>
    </View>
    </NavTheme>
  );
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const web = Platform.OS === 'web';
  const canStart = web || loaded || Boolean(fontError);
  useEffect(() => {
    if (canStart) SplashScreen.hideAsync().catch(() => undefined);
  }, [canStart]);

  if (!canStart) return null;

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
