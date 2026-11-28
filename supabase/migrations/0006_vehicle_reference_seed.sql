-- Vehicle reference rows from NHTSA vPIC (scripts/seed-vehicles-vpic.ts).
-- vPIC confirms a year/make/model exists; it does not publish frame type or
-- battery-monitor (RVC) equipment. Those must be able to stay unknown (NULL)
-- instead of being guessed or defaulted to "no".
alter table public.vehicles alter column frame_type drop not null;
alter table public.vehicles alter column rvc_system drop not null;
alter table public.vehicles alter column rvc_system drop default;

alter table public.vehicles
  add column body_class   text check (char_length(body_class) <= 40),
  -- Visual 3D Garage class shell only; never a specification.
  add column shell_preset text check (shell_preset in ('full_size_suv', 'mid_size_crossover', 'crew_cab_truck', 'sedan', 'coupe')),
  add column source       text not null default 'manual' check (source in ('manual', 'nhtsa_vpic'));

-- Imported rows can never claim more than "estimated" and never carry measurements.
alter table public.vehicles add constraint vehicles_vpic_estimated check (
  source <> 'nhtsa_vpic' or (verification_status = 'estimated' and cargo_dimensions_json = '{}'::jsonb and stock_alt_amps is null));

-- One untrimmed reference row per year/make/model (case-insensitive). Trimmed
-- records such as the 2018 Expedition MAX Platinum keep the existing
-- unique (year, make, model, trim) key and are never touched by the seed.
create unique index vehicles_untrimmed_ymm_uniq on public.vehicles (year, lower(make), lower(model)) where trim is null;
create index vehicles_shell_preset_idx on public.vehicles (shell_preset);
