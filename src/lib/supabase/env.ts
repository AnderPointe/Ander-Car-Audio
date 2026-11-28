/**
 * Public Supabase settings. Only the project URL and the PUBLISHABLE key
 * may ever reach the browser; service-role keys never belong in this app.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** Cloud features switch off cleanly (guest-only) when the env is absent, e.g. CI builds. */
export const cloudConfigured = (): boolean => !!SUPABASE_URL && !!SUPABASE_PUBLISHABLE_KEY && !/service_role|sb_secret_/.test(SUPABASE_PUBLISHABLE_KEY);

/**
 * Only same-origin paths are allowed as post-login destinations (no open redirects).
 * Rejects control characters (tab/CR/LF are stripped by URL parsers) and backslashes,
 * then resolves against a fixed origin and requires the result to stay on it.
 */
export function safeNext(raw: string | null | undefined, fallback = '/builds'): string {
  // eslint-disable-next-line no-control-regex
  if (!raw || raw.length > 512 || !raw.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  try {
    const base = 'https://app.invalid';
    const u = new URL(raw, base);
    if (u.origin !== base) return fallback;
    const out = `${u.pathname}${u.search}${u.hash}`;
    // Canonicalisation (e.g. "/a/..//evil") can produce a protocol-relative path: re-check the
    // value we actually return, exactly as a browser or redirect() would interpret it.
    if (!out.startsWith('/') || out.startsWith('//') || new URL(out, base).origin !== base) return fallback;
    return out;
  } catch {
    return fallback;
  }
}
