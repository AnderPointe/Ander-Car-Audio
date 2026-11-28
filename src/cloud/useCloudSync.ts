'use client';
import { useEffect } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useBuildStore } from '@/store/useBuildStore';
import { createBuild, loadBuild, saveBuild, type CloudBuild } from './api';
import { shouldAutosave, useSyncStore } from './state';

const AUTOSAVE_MS = 1200;
let inflight: Promise<void> | null = null;

/** Save the open cloud build once, based on the last revision the server confirmed. */
export async function saveNow(): Promise<void> {
  if (inflight) return inflight;
  const sb = supabaseBrowser();
  const sync = useSyncStore.getState();
  const st = useBuildStore.getState();
  if (!sb || !sync.id || st.buildId !== sync.id || sync.status === 'conflict') return;
  const covered = st.revision;
  sync.dispatch({ type: 'save_started' });
  inflight = (async () => {
    const r = await saveBuild(sb, sync.id!, st.project, sync.serverRevision);
    const d = useSyncStore.getState().dispatch;
    if (r.ok) d({ type: 'save_ok', revision: r.revision, savedAt: r.updatedAt, coveredLocalRev: covered, currentLocalRev: useBuildStore.getState().revision });
    else if (r.conflict) d({ type: 'save_conflict' });
    else d({ type: 'save_error', error: r.error });
  })().finally(() => (inflight = null));
  return inflight;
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
