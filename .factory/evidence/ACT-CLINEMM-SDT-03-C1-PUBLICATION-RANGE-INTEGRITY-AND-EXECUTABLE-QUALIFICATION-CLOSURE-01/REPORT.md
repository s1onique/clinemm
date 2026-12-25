# ACT-CLINEMM-SDT-03-C1-PUBLICATION-RANGE-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01

Terminal disposition recorded in this report: **D2 — SDT03_C1_BOUNDED_PARTIAL_EXACT_REOPEN_REQUIRED**
(actual observations below; nothing here is a claim of D1 closure)

## ACT_ID

ACT-CLINEMM-SDT-03-C1-PUBLICATION-RANGE-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
Epic: EPIC-SDT — Structured Developer Tools

## ACTUAL_ROOT_ORIGIN_BRANCH_ENTRY_HEAD_TREE_CUSTODY

- Actual authorized edit root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
  (the host-authorized task repository; the editor refuses
  `/Volumes/.../clinemm-fourth` as outside the task repository).
- Branch `main`. Origin (of the sibling `clinemm-fourth` clone, identical
  source identity): `git@github.com:s1onique/clinemm.git`.
- ENTRY HEAD `d07a1ab5e535f5e7577a6a92fcbbe73e9fc9653f`,
  ENTRY TREE `b0df69a4a2ded3f156531c55e1ee9dfb357accc4`.
- `git status --porcelain=v1` at ENTRY: EMPTY (no tracked/staged dirt).
- No active Git operation. Protected `stash@{0}` (`SEP01-baseline-vscode`) and
  four foreign prunable detached worktrees preserved (in `clinemm-fourth`;
  neither touched).
- `clinemm-fourth` is at the IDENTICAL HEAD/tree, clean.

## HISTORICAL_SUBJECT_AND_CURRENT_RELEVANT_BLOB_LINEAGE

Historical SUBJECT `8b25af50ec37a3d08d2f33e4eee513028b40bf9d` /
tree `e72b39e7e6d4a44d9d239049dff96c1f94ca93ae`. Relevant blobs at ENTRY are
byte-identical to that historical subject:

| path | blob | vs SUBJECT |
| --- | --- | --- |
| `apps/vscode/src/sdk/repository-inspection-tool.ts` | `afeb06429a0952787a85d42779c68806b9985c45` | SAME |
| `apps/vscode/src/sdk/exact-content-search.ts` | `ecd7c9869a45bef2988a09a038942cb9b614917f` | SAME |
| `apps/vscode/src/sdk/workspace-read-composition.ts` | `fe120f37390b58ed7a2e738ec20e6c2722ee42dd` | SAME |
| `apps/vscode/src/sdk/workspace-read-composition-decision.ts` | `28bbe23ffb6f0529f2e0a2b6d8e1353855204596` | SAME |
| `apps/vscode/src/sdk/sdt03.bounded-composition.witness.test.ts` | `5768ec18d87ec8b9b5698919edcb1c85cc047d` | SAME |
| `apps/vscode/src/sdk/sdt03.red-baseline.probe.test.ts` | `dae355238074fe1266a3b70f2f3f4ff9720f66d5` | SAME |
| `tools/formal-verification/verification/sdt03.bounded-composition.dfy` | `0dd2d0f6ac5943a24a79a28b51164f7c81e210e1` | SAME |

Parallel CQ/evidence/source changes exist in the checkout lineage (e.g. the
`cq-06-c4-c3-c1` commits); none is in this ACT's scope and none was modified.

## PREDECESSOR_PARTIAL_EVIDENCE_AND_FROZEN_CONSERVATION

`.factory/evidence/ACT-CLINEMM-SDT-03-BOUNDED-STRUCTURED-TOOL-COMPOSITION-AND-FORMAL-QUALIFICATION-01/`
contains ONLY a `w0/` subdirectory. As the ACT states, no `REPORT.md` /
`SHA256SUMS` were delivered by the predecessor; none was synthesized and
nothing under the historical evidence tree was written.

## A_FINAL_PUBLICATION_RED_GREEN_ACTUAL_RECEIVING_PATH_AND_COUNTERS

RED (before repair), registered seam, controlled host decision: `status=complete`
with the per-path decision for `adir/alpha.ts` withdrawn (retained payload
disclosed). GREEN: `status=refused`, `candidates=0`, `matches=0`, `ranges=0`,
serialized payload free of `adir/alpha.ts` and of the fixture text. Actual
receiving: the barrier fires on the SECOND native `readFileBounded` of
`adir/beta.ts` (the range read of the last admitted selection); independent
per-path decisions are recorded in `controlledHost().pathDecisions`; actual
native reads are recorded in `readLog`.

## B_RANGE_ARITHMETIC_CLIPPING_AND_ACTUAL_EXTENT_RED_GREEN

RED: `endLine=5` for a BOF before-only request (expected 1); `endLine=5` for a
near-BOF before+after request (expected 2); `endLine=7` at EOF (expected 3);
`status=complete` for a character-clipped 519-code-unit line and for a
short/EOF return. GREEN: `startLine=max(1,match.line-spanBefore)`,
`requestedEndLine=match.line+spanAfter` computed independently, `endLine` =
actual returned extent, `clipped=true` for character clipping or a returned
extent shorter than the requested window, and the aggregate is never
`complete` (new non-terminal event `range_clipped` sets `partialCoverage`).

