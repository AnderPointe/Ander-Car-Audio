-- RLS regression test (AA-203). Runs against plain Postgres by emulating
-- Supabase's auth schema and roles. Any failed assertion raises and aborts.
\set ON_ERROR_STOP 1

insert into auth.users(id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');

-- User A creates one private and one public build.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into builds (user_id, title) values (auth.uid(), 'A private'), (auth.uid(), 'A public');
update builds set is_public = true where title = 'A public';

-- User B
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from builds where title = 'A private') <> 0 then raise exception 'LEAK: B can read A private build'; end if;
  if (select count(*) from builds where title = 'A public') <> 1 then raise exception 'B cannot read A public build'; end if;
end $$;
update builds set title = 'hijacked' where title like 'A %';
delete from builds where title like 'A %';
do $$ begin
  begin
    insert into builds (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'forged');
    raise exception 'LEAK: B inserted a build as A';
  exception when insufficient_privilege then null; end;
  begin
    insert into components (category, brand, model) values ('subwoofer', 'x', 'y');
    raise exception 'LEAK: authenticated user wrote to catalog';
  exception when insufficient_privilege then null; end;
end $$;

-- Anonymous
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  if (select count(*) from builds) <> 1 then raise exception 'anon sees % builds, expected 1 public', (select count(*) from builds); end if;
end $$;

-- Back to owner A: nothing was modified by B.
reset role; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  if (select count(*) from builds where title in ('A private','A public')) <> 2 then raise exception 'B modified or deleted A builds'; end if;
end $$;
reset role;

-- Verification guard: a "verified" component without a source is rejected.
do $$ begin
  begin
    insert into components (category, brand, model, verification_status) values ('subwoofer', 'x', 'y', 'manufacturer_spec');
    raise exception 'unsourced verified component accepted';
  exception when check_violation then null; end;
end $$;

select 'RLS TESTS PASSED' as result;
