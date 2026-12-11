'use client';
/** Sign-in state, cloud save status, conflict resolution and local→cloud migration. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { LOCAL_BUILD_ID } from '@/store/sections';
import { useBuildStore } from '@/store/useBuildStore';
import { useSyncStore } from '@/cloud/state';
import { flushBeforeLeave, overwriteCloud, reloadFromCloud, saveAsNewBuild, saveNow } from '@/cloud/useCloudSync';

const MIGRATED_KEY = 'anderaudio:migrated:v1';
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

function readMigrated(userId: string): string | null {
  try {
    const m = JSON.parse(window.localStorage.getItem(MIGRATED_KEY) ?? '{}') as Record<string, string>;
    return m[userId] ?? null;
  } catch {
    return null;
  }
}
function writeMigrated(userId: string, id: string) {
  try {
    const m = JSON.parse(window.localStorage.getItem(MIGRATED_KEY) ?? '{}') as Record<string, string>;
    window.localStorage.setItem(MIGRATED_KEY, JSON.stringify({ ...m, [userId]: id }));
  } catch {
    /* storage unavailable: the copy still exists in the account */
  }
}

export function AccountPanel({ buildId, userId: serverUserId }: { buildId: string; userId?: string }) {
  const router = useRouter();
  const sb = supabaseBrowser();
  const [user, setUser] = useState<{ id: string; email: string | null } | null>(serverUserId ? { id: serverUserId, email: null } : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sync = useSyncStore();
  const localRev = useBuildStore((s) => s.revision);
  const lastSavedAt = useBuildStore((s) => s.lastSavedAt);
  const isLocal = buildId === LOCAL_BUILD_ID;

  useEffect(() => {
    if (!sb) return;
    void sb.auth.getUser().then(({ data }) => setUser(data.user ? { id: data.user.id, email: data.user.email ?? null } : null));
    const { data } = sb.auth.onAuthStateChange((_e, session) => setUser(session?.user ? { id: session.user.id, email: session.user.email ?? null } : null));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /** Save pending cloud edits before navigating away; stay put if the user must resolve something. */
  const leaveVia = (href: string) => (e: React.MouseEvent) => {
    if (isLocal) return;
    e.preventDefault();
    void run(async () => {
      if (await flushBeforeLeave()) router.push(href);
      else setErr('Resolve the save issue above before leaving this build.');
    });
  };

  const signOut = (
    <form
      action="/auth/signout"
      method="post"
      onSubmit={(e) => {
        if (isLocal) return;
        e.preventDefault();
        const form = e.currentTarget;
        void run(async () => {
          if (await flushBeforeLeave()) form.submit();
          else setErr('Resolve the save issue above before signing out.');
        });
      }}
    >
      <button type="submit" className="text-[11px] text-neutral-400 underline-offset-2 hover:text-white hover:underline">Sign out</button>
    </form>
  );

  if (!sb) return <p className="text-[11px] text-neutral-500">Saved in this browser only{lastSavedAt ? ` · ${time(lastSavedAt)}` : ''}.</p>;

  if (isLocal) {
    const migrated = user ? readMigrated(user.id) : null;
    return (
      <div className="space-y-1.5 text-[11px] text-neutral-500" aria-label="Cloud account">
        <p>Rev {localRev} · {lastSavedAt ? `saved in this browser ${time(lastSavedAt)}` : 'not yet saved'}</p>
        {!user ? (
          <Link href="/login?next=/builds" className="block text-aqua hover:underline">Sign in to save builds to the cloud</Link>
        ) : (
          <>
            <p>Signed in as <strong className="text-neutral-300">{user.email ?? 'your account'}</strong></p>
            {migrated && (
              <p>
                Copied to your account · <Link className="text-aqua hover:underline" href={`/studio/${migrated}/vehicle`}>open</Link>
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              className="btn w-full"
              onClick={() =>
                run(async () => {
                  if (!window.confirm(`Copy this browser build into the account ${user.email ?? user.id}?`)) return;
                  const id = await saveAsNewBuild(user.id, 'local_migration');
                  if (!id) throw new Error('Cloud is unavailable.');
                  writeMigrated(user.id, id);
                  router.push(`/studio/${id}/vehicle`);
                })
              }
            >
              {busy ? 'Copying…' : migrated ? 'Copy to my account again' : 'Save this build to my account'}
            </button>
            <div className="flex items-center justify-between">
              <Link href="/builds" className="text-aqua hover:underline">My builds</Link>
              {signOut}
            </div>
          </>
        )}
        {err && <p role="alert" className="text-orange">{err}</p>}
      </div>
    );
  }

  const label: Record<typeof sync.status, string> = {
    saved: `Saved to cloud${sync.savedAt ? ` ${time(sync.savedAt)}` : ''} · rev ${sync.serverRevision}`,
    dirty: 'Unsaved changes…',
    saving: 'Saving…',
    conflict: 'This build changed in another tab or device.',
    error: `Save failed${sync.error ? `: ${sync.error}` : ''}`,
  };

  return (
    <div className="space-y-1.5 text-[11px]" aria-label="Cloud account">
      <p id="cloud-status" data-status={sync.status} className={sync.status === 'conflict' || sync.status === 'error' ? 'text-orange' : 'text-neutral-500'} role="status">
        {label[sync.status]}
      </p>
      {sync.status === 'error' && <button type="button" className="btn" onClick={() => void saveNow()}>Retry save</button>}
      {sync.status === 'conflict' && user && (
        <div role="group" aria-label="Resolve save conflict" className="space-y-1">
          <button type="button" disabled={busy} className="btn w-full" onClick={() => run(async () => void (await reloadFromCloud()))}>Load the cloud version (discard mine)</button>
          <button type="button" disabled={busy} className="btn w-full" onClick={() => run(overwriteCloud)}>Keep mine (overwrite cloud)</button>
          <button
            type="button"
            disabled={busy}
            className="btn w-full"
            onClick={() =>
              run(async () => {
                const id = await saveAsNewBuild(user.id, 'cloud', ' (copy)');
                if (id) router.push(`/studio/${id}/vehicle`);
              })
            }
          >
            Save mine as a copy
          </button>
        </div>
      )}
      <div className="flex items-center justify-between text-neutral-500">
        <Link href="/builds" className="text-aqua hover:underline" onClick={leaveVia('/builds')}>My builds</Link>
        <Link href="/studio/local/vehicle" className="hover:text-white" onClick={leaveVia('/studio/local/vehicle')}>Browser build</Link>
        {signOut}
      </div>
      {err && <p role="alert" className="text-orange">{err}</p>}
    </div>
  );
}
