/** Cloud build ids are UUIDs; the guest build is the literal "local". */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isCloudBuildId = (id: string) => UUID_RE.test(id);

/** Paths that require a signed-in user. Guest /studio/local stays public. */
export function requiresAuth(pathname: string): boolean {
  if (pathname === '/builds' || pathname.startsWith('/builds/')) return true;
  const m = /^\/studio\/([^/]+)/.exec(pathname);
  return !!m && isCloudBuildId(m[1]!);
}
