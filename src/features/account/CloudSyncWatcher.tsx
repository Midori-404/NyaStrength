import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/features/boot/ServicesProvider';
import { onNetworkChange } from '@/services/network';

/**
 * Starts the account / sync controller and feeds it app-lifecycle and connectivity events:
 * sync on start, on returning to the foreground, and when the connection comes back.
 */
export function CloudSyncWatcher() {
  const { account } = useServices();
  useEffect(() => {
    if (!account.store.getState().configured) return;
    void account.init();
    const appState = AppState.addEventListener('change', (state) =>
      account.setAppActive(state === 'active'),
    );
    const stopNetwork = onNetworkChange((online) => account.setOnline(online));
    return () => {
      appState.remove();
      stopNetwork();
    };
  }, [account]);
  return null;
}
