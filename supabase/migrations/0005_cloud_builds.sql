-- Sprint 2B: cloud saving. The full project document is stored as JSON and
-- re-validated by the client contract (src/store/schema.ts) on every load.
alter table public.builds
  add column project_json   jsonb,
  add column schema_version smallint not null default 1,
  add column revision       integer  not null default 0 check (revision >= 0),
  -- Where the build came from: created in the cloud, or migrated from a browser-local build.
  add column origin         text     not null default 'cloud' check (origin in ('cloud', 'local_migration')),
  add constraint builds_project_json_size check (project_json is null or pg_column_size(project_json) <= 262144),
  add constraint builds_project_json_object check (project_json is null or jsonb_typeof(project_json) = 'object');

-- Optimistic concurrency: a save must name the revision it was based on.
create or replace function public.save_build(p_id uuid, p_title text, p_project jsonb, p_base_revision integer)
returns table (id uuid, revision integer, updated_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
begin
  return query
  update public.builds b
     set title = left(p_title, 120), project_json = p_project, revision = b.revision + 1
   where b.id = p_id and b.user_id = (select auth.uid()) and b.revision = p_base_revision
  returning b.id, b.revision, b.updated_at;
  if not found then
    raise exception 'save conflict or not found' using errcode = 'P0409';
  end if;
end $$;
revoke all on function public.save_build(uuid, text, jsonb, integer) from public, anon;
grant execute on function public.save_build(uuid, text, jsonb, integer) to authenticated;

-- Re-create builds policies with (select auth.uid()) so it is evaluated once per query.
drop policy "owner all builds" on public.builds;
drop policy "read public builds" on public.builds;
create policy "owner select builds" on public.builds for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner insert builds" on public.builds for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner update builds" on public.builds for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner delete builds" on public.builds for delete to authenticated using ((select auth.uid()) = user_id);
-- Public sharing (Sprint 3 share links) stays read-only and opt-in.
create policy "read public builds" on public.builds for select to anon, authenticated using (is_public);

create index if not exists builds_user_updated_idx on public.builds (user_id, updated_at desc);
