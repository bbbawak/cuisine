import { useLocalSearchParams, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { Page } from '@/features/menu/ui';
import { Button } from '@/kit/Button';
import { useAuth } from '@/lib/supabase';

export default function AssistantScreen() {
  const { q, recipe, voice } = useLocalSearchParams<{ q?: string; recipe?: string; voice?: string }>();
  const { ready } = useAuth();
  const pathname = usePathname();
  const open = useRef<() => boolean>(() => false);
  open.current = () => openChloeMode({
    text: typeof q === 'string' ? q : undefined,
    recipeId: typeof recipe === 'string' ? recipe : undefined,
    listen: voice === '1',
    returnTo: { pathname },
  });

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => open.current(), 0);
    return () => clearTimeout(timer);
  }, [ready, q, recipe, voice]);

  return (
    <Page title="Chloe">
      <Button label="Open Chloe" disabled={!ready} onPress={() => { open.current(); }} />
    </Page>
  );
}
