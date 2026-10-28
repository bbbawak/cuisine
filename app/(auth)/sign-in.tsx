import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { TextField } from '@/kit/Fields';
import { useToast } from '@/kit/Feedback';
import { loginAccount, registerAccount } from '@/lib/accounts';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { type } from '@/theme/typography';

export default function SignInScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'in' | 'up'>('up');

  const submit = async () => {
    if (supabase) {
      if (!email.trim() || password.length < 6) {
        toast.error('Enter an email and a password of at least 6 characters.');
        return;
      }
      setLoading(true);
      const result =
        mode === 'in'
          ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
          : await supabase.auth.signUp({ email: email.trim(), password });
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
      router.replace('/home');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the account.');
    } finally {
      setLoading(false);
    }
  };

  const oauth = async (provider: 'apple' | 'google') => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: Linking.createURL('/home') },
    });
    if (error) toast.error(error.message);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Text style={[type.display, { color: colors.text }]}>ChefBuddy</Text>
      <Text style={[type.body, { color: colors.textMuted }]}>
        {supabaseConfigured
          ? 'Sign in with email, Apple, or Google.'
          : 'Create an account with a display name and username. People can find it, send a follow, and invite you to cook on camera. Email confirmation is not available.'}
      </Text>
      {supabase ? <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" /> : null}
      {!supabase && mode === 'up' ? <TextField label="Display name" value={name} onChangeText={setName} placeholder="Not your legal name" /> : null}
      {!supabase ? <TextField label="Username" value={username} onChangeText={setUsername} placeholder="letters and numbers" /> : null}
      <TextField label="Password" value={password} onChangeText={setPassword} placeholder={supabase ? 'At least 6 characters' : 'At least 8 characters'} secure />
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
      <Button label={supabaseConfigured ? 'Continue with Apple' : 'Not available yet'} disabled={!supabaseConfigured} onPress={() => oauth('apple')} />
      <Button label={supabaseConfigured ? 'Continue with Google' : 'Not available yet'} disabled={!supabaseConfigured} onPress={() => oauth('google')} />
      <Button label="Continue without an account" variant="secondary" onPress={() => router.replace('/home')} />
      <Pressable accessibilityRole="button" onPress={() => router.push('/dev/components')} style={styles.gallery}>
        <Ionicons name="color-palette-outline" size={18} color={colors.accent} />
        <Text style={[type.meta, { color: colors.accent }]}>Component gallery</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen, paddingTop: 72, gap: 14, paddingBottom: 48 },
  gallery: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
});
