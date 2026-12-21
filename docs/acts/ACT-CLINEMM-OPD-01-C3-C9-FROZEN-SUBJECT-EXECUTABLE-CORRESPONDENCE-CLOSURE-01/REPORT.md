# ACT-CLINEMM-OPD-01-C3-C9 — Frozen-Subject Executable Correspondence Closure

ACT_ID: `ACT-CLINEMM-OPD-01-C3-C9-FROZEN-SUBJECT-EXECUTABLE-CORRESPONDENCE-CLOSURE-01`
DATE: 2026-12-21
PREDECESSOR: `ACT-CLINEMM-OPD-01-C3-C8-TERMINAL-ADMISSION-ATOMICITY-AND-CORRESPONDENCE-CLOSURE-01`

## Disposition

**D1 — `OPD01_C3_C9_FROZEN_SUBJECT_EXECUTABLE_CORRESPONDENCE_QUALIFIED`.**

The frozen C8 production subject is conserved byte-exact. E1 (A3 transport and
activation premise) is discharged on the real production seam; E2 (A2c isolated
necessity) is independently established by an isolated ablation; both frozen
models verify and audit clean; all thirteen semantic mutants are rejected on
their intended postconditions; the successor versioned A02 correspondence
manifest and expanded executable production correspondence corpus are GREEN
(77/77 rows); exact-subject freshness, regressions and required host gates PASS;
custody is clean and committed; the work plane is settled.

`OPD01_OVERALL=D2`; `CANONICAL_GATE=PENDING`;
`UI_RENDER_RESUME_ACTION_QUALIFICATION=PENDING`; `DURABILITY=NOT_DELIVERED`;
`INCIDENT_EXPORT=NOT_DELIVERED`; `LIVE_QUALIFICATION=PENDING_OPERATOR`.

## W0 — Subject admission and trusted carry-forward

- Canonical checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
  (`origin s1onique/clinemm`, branch `main`, clean tracked/staged at entry, no
  stash, no foreign worktree, no active Git merge/rebase).
- **ENTRY_HEAD/TREE** (actual checkout discovered) =
  `655d899920d0b4b3a8786dc41dd270124662d247` /
  `f546c7af525d3afea575bfaec5a4681eef5a53f5`. The task-reported entry
  `1024251f`/`63bb0532` is an **ancestor** of this actual entry (the C8 entry);
  the concurrent-lineage C8-reported subject `a5bc3f19`/`c5dc80a5…` is absent in
  this checkout, so identity is established from actual bytes.
- Frozen C8 participant SHA-256 values recomputed on the actual subject — all
  match the reviewed values:
  - `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` `d2802b7c…` ✓
  - `apps/vscode/src/sdk/__tests__/opd01c3c8.terminal-admission-atomicity.test.ts`
    `1577e4e4…` ✓ (the task-reported `sdk/tests/` path is stale; actual path is
    `sdk/__tests__/`)
  - `apps/vscode/vitest.config.opd01c3c8.ts` `0f07196a…` ✓
  - `tools/formal-verification/verification/opd01c3c3.terminal-application-authority.dfy`
    `f0cda86b…` ✓
  - `tools/formal-verification/verification/opd01c3c8.terminal-admission-atomicity.dfy`
    `f3eee91e…` ✓
- **No runtime delta**: `git diff 697a61853 HEAD` (C8 repair subject → actual
  entry) shows only TDP-03/TDP-04 additions and evidence; the coordinator and all
  C8 production-seam bytes are unchanged. The C9 qualification commit adds only
  qualification files; the evidence successor adds only evidence.
- Predecessor custody: C7/C8 evidence roots preserved; the historical C3-C3
  manifest (`opd01c3c3.correspondence.manifest.json`) is **not** modified.
- `FROZEN_RUNTIME_PARTICIPANTS` (source-bound in the successor manifest, 35
  subjects): producer `agent-runtime`, activation source
  `pending-prompt-service`, adapter `runtime-event-adapter`, controller
  `SdkController`, coordinator `sdk-session-event-coordinator`, shared event
  types `events.ts`, translator `message-translator`, tracker
  `turn-state-tracker`, resolver `turn-abort-origin`, retention
  `sdk-abort-cause-retention`, publication `pause-reason`, writer provenance
  `turn-state-writer-provenance`, both models, the C3-C3 oracle, the successor
  harness, the C5/C7/C8/C9 tests, both routes, and 13 mutants.


