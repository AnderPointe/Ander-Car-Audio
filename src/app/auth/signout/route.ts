import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/** POST only, so a link or image tag cannot sign someone out. */
export async function POST(request: NextRequest) {
  const sb = await supabaseServer();
  await sb?.auth.signOut();
  return NextResponse.redirect(new URL('/studio/local/vehicle', request.url), { status: 303 });
}
