-- 0008 — 3D asset library (pilot). Additive only: no existing table changes.
-- Rollback: supabase/rollback/0008_asset_library_down.sql
--
-- Separation of concerns (brief §1): brands, aliases, series, templates,
-- manifest assets (SKU candidates / generic templates / style options),
-- measured dimensions, typed ports, generated asset versions, licences and
-- QA results are separate tables. Nothing here can mark an asset approved
-- for fitment or electrical use without cited, verified evidence.
-- Units: product dimensions mm (AA-202); generated scene geometry metres.

create type asset_kind            as enum ('sku_candidate', 'generic_template', 'style_option');
create type asset_identity_status as enum ('candidate', 'verified', 'not_applicable');
create type asset_dimension_status as enum ('unknown', 'partial_unverified', 'verified');
create type asset_production_status as enum ('not_started', 'preview_generated', 'blocked', 'failed', 'approved');
create type asset_geometry_basis  as enum ('illustrative', 'measured');
create type asset_research_status as enum ('not_started', 'in_progress', 'sourced', 'blocked');
create type asset_qa_status       as enum ('pass', 'fail', 'blocked', 'not_applicable');

create table asset_brands (
  brand_id             text primary key check (brand_id ~ '^BR[0-9]{3}$'),
  name                 text not null unique,
  origin_country       text,
  eras                 text[],
  categories           text[] not null default '{}',
  priority             text,
  research_status      asset_research_status not null default 'not_started',
  official_catalog_url text,
  researched_at        timestamptz,
  check (research_status <> 'sourced' or (official_catalog_url is not null and researched_at is not null))
);

create table asset_brand_aliases (
  alias     text primary key,
  brand_id  text not null references asset_brands(brand_id) on delete cascade,
  reason    text not null,
  source_id text
);

-- A series is never a SKU (brief §1). There is deliberately no SKU column here.
create table asset_series (
  series_id       text primary key check (series_id ~ '^SER-[0-9]{4}$'),
  brand_id        text references asset_brands(brand_id),
  brand_name      text not null,
  series          text not null,
  category        text not null,
  reference_url   text,
  research_status asset_research_status not null default 'not_started'
);

create table asset_templates (
  template_id       text primary key,
  mesh_parts        text,
  materials         text,
  mounting_rule     text,
  anchor_candidates text,
  reference_views   text
);

create table asset_port_types (
  anchor_key          text primary key,
  port_family         text not null,
  domain              text not null,
  direction           text not null,
  polarity            text not null,
  validation_required text not null
);

-- AWG geometry is a nominal solid-round equivalent. Jacket OD and bend radius
-- stay null until a manufacturer value is recorded (QA Q07).
create table asset_wire_profiles (
  profile_id             text primary key,
  awg_number             smallint not null unique check (awg_number between 0 and 16),
  display_gauge          text not null,
  bare_equiv_diameter_mm numeric(8,4) not null check (bare_equiv_diameter_mm > 0),
  bare_equiv_area_mm2    numeric(9,4) not null check (bare_equiv_area_mm2 > 0),
  jacket_od_mm           numeric(7,2) check (jacket_od_mm > bare_equiv_diameter_mm),
  min_bend_radius_mm     numeric(7,1) check (min_bend_radius_mm > 0),
  jacket_source_url      text,
  material_options       text,
  note                   text,
  check (jacket_od_mm is null or jacket_source_url is not null)
);

create table asset_qa_gates (
  gate_id                text primary key check (gate_id ~ '^Q[0-9]{2}$'),
  area                   text not null,
  acceptance_requirement text not null,
  applies_to             text not null,
  severity               text not null check (severity in ('Block', 'Report'))
);

