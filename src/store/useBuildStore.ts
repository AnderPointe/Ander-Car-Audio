'use client';
/**
 * useBuildStore — canonical build inputs + revision metadata (AA-206).
 *
 * Holds only serialisable inputs. Engineering results are derived from
 * these inputs (src/store/derive.ts) and the geometry worker, never
 * stored, so they can't drift from the inputs. WebGL objects, CAD kernel
 * instances and geometry buffers never enter the store.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { defaultProject } from './defaults';
import { parseProject, type Project } from './schema';
import { LOCAL_BUILD_ID } from './sections';
import type { BrandPreferences, EngineeringTargets } from '@/catalog/brandTypes';

type Updater<T> = (draft: T) => T;

export interface BuildStore {
  buildId: string;
  project: Project;
  /** Increments on every accepted input change. */
  revision: number;
  /** ISO time of the last local autosave. */
  lastSavedAt: string | null;
  hydrated: boolean;
  importError: string | null;
  update: (fn: Updater<Project>) => void;
  setBrandPreferences: (next: BrandPreferences) => void;
  setEngineeringTargets: (next: EngineeringTargets) => void;
  replace: (data: unknown) => boolean;
  reset: () => void;
  /** Open a cloud build in memory. The browser-local build in storage is not touched. */
  loadExternal: (buildId: string, project: Project) => void;
  /** Return to the browser-local build, restoring it from storage (never from the cloud copy in memory). */
  enterLocal: () => void;
}

export const LOCAL_STORAGE_KEY = 'anderaudio:project:v1';

let rawCache: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = null;
function rawStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  if (rawCache) return rawCache;
  rawCache = probeStorage();
  return rawCache;
}
function probeStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    const k = '__aa_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    const mem = new Map<string, string>();
    return {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
  }
}

/**
 * Only the browser-local build is written to localStorage. While a cloud
 * build is open, writes are dropped so the local build can never be
 * overwritten by cloud data (and cloud data never lingers in the browser).
 */
const safeStorage = createJSONStorage(() => {
  const raw = rawStorage();
  return {
    getItem: (k: string) => raw.getItem(k),
    setItem: (k: string, v: string) => {
      if (useBuildStore.getState().buildId === LOCAL_BUILD_ID) raw.setItem(k, v);
    },
    removeItem: (k: string) => raw.removeItem(k),
  };
});

function readLocal(): { project: Project; revision: number; lastSavedAt: string | null } {
  try {
    const parsed = JSON.parse(rawStorage().getItem(LOCAL_STORAGE_KEY) ?? 'null') as { state?: { project?: unknown; revision?: number; lastSavedAt?: string | null } } | null;
    const r = parseProject(parsed?.state?.project);
    if (r.ok) return { project: r.project, revision: typeof parsed?.state?.revision === 'number' ? parsed.state.revision : 0, lastSavedAt: parsed?.state?.lastSavedAt ?? null };
  } catch {
    /* fall through to a fresh build */
  }
  return { project: defaultProject(), revision: 0, lastSavedAt: null };
}

const now = () => new Date().toISOString();

export const useBuildStore = create<BuildStore>()(
  persist(
    (set, get): BuildStore => ({
      buildId: LOCAL_BUILD_ID,
      project: defaultProject(),
      revision: 0,
      lastSavedAt: null,
      hydrated: false,
      importError: null,
      update: (fn) =>
        set((s) => {
          const next = fn(structuredClone(s.project));
          // Every write path re-validates, so no UI bug can store bad geometry.
          const r = parseProject(next);
          if (!r.ok) return s;
          return { project: r.project, revision: s.revision + 1, lastSavedAt: now() };
        }),
      setBrandPreferences: (next: BrandPreferences): void => get().update(p => ({...p,brandPreferences:next})),
      setEngineeringTargets: (next: EngineeringTargets): void => get().update(p => ({...p,engineeringTargets:next})),
      replace: (data) => {
        const r = parseProject(data);
        if (!r.ok) {
          set({ importError: r.error });
          return false;
        }
        set((s) => ({ project: r.project, importError: null, revision: s.revision + 1, lastSavedAt: now() }));
        return true;
      },
      reset: () => set((s) => ({ project: defaultProject(), importError: null, revision: s.revision + 1, lastSavedAt: now() })),
      loadExternal: (buildId, project) => {
        const r = parseProject(project);
        if (!r.ok) return;
        // Switch id first (no write happens for a cloud id), then the project.
        set({ buildId });
        set({ project: r.project, revision: 0, lastSavedAt: null, importError: null, hydrated: true });
      },
      enterLocal: () => set({ buildId: LOCAL_BUILD_ID, ...readLocal(), importError: null, hydrated: true }),
    }),
    {
      name: LOCAL_STORAGE_KEY, // unchanged so existing local builds survive
      storage: safeStorage,
      // Hydrate after mount so server and client render the same first frame.
      skipHydration: true,
      partialize: (s) => ({ project: s.project, revision: s.revision, lastSavedAt: s.lastSavedAt }),
      merge: (persisted, current) => {
        const p = persisted as { project?: unknown; revision?: number; lastSavedAt?: string | null } | undefined;
        const r = parseProject(p?.project);
        return r.ok
          ? { ...current, project: r.project, revision: typeof p?.revision === 'number' ? p.revision : 0, lastSavedAt: p?.lastSavedAt ?? null }
          : current;
      },
      onRehydrateStorage: () => () => useBuildStore.setState({ hydrated: true }),
    },
  ),
);

/** UI-only state: never persisted with the build. */
interface UiStore {
  navCollapsed: boolean;
  /** Dashboard colour scheme; light is the dashboard default. */
  dashTheme: 'light' | 'dark';
  setDashTheme: (t: 'light' | 'dark') => void;
  focus: { control: string; nonce: number } | null;
  toggleNav: () => void;
  requestFocus: (control: string) => void;
  clearFocus: () => void;
}

export const useUiStore = create<UiStore>()(
  persist(
    (set) => ({
      navCollapsed: false,
      dashTheme: 'light',
      setDashTheme: (dashTheme) => set({ dashTheme }),
      focus: null,
      toggleNav: () => set((s) => ({ navCollapsed: !s.navCollapsed })),
      requestFocus: (control) => set({ focus: { control, nonce: Date.now() } }),
      clearFocus: () => set({ focus: null }),
    }),
    { name: 'anderaudio:ui:v1', storage: safeStorage, skipHydration: true, partialize: (s) => ({ navCollapsed: s.navCollapsed, dashTheme: s.dashTheme }) },
  ),
);
