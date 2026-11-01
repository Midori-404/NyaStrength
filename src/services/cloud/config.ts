/**
 * Cloud configuration from the build environment (.env → EXPO_PUBLIC_*, inlined by Expo at
 * build time). Without it the app is fully functional offline and the account screens say
 * that sync isn't set up in this build.
 */
export type CloudConfig = { url: string; anonKey: string };

const unquote = (v: string) =>
  v
    .trim()
    .replace(/^(["'])(.*)\1$/, '$2')
    .trim();

/**
 * The Supabase client needs the bare Project URL (https://<ref>.supabase.co): it appends
 * /auth/v1/…, /rest/v1/… itself. Pasting a URL with a path (…/rest/v1/) makes every request
 * fail with "Invalid path specified in request URL", so only the origin is kept. A dashboard
 * link (supabase.com/dashboard/project/<ref>) is turned into the project's API URL.
 */
export function normalizeSupabaseUrl(raw: string): string | null {
  const value = unquote(raw);
  const dashboard = /^https?:\/\/(?:app\.)?supabase\.com\/dashboard\/project\/([a-z0-9]+)/i.exec(
    value,
  );
  if (dashboard) return `https://${dashboard[1]!.toLowerCase()}.supabase.co`;
  const origin = /^(https?:\/\/[^/?#\s]+)/i.exec(value);
  return origin ? origin[1]! : null;
}

export function readCloudConfig(
  env: Record<string, string | undefined> = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  },
): CloudConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL
    ? normalizeSupabaseUrl(env.EXPO_PUBLIC_SUPABASE_URL)
    : null;
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY
    ? unquote(env.EXPO_PUBLIC_SUPABASE_ANON_KEY)
    : '';
  if (!url || !anonKey) return null;
  return { url, anonKey };
}
