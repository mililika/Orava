// Opens a demo profile in one tap, or signs in with email + password (Supabase Auth, lib/auth.ts).
// Either way, then loads the account from our API.

import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { DemoProfile } from '@orava/contracts';
import type { Account } from '@orava/core';

import { DemoPicker } from '../components/DemoPicker';
import { getAccount, startDemo } from '../lib/api';
import { signIn } from '../lib/auth';
import { colors, radius } from '../theme';

/** signIn and lib/api.ts both throw messages safe to show (e.g. a login with no Orava user). */
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export function LoginScreen({ onLoggedIn }: { onLoggedIn: (a: Account) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<DemoProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const off = busy || !!opening;

  const submit = async () => {
    if (off) return;
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      onLoggedIn(await getAccount());
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };

  const openDemo = async (profile: DemoProfile) => {
    if (off) return;
    setOpening(profile);
    setError(null);
    try {
      await startDemo(profile);
      onLoggedIn(await getAccount());
    } catch (e) {
      setError(messageOf(e));
      setOpening(null);
    }
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <Text style={s.title}>Orava</Text>
          <Text style={s.sub}>Your money coach. Pick a demo profile to look around.</Text>
          <DemoPicker opening={opening} disabled={off} onPick={openDemo} />
        </View>

        {error && (
          <Text style={s.error} role="alert">
            {error}
          </Text>
        )}

        <View style={s.card}>
          <Text style={s.heading}>Have a login?</Text>

          <Text style={s.label}>Email</Text>
          <TextInput
            style={s.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            returnKeyType="next"
            editable={!off}
          />

          <Text style={s.label}>Password</Text>
          <TextInput
            style={s.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            editable={!off}
          />

          <Pressable
            onPress={submit}
            disabled={off}
            style={[s.btn, off && { opacity: 0.7 }]}
            role="button"
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Sign in</Text>}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mint },
  body: { flexGrow: 1, justifyContent: 'center', padding: 16, gap: 12 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 20 },
  title: { fontSize: 28, fontWeight: '800', color: colors.green },
  sub: { fontSize: 14, color: colors.ink2, marginBottom: 8 },
  heading: { fontSize: 16, fontWeight: '700', color: colors.green, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink2, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 14,
  },
  error: { color: colors.neg, fontSize: 13.5, marginHorizontal: 4 },
  btn: {
    backgroundColor: colors.green,
    borderRadius: radius.pill,
    paddingVertical: 13,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