create table assets (
  asset_id             text primary key check (asset_id ~ '^AST-[0-9]{4}$'),
  source_sheet         text not null,
  source_id            text not null,
  category             text not null,
  label                text not null,
  asset_kind           asset_kind not null,
  brand_id             text references asset_brands(brand_id),
  model                text,
  nominal_class        text,
  eras                 text[],
  template_id          text not null references asset_templates(template_id),
  -- Overall product dimensions (mm). Nominal class is never copied here.
  width_mm             numeric(8,2) check (width_mm > 0),
  height_mm            numeric(8,2) check (height_mm > 0),
  depth_mm             numeric(8,2) check (depth_mm > 0),
  mount_depth_mm       numeric(8,2) check (mount_depth_mm > 0),
  cutout_mm            numeric(8,2) check (cutout_mm > 0),
  dimension_status     asset_dimension_status not null default 'unknown',
  dimension_source_url text,
  dimension_verified_at timestamptz,
  identity_status      asset_identity_status not null,
  identity_source_url  text,
  identity_verified_at timestamptz,
  reference_url        text,
  priority             text check (priority in ('P1', 'P2')),
  production_status    asset_production_status not null default 'not_started',
  fitment_approved     boolean not null default false,
  electrical_approved  boolean not null default false,
  updated_at           timestamptz not null default now(),
  -- The production workbook reuses EXT-PRO-01..03 for both a Protection and a
  -- Processor row, so category is part of the natural key (see import_report.json).
  unique (source_sheet, source_id, category),
  -- Only SKU candidates carry a brand/model identity.
  constraint assets_generic_has_no_identity check (asset_kind = 'sku_candidate' or (brand_id is null and model is null and identity_status = 'not_applicable')),
  constraint assets_sku_has_identity_state check (asset_kind <> 'sku_candidate' or identity_status in ('candidate', 'verified')),
  -- Q01: a verified identity cites its source.
  constraint assets_identity_verified_cited check (identity_status <> 'verified' or (identity_source_url is not null and identity_verified_at is not null)),
  -- Q02: verified dimensions are complete and cited.
  constraint assets_dims_verified_cited check (dimension_status <> 'verified' or (width_mm is not null and height_mm is not null and depth_mm is not null
                                               and dimension_source_url is not null and dimension_verified_at is not null)),
  -- Fitment approval needs verified dimensions; SKUs also need verified identity. Style options never get fitment.
  constraint assets_fitment_gate check (not fitment_approved or (dimension_status = 'verified' and asset_kind <> 'style_option'
                                        and (asset_kind <> 'sku_candidate' or identity_status = 'verified'))),
  -- Electrical approval is separate from visual/fitment state and needs a verified SKU (Q08).
  constraint assets_electrical_gate check (not electrical_approved or (asset_kind = 'sku_candidate' and identity_status = 'verified')),
  constraint assets_approved_status check (production_status <> 'approved' or fitment_approved)
);
create index on assets (category, asset_kind);
create index on assets (brand_id) where brand_id is not null;
create index on assets using gin (eras);
create trigger assets_updated_at before update on assets for each row execute function public.set_updated_at();

create table asset_versions (
  id               uuid primary key default gen_random_uuid(),
  asset_id         text not null references assets(asset_id) on delete cascade,
  version          integer not null check (version > 0),
  lod              smallint not null default 0 check (lod between 0 and 3),
  -- Validated storage path: no traversal, fixed prefix, one GLB per asset/lod.
  glb_path         text not null check (glb_path ~ '^assets/library/[a-z0-9-]+/AST-[0-9]{4}(_lod[1-3])?\.glb$'),
  sha256           text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  bytes            integer not null check (bytes > 0),
  bbox_m           jsonb not null check (jsonb_typeof(bbox_m) = 'object'),
  geometry_basis   asset_geometry_basis not null default 'illustrative',
  preview_only     boolean not null default true,
  generator        text not null,
  generated_at     timestamptz not null default now(),
  unique (asset_id, version, lod),
  -- Q11: only measured geometry may drop the preview flag.
  constraint asset_versions_preview_gate check (preview_only or geometry_basis = 'measured')
);

