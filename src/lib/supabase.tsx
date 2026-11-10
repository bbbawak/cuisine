import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey && !url.includes('your-project'));

// The client library stays out of the homepage bundle. It loads only when a hosted project is configured.
export let supabase: SupabaseClient | null = null;
let opening: Promise<SupabaseClient | null> | null = null;

export function activeSupabase() {
  return supabase;
}

export function ensureSupabase() {
  if (!supabaseConfigured) return Promise.resolve(null);
  if (supabase) return Promise.resolve(supabase);
  if (!opening) {
    opening = import('@supabase/supabase-js').then(({ createClient }) => {
      supabase = createClient(url as string, anonKey as string, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      });
      return supabase;
    });
  }
  return opening;
}

type AuthValue = {
  configured: boolean;
  ready: boolean;
  session: Session | null;
};

const AuthContext = createContext<AuthValue>({
  configured: false,
  ready: false,
  session: null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!supabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: () => void = () => {};
    ensureSupabase().then((client) => {
      if (!active) return;
      if (!client) {
        setReady(true);
        return;
      }
      client.auth.getSession().then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setReady(true);
      });
      const { data } = client.auth.onAuthStateChange((_event, next) => {
        setSession(next);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    }).catch(() => { if (active) setReady(true); });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({ configured: supabaseConfigured, ready, session }),
    [ready, session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  return useContext(AuthContext);
}
