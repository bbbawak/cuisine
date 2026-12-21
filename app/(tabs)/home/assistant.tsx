import { useLocalSearchParams, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { Page } from '@/features/menu/ui';
import { Button } from '@/kit/Button';
import { useAuth } from '@/lib/supabase';

export default function AssistantScreen() {
  const { q, recipe, voice } = useLocalSearchParams<{ q?: string; recipe?: string; voice?: string }>();
  const { ready } = useAuth();
  const pathname = usePathname();
  const { colors } = useTheme();
  const [unavailable, setUnavailable] = useState(false);
  const open = useRef<(listen?: boolean) => boolean>(() => false);
  open.current = (listen = voice === '1') => openChloeMode({
    text: typeof q === 'string' ? q : undefined,
    recipeId: typeof recipe === 'string' ? recipe : undefined,
    listen,
    returnTo: { pathname },
  });

  function attempt(listen?: boolean) {
    try { setUnavailable(!open.current(listen)); }
    catch { setUnavailable(true); }
  }

  useEffect(() => {
    if (!ready) return;
    // A text deep link can open immediately. Voice retains a direct tap to respect browser permissions.
    if (voice === '1') return;
    const timer = setTimeout(() => attempt(false), 0);
    return () => clearTimeout(timer);
  }, [ready, q, recipe, voice]);

  return (
    <Page title="Chloe">
      {!ready ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>Getting Chloe ready…</Text> : null}
      <Button label="Talk to Chloe" disabled={!ready} onPress={() => attempt(true)} />
      <Button label="Type a message" disabled={!ready} variant="secondary" onPress={() => attempt(false)} />
      {unavailable ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>Chloe is still starting. Try again in a moment.</Text> : null}
    </Page>
  );
}
