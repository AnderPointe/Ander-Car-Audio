-- Cloud builds: RLS, save_build revision checks and cross-account isolation.
-- Runs entirely inside one transaction and ALWAYS rolls back: the final
-- statement raises 'CLOUD_RLS_TESTS_PASSED' on success. Any failed check
-- raises its own message first. Safe on a live project (no data persists).
begin;

create temporary table _ids (k text primary key, v uuid) on commit drop;
insert into _ids values ('a', gen_random_uuid()), ('b', gen_random_uuid());
insert into auth.users (id) select v from _ids;
grant select on _ids to authenticated, anon;

create or replace function pg_temp.act_as(who text) returns void language plpgsql as $$
declare uid uuid;
begin
  if who = 'anon' then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  else
    select v into uid from _ids where k = who;
    perform set_config('request.jwt.claim.sub', uid::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
  end if;
end $$;

-- A creates a build and saves twice.
select pg_temp.act_as('a');
do $$
declare bid uuid; r record; a uuid := (select v from _ids where k = 'a');
begin
  insert into public.builds (user_id, title, project_json) values (a, 'A build', '{"version":1}') returning id into bid;
  perform set_config('test.build_a', bid::text, true);
  select * into r from public.save_build(bid, 'A build', '{"version":1,"n":1}'::jsonb, 0);
  if r.revision <> 1 then raise exception 'FAIL: first save should give revision 1, got %', r.revision; end if;
  select * into r from public.save_build(bid, 'A build', '{"version":1,"n":2}'::jsonb, 1);
  if r.revision <> 2 then raise exception 'FAIL: second save should give revision 2'; end if;
  begin
    perform public.save_build(bid, 'stale', '{"version":1,"n":3}'::jsonb, 1);
    raise exception 'FAIL: stale base revision was accepted';
  exception when sqlstate 'P0409' then null;
  end;
  if (select project_json->>'n' from public.builds where id = bid) <> '2' then raise exception 'FAIL: conflicting save changed data'; end if;
  begin
    insert into public.builds (user_id, title) values ((select v from _ids where k = 'b'), 'spoof');
    raise exception 'FAIL: A inserted a build owned by B';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B cannot see, save, update or delete A's private build.
select pg_temp.act_as('b');
do $$
declare bid uuid := current_setting('test.build_a')::uuid; n int;
begin
  if exists (select 1 from public.builds where id = bid) then raise exception 'FAIL: B can read A''s private build'; end if;
  begin
    perform public.save_build(bid, 'hijack', '{"version":1}'::jsonb, 2);
    raise exception 'FAIL: B saved over A''s build';
  exception when sqlstate 'P0409' then null;
  end;
  update public.builds set title = 'hijack' where id = bid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B updated A''s build'; end if;
  delete from public.builds where id = bid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B deleted A''s build'; end if;
end $$;

-- Anonymous: no private builds, no save_build, vehicle lookup allowed, vehicles read-only.
select pg_temp.act_as('anon');
do $$
begin
  if exists (select 1 from public.builds) then raise exception 'FAIL: anon can read private builds'; end if;
  begin
    perform public.save_build(current_setting('test.build_a')::uuid, 'x', '{"version":1}'::jsonb, 2);
    raise exception 'FAIL: anon executed save_build';
  exception when insufficient_privilege then null;
  end;
  perform public.vehicle_years();
  begin
    insert into public.vehicles (year, make, model, verification_status) values (2020, 'X', 'Y', 'estimated');
    raise exception 'FAIL: anon inserted a vehicle';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Public builds are readable by others but stay read-only.
select pg_temp.act_as('a');
update public.builds set is_public = true where id = current_setting('test.build_a')::uuid;
select pg_temp.act_as('b');
do $$
declare bid uuid := current_setting('test.build_a')::uuid; n int;
begin
  if not exists (select 1 from public.builds where id = bid) then raise exception 'FAIL: public build not readable'; end if;
  update public.builds set title = 'hijack' where id = bid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B updated A''s public build'; end if;
end $$;

-- Data integrity checks hold for the owner too.
select pg_temp.act_as('a');
do $$
begin
  begin
    perform public.save_build(current_setting('test.build_a')::uuid, 'x', '[1,2]'::jsonb, 2);
    raise exception 'FAIL: non-object project_json accepted';
  exception when check_violation then null;
  end;
end $$;

reset role;
do $$ begin raise exception 'CLOUD_RLS_TESTS_PASSED'; end $$;
rollback;
