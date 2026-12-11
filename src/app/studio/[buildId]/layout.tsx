import { notFound } from 'next/navigation';
import { StudioShell } from '@/components/shell/StudioShell';
import { BUILD_ID_RE, LOCAL_BUILD_ID } from '@/store/sections';

/** Persistent layout: HUD, store and geometry worker survive section changes. */
export default async function StudioLayout({ children, params }: { children: React.ReactNode; params: Promise<{ buildId: string }> }) {
  const { buildId } = await params;
  // Only the browser-local build exists until authenticated save ships.
  if (!BUILD_ID_RE.test(buildId) || buildId !== LOCAL_BUILD_ID) notFound();
  return <StudioShell buildId={buildId}>{children}</StudioShell>;
}
