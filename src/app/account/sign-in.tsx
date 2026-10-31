import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { askConflict } from '@/features/account/accountDialogs';
import { validateEmail, validatePassword } from '@/features/account/format';
import { useAccount, useServices } from '@/features/boot/ServicesProvider';
import { errorMessage } from '@/lib/errors';
import { Button, Card, Screen, SegmentedControl, Text, TextField, spacing, toast } from '@/ui';

type Mode = 'sign-in' | 'sign-up';

export default function SignInScreen() {
  const { account } = useServices();
  const configured = useAccount((s) => s.configured);
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [checkInbox, setCheckInbox] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const next = {
      email: validateEmail(email) ?? undefined,
      password:
        mode === 'sign-up'
          ? (validatePassword(password) ?? undefined)
          : password
            ? undefined
            : 'Enter your password',
      confirm: mode === 'sign-up' && confirm !== password ? 'Passwords do not match' : undefined,
    };
    setErrors(next);
    setFailure(null);
    if (next.email || next.password || next.confirm) return;
    setBusy(true);
    try {
      if (mode === 'sign-in') {
        const { conflict } = await account.signIn(email, password);
        router.back();
        if (conflict) askConflict(account);
        else toast.show('Signed in. Syncing your data.');
      } else {
        const result = await account.signUp(email, password);
        if (result.needsConfirmation) {
          setCheckInbox(true);
        } else {
          router.back();
          if (result.conflict) askConflict(account);
          else toast.show('Account created. Backing up your data.');
        }
      }
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (!configured) {
    return (
      <Screen title="Account" back>
        <Text tone="secondary">Cloud backup is not set up in this build.</Text>
      </Screen>
    );
  }

  if (checkInbox) {
    return (
      <Screen title="Check your email" back testID="sign-up-check-inbox">
        <Card>
          <Text>
            We sent a confirmation link to {email.trim()}. Open it on this device to finish creating
            your account; you are then signed in automatically.
          </Text>
        </Card>
        <Button label="Back to sign in" variant="secondary" onPress={() => setCheckInbox(false)} />
      </Screen>
    );
  }

  return (
    <Screen title={mode === 'sign-in' ? 'Sign in' : 'Create account'} back testID="sign-in-screen">
      <SegmentedControl
        segments={[
          { value: 'sign-in', label: 'Sign in' },
          { value: 'sign-up', label: 'Create account' },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setErrors({});
          setFailure(null);
        }}
        accessibilityLabel="Sign in or create an account"
        testID="auth-mode"
      />
      <View style={styles.form}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          error={errors.email}
          testID="auth-email"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
          textContentType={mode === 'sign-in' ? 'password' : 'newPassword'}
          hint={mode === 'sign-up' ? 'At least 8 characters' : undefined}
          error={errors.password}
          testID="auth-password"
          onSubmitEditing={mode === 'sign-in' ? () => void submit() : undefined}
        />
        {mode === 'sign-up' ? (
          <TextField
            label="Repeat password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={errors.confirm}
            testID="auth-confirm"
          />
        ) : null}
        {failure ? (
          <Text tone="danger" role="alert" testID="auth-error">
            {failure}
          </Text>
        ) : null}
        <Button
          label={mode === 'sign-in' ? 'Sign in' : 'Create account'}
          onPress={() => void submit()}
          loading={busy}
          fullWidth
          size="lg"
          testID="auth-submit"
        />
        {mode === 'sign-in' ? (
          <Button
            label="Forgot password?"
            variant="ghost"
            onPress={() => router.push('/account/forgot-password')}
            testID="auth-forgot"
          />
        ) : null}
      </View>
      <Text variant="caption" tone="tertiary">
        Your workouts already on this device are added to your account. You can keep using the app
        without an account; everything works offline.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { gap: spacing.md } });
