# Changelog

## Unreleased: browser CI acceptance fixes (fix/browser-ci-acceptance; draft)
- Two failures made the PR #17 browser run (48914164886) red:
  1. `sprint2a` counted its own deliberate 404 (the unknown-build check) as a console error. It now ignores only that document's load error and still asserts the 404 status.
  2. Dashboard pixel diffs failed:
     - tablet by 7.8%: a real regression. Sprint 3C.3's Manufacturers link wrapped the header onto a third row. On narrow layouts the section links are now one scrollable row, and tablet matches its baseline again.
     - light, dark and mobile by 1.2–1.4%: a renderer difference. The baselines came from the sandbox Chrome, and CI renders text slightly differently.
- Visual failures now write baseline/current/diff images for owner review. Baselines are not rewritten.
- `run_ci.py` hardened:
  - per-suite minimums and unique-line counting, with 213 total and 178 legacy enforced;
  - PNG evidence and baseline validation, and live output streaming;
  - process-group kill on timeout, with the partial log kept;
  - a summary HTML report.
  - 25 runner tests show that each failure condition fails the run.
- Review follow-ups:
  - The expected 404 is now allowed only for an exact URL, once, after its 404 response is observed (`browser_support.ExpectedErrors`). Covered by 7 unit tests plus a live negative control in sprint2a.
  - Screenshots run in a fixed environment (`VISUAL_ENV`, fixed Date clock, en-US, America/Chicago, scale 1). They wait for fonts and the first camera pose instead of fixed delays.
  - Each review image's SHA-256, the renderer and the commit are recorded in `report.json`.
- Mobile/tablet header navigation:
  - Keyboard focus now scrolls a partly hidden link fully into view. Before this, Manufacturers stayed off-screen on mobile.
  - Header links have a visible focus ring.
  - 22 new checks cover touch drag, wheel scrolling, keyboard reach, focus visibility, tap navigation and page overflow at 390 and 820 px in both themes. The dashboard suite now has 80 checks.
- `CLAUDE.md` and `docs/release/engineering-status.md` added.
- `responsive_checks.py` now also captures 1408×1056, 1920×1080 and 5120×1440 in light and dark (38 checks). The workflow fails if no evidence is uploaded.

## Unreleased — Browser CI (proposed)
- Adds Python Playwright regression workflow, strict legacy result parsing, isolated guest/signed-out builds and desktop/tablet/mobile theme captures. No browser results claimed until Actions finishes.

## Unreleased — Sprint 3C.3 manufacturer intelligence (draft; verification pending)
- Adds the 61 owner-curated manufacturer directory, all pending individual audit, across 11 categories; existing 20-SKU evidence unchanged.
- Adds per-build global/category preferences, shared catalog filtering, separate retained/unresolved choices, manufacturer workspace and advisory planning targets.
- Adds source-validation, filtering, persistence and safety tests, and light/dark browser smoke checks. CI, browser visual acceptance and authenticated acceptance must still be verified.

## Unreleased — Dashboard (branch feat/dashboard; draft, not merged)
- New `/studio/[buildId]/dashboard`: light-theme default (dark optional, persisted), frosted cards on the reference 1293×803 composition scaled with the viewport; stacks into one column below 1100 px.
- Vehicle card reuses the R3F showroom (`variant="dashboard"`: transparent canvas, studio light, contact shadow, orbit, zoom/rotate buttons, exterior/cargo/cabin/under-hood views, procedural class shell) and the Year/Make/Model/Trim lookup. No photos.
- Every card reads canonical state: saved builds/sync status, engineering warnings, outstanding requirements, battery reserve (alternator vs full-tilt demand), installation milestones from engine validations, total RMS vs sub rating, priced cost by category (missing prices counted, never $0), last saved revision, next milestone, placement & main power run. No simulated telemetry.
- Sidebar gains a Dashboard link; the dashboard renders without the studio sidebar/HUD.
- Review corrections:
  - neutral background with softer warm glows;
  - floating nav taken out of the layout flow, so the composition centres exactly like the reference (top 152 px at 1408×1056);
  - zero-minimum grid tracks, so the card proportions match 318 : 331 and 629 : 1293;
  - date cards fit their content;
  - silver paint in the dark theme;
  - the camera pulls back on narrow cards.
- Showroom fixes, which also apply to the 3D Garage:
  - tyre faces no longer sit flush with the body sides (the coplanar faces made speckled wheels);
  - wheel rims now face outward instead of being hidden inside the tyre.
- `tests/browser/fps_probe.py` measures orbiting FPS on real hardware against the 60 / 30 targets. Raw logs from this run are in `docs/release/test-runs/2026-12-07-dashboard/`.
- Tests: `src/dashboard/__tests__/model.test.ts` (7), `tests/browser/dashboard_checks.py` (58: layout geometry vs reference, vehicle actually rendered, unmasked captures in `docs/design/dashboard/`, incl. pixel-diff baselines at 1408×1056 light/dark, 1920×1080, 5120×1440, tablet, mobile).

