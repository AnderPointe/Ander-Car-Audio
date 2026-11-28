/**
 * Public Supabase settings. Only the project URL and the PUBLISHABLE key
 * may ever reach the browser; service-role keys never belong in this app.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** Cloud features switch off cleanly (guest-only) when the env is absent, e.g. CI builds. */
export const cloudConfigured = (): boolean => !!SUPABASE_URL && !!SUPABASE_PUBLISHABLE_KEY && !/service_role|sb_secret_/.test(SUPABASE_PUBLISHABLE_KEY);

/** Only same-origin relative paths are allowed as post-login destinations (no open redirects). */
export function safeNext(raw: string | null | undefined, fallback = '/builds'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\') || raw.includes('\n') || raw.includes('\r')) return fallback;
  return raw;
}
