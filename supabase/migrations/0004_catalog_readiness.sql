-- Sprint 2B review: identity / price / CAD readiness and the auto-recommendation gate.
alter table components
  add column identity_status text not null default 'model_only' check (identity_status in ('verified', 'retailer_sku', 'model_only')),
  add column price_status    text not null default 'missing'    check (price_status in ('verified', 'observed', 'missing')),
  add column cad_status      text not null default 'not_ready'  check (cad_status in ('ready', 'not_ready', 'not_applicable')),
  add column recommendable   boolean not null default false,
  add column recommendation_blockers text[] not null default '{}';

-- The AI pairer may only ever see parts that pass this gate.
alter table components add constraint components_recommendable_gate check (
  not recommendable or (
    verification_status = 'manufacturer_spec' and sku is not null and street_price is not null
    and cad_status <> 'not_ready' and cardinality(recommendation_blockers) = 0
  )
);
create index components_recommendable_idx on components (category) where recommendable and is_active;
