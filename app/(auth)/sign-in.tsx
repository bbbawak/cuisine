import {recipeReturn} from '../../shared/recipe-return';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/kit/Icon';
import { Button } from '@/kit/Button';
import { TextField } from '@/kit/Fields';
import { useToast } from '@/kit/Feedback';
import { loginAccount, registerAccount } from '@/lib/accounts';
import { getSessionToken } from '@/lib/session';
import { studioYou } from '@/lib/studio';
import { ensureSupabase, supabaseConfigured } from '@/lib/supabase';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { type } from '@/theme/typography';

// Account signup and sign-in stay available so cooks can keep their own profiles.
const ACCOUNT_ENTRY_ENABLED = true;

export default function SignInScreen() {
  return ACCOUNT_ENTRY_ENABLED ? <AccountSignInScreen /> : <Redirect href="/home" />;
}

function AccountSignInScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const router = useRouter();
  const {returnTo}=useLocalSearchParams<{returnTo?:string}>();
  const destination=recipeReturn(returnTo);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const pending = useRef(false);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  useEffect(() => {
    let live = true;
    studioYou().then(async (you) => {
      if (!live) return;
      if (you.username) setUsername(you.username);
      const token = you.username ? await getSessionToken(`${getApiUrl()}/api/accounts/login`) : null;
      if (live && token) router.replace(destination);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [destination, router]);

  const runAccountAction = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setFeedback(null);
    try {
      await action();
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : 'Could not reach the account service. Try again.', error: true });
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  const submit = () => runAccountAction(async () => {
    if (supabaseConfigured) {
      const address = email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Error('Enter a valid email address.');
      if (!password || (mode === 'up' && password.length < 6)) {
        throw new Error(mode === 'up' ? 'Use at least 6 characters for your password.' : 'Enter your password.');
      }
      const client = await ensureSupabase();
      if (!client) throw new Error('Email sign-in is temporarily unavailable. You can continue as a guest.');
      const result = mode === 'in'
        ? await client.auth.signInWithPassword({ email: address, password })
        : await client.auth.signUp({ email: address, password });
      if (result.error) throw result.error;
      if (!result.data.session) {
        if (mode === 'in') throw new Error('Sign-in did not complete. Please try again.');
        setFeedback({ text: 'Check your email to confirm your account, then come back to sign in.', error: false });
        setMode('in');
        setPassword('');
        return;
      }
    } else {
      if (username.trim().length < 3 || !password || (mode === 'up' && (password.length < 8 || !name.trim()))) {
        throw new Error(mode === 'up' ? 'Add a display name, a username, and a password of at least 8 characters.' : 'Enter your username and password.');
      }
      if (mode === 'up') await registerAccount({ name: name.trim(), username: username.trim(), password });
      else await loginAccount({ username: username.trim(), password });
    }
    toast.success(mode === 'up' ? 'Account created.' : 'Signed in.');
    router.replace(destination);
  });

  const oauth = (provider: 'apple' | 'google') => runAccountAction(async () => {
    const client = await ensureSupabase();
    if (!client) throw new Error('Social sign-in is temporarily unavailable. You can continue as a guest.');
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: { redirectTo: Linking.createURL('/home') },
    });
    if (error) throw error;
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={[styles.brandMark, { backgroundColor: colors.accentFill }]}><Icon name="hat" color={colors.onAccent} size={25} /></View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{mode === 'in' ? 'Sign in' : 'Join Cuisine'}</Text>
      <Text style={[type.body, { color: colors.textMuted }]}>
        {supabaseConfigured
          ? 'Sign in with email, Apple, or Google.'
          : 'Save your recipes and share what you cook.'}
      </Text>
      <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {supabaseConfigured ? <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoComplete="email" keyboardType="email-address" editable={!loading} /> : null}
      {!supabaseConfigured && mode === 'up' ? <TextField label="Display name" value={name} onChangeText={setName} placeholder="Your name" editable={!loading} /> : null}
      {!supabaseConfigured ? <TextField label="Username" value={username} onChangeText={setUsername} placeholder="Your username" autoComplete="username" editable={!loading} /> : null}
      <TextField label="Password" value={password} onChangeText={setPassword} placeholder={mode === 'up' ? (supabaseConfigured ? 'At least 6 characters' : 'At least 8 characters') : 'Your password'} secure autoComplete={mode === 'up' ? 'new-password' : 'current-password'} editable={!loading} onSubmitEditing={() => void submit()} />
      {feedback ? <Text accessibilityRole={feedback.error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[type.meta, { color: feedback.error ? colors.error : colors.success }]}>{feedback.text}</Text> : null}
      <Button
        label={loading ? 'Please wait' : mode === 'in' ? 'Sign in' : 'Create account'}
        loading={loading}
        onPress={submit}
      />
      <Button
        label={mode === 'in' ? 'Need an account? Create one' : 'Have an account? Sign in'}
        variant="secondary"
        disabled={loading}
        onPress={() => { setFeedback(null); setMode(mode === 'in' ? 'up' : 'in'); }}
      />
      {supabaseConfigured ? <Button label="Continue with Apple" variant="secondary" disabled={loading} onPress={() => oauth('apple')} /> : null}
      {supabaseConfigured ? <Button label="Continue with Google" variant="secondary" disabled={loading} onPress={() => oauth('google')} /> : null}
      <Button label="Continue as guest" variant="ghost" disabled={loading} onPress={() => router.replace('/home')} />
      </View>
      {__DEV__ ? <Pressable accessibilityRole="button" onPress={() => router.push('/dev/components')} style={styles.gallery}>
        <Ionicons name="color-palette-outline" size={18} color={colors.ivory} />
        <Text style={[type.meta, { color: colors.ivory }]}>Component gallery</Text>
      </Pressable> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen, paddingTop: 72, gap: 14, paddingBottom: 48, maxWidth: 480, width: '100%', alignSelf: 'center' },
  brandMark: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'Fraunces_600SemiBold', fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  form: { borderRadius: 0, borderWidth: 0, padding: 0, gap: 14 },
  gallery: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
});
