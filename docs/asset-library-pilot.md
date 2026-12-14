# 3D asset library — pilot batch

Status: **pilot, preview-only, staging review.** Nothing here is verified product geometry, fitment data or electrical approval.

Inputs: `Ander_Automotive_Customization_Catalog_1990-2026_v2_Mockup_Expanded.xlsx` and `Ander_3D_Asset_Production_1990-2026.xlsx` (hashes in `data/asset-library/import_report.json`). Coverage: [`asset-library-coverage.md`](asset-library-coverage.md).

## What is in this branch

| Area | Files | Notes |
|---|---|---|
| Import | `scripts/asset-library/extract_workbooks.py` → `data/asset-library/*.json` | Idempotent (byte-identical re-runs), source IDs kept, blanks stay null, 8 brand aliases folded, SKUs stay `candidate`, series never become SKUs. Cell text is data only. |
| Schema | `supabase/migrations/0008_asset_library.sql`, rollback in `supabase/rollback/` | Separate tables for brands, aliases, series, templates, port types, wire profiles, QA gates, assets, versions, ports, licences, QA results. Additive; RLS public-read, service-role write. |
| Seed | `supabase/asset-library-import.sql` (generated) | Upserts keyed on source IDs; safe to run twice. Never sets verification or approval fields. |
| Geometry | `src/assets/templates.ts`, `glb.ts`, `materials.ts`, `pilot.ts`, `scripts/asset-library/generate.ts` | 13 parametric template families, 50 assets × LOD0/LOD1 = 100 GLBs in `public/assets/library/`. Deterministic output. |
| Interaction model | `src/assets/ports.ts`, `bench.ts`, `awg.ts` | Typed anchors, join rules, power/signal graph validation, placement/snap/rotate, cable length + bend check, undo/redo. |
| Viewer | `/assets` (`src/app/assets`, `src/components/assets`) | Filters (category, kind, era, production), lazy GLB viewer, anchor markers, LOD1 on phones, preview banner, QA gate summary. |
| Tests | `src/assets/__tests__/assets.test.ts` (74), `supabase/tests/asset_library_test.sql` + `run_db_tests.sh`, `tests/browser/asset_library_checks.py` (10) | See "Verification" below. |

## Conventions (and one deliberate deviation from the brief)

- **Units:** builders work in millimetres; `writeGlb` is the only place that multiplies by 0.001 (Q03). Scene unit metres, +Y up.
- **Forward axis: −Z, not +Z.** The brief asks for "+Z front"; this repo's hard rule (AGENTS.md, `src/engine/units.ts`) is *forward −Z*, and the Garage, rig and enclosure code all depend on it. Assets follow the repo so they drop into the Garage without a flip. Every GLB records `front: "-Z"` in its root extras. Switching would be a one-line rotation in `writeGlb` if you want +Z instead.
- **Origins** are on the documented mount plane per family (baffle plane for drivers, foot plane for amps, dash-opening plane for radios, tray plane for batteries, end A exit for cables) and written to each GLB's `origin` extra.
- **Dimensions:** every envelope in `templates.ts` is an illustrative proportion for a nominal class. They are never written to `assets.width_mm` etc. and every version row and GLB is `preview_only = true`, `geometry_basis = illustrative`. The DB refuses to clear that flag for illustrative geometry.
- **Nominal vs overall:** nominal class (e.g. `12`, `6x9`, DIN 180 × 50 from Radio_Types) is stored apart from overall size, cutout and mount depth, which are all null.
- **Wiring:** AWG geometry is the ASTM B258 solid-round equivalent and matches the workbook to 6 dp. Jacket OD and bend radius stay null; cables are drawn with a labelled preview jacket. Ampacity and fuse ratings are never inferred from gauge.
- **Wireless** is a logical `bt_tx ↔ bt_rx` link; any attempt to mate a cable end with a Bluetooth anchor is rejected.
- **Hardware templates** (ring terminal, battery terminal) expose only `mount` anchors, as the Templates sheet says ("no assumed electrical ports").
- **Licences:** generated geometry and materials have no third-party input and no decals; registered as AnderPointe-owned with redistribution allowed. *Owner to confirm.* A version is hidden from public reads as soon as any licence row for it forbids redistribution.

## Verification (this branch, staging only)

| Check | Result |
|---|---|
| `npm run verify` (typecheck, 212 unit tests, production build) | pass |
| Asset unit tests | 74 / 74 |
| DB: migrations 0001–0008 on scratch Postgres 16, catalog suite, double import, asset suite, RLS suite, rollback → clean → re-apply → asset suite | pass |
| Browser: asset library (desktop + 390 px phone) | 10 / 10, no console errors, phone loads LOD1, ~1.7 s to first render (software GL) |
| Browser regression: Sprint 2A / 2B / 3A | 26 / 16 / 32 pass |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Lint | **no lint script exists in this repo** — not run |

Not verified here: real-GPU frame rates (CI uses SwiftShader), Supabase Storage bucket policies and signed URLs (GLBs ship from `public/` in the pilot), auth flows on a live project.

## QA gate status for all 50 pilot assets

Q01 n/a (generic) · **Q02 blocked** · **Q03 blocked** · Q04 pass · Q05 pass · Q06 pass (owner to confirm) · Q07 blocked (cables) · Q08 not approved · Q09 blocked (enclosures) · Q11 pass · Q12 pass on SwiftShader only · Q13 pass locally · Q14 pass (no lint) · Q15 reported.

Because Q02/Q03 are blocked, the DB trigger refuses `production_status = 'approved'` for every pilot asset.

## Blockers and next batches

1. **Dimensions (Q02/Q03):** no manifest row has any measurement. Each asset needs a manufacturer drawing or manual with dimensions before its geometry can be re-cut and approved.
2. **SKU identity (Q01):** 82 SKU candidates are imported but not modelled. They need manufacturer pages or manuals, plus licences for any logo.
3. **Brand research:** 0 of 113 brands researched. This needs dedicated web research per brand; pages the session cannot reach will need you to supply them.
4. **Bench UI:** the reducer, snapping, routing and validation are built and tested. The drag-and-drop canvas, and saving bench layouts into `builds.project_json`, are the next UI batch.
5. **Storage:** moving GLBs to a Supabase Storage bucket with signed URLs requires a Supabase project, which is not yet approved.
6. **Remaining generic rows:** 445 not started, including Lighting (103) and all Integration rows. The 84 wheel style options are modifiers, not meshes.
