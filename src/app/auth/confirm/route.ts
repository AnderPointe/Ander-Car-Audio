import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseServer } from '@/lib/supabase/server';
import { safeNext } from '@/lib/supabase/env';

/** Magic-link landing: PKCE `code` or `token_hash` → session cookie → safe same-origin redirect. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get('next'));
  const sb = await supabaseServer();
  if (!sb) return NextResponse.redirect(new URL('/login?error=cloud_unavailable', request.url));

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;

  const { error } = code
    ? await sb.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await sb.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error('missing code') };

  if (error) return NextResponse.redirect(new URL('/login?error=link_invalid', request.url));
  return NextResponse.redirect(new URL(next, request.url));
}
