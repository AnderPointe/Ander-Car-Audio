# AGENTS.md — AnderAudio Studio

Canonical application: Sprint 2B-R2 (v0.2.2). Do not create competing implementations or ZIP-based forks.

## Commands
- `npm run verify` — typecheck, unit tests (vitest), production build. Must pass before any merge.
- Browser checks: `python tests/browser/sprint2a_checks.py` and `sprint2b_checks.py` against `next start -p 3123`.

## Branches
- `main` — release baseline; protected, CI required. No production deploys without owner approval.
- `staging` — integration branch; deploys to the protected Vercel preview.

## Hard rules
- Internal geometry is 1:1 metric (mm, litres); scene units are metres, Y-up, forward −Z.
- Never fabricate vehicle measurements or manufacturer specifications. Unknown stays unknown.
- Never present estimated geometry as verified. Missing dimensions ⇒ ineligible for verified fitment/fabrication.
- Manual component selection never bypasses electrical safety checks.
- Never weaken tests, the export gate, or the catalog `recommendable` gate. Exports are never labelled CNC-ready.
- Heavy CAD work runs in Web Workers. Targets: 60 FPS desktop, ≥30 FPS mobile reference.
- Frontend uses only the Supabase URL + publishable key. Never ship service-role/secret keys.
- Add catalog products; do not replace the verified 20-SKU baseline.
- Do not modify unrelated Anderpointe projects (other Supabase/Vercel projects in the same org/team).

## Trackers
Keep `tasks/todo.md`, `tasks/lessons.md` and `CHANGELOG.md` current.
