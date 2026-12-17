# ACT-CLINEMM-VTK-BWA-01 — Terminal Report

**Date:** 2026-12-17
**Terminal disposition:** `D5 CAPTURE_INSUFFICIENT`

## Decision block

```text
ACT_ID=ACT-CLINEMM-VTK-BWA-01
ENTRY_HEAD=b5aaed65878527a45645ffc21e5b3a4a1fa21f0a
ENTRY_TREE=a661dbd2fcfdcec5a8d6e7a6387da132e26e2c75
INCIDENT_HEAD_RELATION=ABSENT (0b8e1670b95ab1e25cf70c67865271253244c0a7 not in local object store; NOT_ANCESTOR of HEAD)
FIRST_FAILED_AUTHORITY_BOUNDARY=NOT_ESTABLISHED
RED=CAPTURE_INSUFFICIENT
NECESSITY_ABLATION=NOT_EXECUTED (no valid RED precondition available)
REUSE_DISPOSITION=none (no incumbent producer can affirmatively establish TerminalOnly; no obligation<->jobId binding exists)
FORMAL_SCOPE=NOT_MODELED — no Dafny model of an invented authority input (ACT sec 2/5)
PRODUCTION_CORRESPONDENCE=NOT_EXECUTED
ASYNC_COMPOSITION=NOT_EXECUTED
QUALIFICATION_SUBJECT_HEAD=NOT_ESTABLISHED (no implementation commit)
QUALIFICATION_SUBJECT_TREE=NOT_ESTABLISHED
CANONICAL_POSITIVE=NOT_EXECUTED
CANONICAL_ADVERSARIAL=NOT_EXECUTED
FINAL_HEAD=<this evidence-only commit; recorded at terminal attestation>
FINAL_TREE=<this evidence-only commit; recorded at terminal attestation>
WORKTREE=clean after evidence commit
PROTECTED_STASHES=verified (stash@{0} preserved)
LIVE_QUALIFICATION=operator pending
TERMINAL_DISPOSITION=D5 CAPTURE_INSUFFICIENT
REOPEN_CONDITION=<see below>
```

## Why D5 (and not D1/D2/D3/D4/D6)

- **No authoritative terminal-only predicate exists in production.** The
  precondition the ACT demands for a valid minimal RED (R01: "terminal-only
  dependency established using real authority") has no host producer. Only
  model-facing instruction text expresses "blocked SOLELY on the final result"
  — an untrusted model claim. Building a Dafny model of an invented authority
  input is explicitly forbidden (§2 W0 exit, §3, §4.2, §5).
- **The incident archive is CAPTURE_INSUFFICIENT** by its own `summary.json`:
  1410 snapshot truncations, 2 export omissions, empty
  `execution-stagnation-decision` and `background-owner-correlation` streams.
  The original qualification job's identity, ownership, terminal subscription
  and task dependency are not established; `blockingJobIds: []` is not proof.
- **Incident source HEAD is absent locally** (`0b8e1670…` not in Git objects),
  so no historical source arm or historical/current causal discriminator
  (D2) can be built.
- **Incumbent awaiting capability already exists at HEAD** (HOBA-01
  `awaitTerminal`, ACA-01 affordance), reconciled by prior EAW-01. No
  speculative production change was made.

## First failed boundary

`NOT_ESTABLISHED`. The incident cannot be attributed to a host inference-admission
boundary because no host fact establishes that the task was terminal-only on an
owned running job, and the archive does not establish the original job identity
or its terminal subscription.

## Authority inputs (actual producer/consumer)

| Input | Producer (real source) | Consumer | Unknown handling |
| --- | --- | --- | --- |
| job state / ownership / deadline | `CommandJobManager` (`active` map) | `isAuthorizedBoundedObservationTarget`, `awaitTerminal` | fail closed |
| bounded-observation eligibility | `observation-eligibility.ts` → `CommandJobManager` | loop adjudicator | `refusal_reason_unavailable` |
| round awaiting productivity | `agent-runtime.ts classifyExecutionRound` | stagnation fold | not a waiting authority |
| ledger readiness (`owned_wait`, continuation) | `task-work-ledger/session-host.ts` | TWL scheduler | host-verification verdict, not job wait |
| "terminal-only / blocked SOLELY" | **model-facing text only** | model | **untrusted** |

## Trust assumptions / proof scope

Nothing was formally modelled or proved. No `assume`/`axiom`/extern or model was
introduced. Source qualification: not claimed. Live qualification: operator pending.

## Outstanding claims

All W2–W6 claims (RED, necessity ablation, Dafny proof/correspondence, async
composition, canonical positive/adversarial gates) are **NOT ESTABLISHED** and
are truthfully marked not executed.

## Reopen condition (exact missing witness)

A production authority that **affirmatively establishes terminal-only readiness
for an owned running command job** — i.e. a genuine producer binding a task's
remaining ledger obligation(s) to a specific running `CommandJobManager` job id
plus a completeness certificate that no independently ready obligation or
authorized intervention is pending — together with a correlated capture of the
incident's original qualification job identity/ownership/terminal subscription
and task dependency. Without that producer, the bounded terminal-only exclusion
policy cannot be qualified and no Dafny model of it may be authored.
