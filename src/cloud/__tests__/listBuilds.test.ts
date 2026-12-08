import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { listBuilds } from '../api';

describe('My builds', () => {
  it('filters by owner before ordering and limiting, so public builds of others cannot crowd it', async () => {
    const calls: string[] = [];
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order']) q[m] = (...a: unknown[]) => (calls.push(`${m}:${JSON.stringify(a)}`), q);
    q.limit = async (n: number) => (calls.push(`limit:${n}`), { data: [], error: null });
    const sb = { from: (t: string) => (calls.push(`from:${t}`), q) } as unknown as SupabaseClient;
    await listBuilds(sb, 'user-1');
    expect(calls).toContain('eq:["user_id","user-1"]');
    expect(calls.indexOf('eq:["user_id","user-1"]')).toBeLessThan(calls.findIndex((c) => c.startsWith('limit:')));
  });
});
