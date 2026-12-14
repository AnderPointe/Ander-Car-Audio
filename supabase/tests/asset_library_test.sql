-- Asset library (0008) integrity, gate and RLS tests.
-- Run after migrations 0001–0008 and supabase/asset-library-import.sql.
\set ON_ERROR_STOP 1
do $$
declare n int;
begin
  select count(*) into n from assets;                 if n <> 661 then raise exception 'expected 661 manifest rows, got %', n; end if;
  select count(*) into n from assets where asset_kind = 'sku_candidate';    if n <> 82 then raise exception 'expected 82 SKU candidates, got %', n; end if;
  select count(*) into n from assets where identity_status = 'verified';   if n <> 0 then raise exception 'import verified an identity'; end if;
  select count(*) into n from assets where dimension_status <> 'unknown';  if n <> 0 then raise exception 'import invented dimensions'; end if;
  select count(*) into n from assets where width_mm is not null or cutout_mm is not null; if n <> 0 then raise exception 'nominal class leaked into dimensions'; end if;
  select count(*) into n from assets where fitment_approved or electrical_approved;       if n <> 0 then raise exception 'import approved something'; end if;
  select count(*) into n from asset_versions where not preview_only;                      if n <> 0 then raise exception 'illustrative version not preview-only'; end if;
  select count(*) into n from asset_versions;          if n <> 100 then raise exception 'expected 100 versions (50 × LOD0/LOD1), got %', n; end if;
  select count(*) into n from asset_brand_aliases;     if n <> 8 then raise exception 'expected 8 brand aliases, got %', n; end if;
  select count(*) into n from asset_wire_profiles where jacket_od_mm is not null; if n <> 0 then raise exception 'jacket OD invented'; end if;
  select count(*) into n from assets where production_status = 'preview_generated'; if n <> 50 then raise exception 'expected 50 previews, got %', n; end if;

  -- A series is not a SKU: generic rows cannot carry brand/model.
  begin
    update assets set brand_id = 'BR001', model = 'X' where asset_id = 'AST-0006';
    raise exception 'generic template accepted a brand identity';
  exception when check_violation then null; end;
  -- Verified identity without a citation
  begin
    update assets set identity_status = 'verified' where asset_id = 'AST-0040';
    raise exception 'uncited verified identity accepted';
  exception when check_violation then null; end;
  -- Fitment approval without verified dimensions
  begin
    update assets set fitment_approved = true where asset_id = 'AST-0006';
    raise exception 'fitment approved without verified dimensions';
  exception when check_violation then null; end;
  -- Style options never get fitment
  begin
    update assets set width_mm = 1, height_mm = 1, depth_mm = 1, dimension_status = 'verified', dimension_source_url = 'https://x.test', dimension_verified_at = now(), fitment_approved = true
     where asset_id = (select asset_id from assets where asset_kind = 'style_option' limit 1);
    raise exception 'style option approved for fitment';
  exception when check_violation then null; end;
  -- Electrical approval on a generic preview
  begin
    update assets set electrical_approved = true where asset_id = 'AST-0399';
    raise exception 'generic amp got electrical approval';
  exception when check_violation then null; end;
  -- Illustrative geometry cannot drop the preview flag
  begin
    update asset_versions set preview_only = false where asset_id = 'AST-0006' and lod = 0;
    raise exception 'illustrative version left preview';
  exception when check_violation then null; end;
  -- Storage path validation
  begin
    insert into asset_versions (asset_id, version, glb_path, sha256, bytes, bbox_m, generator)
    values ('AST-0006', 9, 'assets/library/../../etc/passwd.glb', repeat('a', 64), 1, '{}', 't');
    raise exception 'path traversal accepted';
  exception when check_violation then null; end;
  -- Approval blocked while a blocking gate is open (Q02 is blocked on every pilot asset)
  begin
    update assets set production_status = 'approved' where asset_id = 'AST-0006';
    raise exception 'approved with blocked QA gates';
  exception when check_violation then null; end;
  -- Jacket OD needs a source
  begin
    update asset_wire_profiles set jacket_od_mm = 20 where awg_number = 0;
    raise exception 'unsourced jacket OD accepted';
  exception when check_violation then null; end;
end $$;

-- RLS: anon and authenticated read the library, never write it.
set role anon;
do $$ begin
  if (select count(*) from assets) <> 661 then raise exception 'anon cannot read assets'; end if;
  if (select count(*) from asset_versions) <> 100 then raise exception 'anon cannot read licensed versions'; end if;
  begin insert into asset_brands (brand_id, name) values ('BR999', 'x'); raise exception 'LEAK: anon wrote a brand';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  update assets set label = 'hijack' where asset_id = 'AST-0006';
  if (select label from assets where asset_id = 'AST-0006') = 'hijack' then raise exception 'LEAK: authenticated user edited the library'; end if;
  begin insert into asset_qa_results select id, 'Q02', 'pass', 'forged' from asset_versions limit 1; raise exception 'LEAK: authenticated user forged a QA result';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- A version whose licence forbids redistribution disappears from public reads.
insert into asset_license_register (asset_id, item, author, license, redistribution_allowed) values ('AST-0006', 'test decal', 'x', 'restricted', false);
set role anon;
do $$ begin
  if exists (select 1 from asset_versions where asset_id = 'AST-0006') then raise exception 'LEAK: restricted licence still public'; end if;
end $$;
reset role;
delete from asset_license_register where item = 'test decal';
select 'ASSET LIBRARY TESTS PASSED' as result;
