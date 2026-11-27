'use client';
import { useEffect } from 'react';
import { useBuildStore, useUiStore } from '@/store/useBuildStore';
import { StudioProvider } from './StudioContext';
import { Sidebar } from './Sidebar';
import { Hud } from '../hud/Hud';
import { FocusController } from './FocusController';

/**
 * Persistent studio frame. Lives in /studio/[buildId]/layout.tsx, so the
 * HUD, store and geometry worker stay mounted while sections swap.
 */
export function StudioShell({ buildId, children }: { buildId: string; children: React.ReactNode }) {
  const hydrated = useBuildStore((s) => s.hydrated);
  const collapsed = useUiStore((s) => s.navCollapsed);

  useEffect(() => {
    void useBuildStore.persist.rehydrate();
    void useUiStore.persist.rehydrate();
  }, []);

  if (!hydrated) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted" role="status">
        Loading build…
      </div>
    );
  }

  return (
    <StudioProvider buildId={buildId}>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar buildId={buildId} />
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
