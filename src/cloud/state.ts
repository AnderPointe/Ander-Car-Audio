/**
 * Cloud sync status for the open cloud build. Pure transitions (tested)
 * plus a small zustand store; never persisted.
 */
import { create } from 'zustand';

export type SyncStatus = 'saved' | 'dirty' | 'saving' | 'conflict' | 'error';

export interface SyncState {
  id: string | null;
  serverRevision: number;
  status: SyncStatus;
  error: string | null;
  savedAt: string | null;
  /** useBuildStore.revision that the last successful save covered. */
  savedLocalRev: number;
}

export const initialSync: SyncState = { id: null, serverRevision: 0, status: 'saved', error: null, savedAt: null, savedLocalRev: 0 };

export type SyncEvent =
  | { type: 'opened'; id: string; serverRevision: number; localRev: number; savedAt: string | null }
  | { type: 'edited' }
  | { type: 'save_started' }
  | { type: 'save_ok'; revision: number; savedAt: string; coveredLocalRev: number; currentLocalRev: number }
  | { type: 'save_conflict' }
  | { type: 'save_error'; error: string };

export function syncReducer(s: SyncState, e: SyncEvent): SyncState {
  switch (e.type) {
    case 'opened':
      return { id: e.id, serverRevision: e.serverRevision, status: 'saved', error: null, savedAt: e.savedAt, savedLocalRev: e.localRev };
    case 'edited':
      // A conflict stays a conflict until the user resolves it; edits never silently overwrite.
      return s.status === 'conflict' || s.status === 'saving' ? s : { ...s, status: 'dirty' };
    case 'save_started':
      return s.status === 'conflict' ? s : { ...s, status: 'saving', error: null };
    case 'save_ok':
      return {
        ...s,
        serverRevision: e.revision,
        savedAt: e.savedAt,
        savedLocalRev: e.coveredLocalRev,
        status: e.currentLocalRev > e.coveredLocalRev ? 'dirty' : 'saved',
        error: null,
      };
    case 'save_conflict':
      return { ...s, status: 'conflict', error: null };
    case 'save_error':
      return { ...s, status: 'error', error: e.error };
  }
}

/** Autosave only when there is something new and nothing needs the user first. */
export const shouldAutosave = (s: SyncState, localRev: number) => !!s.id && localRev > s.savedLocalRev && (s.status === 'dirty' || s.status === 'error');

interface SyncStore extends SyncState {
  dispatch: (e: SyncEvent) => void;
  clear: () => void;
}

export const useSyncStore = create<SyncStore>()((set) => ({
  ...initialSync,
  dispatch: (e) => set((s) => syncReducer(s, e)),
  clear: () => set(initialSync),
}));
