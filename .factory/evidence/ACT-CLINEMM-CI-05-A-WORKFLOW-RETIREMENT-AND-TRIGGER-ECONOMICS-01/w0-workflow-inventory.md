# W0 workflow inventory — ACT-CLINEMM-CI-05-A

Base: `ENTRY_HEAD=60a164ac3875aef7753df8f66a54bcdaf8e9207b`, 19 files under
`.github/workflows/`. Every row below was parsed from the actual YAML with a
loader that treats `on` as the event map (see
`receipts/route_and_structure_validator.py`). Job IDs are the actual job IDs;
matrix cells are the number of cells the job expands to.

Required-check status: no required status check / required workflow is
configured on `refs/heads/main` (ruleset 21037630 carries only
`non_forward` → `non_fast_forward`; classic protection `enabled=false`,
`contexts=[]`, `checks=[]`). See `receipts/w0-remote-authority.txt`.

## Local files present at ENTRY_HEAD (19)

| # | file | owner | events | jobs (matrix cells) | runners / matrix | caller / callee | publication or write side effect | disposition |
|---|------|-------|--------|---------------------|------------------|-----------------|----------------------------------|-------------|
| 1 | cli-publish.yml | upstream inherited | workflow_dispatch | publish-main, publish-nightly | ubuntu + Windows signing action | uses `./.github/actions/sign-windows-cli` | publishes CLI releases (GitHub releases, npm) + telemetry/Slack | PARK_OPERATOR |
| 2 | desktop-publish.yml | upstream inherited | workflow_dispatch | validate, build, build-windows, build-linux(3), release, announce-nightly | macOS / ubuntu / windows | none | Tauri desktop release, signing, Slack | PARK_OPERATOR |
| 3 | desktop-test.yml | upstream inherited (fork keeps desktop app) | pull_request, push, workflow_dispatch | dmg-background, windows-installer | ubuntu | none | none (build/test only) | REVIEW (KEEP) |
| 4 | ext-vscode-ab-package.yml | upstream inherited | workflow_dispatch | preflight, test-next, test-legacy, build, publish | ubuntu (+matrix) | `uses: ./.github/workflows/ext-vscode-test.yml` | publishes Marketplace/OpenVSX (VSCE_PAT/OVSX_PAT) in `publish` | PARK_OPERATOR |
| 5 | ext-vscode-publish-legacy.yml | upstream inherited | workflow_dispatch | test, publish | ubuntu | none | Marketplace/OpenVSX publish (VSCE_PAT/OVSX_PAT) | PARK_OPERATOR |
| 6 | ext-vscode-publish-nightly.yml | upstream inherited | workflow_dispatch | test, publish | ubuntu | `uses: ./.github/workflows/ext-vscode-test.yml` | Marketplace/OpenVSX nightly publish | PARK_OPERATOR |
| 7 | ext-vscode-publish-stable.yml | upstream inherited | workflow_dispatch | test, publish | ubuntu | `uses: ./.github/workflows/ext-vscode-test.yml` | Marketplace/OpenVSX stable publish + release | PARK_OPERATOR / CI-05-B |
| 8 | ext-vscode-publish.yml | upstream inherited | workflow_dispatch | preflight, test, build, publish | ubuntu | `uses: ./.github/workflows/ext-vscode-test.yml` | Marketplace/OpenVSX publish; upstream identity assertions | PARK_OPERATOR / REWORK_CI05B |
| 9 | ext-vscode-test-e2e.yml | upstream inherited (modified here) | pull_request, push, workflow_dispatch | detect-changes; ~~matrix_prep~~; e2e (3 cells) | ubuntu / windows / macos | none | none (artifact upload only, `GITHUB_TOKEN`) | KEEP + job removal (W2) |
| 10 | ext-vscode-test.yml | upstream inherited (fork authority) | pull_request, push, workflow_call, workflow_dispatch | detect-changes, quality-checks, vscode-test, test-platform-integration, test, qlty | ubuntu (+matrix) | `workflow_call` callee of #4, #6, #7, #8 | none beyond `GITHUB_TOKEN`; qlty coverage upload via QLTY_COVERAGE_TOKEN | KEEP |
| 11 | harness-parity-drift.yml | fork-owned | schedule (cron `37 7 * * 1`), workflow_dispatch | drift-report | ubuntu | none | read-only report | KEEP |
| 12 | quality-floor.yml | fork-owned | pull_request, push, workflow_dispatch | coverage-ratchet, board-validator, ledger-authority | ubuntu | none | none (`GITHUB_TOKEN`) | KEEP |
| 13 | repo-delete-agent-promo-comments.yml | upstream inherited | issue_comment | delete | ubuntu | none | deletes issue comments | PARK_OPERATOR (inert: `has_issues=false`) |
| 14 | repo-label-issues.yml | upstream inherited | issues | label | ubuntu | none | labels issues | REVIEW (inert: `has_issues=false`) |
| 15 | repo-stale-issues.yml | upstream inherited | schedule (cron `30 1 * * *`) | close-issues | ubuntu | none | closes stale issues; `GITHUB_TOKEN` | RETIRE_SOURCE (executed, W2) |
| 16 | repo-strip-agent-badges.yml | upstream inherited | pull_request_target | strip | ubuntu | none | pushes commits to PR branches | REVIEW (inert risk: `has_issues=false` + write on PR) |
| 17 | sdk-publish.yml | upstream inherited | workflow_dispatch | test, publish-sdk | ubuntu | `uses: ./.github/workflows/sdk-test.yml` | publishes SDK packages | PARK_OPERATOR |
| 18 | sdk-test.yml | upstream inherited (fork authority) | pull_request, push, workflow_call, workflow_dispatch | quality-checks, test | ubuntu | `workflow_call` callee of #17 | none (`GITHUB_TOKEN`) | KEEP |
| 19 | vtk-qualification-freshness.yml | fork-owned | pull_request, push, workflow_dispatch | qualification-freshness, qualification-candidate, qualification-enrolled-check, qualification-enrolled-candidate, qualification-enrolled-publication, runner-admission | ubuntu | none | qualification evidence writes | KEEP (failure repair belongs to CQ) |

