# AnderAudio Studio — MVP tracker

## Sprint 2 — Engineering Workbench
- [x] Audit Sprint 1 source and reproduce 26 tests (clean extract of sprint1 zip: 26/26, tsc clean)
- [x] Verify database migration and RLS (scratch Postgres 16 + pgvector; leak test fails when RLS is off)
- [x] Global studio shell and seven-section navigation (2A)
- [x] Zustand build store (inputs + revision; results derived, never stored)
- [x] Persistent live system HUD (64 px) with warning navigation
- [x] Seed 20 components (Sprint 2B) — 12 manufacturer-verified, 8 retailer-listed; see docs/engineering-audit-sprint2b.md
- [x] Vehicle & Fitment
- [x] Enclosure & CAD Designer (box-level; Replicad/STEP in Sprint 3)
- [x] Electrical & Big 3 Simulator
- [x] Validate panel cut lists and electrical results (geometry ↔ cut-list invariants, regression tests)
- [ ] Authenticated save and restore — waits on Supabase project + auth
- [ ] CI and protected staging deployment — waits on repo/Vercel approval

## Sprint 2B — Component Intelligence & Engineering Refinement
- [x] Preserve 62 unit tests and 26 browser checks
- [x] Ford sensor matrix (advisory warning / routing valid / bypass critical / ground unverified / ground undersized critical)
- [x] Wire profiles: Car Audio Standard + Advanced Engineering on a cited ampacity table
- [x] 20 exact SKUs with source manifest, conflicts and missing fields
- [x] Readiness axes + recommendation gate (3/20 recommendable); SMART 3 and SALT-200.4 conflicts re-checked
- [ ] Reconcile the 9 unresolved manufacturer self-contradictions (contact Sundown, Taramps, D4S, DS18, Hertz, AudioControl, Mechman)
- [ ] Re-read the 8 retailer-listed records on manufacturer pages (AudioControl, Hertz, Limitless, Mechman, Brand X, Sky High 4 & 2/0, SMD)
- [x] CSV ↔ schema validation; duplicate and invalid rejection (app + DB)
- [x] Component selection, HUD cost, BOM, dimensional proxies
- [ ] Authenticated persistence (blocked: Supabase project approval)
- [ ] Protected staging deploy (blocked: repo + Vercel approval)

## Release stabilization (2026-11-28) — Option A
- [x] PR #7/#8 review: no open comments; fixes for duplicate ids + https-only links
- [x] CI on stacked PRs + audit gate; vitest 5; npm audit 0
- [x] Rack findings register; acceptance checklist + integration sequence (docs/release)
- [ ] Owner gates A1–A7 (docs/release/acceptance-checklist.md)
- [ ] Integration C1–C5 after the gates
- [ ] Optional perf: load supabase-js lazily (it ships on every route even when cloud is off)

