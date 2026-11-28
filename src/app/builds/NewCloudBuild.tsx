'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { createBuild } from '@/cloud/api';
import { defaultProject } from '@/store/defaults';

export function NewCloudBuild({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={async () => {
          const sb = supabaseBrowser();
          if (!sb) return;
          setBusy(true);
          try {
            const id = await createBuild(sb, userId, { ...defaultProject(), name: 'New build' });
            router.push(`/studio/${id}/vehicle`);
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Creating…' : 'New cloud build'}
      </button>
      {err && <span role="alert" className="text-xs text-orange">{err}</span>}
    </>
  );
}
