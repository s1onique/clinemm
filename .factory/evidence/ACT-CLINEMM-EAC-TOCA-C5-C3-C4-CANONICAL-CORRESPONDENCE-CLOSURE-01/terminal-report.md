# C5-C3-C4 — TERMINAL REPORT (honest PARTIAL — D2)

ACT_ID = ACT-CLINEMM-EAC-TOCA-C5-C3-C4-CANONICAL-CORRESPONDENCE-CLOSURE-01
TERMINAL_DISPOSITION = D2 DEFERRED_TERMINAL_SETTLEMENT_LIVENESS_PARTIAL

## What was actually delivered (executable evidence)

1. Canonical target `toca.committed-handoff-settlement` registered in
   `tools/formal-verification/gate/kernels.ts` and wired (dispatcher + default-roster
   inclusion) in `tools/formal-verification/gate/vtk-qualify.ts`.
2. Real proof producer `vtk_toca.committed-handoff.formal-verify.ts`: 123 verified /
   0 errors, audit 0 findings, no-bypass clean, row roster L01–L08 8/8 and R01–R07
   7/7 (68 declarations), gate controls 4/4.
3. Real correspondence producer `vtk_toca.committed-handoff.correspondence.ts`:
   executes the REAL composed witness (Vitest 3/3) and the witness typecheck
   (`tsconfig.c5c3c1.json`, witness confirmed in program). Row matrix:
   ESTABLISHED L01,L03,L07,L08,R02,R03,D02,D06,Q03;
   NOT_ESTABLISHED L04,R01,R04 → fail-closed.
   The witness gained the real-authority negative-authentication test C08–C12.
4. Real mutation campaign `vtk_toca.committed-handoff.mutants.ts`: M01–M08 killed
   8/8 by proof-obligation failures; canonical-gate controls G01–G04 detected 4/4.
5. `bun run verify:repository-hygiene` EXIT 0 (`raw/q12-repository-hygiene.log`);
   `apps/vscode bun run check-types` EXIT 0 (`raw/q11-extension-typecheck.log`).

## First unestablished mandatory rows (why D2, not D1)

- Correspondence L04 (stale predecessor authority / run fencing on the real seam)
- Correspondence R01 (successor settles, stale predecessor rejected)
- Correspondence R04 (real deferred-capacity eviction, re-observation, settlement)

Remaining ACT scope NOT_EXECUTED this session: W2 P1.1–P1.4 corrections; D01/D03/D04/
D05/D07/D08/D09 residual rows; Q04–Q10 and Q13; unscoped `--adversarial` canonical gate
at a frozen subject; Q14 operator-only.

## Exact attempted command

```
TOCA_HANDOFF_RECEIPT_OUT=<path> bun tools/formal-verification/gate/vtk-qualify.ts \
  --target toca.committed-handoff-settlement
```
EXIT 1 → identity/audit/verify PASS → formal-verify PASS → correspondence exited 1 naming
`REQUIRED_ROW_NOT_ESTABLISHED: L04, R01, R04`.

## Minimal reopen condition

Add real-seam cases for L04/R01/R04 and the W2 P1.1–P1.4 model/contract corrections, then
re-run the canonical target, the unscoped adversarial gate at a frozen subject, and bind
Q01–Q13; Q14 stays operator-only.

## Terminal decision block

