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

- The production branch is frozen. Do not merge, deploy, tag, or otherwise promote to production without explicit owner approval.
- PR #15 restores the production baseline and remains draft. Its audit checkpoint is `af0c6f4a957b76fb513d4eadbc0ee7a19ec90e70`; dependency remediation is the separate commit `671b364`.
- PR #16 contains the corrected manufacturer implementation and remains draft until owner approval. It must pass against the repaired staging merge result before merge.
- Branch protection configuration could not be changed because the authenticated GitHub integration returned `403 Resource not accessible by integration` for both `main` and `staging`.
- Required manual branch settings: pull requests, at least one independent approval, dismiss stale approvals, successful `verify` check, up-to-date branches, conversation resolution, administrator restrictions, no unauthorized bypass, force-push blocking, and deletion blocking. Playwright's actual check name may be added only after it exists and passes.
- Do not apply hosted Supabase migrations. Mocked cloud tests do not replace authenticated staging and cross-account acceptance.
