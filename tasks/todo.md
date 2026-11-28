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

## Sprint 3A — 3D Garage (branch feat/sprint-3a-3d-garage; started ahead of 2B auth by owner decision 2026-11-27)
- [x] Baseline re-verified on staging/v0.2.2 commit c6cbb59 (114 unit, typecheck, build)
- [x] useGarageStore: zone, panels, lighting, finish, demo — ephemeral, never bumps build revision
- [x] Vehicle presets: Expedition MAX hero + 5 parametric class shells; badges Verified Scan / User-Measured / Class Shell (Estimated)
- [x] Selector bar with class pills; switching writes useBuildStore, resets measurements (confirm first when any exist)
- [x] Showroom canvas: ACES, shadows, reflector floor, 3 lighting presets, selective bloom, PerformanceMonitor step-down, context-loss + no-WebGL fallbacks
- [x] Vehicle rig with ANCHOR_* / COLLIDER_* nodes; damped zone cameras; hood / liftgate-trunk-tailgate / door hinges
- [x] Audio overlay: worker enclosure at ANCHOR_TRUNK_FLOOR, PROXY parts, cargo envelope green / red / amber-dashed, demo cone motion + engine V/A readout
- [x] Ground-bolt marker → BMS rule card → Electrical ground-point control
- [x] 18 new unit tests (132 total); 32 new browser checks; 2A checks updated for the released garage
- [ ] Vercel staging preview (blocked: Vercel GitHub app not installed on the repo)
- [ ] Real-GPU FPS measurement on desktop + mobile reference hardware (headless swiftshader cannot measure this)

## Sprint 2B close-out (still open)
- [ ] Apply migration 0005 (awaiting owner approval), Supabase auth, cloud save, local→cloud migration, RLS isolation tests

## Sprint 3 — Visualization & Fabrication (remaining after 3A)
- [ ] Expedition MAX vehicle model · 3D garage & camera zones · rack placement · collisions
- [ ] PBR materials & lighting · BOM · PDF packet · DXF + STEP · read-only sharing · perf verification

## Sprint 4 — Intelligent Configuration
- [ ] Deterministic pairing · AI explanations · budget allocation · brand swapping
- [ ] Knowledge base · semantic search · warnings → guides · compatibility & security gates
