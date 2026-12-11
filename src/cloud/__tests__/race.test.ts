import { describe, expect, it, vi } from 'vitest';
import { defaultProject } from '@/store/defaults';
import { useBuildStore } from '@/store/useBuildStore';
import { useSyncStore } from '../state';

// A save that resolves only when we say so.
let release: (v: unknown) => void = () => {};
const rpc = vi.fn(() => new Promise((r) => (release = r)));
vi.mock('@/lib/supabase/client', () => ({ supabaseBrowser: () => ({ rpc }) }));

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('in-flight save while switching builds', () => {
  it("a late save for build A never updates build B's sync state", async () => {
    const { saveNow, flushBeforeLeave } = await import('../useCloudSync');
    useBuildStore.getState().loadExternal(A, { ...defaultProject(), name: 'A' });
    useSyncStore.getState().dispatch({ type: 'opened', id: A, serverRevision: 3, localRev: 0, savedAt: null });
    useBuildStore.getState().update((p) => ({ ...p, name: 'A edited' }));
    useSyncStore.getState().dispatch({ type: 'edited' });
    const pending = saveNow();
    expect(rpc).toHaveBeenCalledTimes(1);

    // User opens build B (with its own unsaved edit) before A's save returns.
    useBuildStore.getState().loadExternal(B, { ...defaultProject(), name: 'B' });
    useSyncStore.getState().dispatch({ type: 'opened', id: B, serverRevision: 10, localRev: 0, savedAt: null });
    useBuildStore.getState().update((p) => ({ ...p, name: 'B edited' }));
    useSyncStore.getState().dispatch({ type: 'edited' });

    release({ data: [{ revision: 4, updated_at: 'now' }], error: null });
    await pending;
    expect(useSyncStore.getState()).toMatchObject({ id: B, serverRevision: 10, status: 'dirty' });

    // B's own save is not swallowed by A's finished promise.
    const second = flushBeforeLeave();
    await Promise.resolve();
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[1]).toEqual(['save_build', expect.objectContaining({ p_id: B, p_base_revision: 10 })]);
    release({ data: [{ revision: 11, updated_at: 'later' }], error: null });
    expect(await second).toBe(true);
    expect(useSyncStore.getState()).toMatchObject({ id: B, serverRevision: 11, status: 'saved' });
  });
});
