# AnderAudio Studio — Sprint 2B: Component Intelligence & Engineering Refinement

- **Catalog:** `src/catalog/source.ts` holds 20 SKUs in published units with evidence. `npm run catalog:export` writes `supabase/components.csv` and `supabase/catalog-manifest.json`, and fails on any rejected record.
- **Database:** `0002`/`0003` migrations add provenance columns and integrity rules. `supabase/import-catalog.sql` is transactional. Tests: `supabase/tests/catalog_test.sql` and `rls_test.sql`.
- **Engine:** cited ampacity (ABYC E-11 / 33 CFR 183.425, engine-bay derate), Car Audio Standard / Advanced Engineering profiles, the Ford sensor matrix, and grounding checks.
- **App:** catalog pickers (sub, amps, batteries, alternator, accessories), a HUD cost with BOM popover, and dimensional proxies.
- **Audit:** `docs/engineering-audit-sprint2b.md`. Browser checks: `tests/browser/`.

---

# Sprint 2A: Studio Shell & State Integration

Routes: `/studio/[buildId]/{vehicle, pairer, garage, enclosure, electrical, knowledge, exports}`. Only `local` exists as a build id until sign-in ships. Vehicle, Enclosure & CAD and Electrical are released. The other four are registered routes that show their scheduled sprint.

- **Shell:** a persistent layout (`src/components/shell`) owns the store hydration, the geometry worker and the derived engine results. The HUD and every section read the same context, so tabs can't disagree.
- **Warnings:** each warning carries `targetTab`, `targetControl`, `blocksExport` and `acknowledgeable` (`src/store/warningRoutes.ts`). Clicking one navigates to its section and focuses the control.
- **Export gate:** any critical warning blocks export, with no override. Unverified or unknown fitment allows a **planning-only** export after explicit acknowledgment, and the SVG/DXF is stamped. Nothing is ever labelled CNC-ready.
- **Design system:** `#080B0F` / `#151B23` / teal `#087D79` (fills) / orange `#FF8A18`, Inter + JetBrains Mono (bundled locally), 64 px HUD, 248/64 px nav. Teal *text* uses `#19A39E`, because `#087D79` is 3.5:1 on graphite.

---

# Sprint 2: Engineering Workbench

```bash
npm install
npm run dev          # http://localhost:3000/studio
npm run verify       # typecheck + 108 tests + production build
```

## Sprint 2 ticket status

| Ticket | Status | Notes |
| --- | --- | --- |
| AA-201 Audit Sprint 1 engine | ✅ Done | 5 defects fixed, each with a regression test (below) |
| AA-202 Units & coordinate contract | ✅ Done | `src/engine/units.ts`: mm / litres internally, Y-up, forward −Z, scene in metres |
| AA-203 Schema & RLS | ✅ Done | Hardened migration, `supabase/tests/rls_test.sql` proves no cross-account access |
| AA-204 Verified component catalog | ⛔ Not started | Needs sourced specs per product; workbench takes manual inputs until then |
| AA-205 Next.js foundation | ✅ Done | Next 16, React 19, Tailwind 4, security headers |
| AA-206 Zustand project state | ✅ Done | Single store, validated on restore |
| AA-207 Live HUD | ✅ Done | RMS, load, deficit/reserve, main wire, net volume, tuning, 5 validation states |
| AA-208 R3F viewport | ✅ Done | Panels, drivers, cargo envelope, fit colouring, on-demand rendering |
| AA-209 Parametric enclosure geometry | ✅ Done (box-level) | `geometry.ts` derives panels from the same result as the cut list; Replicad/STEP is Sprint 3 |
| AA-210 Geometry Web Worker | ✅ Done | Stale-result gate verified with rapid edits in the browser |
| AA-211 Cut list | ✅ Done | Slot-port baffle and divider now correct |
| AA-212 Electrical simulator | ✅ Done | Profiles, idle/cruise, bank, reserve, main + branch wire/fuse, parallel runs |
| AA-213 React Flow schematic | ✅ Done | Auto-built from derived state |
| AA-214 Big 3 planner | ✅ Done | Includes battery-sensor rule |
| AA-215 Vehicle measurement editor | ✅ Done | Unknown by default; the UI can only claim `estimated` or `user_measured` |
| AA-216 Clearance validation | ✅ Done | Axis-aligned with ½″ margin and 90° rotation; no wheel-well/hinge modelling yet |
| AA-217 Save / restore | ✅ Local | Autosave + JSON export/import, zod-validated. Supabase sync waits on infra |
| AA-218 SVG / DXF export | ✅ Done | Net sizes, mm DXF (R12), no kerf applied |
| AA-219 Regression tests | ✅ 53 passing | Engine, geometry↔cut-list invariants, export, contract, derived states |
| AA-220 Perf & security | 🟡 Partial | Recalc ≪ 50 ms (tested); 0 console errors; no secrets in bundle. FPS not yet measured on real devices |
| AA-221 Vercel staging | ⏸ Waiting | Needs approval to create repo / projects |

## AA-201 audit findings (all fixed)

1. **Mounting depth ignored baffle thickness**, so the check rejected subs that fit (it was 0.75″ too strict, 1.5″ with a double baffle).
2. **Multi-port end correction used the combined-area radius.** That mistuned boxes with 2+ round ports.
3. **The slot-port cut list had a full-width baffle** that covered the port mouth. The baffle now stops at the divider, and the divider length now accounts for the baffle.
4. **Amp power was extrapolated upward** below the lowest rated load, overstating output. It now caps at the lowest rating.
5. **An unmeasured vehicle couldn't be represented.** Fit now returns `fits: null` and raises `UNKNOWN_FITMENT` instead of passing or failing.

Also added: wire sizing tries doubled runs before giving up, and fuses are sized per run.

## Schema hardening (AA-203)
- pgvector lives in the `extensions` schema, and both functions pin `search_path = ''` (the Supabase advisor items).
- A component can't be marked `manufacturer_spec`/`verified_scan` without `spec_source_url` and `last_verified_at`. This is enforced in the database.
- `components` gained `weight_kg`, `mounting_points_json`, `image_url` and `last_verified_at` for the AA-204 metadata contract.
- The RLS test checks that user B can't read, update, delete or forge user A's builds, that anon sees only public builds, and that users can't write the catalog. It was also run with RLS switched off to confirm it fails.

## Known approximations
Duty factors, the 55%-of-rated idle default, the 60 A base load, ampacity values, the slot end correction (2.0 × eq. radius) and reserve time (no Peukert) are planning numbers, shown in the UI as such.
