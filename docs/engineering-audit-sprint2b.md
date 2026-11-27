# Engineering Audit — Sprint 2B (Component Intelligence & Engineering Refinement)

Research and verification date: **2026-11-27**. Baseline: Sprint 2A (62 unit tests, 26 browser checks).

## 1. Release gates

| # | Gate | Result | Evidence |
|---|---|---|---|
| 1 | Preserve 62 existing unit tests | ✅ | All still run. Two assertions were **tightened** on purpose (§3.1), none removed |
| 2 | Preserve 26 browser checks | ✅ 26/26 | `tests/browser/sprint2a_checks.py`. One selector narrowed because the HUD now has two menu buttons; the check is the same |
| 3 | Ford sensor warning regression | ✅ | Advisory = `warning` (engine + UI); six-scenario matrix in `engine.test.ts` and through the export gate in `shell.test.ts` |
| 4 | Preferred wire-gauge profiles | ✅ | Car Audio Standard / Advanced Engineering; 320-combination no-undersize sweep |
| 5 | Source 20 exact SKUs | ✅ 20/20 | `src/catalog/source.ts`, `supabase/catalog-manifest.json` |
| 6 | Verify manufacturer engineering specs | 🟡 12/20 | 12 read on the manufacturer's own page. 8 retailer-listed or excerpt-only, labelled `retailer_listed` (§2) |
| 7 | Verify retailer pricing and URLs | 🟡 17/20 priced, 9 on-page | Excerpt prices kept as observations; `price_verified_at` stays null for them |
| 8 | Validate CSV against Supabase schema | ✅ | Real Postgres 16 + pgvector: migrations 0001–0003, `import-catalog.sql`, `tests/catalog_test.sql` |
| 9 | Reject invalid / duplicate records | ✅ | App: zod + 3 duplicate keys. DB: unique id, brand+model, brand+SKU; re-import aborts in one transaction |
| 10 | Component selection → Zustand | ✅ | Sub, amps, batteries, alternator, accessories; persisted; validated on restore |
| 11 | Estimated build cost in HUD + BOM | ✅ | Partial totals are labelled as partial; unpriced lines are never guessed |
| 12 | Dimensionally scaled proxies | ✅ | Published dimensions only; labelled "dimensional proxy, not a manufacturer 3D model" |
| 13 | Impedance & electrical compatibility | ✅ | Catalog amp ratings drive per-sub power; terminal size, mixed chemistry, alternator fitment |
| 14 | TypeScript + production build | ✅ | 0 errors; Next 16 build passes |
| 15 | Authenticated persistence & RLS | ⛔ blocked | RLS is proven locally (`rls_test.sql`); sign-in needs a Supabase project (not yet approved) |
| 16 | Protected staging deploy | ⛔ blocked | Needs repo + Vercel approval. No infrastructure created, no charges incurred |

**Sprint 3 not started.** Gates 15–16 are mandatory and blocked on approval; gates 6–7 are partial by design until the remaining sources are re-read.

## 2. Catalog provenance

Verification status is **computed**, never typed: `manufacturer_spec` only when the spec came from the manufacturer's own page and that page was opened and read. The database enforces the same rule (`components_verified_requires_source`), and also rejects a `price_verified_at` without page evidence.

| Status | Count | Records |
|---|---|---|
| manufacturer_spec | 12 | SA-12 v.3, U-12 v.2, X-12 v.3, SIA-2500D, JP33, SMART 3, JP454, SALT-200.4, D3400, Sky High 1/0, DMX958XR, PRO-X6.4BM |
| retailer_listed | 8 | Retro Pro 56, Mechman 320 A, Brand X 370 A, Sky High 4 AWG, Sky High 2/0 XL, Hertz MPK 165.3, DM-810, SMD Double XL2 |

Manufacturer-page fetches that **failed**: the AudioControl page returned a collection listing, and the Hertz page redirected to its homepage. Those two stay `retailer_listed`.

**Source conflicts recorded (not resolved by guessing).** The manufacturer table value is used and the conflict is kept on the record:
- U-12 v.2 and X-12 v.3: page titles say 1750 W / 2000 W; spec tables say 2000 W / 2500 W.
- D3400: retailers list 65–67 Ah; manufacturer says 80 Ah. Sonic Electronix says it has been replaced by the A3400.
- JP454: "4000 W" title vs 3552 W from the listed ratings.
- JP33: "operable to ½ Ω" but rated only to 1 Ω. The engine uses 1 Ω.
- SMART 3: rated at 12.6 V, unlike the 14.4 V US convention.
- DM-810: recommended fuse 3 A vs 2 A.

**Alternators.** Neither source names the 2018 Expedition 3.5L, so the engine raises `ALT_FITMENT_UNCONFIRMED`. Brand X publishes no idle output, so the engine keeps its 55%-of-rated planning rule and says so.

**Not published anywhere read:** images, 3D models, bolt patterns, alternator output curves and pulley ratios, wire insulation temperature ratings, and most weights. These are listed per record under `missing_fields`.

## 3. Engineering findings fixed this sprint

1. **Ampacity was uncited and too generous in the engine bay.** Adopted 33 CFR 183.425 Table 5 / ABYC E-11 (105 °C insulation, as reprinted in the Ancor 2024 catalog), ×0.85 for engine spaces, capped by the old limits so nothing got looser. As a result:
   - 2/0 through the engine bay drops from 300 A to 280 A, so 300 A now needs 2× 1/0 (test updated).
   - The Big 3 fuse on 1/0 drops from 250 A to 225 A, because 250 A exceeded the 242 A conductor rating (test updated).
2. **The Advanced profile chose 3× 18 AWG in parallel.** Paralleling is now allowed only at 1/0 and larger (NEC 310.10(G) practice), with a regression test.
3. **The BOM dropped the Big 3 cable** whenever doubled runs were needed (e.g., with the 320 A alternator). It is now always listed.
4. **Gate semantics.** Install advisories stay `warning` and don't block export. Actual failures stay `critical` and do: sensor bypass and an undersized ground are both `critical` and block export.

## 4. Known limits
- The catalog is shipped as validated static data for this sprint. The DB import is proven, but the app does not read from Supabase until sign-in ships.
- Prices are research-date observations, not quotes.
- The ampacity table assumes a 105 °C jacket. Sky High doesn't publish one, so its wire records list `insulation_temperature_rating` as missing.
- Proxies are axis-aligned bounding boxes for scale. Collision against proxies arrives with the Sprint 3 garage.

## 5. Review revision (r2, 2026-11-27)
- Adopted the separate identity / specs / price / CAD axes and the auto-recommendation gate (see `docs/catalog-reconciliation.md`). The gate is enforced in the app and in the DB (migration `0004`).
- Re-checked and confirmed two manufacturer self-contradictions: SMART 3 (4 Ω rating vs a 1–2 Ω range) and SALT-200.4 (bridged labels swapped). Both are unresolved.
- New engine check: a load above an amp's stated range raises a `warning` (not a fail). Below the minimum is still `critical`.
- Result: 3/20 parts are recommendable. Tests: 114 unit; 26 + 16 browser; DB catalog + RLS suites.
