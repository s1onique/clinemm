# W2 — Frozen supported route roster and selection contract

Entrypoint: `tools/formal-verification/status/selective-requalify.ts`
(schema `cq03-selective-requalification-v1`, policy `cq03-selective-policy-v1`).
Developed adjacent to the status authority and **reuses** it: the plan is built
from `evaluateStatus(...)` observations and the registered selectors; the status
authority remains the sole freshness decision-maker.

## Frozen supported route roster (7 routes)

`supportedRouteRoster()` admits ONLY a registered `GATE_KERNEL` subject that

- has a `gate-canonical-receipt-json` binding with a **complete required-input
  closure** (lockfile + both runners + proof subjects present), and
- maps to a `kernelId` present in the incumbent gate roster
  `tools/formal-verification/gate/kernels.ts`.

Each admitted route maps to the single repository-owned, allowlisted incumbent
entrypoint:

```
bash tools/formal-verification/qualify.sh --kernel <kernelId>
```

No generic interpreter, no shell/eval of receipt/manifest/status/filename content,
no arbitrary argv. The CLI builds `argv` from the repository-owned kernel id only.

Admitted routes (exactly 7):

| subjectId | entrypoint argv |
| --- | --- |
| `vtk-kernel.renewal-budget` | `--kernel renewal-budget` |
| `vtk-kernel.renewal-classification` | `--kernel renewal-classification` |
| `vtk-kernel.renewal-decision` | `--kernel renewal-decision` |
| `vtk-kernel.editor-auto-approval` | `--kernel editor-auto-approval` |
| `vtk-kernel.multi-target-aggregation` | `--kernel multi-target-aggregation` |
| `vtk-kernel.local-receipt-gate` | `--kernel local-receipt-gate` |
| `vtk-kernel.local-observed-subject` | `--kernel local-observed-subject` |

## Unsupported classes (explicit reasons, fail-closed)

`unsupportedClassReason(reg)` returns a typed reason — never a silent skip:

| Class | Reason code | Why unsupported for this ACT |
| --- | --- | --- |
| `GATE_TARGET` subject (all 6 STALE targets, e.g. `vtk-target.*`) | `UNSUPPORTED_GATE_TARGET_ROUTE` | Target receipts are not gate-kernel receipts; `parseGateTargetReceipt` never records the load-bearing toolchain identity (solver / pinned env / node / lemmascript), so the status authority classifies them `TOOLCHAIN_IDENTITY_INCOMPLETE` and they can never reach CURRENT. Requalifying cannot earn CURRENT. |
| VTK-10 Elm compiled artifact (`vtk10.elm-obligation-eligibility`) | `UNSUPPORTED_ACT_LOCAL_COMPILED_ARTIFACT` | The compiled artifact is an uncommitted, unobservable build input (`ARTIFACT_INPUT_UNOBSERVABLE`). CQ-03 does not solve VTK-10's compiled-artifact binding; no compiled-scope CURRENT or automated Elm requalification is claimed. |
| Non-gate registered subject (e.g. `vtk05.background-delivery-authority`, `vtk01.*`, `vtk-family.*`) | `UNSUPPORTED_NON_GATE_SUBJECT` | No registered gate-kernel receipt route exists (`NO_FRESHNESS_BINDING`). |
| Kernel whose registered closure is incomplete | `UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE` | Registered ≠ ready: an incomplete required-input closure is an explained non-execution. |
| Kernel whose binding is not a canonical receipt JSON | `UNSUPPORTED_ROUTE_UNKNOWN_BINDING` | No allowlisted entrypoint mapping. |
| Any subject/selection not in the frozen roster | `UNSUPPORTED_SCOPE_NOT_IN_ROSTER` | Frozen roster is exhaustive; nothing is inferred. |

## Deterministic selection decision contract

The plan combines **status × support × dependency completeness × readiness ×
explicit selection × environment** into one deterministic decision per subject:

