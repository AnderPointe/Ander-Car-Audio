import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, cloudConfigured } from '@/lib/supabase/env';
import { requiresAuth } from '@/cloud/ids';

/**
 * Refreshes the Supabase session cookie on each request and gates cloud
 * routes. Guest routes (/studio/local/...) are never redirected.
 */
export async function proxy(request: NextRequest) {
  const protectedPath = requiresAuth(request.nextUrl.pathname);
  if (!cloudConfigured()) {
    return protectedPath ? NextResponse.redirect(new URL('/login?error=cloud_unavailable', request.url)) : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const sb = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // getUser() validates the JWT with the auth server and refreshes it when needed.
  const { data } = await sb.auth.getUser();

  if (protectedPath && !data.user) {
    const url = new URL('/login', request.url);
    url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Skip static assets, images and the worker bundle.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?|js|map)$).*)'],
};
