# Engineering status

_Last updated 2026-12-12 (Claude, PR #18). Record only verified results; say what verified each one._

## Release state
| Item | State | Verified by |
|---|---|---|
| Production | `77591d8`, frozen. Builds from `main` 85c2ea7 / 4b60928 were cancelled by the freeze | Vercel deployments API, 2026-12-12 |
| main | `4b60928` (revert of premature PR #13 merge); main recovery security review outstanding | git ls-remote |
| staging | `8e088e0` (PR #17 merged with Browser CI failing) | git ls-remote |
| Ruleset 29294875 | Active on main + staging: PR required, 0 approvals, no bypass actors, strict `verify` check. `browser-regression` **not** required yet | GitHub rulesets API |
| Release | **HOLD.** Visual acceptance pending | n/a |

## PR #18: `fix/browser-ci-acceptance` (draft)
Root causes of Browser CI run 48914164886:
1. **sprint2a console issue.** The suite's own deliberate 404 (`/studio/someone-else/vehicle`) was counted as an error. It is now allowed only for that exact URL, once, after its 404 response is observed. A negative control proves that other missing resources still fail.
2. **Dashboard tablet 7.8%.** Real layout regression: Sprint 3C.3's Manufacturers link wrapped the header onto a third row. Narrow layouts now use one horizontally scrollable link row.
3. **Light/dark/mobile ~1.3%.** Two causes:
   - The baselines came from the sandbox Chrome 153, while CI uses Chromium 160.
   - The Last Saved date was dynamic. Screenshots now run in a fixed environment (`browser_support.VISUAL_ENV`, `FIXED_TIME`).
4. **Found during this work.** On mobile, keyboard focus on a partly hidden nav link did not scroll it into view, so Manufacturers stayed off-screen. Fixed with `scrollIntoView({inline: 'nearest'})` on focus. Nav links now also have a visible focus ring.

Hosted CI on `aeed2c4`, Browser CI run 48987696476 attempt 2 (PR merge ref `0cfba61`, Chromium 160.0.8195.19):
- Browser checks: 257 passed. Every suite passes except the dashboard (76/80), whose only failures are the 4 baseline comparisons:
  - light-1408: 1.268%
  - dark-1408: 1.262%
  - tablet: 1.025%
  - mobile: 14.758%
- Runner self-tests: 32/32. Unit tests: 227/227. npm audit: 0. Console errors: 0.
- Attempt 1 of that run timed out on 3D Garage page screenshots in sprint3a/3b (30 s, software rendering). That is 1 of 5 runs so far, and attempt 2 passed 33/33 and 21/21. This is an open flakiness item, not fixed by retries.

Pending owner decision: review the baseline/current/diff images (with SHA-256 hashes in `report.json`) from the latest PR #18 Browser CI run. Then authorize, or reject, replacing the six dashboard baselines with CI-rendered images. Mobile changes intentionally: the header goes from 4 rows to 2.

## Open acceptance gates
- [ ] Dashboard visual baselines: owner review and authorization
- [ ] `browser-regression` added as a required staging check after PR #18 is green
- [ ] Manufacturer identity and specification audit (61 entries, individual evidence)
- [ ] Authenticated cloud sync, cross-account RLS and revision-conflict acceptance
- [ ] Hardware FPS (`tests/browser/fps_probe.py` on a desktop GPU and a phone-class device)
- [ ] Intermittent 30 s screenshot timeout on software-rendered 3D Garage pages (sprint3a/3b, 1 of 5 CI runs): diagnose before making browser-regression required
- [ ] main recovery security audit
- [ ] Owner approval to close Sprint 3C.3. No Sprint 3C.4 work before that.
