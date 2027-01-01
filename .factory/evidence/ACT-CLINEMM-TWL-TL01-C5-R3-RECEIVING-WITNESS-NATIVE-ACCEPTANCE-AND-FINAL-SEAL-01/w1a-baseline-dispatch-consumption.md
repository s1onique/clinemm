# W1a — mandatory baseline on clean ENTRY bytes

ACT: ACT-CLINEMM-TWL-TL01-C5-R3-RECEIVING-WITNESS-NATIVE-ACCEPTANCE-AND-FINAL-SEAL-01
Subject: twl-tl01.terminal-liveness-and-qualification-admission
Mode: QUALIFICATION_ONLY · PRODUCTION_DELTA=NONE

## Command actually run

```
cwd: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/apps/vscode
/Volumes/UserData/Users/chistyakov/.bun/bin/bun x vitest run \
  --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts
```

Exit code 0. Vitest reported `Test Files 1 passed (1)` / `Tests 6 passed (6)`
(Duration 27.26s). The witness file is UNMODIFIED from ENTRY
(`95958c1cfb48e817d0a93520304c6f4141bd2f23`); no production file was touched.

## Raw per-case rows (verbatim, prefix TL01C5R2D)

```
required-restore-dispatch;firstAttached=true;firstRoute=true;afterDisposeRoute=false;restoredAttached=true;restoreRoute=true;execBeforeFirst=0;execBeforeGate=0;execAfterGate=1;dispatched=true;consumedOutcome=pass;settleOutcome=attestRefused:attestation_evidence_unresolved:root;gatePermitted=false;gateText=[TASK WORK LEDGER] Completion is HELD (hold_parent_completion). The durable ledger still owes work: verified=0 attested=
```
```
notrequired-restore-dispatch;restoreRoute=true;settleOutcome=attestRefused:attestation_evidence_unresolved:root;execBeforeGate=0;execAfterGate=0;dispatched=false
```
```
adverse-restore-no-route-late-stop;firstRoute=true;restoreAttached=true;restoreRoute=false;execBeforeGate=0;execAfterGate=0;dispatched=false;gateStopped=true;gateReason=[TASK WORK LEDGER] Completion is HELD (hold_parent_completion). The durable ledger still owes work: verified=0 attested=0 outstanding=1 blocked=0.
```
```
adverse-cold-restore-required;processARoute=true;coldExecutor=false;coldWorkspace=false;coldRouteBeforeAttach=false;coldAttached=true;coldRouteAfterAttach=false;coldRefusal=durable_ledger_present;settleOutcome=attestRefused:attestation_evidence_unresolved:root;execBeforeGate=0;execAfterGate=0;dispatched=false;gateStopped=true;gateReason=[TASK WORK LEDGER] Completion is HELD (hold_parent_completion). ... outstanding=1 blocked=0.
```
```
adverse-invalid-contract-late-stop;restoreAttached=true;route=false;consumedOutcome=unavailable;execBeforeGate=0;execAfterGate=0;dispatched=false;gateStopped=true;gateReason=[TASK WORK LEDGER] Completion is HELD (hold_parent_completion). ... outstanding=1 blocked=0.
```

### The twelve key rows (`case=key-dispatch`)

All six REQUIRED keys, identically in the settlement fields:

| key (req/exec/ws/demo) | firstRoute | restoreRoute | before | after | dispatched | consumed | settleOutcome | gatePermitted |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| required/false/false/false | true | true | 0 | 1 | true | pass | attestRefused:attestation_evidence_unresolved:root | false |
| required/false/false/true | true | true | 0 | 1 | true | pass | attestRefused:attestation_evidence_unresolved:root | false |
| required/false/true/false | true | true | 0 | 1 | true | pass | attestRefused:attestation_evidence_unresolved:root | false |
| required/false/true/true | true | true | 0 | 1 | true | pass | attestRefused:attestation_evidence_unresolved:root | false |
| required/true/false/false | true | true | 0 | 1 | true | pass | attestRefused:attestation_evidence_unresolved:root | false |
| required/true/false/true | true | true | 0 | 1 | true | pass | attestRefused:attestation_evidence_unresolved:root | false |

All six NOT_REQUIRED keys:

| key (req/exec/ws/demo) | firstRoute | restoreRoute | before | after | dispatched | consumed | settleOutcome | gatePermitted |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| not_required/false/false/false | false | true | 0 | 0 | false | unavailable | attestRefused:attestation_evidence_unresolved:root | false |
| not_required/false/false/true | false | true | 0 | 0 | false | unavailable | attestRefused:attestation_evidence_unresolved:root | false |
| not_required/false/true/false | false | true | 0 | 0 | false | unavailable | attestRefused:attestation_evidence_unresolved:root | false |
| not_required/false/true/true | false | true | 0 | 0 | false | unavailable | attestRefused:attestation_evidence_unresolved:root | false |
| not_required/true/false/false | false | true | 0 | 0 | false | unavailable | attestRefused:attestation_evidence_unresolved:root | false |
| not_required/true/false/true | false | true | 0 | 0 | false | unavailable | attestRefused:attestation_evidence_unresolved:root | false |

`key-dispatch-total;rows=12` — twelve unique keys, no omission and no duplicate.

## The qualification gap this baseline exposes

1. **Vitest passes while the witness proves nothing.** All 6 tests pass, yet NO case
   contains an `expect()` assertion: every observation is emitted by `console.log`
   through `emit(...)`. The suite is green for a logging-only record.
2. **Every settlement was REFUSED.** `settleOutcome` is
   `attestRefused:attestation_evidence_unresolved:root` in all twelve key rows and in
   each settling adverse case. Cause located in source: the local helper
   `settleItem(itemId, label)` calls
   `binding.coordinator.attestSemanticCompletion({ ..., evidenceRefs: [] })` — an EMPTY
   evidence-reference array, which the kernel refuses with exactly this violation
   (corroborated by the incumbent contract witness
   `task-work-ledger.semantic-completion.test.ts:503-510`).
3. **The gate therefore stayed HELD for unpaid work, not terminated.**
   `gatePermitted=false` in every key row, and the observed gate text is
   `Completion is HELD (hold_parent_completion) ... outstanding=1 blocked=0` — the root
   obligation was still owed. This is a *hold*, not the semantic terminal decision the
   ACT requires; `hold_parent_completion` with unpaid work is explicitly NOT accepted as
   late termination or as an accepted completion.
4. **The six REQUIRED keys did dispatch, the six NOT_REQUIRED keys did not** — but
   because the settlement prerequisite never legally completed, the dispatch/consumption
   facts are emitted rather than asserted, and the resulting *decision class* is
   unproven. An emitted observation plus a Vitest pass does not establish a semantic
   terminal decision.

## Discriminator available after the fixture correction

An assertion that the REQUIRED retained-route key ends in the accepted terminal
decision, and that its settlement operation SUCCEEDS, would FAIL against these exact
baseline bytes (`settleOutcome` is a refusal and `gatePermitted` is `false`). That is a
semantic assertion failure, not a compile/import/process error, and it is the executable
witness that the current fixture cannot pass.

No intentionally red default test was left behind and no production file was modified to
produce this baseline.

