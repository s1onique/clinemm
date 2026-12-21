# ACT-CLINEMM-TDP-03-C6 — Attempt Population Conservation and Scope-Safe Qualification Closure

- ACT_ID: ACT-CLINEMM-TDP-03-C6-ATTEMPT-POPULATION-CONSERVATION-AND-SCOPE-SAFE-QUALIFICATION-CLOSURE-01
- Parent: ACT-CLINEMM-TDP-03-C5-ATTEMPT-BASED-ECONOMICS-AND-INCIDENT-EXPORT-CLOSURE-01
- TERMINAL_DISPOSITION: **D2 TDP03_C6_ATTEMPT_ECONOMICS_PARTIAL**
- TDP03_OVERALL: revised bounded source core invariants repaired and proved; full W3 matrix not completed.
- ENTRY_HEAD: f95ec1bcf606070600c144d4d5a0e85910f42b0a
- ENTRY_TREE: ef87c9b9bc8a89d64b9502de82f5dadd6d26fad9
- SUBJECT_HEAD: ea83b01e6b4c7d94c59e3ece073cfb494034e86c
- SUBJECT_TREE: 25564240858a050f5f8342ba03c15356b040c5f6
- LIVE_QUALIFICATION: PENDING_OPERATOR
- PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION: NOT_PERFORMED

## 1. Custody and predecessor reconciliation

- Repository `s1onique/clinemm`, origin `git@github.com:s1onique/clinemm.git`, branch `main`, single worktree, no protected stashes, no active git operation.
- Reported C5 FINAL_HEAD `194c4be` is present as `ORIG_HEAD`; the branch was reconciled onto upstream `ef1712287` by `pull --rebase`. Reconciliation verified by **source/evidence bytes**, not SHA prose:
  - All 8 C5 source-provenance blobs matched the C5 manifest byte-for-byte at ENTRY_HEAD.
  - C5 evidence tree object `890600b370` identical between reported FINAL_HEAD and ENTRY_HEAD.
  - C5 evidence SHA256SUMS verified **9/9 OK**; predecessor evidence preserved.
- Missing C2 evidence remains missing (never reconstructed).

## 2. Production delta (narrow, authorized seams)

- `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution.ts`
- `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts`
- `tools/formal-verification/verification/tdp03.dispatch-attribution.dfy`
- affected tests (C5 core/export/correspondence; C6 RED file; C1/C2/C4 attempt-basis tests updated to the submission-first contract with the meaning change stated inline).

**Invariant 1 — population conservation.** The eligible attempt denominator P is now the set of **certified physical submissions**. New `certifyAttemptSubmission` admits one physical attempt at the submission boundary; `admitAttemptReceipt` refuses any attempt-basis receipt for an uncertified attempt (`attempt_not_submitted`, counter `attemptsCompletionUnsubmitted`), so a completion can never invent P. `AttemptEntry` receipt fields are nullable (a certified submission with no receipt is UNKNOWN, never zero). A disputed attempt STAYS in P with its value removed and counted unknown (`attemptsDisputed` separate). Independent bounded namespaces: `attemptsSubmitted` (new denominator), `attemptsAdmitted` (receipts), `attemptsEvicted`. `summarizeAttemptAttribution` adds a bounded `unknownReasons` breakdown.

**Invariant 2 — scope-safe capture.** `dispatchAttributionProjectionForSession` / `dispatchAttributionTimingForSession` resolve the **authoritative full scope** (taskId + observationEpoch) from the live binding resolver via `authoritativeScopeForSession` / `authoritativeStateForSession`, instead of selecting the highest observed epoch. A rebound task/epoch with no matching observation yields typed absence (null).

**Loss-aware export / truncation (R02, R03).** `DispatchAdapterLoss` is threaded onto the projection, into `summarizeAttemptAttribution` (downgrades coverage), the exported evidence (`adapterLoss`), and the outer candidate. Byte-budget truncation that omits metrics downgrades `coverage` to `partial`.

Note: `attemptEconomics` subrecord (v1) field meanings that changed incompatibly (eligible denominator = certified submissions; disputed no longer removes the attempt from P) are documented here and reflected in updated tests; outer schema-3/v1..v4 legacy readability (optional `attemptEconomics`) unchanged.

## 3. W0 — RED/GREEN witnesses (evidence class: SYNTHETIC)

New file `apps/vscode/src/sdk/__tests__/tdp03c6.attempt-population-scope.red.test.ts` asserts the desired post-repair invariants (test-local binding resolver + monotonic clock; no model/provider).

