import { useState } from 'react';

import { validateEmail } from '@/features/account/format';
import { useServices } from '@/features/boot/ServicesProvider';
import { errorMessage } from '@/lib/errors';
import { Button, Card, Screen, Text, TextField } from '@/ui';

export default function ForgotPasswordScreen() {
  const { account } = useServices();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const invalid = validateEmail(email);
    setError(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      await account.sendPasswordReset(email);
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Reset password" back testID="forgot-password">
      {sent ? (
        <Card testID="reset-sent">
          <Text>
            If an account exists for {email.trim()}, we sent it a link. Open the link on this device
            to choose a new password.
          </Text>
        </Card>
      ) : (
        <>
          <Text tone="secondary">We&apos;ll email you a link to choose a new password.</Text>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            error={error}
            testID="reset-email"
          />
          <Button
            label="Send link"
            onPress={() => void send()}
            loading={busy}
            fullWidth
            testID="reset-send"
          />
        </>
      )}
    </Screen>
  );
}
