# Amplifier rack — engineering findings register (Sprint 3B)

Every finding is either enforced by a check (code + severity + test in `src/rack/__tests__/rack.test.ts`) or recorded here as a limitation.

## Resolved (enforced)

| Finding | Check | Severity |
|---|---|---|
| Parts overlap / leave the panel | `RACK_COLLISION`, `RACK_OUT_OF_PANEL` | critical |
| Recess or channel leaves < 3 mm of panel | `RACK_RECESS_DEPTH`, `RACK_CHANNEL_DEPTH` | critical |
| Rack alone does not fit measured cargo | `RACK_STANDALONE_FIT` | critical |
| Rack + enclosure do not fit measured cargo | `RACK_VEHICLE_CLEARANCE` (not repeated when standalone already fails) | critical |
| Hole pattern larger than the part | `RACK_HOLE_PATTERN` | critical |
| Hole within 2× Ø of the panel edge / inside a channel | `RACK_HOLE_EDGE`, `RACK_HOLE_IN_CHANNEL` | warning |
| Ventilation / terminal access blocked | `RACK_VENT_BLOCKED`, `RACK_TERMINAL_ACCESS` | warning |
| Channel trapped under a part / too narrow / tight bend | `RACK_CHANNEL_BLOCKED`, `RACK_CHANNEL_NARROW`, `RACK_BEND_RADIUS` | warning |
| Signal near power (< 50 mm, or crossing < 60°); channel edge < 10 mm | `RACK_SIGNAL_NEAR_POWER`, `RACK_CHANNEL_EDGE` | warning |
| Span beyond the material heuristic | `RACK_SPAN` | warning |
| Acrylic carrying amps/batteries; heavy or battery side-wall rack | `RACK_ACRYLIC_LOAD`, `RACK_WALL_LOAD` | warning |
| Estimated / retailer geometry | `RACK_UNVERIFIED_GEOMETRY` (acknowledgeable, planning-only) | warning |
| Holes not published; mass not published; vent defaults; cable OD estimated; battery restraint | `RACK_HOLES_UNVERIFIED`, `RACK_MASS_UNKNOWN`, `RACK_VENT_DEFAULT`, `RACK_CABLE_OD_ESTIMATED`, `RACK_BATTERY_RESTRAINT` | info |
| Crafted file: tiny grid hangs the tab; duplicate ids | schema `gridMm ≥ 1`, bounded grid rendering, unique ids | rejected on import |

## Documented limitations (not yet modelled)

- **Structural**: the span rule (35/45/25/80 × thickness) is a planning heuristic, not a deflection or crash-load calculation. Only 2 of 20 catalog parts publish mass.
- **Side-wall clearance** assumes the enclosure is centred across the cargo width.
- **Bend radius** applies at channel corners for main power and ground only (6× OD planning rule); branch and signal runs are not radius-checked.
- **Standoffs** are perimeter-only; a centre support is recommended by `RACK_SPAN` but not placed automatically.
- **Holes**: no catalog part publishes a pattern; patterns are user-measured. Fastener size/length is not derived.
- **3D**: placement is edited in 2D; the 3D view is display-only.
- Drawings are always stamped PLANNING ONLY — NOT CNC-READY, regardless of eligibility.
