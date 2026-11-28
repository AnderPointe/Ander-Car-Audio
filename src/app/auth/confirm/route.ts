import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { safeNext } from '@/lib/supabase/env';

/**
 * Magic-link landing: PKCE `code` only. The code can be redeemed only by the browser that
 * requested the link (it holds the verifier cookie), so nobody can log a victim into an
 * attacker's account with a crafted link. Unbound `token_hash` links are deliberately unsupported.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get('next'));
  const sb = await supabaseServer();
  if (!sb) return NextResponse.redirect(new URL('/login?error=cloud_unavailable', request.url));

  const code = url.searchParams.get('code');
  if (!code) return NextResponse.redirect(new URL('/login?error=link_invalid', request.url));
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL('/login?error=link_invalid', request.url));
  return NextResponse.redirect(new URL(next, request.url));
}
