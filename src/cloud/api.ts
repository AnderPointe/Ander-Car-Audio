/**
 * Cloud build persistence. Every call goes through a client authenticated
 * as the user (publishable key), so Row Level Security decides access.
 * Projects are re-validated with the same zod contract as local files.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseProject, type Project } from '@/store/schema';

export interface CloudBuildSummary {
  id: string;
  title: string;
  revision: number;
  updated_at: string;
  origin: 'cloud' | 'local_migration';
}

export interface CloudBuild extends CloudBuildSummary {
  user_id: string;
  project: Project;
}

export type SaveResult = { ok: true; revision: number; updatedAt: string } | { ok: false; conflict: true } | { ok: false; conflict: false; error: string };

export const CONFLICT_CODE = 'P0409';
const title = (t: string) => (t.trim() || 'Untitled').slice(0, 120);

/**
 * The signed-in user's own builds. Filtered by owner BEFORE ordering and limiting:
 * RLS also lets users read everyone's public builds, which must never fill or
 * displace someone's private dashboard.
 */
export async function listBuilds(sb: SupabaseClient, userId: string): Promise<CloudBuildSummary[]> {
  const { data, error } = await sb
    .from('builds')
    .select('id,title,revision,updated_at,origin')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as CloudBuildSummary[];
}

export async function loadBuild(sb: SupabaseClient, id: string): Promise<{ ok: true; build: CloudBuild } | { ok: false; reason: 'not_found' | 'invalid' | 'error'; error?: string }> {
  const { data, error } = await sb.from('builds').select('id,user_id,title,revision,updated_at,origin,project_json').eq('id', id).maybeSingle();
  if (error) return { ok: false, reason: 'error', error: error.message };
  if (!data) return { ok: false, reason: 'not_found' };
  const parsed = parseProject(data.project_json);
  if (!parsed.ok) return { ok: false, reason: 'invalid', error: parsed.error };
  const { project_json: _omit, ...rest } = data as CloudBuildSummary & { user_id: string; project_json: unknown };
  return { ok: true, build: { ...rest, project: parsed.project } };
}

export async function createBuild(sb: SupabaseClient, userId: string, project: Project, origin: 'cloud' | 'local_migration' = 'cloud'): Promise<string> {
  const valid = parseProject(project);
  if (!valid.ok) throw new Error(`Build failed validation: ${valid.error}`);
  const { data, error } = await sb
    .from('builds')
    .insert({ user_id: userId, title: title(project.name), project_json: valid.project, origin, schema_version: valid.project.version })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

/** Optimistic save: succeeds only if the cloud copy is still at `baseRevision`. */
export async function saveBuild(sb: SupabaseClient, id: string, project: Project, baseRevision: number): Promise<SaveResult> {
  const valid = parseProject(project);
  if (!valid.ok) return { ok: false, conflict: false, error: `Build failed validation: ${valid.error}` };
  const { data, error } = await sb.rpc('save_build', { p_id: id, p_title: title(project.name), p_project: valid.project, p_base_revision: baseRevision });
  if (error) return error.code === CONFLICT_CODE ? { ok: false, conflict: true } : { ok: false, conflict: false, error: error.message };
  const row = (Array.isArray(data) ? data[0] : data) as { revision: number; updated_at: string } | undefined;
  if (!row) return { ok: false, conflict: true };
  return { ok: true, revision: row.revision, updatedAt: row.updated_at };
}
