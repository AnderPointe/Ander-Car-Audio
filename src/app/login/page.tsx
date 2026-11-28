import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/supabase/server';
import { cloudConfigured, safeNext } from '@/lib/supabase/env';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

const ERRORS: Record<string, string> = {
  link_invalid: 'That sign-in link is invalid or has expired. Request a new one.',
  cloud_unavailable: 'Cloud accounts are not configured on this deployment. Your browser build still works.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const { user } = await currentUser();
  if (user) redirect(next);
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-sm rounded-lg border border-line bg-panel p-6">
        <p className="text-sm font-semibold">Ander<span className="text-teal">Audio</span> <span className="text-orange">Studio</span></p>
        <h1 className="mt-3 text-lg font-semibold">Sign in to save builds to the cloud</h1>
        <p className="mt-1 text-sm text-muted">We&apos;ll email you a one-time sign-in link. No password.</p>
        {sp.error && ERRORS[sp.error] && <p role="alert" className="mt-3 rounded border border-orange/50 bg-orange/10 px-3 py-2 text-xs">{ERRORS[sp.error]}</p>}
        {cloudConfigured() ? <LoginForm next={next} /> : null}
        <p className="mt-5 text-xs text-neutral-500">
          No account needed to design: <Link className="text-aqua hover:underline" href="/studio/local/vehicle">continue with the browser-only build</Link>.
        </p>
      </div>
    </main>
  );
}
