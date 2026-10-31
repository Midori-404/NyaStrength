import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { askConflict } from '@/features/account/accountDialogs';
import { useServices } from '@/features/boot/ServicesProvider';
import { errorMessage } from '@/lib/errors';
import { Button, Screen, Text, toast } from '@/ui';

/** Target of the email-confirmation link: finishes sign-up and signs the user in. */
export default function AuthCallbackScreen() {
  const { code, error_description: linkError } = useLocalSearchParams<{
    code?: string;
    error_description?: string;
  }>();
  const { account } = useServices();
  const [failure, setFailure] = useState<string | null>(
    linkError ?? (code ? null : 'This link is incomplete.'),
  );

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    account
      .completeLink(code)
      .then(({ conflict }) => {
        if (cancelled) return;
        router.replace('/profile');
        if (conflict) askConflict(account);
        else toast.show('Email confirmed. You are signed in.');
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [code, account]);

  return (
    <Screen title="Confirming…" back testID="auth-callback">
      {failure ? (
        <>
          <Text tone="danger" role="alert">
            {failure}
          </Text>
          <Button label="Go to sign in" onPress={() => router.replace('/account/sign-in')} />
        </>
      ) : (
        <Text tone="secondary">Signing you in…</Text>
      )}
    </Screen>
  );
}
