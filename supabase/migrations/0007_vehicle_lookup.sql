-- Year → Make → Model → Trim lookup for the vehicle selector. Read-only,
-- security invoker (vehicles is already publicly readable via RLS), and
-- distinct server-side so the browser never downloads the whole table.
create or replace function public.vehicle_years()
returns setof smallint language sql stable security invoker set search_path = '' as $$
  select distinct v.year from public.vehicles v order by v.year desc
$$;

create or replace function public.vehicle_makes(p_year smallint)
returns setof text language sql stable security invoker set search_path = '' as $$
  select distinct v.make from public.vehicles v where v.year = p_year order by v.make
$$;

create or replace function public.vehicle_models(p_year smallint, p_make text)
returns setof text language sql stable security invoker set search_path = '' as $$
  select distinct v.model from public.vehicles v where v.year = p_year and lower(v.make) = lower(p_make) order by v.model
$$;

grant execute on function public.vehicle_years() to anon, authenticated;
grant execute on function public.vehicle_makes(smallint) to anon, authenticated;
grant execute on function public.vehicle_models(smallint, text) to anon, authenticated;

create index if not exists vehicles_year_make_idx on public.vehicles (year, lower(make));
