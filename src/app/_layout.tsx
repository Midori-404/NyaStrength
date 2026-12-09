import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RepositoryProvider } from '@/data/RepositoryProvider';
import { CloudSyncWatcher } from '@/features/account/CloudSyncWatcher';
import { AlarmRingingBanner } from '@/features/alarm/AlarmRingingBanner';
import { ReminderWatcher } from '@/features/reminders/ReminderWatcher';
import { sheetScreenOptions } from '@/lib/navigation/sheetScreen';
import { ServicesProvider } from '@/features/boot/ServicesProvider';
import { useAppServices } from '@/features/boot/useAppServices';
import { IdleWorkoutWatcher } from '@/features/workout/IdleWorkoutWatcher';
import { RestTimerWatcher } from '@/features/workout/RestTimerWatcher';
import { initNotifications } from '@/services/restNotifications';
import { ErrorState, OverlayHost, colors } from '@/ui';

void SplashScreen.preventAutoHideAsync();
initNotifications();

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.accent,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const boot = useAppServices();
  const fontsSettled = fontsLoaded || fontError !== null;
  const ready = fontsSettled && boot.status !== 'loading';

  useEffect(() => {
    if (fontError) console.warn('Font loading failed; using system font', fontError);
  }, [fontError]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  if (boot.status === 'error') {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <ErrorState
          title="Couldn't open your training data"
          error={boot.error}
          onRetry={boot.retry}
        />
      </SafeAreaProvider>
    );
  }

  if (boot.status !== 'ready') return null;
  const { services } = boot;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={navigationTheme}>
          <QueryClientProvider client={services.queryClient}>
            <RepositoryProvider repositories={services.repositories}>
              <ServicesProvider services={services}>
                <StatusBar style="light" />
                <Stack
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.bg },
                  }}
                >
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="session/active" options={sheetScreenOptions} />
                  <Stack.Screen name="exercises/pick" options={sheetScreenOptions} />
                </Stack>
                <RestTimerWatcher />
                <IdleWorkoutWatcher />
                <CloudSyncWatcher />
                <ReminderWatcher />
                <OverlayHost />
                <AlarmRingingBanner />
              </ServicesProvider>
            </RepositoryProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Crash screen for this route (see RouteErrorBoundary). */
export { RouteErrorBoundary as ErrorBoundary } from '@/features/errors/RouteErrorBoundary';
