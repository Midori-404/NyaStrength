/**
 * Cloud configuration from the build environment (.env → EXPO_PUBLIC_*, inlined by Expo at
 * build time). Without it the app is fully functional offline and the account screens say
 * that sync isn't set up in this build.
 */
export type CloudConfig = { url: string; anonKey: string };

export function readCloudConfig(
  env: Record<string, string | undefined> = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  },
): CloudConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  if (!/^https?:\/\/[^\s/]+/.test(url)) return null;
  return { url: url.replace(/\/+$/, ''), anonKey };
}
