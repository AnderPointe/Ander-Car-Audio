# CLAUDE.md: AnderAudio Studio

Shared engineering rules live in **AGENTS.md**. Read it first; this file adds only Claude-specific working practice.

## Start of every session
1. Read `AGENTS.md`, `tasks/todo.md`, `tasks/lessons.md` and `docs/release/engineering-status.md`.
2. Check GitHub, not memory, for the current state: open PRs, branch heads (`main`, `staging`, the working branch), and the latest `ci` and `Browser CI` runs. GitHub is the source of truth. Conversation context may be stale.
3. Continue existing branches and PRs. Never create a duplicate branch or a competing implementation.

## Working rules
- Write acceptance criteria before any non-trivial change (3+ steps, architecture, security, database or release controls). If a fix fails, find the root cause; don't stack speculative patches.
- For every corrected mistake: find the root cause, fix it, add a regression test, write one line in `tasks/lessons.md`, then verify.
- Only claim the level of verification you actually reached, and say which:
  - implemented;
  - locally verified (say which browser or renderer);
  - hosted-CI verified (give the run URL);
  - visually reviewed by the owner;
  - authenticated acceptance;
  - production approved.
- Be token-conscious: run targeted searches and read only relevant sections. Run focused suites while iterating and the full `npm run test:e2e` before asking for acceptance. Don't repeat passing runs without a reason.
- Never update visual baselines, merge, change rulesets, deploy, or apply hosted Supabase migrations without explicit owner authorization in the conversation.

## Local browser testing in Claude's sandbox
- Playwright's Chromium download is blocked here. Run with `BROWSER_EXECUTABLE=/usr/bin/google-chrome`.
- That renderer differs from CI's pinned Chromium. Local visual results show layout regressions; they are not CI acceptance.
- Browser checks run on SwiftShader / llvmpipe. That is never hardware FPS acceptance (use `tests/browser/fps_probe.py` on a GPU).

## Reporting
For each assignment report:
- outcome, branch and commit SHA;
- changed files and the root causes fixed;
- actual test counts and CI run URLs, plus artifact URLs;
- blockers, the next recommended action, and release status.

Keep `docs/release/engineering-status.md` current.
