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

  useEffect(() => {
    if (!ready) return;
    // A text deep link can open immediately. Voice retains a direct tap to respect browser permissions.
    if (voice === '1' && !q) return;
    const timer = setTimeout(() => setUnavailable(!open.current()), 0);
    return () => clearTimeout(timer);
  }, [ready, q, recipe, voice]);

  return (
    <Page title="Chloe">
      <Button label="Talk to Chloe" disabled={!ready} onPress={() => setUnavailable(!open.current(true))} />
      <Button label="Type a message" disabled={!ready} variant="secondary" onPress={() => setUnavailable(!open.current(false))} />
      {unavailable ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>Chloe is still starting. Try again in a moment.</Text> : null}
    </Page>
  );
}
