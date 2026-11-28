'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, cloudConfigured } from './env';

let client: SupabaseClient | null = null;

/** Browser client (publishable key; RLS applies). Null when cloud is not configured. */
export function supabaseBrowser(): SupabaseClient | null {
  if (!cloudConfigured()) return null;
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  return client;
}