| Applicability | Selection action | Blocking codes surfaced |
| --- | --- | --- |
| `CURRENT` | `REUSE` (zero invocations, no receipt churn) | `SELECTION_REUSE_CURRENT` |
| `STALE` | `RUN_CANDIDATE` only when explicitly selected, supported and preflighted | `SELECTION_STALE_CANDIDATE` + `BLOCKED_NOT_EXPLICITLY_SELECTED` / `BLOCKED_DRY_RUN_ONLY` / `BLOCKED_ROUTE_NOT_READY` / `ENVIRONMENT_PREFLIGHT_NOT_RUN` / `SELECTION_BATCH_LIMIT_REACHED` |
| `UNKNOWN` | `DIAGNOSE` (never treated as freshness or automatic readiness) | `SELECTION_DIAGNOSE_UNKNOWN` / `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`; optional bounded RUN only when the missing baseline is understood, the route is supported and preflight succeeds (`SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD`) |
| `NOT_QUALIFIED` | `REPORT` | `SELECTION_REPORT_NOT_QUALIFIED` |
| other/unclassified | `REPORT` | `SELECTION_REPORT_OTHER_STATUS` |

Additional fail-closed gates: `BLOCKED_DEPENDENCY_NOT_CURRENT` (an explicit
dependency that is not CURRENT blocks the dependent; no unbounded transitive
rerun), `BLOCKED_ROUTE_NOT_READY`, `ENVIRONMENT_PREFLIGHT_NOT_RUN`,
`PINNED_ENVIRONMENT_NOT_RESOLVED`, `PINNED_DAFNY_MISMATCH`,
`PINNED_SOLVER_MISMATCH`, `PINNED_NODE_MISMATCH`, `BUN_UNAVAILABLE`,
`SUBJECT_COMMIT_DRIFT`, `SUBJECT_TREE_DRIFT`, `TRACKED_WORKTREE_DIRTY`.

## Execution and acceptance policy (explicit, bounded)

- **Read-only by default.** The plan is the default output (machine JSON and
  `--human` rendering of the same records). Execution requires BOTH `--execute`
  AND an explicit `--select <subjectId>` AND `--receipt-dir <dir>`; an empty
  selection is refused (`--execute requires an explicit --select …; an empty
  selection is not success`). Unknown argument → exit 2.
- **Bounded batch.** Default `--limit 1`; explicit finite limit for a batch; serial
  execution; one attempt per selected subject. No retry loop, hidden fallback,
  polling, autonomous commit, push, CI or scheduling.
- **Real seams (defaults wired into the CLI):**
  `preflightPinnedEnvironment()` (pinned nix devShell; dafny/z3/node/bun pins
  observed, mismatch is a typed NOT-READY reason, never a silent downgrade),
  `gitDriftProbe()` (HEAD/tree must equal the executed subject and the TRACKED
  tree must be clean; foreign untracked residue is never promoted into proof),
  `spawnQualificationRunner()` (allowlisted entrypoint only, isolated temp
  `RECEIPT_OUT`, 1_800_000 ms timeout, one spawn, exit status + signal +
  `timedOut` + stdout/stderr + receipt bytes preserved).
- **Runner result ≠ acceptance.** Any nonzero exit, timeout/interruption
  (`RUNNER_TIMEOUT`, `RUNNER_INTERRUPTED`), missing receipt bytes
  (`RUNNER_NO_RECEIPT_BYTES`), malformed/incomplete receipt, or drift is an
  unaccepted outcome (`RUNNER_NONZERO_EXIT`), regardless of textual PASS fragments.
- **Successor acceptance** is produced only through `validateCandidate()`, which
  re-runs the incumbent status authority over a candidate `FixtureSnapshot` pair
  and publishes only on CURRENT for the exact declared scope. Existing receipts,
  superseded evidence and historical index entries are conserved; the supersession
  index records successor lineage; one deterministic active acceptance per
  subject/scope.
- **Exit code on `--execute`:** 0 when no subject was planned to run (REUSE-only
  batch) or when an ACCEPTED successor was published; 1 otherwise.

## Observed on the committed subject

- Read-only plan (default, `UNRUN_ENVIRONMENT_PREFLIGHT`, zero invocations):
  `plan-head.json` / `plan-head-human.txt` — 1 CURRENT→REUSE, 6 STALE targets
  `RUN_CANDIDATE` but `supported=false` (`UNSUPPORTED_GATE_TARGET_ROUTE`), 6 gate
  kernels `DIAGNOSE`, 1 NOT_QUALIFIED `REPORT`, 7 others `DIAGNOSE`/`REPORT`.
  Every subject carries `BLOCKED_NOT_EXPLICITLY_SELECTED` and
  `BLOCKED_DRY_RUN_ONLY`; nothing will execute.
- Real preflight + drift probe on the committed subject
  (`seam-preflight-and-drift-observed.json`): drift `ok=true`, environment
  `ok=true`, `selectedEnvironment = pinned-nix-flake:tools/formal-verification/flake.lock`.

