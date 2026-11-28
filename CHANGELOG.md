# Changelog

## Unreleased — vehicle reference seed (NHTSA vPIC)
- `scripts/seed-vehicles-vpic.ts`: dry run by default (writes `tmp/vpic-vehicles.json`); `--write` inserts new rows. Skips any year/make/model already in the table under any trim, so existing records like the 2018 Expedition MAX Platinum are never shadowed.
- Migration 0006: `frame_type` and `rvc_system` may be NULL (unknown). Adds `body_class`, `shell_preset` (visual only) and `source`. Imported rows must stay `estimated` with no measurements. Adds a case-insensitive unique index for untrimmed rows.
- Mapping rules unit-tested (6 tests): exact-name class matching, commercial chassis and vans skipped, no guessed specs.

## v0.2.2 — Sprint 2B-R2 baseline (2026-11-27)
- Imported canonical Sprint 2B-R2 workspace as the repository baseline.
- 20-SKU catalog with separate identity / specs / price / CAD readiness axes; 3 SKUs recommendable.
- Wire profiles (Car Audio Standard, Advanced Engineering), ABYC ampacity with engine-bay derate.
- Ford BMS sensor routing matrix, grounding validation, BOM/cost, catalog proxies.
- Migration 0005: cloud build storage, `save_build` optimistic-revision RPC, per-operation RLS.
- CI: typecheck, unit tests, production build on `main` / `staging`.
