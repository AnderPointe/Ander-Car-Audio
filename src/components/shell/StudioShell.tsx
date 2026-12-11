'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useBuildStore, useUiStore } from '@/store/useBuildStore';
import { StudioProvider } from './StudioContext';
import { Sidebar } from './Sidebar';
import { Hud } from '../hud/Hud';
import { FocusController } from './FocusController';
import { LOCAL_BUILD_ID } from '@/store/sections';
import type { CloudBuild } from '@/cloud/api';
import { useCloudSync } from '@/cloud/useCloudSync';

/**
 * Persistent studio frame. Lives in /studio/[buildId]/layout.tsx, so the
 * HUD, store and geometry worker stay mounted while sections swap.
 */
export function StudioShell({ buildId, cloud, userId, children }: { buildId: string; cloud?: CloudBuild; userId?: string; children: React.ReactNode }) {
  const hydrated = useBuildStore((s) => s.hydrated);
  const activeId = useBuildStore((s) => s.buildId);
  const collapsed = useUiStore((s) => s.navCollapsed);
  // The dashboard is a full-bleed page with its own floating navigation.
  const path=usePathname();
  const bare = path?.endsWith('/dashboard') || path?.endsWith('/manufacturers');

  useEffect(() => {
    void useUiStore.persist.rehydrate();
  }, []);

  // Guest build: restore from this browser. Coming back from a cloud build restores the
  // local copy from storage, never from the cloud data still in memory.
  useEffect(() => {
    if (buildId !== LOCAL_BUILD_ID) return;
    if (useBuildStore.getState().buildId !== LOCAL_BUILD_ID) useBuildStore.getState().enterLocal();
    else void useBuildStore.persist.rehydrate();
  }, [buildId]);

  useCloudSync(buildId, cloud);

  if (!hydrated || activeId !== buildId) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted" role="status">
        Loading build…
      </div>
    );
  }

  if (bare) {
    return (
      <StudioProvider buildId={buildId}>
        {children}
        <FocusController />
      </StudioProvider>
    );
  }

  return (
    <StudioProvider buildId={buildId}>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar buildId={buildId} userId={userId} />
        <div className={`flex min-w-0 flex-1 flex-col ${collapsed ? 'md:ml-nav-collapsed' : 'md:ml-nav'}`}>
          <Hud />
          <main id="studio-main" className="flex-1 p-4" tabIndex={-1}>
            {children}
          </main>
          <footer className="border-t border-line px-4 py-2 text-[11px] text-neutral-500">
            Planning estimates from your inputs. Example values are not manufacturer specifications. Nothing here is certified fabrication-ready.
          </footer>
        </div>
      </div>
      <FocusController />
    </StudioProvider>
  );
}
