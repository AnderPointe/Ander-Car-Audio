# Changelog

## Unreleased — release close-out
- Production frozen: Vercel Ignored Build Step skips production builds. Incident write-up for the unplanned PR #3 promotion.
- Stable protected staging URL documented (`ander-car-audio-git-staging-…vercel.app`).
- vPIC import: `--from-file <snapshot> --expect-sha256 <hash> --write` imports exactly the reviewed dry-run file; each row re-validated (no specs, no measurements, `estimated` only).
- 3D Garage: performance readout (FPS, p95 frame time, quality tier, DPR) for real-hardware acceptance.

## Unreleased — Accounts, cloud saving, database vehicle selector
- Email-link (magic link) sign-in via Supabase (`/login`, `/auth/confirm`, POST `/auth/signout`), session refresh in `src/proxy.ts`, protected `/builds` and `/studio/<uuid>` routes. Guest `/studio/local` is unchanged and needs no account.
- Cloud builds: autosave through `save_build` with revision checks. On conflict the user chooses to load the cloud copy, overwrite it, or save a copy. Local→cloud copy (`origin = local_migration`) keeps the browser build intact. Local storage is written only for the guest build.
- Year/Make/Model/Trim selector backed by the `vehicles` table (migration 0007 lookup functions), on the Vehicle tab and in the 3D Garage. Selecting a record updates the store, HUD, engine and garage shell; `vehicle.vehicleId` added to the schema (older saves load unchanged).
- Security: magic links accept only the PKCE `code` bound to the requesting browser (no unbound `token_hash` login, which allowed login CSRF), post-login redirects are canonicalised and must stay same-origin (tab/backslash bypass closed), and copying a browser build to the cloud names the target account and asks first. Pending cloud edits are flushed before leaving a build or signing out, and in-flight saves are keyed per build. These close the Vercel review findings on PR #4.
- Tests: 155 unit (+17), `supabase/tests/cloud_rls_test.sql` (RLS, revision conflicts, cross-account isolation; passed locally and on anderaudio-dev, rolled back), 15 signed-out auth browser checks; the 74 existing browser checks still pass.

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