## Remote-observed / hosted entries (not source files here)

| entry | observation | disposition |
|-------|-------------|-------------|
| `pages build and deployment` | observed once in the W1 run sample (dynamic / GitHub-managed); `has_pages=true`; no source file under `.github/workflows/` | KEEP/GENERATED — Pages configuration untouched |
| remote workflow registry | `gh workflow list --all` was PARTIAL (omitted `quality-floor`, `harness-parity-drift`, `vtk-qualification-freshness`) and the remote set contains names absent from this checkout | UNAVAILABLE as registry; no remote mutation performed |

## Historical entries absent now (ALREADY_RETIRED)

| entry | evidence | note |
|-------|----------|------|
| `ext-jb-test-integration` (JetBrains integration workflow) | absent from `.github/workflows/` at ENTRY_HEAD; CI-01 reported D1 retirement of JetBrains workflow/form/label | ALREADY_RETIRED; **not** restored. The JetBrains classification in `repo-label-issues.yml` was already removed by CI-01 |

## Caller / callee graph at subject

```
ext-vscode-ab-package.yml    --workflow_call--> ext-vscode-test.yml
 ext-vscode-publish-nightly.yml --workflow_call--> ext-vscode-test.yml
 ext-vscode-publish-stable.yml  --workflow_call--> ext-vscode-test.yml
 ext-vscode-publish.yml         --workflow_call--> ext-vscode-test.yml
 sdk-publish.yml                --workflow_call--> sdk-test.yml
 cli-publish.yml                --local action--> ./.github/actions/sign-windows-cli
```
No workflow in the corpus uses `workflow_run`, and none is triggered by or
consumes an artifact produced by another workflow (verified with
`grep -rn 'workflow_run\|workflow_call\|uses: ./\.github' .github/workflows/`,
receipt `receipts/w2-dependency-and-interface-graph.txt`).

`repo-stale-issues.yml` consumer check at ENTRY_HEAD: `git grep` found ONLY
self-reference plus two *historical inventory/baseline* data files
(`factory/baselines/file-size.csv`, `factory/inventories/harness-parity/*.leaves.tsv`).
Those are frozen inventory records, not callers; they were NOT edited.

`matrix_prep` consumer check at ENTRY_HEAD: referenced only inside
`ext-vscode-test-e2e.yml` itself (definition line 62, `needs:` line 74, and
`fromJson(needs.matrix_prep.outputs.matrix)` line 79). No other file in the
repository referenced it.
