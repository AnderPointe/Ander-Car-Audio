# Lessons

- **Severity means "design is invalid", not "important".** BMS_SENSOR_LOOP was `critical` and would have blocked every Ford export once the gate existed. Install rules are `warning`.
- **Defaults are product claims.** The first example wiring (0.5 Ω) failed its own impedance check. There's now a test that the default build passes impedance.
- **Never let the UI promote verification.** The project schema only accepts `estimated` | `user_measured`; verified tiers come from scan/catalog data.
- **Teal #087D79 is a fill colour.** As text on graphite it's 3.5:1; use `aqua` (#19A39E) for teal text.
- **Kill `next-server`, not just `next start`,** before restarting in the harness, or a stale build keeps serving.
- **Cite the table before trusting it.** The Sprint 1 ampacity numbers were never sourced; once compared with ABYC/33 CFR (engine-space derated) they were too generous for 1/0 and 2/0 in the engine bay.
- **Optimisers find degenerate answers.** "Least copper" picked 3× 18 AWG in parallel. Constraints need engineering practice (no paralleling below 1/0), not just math.
- **Verification is computed, not typed.** A search excerpt of a manufacturer page is not a manufacturer-verified spec; the DB enforces this too.
- **Missing must stay missing.** Unpriced BOM lines are counted and shown; the total is labelled partial instead of filled in.
- **A list that can drop items will.** The Big 3 line disappeared exactly in the case (doubled runs) where it mattered most.
- **One canonical workspace.** A second agent without the source produced a parallel catalog under the same filename. Keep one source of truth, adopt good requirements, and don't merge parallel data blindly.
- **Not every discrepancy blocks.** Classify conflicts (resolved / unresolved / info). Treating "out of stock" as a spec conflict made the gate meaningless.
- **A preset is not a measurement.** Class-shell dimensions draw the vehicle; they never enter `cargoMm` or `checkFit`. Switching vehicles resets measurements instead of inheriting another vehicle's numbers.
- **Green means measured.** Clearance colour is green only for a pass on user-measured cargo; estimates are amber/dashed even when they "fit". A clip is red either way.
- **Releasing a module changes old assertions — move them, don't drop them.** The 2A "scheduled module" check now targets Parts & Exports, which keeps the same coverage.
- **three r187 removed PCFSoftShadowMap.** R3F `shadows` (true) still requests it and logs a warning per frame; use `shadows="percentage"`.
- **Software GL is slow; wait on state, not time.** Browser checks wait for the published camera pose instead of fixed sleeps.
