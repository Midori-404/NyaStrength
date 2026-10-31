import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from 'zustand';

import type { RestTimerStoreState } from '@/features/workout/restTimerStore';
import type { AppServices } from './createAppServices';

const ServicesContext = createContext<AppServices | null>(null);

export function ServicesProvider({
  services,
  children,
}: {
  services: AppServices;
  children: ReactNode;
}) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): AppServices {
  const value = useContext(ServicesContext);
  if (!value) throw new Error('useServices must be used inside <ServicesProvider>');
  return value;
}

/** Subscribe to the rest timer with a selector (re-renders only when the slice changes). */
export function useRestTimer<T>(selector: (s: RestTimerStoreState) => T): T {
  return useStore(useServices().restTimer, selector);
}