## C_OBSERVABLE_MATCH_CONTINUITY_RED_GREEN_SAME_OPERATION

RED: `truncated=false`, `status=complete` with the admitted match observably
removed at the selected physical line. GREEN: `truncated=true`,
`status != complete`, `stageNotes` contains `range:match_dependency_mismatch`,
and no row is admitted for the contradicted selection. The barrier is a
deterministic fixture rewrite on the SECOND native read of `cdir/c.txt` (the
receiving range read) inside the SAME outstanding operation.

## ACTUAL_PRODUCTION_DELTA_WITH_A_B_C_JUSTIFICATION

- `apps/vscode/src/sdk/workspace-read-composition.ts` — (B) inclusive range
  derivation, actual returned extent, explicit clipping, empty-window refusal;
  (C) `observableMatchHeld` (incumbent literal/column/preview semantics over
  the same bounded receiving bytes) gating every dependent range admission;
  new pure helper `physicalLineAt`. Operation-wide charged span unchanged
  (`selectionSpan` = spanBefore+1+spanAfter), so `spanLineCount` still reports
  the admitted/charged REQUESTED span, not returned lines.
- `apps/vscode/src/sdk/workspace-read-composition-decision.ts` — new
  non-terminal event `range_clipped` -> `partialCoverage: true`. No new Cause
  value, status or response field.
- `apps/vscode/src/sdk/repository-inspection-tool.ts` — (A) the binding-only
  final check is replaced by the INCUMBENT
  `publicationAuthorized(boundAuthority, publicationRequest, retainedPublicationPaths)`
  (`-> searchDisclosurePermitted`) over the deduplicated union of retained
  candidate/match/range paths, with the existing typed refusal on denial and
  refused/cancelled status precedence preserved.
- `tools/formal-verification/verification/sdt03.bounded-composition.dfy` —
  `RangeClipped` event mirroring the production event (proof-side only).

## REGISTRATION_AUTHORITY_LIMIT_AND_DIRECT_OPERATION_CONSERVATION

No registration, feature flag, profile, policy or ceiling was changed. The
route remains `read_workspace_matches` under the repository-inspection
profile; the tool schema is unchanged (no new field). Direct SDT-05
`publicationAuthorized` / `searchDisclosurePermitted` bodies are unchanged.

## REGISTERED_PRODUCTION_SEAM_WITNESSES_REGRESSIONS_COMMANDS_EXITS

- `cd apps/vscode && <bunx> vitest run --config vitest.config.ts src/sdk/sdt03c1.qualification.test.ts`
  (RED, before repair): 6 failed | 4 passed (10), exit 1.
- `<bunx> vitest run --config vitest.config.ts src/sdk/sdt03c1.qualification.test.ts src/sdk/sdt03.bounded-composition.witness.test.ts`
  (GREEN): 33 passed (33), exit 0 — sdt03c1 10/10, parent SDT-03 witness 23/23.
- `bun factory/scripts/check-repository-hygiene.ts`:
  `repository-root hygiene gate PASS` (27216 tracked paths, 0 ephemeral root
  fixtures, 0 non-portable tracked paths), exit 0 — executed on the
  UNCOMMITTED working copy, NOT on the committed FINAL subject.
- `cd apps/vscode && <bunx> tsc --noEmit`: no diagnostics on stdout.
  NOTE: the canonical `bun run check-types` gate could NOT be executed here
  because its first step `bun run protos` fails with
  `EPERM: operation not permitted, rm '.../apps/vscode/src/shared/proto'` in
  this sandbox. Host obligation `extension-typecheck` is NOT settled.

## DAFNY_MODEL_HARNESS_EXACT_INPUT_HASHES_TOOLCHAIN_SOLVER

- Dafny `/run/current-system/sw/bin/dafny` version `4.11.0`; solver selection
  bundled/default (not separately observable). Python `3.12.14`
  (`/run/current-system/sw/bin/python3`). Bun `1.4.4`
  (`/Volumes/UserData/Users/chistyakov/.bun/bin/bun`, NOT on the default PATH).
  vitest `4.1.10`.
- Model input: `tools/formal-verification/verification/sdt03.bounded-composition.dfy`
  as modified by this ACT (hash in `SHA256SUMS`).

## DAFNY_COMPOSED_PREMISES_P1_P6_AND_PRODUCTION_MAPPING

PARTIAL. The parent P1-P6 obligation set and E1-E6 premises are preserved.
This ACT added the `RangeClipped` event and transition mirroring production.
NOT delivered: the composed-premise resolution of the historical
`RangeAdmitted(ordinal, span, cost)` vs the TypeScript pure `{span, cost}`
event with caller-side eligibility; the new A/B/C obligations (final
retained-path perimeter refusal + payload suppression, clipped/short range
never complete, observable-match mismatch never complete) and their inductive
preservation. See `UNRESOLVED_DIMENSIONS_EXACT_REOPEN`.

