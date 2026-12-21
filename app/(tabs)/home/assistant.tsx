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
  const open = useRef<() => boolean>(() => false);
  open.current = () => openChloeMode({
    text: typeof q === 'string' ? q : undefined,
    recipeId: typeof recipe === 'string' ? recipe : undefined,
    listen: voice === '1',
    returnTo: { pathname },
  });

  const attempt = useRef(() => {
    try {
      setFailed(!open.current());
    } catch {
      setFailed(true);
    }
  });

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => attempt.current(), 0);
    return () => clearTimeout(timer);
  }, [ready, q, recipe, voice]);

  return (
    <Page title="Chloe">
      {!ready ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>Getting Chloe ready…</Text> : null}
      {ready && failed ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: colors.error }}>Chloe couldn’t open. Try again.</Text> : null}
      <Button label={ready && failed ? 'Try again' : 'Open Chloe'} disabled={!ready} onPress={() => attempt.current()} />
    </Page>
  );
}
