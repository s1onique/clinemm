# W1 route / consumer matrix — ACT-CLINEMM-CI-05-A

Evaluated by `receipts/route_and_structure_validator.py` against the ACTUAL
definitions at `ENTRY_HEAD` and at the working tree (subject). Full output:
`receipts/w3-structural-and-route-validation.txt`. These are STRUCTURAL
projections of the parsed YAML, not observed GitHub runs.

## Scenario classes (the 8 required classes → 13 executed scenarios)

| class | scenario | ENTRY wf/jobs/cells | SUBJECT wf/jobs/cells | route change |
|-------|----------|---------------------|-----------------------|--------------|
| 1 extension host src | S1 push `apps/vscode/src/...` | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs→2, same 3 cells |
| 2 sdk workspace pkg | S2 push `sdk/packages/core/src/...` | 5 / 20 / 22 | 5 / 19 / 23 | e2e 3 jobs→2, same 3 cells |
| 3 elm policy | S3 push `apps/vscode/elm/...Authority.elm` | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs→2, same 3 cells |
| 4 workflow/Factory input | S4 push `.github/workflows/quality-floor.yml` | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs→2 |
| 5 evidence file | S5 push `.factory/evidence/.../REPORT.md` | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs→2 (evidence still enters all 4 live gates) |
| 6 docs-only prose | S6 push `README.md`,`docs/notes.md` | 4 / 18 / 19 | 4 / 17 / 20 | unchanged route — no doc filter added |
| 7 unknown path | S7 push `some/unknown/path.bin` | 4 / 18 / 19 | 4 / 17 / 20 | fail-open: full qualification |
| 7 mixed product+evidence | S8 push `apps/vscode/src/a.ts`+`.factory/...` | 4 / 18 / 19 | 4 / 17 / 20 | fail-open: full qualification |
| 7 pull_request src | S9 PR `apps/vscode/src/core/x.ts` | 4 / 18 / 19 | 4 / 17 / 20 | e2e 3 jobs→2 |
| 7 pull_request unknown | S10 PR `some/unknown/path.bin` | 4 / 12 / 12 | 4 / 12 / 12 | identical (job-level `detect-changes` route unchanged) |
| 7 schedule | S11 cron | 2 / 2 / 2 | 1 / 1 / 1 | `repo-stale-issues.yml` gone; `harness-parity-drift.yml` kept |
| 7 workflow_dispatch | S12 manual dispatch on main | 15 / 48 / 51 | 15 / 47 / 52 | e2e 3 jobs→2; all dispatch interfaces preserved |
| 7 reusable call | S13 `workflow_call` | 2 / 8 / 10 | 2 / 8 / 10 | identical (`ext-vscode-test.yml`, `sdk-test.yml` callee interface unchanged) |

Class 8 (two rapid pushes / cross-branch collision / shared reusable callee) is
**not applicable** to this ACT: no `concurrency` block was added or changed.
The validator's conservation section reports that every `concurrency`,
`permissions` and secret-name declaration is unchanged, with one removal:
`repo-stale-issues.yml` (`secrets=['GITHUB_TOKEN']`, no `permissions` mapping).

## Material-change conservation (must still enter every live gate)

S1–S5, S8, S9 all show the SAME live gate set at ENTRY and SUBJECT:
`ext-vscode-test-e2e.yml`, `ext-vscode-test.yml`, `quality-floor.yml`,
`vtk-qualification-freshness.yml` (plus `sdk-test.yml` for S2). No gate was
dropped for any material change. The Windows/macOS witnesses are preserved:
the e2e matrix still expands to 3 cells (ubuntu, windows, macos) — the
per-route matrix-cell count went 19→20 only because the removed `matrix_prep`
job previously contributed a 1-cell constant producer and the inlined
`include:` list is counted directly as 3 cells in the same `e2e` job.

## Fail-open evidence

S7 (unknown path) and S8 (mixed product+evidence) take the full route: all 4
live gates fire, unchanged from ENTRY. No `paths-ignore` or `paths:` filter
exists anywhere in the corpus, so an incomplete changed-file set cannot make
the corpus skip qualification.

## Discriminators (entry vs subject)

1. **e2e activation**: every push/PR/dispatch scenario changes
   `ext-vscode-test-e2e.yml` from `triggered/3 jobs` to `triggered/2 jobs`
   (matrix_prep removed). This is the unnecessary-activation reduction.
2. **schedule**: S11 changes 2 scheduled workflows → 1 (`repo-stale-issues.yml`
   no longer starts a daily run).
3. **unchanged live entry**: every material-change scenario keeps the full live
   gate set, and S10/S13 are byte-for-byte identical in route.
