import * as Linking from 'expo-linking';

import type { CloudLinks } from './supabaseCloud';

/**
 * Deep links that email links return to: nyastrength://account/... in builds, the dev
 * server URL in Expo Go, and https://<host>/account/... on the web. Each must be listed under
 * Authentication → URL Configuration → Redirect URLs in Supabase.
 */
export function accountLinks(): CloudLinks {
  return {
    confirm: Linking.createURL('/account/callback'),
    resetPassword: Linking.createURL('/account/reset-password'),
  };
}
