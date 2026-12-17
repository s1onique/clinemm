# ACT-CLINEMM-VTK-BWA-01 — W0 Reconnaissance

**Date:** 2026-12-17
**Status:** W0/W1 complete (honest stop — see terminal-report.md)

## 1. Entry state (observed)

| Item | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` (tracking `origin/main`) |
| `ENTRY_HEAD` | `b5aaed65878527a45645ffc21e5b3a4a1fa21f0a` |
| `ENTRY_TREE` | `a661dbd2fcfdcec5a8d6e7a6387da132e26e2c75` |
| `git status --porcelain` | empty (clean) |
| Active Git ops | none |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` (preserved) |

## 2. Incident archive reconciliation

| Item | Observed |
| --- | --- |
| Archive | `~/Downloads/clinemm-incident-manual-incident-mxrilaos-1-q74ws2.zip` |
| SHA-256 (matches ACT) | `573d13e462ee43937f25b2b38c070d8a85dab0fdfc601d0c722b3cac16d25714` |
| `build-identity.sourceHead` | `0b8e1670b95ab1e25cf70c67865271253244c0a7` |
| Incident HEAD relation | **ABSENT** — `git cat-file -t 0b8e1670…` fails; `merge-base --is-ancestor … HEAD` ⇒ NOT_ANCESTOR |
| Archive verdict | `CAPTURE_INSUFFICIENT` (archive `summary.json`) |
| Record loss | `recordCount=1410`, `omissionCount=2` |
| `evidence-execution-stagnation-decision.jsonl` | 0 records (EVICTED) |
| `evidence-background-owner-correlation.jsonl` | 0 records (ENABLED_NO_EVENTS) |
| `coverage.json` | `blockingJobIds: []`, `incidentSnapshotTruncations: 1410`, `exportOmissions: 2` |
| Liveness owner session | `1797507259145_zo1rk`, managerInstance `M2` |
| Monitoring jobs present | `cmd_mxrijuz6czi0lqcq`, `cmd_mxrikarez1dnznl2` — monitoring jobs only, **not** the original qualification job |

The original qualification job's identity, ownership, terminal subscription and
task dependency are **not established** by the archive. The monitoring job IDs
are not substituted for it. `Pasted text(20261217-120709).txt` was not present
in `~/Downloads`; hashes retained, no bytes invented.

## 3. Production call-site map (current HEAD)

| Boundary | Real source | Authority |
| --- | --- | --- |
| Launch / registration | `vscode-run-commands-tool.ts` → `CommandJobManager.start` | `CommandJobManager` owns `active` map + id `cmd_*` |
| Running envelope + affordance | `vscode-run-commands-tool.ts:2546-2575` (`awaitInstruction`) | model-facing only |
| `command_status` input validation | `command-status-tool.ts:202` `readStatusInput` | single validator |
| Host-owned terminal await | `command-status-tool.ts:820` → `command-job-manager.ts:3732` `awaitTerminal` (atomic via `job.terminalTransitionPromise`) | HOBA-01 already present |
| Observation eligibility | `observation-eligibility.ts:289/:323` → `command-job-manager.ts:3875` `isAuthorizedBoundedObservationTarget` | "may this job be observed" (running+owned+in-deadline) — **not** "is task terminal-only" |
| Stagnation / awaiting | `agent-runtime.ts:4650` `classifyExecutionRound`, `:6733` `observationIsAuthenticatedDelegatedWait` | round-productivity classifier, not a waiting authority |
| TWL readiness / continuation | `task-work-ledger/session-host.ts:5401` `classifyNoContinuationTarget`, `:5333` `selectContinuationTarget`; `renewal-policy.ts:231/:398` `owned_wait` | `owned_wait` = obligation awaiting a **HOST verification verdict** (`pendingRequestRevision`), not a running command job |

## 4. Crucial W0/W1 authority finding

**No incumbent production component produces an authoritative
"terminal-only dependency on an owned running command job" predicate.**

Searches over `apps/vscode/src/sdk` and `sdk/packages` found:

- **No** binding from a ledger obligation to a command `jobId`
  (`dependency.jobId`, `jobId dependency`, `blockedBy` job ⇒ none).
- `owned_wait` is a host-verification-verdict wait, not a command-job wait.
- Observation eligibility is a permission predicate, not a readiness predicate.
- The only place "blocked SOLELY on the final result" / terminal-only wording
  appears is **model-facing instruction text** (`vscode-run-commands-tool.ts:2546-2555`)
  — i.e. an *untrusted model claim*, not a host-established fact.

Consequently the precondition for a valid minimal RED (R01: "terminal-only
dependency established using real authority") **cannot be constructed without
inventing an authority input**, which the ACT forbids (§2 W0 exit; §3; §4.2; §5).

## 5. Incumbent mechanisms reconciled (not reopened)

- **HOBA-01 `awaitTerminal`** and **ACA-01 affordance** already exist at HEAD;
  the ACT itself records the incident build advertised them.
- **EAW-01** established the incumbent await is present / exposed / admissible /
  loop-exempt, residual was model-facing (Outcome A); successor `ACA-01` is
  source-qualified / live pending.
- **TOCA, RID, completion, executable-obligation/TWL and stagnation** work was
  inspected and left untouched.

## 6. Admitted existing tests (for any future reopen)

- `apps/vscode/src/sdk/command-status-tool.terminal-await.hoba01.test.ts`
- `apps/vscode/src/sdk/command-status-tool.terminal-inline-conservation.a2w0w1.test.ts`
- `apps/vscode/src/sdk/command-status-tool.delegated-wait-authentication.a2.test.ts`
- `apps/vscode/src/sdk/command-job-manager.async-observation-authority.aol01.test.ts`
- `apps/vscode/src/sdk/command-job-manager.test.ts`
- `apps/vscode/src/sdk/__tests__/host-owned-background-await01.c1.*.test.ts`
- `apps/vscode/src/sdk/__tests__/terminal-await-settlement-boundary.a1.test.ts`
- `apps/vscode/src/sdk/__tests__/terminal-await-notification-coalescence01*.test.ts`
- `apps/vscode/src/sdk/__tests__/async-command-continuation-recon01.eaw01-*.test.ts`
- `apps/vscode/src/sdk/__tests__/async-command-affordance01.aca01.test.ts`
- `apps/vscode/src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts`
- Canonical proof gate: `tools/formal-verification/qualify.sh` →
  `tools/formal-verification/gate/vtk-qualify.ts` (+ `kernels.ts`, `outcome.ts`).

No production source was modified; no Dafny model was added.