## Release close-out (2026-11-27)
- [x] Vercel: production builds skipped; protected staging alias
- [x] Incident write-up for PR #3 production promotion
- [x] vPIC snapshot import pinned by SHA-256 with row re-validation
- [x] Garage FPS / p95 readout for hardware acceptance
- [ ] Owner: branch protection on main + staging (verify required, PRs, no bypass)
- [ ] Owner: v0.2.2 tag at c6cbb59 (agent cannot create tags here)
- [ ] Owner: Supabase Auth URL configuration (staging alias + localhost, /auth/confirm only)
- [ ] Owner: authenticated staging acceptance (16-item checklist) incl. second-account isolation
- [ ] Owner: FPS on desktop + mobile reference hardware via the garage readout
- [ ] Owner: vPIC dry run → review → hash-pinned import
- [x] Sprint 3B rack designer implemented on feat/sprint-3b-amp-rack (owner authorised parallel development; merge to staging waits on the gates above)
- [x] Sprint 3B hardening: standalone fit, hole validation, structural support, cable clearances (PR #7, still draft)
- [x] Sprint 3C slice 1: master BOM, shopping list, consumables, fabrication materials, budget/status, CSV, export availability (stacked on 3B)
- [ ] Sprint 3C slice 2: PDF engineering build packet (vehicle, specs, engineering results, warnings, drawings), installation/wiring diagrams
- [ ] Sprint 3C slice 3: secure revocable read-only share links (DB tokens, RLS, no account data exposed)
- [ ] STEP/STL: only once a validated solid-geometry path exists (CAD kernel in a worker)
- [ ] Sprint 3B follow-ups: drag in the 3D view, per-part 3D terminal markers, rack cut-sheet nesting with the enclosure panels, published hole patterns as catalog fields

## Vehicle reference data (NHTSA vPIC)
- [x] Seed script + migration 0006 + mapping tests (branch feat/vehicle-seed-vpic)
- [ ] Apply 0006 (after 0005) and run the dry run, then `--write`, from the owner's machine with the service-role key
- [ ] Wire DB vehicles into the 3D Garage selector (currently reads static presets)

## 3D asset library (brief: Claude_Ander_3D_Asset_Implementation_Prompt.md)
- [x] Import both workbooks idempotently (661 rows, aliases, collisions reported) — `data/asset-library/`
- [x] Migration 0008 + rollback + DB tests (scratch Postgres) — staging review only, not applied to any Supabase project
- [x] Pilot: 50 generic preview GLBs (LOD0/LOD1), typed anchors, thumbnails, `/assets` viewer
- [x] Connection rules + bench reducer (snap, route, undo/redo) with tests
- [ ] Owner: confirm licence for generated assets (registered as AnderPointe-owned, redistribution allowed)
- [ ] Owner: choose forward axis for assets (repo −Z, brief +Z) — pilot uses −Z
- [ ] Brand research for 113 brands (official catalogs, manuals, archived catalogs; provenance + date)
- [ ] Dimensions from manufacturer drawings → re-cut geometry, clear Q02/Q03 per asset
- [ ] SKU identity verification for 82 candidates (Q01) before any SKU mesh
- [ ] Bench drag-and-drop UI + save layouts in `builds.project_json`
- [ ] Move GLBs to Supabase Storage with signed URLs (needs project approval)
- [ ] Batches 2+: remaining 445 generic rows (Lighting 103, Integration 14, …)

## Sprint 3 — Visualization & Fabrication (not started — waits on 2B gates)
- [ ] Expedition MAX vehicle model · 3D garage & camera zones · rack placement · collisions
- [ ] PBR materials & lighting · BOM · PDF packet · DXF + STEP · read-only sharing · perf verification

## Sprint 4 — Intelligent Configuration
- [ ] Deterministic pairing · AI explanations · budget allocation · brand swapping
- [ ] Knowledge base · semantic search · warnings → guides · compatibility & security gates

## Dashboard (feat/dashboard — draft PR, awaiting owner review)
- [x] Dashboard route, cards mapped to canonical state, light/dark themes, showroom vehicle card
- [x] Unit tests (207 total) and dashboard browser checks (58) with visual baselines; review corrections applied; full suite logs retained
- [ ] Owner review of the draft PR; merge only after PRs #9 and #10 land on staging
- [ ] Brand selection (22 manufacturers; exclusive / preferred / unrestricted; never overrides safety) — needs manufacturer verification research first
- [ ] Owner: run `tests/browser/fps_probe.py` on a desktop GPU and a phone-class device (60 / 30 targets)
- [ ] Brand selection: owner to re-send the list of 22 manufacturers (lost from context), then verify each before implementing

## Sprint 3C.3 — Manufacturer intelligence
- [x] Add proposed 61-brand directory, evidence validation, filter helpers and canonical project schema/store integration.
- [x] Add manufacturer workspace, shared selectors, separate advisory diagnostics and regression test source.
- [ ] Independently audit individual manufacturer identity and category sources; no synthetic audit dates.
- [ ] Verify CI, complete browser suites, screenshots, authenticated cloud round trips and real GPU tests.
- [ ] Review direct workspace navigation, model-series evidence and field-level product provenance adoption before merge.

## Sprint 3C.3 — Browser CI recovery
- [x] Staging recovery PR #16, post-merge verify 227/227 and audit 0 (48913340919).
- [ ] Validate browser-regression workflow, at least 178 legacy checks plus manufacturer/responsive checks, review screenshots and retain existing baselines.
- [ ] Owner enables browser-regression required check after validation; complete manufacturer, signed-in and hardware acceptance.

## Browser CI acceptance (fix/browser-ci-acceptance, draft PR)
- [x] Diagnose run 48914164886: sprint2a's intended 404 counted as an error; dashboard visual diffs (tablet = real header regression; light/dark/mobile = renderer)
- [x] Fix the header regression and the sprint2a console filter; harden run_ci.py (25 runner tests)
- [x] Exact-URL 404 allowance (+7 tests, negative control); deterministic visual environment; review-image hashes in report.json
- [x] Mobile/tablet nav reachability: keyboard focus scrolls into view, focus ring, 22 checks (touch/wheel/keyboard/tap, both themes)
- [ ] Owner: review the CI `visual-review/` images (baseline/current/diff) and authorize replacing the dashboard baselines with CI-rendered ones (mobile also changes on purpose: header is 2 rows instead of 4)
- [ ] Owner: add `browser-regression` to ruleset 29294875 only after it passes on staging
- [ ] Diagnose the intermittent sprint3a/3b `page.screenshot` 30 s timeout on CI software rendering (run 48987696476 attempt 1; passed on rerun)
- [ ] Upgrade GitHub Actions off Node 20 runtimes. Versions not verified from this session; pin reviewed SHAs.
- [ ] Hardware FPS (fps_probe.py on a GPU), signed-in cloud sync and cross-account RLS acceptance remain separate gates
