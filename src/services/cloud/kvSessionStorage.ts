import { z } from 'zod';

import type { KvRepository } from '@/data/repositories/kvRepository';
import type { SessionStorage } from './supabaseCloud';

/**
 * Keeps the auth session in the app's own SQLite key/value table (device-only, never
 * synced or exported), so no extra storage module is needed on any platform.
 */
export function kvSessionStorage(kv: KvRepository): SessionStorage {
  const key = (k: string) => `auth:${k}`;
  return {
    getItem: (k) => kv.get(key(k), z.string()),
    setItem: (k, value) => kv.set(key(k), value),
    removeItem: (k) => kv.delete(key(k)),
  };
}
