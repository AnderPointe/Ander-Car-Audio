import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/supabase/server';
import { listBuilds } from '@/cloud/api';
import { NewCloudBuild } from './NewCloudBuild';

export const metadata: Metadata = { title: 'My builds' };

export default async function BuildsPage() {
  const { sb, user } = await currentUser();
  if (!sb || !user) redirect('/login?next=/builds');
  const builds = await listBuilds(sb, user.id);
  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">My builds</h1>
        <span className="text-sm text-neutral-500">{user.email}</span>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/studio/local/vehicle" className="btn">Browser build</Link>
          <NewCloudBuild userId={user.id} />
          <form action="/auth/signout" method="post"><button type="submit" className="btn">Sign out</button></form>
        </div>
      </div>
      {builds.length === 0 ? (
        <p className="mt-6 rounded-lg border border-line bg-panel p-6 text-sm text-muted">
          No cloud builds yet. Start a new one, or open your browser build and choose <em>Save this build to my account</em>.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-lg border border-line bg-panel" aria-label="Cloud builds">
          {builds.map((b) => (
            <li key={b.id}>
              <Link href={`/studio/${b.id}/vehicle`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5">
                <span className="font-medium">{b.title}</span>
                {b.origin === 'local_migration' && <span className="rounded border border-line px-1.5 text-[10px] uppercase tracking-wider text-neutral-400">from browser</span>}
                <span className="ml-auto text-xs text-neutral-500">rev {b.revision} · {new Date(b.updated_at).toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