## Unreleased — release stabilization (on PR #7 / #8 branches; no new feature work)
- CI runs on every pull request (stacked PRs included) and fails on high/critical `npm audit` findings.
- vitest 2.1.9 → 5.1.2 (with vite 8): clears 6 dev-toolchain advisories (2 critical). `npm audit`: 0. Production dependencies were already clean.
- Review fixes: duplicate rack part/channel ids rejected on import; retailer links limited to credential-free `https:` URLs.
- Docs: `docs/release/acceptance-checklist.md` (gates, authenticated acceptance, integration sequence, rollback) and `docs/engineering/rack-findings.md` (every rack finding enforced or documented).
- Bundle check: three.js loads only on 3D Garage and Enclosure & CAD; the wiring-diagram library only on Electrical.

## Unreleased — Sprint 3C slice 1: Parts & Export Center (stacked on 3B; integration gated)
- Parts & Exports section released:
  - Master BOM extends the existing BOM. It adds engine-derived consumables: main and branch fuses with holders, a distribution block when none is selected, ring terminals and heat-shrink per conductor end by gauge, loom, a firewall grommet, and speaker wire (length TBD). Enclosure sheet goods come from the cut-list area plus labelled 15% waste, with glue, screws, sealant and a terminal cup. Rack lines come from 3B.
  - Grouped into Components, Wiring & Electrical, Fabrication Materials, and Hardware & Accessories.
  - Shopping list: manufacturer, model, SKU, quantity, verified price and retailer link (shown only with a price). Missing prices are flagged and never counted as $0.
  - Budget: target, priced total, missing-price count, committed spend from purchase status, and remaining shown as an upper bound. Budget and status are saved with the build (`purchasing`, backward-compatible default).
  - CSV purchasing, inventory and materials exports (RFC 4180, formula-injection guarded, unknown prices blank).
  - Export availability per format, following the enclosure and rack gates. STEP/STL refused until validated solid geometry exists; PDF build packet planned for the next slice.
- Tests: 197 unit (+11), new sprint3c browser suite (22). 2A shell checks updated for the released section (scheduled-page check moved to the Sprint 4 pairer).

