# Terminal report — ACT-CLINEMM-EAC-TOCA-C5-C3-C5

Date: 2026-12-17. Scope actually executed: **W0 (admission) + W1 (acceptance authority + static
gates) + the W1 producer invocation**. W2, W3, W4 and W5 were NOT executed in this session; the ACT
is therefore **D2 (PARTIAL)**. No mandatory row is claimed satisfied beyond what the executed evidence
shows.

## Terminal decision block (populated from execution)

```
ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRESPONDENCE-AUTHORITY-AND-FINAL-QUALIFICATION-01
ENTRY_HEAD=78fec24947d466c9faa6f0e4ebeaf18f201ccd9f
ENTRY_TREE=922ca45146c291e79801e71d385d7d0056581d97
PREDECESSOR_ADMISSION=ADMITTED_BY_ANCESTRY_EQUIVALENCE: anchors 960ec34f/81fc38c6/0301e729/db652b36/9732513d are not ancestors of ENTRY_HEAD; merge-base=24efde288 (C4 entry); rewritten equivalents 1114fb1e9/a30b5f634/a57052a7d/cd574ce5e/78fec2494; committed-handoff producers byte-identical to the C4 subject; no reset performed
ACCEPTED_RUNTIME_REPAIR_CONSERVED=YES: onToolResultCommitted forwarding intact at local-runtime-host.ts:1917, agent-runtime-config-builder.ts:160, types.ts:921; zero runtime production delta
CAUSAL_ABLATION_ADMISSION=NOT_REEXECUTED (no relevant source change); C1/C4 causal evidence preserved from predecessors
P0_PARENT_VALIDATOR_RED=REPRODUCED at the real validateTocaHandoffGateReceipt — commit 18982782d, exit 1, 43 pass / 5 fail, raw/w1-parent-validator-red.log; incomplete correspondence (zero rows and strict subset) was ACCEPTED
P0_PARENT_VALIDATOR_GREEN=YES — commit abd460e4c, exit 0, 51 pass / 0 fail, raw/w1-parent-validator-green.log; roster + identity bindings enforced; positive control accepted
EXACT_REQUIRED_CORRESPONDENCE_ROSTER_AND_VERDICTS=kernels.ts TOCA_HANDOFF_CORRESPONDENCE_ROWS = 30 rows (L01-L08,R01-R07,D01-D09,Q03-Q08); 8 ESTABLISHED (L01,L03,L07,L08,R02,R03,D02,Q03), 2 PARTIAL (D03,D06), 20 NOT_ESTABLISHED (L02,L04,L05,L06,R01,R04,R05,R06,R07,D01,D04,D05,D07,D08,D09,Q04,Q05,Q06,Q07,Q08)
CASE_IDENTITY_AND_FRESH_RECEIPT_BINDING=buildCaseIndex over fresh Vitest JSON: canonical file identity, exact title inside fullName, passed status; rejects non-canonical file, duplicate, skipped/failed/missing; receipt binds MODEL/BRIDGE/BRIDGE_CONFIG/TYPECHECK_PROJECT/GATE sha + 32-hex INVOCATION_NONCE + CASE_NN bindings
SEMANTIC_TYPECHECK_AND_INCLUSION=tsc -p tsconfig.c5c3c1.json --noEmit exit 0 AND --noEmit --listFilesOnly exit 0 with WITNESS_IN_PROGRAM=YES (two separate runs)
TYPECHECK_NEGATIVE_CONTROL=PASS: disposable temp project with TS2322 fails --noEmit (non-zero, TS2322 reported) while --listFilesOnly exits 0 with no diagnostic (gate suite 51 pass)
POSITIVE_RECEIPT_CONTROL=FIXED: G01 now asserts a successful-return 64-hex digest; rejectedWith(...,\"never\") removed; gate-suite positive control accepts the complete 30-row receipt
L04_R01_PRODUCTION_WITNESS=NOT_EXECUTED (W2 outstanding)
L02_R04_EVICTION_REOBSERVATION_SETTLEMENT=NOT_EXECUTED (W2 outstanding; model R04 theorem correction not started)
INTERVENTION_AUTHORITY=NOT_EXECUTED (L06/R05, W3 outstanding)
EXHAUSTION_PRESENTATION=NOT_EXECUTED (L05/R06, W3 outstanding)
EPISODE_INVOCATION_LIFETIME=NOT_EXECUTED (L07/R07, W3 outstanding)
CONTINUATION_DELIVERY_AND_PUBLICATION_SCOPE=ADMITTED_AS_C1_FIXTURE_SCOPE ONLY (continuation delivery and Elm authorization remain substituted; not re-qualified here)
FORMAL_MODEL_HASH_AND_REQUIRED_DECLARATIONS=UNCHANGED: V2 model sha 36a1f97b3dcf75e57ba2a47492124fdc2902e8f145571f647db4c26ba03ad147, 123 verified, 68 required declarations (not re-verified in this session; frozen bytes unchanged)
FORMAL_VERIFY_AUDIT_AND_ASSUMPTIONS=NOT_REEXECUTED_IN_THIS_SESSION (model bytes unchanged; C4 evidence preserved)
L01_L08_MODEL_AND_CORRESPONDENCE=MODEL unchanged; correspondence: L01/L03/L07/L08 ESTABLISHED, L02/L04/L05/L06 NOT_ESTABLISHED
R01_R07_MODEL_AND_CORRESPONDENCE=MODEL unchanged; correspondence: R02/R03 ESTABLISHED, R01/R04/R05/R06/R07 NOT_ESTABLISHED
D01_D09=D02 ESTABLISHED; D03 PARTIAL; D06 PARTIAL; D01,D04,D05,D07,D08,D09 NOT_ESTABLISHED
M01_M08_G01_G04_AND_SUBCONTROLS=M01-M08 NOT re-executed (model unchanged); G01 positive control repaired; W1 subcontrols for incomplete/duplicate/partial/stale/nonzero-child/wrong-file/skipped/missing executed and GREEN
Q01_Q13=Q01,Q02 admitted from predecessors; Q03 correspondence ESTABLISHED; Q04-Q08 NOT ESTABLISHED; Q09-Q13 NOT EXECUTED
SCOPED_CANONICAL_EXIT_AND_RECEIPT=NOT_EXECUTED (canonical target not run in this session)
UNSCOPED_ADVERSARIAL_EXIT_AND_RECEIPT=NOT_EXECUTED
INCUMBENT_REGRESSIONS=NOT_EXECUTED (W4 outstanding)
NEW_PRODUCTION_DEFECT=NONE IDENTIFIED
PRODUCTION_RUNTIME_DELTA=ZERO (W1 delta confined to tools/formal-verification/)
QUALIFICATION_SUBJECT_HEAD=NOT_FROZEN (W5 not reached)
QUALIFICATION_SUBJECT_TREE=NOT_FROZEN
FINAL_HEAD=e33251b307ebabb59b8ec53ce4d867424738300e
FINAL_TREE=454ed4c9907eb23b8678c79dc6097ade5f2a3ed4
EVIDENCE_CLOSURE_COMMIT=evidence-only commit following FINAL_HEAD (these three markdown files + SHA-256SUMS only; no source/test/config/gate bytes after FINAL_HEAD)
SOURCE_DELTA_AFTER_QUALIFICATION=N_A (no qualification subject frozen)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRESPONDENCE-AUTHORITY-AND-FINAL-QUALIFICATION-01/
MANIFEST_VERIFICATION=SHA-256SUMS verified in this session
WORKTREE_AND_STASH_CUSTODY=CLEAN_WORKTREE / ZERO_STASHES
HOST_ORACLE_AND_LEDGER_DISPOSITION=ROOT BLOCKED_PARTIAL; children repository-hygiene and extension-typecheck remain pending and unverified on this subject
Q14_LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_ONLY
PUSH=NOT_EXECUTED
VSIX_PACKAGING=NOT_EXECUTED_OPERATOR_ONLY
TERMINAL_DISPOSITION=D2 DEFERRED_TERMINAL_SETTLEMENT_LIVENESS_PARTIAL
PARENT_TOCA_LIVE_CLOSURE=BLOCKED_PENDING_SOURCE_AND_LIVE_QUALIFICATION
REOPEN_CONDITION=Resume at W2: add real production witnesses for L04/R01 (successor fencing + progress) and L02/R04 (capacity eviction, re-observation, exactly-once settlement) with the corrected R04 model theorem plus proof/audit/mutant re-run on the changed bytes, then W3 remaining contracts, then W4 canonical scoped+unscoped adversarial gates and incumbent regressions, then W5 frozen subject and operator handoff
```

