# ACT-CLINEMM-VTK-CQ-04 — Fail-Closed Continuous Qualification CI Integration

Development-time CI integration and execution qualification. Terminal disposition: **D2**
`CQ04_CI_SOURCE_QUALIFIED_HOSTED_OR_CANDIDATE_WITNESS_PENDING`.

| Location | Contents |
| --- | --- |
| `w0/custody.md` | canonical root, origin/branch, ENTRY_HEAD/TREE, protected custody, tracked status |
| `w0/preflight-environment.txt` | observed bun/node and available CI validation tooling |
| `w0/status-committed-pre.json` | read-only freshness-status inventory at ENTRY_HEAD (21 subjects) |
| `w1/ownership-adaptation.md` | W1 CI-owned ownership adaptation of the incumbent selective route |
| `w1/selective-requalify.diff` | the bounded additive diff to `selective-requalify.ts` |
| `w2/controls-census.md` | CI01–CI11 control census + incumbent regression counts |
| `w2/controls-ci-observed.txt` | raw ci-qualification suite output (14 pass / 0 fail) |
| `w2/controls-status-observed.txt` | raw incumbent status suite output (40 pass / 0 fail) |
| `w2/controls-selective-observed.txt` | raw incumbent selective suite output (17 pass / 0 fail) |
| `w2/workflow-validation.txt` | structural workflow contract validation (YAML parse) |
| `w3/genuine-run.md` | genuine local entrypoint witness at exact committed subject |
| `w3/genuine-check-human.out`, `genuine-check-outcome.json` | genuine `--mode check` output/outcome |
| `w3/genuine-prepare-candidate-human.out` | genuine `--mode prepare-candidate` REUSE outcome |
| `w3/candidate-acceptance-distinction.md` | candidate artifact vs committed acceptance boundary + handoff |
| `w4/final-report.md` | terminal report, limitations, operator action, next-ACT recommendation |
| `w4/gate-repository-hygiene.txt` | repository-hygiene gate receipt (exit 0) |
| `w4/gate-extension-typecheck.txt` | extension-typecheck gate receipt (exit 0) |
| `SHA256SUMS` | digests of the evidence files |

Scope note: CI integration is source-delivered for the ONE frozen mandatory scope
(`vtk-kernel.renewal-budget` / `RENEWAL_BUDGET_PROOF_RECEIPT`); hosted CI execution and
branch-protection enforcement are NOT observed/configured. Candidate preparation is bounded,
single-subject, reviewable-evidence-only; no committed-acceptance promotion occurs.
CQ-05 coverage expansion (VTK-10 source→compiled-artifact binding, selective Elm route) is
recommended, not opened.
