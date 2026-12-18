# ACT-CLINEMM-VTK-08-C7 — mutation ledger

## MODEL LAYER (hardened producer, isolated copies of the frozen C5 model)
Receipt: logs/g07-model-mutants-receipt.txt (VTK08C7_MODEL_MUTANTS_KILLED=9/9, BASELINE=PASS, RESTORED_BASELINE=PASS, DAFNY_VERSION=4.11.0).
Detail: logs/g07-model-mutants-detail.txt (per-variant designated obligation + reason + diagnostics).
Classifier controls: logs/g03-classifier-suite.log (13 pass) — intended semantic rejection KILLED; parse/syntax, resolution/duplicate, timeout, signal, spawn failure, empty output, zero-diagnostic output, unexpected exit code and non-designated-lemma failure rejected as non-kills; surviving mutant SURVIVED; REAL malformed mutant INVALID_MUTANT.

| ID | Designated obligation | Verdict |
| --- | --- | --- |
| M01 | T01_gate_holds_on_mandatory_outstanding | KILLED |
| M02 | T02_invalid_record_not_qualifying | KILLED |
| M03 | T03_unsettled_observation_holds | KILLED |
| M04a | T01_reachable_hold_and_legitimate_release | KILLED |
| M04b | StepConservesFrozenLedger | KILLED |
| M05 | T05_reachable_matched_positive_commit | KILLED |
| M06 | T06_stale_envelope_cannot_borrow_the_candidate | KILLED |
| M07 | T07_each_autonomous_disjunct_blocks_independently | KILLED |
| M08 | T08_mandatory_exclusion_at_permitted_commit | KILLED |

## PRODUCTION-MAPPING LAYER (scratch sibling copies; NOT yet a committed gate-invocable runner)
| ID | Delta (scratch copy only) | Designated oracle | Result | Log |
| --- | --- | --- | --- | --- |
| M06 | coordinator heldCompletionAuthorityRowField drops the held candidate row at marker registration/re-registration (mutant sha a45519598eedae5bbe2719986eabe547e58bcb55fba03c03a28277f7dc5046d2) | CP10c promoted-row identity | KILLED: CP10c failed `expected undefined to be defined`, 1 failed/11 passed, exit 1 | logs/g07-m06-production-mapping-mutant.log |
| M02 | coordinator verifyItem accepts a forged `verified` verdict instead of the real host observation (mutant sha 7c9f9623a34e6631735a1616257eff02d9a558564192dcf8dcdb3073cfbbdddc) | CP04b wrong-oracle/wrong-subject/stale-binding | KILLED: CP04b failed `expected 'verified' not to be 'verified'`, exit 1 | logs/g07-m02-production-mapping-mutant.log |
| M01, M03, M04, M05, M07, M08 | as executed in C6 (see C6 evidence root) | C6 cases | KILLED (C6 evidence; not re-executed under the C7 runner) | C6 evidence root |

Restored positive after each C7 variant: logs/g07-m06-restored-positive.log (12/12), logs/g07-m02-restored-positive.log (13/13).
HONEST GAP: the production-mapping layer is NOT yet produced by a committed gate-invocable runner, so the registered canonical target cannot establish its `production-mutation` layer and refuses with VTK08_REQUIRED_GATE_MISSING.
