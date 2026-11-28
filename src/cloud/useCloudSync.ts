'use client';
import { useEffect } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useBuildStore } from '@/store/useBuildStore';
import { createBuild, loadBuild, saveBuild, type CloudBuild } from './api';
import { shouldAutosave, useSyncStore } from './state';

const AUTOSAVE_MS = 1200;
/** In-flight saves keyed by build id, so a save for one build can never be reused for another. */
const inflight = new Map<string, Promise<void>>();

/** Save the open cloud build once, based on the last revision the server confirmed. */
export async function saveNow(): Promise<void> {
  const sb = supabaseBrowser();
  const sync = useSyncStore.getState();
  const st = useBuildStore.getState();
  const id = sync.id;
  if (!sb || !id || st.buildId !== id || sync.status === 'conflict') return;
  const running = inflight.get(id);
  if (running) return running;
  const covered = st.revision;
  sync.dispatch({ type: 'save_started' });
  const p = (async () => {
    const r = await saveBuild(sb, id, st.project, sync.serverRevision);
    // The user may have opened another build meanwhile: results only apply to the build they belong to.
    if (useSyncStore.getState().id !== id || useBuildStore.getState().buildId !== id) return;
    const d = useSyncStore.getState().dispatch;
    if (r.ok) d({ type: 'save_ok', revision: r.revision, savedAt: r.updatedAt, coveredLocalRev: covered, currentLocalRev: useBuildStore.getState().revision });
    else if (r.conflict) d({ type: 'save_conflict' });
    else d({ type: 'save_error', error: r.error });
  })().finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

/**
 * Before leaving a cloud build: wait for any save, then save pending edits.
 * Returns false when the user must decide first (conflict or failed save).
 */
export async function flushBeforeLeave(): Promise<boolean> {
  const id = useSyncStore.getState().id;
  if (!id) return true;
  await inflight.get(id);
  if (useSyncStore.getState().status === 'dirty') await saveNow();
  const status = useSyncStore.getState().status;
  return status === 'saved';
}

/** Conflict resolution 1: discard local edits and load the newer cloud copy. */
export async function reloadFromCloud(): Promise<boolean> {
  const sb = supabaseBrowser();
  const id = useSyncStore.getState().id;
  if (!sb || !id) return false;
  const r = await loadBuild(sb, id);
  if (!r.ok) return false;
  useBuildStore.getState().loadExternal(id, r.build.project);
  useSyncStore.getState().dispatch({ type: 'opened', id, serverRevision: r.build.revision, localRev: 0, savedAt: r.build.updated_at });
  return true;
}

/** Conflict resolution 2: keep my edits — rebase onto the newest cloud revision, then save. */
export async function overwriteCloud(): Promise<void> {
  const sb = supabaseBrowser();
  const id = useSyncStore.getState().id;
  if (!sb || !id) return;
  const r = await loadBuild(sb, id);
  if (!r.ok) return;
  useSyncStore.setState({ serverRevision: r.build.revision, status: 'dirty' });
  await saveNow();
}

/** Conflict resolution 3, and local→cloud migration: create a new cloud build from what is in memory. */
export async function saveAsNewBuild(userId: string, origin: 'cloud' | 'local_migration', nameSuffix = ''): Promise<string | null> {
  const sb = supabaseBrowser();
  if (!sb) return null;
  const { project } = useBuildStore.getState();
  return createBuild(sb, userId, { ...project, name: `${project.name}${nameSuffix}`.slice(0, 120) }, origin);
}

/** Opens a cloud build into the shared store and autosaves edits with revision checks. */
export function useCloudSync(buildId: string, cloud: CloudBuild | undefined) {
  const status = useSyncStore((s) => s.status);
  const localRev = useBuildStore((s) => s.revision);

  useEffect(() => {
    if (!cloud) return;
    useBuildStore.getState().loadExternal(cloud.id, cloud.project);
    useSyncStore.getState().dispatch({ type: 'opened', id: cloud.id, serverRevision: cloud.revision, localRev: 0, savedAt: cloud.updated_at });
    const unsub = useBuildStore.subscribe((s, prev) => {
      if (s.buildId === cloud.id && s.revision !== prev.revision && s.revision > 0) useSyncStore.getState().dispatch({ type: 'edited' });
    });
    const warn = (e: BeforeUnloadEvent) => {
      const st = useSyncStore.getState().status;
      if (st === 'dirty' || st === 'saving' || st === 'conflict') e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      unsub();
      window.removeEventListener('beforeunload', warn);
      // Leaving by any route (back button, sidebar link): send pending edits for THIS build from a
      // snapshot taken now, before the store switches to the next build. A conflict is not forced.
      const sync = useSyncStore.getState();
      const st = useBuildStore.getState();
      const sb = supabaseBrowser();
      if (sb && st.buildId === cloud.id && sync.id === cloud.id && st.revision > sync.savedLocalRev && sync.status !== 'conflict' && !inflight.has(cloud.id)) {
        void saveBuild(sb, cloud.id, st.project, sync.serverRevision);
      }
      useSyncStore.getState().clear();
    };
    // cloud is fixed for a given buildId (the layout re-renders per id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildId]);

  useEffect(() => {
    if (!cloud || !shouldAutosave(useSyncStore.getState(), localRev)) return;
    const t = setTimeout(() => void saveNow(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [cloud, status, localRev]);
}
