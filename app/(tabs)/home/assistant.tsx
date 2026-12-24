import { useLocalSearchParams, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { Page } from '@/features/menu/ui';
import { Button } from '@/kit/Button';
import { useAuth } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';

export default function AssistantScreen() {
  const { q, recipe, voice } = useLocalSearchParams<{ q?: string; recipe?: string; voice?: string }>();
  const { ready } = useAuth();
  const pathname = usePathname();
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const open = useRef<(listen?: boolean) => boolean>(() => false);
  open.current = (listen = false) => openChloeMode({
    text: typeof q === 'string' ? q : undefined,
    recipeId: typeof recipe === 'string' ? recipe : undefined,
    listen,
    returnTo: { pathname },
  });

  const attempt = useRef((listen = false) => {
    try {
      setFailed(!open.current(listen));
    } catch {
      setFailed(true);
    }
  });

  useEffect(() => {
    if (!ready || (voice === '1' && !q)) return;
    const timer = setTimeout(() => attempt.current(), 0);
    return () => clearTimeout(timer);
  }, [ready, q, recipe, voice]);

  return (
    <Page title="Chloe">
      {!ready ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>Getting Chloe ready…</Text> : null}
      {ready && failed ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: colors.error }}>Chloe couldn’t open. Try again.</Text> : null}
      <Button label="Talk to Chloe" disabled={!ready} onPress={() => attempt.current(true)} />
      <Button label="Type a message" disabled={!ready} variant="secondary" onPress={() => attempt.current(false)} />
    </Page>
  );
}
