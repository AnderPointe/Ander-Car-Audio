'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = supabaseBrowser();
    if (!sb || !EMAIL_RE.test(email.trim())) {
      setState('error');
      setMessage('Enter a valid email address.');
      return;
    }
    setState('sending');
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
    });
    if (error) {
      setState('error');
      // Rate limits and provider errors are shown as-is; nothing reveals whether an account exists.
      setMessage(error.status === 429 ? 'Too many requests. Wait a minute and try again.' : error.message);
    } else {
      setState('sent');
    }
  };

  if (state === 'sent')
    return (
      <p role="status" className="mt-4 rounded border border-teal/50 bg-teal/10 px-3 py-2 text-sm">
        Check <strong>{email.trim()}</strong> for your sign-in link. Open it in this browser.
      </p>
    );

  return (
    <form className="mt-4 space-y-3" onSubmit={submit} noValidate>
      <label className="block text-sm">
        <span className="mb-1 block text-xs text-neutral-400">Email</span>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded border border-line bg-ink px-2 py-1.5 text-sm focus:border-teal focus:outline-none"
        />
      </label>
      <button type="submit" disabled={state === 'sending'} className="w-full rounded bg-teal px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
      </button>
      {state === 'error' && <p role="alert" className="text-xs text-orange">{message}</p>}
    </form>
  );
}
