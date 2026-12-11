# Incident: unplanned production promotion (PR #3), 2026-11-27

**Severity:** low (no user data; production is behind Vercel Authentication and runs guest-only)
**Status:** contained; prevention partly applied, rest waiting on the repository owner

## What happened
- 20:32 CST — PR #3 (`staging` → `main`, title "Staging") was merged on GitHub by the owner account, producing `77591d8`.
- The Vercel project `ander-car-audio` (created earlier by the owner, production branch `main`) built and promoted `77591d8` to **production** (`ander-car-audio.vercel.app`) automatically.
- An earlier production deployment of the baseline `c6cbb59` had also been created when the project was first linked.
- The standing rule was "Do not deploy to production without approval." Neither merge was made by the development agent; the agent found the deployments when listing Vercel deployments for step 15.

## Impact
- Production serves Sprint 3A code (3D Garage) plus the vPIC seed tooling. Supabase environment variables are **not** set for production, so cloud features are off there (guest-only). No credentials were exposed.
- All deployments, including production, require Vercel team login (`ssoProtection: all_except_custom_domains`).

## Root causes
1. `main` and `staging` had no branch protection or rulesets: any merge to `main` was possible without review or CI.
2. Vercel auto-deploys the production branch on every push; nothing gated production builds.
3. Release approval lived only in written instructions, not in tooling.

## Actions
| Action | Owner | Status |
|---|---|---|
| Vercel Ignored Build Step skips every `production` build (`VERCEL_ENV=production → exit 0`) | agent | **done** (2026-11-27) |
| Stable protected staging URL `ander-car-audio-git-staging-anderpointe-ander-track-2.vercel.app` | agent | **done** (Vercel branch alias) |
| Branch protection on `main` and `staging`: PR required, `verify` check required and up to date, conversations resolved, no force-push/deletion, no admin bypass | owner | open: this agent's GitHub access cannot write protection rules |
| Release procedure: a production release is a deliberate owner action (temporarily clear the ignored build step or use `vercel promote`), recorded in CHANGELOG with the tag | owner | documented in AGENTS.md |
| Decide whether to keep or roll back the current production deployment (`77591d8`) | owner | open |
