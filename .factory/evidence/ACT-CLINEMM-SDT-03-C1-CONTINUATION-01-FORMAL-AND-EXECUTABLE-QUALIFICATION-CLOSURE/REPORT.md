# ACT-CLINEMM-SDT-03-C1-CONTINUATION-01-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE

Terminal disposition recorded in this report: **D1 —
SDT03_C1_CONTINUATION_FORMAL_AND_EXECUTABLE_QUALIFICATION_CLOSED_DOGFOOD_HANDOFF_READY**
(actual observations below; nothing here exceeds what was executed)

## ACT_ID

ACT-CLINEMM-SDT-03-C1-CONTINUATION-01-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE
Epic: EPIC-SDT — Structured Developer Tools

## ACTUAL_AUTHORIZED_ROOT_ORIGIN_BRANCH_ENTRY_HEAD_TREE_CUSTODY

- Authorized root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`.
  Branch `main`, origin `git@github.com:s1onique/clinemm.git`.
- ENTRY HEAD `09de980359a4b05f8834b2348d0e8813d6cee567`,
  ENTRY TREE `5ee06f66d51663fea71b00158a87d21c34b5e676`. `git status --short`
  at ENTRY: empty. No active Git operation.
- Protected stash `SEP01-baseline-vscode` was NOT present in this checkout;
  stashes `stash@{0}` (`daf01-wip`) and `stash@{1}` preserved untouched;
  foreign prunable detached worktrees preserved.

## HISTORICAL_C1_SUBJECT_AND_REPLAY_RELEVANT_BLOB_LINEAGE

HEAD `09de9803...` is the committed C1 delta. `git hash-object` at ENTRY
matched the historical C1 blob identities for all frozen inputs:
workspace-read-composition.ts `3647d0f8...`, workspace-read-composition-decision.ts
`9c9cf4c5...`, repository-inspection-tool.ts `15b2ad76...`,
exact-content-search.ts `ecd7c986...`, vscode-runtime-builder.ts `824daabb...`,
sdk-tool-policies.ts `37b1e1ef...`, sdt03.bounded-composition.witness.test.ts
`5768ec18...`, sdt03c1.qualification.test.ts `3846ad4c...`,
sdt03.bounded-composition.dfy `6906c230...`.

## PREDECESSOR_FROZEN_EVIDENCE_AND_HISTORICAL_MANIFEST_MISMATCHES

Predecessor evidence tree preserved byte-exact. Its 6-entry `SHA256SUMS` vs
actual committed bytes: 4 OK (`REPORT.md`, `workspace-read-composition-decision.ts`,
`repository-inspection-tool.ts`, `sdt03.bounded-composition.dfy`), 2 MISMATCH
(`workspace-read-composition.ts` expected `54e19683...` actual `55c921b7...`;
`sdt03c1.qualification.test.ts` expected `3c5e21af...` actual `2da6ffd6...`).
Historical files were NOT edited.

## FROZEN_PRODUCTION_BLOBS_ENTRY_SUBJECT_FINAL_AND_SCOPED_DELTA

PRODUCTION_DELTA=NONE. No production source/schema/switch/registration/policy/
limit/serializer/native kernel/dispatch seam/dependency/lockfile changed at
ENTRY, SUBJECT or FINAL. The committed delta is proof-only + test-only +
evidence.

## A_B_C_ACCEPTED_REPAIRS_CONSERVATION

Accepted repairs conserved untouched (blobs above).

## Q1_DAFNY_COMPOSED_CALLER_RELATION_P1_P6_AND_E1_E6_MAPPING

Successor proof-only model
`tools/formal-verification/verification/sdt03c1.bounded-composition-closure.dfy`
(`include "sdt03.bounded-composition.dfy"`, historical model unchanged).
`CallerSelectionStep` / `CallerRun` compose the caller's ordered admissibility
(strict-ascending order -> ordinal eligibility against ADMITTED matches ->
dispatch charged before the dependent read -> observable match continuity ->
`range_admitted {span,cost}` -> `range_clipped`) with frozen `Step`/`Classify`.
P1 `Lemma_CallerDispatchRequiresEligibility`, `Lemma_CallerIneligibleNoRange`;
P3 `Lemma_StepPreservesValid`, `Lemma_RunPreservesValid`,
`Lemma_CallerStepPreservesValid`, `Lemma_CallerRunPreservesValid`,
`Lemma_ChargedRequestedSpanConservative`; P2 `Lemma_AuthorityLossAbsorbing`,
`Lemma_RefusedNeverComplete`; P4 `Lemma_CallerTerminalAbsorbing`,
`Lemma_PublicationLatch`, `Lemma_RunTerminalAbsorbing`; P5
`Lemma_CallerMismatchNoRange`, `Lemma_CallerMismatchNeverComplete`,

## Q1_ACTUAL_TOOLCHAIN_SOLVER_LOCK_AND_EXACT_PROOF_HARNESS_INPUT_HASHES

- Dafny `/run/current-system/sw/bin/dafny` `4.11.0`; solver bundled/default
  (not separately observable); Python `3.12.14`; Bun `1.4.4`
  (`/Volumes/UserData/Users/chistyakov/.bun/bin/bun`); vitest `4.1.10`.
- `sdt03c1.bounded-composition-closure.dfy` sha256
  `3cc2575f1a5c6cb92c76389c56d546e2a9ba6c4ca9185c7e6deb180990425f73`
- `sdt03c1.correspondence-harness.dfy` sha256
  `8b4dafe41d1ece9b2639b54110b04e2b4a4a0d4e3de277f6e9062441f5447ea1`
- `apps/vscode/src/sdk/__tests__/fixtures/sdt03c1.oracle-rows.txt` sha256
  `f8724fa8ef48ea04557e249502eec8c1eb4ec500f49809643c46f23365de6c1e`
- historical `sdt03.bounded-composition.dfy` unchanged `8e1b9a73...`

## Q1_ACTUAL_VERIFY_COUNTS_ERRORS_EXITS

- `dafny verify .../sdt03.bounded-composition.dfy`: 14 verified, 0 errors, exit 0.
- `dafny verify .../sdt03c1.bounded-composition-closure.dfy`: 17 verified, 0 errors, exit 0.
- `dafny verify .../sdt03c1.correspondence-harness.dfy`: 8 verified, 0 errors, exit 0.
- Host emitter carried `[toolchain-diagnostic] outcome=CONTAINMENT_UNAVAILABLE
  ... readiness=UNKNOWN` on verify invocations; reported separately from verdict.

## Q1_ACTUAL_AUDIT_FINDINGS_EXITS

- `dafny audit .../sdt03.bounded-composition.dfy`: 0 findings, exit 0.
- `dafny audit .../sdt03c1.bounded-composition-closure.dfy`: 0 findings, exit 0.

## Q2_FROZEN_FULL_CASE_ROSTER_FAMILY_COUNTS_SCHEMA_AND_FIELD_MAPPING

Frozen roster in `sdt03c1.continuation.correspondence.test.ts`: 26 dynamic
oracle ids + 8 structural/independent-premise cases (F2-a, F2-c, F3-a, F3-b,
F4-b, F4-d, F6-a, F6-b) = 34 ids covering committed F1–F6 + A/B/C inventory.
Schema (declared before run):
`SDT03C1|<id>|status=<s>|cause=<c>|dispatches=<n>|candidates=<n>|matches=<n>|ranges=<n>|span=<n>`.
Public-view: refused/cancelled suppress the public counters (P4).

## Q2_EXECUTED_DAFNY_ORACLE_RAW_ROWS_HASH

`dafny run --target:py .../sdt03c1.correspondence-harness.dfy` exit 0, emitted
26 raw rows persisted to the fixture; sha256 `f8724fa8...`.

## Q2_INDEPENDENT_PRODUCTION_OBSERVED_ROWS_HASH

Observed rows produced independently driving the REAL registered seam over
inert temp fixtures; 33/33 correspondence tests green. Class
REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.

## Q2_COMPARATOR_EXACT_ROSTER_FIELD_COUNTS_EXIT

missing=0, duplicate=0, extra=0, malformed=0, mismatch=0. Exit 0.

## Q2_TEMPORAL_ACTUAL_RECEIVING_VS_REPORTED_COUNTERS_AND_PREMISES

`dispatches` is LOGICAL; E6 actual invocation counts measured separately (not
claimed). A-red/C-red use controlled host/read barriers observing loss/mismatch
DURING the same outstanding operation.

## Q3_NEGATIVE_CONTROLS_NC_A_TO_NC_E_EXPECTED_ACTUAL_OUTCOMES

`sdt03c1.continuation.negative-controls.test.ts` — 7 tests green. NC-A, NC-B,
NC-C, NC-C2, NC-D each produce exactly one named mismatch + green restored
positive; NC-E individually diagnoses missing, duplicate, extra, malformed and
field mismatch. Production source never modified.

## Q3_POSITIVE_REGRESSIONS_SDT01_SDT05_SDT03_COMMANDS_EXITS

`bunx vitest run --root apps/vscode --config vitest.config.ts`:
sdt03 witness + sdt03c1 qualification 33 passed exit 0; sdt01 witness 16 passed
exit 0; sdt05c2 witness 7 passed exit 0; continuation correspondence + negative
controls 40 passed exit 0.

## Q4_CQ_APPLICABILITY_POLICY_COHORT_CURRENT_CLAIM_LIMITS

No CQ policy/cohort/registry entry naming SDT-03 discovered in the authorized
checkout → recorded **PENDING_OUT_OF_COHORT**; no CURRENT/aggregate GREEN claim;
CQ unchanged.

## Q4_CORRECTED_C1_COMMITTED_BYTE_BINDING_AND_VERIFICATION

Corrected successor binding computed from committed bytes (table above);
predecessor mismatch recorded, not rewritten; predecessor files unchanged.

## SUBJECT_HEAD_TREE_INPUT_CLOSURE

Committed delta = proof-only model/harness + oracle-rows fixture +
correspondence/negative-control test files + this evidence root. No product
delta.

## FINAL_HEAD_TREE_HOST_GATE_RECEIPTS_AND_LEDGER

`bun run verify:repository-hygiene` PASS; `bun run check-types` (apps/vscode,
PATH including bun/bin) exit 0. Host obligations settled via the ledger.

## COMMITTED_CONTINUATION_EVIDENCE_ROOT_SHA256SUMS_VERIFICATION

`SHA256SUMS` in this directory computed from committed bytes; per-entry OK.

## FINAL_CLEAN_STATE

Dafny `-py` compiler residue removed; no temp fixtures left; working tree clean.

## SDT03_SOURCE_QUALIFICATION

CLOSED at the bounded-source level (Q1–Q4).

## DOGFOOD_HANDOFF

Ready: SDT-03 bounded source qualification complete; operator alone builds,
installs and runs the artifact.

## NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED

## ECONOMIC_EFFECT=UNMEASURED

## CLAIM_LIMITS

No snapshot isolation, linearizability or whole-file revision equivalence
claimed; `dispatches` LOGICAL (not OS I/O); no native/live or economic claim;
no VSIX build/install, no extension-host launch, no push/release.

## NO_PUSH_NO_RELEASE_NO_VSIX_NO_INSTALL

Confirmed.

## UNRESOLVED_DIMENSIONS_EXACT_REOPEN

None mandatory for D1. Non-mandatory: CQ enrollment (EPIC-CQ), SDT-04 economic
qualification, native/live dogfood — separate.

## NEXT_ACT_ADMISSION=NONE_CREATED

`Lemma_CallerClipNeverComplete`, `Lemma_PublicationDeniedDisclosesNothing`,
`Lemma_PublicationLossDisclosesNothing`, `Lemma_CompleteTruthful`,
`Lemma_TruncatedNeverComplete`, `Lemma_PartialCoverageExplicit`; P6
`Lemma_FreshOperationZeroed`, `Lemma_IndependentRequestIsolated`. E1–E6 named
premises documented; no `assume`/`axiom`/`verify false`.
