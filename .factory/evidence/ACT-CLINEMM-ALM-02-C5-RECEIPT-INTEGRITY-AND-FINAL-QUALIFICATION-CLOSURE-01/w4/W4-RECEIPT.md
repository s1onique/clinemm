# ACT-CLINEMM-ALM-02-C5 — W4 fresh exact-subject executable correspondence

Qualifying subject: HEAD `55b4b6b7660b97cc40c829eea36bc831a67bee0d`,
tree `0481e7bb6cbfe46dd85cae79508881968eefd699` (tracked tree clean; the W3 commit is
evidence-only, qualifying tool bytes are those of `50fe1f0f`). Runner:
`tools/formal-verification/verification/alm02c4.correspondence-runner.ts` (repaired W1b
parent-owned launch expectations; committed bytes).

## R — fresh runtime capture (incumbent Vitest route)

Command: `cd apps/vscode && bunx vitest run --config vitest.config.ts
src/sdk/__tests__/alm02c4.w1.observed-trace.test.ts`.
Raw capture: `runtime-capture.log`; true child exit **0**; 4/4 tests passed.
Extracted exactly 19 `[alm02c4-w1-row]` rows from the raw stdout →
`rows-c5-w4.jsonl` (sha256 `9bc3668b07d30f78dfaf205ce4431e9b5bd68cf6783ea16604f5d96b1fb82989`).

Keys (19/19, exact frozen roster; 13 C2 + 3 C3 + 3 declared extras):
F01.semicolon, F01b.andand, F07.exact, F07g.glob, F07b.root-exact, F08.neutral, F02,
F03, F04, F05, F06, F09.off, F09.revoked, C3-AP1.approve, C3-AP2.decline,
C3-AP3.foreign, C4-EX1.human-learn-off, C4-EX2.learn-reserve-refused,
C4-EX3.prepare-failure.

`rows-vs-c4-diff.txt` is empty: the rows are semantically identical to the C4 capture
modulo the owned temp directory path (`apps/vscode/.factory/tmp/alm02c4-w1-*`).

## E — fresh compiled C2 oracle child (within the runner run)

`dafny run --target:py tools/formal-verification/verification/alm02c2.correspondence-harness.dfy`
launched by `runChild` with a fresh invocation id allocated before launch.
exit 0, signal null, timeout false, stdout lines 10, stdout sha256
`48794efc51b53df2236fe8ac5bb9156a1e8fd98bc4b903f10fc292b5269cbc96` (parsed 9
`ALM02C2_ROW|` rows). An independent raw re-run (`e-raw-stdout.txt`) produced the same
sha256. E has no runtime-trace input (inputSha256 null is the genuine N/A; its
source/harness identity is bound in the subject roster).

**E denominator:** 8 autonomous exact keys × 4 original fields (shadow, admitted, cards,
starts) = 32 field comparisons, plus the explicit `F07.exact` reconciliation
(oracle predicts 0 autonomous starts; observed 1 via operator approval: requires
`explicitApprovals >= 1` and compiled `human=true`; never equated with the independent
predicate).

## V — fresh compiled C4 relation child over the admitted trace

Generated trace input in an owned temp dir (removed after run); bound by
`generatedTraceSha256`. `dafny run --target:py <trace.dfy>`: exit 0, signal null,
timeout false, input sha = rows sha `9bc3668b…`, stdout sha256 `b44a5613…`, 21 lines.
19 relation rows (`ALM02C4_REL|…`) and trace summary `19,true,8,8` — conserves the C4
historical summary `19,true,8,8`. Every row `withinBound=true`; totals:
observed/permitted = 8/8 (see `correspondence-receipt.json`).

## T — admission at the boundary

19/19 rows admitted with the declared fields, exact roster, occurrence identity bound,
policy sha bound, typed-projection fidelity (64 raw→typed field equations over 19 rows).
Subject: 13 LOAD_BEARING members resolved to committed blobs with worktree readback
equality (`subjectBound=true`).

## Normal evaluation and controls through the SAME runner

`correspondence-run.log`: `{"normalOk":true,"normalCause":null,"controls":"12/12","subjectBound":true}`,
runner exit 0. Normal evaluation: 24 checks passed (19 `T_row:*` + T_roster_exact,
T_identity_bound, T_projection_fidelity, E_oracle_match, V_relation_total).

12/12 sensitivity controls rejected by intended cause (same path, mutated copies of the
fresh admitted evidence; none re-signed):
X01_decline_forged_start → V_within_bound:C3-AP2.decline;
X02_string_count → T_type; X03_duplicate_decoded_key → T_duplicate_or_decode;
X04_extra_oracle_row → E_extra_oracle_row;
C4_wrong_projected_prepare_count → T_projection_fidelity;
C4_synthetic_reserve_true → T_projection_fidelity;
C4_subject_blob_drift → subject_blob_drift; C4_child_substitution → child_substitution;
C4_child_nonzero → child_receipt_invalid;
C4_child_partial_emission → V_missing_or_extra_relation_row;
C4_foreign_owner_approval → T_occurrence_identity;
C4_missing_learn_reserve → V_within_bound:C4-EX2.learn-reserve-refused.

## Frozen C2/C3 witness suites re-run (focused, no evidence-writing tests)

`c2c3-witness-recheck.log`: `alm02c2.w3.paired-panel.test.ts` +
`alm02c3.w2.approval-capture.test.ts` — 8 tests passed, exit 0.

Required vocabulary: PRODUCTION_DELTA=NONE; CORPUS_DELTA=NONE;
EXISTING_FORMAL_MODEL_DELTA=NONE; NEW_FORMAL_MODEL_DELTA=NONE; FORMAL_HARNESS_DELTA=NONE;
LIVE=NOT_OBSERVED; OS_STARTS=NOT_OBSERVED (inert fixture receiver only).