## W1 — E1 (P0) and E2 (P1), executed on the real seam

Classification: `SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM`; never `LIVE`. Real
`SdkController`/`Controller`, real `AgentRuntime`, real `RuntimeEventAdapter`,
real `Controller` subscription callback and coordinator; only the VSCode external
boundary and the model transport are mocked/scripted.

### E1 — A3 transport and activation premise (P0)

Source map (`evidence/c9-e1-source-map.md`): `pending_prompt_submitted` is emitted
by the queue drain (`pending-prompt-service.ts:882-888`) **before** the runtime
starts the run; the controller `onSessionEvent` callback invokes
`handleSessionEvent` synchronously at emit; the coordinator's synchronous ingress
prefix executes `supersedeAcceptedOwner()` on `pending_prompt_submitted`
(`:5906`), `bindAcceptedOwnerOccurrence` on `iteration_start` (`:5753-5754`, no
await), and the C8 admission gate on `done` (`:5755-5763`) before
`translateSessionEvent`. The model's `generation`/`bornGen` is an **abstraction**
(no wire field); its validity is mapped to producer epoch ordering, synchronous
ingress and the single-slot displaced guard.

Executed witness (`C9 E1`): a single real runtime driven A->B->C through the REAL
subscribe -> adapter -> ingress path, activation delivered before each run. GREEN:
activation supersedes into pending-start (`pendingStart=true`, `ownerRunId`
undefined) before the authentic start binds; the bound owner equals the runtime's
own `runId`; generation increases; `activation:i` precedes
`emit:turn-started:<runId>`; every `turn-started` live snapshot equals the event
`runId` with `status=running`; C's authentic terminal completes with C's own
`execution_stagnation_exhausted`/`sourceOccurrence == runC.runId`; the displaced
immediate predecessor B start during pending C is rejected; an older A start
after C bound cannot rebind C.

Disposition of the C8 synthetic older-start RED: preserved unmodified
(`1577e4e4...`, byte-exact). It is an adversarial `SYNTHETIC_REAL` result, not a
production transport counterexample — the real route cannot deliver a finished
occurrence's start after a successor activation. Bounded limitation: E1 is a
finite real-seam chronology, not an exhaustive proof; arbitrary older-occurrence
exclusion relies on the observed producer transport constraint.

### E2 — A2c isolated necessity (P1)

The previous suite ablation A2c stopped on `expect(before.marker).toBeUndefined()`
before the tested terminal was delivered (marker carried from a preceding case);
that RED is contaminated and is not relied on. A FRESH independently constructed
`Controller` establishes the precondition without overwriting any private field.

- **Frozen subject, isolated E2-a** (fresh Controller, activation only):
  pending-start true, no accepted owner, no marker, phase `streaming`; delivers
  the stale A terminal under the Q5 deferral condition — asserts no marker
  deposit, no current-owner mutation, and release stays a no-op. GREEN.
- **Isolated ablation** (`evidence/c9-e2-ablation-RED.txt`): the only change is
  removing the C8 `done` admission gate (`:5755-5763`) in a disposable working
  tree. The isolated E2-a discriminator then FAILS **after actual delivery**:
  `AssertionError: expected {...} to be undefined` with a deposited marker
  `{ownerGeneration: 1, interruptionOccurrence: "run_XkuUxkyB", interrupted: true,
  epoch: 0, sessionId: "1797838912001_opdc9A"}` (first failing assertion at the
  `deferredMarker(c)` check). The negative is earned after the terminal actually
  changed state.
- **Restore** (`evidence/c9-e2-restore-GREEN.txt`): coordinator restored to
  byte-exact original (`git diff` empty, sha256 `d2802b7c...`), isolated E2-a
  reruns GREEN. Full composed C9 route afterwards GREEN 33/33.
- **Paired positive control E2-b**: a legitimate B marker (admitted generation,
  B occurrence) deposited under the Q5 deferral condition survives a stale A
  terminal and releases B's own `execution_stagnation_exhausted`/occurrence.
  GREEN.

## W2 — Formal verification, assumption audit, 13 semantic mutants

