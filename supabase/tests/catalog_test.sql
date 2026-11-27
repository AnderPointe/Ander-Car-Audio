-- Catalog integrity test (Sprint 2B). Run after migrations + import-catalog.sql.
\set ON_ERROR_STOP 1
do $$
declare n int;
begin
  select count(*) into n from components;                                     if n <> 20 then raise exception 'expected 20 components, got %', n; end if;
  select count(*) into n from components where verification_status = 'manufacturer_spec';
  if n <> 12 then raise exception 'expected 12 manufacturer_spec, got %', n; end if;
  select count(*) into n from components where price_verified_at is not null and price_evidence <> 'page_fetched';
  if n <> 0 then raise exception 'unverified price marked verified'; end if;

  select count(*) into n from components where recommendable;
  if n <> 3 then raise exception 'expected 3 recommendable, got %', n; end if;
  begin
    update components set recommendable = true where catalog_id = 'hertz-mpk-165-3-pro';
    raise exception 'retailer-listed, not CAD-ready part made recommendable';
  exception when check_violation then null; end;

  -- Duplicate brand + model under a new catalog id
  begin
    insert into components (catalog_id, category, brand, model) values ('dup-1', 'subwoofer', 'Sundown Audio', 'sa-12 v.3 d2');
    raise exception 'duplicate brand+model accepted';
  exception when unique_violation then null; end;

  -- Duplicate SKU for the same brand
  begin
    insert into components (catalog_id, category, brand, model, sku) values ('dup-2', 'subwoofer', 'Sundown Audio', 'Other', 'sav312d2');
    raise exception 'duplicate brand+sku accepted';
  exception when unique_violation then null; end;

  -- manufacturer_spec backed only by a search excerpt
  begin
    insert into components (catalog_id, category, brand, model, verification_status, spec_source_url, last_verified_at, spec_source_type, spec_evidence)
    values ('bad-1', 'dsp', 'X', 'Y', 'manufacturer_spec', 'https://x.test', now(), 'manufacturer', 'search_snippet');
    raise exception 'snippet-only manufacturer_spec accepted';
  exception when check_violation then null; end;

  -- price marked verified from a snippet
  begin
    insert into components (catalog_id, category, brand, model, price_evidence, price_verified_at) values ('bad-2', 'dsp', 'X', 'Z', 'search_snippet', now());
    raise exception 'snippet price marked verified';
  exception when check_violation then null; end;

  -- impossible subwoofer geometry
  begin
    insert into components (catalog_id, category, brand, model, dimensions_json) values ('bad-3', 'subwoofer', 'X', 'W', '{"cutout_dia_mm": 300, "outside_dia_mm": 280}');
    raise exception 'cutout >= OD accepted';
  exception when check_violation then null; end;
end $$;
select 'CATALOG TESTS PASSED' as result;
