---
name: pr-restack
description: Create, update or land stacked pull requests in this repo, including retargeting after a parent merges and re-verifying the combined branch. Use when a change depends on another open PR or a parent PR in a stack has merged.
---

# Stacked PRs and restacking

Background and merge-method cautions:
[integration branch](../../../docs/development/integration-branch.md).
PR rules live in `AGENTS.md` → Commits & Pull Requests (new PRs are drafts;
small fixes such as a rebase do not reset a PR to draft).

## Open a stacked PR

1. Branch from the parent PR's branch, not `main`.
2. Open the PR as a draft with `--base <parent-branch>`, and say in the
   description which PR it is stacked on and the merge order.

## After a parent PR merges

1. `git fetch origin`. Merge commits keep ancestry; with squash or rebase merges,
   compare trees instead of assuming the stack disappeared, and never replay
   changes blindly.
2. Update the child branch from the new base (`git merge origin/main`, or rebase
   only a branch nobody else uses). Never rewrite a shared branch.
3. Retarget: `gh pr edit <number> --base main` (GitHub may do this automatically
   when the parent branch is deleted).
4. Check the PR's final diff contains only its own change.

## Re-verify before pushing

```bash
pnpm install --frozen-lockfile
pnpm --dir backend cf:typegen   # Worker types; backend build/typecheck fail without them
pnpm verify                     # format:check, lint, typecheck, test:ci, bundle:check
```

When backend or database code changed, also run `pnpm backend:check` against a
local PostGIS. CI runs `verify`, `backend-tooling` (Ubuntu and Windows),
`backend-local` and `gis-sources`; all must pass. Native acceptance is separate
(see the `native-verification` skill).

## Production

Production deploys from `main` (CD is off while `BACKEND_CD_ENABLED` is unset).
If a stacked branch was deployed ahead of merge, land the whole stack before
anyone deploys `main` manually, or the deployed behavior is lost. See the
[hosted runbook](../../../docs/development/cloudflare-backend-runbook.md).
