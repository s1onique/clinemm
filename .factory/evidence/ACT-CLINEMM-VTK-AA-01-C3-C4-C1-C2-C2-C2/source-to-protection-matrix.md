# Source-to-protection matrix (RP-11 / RP-12 / RP-14)

Qualification subject (frozen source that the cohort mutated and restored):
`HEAD = 6bfd41fcd9507bb0da97fdfc6f17873e385b7844`, `TREE = c25e452f748309df6738f31104d6acba0f8023cc`
Run: `c2run1`, producer selectors `AA01C3C4_PM_VARIANTS=PM-M05,PM-M09,PM-M11,PM-M12,PM-M16`
Receipt: `w2-cohort-run1/production-mutants-receipt.txt`
Detail: `w2-cohort-run1/production-mutants-detail.txt` (sha256 `c9fe103bf0448f43e3c627b83d02757b63f481b58a40fb052aa55f360ffd08b4`)

| Protection | Disposition | Exact case(s) | Actual predicate / variant anchor | Identity & count | Raw reference |
| --- | --- | --- | --- | --- | --- |
| RP-11-NO-SETTLEMENT-REVIVAL (first rejection) | KILLED_CONCRETE_MUTANT `PM-M11` | designated `E01-A-NEG` (E01A suite, unbound) | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` sha256 `015d6d76…`: `const approved = responseType === "yesButtonClicked"` → `const approved = true` (matching NO treated as approval) | executor `vi.fn()` called 1 time instead of +0 | `w2-cohort-run1/pm-c2run1-variant-PM-M11-mutant-report.json` |
| RP-11-NO-SETTLEMENT-REVIVAL (later revival, no live slot) | KILLED_CONCRETE_MUTANT `PM-M12` | designated `A09-10` (P09 suite, source-bound) | `apps/vscode/src/sdk/sdk-followup-coordinator.ts` sha256 `7c67e423…`: `if (isBoundApprovalDecisionResponse(askResponse, approvalRequestId)) {` → `if (false) {` — disables the consumed no-op route guard so a delayed bound YES(A)/NO(A) with NO live pending slot falls through into generic follow-up queueing | `RP11_STALE_BOUND_RESPONSE_ROUTE: expected 3 to be +0` (queuedFollowUps 0 → 3); rejected A stayed at zero admissions, zero executor invocations | `w2-cohort-run1/pm-c2run1-variant-PM-M12-mutant-report.json` |
| RP-12-STABLE-KEY-SUBSTITUTION | KILLED_CONCRETE_MUTANT `PM-M16` | designated `A09-11` (P09 suite, source-bound) | `apps/vscode/src/sdk/approval-request-identity.ts` sha256 `cca213f9…`: `const parts = [input.sessionId, String(input.epoch), String(input.messageTs), input.toolCallId]` → drops `messageTs` (identity reuse of the stable session+epoch+toolCallId key) | `RP12_FRESH_HOST_IDENTITY: expected 'apv1.task-c3c3c3c1-a09-11.0.tc_a09_11' not to be 'apv1.task-c3c3c3c1-a09-11.0.tc_a09_11'` (two lawful fresh occurrences with same toolCallId minted the SAME approvalRequestId) | `w2-cohort-run1/pm-c2run1-variant-PM-M16-mutant-report.json` |
| RP-14-FRESH-OCCURRENCE-ADMISSIBLE | VERIFIED_ACTUAL_GUARD (no concrete suppressor mutation exists; no speculative flag created) | NEGATIVE `A09-10` (rejected A terminal, stale tokens dispatch nothing), NEGATIVE `A09-11` (A token cannot admit B); POSITIVE `A09-12` (fresh manual B admitted exactly once on own authority + scoped ALL control admitting fresh C once; A never revived) | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` sha256 `015d6d76…`: matching-NO settlement clears the pending slot (lines 1167-1168), records denial keyed to the rejected occurrence's own toolCallId (line 1198), resolves `{approved:false, reason}` (lines 1201-1204) — no cross-occurrence state; fresh occurrence publishes a NEW pending slot bound to its own owner/approvalRequestId (lines 848-857) and its own authority is evaluated before any pending opens; `hasMatchingPendingToolApproval` returns false when nothing is pending (lines 1341-1346) | baseline P09 report 13 total / 13 passed / 0 failed / 0 pending / 0 todo | `w2-cohort-run1/pm-c2run1-baseline-…-p09-readmission.host.test.ts-report.json` |

## Witness tokens (named semantic assertions)

RP-11 (`A09-10`): `RP11_REJECTED_A_ADMISSION_COUNT`, `RP11_STALE_BOUND_RESPONSE_ROUTE`, `RP11_FRESH_B_PENDING_CONSERVED` plus supporting `RP11_*` tokens.

RP-12 (`A09-11`): `RP12_FRESH_HOST_IDENTITY`, `RP12_FOREIGN_TOKEN_PENDING_CONSERVED`, `RP12_BOUND_EXECUTOR_INPUT` plus supporting tokens.

RP-14 (`A09-12`): `RP14_FRESH_B_ADMISSION`, `RP14_NO_REJECTED_A_REVIVAL` plus supporting `RP14_*` tokens.

## Distinct transformations vs designated-case runs (honest accounting)

- Distinct source transformations executed in `c2run1`: **5** (`PM-M05`, `PM-M11`, `PM-M12`, `PM-M16`, `PM-M09`), 5 designated-case runs (1:1).
- Conservation controls in the same cohort: `PM-M05` (RP-05, `A09-3`) and `PM-M09` (RP-09, `A09-9`) — NOT claimed as kills of RP-11/12/14.
- `PM-M11` was killed at its own registered designated case (`E01-A-NEG`); `PM-M05` was NOT claimed to kill `A09-10`/`A09-4`.
- RP-14 has NO killed variant: proof family `M20b` therefore remains without a killed variant, and the canonical gate does not machine-verify a guard record.

## Scoped replay and canonical join scope

- Scoped replay: `w2-cohort-run1/replay-scoped-subset.ts` → `w2-cohort-run1/scoped-replay-result.txt`
  `REPLAY_SCOPED_SUBSET_ACCEPTED=a49b1db64865ee7b5a6fa5420a857918287dbf5f904f36fb7b1b420202b66e8d`
  (subject HEAD/TREE/runId/variant ids supplied by invocation, `DETAIL_RUN_ID_MATCH=true`, `DETAIL_VARIANT_IDS_MATCH=true`).
- Scoped validation ONLY — not full canonical qualification.
- Full AA guard at the final source subject remains FAIL-CLOSED: `AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`
  (missing proof families `M03,M08,M10,M13,M18,M19,M20b,M21`); unresolved protections still 9
  (`RP-03, RP-08, RP-10, RP-13, RP-15, RP-16, RP-17, RP-18, RP-19`).
- RP-14 guard record is accepted by the map only by disposition class; machine-joined guard-receipt integration at
  final AA scope remains an outstanding integration obligation (NOT promoted to a canonical pass).
