# ACT-CLINEMM-CI-05-A — Workflow Retirement and Trigger Economics

- **ACT_ID**: `ACT-CLINEMM-CI-05-A-WORKFLOW-RETIREMENT-AND-TRIGGER-ECONOMICS-01`
- **Disposition**: `D1 CI05A_WORKFLOW_ECONOMICS_SOURCE_QUALIFIED`
- **Repository / branch**: `s1onique/clinemm` · `main`
- **ENTRY_HEAD**: `60a164ac3875aef7753df8f66a54bcdaf8e9207b`
- **ENTRY_TREE**: `1f8f0e67208d1ecdecb6a4d9be4586afc434fc46`
- **SUBJECT_HEAD**: `376132c4bf3d2919a45623f9b6573c38f981a3dc` (source delta commit)
- **SUBJECT_TREE**: `0be8c1d7004b3adfc3b0caa1c8d36ee784e48560`
- **Scope**: source qualification only. No push, dispatch, remote workflow
  enable/disable, remote setting, release, tag, packaging, publish, secret or
  credential change, and no installation of tooling.

## 1. What changed (source delta, one commit)

Commit `376132c4bf3d2919a45623f9b6573c38f981a3dc`:

1. `.github/workflows/ext-vscode-test-e2e.yml` — removed the `matrix_prep` job
   (an `ubuntu-latest` job whose only purpose was to echo the constant
   `[{"runner":"ubuntu"},{"runner":"windows"},{"runner":"macos"}]` back through
   a job output) and inlined the same three `include` entries into the `e2e`
   job's matrix; `needs: [detect-changes, matrix_prep]` → `needs:
   [detect-changes]`. Job IDs `detect-changes` and `e2e` are preserved, the
   matrix cells are unchanged (ubuntu, windows, macos), and the Windows
   witness required by CI-04 is intact.
2. `.github/workflows/repo-stale-issues.yml` — deleted. Inherited upstream
   housekeeping on a daily `schedule`. The fork has `has_issues=false`, so the
   schedule could do nothing; `git grep` at ENTRY_HEAD found no caller, no
   `workflow_run`/artifact consumer and no required check referencing it
   (only self-reference and frozen historical inventory/baseline data files,
   which were not touched).

Blob ids: `ext-vscode-test-e2e.yml` ENTRY `a3ad7809f0df2d833ec8c19f34b0c720befb81a0`
→ SUBJECT `6bbc0ffd7eb22fdba6fc6168c32f386ae4f2affd`; removed
`repo-stale-issues.yml` ENTRY `f0a33a8fc8deaab83b1c22a187c605072680937e`.

Rollback: `git revert 376132c4bf3d2919a45623f9b6573c38f981a3dc` (or
`git checkout 60a164ac3875aef7753df8f66a54bcdaf8e9207b --
.github/workflows/`).

## 2. Why no trigger narrowing was applied

- The corpus has **no** `paths`/`paths-ignore` filters; three workflows
  (`ext-vscode-test`, `ext-vscode-test-e2e`, `quality-floor`) fire on every
  push (~296 each in the 5-day W1 sample).
- Remote authority shows **no required status checks** on `refs/heads/main`
  (ruleset 21037630 carries only `non_fast_forward`; classic protection
  `enabled=false`, `contexts=[]`, `checks=[]`). A workflow-level path filter
  therefore cannot leave a required check pending — it could only **drop a
  gate**.
- `.factory/**`, `factory/**`, `docs/**` and generated trees are consumed by
  hygiene, qualification and harness-parity inputs; a blanket `paths-ignore`
  for them would silently drop qualification for exactly the evidence-only
  changes that must be checked. Evidence-only changes are explicitly not
  treated as inert (route class 5).
- The e2e workflow already routes at job level via `detect-changes`; that
  route is preserved unchanged.
- `concurrency` was not introduced: same-ref deduplication would need
  cancellation semantics that could discard a deliberately selected SHA's
  required witness, and the ACT forbids new cancellation unless demonstrably
  safe.

Result: the ACT delivers a **provable, structural** activation reduction
(removed constant-matrix job + removed inert daily schedule) without weakening
any gate, and hands the trigger-economics decision that remains to the
operator (see §7).

## 3. Measured baseline (W1)

- 30-day window `created>=2026-11-21`: GitHub reports `total_count=2500` runs.
- Newest 1000 runs sampled (2026-12-16T08:20Z … 2026-12-21T08:24Z, ~5 days)
  before the unauthenticated GitHub rate limit (60 req/h) was exhausted.
  Sample: `receipts/w1-baseline-runs-sample.tsv`.
- Per workflow/event in the sample: `ext-vscode-test` push 296 (all failure);
  `ext-vscode-test-e2e` push 296 (156 cancelled, 139 failure, 1 pending);
  `quality-floor` push 296 (288 failure, 5 cancelled, 3 pending);
  `vtk-qualification-freshness` push 78 (+2 dispatch); `sdk-test` push 25;
  `repo-stale-issues` schedule 6 (all success); `pages build and deployment`
  1. No PR runs, no publisher runs, no `desktop-test` runs observed.
- **Cost**: billed minutes / runner consumption are **NOT_EXECUTED /
  UNAVAILABLE** (no billing telemetry was read; wall-clock is not billed
  minutes). No savings figure is claimed.
- The ~296 push runs per workflow all failing is a **pre-existing** gate
  failure (recorded, not repaired in this ACT).

## 4. Structural before/after (per route scenario)

Evaluated from the parsed definitions by `receipts/route_and_structure_validator.py`
(see `w1-route-consumer-matrix.md` and
`receipts/w3-structural-and-route-validation.txt`):

| scenario | ENTRY wf/jobs/cells | SUBJECT wf/jobs/cells | discriminator |
|----------|---------------------|-----------------------|---------------|
| push extension-host src | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs → 2 |
| push sdk package | 5 / 20 / 22 | 5 / 19 / 23 | e2e 3 jobs → 2 |
| push elm policy | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs → 2 |
| push workflow file | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs → 2 |
| push evidence file | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs → 2 |
| push docs prose only | 4 / 18 / 19 | 4 / 17 / 20 | unchanged route (no doc filter) |
| push unknown path | 4 / 18 / 19 | 4 / 17 / 20 | fail-open to full qualification |
| push mixed product+evidence | 4 / 18 / 19 | 4 / 17 / 20 | fail-open to full qualification |
| pull_request src | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs → 2 |
| pull_request unknown path | 4 / 12 / 12 | 4 / 12 / 12 | identical |
| schedule | 2 / 2 / 2 | 1 / 1 / 1 | repo-stale-issues retired |
| workflow_dispatch on main | 15 / 48 / 51 | 15 / 47 / 52 | e2e 3 jobs → 2 |
| workflow_call | 2 / 8 / 10 | 2 / 8 / 10 | identical (callee interfaces preserved) |

Declared jobs overall: 19 workflows / 52 jobs → 18 workflows / 50 jobs.
Per-event activations: e2e run activation had 5 jobs (detect-changes +
matrix_prep + 3 matrix cells) → 4 jobs (detect-changes + 3 cells).

Assumptions / unaffected cases: cells for push/PR differ from ENTRY by +1 only
because the inlined `include:` list is counted directly (3) whereas the entry
resolved the echoed constant (3) plus the separate 1-cell `matrix_prep` job.
`sdk-test`, `ext-vscode-test`, `quality-floor`, `vtk-qualification-freshness`,
`harness-parity-drift`, `desktop-test` routes are unchanged for every scenario.

## 5. Gate / interface conservation

- Live gate set for every material change is unchanged (see §4 and
  `w1-route-consumer-matrix.md`).
- Aggregate check/job names preserved: every surviving workflow keeps its
  exact job IDs; only the redundant `matrix_prep` job id is gone (it produced
  no check that any consumer referenced).
- `workflow_call` interfaces of `ext-vscode-test.yml` and `sdk-test.yml` are
  untouched; all four `ext-vscode-*` callers and `sdk-publish.yml` still resolve.
- `permissions`, `concurrency`, schedule crons and secret **names** are
  unchanged for every surviving workflow (validator conservation section
  prints no CHANGED line). The only removed secret reference belongs to the
  deleted `repo-stale-issues.yml` (`GITHUB_TOKEN`).
- No new write/publish path: no publisher workflow was modified, enabled or
  made manually runnable; publisher workflows remain `workflow_dispatch`-only,
  exactly as at ENTRY_HEAD.
- No pipeline test content, coverage threshold, Elm authority, protected
  oracle bytes, production code, protocol/version identity, or permission
  policy was changed. Frozen evidence and historical inventories untouched.

## 6. Executable qualification (W3)

See `w3-commands-and-exits.md`. Summary: `git diff --check` 0;
`bun test ./factory/scripts/repository-hygiene.test.ts` 0 (9 pass);
`bun run verify:repository-hygiene` 0; `python3 -m unittest discover -s
scripts/tests -p test_quality_floor_workflow.py` 0 (21 tests); `bun test
factory/scripts/harness-parity/` 0 (79 pass); workflow structural/route
validator 0 with 0 validation problems; `cd apps/vscode && bun run check-types`
0 at both ENTRY_HEAD (clean) and the committed subject.

**actionlint: NOT_AVAILABLE** (not installed, install forbidden). Residual
limitation: expression bodies and third-party action input schemas are not
deep-validated; structural checks stated above were applied instead.

## 7. Operator-only checklist (reversible; NOT executed here)

Conditional on a fresh rule/context/caller check, because the remote workflow
registry is UNAVAILABLE (`gh workflow list --all` was partial). Never include
KEEP/REVIEW workflows.

| # | workflow (filename) | state at ACT close | action | rollback | condition |
|---|---------------------|--------------------|--------|----------|-----------|
| 1 | `cli-publish.yml` | enabled, workflow_dispatch only | `gh workflow disable cli-publish.yml` | `gh workflow enable cli-publish.yml` | confirm no required check and no fork release consumer |
| 2 | `desktop-publish.yml` | enabled, workflow_dispatch only | `gh workflow disable desktop-publish.yml` | `gh workflow enable desktop-publish.yml` | same |
| 3 | `sdk-publish.yml` | enabled, workflow_dispatch only | `gh workflow disable sdk-publish.yml` | `gh workflow enable sdk-publish.yml` | same |
| 4 | `ext-vscode-ab-package.yml` | enabled, workflow_dispatch only | `gh workflow disable ext-vscode-ab-package.yml` | `gh workflow enable ext-vscode-ab-package.yml` | same |
| 5 | `ext-vscode-publish-legacy.yml` | enabled, workflow_dispatch only | `gh workflow disable ext-vscode-publish-legacy.yml` | `gh workflow enable ext-vscode-publish-legacy.yml` | same |
| 6 | `ext-vscode-publish-nightly.yml` | enabled, workflow_dispatch only | `gh workflow disable ext-vscode-publish-nightly.yml` | `gh workflow enable ext-vscode-publish-nightly.yml` | same |
| 7 | `ext-vscode-publish-stable.yml` | enabled, workflow_dispatch only | `gh workflow disable ext-vscode-publish-stable.yml` | `gh workflow enable ext-vscode-publish-stable.yml` | same |
| 8 | `ext-vscode-publish.yml` | enabled, workflow_dispatch only | `gh workflow disable ext-vscode-publish.yml` | `gh workflow enable ext-vscode-publish.yml` | same; rework belongs to CI-05-B |
| 9 | `repo-delete-agent-promo-comments.yml` | enabled, issue_comment | `gh workflow disable repo-delete-agent-promo-comments.yml` | `gh workflow enable repo-delete-agent-promo-comments.yml` | `has_issues=false` makes it inert |
| 10 | `repo-strip-agent-badges.yml` | enabled, pull_request_target | `gh workflow disable repo-strip-agent-badges.yml` | `gh workflow enable repo-strip-agent-badges.yml` | considers disabling first: write on PR branches |

REVIEW (do NOT blanket-disable): `repo-label-issues.yml`, `desktop-test.yml`.
KEEP: `ext-vscode-test.yml`, `ext-vscode-test-e2e.yml`, `quality-floor.yml`,
`sdk-test.yml`, `vtk-qualification-freshness.yml`, `harness-parity-drift.yml`,
and GitHub-managed Pages (`pages build and deployment`).

Recommendation: push the qualified source by the operator's usual route and
observe a fresh run at the repaired head; do not rerun a historical SHA.

## 8. Hosted status and remaining proof

- Hosted/hosted-runtime observation: **NOT_EXECUTED**. No push, dispatch or
  remote mutation. No hosted run was simulated or claimed.
- Billed-minute / runner-consumption savings: **NOT_EXECUTED / UNAVAILABLE**.
- Complete remote workflow registry and per-workflow enabled state:
  **UNAVAILABLE** (partial listing + rate limit).
- Remote `main` SHA `7b5cb9c1755744c62129196844ab457d3957e0d0` ancestry vs local
  HEAD: **UNRESOLVED** (no fetch/reset performed, as required).
- Pending witnesses belong to other ACTs and were NOT repaired here: CI-02
  Electron testbed run; CI-03/C1 network-capable Elm acquisition witness;
  CI-04 actual Windows checkout witness; CQ Nix/SDK/toolchain qualification.
- Pre-existing: ~296 push runs per workflow all failing in the W1 sample.

## 9. Custody at close

- Clean tracked tree at SUBJECT_HEAD plus the evidence-only commit; 2 protected
  stashes and 13 registered worktrees preserved (see `receipts/w0-git-custody.txt`).
- Evidence root: `.factory/evidence/ACT-CLINEMM-CI-05-A-WORKFLOW-RETIREMENT-AND-TRIGGER-ECONOMICS-01/`;
  digest manifest: `SHA256SUMS` (verified before settlement).

## 10. CI-05-B handoff (not started here)

- Upstream publisher `ext-vscode-publish.yml` invocation: `workflow_dispatch`
  only, jobs `preflight`, `test` (via `uses: ./.github/workflows/ext-vscode-test.yml`),
  `build`, `publish`; publish uses `secrets.VSCE_PAT` and `secrets.OVSX_PAT`
  and asserts upstream Marketplace identity (a mismatch for this fork).
  Sibling publishers `ext-vscode-publish-{legacy,nightly,stable}.yml` and
  `ext-vscode-ab-package.yml` share the same identity/publish pattern;
  `cli-publish.yml` / `desktop-publish.yml` / `sdk-publish.yml` publish via
  `GITHUB_TOKEN` releases, Azure Trusted Signing, Apple/Tauri signing and Slack.
- Confirmed reusable test interface for a future fork-owned manual artifact
  build: `ext-vscode-test.yml` exposes `workflow_call` (callers supply their
  own jobs; it stays a reusable callee), and `sdk-test.yml` exposes
  `workflow_call` for SDK consumers.
- No publication route, credential substitution or artifact delivery is
  implied by this handoff.
