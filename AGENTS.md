# AGENTS.md — AnderAudio Studio

Canonical application: Sprint 2B-R2 (v0.2.2). Do not create competing implementations or ZIP-based forks.

## Commands
- `npm run verify` — typecheck, unit tests (vitest), production build. Must pass before any merge.
- Browser checks: `sprint2a_checks.py`, `sprint2b_checks.py`, `sprint3a_checks.py`, `sprint3b_checks.py`, `sprint3c_checks.py`, `dashboard_checks.py` against `next start -p 3123` built WITHOUT Supabase env (guest mode, as CI builds). `auth_checks.py` against a build WITH the public env.
- FPS acceptance: `tests/browser/fps_probe.py` on real GPU hardware (software renderers are reported, not accepted).
- Database security: `psql -f supabase/tests/cloud_rls_test.sql` (always rolls back; success = error `CLOUD_RLS_TESTS_PASSED`). Safe on the dev project.

## Branches
- `main` — release baseline; protected, CI required. No production deploys without owner approval.
- `staging` — integration branch; deploys to the protected Vercel preview.

## Release control
- Production is frozen. Vercel's Ignored Build Step skips all `production` builds; previews/staging still build.
- Staging URL (protected): `ander-car-audio-git-staging-anderpointe-ander-track-2.vercel.app`.
- A production release is an explicit owner action: tag, CHANGELOG entry, then temporarily lift the build gate or `vercel promote`. Agents never merge into `main`.
- See `docs/incidents/2026-11-27-unplanned-production-promotion.md`.

## Hard rules
- Internal geometry is 1:1 metric (mm, litres); scene units are metres, Y-up, forward −Z.
- Never fabricate vehicle measurements or manufacturer specifications. Unknown stays unknown.
- Never present estimated geometry as verified. Missing dimensions ⇒ ineligible for verified fitment/fabrication.
- Manual component selection never bypasses electrical safety checks.
- Never weaken tests, the export gate, or the catalog `recommendable` gate. Exports are never labelled CNC-ready.
- Heavy CAD work runs in Web Workers. Targets: 60 FPS desktop, ≥30 FPS mobile reference.
- Frontend uses only the Supabase URL + publishable key. Never ship service-role/secret keys. Server code verifies users with `auth.getUser()`, never the cookie alone.
- Guest builds (`/studio/local`) never require an account. Only the guest build is written to localStorage; cloud builds live in memory + Supabase.
- Cloud saves go through `save_build` with the base revision. A conflict is never resolved silently: the user picks reload, overwrite or copy.
- Database vehicles are drawn with procedural class shells and badged "Class Shell (Estimated)" until a licensed model exists. Record data is used only as stored; unknown stays unknown.
- Amp rack: part sizes carry their source (manufacturer / retailer / user-measured / estimated); only manufacturer or user-measured sizes with verified hole patterns, measured cargo and no critical issues are "fabrication-eligible", and rack drawings are still stamped PLANNING ONLY. Planning defaults (vent, terminal access, 6× bend radius, 3 mm web) are labelled wherever they appear. Rack warnings never change the enclosure cut-sheet gate.
- Export Center: the master BOM extends `buildBom` (never a parallel list). Unknown prices stay null — never $0 in totals, CSV or UI; totals are labelled partial and budget remaining is an upper bound. STEP/STL stay refused until validated solid geometry exists. CSV cells are formula-escaped.
- Add catalog products; do not replace the verified 20-SKU baseline.
- Do not modify unrelated Anderpointe projects (other Supabase/Vercel projects in the same org/team).

## Trackers
Keep `tasks/todo.md`, `tasks/lessons.md` and `CHANGELOG.md` current.

## Manufacturer intelligence (Sprint 3C.3)
- Brand tiers are editorial; pending directory entries do not imply audited identity or model specifications. Keep reviewed hostname/category evidence explicit.
- Brand preferences are per-build JSON and validated by the existing project contract. Exclusive mode filters new catalog picks; retained components and unknown IDs must not be deleted. Custom manual inputs stay manual.
- Planning targets are advisory; never pass them into hard equipment checks, sizing or export gates. Run tests/browser/manufacturer_checks.py in addition to existing browser checks.

## Critical release recovery status

- Production remains frozen on deployed `77591d8`; main is `4b60928`, with main recovery security review outstanding.
- PR #16 merged into staging at `6370dd0`; post-merge CI run 48913340919 passed 227 tests and reported zero npm audit findings.
- Active ruleset 29294875 protects main and staging with zero approvals, no bypass actors, required PRs and strict verify check. Agents still require explicit owner authorization to merge.
- Run `npm run test:e2e` in a clean checkout after installing tests/browser/requirements.txt and Playwright Chromium. Guest and signed-out local-only builds run separately. Browser check is not a required ruleset check until it is validated and the owner updates the ruleset.
- Never update visual baselines automatically. SwiftShader results are not hardware FPS acceptance.
- `run_ci.py` fails closed. A run fails on: a nonzero exit, a FAIL line, console or page errors, a missing summary, a timeout, or a suite below its minimum (unique PASS lines). It also fails if the totals fall below 178 legacy / 213 overall, if a build or server error occurs, if a required screenshot PNG is missing or has the wrong size, if a baseline is missing, or if UPDATE_BASELINES is set. Output streams per suite, and on timeout the whole process group is killed.
- Visual baselines are renderer-specific (`tests/browser/baselines/manifest.json`). When a visual check fails, the run writes `<name>-baseline/-current/-diff.png` under `artifacts/browser/screenshots/dashboard_checks/visual-review/`. Baselines are replaced only after the owner has reviewed those images.
- Local runs can use a system Chrome via `BROWSER_EXECUTABLE`. CI always uses Playwright's pinned Chromium.
- Screenshot tests use `browser_support.visual_context` (fixed clock, locale, time zone, scale). Allow an expected HTTP error only with `ExpectedErrors.expect(exact_url, status)`, never by substring or globally.
- Current state and gates: `docs/release/engineering-status.md`. Claude-specific practice: `CLAUDE.md`.
- Do not apply hosted Supabase migrations. Signed-out local fixtures and mocked cloud tests do not replace authenticated staging and cross-account acceptance.
