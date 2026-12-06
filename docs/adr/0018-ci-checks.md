# ADR-0018 · CI: free checks on every pull request

**Date:** December 6, 2026 · **Status:** Accepted · **Decided by:** Preeti (backlog G2)

## Context

Until now, lint, type check, unit tests, build and the dependency audit ran only on my computer before each pull request. Nothing stopped a change from being merged if a step was skipped. Every merge to `main` goes live on Vercel within a minute (ADR-0015), so a broken change would reach the live site straight away. NFR-M3 asks for pull requests "with CI passing".

## Decisions

| Question | Options | Preeti's choice |
|---|---|---|
| Which checks run on GitHub | Free checks only; free checks plus the AI answer evals | **Free checks only** |
| Can a pull request be merged when a check fails | Block the merge until checks pass; only show the results | **Block the merge** |

## How it works

- **Workflow** `.github/workflows/checks.yml`, job name **"Lint, types, tests, build, audit"**. It runs on every pull request to `main` and on every push to `main`:
  1. `npm ci`: installs the exact versions in `package-lock.json`.
  2. `npm run lint`, then `npm run typecheck`, then `npm test`, then `npm run build`.
  3. `npm audit --audit-level=moderate`: fails on any known moderate, high or critical vulnerability, in dev dependencies too.
- **No secrets.** The build never contacts Supabase or OpenRouter: their values are read only when a request comes in. This was tested in a clean copy with no `.env.local`, and every step passed.
- **Least privilege.** The workflow's GitHub token is read-only (`contents: read`) and is not kept after checkout. A newer push to the same branch cancels the older run.
- **AI answer evals stay manual.** They need the OpenRouter key and spend credit, so I run them against the local server before each pull request and report the result in the PR, as before.
- **Blocking the merge** is a GitHub setting, not a file: Preeti adds the check to the "protect main" ruleset after this pull request is merged. The steps are in [docs/setup/github-required-checks.md](../setup/github-required-checks.md). The ruleset keeps its admin bypass for emergencies.

## Consequences

- A pull request shows a green tick or a red cross from GitHub, and a red cross stops the merge.
- Dependabot pull requests are checked the same way, so a dependency update that breaks the build can't be merged by mistake.
- About 2 minutes of GitHub Actions time per run, within the free allowance for a public repository.
- The actions are pinned by major version (`@v5`), not by commit. That is simpler to keep current, at the cost of trusting the publisher's tag.
