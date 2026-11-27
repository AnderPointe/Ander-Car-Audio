-- AnderAudio Studio — initial schema
-- Enums mirror src/engine/types.ts. Keep them in sync.
-- Units (AA-202): all *_json dimensions are millimetres; volumes litres.

create schema if not exists extensions;
create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type verification_status as enum ('verified_scan', 'manufacturer_spec', 'user_measured', 'estimated');
create type frame_type          as enum ('body_on_frame', 'unibody');
create type ground_zone         as enum ('engine_bay', 'cargo', 'cabin');
create type component_category  as enum ('subwoofer', 'amp_mono', 'amp_multi', 'speaker', 'dsp', 'head_unit', 'battery', 'alternator', 'wiring');
create type component_tier      as enum ('budget', 'mid_sql', 'sq');
create type battery_chemistry   as enum ('flooded', 'AGM', 'LiFePO4', 'LTO');
create type build_goal          as enum ('oem_plus', 'daily_groundpounder', 'sq');
create type kb_category         as enum ('12v_electrical', 'enclosures', 'fiberglass', 'dsp_tuning');

-- ---------------------------------------------------------------------------
-- vehicles
-- ---------------------------------------------------------------------------
create table vehicles (
  id                    uuid primary key default gen_random_uuid(),
  year                  smallint not null check (year between 1950 and 2100),
  make                  text not null,
  model                 text not null,
  trim                  text,
  frame_type            frame_type not null,
  stock_alt_amps        integer check (stock_alt_amps > 0),
  rvc_system            boolean not null default false,
  -- { width, height, depth } in mm (null until measured), plus named sub-zones
  cargo_dimensions_json jsonb not null default '{}'::jsonb,
  glb_model_url         text,
  verification_status   verification_status not null default 'estimated',
  created_at            timestamptz not null default now(),
  unique (year, make, model, trim)
);

-- ---------------------------------------------------------------------------
-- vehicle_ground_points
-- ---------------------------------------------------------------------------
create table vehicle_ground_points (
  id                        uuid primary key default gen_random_uuid(),
  vehicle_id                uuid not null references vehicles(id) on delete cascade,
  zone                      ground_zone not null,
  location_name             text not null,
  bolt_thread               text,          -- e.g. 'M10x1.5'
  socket_size               text,          -- e.g. '15mm'
  lug_size                  text,          -- e.g. '3/8"'
  rvc_sensor_loop_required  boolean not null default false,
  anchor_node_name          text,          -- GLB node, e.g. 'ANCHOR_GROUND_BOLT_1'
  prep_notes                text,
  verification_status       verification_status not null default 'estimated'
);
create index on vehicle_ground_points (vehicle_id);

-- ---------------------------------------------------------------------------
-- components
-- ---------------------------------------------------------------------------
create table components (
  id               uuid primary key default gen_random_uuid(),
  category         component_category not null,
  brand            text not null,
  model            text not null,
  tier             component_tier,
  street_price     numeric(10,2) check (street_price >= 0),
  rms_watts        integer check (rms_watts >= 0),
  -- per-coil ohms for subs/speakers; minimum stable ohms for amps
  impedance_ohms   numeric(5,2),
  -- subs: 1/2/4 voice coils; null otherwise
  coil_count       smallint check (coil_count in (1, 2, 4)),
  -- amps: { "1": 3000, "2": 1800, "4": 1000 } — feeds impedance.ampPowerAt()
  amp_ratings_json jsonb,
  efficiency_pct   numeric(5,2) check (efficiency_pct > 0 and efficiency_pct <= 100),
  -- width, height, depth, cutout_dia, mount_depth (mm), displacement_l (litres)
  dimensions_json  jsonb not null default '{}'::jsonb,
  weight_kg        numeric(7,2) check (weight_kg >= 0),
  -- [{ name: 'ANCHOR_*', position_mm: [x,y,z], thread }]
  mounting_points_json jsonb not null default '[]'::jsonb,
  image_url        text,
  chemistry        battery_chemistry,
  amp_hours        numeric(7,1),
  alt_idle_amps    integer,                 -- alternators: hot-idle output
  glb_url          text,
  affiliate_url    text,
  spec_source_url  text,                    -- where the spec was verified
  last_verified_at timestamptz,
  verification_status verification_status not null default 'estimated',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  unique (brand, model),
  check (category <> 'battery' or chemistry is not null),
  -- A record may only claim to be verified if it cites where.
  constraint components_verified_requires_source check (verification_status not in ('verified_scan', 'manufacturer_spec')
         or (spec_source_url is not null and last_verified_at is not null))
);
create index on components (category, tier, street_price);
create index on components (category, rms_watts);

-- ---------------------------------------------------------------------------
-- builds
-- ---------------------------------------------------------------------------
create table builds (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null references auth.users(id) on delete cascade,
  vehicle_id               uuid references vehicles(id),
  title                    text not null,
  target_budget            numeric(10,2),
  build_goal               build_goal,
  selected_components_json jsonb not null default '[]'::jsonb,
  enclosure_params_json    jsonb not null default '{}'::jsonb,
  electrical_summary_json  jsonb not null default '{}'::jsonb,
  is_public                boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index on builds (user_id);
create index on builds (is_public) where is_public;

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger builds_updated_at before update on builds
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- knowledge_articles
-- ---------------------------------------------------------------------------
create table knowledge_articles (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique,
  category              kb_category not null,
  title                 text not null,
  content_mdx           text not null,
  trigger_tags          text[] not null default '{}',   -- matches EngineWarning.tags
  verified_sources_json jsonb not null default '[]'::jsonb,
  embedding             extensions.vector(1536),
  published             boolean not null default false,
  updated_at            timestamptz not null default now()
);
create index on knowledge_articles using gin (trigger_tags);
create index on knowledge_articles using hnsw (embedding extensions.vector_cosine_ops);

-- Semantic search for /api/rag-search
-- SECURITY INVOKER (default): RLS still applies to the caller.
create or replace function public.match_articles(query_embedding extensions.vector(1536), match_count int default 5)
returns table (id uuid, slug text, title text, similarity float)
language sql stable set search_path = '' as $$
  select a.id, a.slug, a.title, 1 - (a.embedding operator(extensions.<=>) query_embedding) as similarity
  from public.knowledge_articles a
  where a.published and a.embedding is not null
  order by a.embedding operator(extensions.<=>) query_embedding
  limit least(match_count, 20);
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table vehicles              enable row level security;
alter table vehicle_ground_points enable row level security;
alter table components            enable row level security;
alter table builds                enable row level security;
alter table knowledge_articles    enable row level security;

-- Catalog tables: public read, writes via service role only.
create policy "public read vehicles"      on vehicles              for select using (true);
create policy "public read ground points" on vehicle_ground_points for select using (true);
create policy "public read components"    on components            for select using (is_active);
create policy "public read articles"      on knowledge_articles    for select using (published);

-- Builds: owner has full access; anyone can read public builds.
create policy "owner all builds"   on builds for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "read public builds" on builds for select using (is_public);