## ACTUAL_DAFNY_VERIFY_COUNTS_ERRORS_EXITS

`dafny verify .../sdt03.bounded-composition.dfy` (after the `RangeClipped`
addition): `Dafny program verifier finished with 14 verified, 0 errors`,
command exit 0. The host also emitted
`[toolchain-diagnostic] outcome=CONTAINMENT_UNAVAILABLE ... readiness=UNKNOWN`,
so the containment backend for that invocation is unqualified.

## ACTUAL_DAFNY_AUDIT_FINDINGS_EXITS

`dafny audit .../sdt03.bounded-composition.dfy`: `Dafny auditor completed with
0 findings` (`Dafny program verifier did not attempt verification`), exit 0.
Audit != verify. This audit ran BEFORE the `RangeClipped` edit; the post-edit
audit was not re-executed.

## EXECUTED_ORACLE_RAW_ROWS_HASH

NOT EXECUTED — no executable correspondence harness was delivered by this run.

## INDEPENDENT_PRODUCTION_OBSERVED_ROWS_HASH

NOT EXECUTED — see above.

## EXACT_FAMILY_CASE_FIELD_MAPPING_AND_COMPARATOR_COUNTS_EXIT

NOT EXECUTED — no frozen roster, no expected/observed row comparator and no
comparator exit were produced.

## NEGATIVE_CONTROLS_EXPECTED_ACTUAL_OUTCOMES

NOT EXECUTED. The real-seam RED->GREEN A/B/C witnesses ARE delivered and are
load-bearing causal discriminators, but the five required isolated
negative-control classes (NC-A .. NC-E) were not built or run.

## CQ_APPLICABILITY_POLICY_COHORT_CURRENT_CLAIM_LIMITS

NOT RESOLVED in this run. No claim of CURRENT / aggregate GREEN / CQ
enrollment is made. EPIC-CQ ownership is untouched and no CQ policy, index,
roster or validator was modified.

## SUBJECT_HEAD_TREE_INPUT_CLOSURE

The committed delta (the commit that introduces this report) contains the
three production files, the new witness file and the model edit. SUBJECT
identity is reported by the terminal report.

## FINAL_HEAD_TREE_HOST_GATE_RECEIPTS_AND_LEDGER

Outstanding host obligations remain. No root semantic attestation of D1 was
issued.

## COMMITTED_EVIDENCE_ROOT_SHA256SUMS_VERIFICATION

`SHA256SUMS` in this directory lists this report; it was verified against the
committed bytes.

## FINAL_CLEAN_STATE

No residue left: temp fixtures are removed by the test `afterEach`; no Dafny
compiler residue was generated (no `dafny run` was executed).

## SDT03_SOURCE_QUALIFICATION

PARTIAL: A, B and C are closed on the registered production seam with actual
RED and GREEN receipts; the mandatory formal/executable qualification is not
complete.

## DOGFOOD_HANDOFF

NOT READY. The SDT-03 bounded source qualification is not closed.

## NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED

## ECONOMIC_EFFECT=UNMEASURED

## CLAIM_LIMITS

No snapshot isolation, linearizability or whole-file revision equivalence is
claimed. The C witness claims only observable match continuity at the
qualified receiving boundary. No native/live or economic claim. No VSIX build,
install, extension-host launch, push or release occurred.

## NO_PUSH_NO_RELEASE_NO_VSIX_NO_INSTALL

Confirmed.

## UNRESOLVED_DIMENSIONS_EXACT_REOPEN

1. Q1 — the Dafny model does not yet carry the composed premise over the
   production caller + the pure `range_admitted` relation, nor the P1-P6
   obligations for A (final retained-path/perimeter refusal + payload
   suppression), B (clipped/short range never complete, actual extent) and
   C (observed mismatch never complete), nor inductive counter/Run proofs for
   them; the post-`RangeClipped` `dafny audit` was not re-executed.
   Reopen: add the obligations and lemmas, then `dafny verify` AND
   `dafny audit` exit 0 with zero findings on the final model bytes.
2. Q1/Q2 — no executable correspondence harness (Dafny target py oracle), no
   frozen C1 case roster covering F1-F6 + A/B/C, no independent
   production-observed raw rows, no comparator, no row hashes.
   Reopen: deliver and execute harness + production row capture + comparator
   with missing=duplicate=extra=malformed=mismatch=0.
3. Q2 — the five required negative-control classes (NC-A .. NC-E) were not
   built or run.
   Reopen: build and execute each isolated control, record the intended
   assertion failure, restore and re-run the positive suite.
4. Q3 — mandatory `extension-typecheck` cannot run in this sandbox
   (`bun run protos` fails `EPERM` on `apps/vscode/src/shared/proto`); the
   mandatory host obligations were not settled on the committed FINAL
   identity; CQ applicability was not resolved.
   Reopen: run the canonical gates on the committed FINAL subject, resolve CQ
   applicability from the actual policy/cohort/registry, settle the ledger.
5. The SDT-05 direct final-publication regression and the SDT-01 glob
   conservation regression were not re-executed in this run.

## NEXT_ACT_ADMISSION=NONE_CREATED