## First unmet mandatory row

**L04/R01 production correspondence witness (W2).** The acceptance authority now refuses the
incomplete roster, so the correspondence producer correctly exits 1 naming 20 unestablished rows and
2 PARTIAL rows (see `w1-acceptance-authority.md` §3).

## Achieved and verified in this session (executed, committed)

- `18982782d` — executable RED at the real parent validator (43 pass / 5 fail, exit 1).
- `abd460e4c` — GREEN: canonical 30-row roster enforcement, receipt-key whitelist, per-invocation
  nonce and producer/config digest binding, case-derived verdicts, real semantic typecheck separated
  from listing, G01 positive control repair. Gate suite 51 pass / 0 fail, exit 0.
- `e33251b30` — fresh producer invocation evidence (bridge 3/3, typecheck exit 0, fail-closed receipt).

## Explicit limitations (honest)

- No canonical scoped/unscoped adversarial gate run was executed on this subject.
- Formal verification and mutation campaign were not re-executed (model bytes unchanged); their
  predecessor evidence is preserved, not re-verified here.
- Q09 incumbent regressions, Q11 extension `check-types`, Q12 repository hygiene and Q13 subject
  freeze were not run in this session. No success claim is made for them.
- Q14 live qualification is operator-only and NOT_EXECUTED.
- This is an honest partial stop: the remaining session execution budget was insufficient to author
  and qualify the W2/W3 production witnesses and the canonical adversarial run. All work is committed
  and the exact resume point is recorded above.
