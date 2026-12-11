# Test run: dashboard review corrections (2026-12-07)

These are raw logs from this run. They are kept so the results can be checked without re-running anything.

| Suite | Build | Pass | Fail |
|---|---|---|---|
| sprint2a_checks.py | guest | 26 | 0 |
| sprint2b_checks.py | guest | 16 | 0 |
| sprint3a_checks.py | guest | 33 | 0 |
| sprint3b_checks.py | guest | 21 | 0 |
| sprint3c_checks.py | guest | 22 | 0 |
| dashboard_checks.py | guest | 58 | 0 |
| auth_checks.py | public Supabase env | 15 | 0 |
| **Browser total** | | **191** | **0** |
| vitest | n/a | 207 tests / 13 files | 0 |

Notes:
- `sprint2a` logs one console 404. This is expected: that suite requests an unknown build id on purpose and asserts the 404.
- The dashboard pixel diffs mask the WebGL canvas. Unmasked page and vehicle captures for every viewport are in `docs/design/dashboard/`. Each viewport also has a check that the vehicle actually rendered.
- `fps-software-baseline.json` was measured with a software renderer (llvmpipe). It shows that `tests/browser/fps_probe.py` works. It is **not** a hardware acceptance result: 60/30 FPS must still be measured on real GPUs.
- CI warning DEP0169 (`url.parse()`): it comes from the GitHub `actions/setup-node` cache step (alongside DEP0040 `punycode`), after "Cache saved". It does not come from this project's dependencies. With `--trace-deprecation` it does not reproduce in `npm ci`, `vitest` or `next build`. No change made.
