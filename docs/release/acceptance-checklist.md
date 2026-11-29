# Release acceptance — Sprint 2B/3A close-out, then 3B + 3C.1 integration

Production stays frozen throughout (Vercel Ignored Build Step skips `production`). Agents never merge into `main`.

## A. Manual gates (owner)

| # | Gate | How to verify | Result |
|---|---|---|---|
| 1 | Branch protection on `main` and `staging` | Settings → Branches: PR required, `verify` required + up to date, conversations resolved, no force-push/deletion, no admin bypass. `gh api repos/AnderPointe/Ander-Car-Audio/branches/staging --jq .protected` → `true` | ☐ |
| 2 | Baseline tag | `git tag v0.2.2 c6cbb59 && git push origin v0.2.2`; `git ls-remote --tags origin v0.2.2` shows `c6cbb59…` | ☐ |
| 3 | Supabase auth redirects (narrow) | Site URL `https://ander-car-audio-git-staging-anderpointe-ander-track-2.vercel.app`; redirect URLs `http://localhost:3000/auth/confirm**` and `https://ander-car-audio-git-staging-anderpointe-ander-track-2.vercel.app/auth/confirm**` only. A PR preview needs its own explicitly added callback, removed afterwards. | ☐ |
| 4 | NHTSA import (fingerprint-locked) | From `staging`: `npx tsx scripts/seed-vehicles-vpic.ts` → review `tmp/vpic-vehicles.json` + printed SHA-256 → `… --from-file tmp/vpic-vehicles.json --expect-sha256 <hash> --write`. Then confirm `2018 Ford Expedition MAX Platinum` unchanged (3 ground points, `source = manual`). | ☐ |
| 5 | Authenticated staging acceptance | Section B, on the stable staging URL | ☐ |
| 6 | Desktop ≥ 60 FPS | 3D Garage → Showroom → *Performance readout*; record FPS and p95 in each camera zone and lighting preset; note GPU/browser | ☐ |
| 7 | Mobile ≥ 30 FPS | Same on the mobile reference device; note quality tier shown (reduced is expected) | ☐ |

## B. Authenticated acceptance (stable staging URL)

1. Pass Vercel Authentication.
2. Request a magic link; open it in the **same** browser → lands on *My builds*.
3. *New cloud build* → opens `/studio/<uuid>/vehicle`.
4. Change enclosure dimensions → status shows *Saving…* then *Saved to cloud · rev N*.
5. Refresh → the change is restored.
6. Open the same build in a second tab; edit in tab 2; edit in tab 1 → tab 1 shows the conflict; check each choice: *Load cloud version*, *Keep mine*, *Save mine as a copy*.
7. Open `/studio/local`, make a browser build, *Save this build to my account* → confirm dialog names the account → cloud copy opens; `/studio/local` still has the original.
8. Year/Make/Model/Trim selector: choose a vehicle → HUD label, 3D Garage shell and fit status update together.
9. Edit, then *Sign out* immediately → pending edit is saved first (or the panel asks you to resolve).
10. Second account (different email): open account 1's build URL → 404; *My builds* shows none of account 1's builds.
11. Amp Rack (after PR #7): add parts, save, refresh in a second tab → rack restored from the cloud.
12. Parts & Exports (after PR #8): status/budget persist across refresh; CSVs download.

## C. Integration sequence (agent, after A + B pass)

1. Re-check PR #7 (`feat/sprint-3b-amp-rack`): CI `verify`, Vercel Security Review, no open review comments. Mark ready, merge into `staging` (squash).
2. Retarget PR #8 to `staging`; merge `staging` into `feat/sprint-3c-export-center` (resolves the squash); rerun locally: typecheck, `npm test`, build, all browser suites (2A, 2B, 3A, 3B, 3C with cloud off; auth with cloud on).
3. Wait for CI `verify` + Vercel Security Review on #8; merge (squash).
4. Verify the protected staging deployment of the merge commit: open each section, 3D Garage renders, rack + exports work, no console errors; run section B items 11–12 on staging.
5. Start Sprint 3C slice 2 from a fresh `staging` branch. Slice 3 (share links) waits for slice 2 and a reviewed migration.

**Rollback:** both PRs are squash-merged; revert the squash commit on `staging` via PR. Production is unaffected (frozen).

## D. Automated baseline at hand-off (integrated branch `feat/sprint-3c-export-center`)

| Suite | Result |
|---|---|
| Unit (vitest 5) | 199/199 |
| Browser 2A / 2B / 3A / 3B / 3C (cloud off) | 26 / 16 / 33 / 21 / 22 |
| Browser auth (cloud on, signed out) | 15 |
| `npm audit` (all deps) | 0 vulnerabilities |
| Typecheck, production build | pass |
