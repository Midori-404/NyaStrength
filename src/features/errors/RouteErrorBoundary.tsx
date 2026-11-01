import type { ErrorBoundaryProps } from 'expo-router';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { ErrorState } from '@/ui';

/**
 * Shown by Expo Router when a screen throws while rendering. Your data is safe (it's in the
 * on-device database); "Try again" re-renders the screen, "Go to Home" leaves it.
 */
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error('Screen crashed', error);
  }, [error]);
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="light" />
      <ErrorState
        title="Something went wrong on this screen"
        error={error}
        onRetry={() => void retry()}
        secondary={{
          label: 'Go to Home',
          onPress: () => {
            try {
              router.replace('/');
            } catch {
              void retry();
            }
          },
        }}
      />
    </SafeAreaProvider>
  );
}
