# W2 — Controls census (CI01–CI11) and regressions

New control tests live in `tools/formal-verification/status/ci-qualification.test.ts`
(REAL status parsing over synthetic in-memory subject/provenance seams + injected IO —
SYNTHETIC fixtures exercising the REAL production decision seam). 14 tests, 0 fail,
162 expect() calls (`controls-ci-observed.txt`).

| ID | Control | Test(s) | Observation |
| --- | --- | --- | --- |
| CI01 | Mandatory committed CURRENT | 1 | freshness PASS, stage REUSE_CURRENT, exit 0, zero gate invocations, no candidate index written; prepare-candidate is REUSE with zero churn |
| CI02 | Mandatory supported STALE | 1 | required check FAIL exit 1 zero invocations; prepare-candidate runs exactly ONE bounded invocation (`--kernel renewal-budget`), stage CANDIDATE_PREPARED, committedAcceptance=false, CI-owned acceptedByAct, ACC-CQ04-CI- prefix |
| CI03 | Mandatory understood legacy UNKNOWN | 1 | UNKNOWN not mislabelled STALE; same bounded candidate path, one invocation, committedAcceptance=false |
| CI04 | Missing/ambiguous/scope-changed/unsupported mandatory; missing provenance/env/shallow | 2 | resolveMandatoryPolicy fail-closed codes; unresolved ref BLOCKED; env preflight not-ok BLOCKED zero invocations; shallow history BLOCKED zero invocations |
| CI05 | Candidate PASS but not committed | 1 | preparation success (exit 0) distinct from required FAIL; candidate receipt+index preserved in staging; fresh check on same snapshot still FAIL |
| CI06 | Candidate failure/timeout/drift/conflict | 2 | timeout/nonzero → FAILED, no accepted index; pre-run drift BLOCKED zero invocations; post-run drift/index custody conflict → FAILED, no accepted receipt |
| CI07 | Exact revision and input correspondence | 1 | outcome bound to evaluated commit/tree; unresolved refused (CI04); unrelated non-closure change keeps closure agreeing → REUSE zero invocations |
| CI08 | Invocation ownership and output conservation | 2 | run-owned CI ownership, staged files confined to staging dir, prior acceptance superseded, OTHER entry untouched, no sealed ACT root / prior receipt written; sink confines basenames, refuses empty destination |
| CI09 | Scope boundary | 1 | mandatory subject/scope exist in real registrations; new subject not auto-enrolled; report-only roster flags conservation control and keeps whole roster visible |
| CI10 | Trust/permissions and workflow contract | 1 | workflow YAML parsed: triggers pull_request/push[main]/workflow_dispatch, permissions contents:read only, no write/secrets, finite timeouts 20/45, fetch-depth 0, no git commit/push/merge, candidate `if` restricted to push-main/dispatch-main, prepare-candidate mode, no arbitrary `--kernel` |
| CI11 | Newly committed valid successor / repeat | 1 | committed accepted-index successor → CURRENT, repeat check PASS with ZERO invocations, repeat prepare-candidate REUSE; candidate-only fixture remains not CURRENT |

## Incumbent regressions (actual counts)

- `freshness-status.test.ts`: 40 pass / 0 fail (`controls-status-observed.txt`).
- `selective-requalify.test.ts`: 17 pass / 0 fail (`controls-selective-observed.txt`).
- `ci-qualification.test.ts`: 14 pass / 0 fail (`controls-ci-observed.txt`).
- Combined run: 71 pass / 0 fail.
