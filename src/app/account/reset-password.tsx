import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { askConflict } from '@/features/account/accountDialogs';
import { validatePassword } from '@/features/account/format';
import { useAccount, useServices } from '@/features/boot/ServicesProvider';
import { errorMessage } from '@/lib/errors';
import { Button, Screen, Text, TextField, toast } from '@/ui';

/**
 * Choose a new password. Opened from the reset email (with ?code=…, which signs the user in
 * first) or from Profile → Change password while signed in.
 */
export default function ResetPasswordScreen() {
  const { code, error_description: linkError } = useLocalSearchParams<{
    code?: string;
    error_description?: string;
  }>();
  const { account } = useServices();
  const user = useAccount((s) => s.user);
  const [linkState, setLinkState] = useState<'idle' | 'checking' | 'failed'>(
    code ? 'checking' : 'idle',
  );
  const [failure, setFailure] = useState<string | null>(linkError ?? null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    account
      .completeLink(code)
      .then(({ conflict }) => {
        if (cancelled) return;
        setLinkState('idle');
        if (conflict) askConflict(account);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setLinkState('failed');
        setFailure(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [code, account]);

  const save = async () => {
    const next = {
      password: validatePassword(password) ?? undefined,
      confirm: confirm !== password ? 'Passwords do not match' : undefined,
    };
    setErrors(next);
    if (next.password || next.confirm) return;
    setBusy(true);
    try {
      await account.updatePassword(password);
      toast.show('Password changed');
      router.replace('/profile');
    } catch (e) {
      setFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (linkState === 'checking') {
    return (
      <Screen title="New password" back>
        <Text tone="secondary">Checking your link…</Text>
      </Screen>
    );
  }
  if (!user) {
    return (
      <Screen title="New password" back testID="reset-password">
        <Text tone="danger" role="alert">
          {failure ?? 'Open the link from your email to choose a new password.'}
        </Text>
        <Button
          label="Send a new link"
          onPress={() => router.replace('/account/forgot-password')}
        />
      </Screen>
    );
  }
  return (
    <Screen title="New password" back testID="reset-password">
      <Text tone="secondary">Signed in as {user.email}</Text>
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters"
        error={errors.password}
        testID="new-password"
      />
      <TextField
        label="Repeat new password"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoComplete="new-password"
        error={errors.confirm}
        testID="new-password-confirm"
      />
      {failure ? (
        <Text tone="danger" role="alert">
          {failure}
        </Text>
      ) : null}
      <Button
        label="Save password"
        onPress={() => void save()}
        loading={busy}
        fullWidth
        testID="save-password"
      />
    </Screen>
  );
}
