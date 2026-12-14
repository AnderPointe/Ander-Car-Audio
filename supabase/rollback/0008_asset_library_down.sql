-- Rollback for 0008_asset_library.sql. Kept outside supabase/migrations so
-- the CLI never runs it automatically. Drops only objects 0008 created.
begin;
drop trigger if exists assets_guard_approval on public.assets;
drop function if exists public.assets_guard_approval();
drop table if exists public.asset_qa_results;
drop table if exists public.asset_ports;
drop table if exists public.asset_versions;   -- its read policy depends on the licence register
drop table if exists public.asset_license_register;
drop table if exists public.assets;
drop table if exists public.asset_qa_gates;
drop table if exists public.asset_wire_profiles;
drop table if exists public.asset_port_types;
drop table if exists public.asset_templates;
drop table if exists public.asset_series;
drop table if exists public.asset_brand_aliases;
drop table if exists public.asset_brands;
drop type if exists asset_qa_status;
drop type if exists asset_research_status;
drop type if exists asset_geometry_basis;
drop type if exists asset_production_status;
drop type if exists asset_dimension_status;
drop type if exists asset_identity_status;
drop type if exists asset_kind;
commit;
