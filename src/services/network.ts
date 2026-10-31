import * as Network from 'expo-network';

/** True unless the device reports no connection (unknown counts as online: let sync try). */
export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    if (state.isConnected === false) return false;
    return state.isInternetReachable !== false;
  } catch {
    return true;
  }
}

export function onNetworkChange(listener: (online: boolean) => void): () => void {
  const subscription = Network.addNetworkStateListener((state) => {
    listener(state.isConnected !== false && state.isInternetReachable !== false);
  });
  return () => subscription.remove();
}