Toolchain (observed, not assumed pinned): Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`);
Bun `1.4.4` (`~/.bun/bin/bun`, not on default PATH); Node `22.22.3`
(`/nix/store/...nodejs-22.22.3/bin/node`, not on default PATH); Z3 `4.16.0`
present in `/nix/store`. `tools/formal-verification/flake.lock` pins the dev
environment; the Dafny CLI invoked here is the repository's ambient pinned
`4.11.0` matching the historical expectation.

Both byte-identical models verified and audited **separately** (complete raw
transcript `evidence/c9-model-verify-audit-mutants.txt`):

- `opd01c3c3.terminal-application-authority.dfy` (`f0cda86b...`): `dafny verify`
  **70 verified, 0 errors** (exit 0); `dafny audit` **0 findings** (exit 0).
- `opd01c3c8.terminal-admission-atomicity.dfy` (`f3eee91e...`): `dafny verify`
  **32 verified, 0 errors** (exit 0); `dafny audit` **0 findings** (exit 0).

All 13 semantic mutants executed (`dafny verify`, exit 4 = verification error on
the intended postcondition, not a driver/parse/setup error):

- C3-C3 M1 session-only-lookup -> QF resolver rejection.
- C3-C3 M2 request-as-applied -> F-A2 rejection.
- C3-C3 M3 false-detail-linkage -> detail linkage coherence.
- C3-C3 M4 skip-selection-coherence -> QF7.
- C3-C3 M5 always-unavailable -> QF1 applied cause.
- C3-C3 M6 diagnostic-changes-lifecycle -> F-C non-interference.
- C3-C3 M7 consumed-run-rejection -> QF4 idempotent repeat.
- C3-C3 M8 stale-owner-acceptance -> W2b deposit rejection.
- C3-C3 M9 owner-expected-unbound -> W2b owner-bound expected.
- C3-C3 M10 invalid-scalar-discards-siblings -> W2a fieldwise mixed validity.
- C8 M1 late-filter-after-translation -> `FA1_RejectedTerminalPreservesCurrentOwner`.
- C8 M2 wrong-generation-marker -> `FA2_AdmittedDepositBindsAcceptedGeneration`.
- C8 M3 single-predecessor-start-adoption -> `FA3_DisplacedPredecessorRejected`
  (a displaced-immediate-predecessor mutant; arbitrary older-start exclusion is
  addressed independently by E1).

### Assumption-to-production correspondence map

| Model obligation | Production witness (executed) |
| --- | --- |
| C3-C3 QF1–QF7/QF9 | Successor `CORP` rows (B01a–r, MV1–4, W2b, QF4a, D02a/b, QF7): real `resolvePauseCauseForWriter`, `TurnStateTracker`, `pauseReasonPresentation` vs the independent C3-C3 oracle |
| F-A1 | A1a/A1b/T1a–d/T2a–c (stale terminal rejected before translator/current-state mutation; identified current without evidence progresses). `FA1_HistoricalWriteSeparateFromCurrentOwnerMutation` asserts only phase/stamp conservation under rejection — it does not prove every historical accounting write survives; the upstream historical-accounting/evidence route remains separate from current-owner mutation (A1a asserts the bound successor's translator/running/phase/seq/writer/publication untouched) |
| F-A2 | A2a/A2b/A2c/A2d/T3 + isolated E2-a/E2-b: rejected deposit, valid marker survival/release, no pending-start deposit, obsolete marker discard |
| F-A3 | E1 real transport/activation correlation + A3a/A3b/A3c/A3-excl; the source constraint is not assumed — the producer emission order, synchronous ingress and single-slot displaced guard are observed |
| F-C | C5 C1/C2/C4/R2 + C3 + QF7/D02a/b: lifecycle/diagnostic conservation, manual/unknown controls, selection coherence |

A mathematically atomic model step does not prove a real async handler atomic
across awaits; the E1 witness and the gate-to-deposit/application source review
establish the relevant composition.

## W3 — Successor A02 and executable correspondence (primary deliverable)

- Successor manifest: `tools/formal-verification/verification/opd01c3c8.correspondence.manifest.json`
  (`96bc58e4...`, 35 source-bound subjects). The historical
  `opd01c3c3.correspondence.manifest.json` is unchanged.
- Successor harness: `tools/formal-verification/verification/opd01c3c8.formal-verify.ts`
  (`204d248e...`). Executed GREEN: **77/77 rows** (`evidence/c9-correspondence-harness.txt`).
  - `A01a`/`A01b` both models verify+audit.
  - `A01m:*` 13 semantic mutants rejected on intended postcondition.
  - `A02` manifest positive (35 subjects, **0 mismatches**) + negative control
    (a tampered expected hash IS detected; zero mismatches on the real manifest).
  - `CORP` 27 C3-C3 resolver/selected-publication rows (B01a–r 18, MV1–4 4, W2b,
    QF4a, D02a, D02b, QF7) — all GREEN, independent oracle.
  - `SEAM` 33 production-seam witnesses read from the dedicated C9 route's
    machine-readable JSON receipt (C5 8, C7 12, C8 10, C9 3) + aggregate: all
    GREEN. Obligations mapped: O2/O3, T1a–d, T2a–c, O4a/b, T3, A1a/b, A2a–d,
    A3a/b/c/A3-excl, E1, E2-a/E2-b, C1/C2/C3/C4/R2.
- Every row reports obligation, executed seam, expected and observed outcome and
  PASS/FAIL. No row is `NOT_EXECUTED`; a missing row would not be PASS.
- Negative/positive control receipts: A02 tampered-expectation detection is in
  the harness (`tamperedExpectationDetected=true`) and the manifest positive
  (`manifestMismatches=0`). A disposable-input mismatch is also exercised by the
  A02 self-check; source/manifests preserved byte-exact post-control.


## W4 — Commit, exact-subject freshness, final gates, custody

- **Qualifying SUBJECT_HEAD/TREE** (clean committed subject) =
  `6d3fce1be5165079dbb1a198a83ebbb5191864a4` /
  `fa51cb7e76f95895c1c44a230f085995679a3464`. The qualification commit adds only
  `apps/vscode/src/sdk/__tests__/opd01c3c9.frozen-subject-correspondence.test.ts`,
  `apps/vscode/vitest.config.opd01c3c9.ts`,
  `tools/formal-verification/verification/opd01c3c8.formal-verify.ts`,
  `tools/formal-verification/verification/opd01c3c8.correspondence.manifest.json`.
  No runtime/production byte changed.
- **AFV freshness** (`evidence/c9-freshness.json`) on the qualifying subject:
  route `@cline/shared,@cline/llms,@cline/agents,@cline/core`, config
  `apps/vscode/vitest.config.opd01c3c9.ts` (digest `5f759c54...`), outcome
  `FRESH_AFTER_REBUILD`, `ok: true`, `subjectHead == 6d3fce1b...`,
  `subjectTree == fa51cb7e...` (literal match), all four artifacts resolved:
  `@cline/shared 4d42c324...`, `@cline/llms c5251ee2...`, `@cline/agents
  61f400a6...`, `@cline/core 16369dbc...`.
- **Final gates (all exit 0, on the qualifying subject)**:
  - Successor correspondence harness: **77/77 rows** (exit 0).
  - Dedicated C8 route (`vitest.config.opd01c3c8.ts`): **30/30** (`C5 8 + C7 12 +
    C8 10`).
  - Dedicated C9 route (`vitest.config.opd01c3c9.ts`): **33/33** (`C5 8 + C7 12 +
    C8 10 + C9 3`).
  - C4 dedicated route: **11/11**.
  - Prior OPD host suites: **29/29**.
  - Repository hygiene: PASS (`23611 tracked paths`, 0 ephemeral/non-portable).
  - Extension typecheck (`protos + tsc --noEmit + compat + webview`): exit 0.
- **Evidence successor**: this evidence root (`REPORT.md`, `SHA256SUMS`,
  `evidence/`) is committed as an evidence-only successor; proof inputs and
  production bytes are unchanged from the qualifying subject.
- Residue (NON-BLOCKING, unrelated): the pre-existing Biome nested-root config
  migration warning and whitespace in frozen raw transcripts; no ACT-owned lint
  diagnostics introduced; root config not migrated.
- No release, live, packaging, VSIX, or push performed.

## Evidence paths

`docs/acts/ACT-CLINEMM-OPD-01-C3-C9-FROZEN-SUBJECT-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/`
(`REPORT.md`, `SHA256SUMS`, `evidence/`).

## Remaining deferred scope

`CANONICAL_GATE=PENDING`; `UI_RENDER_RESUME_ACTION_QUALIFICATION=PENDING`;
`DURABILITY=NOT_DELIVERED`; `INCIDENT_EXPORT=NOT_DELIVERED`;
`LIVE_QUALIFICATION=PENDING_OPERATOR`. Next step after this bounded D1: proceed
to actual rendered TaskHeader/ActionButtons reason correspondence plus Resume Task
dispatch, then register the OPD kernel and complete canonical adversarial
qualification. Operator owns VSIX installation and live qualification.

