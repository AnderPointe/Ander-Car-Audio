import { notFound, redirect } from 'next/navigation';
import { StudioShell } from '@/components/shell/StudioShell';
import { BUILD_ID_RE, LOCAL_BUILD_ID } from '@/store/sections';
import { isCloudBuildId } from '@/cloud/ids';
import { loadBuild, type CloudBuild } from '@/cloud/api';
import { currentUser } from '@/lib/supabase/server';

/** Persistent layout: HUD, store and geometry worker survive section changes. */
export default async function StudioLayout({ children, params }: { children: React.ReactNode; params: Promise<{ buildId: string }> }) {
  const { buildId } = await params;
  if (!BUILD_ID_RE.test(buildId)) notFound();
  if (buildId === LOCAL_BUILD_ID) return <StudioShell buildId={buildId}>{children}</StudioShell>;
  if (!isCloudBuildId(buildId)) notFound();

  // Cloud build: the proxy already requires a session; re-verify here and let RLS decide ownership.
  const { sb, user } = await currentUser();
  if (!sb || !user) redirect(`/login?next=${encodeURIComponent(`/studio/${buildId}/vehicle`)}`);
  const r = await loadBuild(sb, buildId);
  // Other users' private builds are invisible under RLS. Public builds are readable but not
  // editable; read-only share links arrive with Sprint 3, so non-owners get a 404 for now.
  if ((!r.ok && r.reason === 'not_found') || (r.ok && r.build.user_id !== user.id)) notFound();
  if (!r.ok) throw new Error(r.reason === 'invalid' ? `This cloud build failed validation (${r.error}).` : 'Could not load this build.');
  const cloud: CloudBuild = r.build;
  return (
    <StudioShell buildId={buildId} cloud={cloud} userId={user.id}>
      {children}
    </StudioShell>
  );
}