## Unreleased — Sprint 3B: amplifier rack designer (feature branch; integration gated)
- 3D Garage → Amp Rack tab:
  - Parametric panel: false floor or side wall; width, depth, standoff and grid. MDF, Baltic Birch, acrylic or aluminum in nominal stock thicknesses. Raised trim and an illuminated acrylic accent.
  - Drag-and-drop with grid snapping. Keyboard move, rotate and delete. Inspector for size and size source, recess, ventilation, terminal side and access, and user-measured hole patterns.
  - Parts come from the build's catalog items (published sizes, labelled manufacturer or retailer) or as estimated placeholders.
  - Checks: collisions, parts off the panel, recess and channel depth (3 mm web), blocked ventilation and terminal access. Cable channels blocked by parts, too narrow, or with a tight bend radius (6× cable OD, using the catalog's published OD when available). Vehicle clearance against measured cargo, including the enclosure.
  - Checks feed the HUD and route to the rack canvas. They never change the enclosure cut-sheet gate.
  - Rack BOM: sheets, standoffs, fasteners, loom and LED strip, all unpriced.
  - 1:1 mm SVG template and DXF, generated in a Web Worker. Stamped PLANNING ONLY, listing every unverified item, behind an acknowledgment when planning-only.
  - The rack renders in the 3D scene and is saved with the build (local and cloud). Older builds load with a disabled default rack.
- Fix (3A): switching away from the 3D view no longer shows "3D view interrupted". Intentional WebGL disposal on unmount was mistaken for a GPU context loss.
- Engineering hardening:
  - **Standalone fit:** the rack alone is checked against measured cargo, with or without an enclosure, and reported once.
  - **Mounting holes:** patterns rotate with the part. They must fit inside its footprint (critical), keep 2× Ø from the panel edge, and stay out of cable channels.
  - **Structural support:** perimeter standoff layout, shared by the check, the BOM and the drawings. Span heuristic per material (35/45/25/80 × thickness for MDF, birch, acrylic, aluminum; labelled as a planning rule). Acrylic and side-wall load warnings, battery restraint note, and unknown masses reported as unknown.
  - **Cable clearances:** signal ≥ 50 mm from power runs unless crossing ≥ 60°; channels keep 10 mm of panel at the edge.
- Security: rack snap grid is 1–100 mm on import too; grid rendering is integer-stepped and capped (Vercel review finding #5, crafted-file tab hang).
- Tests: 186 unit (+29), browser 2A 26 + 2B 16 + 3A 33 + 3B 21 + auth 15.

## Unreleased — release close-out
- Production frozen: Vercel Ignored Build Step skips production builds. Incident write-up for the unplanned PR #3 promotion.
- Stable protected staging URL documented (`ander-car-audio-git-staging-…vercel.app`).
- vPIC import: `--from-file <snapshot> --expect-sha256 <hash> --write` imports exactly the reviewed dry-run file; each row re-validated (no specs, no measurements, `estimated` only).
- 3D Garage: performance readout (FPS, p95 frame time, quality tier, DPR) for real-hardware acceptance.

## Unreleased — Accounts, cloud saving, database vehicle selector
- Email-link (magic link) sign-in via Supabase (`/login`, `/auth/confirm`, POST `/auth/signout`), session refresh in `src/proxy.ts`, protected `/builds` and `/studio/<uuid>` routes. Guest `/studio/local` is unchanged and needs no account.
- Cloud builds: autosave through `save_build` with revision checks. On conflict the user chooses to load the cloud copy, overwrite it, or save a copy. Local→cloud copy (`origin = local_migration`) keeps the browser build intact. Local storage is written only for the guest build.
- Year/Make/Model/Trim selector backed by the `vehicles` table (migration 0008 lookup functions), on the Vehicle tab and in the 3D Garage. Selecting a record updates the store, HUD, engine and garage shell; `vehicle.vehicleId` added to the schema (older saves load unchanged).
- Security: magic links accept only the PKCE `code` bound to the requesting browser (no unbound `token_hash` login, which allowed login CSRF), post-login redirects are canonicalised and must stay same-origin (tab/backslash bypass closed), and copying a browser build to the cloud names the target account and asks first. Pending cloud edits are flushed before leaving a build or signing out, and in-flight saves are keyed per build. These close the Vercel review findings on PR #4.
- Tests: 155 unit (+17), `supabase/tests/cloud_rls_test.sql` (RLS, revision conflicts, cross-account isolation; passed locally and on anderaudio-dev, rolled back), 15 signed-out auth browser checks; the 74 existing browser checks still pass.
## Unreleased — 3D asset library pilot (branch `feat/asset-library-pilot`)
- Workbook import: 661 manifest rows, 113 brands (8 aliases folded), 52 series, 13 templates, 17 AWG profiles, 15 QA gates → `data/asset-library/` (idempotent, source IDs kept, no invented dimensions).
- Migration 0008 (additive) + rollback: separate tables for brands, series, templates, ports, wire profiles, assets, versions, ports, licences, QA results; DB-enforced gates (no uncited verification, no fitment without verified dimensions, no electrical approval for generics, preview flag locked on illustrative geometry, path validation, licence-gated public reads).
- 50 generic preview assets across 15 categories, LOD0 + LOD1 GLBs (glTF 2.0, metres, Y-up, front −Z), shared PBR materials, instanced sub-meshes, typed anchors.
- Connection model: typed anchor keys, join rules (conductor type, polarity, direction, limits, wireless = logical), bench graph validation (unfused feeds, grounds) kept separate from electrical approval; bench reducer with snapping, routing, bend check, undo/redo.
- `/assets` preview library (outside the studio nav).
- Tests: +74 unit (212 total), DB suite with rollback, 10 browser checks. Sprint 2A/2B/3A browser suites unchanged and passing.

## Unreleased — Sprint 3A: 3D Garage
- `/studio/[buildId]/garage` is live (was a scheduled placeholder); 3D Garage unlocked in navigation.
- Vehicle selector with body-class filters: 2018 Expedition MAX hero plus Full-Size SUV, Crew Cab Truck, Mid-Size Crossover, Sedan and Coupe class shells. Every card shows its geometry badge; no preset claims a verified scan.
- Showroom: reflective floor, Custom Audio Shop / Midnight Street / Clean Studio lighting, selective bloom, automatic quality step-down, WebGL context-loss and no-WebGL fallbacks. Three.js stays code-split to this route.
- Zone cameras (Exterior turntable, Cargo, Cabin, Under-Hood) with damped transitions and animated hood, rear panel and doors; Reset Camera.
- Standard ANCHOR_* / COLLIDER_* nodes on every rig (mm in data, metres in scene, Y-up, forward −Z).
- Live enclosure from the geometry worker, PROXY parts, clearance colouring, finishes and LED accents, Demo Mode with engine voltage/current readout.
- Project schema: `vehicle.presetId` (defaults to the hero; older saves load unchanged; persist key unchanged).
- Tests: 132 unit (114 + 18), browser 26 + 16 + 32.

## v0.2.2 — Sprint 2B-R2 baseline (2026-11-27)
- Imported canonical Sprint 2B-R2 workspace as the repository baseline.
- 20-SKU catalog with separate identity / specs / price / CAD readiness axes; 3 SKUs recommendable.
- Wire profiles (Car Audio Standard, Advanced Engineering), ABYC ampacity with engine-bay derate.
- Ford BMS sensor routing matrix, grounding validation, BOM/cost, catalog proxies.
- Migration 0005: cloud build storage, `save_build` optimistic-revision RPC, per-operation RLS.
- CI: typecheck, unit tests, production build on `main` / `staging`.
