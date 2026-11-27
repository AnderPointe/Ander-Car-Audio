-- Sprint 2B: component intelligence columns, provenance and integrity rules.
alter table components
  add column catalog_id           text,
  add column sku                  text,
  add column unit                 text not null default 'each' check (unit in ('each', 'pair', 'foot', 'package')),
  add column price_retailer       text,
  add column price_source_url     text check (price_source_url is null or price_source_url like 'https://%'),
  add column price_evidence       text check (price_evidence in ('page_fetched', 'search_snippet')),
  add column price_verified_at    date,
  add column availability         text,
  add column min_rated_ohms       numeric(5,2) check (min_rated_ohms > 0),
  add column channels             smallint check (channels between 1 and 16),
  add column operating_voltage_min numeric(4,1),
  add column operating_voltage_max numeric(4,1),
  add column fuse_rating_a        integer check (fuse_rating_a > 0),
  add column max_current_a        numeric(7,1) check (max_current_a > 0),
  add column terminal_max_awg     text,
  add column alt_rated_amps       integer check (alt_rated_amps > 0),
  add column wire_awg             text,
  add column ts_params_json       jsonb,
  add column spec_source_type     text check (spec_source_type in ('manufacturer', 'authorized_retailer', 'retailer')),
  add column spec_evidence        text check (spec_evidence in ('page_fetched', 'search_snippet')),
  add column missing_fields       text[] not null default '{}',
  add column conflicts            text[] not null default '{}',
  add column geometry_accuracy    text not null default 'none' check (geometry_accuracy in ('none', 'dimensional_proxy', 'manufacturer_model', 'verified_scan'));

alter table components add constraint components_catalog_id_key unique (catalog_id);
create unique index components_brand_sku_key on components (lower(brand), lower(sku)) where sku is not null;
create unique index components_brand_model_ci_key on components (lower(brand), lower(model));

alter table components add constraint components_voltage_range
  check (operating_voltage_min is null or operating_voltage_max is null or operating_voltage_min < operating_voltage_max);

-- A price may only be "verified" if it was read on an opened page.
alter table components add constraint components_price_verified_requires_page
  check (price_verified_at is null or price_evidence = 'page_fetched');

-- Strengthen the verification rule: manufacturer_spec requires a manufacturer page that was actually read.
alter table components drop constraint components_verified_requires_source;
alter table components add constraint components_verified_requires_source check (
  verification_status not in ('verified_scan', 'manufacturer_spec')
  or (spec_source_url is not null and last_verified_at is not null
      and (verification_status = 'verified_scan' or (spec_source_type = 'manufacturer' and spec_evidence = 'page_fetched')))
);

-- Subwoofer geometry sanity.
alter table components add constraint components_sub_cutout_lt_od check (
  category <> 'subwoofer'
  or (dimensions_json ->> 'cutout_dia_mm') is null or (dimensions_json ->> 'outside_dia_mm') is null
  or (dimensions_json ->> 'cutout_dia_mm')::numeric < (dimensions_json ->> 'outside_dia_mm')::numeric
);
