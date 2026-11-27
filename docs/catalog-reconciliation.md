# Catalog reconciliation: canonical workspace vs. the standalone research package

The other agent's `anderaudio-studio-sprint2b.zip` was built without access to this workspace. It's a research-only catalog (Python tests, no app, no migrations). **This workspace is canonical.** That package is kept as a reference, not merged.

## Adopted from that review
| Requirement | Implemented |
|---|---|
| Verify identity, specs and price separately | `readiness.identity / specs / price` per part; CSV + DB columns |
| A model number without mounting dimensions is not a validated CAD component | `readiness.cad`: `ready` / `not_ready` / `not_applicable`, with the missing dims listed |
| Keep unreconciled parts out of automated recommendations | `recommendable` gate, enforced in the app **and** by the DB constraint `components_recommendable_gate` |
| SMART 3: 4 Ω rating vs stated 1–2 Ω range | Re-checked on the manufacturer page: unresolved conflict. Engine now warns `AMP_LOAD_OUTSIDE_RANGE` above an amp's stated range |
| SALT-200.4: intro ratings vs spec table | Re-checked: the bullets swap which figure is "bridged". Unresolved conflict; table values used |
| D3400: max amps ≠ continuous capacity | Noted on the record. The engine never used max amps |
| SMD block: listed 500 A is not a validated continuous rating | Labelled as such; not used by the engine |
| Unknown ampacity / chemistry compatibility → no verified recommendation | Missing jacket rating, charge voltage, idle output or fuse rating blocks `recommendable` |

## Gate result (2026-11-27)
**3 of 20 recommendable:** SA-12 v.3 D2, SIA-2500D and DMX958XR. The other 17 can still be picked manually, and they show their badges and blockers. Every blocker is listed per part in `supabase/catalog-manifest.json`.

Conflicts are now classified:
- **resolved:** sources disagree, and the manufacturer or conservative value is used.
- **unresolved:** the authoritative source contradicts itself or is missing. Only these block recommendation.
- **info:** context, not a spec disagreement.

## Product choices that differ between the two catalogs (your call)
| Slot | Canonical (this workspace) | Other package | Note |
|---|---|---|---|
| SA sub | SA-12 **v.3** D2 | SA-12 v2 D4 | Sundown calls v.3 the upgrade to v.2 |
| SIA mono | SIA-2500D | SIA-3500D v2 | Both current; 2500D specs read on the manufacturer page |
| D4S mono | JP33 | JP23 V2 | |
| D4S 4-ch | JP454 | "JP84" | |
| Lithium | Retro Pro 56 | Cyber 12K V2 | |
| Mechman | E-Series 320 A | 240A Elite | Neither source names the 2018 Expedition |
| Brand X | 370 A option | 270 A option | Same listing |
| DS18 | PRO-X6.4BM | PRO-GM6.4 | |
| AudioControl | DM-810 | DM-608 | |
| SMD | Double XL2 (aluminum) | Double ANL | |
| 2/0 wire | OFC 2/0 XL | Tinned OFC 2/0 | |

Price differences on the same product come from regular vs. sale price on the same page (e.g., SALT-200.4: $839.99 regular, $671.99 sale). Both records keep the page URL.
