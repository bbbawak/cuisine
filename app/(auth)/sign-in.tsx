import {recipeReturn} from '../../shared/recipe-return';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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

export default function SignInScreen() {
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
  const [mode, setMode] = useState<'in' | 'up'>('in');
  useEffect(() => {
    let live = true;
    studioYou().then(async (you) => {
      if (!live) return;
      if (you.username) setUsername(you.username);
      if (you.username && await getSessionToken(`${getApiUrl()}/api/accounts/login`)) router.replace(destination);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [destination, router]);

  const submit = async () => {
    const client = supabaseConfigured ? await ensureSupabase() : null;
    if (client) {
      if (!email.trim() || password.length < 6) {
        toast.error('Enter an email and a password of at least 6 characters.');
        return;
      }
      setLoading(true);
      const result =
        mode === 'in'
          ? await client.auth.signInWithPassword({ email: email.trim(), password })
          : await client.auth.signUp({ email: email.trim(), password });
      setLoading(false);
      if (result.error) {
        toast.error(result.error.message, () => submit());
        return;
      }
      if (mode === 'up' && !result.data.session) {
        toast.success('Check your email to confirm your account.');
        return;
      }
      toast.success(mode === 'in' ? 'Signed in.' : 'Account created.');
      router.replace(destination);
      return;
    }
    if (username.trim().length < 3 || password.length < 8 || (mode === 'up' && !name.trim())) {
      toast.error(mode === 'up' ? 'Add a display name, a username, and a password of at least 8 characters.' : 'Enter your username and password.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'up') await registerAccount({ name: name.trim(), username: username.trim(), password });
      else await loginAccount({ username: username.trim(), password });
      toast.success(mode === 'up' ? 'Account created. People can find this username.' : 'Signed in.');
      router.replace(destination);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the account.');
    } finally {
      setLoading(false);
    }
  };

  const oauth = async (provider: 'apple' | 'google') => {
    const client = await ensureSupabase();
    if (!client) return;
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: { redirectTo: Linking.createURL('/home') },
    });
    if (error) toast.error(error.message);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.midnight }} contentContainerStyle={styles.content}>
      <View style={[styles.brandMark, { backgroundColor: colors.terracotta }]} />
      <Text style={[type.display, { color: colors.ivory }]}>Cuisine</Text>
      <Text style={[type.body, { color: colors.washMuted }]}>
        {supabaseConfigured
          ? 'Sign in with email, Apple, or Google.'
          : 'Your recipes, your people, your kitchen. Share what you cook and connect with cooks everywhere.'}
      </Text>
      <View style={[styles.form, { backgroundColor: colors.surface }]}>
      {supabaseConfigured ? <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" /> : null}
      {!supabaseConfigured && mode === 'up' ? <TextField label="Display name" value={name} onChangeText={setName} placeholder="Not your legal name" /> : null}
      {!supabaseConfigured ? <TextField label="Username" value={username} onChangeText={setUsername} placeholder="letters and numbers" /> : null}
      <TextField label="Password" value={password} onChangeText={setPassword} placeholder={supabaseConfigured ? 'At least 6 characters' : 'At least 8 characters'} secure />
      <Button
        label={loading ? 'Please wait' : mode === 'in' ? 'Sign in' : 'Create account'}
        loading={loading}
        onPress={submit}
      />
      <Button
        label={mode === 'in' ? 'Need an account? Create one' : 'Have an account? Sign in'}
        variant="secondary"
        onPress={() => setMode(mode === 'in' ? 'up' : 'in')}
      />
      {supabaseConfigured ? <Button label="Continue with Apple" variant="secondary" onPress={() => oauth('apple')} /> : null}
      {supabaseConfigured ? <Button label="Continue with Google" variant="secondary" onPress={() => oauth('google')} /> : null}
      <Button label="Continue without an account" variant="secondary" onPress={() => router.replace('/home')} />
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
  brandMark: { width: 10, height: 10, borderRadius: 5, marginBottom: 4 },
  form: { borderRadius: 24, padding: 18, gap: 14 },
  gallery: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
});
