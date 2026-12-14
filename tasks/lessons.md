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
- **Gate persistence by identity, not by timing.** Switching a zustand-persisted store to another document writes the old document into the new key unless the storage itself refuses the write. The storage wrapper checks `buildId` on every write.
- **A security test must be able to fail.** The RLS script was run once with RLS disabled to prove it catches a leak, then re-enabled.
- **Run destructive-looking tests on live databases inside a forced rollback.** End with a sentinel `raise exception` so nothing can commit, even by mistake.
- **Next 16 renamed middleware to `proxy.ts`.** Check the bundled docs in `node_modules/next/dist/docs` before writing framework glue.
- **Magic-link `token_hash` without PKCE is login CSRF.** Anyone can mail a victim a link to the attacker's account; anything the victim then saves goes to the attacker. Redeem only the browser-bound PKCE `code`.
- **Validate redirects after canonicalisation.** URL parsers strip tabs/newlines, so `/\t/evil` becomes `//evil`. Resolve against a fixed origin and compare origins.
- **Async saves must be keyed to the document they save.** A global in-flight promise let build A's save be reported as build B's.
- **Unmounting a WebGL canvas looks like a context loss.** R3F calls `forceContextLoss()` on dispose; only treat `webglcontextlost` as a failure while the component is still mounted.
- **One gate per artifact.** Rack warnings share the HUD but get their own export gate; a rack collision must not block an enclosure cut sheet, and vice versa.
- **Commit drags once.** Pointer moves update local state; the store gets one revision per gesture, so autosave and undo history aren't flooded.
- **One layout, three consumers.** Standoff positions come from one function used by the structural check, the BOM count and the drawing, so they can't disagree.
- **Unknown mass is not zero mass.** With 2 of 20 catalog parts publishing weight, load checks report known mass plus a count of unknowns, and warn on the part type (battery, wall mount) instead of a guessed number.
- **A budget with missing prices is a bound, not a number.** "Remaining at most $X" is honest; "remaining $X" quietly treats every unknown price as $0.
- **Releasing a section moves the scheduled-page check, not deletes it.** Each release re-points the "scheduled module" assertion at a module that is still scheduled.
- **Audit dev dependencies too.** Production was clean, but the test runner carried two critical advisories; CI now fails on high/critical findings.
- **Copied node_modules rot.** A tree copied between checkouts broke npm's resolver; `rm -rf node_modules && npm ci` before upgrading anything.
- **Stacked PRs need CI that runs for any base branch**, or the upper PR merges unverified.
- **An em-scaled layout needs two bases.** The grid is sized in reference pixels (1em = 1 ref px × scale) but card content reads in a 16-px base; without `.dash-card { font-size: 16em }` all text rendered at ~1 px.
- **Close pages between screenshots of WebGL views.** Several open software-rendered canvases starve the main thread and later clicks time out.
- **Coplanar faces z-fight.** The speckled wheels were the tyre cap sharing a plane with the body side; offsetting the tyre fixed it. Before blaming the software renderer, check for coplanar geometry.
- **Masked visual baselines need an unmasked companion.** A masked canvas proves the layout but hides the main element, so also keep unmasked captures plus a check that the canvas actually rendered.

- **Editorial tier is not verification.** A manufacturer preference is a catalog filter; it cannot establish compatibility, actual model specs or safety.
- **Audit metadata is not an audit.** Explicit reviewed hostnames, real dates and per-category evidence are necessary but never substitute for reviewing original sources.
- **Never delete a saved component on a filter change.** Preserve retained selections and unresolved IDs separately from new eligible products.
- **Planning preferences are not safety overrides.** Keep diagnostics separate from critical engine warnings and export gates.

- Browser scripts that print FAIL can still exit zero; parse their pass/fail and console summaries and require all suites. Guest and signed-out auth builds must be isolated; never use hosted keys in browser CI. A software renderer does not prove hardware FPS.

- **Check an offset formula against a drawing before trusting it.** The draft placed ledge screws at (pocket + view)/4 from the pocket edge — about 300 mm in for a 24" sheet, inside the opening. The ledge midline is (pocket − view)/4. A test that asserts every hole is on the sheet but outside the opening catches the whole class.
- **Search the repo before porting a feature file.** The supplied bay view, vehicle list, build table and cut-sheet generator each duplicated an existing system; only the window pocket was new.
