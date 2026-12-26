// The way in: open a demo account in one tap, or sign in with email and password (Supabase Auth,
// lib/auth.ts). Either way, then loads the account from our API. Fills the whole window, not the
// phone frame the rest of the app sits in.

import { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import type { DemoProfile } from '@orava/contracts';
import type { Account } from '@orava/core';

import { DemoPicker } from '../components/DemoPicker';
import { Text, TextInput } from '../components/Type';
import { getAccount, startDemo } from '../lib/api';
import { signIn } from '../lib/auth';
import { colors, radius, type } from '../theme';

/** signIn and lib/api.ts both throw messages safe to show (e.g. a login with no Orava user). */
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** From this window width the accounts stand side by side and the form is one line. */
const WIDE = 900;

export function LoginScreen({ onLoggedIn }: { onLoggedIn: (a: Account) => void }) {
  const wide = useWindowDimensions().width >= WIDE;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<DemoProfile | null>(null);
  // Shown next to what failed: the demo accounts or the form.
  const [error, setError] = useState<{ at: 'demo' | 'form'; text: string } | null>(null);
  const emailInput = useRef<ComponentRef<typeof RNTextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof RNTextInput>>(null);
  const off = busy || !!opening;

  const submit = async () => {
    if (off) return;
    if (!email.trim()) {
      setError({ at: 'form', text: 'Enter your email.' });
      emailInput.current?.focus();
      return;
    }
    if (!password) {
      setError({ at: 'form', text: 'Enter your password.' });
      passwordInput.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      onLoggedIn(await getAccount());
    } catch (e) {
      setError({ at: 'form', text: messageOf(e) });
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
      setError({ at: 'demo', text: messageOf(e) });
      setOpening(null);
    }
  };

  const errorAt = (at: 'demo' | 'form') =>
    error?.at === at ? (
      <Text style={s.error} role="alert">
        {error.text}
      </Text>
    ) : null;

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[s.body, wide && s.bodyWide]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[s.column, wide && s.columnWide]}>
          <Text style={[s.brand, wide && s.brandWide]}>Orava</Text>

          <View style={s.intro}>
            <Text role="heading" aria-level={1} style={[s.title, wide && s.titleWide]}>
              Which account do you want to open?
            </Text>
            <Text style={s.sub}>Demo accounts open without a password.</Text>
          </View>

          <View style={s.group}>
            <DemoPicker wide={wide} opening={opening} disabled={off} onPick={openDemo} />
            {errorAt('demo')}
          </View>

          <View style={s.group}>
            <Text role="heading" aria-level={2} style={s.heading}>
              Or sign in to your own account
            </Text>
            {errorAt('form')}
            <View style={[s.form, wide && s.formWide]}>
              <View style={wide ? s.field : undefined}>
                <Text style={s.label} nativeID="email-label">
                  Email
                </Text>
                <TextInput
                  ref={emailInput}
                  style={s.input}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordInput.current?.focus()}
                  submitBehavior="submit"
                  editable={!off}
                  aria-labelledby="email-label"
                />
              </View>

              <View style={wide ? s.field : undefined}>
                <Text style={s.label} nativeID="password-label">
                  Password
                </Text>
                <View>
                  <TextInput
                    ref={passwordInput}
                    style={[s.input, s.password]}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!visible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="password"
                    autoComplete="current-password"
                    returnKeyType="go"
                    onSubmitEditing={submit}
                    editable={!off}
                    aria-labelledby="password-label"
                  />
                  <Pressable
                    onPress={() => setVisible((v) => !v)}
                    role="button"
                    accessibilityLabel={visible ? 'Hide password' : 'Show password'}
                    style={({ pressed }) => [s.show, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={s.showText}>{visible ? 'Hide' : 'Show'}</Text>
                  </Pressable>
                </View>
              </View>

              <Pressable
                onPress={submit}
                disabled={off}
                style={({ pressed }) => [
                  s.btn,
                  wide && s.btnWide,
                  (pressed || off) && { opacity: 0.8 },
                ]}
                role="button"
                accessibilityLabel="Sign in"
              >
                {busy ? (
                  <ActivityIndicator color={colors.ink} />
                ) : (
                  <Text style={s.btnText}>Sign in</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, width: '100%', backgroundColor: colors.forest },
  body: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 20 },
  bodyWide: { paddingHorizontal: 40, paddingVertical: 32, justifyContent: 'center' },
  column: { width: '100%', maxWidth: 480, gap: 20 },
  columnWide: { maxWidth: 1120, gap: 32 },
  brand: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.white,
  },
  brandWide: { fontSize: 30, lineHeight: 36 },
  intro: { gap: 6 },
  title: {
    fontSize: 31,
    lineHeight: 35,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: colors.white,
  },
  titleWide: { fontSize: 56, lineHeight: 60, letterSpacing: -1.8 },
  sub: { ...type.body, color: colors.onForest },
  group: { gap: 12 },
  heading: { ...type.heading, color: colors.white },
  form: { gap: 14 },
  formWide: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  field: { flex: 1 },
  label: { ...type.small, fontWeight: '600', color: colors.onForest, marginBottom: 6 },
  input: {
    height: 50,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    fontSize: 16, // below 16 iOS zooms into the field
    color: colors.ink,
  },
  password: { paddingRight: 68 },
  show: {
    position: 'absolute',
    right: 0,
    top: 0,
    height: 50,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  showText: { ...type.small, fontWeight: '700', color: colors.green },
  error: {
    ...type.body,
    fontWeight: '600',
    color: colors.neg,
    backgroundColor: colors.negBg,
    borderRadius: radius.card,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  btn: {
    height: 50,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.signIn,
  },
  btnWide: { width: 150 },
  btnText: { ...type.body, fontWeight: '700', color: colors.ink },
});