```
ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-C3-C4-CANONICAL-CORRESPONDENCE-CLOSURE-01
ENTRY_HEAD=24efde2884528fbb769dc818a3806a1c369b759a
ENTRY_TREE=3de32b5fba758b51c89f55220080fe86cb80edd4
PREDECESSOR_ADMISSION_AND_MANIFESTS=ADMITTED (C1/C2/C3/DEFERRED roots preserved; SHA-256SUMS OK)
ACCEPTED_REPAIR_CONSERVED=YES (no production runtime change)
CAUSAL_ABLATION_ADMISSION=ADMITTED_FROM_C1/C2/C3 (not re-run; no relevant source change)
ENTRY_V2_MODEL_SHA256=36a1f97b3dcf75e57ba2a47492124fdc2902e8f145571f647db4c26ba03ad147
FIRST_CANONICAL_EXECUTION_COMMIT_AND_RECEIPT=0301e7290fe48beadbe2a834883ceaa1a383b763 / raw/w1-first-canonical-execution*
CANONICAL_TARGET_ID_AND_DEFAULT_ROSTER=toca.committed-handoff-settlement; registered; unscoped inclusion wired
CANONICAL_PRODUCERS_EXECUTED=formal-verify PASS; correspondence FAIL (L04,R01,R04); mutation-campaign PASS 8/8 + 4/4
FINAL_MODEL_CONTRACT_SOURCE_HASHES=model 36a1f97b…d147; witness d2b254a7…; vitest config 61880f10…; tsconfig d3989d45…
FORMAL_TOOLCHAIN=dafny 4.11.0; bun 1.4.4; node v26.0.0
L01_L08_PER_THEOREM_AND_CORRESPONDENCE=formal 8/8 rows verified; correspondence ESTABLISHED L01,L03,L07,L08; L02/L04/L05/L06 NOT_ESTABLISHED
R01_R07_RESULTS=formal 7/7 verified; correspondence ESTABLISHED R02,R03; R01,R04 NOT_ESTABLISHED; R05–R07 NOT_EXECUTED
P1_1_R04_EVICTION_REOBSERVATION_SETTLEMENT=NOT_EXECUTED (blocking row R04)
P1_2_INTERVENTION_AUTHORITY=NOT_EXECUTED
P1_3_EXHAUSTION_PRESENTATION=NOT_EXECUTED
P1_4_EPISODE_INVOCATION_LIFETIME=NOT_EXECUTED
PROGRESS_ASSUMPTIONS_AND_SCOPE_LIMITS=progress conditional on eligible delivery; REAL_PRODUCTION_SEAM not LIVE
C1_CONTINUATION_PUBLICATION_AND_DELIVERY=continuation witness GREEN (1 completion; repeated re-eval no second); delivery substituted (disclosed)
M01_M08_G01_G04_RESULTS=M01–M08 KILLED 8/8; G01–G04 DETECTED 4/4
D01_D09_RESULTS=D02,D06(sequential) ESTABLISHED; D03 partial; D01,D04,D05,D07,D08,D09 NOT_EXECUTED
Q01_Q13_RESULTS=Q01,Q02 admitted; Q03 strengthened GREEN; Q11 EXIT 0; Q12 EXIT 0; Q04–Q10,Q13 PARTIAL/NOT_EXECUTED
CANONICAL_DEFAULT_ADVERSARIAL_GATE=NOT_EXECUTED at frozen subject (target-scoped qualify only)
WITNESS_STATIC_INCLUSION=tsc -p tsconfig.c5c3c1.json --noEmit --listFilesOnly EXIT 0, witness in program
NEW_PRODUCTION_DEFECT=NONE observed
PRODUCTION_RUNTIME_DELTA=ZERO (gate registry, producers, witness test only)
QUALIFICATION_SUBJECT_HEAD=db652b36aec74ce132eda93b947a2b703c18e106
QUALIFICATION_SUBJECT_TREE=074ac3c50d676ec70d5d3d7667b4c45894eb8af1
FINAL_HEAD=(evidence-only closure commit; not self-referential)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C4-CANONICAL-CORRESPONDENCE-CLOSURE-01/
MANIFEST_VERIFICATION=SHA-256SUMS verified OK
WORKTREE_STATUS_AND_STASH_CUSTODY=clean tracked after closure; no stashes created/modified
LEDGER_AUTHORIZED_ORACLES_AND_DISPOSITION=root blocked on named mandatory rows; D2 recorded
Q14_LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_ONLY
PUSH=NOT_EXECUTED
VSIX_PACKAGING=NOT_EXECUTED_OPERATOR_ONLY
TERMINAL_DISPOSITION=D2 DEFERRED_TERMINAL_SETTLEMENT_LIVENESS_PARTIAL
PARENT_TOCA_LIVE_CLOSURE=BLOCKED_PENDING_LIVE_QUALIFICATION
REOPEN_CONDITION=L04/R01/R04 real-seam cases + W2 P1.1–P1.4; re-run canonical target and unscoped adversarial gate at frozen subject; bind Q01–Q13
```