| Witness | C5 RED (ENTRY_HEAD) | C6 GREEN (SUBJECT_HEAD) |
|---|---|---|
| C6-R01 population (P0) | eligible=1 not 2 | eligible=2, known=1, unknown=1, subtotal=10, partial |
| C6-R02 loss (P0) | no exported `adapterLoss`; coverage complete | `adapterLoss.attemptObservationDrops=3`; coverage ≠ complete |
| C6-R03 truncation (P1) | omitted metrics, coverage complete | omission downgrades to partial |
| C6-R04 scope (P0) | returned task-c6/epoch1 after rebind | returns null; B yields only B scope |

RED: `receipts/c6-w0-red.log` (exit 1, 4 failed). GREEN: `receipts/c6-green-tdp03.log` (exit 0, 90 tests / 11 files).

## 4. W3 — gate matrix (honest partial)

| Gate | Status | Evidence |
|---|---|---|
| C6-Q01 authority/artifact | PARTIAL | adapter certifies at real submission boundary; delayed completion keeps original owner (C5 export test); no new before-model STOP witness; SDK dist provenance UNOBSERVED. |
| C6-Q02 population/receipt | PARTIAL | R01 GREEN + zero/unknown/disputed in core+export; two certified attempt ids (c4 adapter-lifecycle) but two-valued retry sum not newly witnessed. |
| C6-Q03 bounds/cut | PARTIAL | R02/R04 GREEN isolated; retained same-cut freeze by C5 retained export; same-revision wrong-scope refusal witnessed synthetically only. |
| C6-Q04 numeric export | PARTIAL | C5 real ZIP 10/100 live+retained preserved (4/4); mixed-population/loss real-ZIP extraction not newly added. |
| C6-Q05 timing | NOT_WITNESSED | no new monotonic endpoint/retry-interval witness. |
| C6-Q06 privacy/budget | PARTIAL | R03 truncation downgrade GREEN; whole-record ≤8192 by C5; multibyte/UTF-8 canary not newly exercised. |
| C6-Q07 compatibility/routes | PARTIAL | C5 real ZIP preserved; v1..v4 readability unchanged; no new legacy-fixture test. |
| C6-Q08 noninterference | NOT_WITNESSED | observer isolation unchanged; no new deterministic comparison harness. |
| C6-Q09 formal | PASS (abstract) | Dafny 106 verified / 0 errors; P1–P4 added; correspondence 5/5 adapted. |

## 5. W4 — formal model

`tools/formal-verification/verification/tdp03.dispatch-attribution.dfy`: predecessor lemmas preserved; appended C6 attempt subset:
- P1 `Submission` + `CertifySubmission` (full-scope unique identity; duplicate/cross-scope refused).
- P2 `ReceiptC6` + `ApplyReceipt` (replay idempotent; conflict → `SetDisputed`; unsubmitted/cross-scope leave population unchanged).
- P3 `EffKnown`, `C6KnownCount/UnknownCount/Total/Bucket`, `C6Partition`, `C6BucketSum`.
- P4 `Capture` + `SelectCapture` (served iff full scope + cut match).
- `NonVacuousC6`: A=10 + B=unknown ⇒ eligible 2, known 1, unknown 1, subtotal 10; duplicate; conflict; zero; capture scope/cut rejection + matching.

`dafny verify`: **106 verified, 0 errors, exit 0** (dafny 4.11.0). Formal label **PROVED_ABSTRACT_CONTRACT** — not proof of deployed TypeScript/live behaviour.

## 6. Gates on SUBJECT_HEAD

- extension typecheck (`cd apps/vscode && bun run check-types`): **exit 0**.
- repository hygiene (`bun test factory/scripts/repository-hygiene.test.ts`): **9 pass / 0 fail, exit 0**.
- TDP-03 focused + predecessor + C6: **90 passed / 0 failed, exit 0**.
- Dafny: 106 verified, 0 errors, exit 0.

## 7. Limitations and exact reopen condition

Not executed for C6: real-ZIP mixed-population/loss/multibyte extraction, real host scope-rebind incident witness, timing (Q05), noninterference (Q08), full TS↔Dafny correspondence catalogue, SDK dist artifact-to-source binding (UNOBSERVED). Reason for **D2**.

EXACT_REOPEN_CONDITION: on SUBJECT_HEAD ea83b01e (or successor carrying identical source/proof bytes), execute the remaining C6 W2/W3 witnesses against a real composition: (a) real ZIP/JSONL `evidence-twl-allocation.jsonl` showing R01 (eligible 2), R02 (`adapterLoss`), R03 (partial coverage under budget); (b) real host rebind task A→B same revision with explicit absence; (c) Q05/Q08 controlled witnesses; (d) SDK dist artifact-to-source binding. No production source change expected; a revealed P0 returns to D4.