create table asset_ports (
  asset_version_id uuid not null references asset_versions(id) on delete cascade,
  anchor_name      text not null check (anchor_name ~ '^ANCHOR_[A-Za-z0-9_]+$'),
  anchor_key       text not null,
  domain           text not null,
  direction        text not null check (direction in ('input', 'output', 'bidirectional', 'return', 'logical', 'attachment', 'endpoint')),
  polarity         text not null check (polarity in ('positive', 'negative', 'signal', 'none')),
  channel          text,
  max_connections  smallint not null check (max_connections between 1 and 16),
  position_m       jsonb not null,
  normal           jsonb not null,
  primary key (asset_version_id, anchor_name)
);

-- Q05/Q06: every texture, decal or mesh source is recorded with its rights.
create table asset_license_register (
  id                     uuid primary key default gen_random_uuid(),
  asset_id               text not null references assets(asset_id) on delete cascade,
  item                   text not null,
  author                 text not null,
  license                text not null,
  source_url             text,
  redistribution_allowed boolean not null,
  recorded_at            timestamptz not null default now(),
  unique (asset_id, item)
);

create table asset_qa_results (
  asset_version_id uuid not null references asset_versions(id) on delete cascade,
  gate_id          text not null references asset_qa_gates(gate_id),
  status           asset_qa_status not null,
  evidence         text not null,
  checked_at       timestamptz not null default now(),
  primary key (asset_version_id, gate_id)
);

-- Production can only be 'approved' when no blocking gate is failing/blocked
-- on the latest version. Enforced in a trigger because it spans tables.
create or replace function public.assets_guard_approval() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.production_status = 'approved' and exists (
      select 1 from public.asset_versions v
        join public.asset_qa_results r on r.asset_version_id = v.id
        join public.asset_qa_gates g on g.gate_id = r.gate_id
       where v.asset_id = new.asset_id and g.severity = 'Block' and r.status in ('fail', 'blocked')) then
    raise exception 'asset % has failing or blocked QA gates', new.asset_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger assets_guard_approval before insert or update on assets for each row execute function public.assets_guard_approval();

-- ---------------------------------------------------------------------------
-- RLS: the reference library is public-read; writes go through the service
-- role only (no insert/update/delete policies exist). Private bench layouts
-- live in public.builds, which already has owner-only RLS (0005).
-- ---------------------------------------------------------------------------
alter table asset_brands           enable row level security;
alter table asset_brand_aliases    enable row level security;
alter table asset_series           enable row level security;
alter table asset_templates        enable row level security;
alter table asset_port_types       enable row level security;
alter table asset_wire_profiles    enable row level security;
alter table asset_qa_gates         enable row level security;
alter table assets                 enable row level security;
alter table asset_versions         enable row level security;
alter table asset_ports            enable row level security;
alter table asset_license_register enable row level security;
alter table asset_qa_results       enable row level security;

create policy "public read asset brands"   on asset_brands           for select to anon, authenticated using (true);
create policy "public read brand aliases"  on asset_brand_aliases    for select to anon, authenticated using (true);
create policy "public read asset series"   on asset_series           for select to anon, authenticated using (true);
create policy "public read templates"      on asset_templates        for select to anon, authenticated using (true);
create policy "public read port types"     on asset_port_types       for select to anon, authenticated using (true);
create policy "public read wire profiles"  on asset_wire_profiles    for select to anon, authenticated using (true);
create policy "public read qa gates"       on asset_qa_gates         for select to anon, authenticated using (true);
create policy "public read assets"         on assets                 for select to anon, authenticated using (true);
-- A generated file is only listed publicly when every recorded source permits redistribution.
create policy "public read licensed versions" on asset_versions for select to anon, authenticated using (
  exists (select 1 from public.asset_license_register l where l.asset_id = asset_versions.asset_id)
  and not exists (select 1 from public.asset_license_register l where l.asset_id = asset_versions.asset_id and not l.redistribution_allowed));
create policy "public read ports"          on asset_ports            for select to anon, authenticated using (
  exists (select 1 from public.asset_versions v where v.id = asset_ports.asset_version_id));
create policy "public read licence register" on asset_license_register for select to anon, authenticated using (true);
create policy "public read qa results"     on asset_qa_results       for select to anon, authenticated using (true);
