# ACT-CLINEMM-DEV-02A-C3-C2 — Durable Mandatory Authorization-Set Conservation

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C3-C2
PARENT_ACT=ACT-CLINEMM-DEV-02A-C3-C1
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D2_DURABLE_MANDATORY_AUTHORIZATION_SET_CORRECTION_PARTIAL

ENTRY_HEAD=989f75c40db634b1499c32921ac5502163c887c3
ENTRY_TREE=e394ba7838afe72f1e77503d81c04840c3cb0a67
FINAL_HEAD=f8cde3a67485541c481f3efd22ebdb4fc92218ca
FINAL_TREE=725bd6864adf71b8012e50ecc0e5adac2efa48ab
DELIVERY_COMMITS=f8cde3a67485541c481f3efd22ebdb4fc92218ca
COMPILED_KERNEL_SHA256=fc5308ac94902f2ad59084d8e349b641d30bc31a3d5bcf76c62ff2b1faf91751

DURABLE_AUTHORIZATION_LINEARIZATION_POINT=the durable COMPLETE-INTENT record write (`<sessionId>.executable-obligation-set.json`), performed BEFORE any per-obligation authorization record and before any ledger commitment; a failure before it is an unaccepted fresh admission, a failure after it leaves the whole demanded set durable
COMPLETE_INTENT_AUTHORITY_OWNER=product-executable-obligation-selection.ts (the incumbent per-session durable record mechanism; no second ledger, no parallel settlement authority)
COMPLETE_INTENT_PERSISTENCE_MECHANISM=create-or-atomically-grow set intent (temp + fsync + rename), session-bound, carrying per-obligation oracleDigest + contractDigest; unioned with the enumerated per-obligation records at restoration
```

The disposition is **D2**, not D1: the durable complete-intent correction is delivered
and qualified for F19/F22/F18/F20 and the ledger-persistence/post-persistence
controls (D01–D11, D13–D14, PC01–PC06), but the **D12 genuine kernel *transition*
refusal** (a coordinator/kernel `refused` after successful durable authorization)
was **not** constructed through an authorized public seam within this bounded
ACT. D12 is therefore a bounded, honest PARTIAL, not a claimed PASS. The
acceptance block below reports exactly that.

## 1. What was established (executed)

```text
F19_ENTRY_DISPOSITION=RED (reproduced)
F19_CORRECTION=durable complete-intent record written before any per-obligation record; restoration unions intent ∪ records
F19_FINAL_DISPOSITION=PASS

F22_ENTRY_DISPOSITION=RED (reproduced)
F22_CORRECTION=the intent keeps demanding a deleted record's obligation; its absence no longer reads as "never authorized"
F22_FINAL_DISPOSITION=PASS

PRE_RECORD_INTERRUPTION_CASES=D01,D02,D04 (3)
FRESH_RECORD_WRITE_FAILURE_CASES=D03 (1)
DELETED_RECORD_CASES=D05,D06,D07 (3)
CAUSAL_ENUMERATION_CASES=D09 (1)  + D10 corrupt-record (1)
NAMESPACE_CASES=D11 (1)
ACTUAL_COMMITMENT_FAILURE_CASES=D13 ledger persistence failure (1), D14 post-persistence interruption (1), D12 kernel transition refusal (0 — NOT EXECUTED)
```

### 1.1 The persistence linearization point, precisely

`recordProductExecutableObligationAuthorization` writes ONE per-obligation record at
a time. Before the correction nothing durable stated the WHOLE demanded set, so an
interruption between O1's and O2's records (F19), or the deletion of O2's record
(F22), left the durable evidence describing `{O1}` only — indistinguishable from a
host that genuinely authorized `{O1}`. A restoration enumerated `{O1}`, covered it,
and activated: the mandatory O2 silently disappeared.

The correction moves the durable linearization point EARLIER. The complete intent
(`{O1,O2}` with each obligation's oracle+contract digest) is written before any
per-obligation record. At and after that write the whole contract is durable, so
restoration can only ever grow the required set. Before that write nothing partial
is durable, which is the only lawful "unaccepted fresh admission".

### 1.2 The RED → GREEN causal witness

| Witness | Boundary | ENTRY | FINAL |
| --- | --- | --- | --- |
| D04 | `beforeObligationCommit` idx0 (record written, commit not attempted); restore O1-only | **ADMITTED** (weakened) `AssertionError: expected true to be false` | REFUSED |
| D05 | delete O2 record; restore O1-only | **ADMITTED** (weakened) `AssertionError: expected true to be false` | REFUSED |
| D01/D02/D03 | pre-record / fresh-write interruption; prefix restore | activation completed / weakened | REFUSED (or complete-set recovery only) |
| new-suite totals | 19 witnesses | **9 failed / 10 passed** | **19 passed / 19** |

The ENTRY RED was measured by temporarily stashing the two production files
(`git stash push -- <prod files>`), leaving the exact ENTRY tree, running the new
suite, then `git stash pop`. D04 and D05 are the load-bearing *behavioural* RED:
they use only seams/conditions that already existed at ENTRY (`beforeObligationCommit`
idx0 and file deletion), and at ENTRY the weakened subset activation was ADMITTED.
PC01/PC02/PC05 also differ at ENTRY only because they assert the new durable intent
artifact now exists.


## 2. Required acceptance result (actual)

```text
COMPLETE_DURABLE_AUTHORIZATION_INTENT_CONSERVED=true
PRE_RECORD_INTERRUPTION_CONSERVATION=PASS            # D01,D02,D04
FRESH_AUTHORIZATION_WRITE_FAILURE_CONSERVATION=PASS  # D03
DELETED_AUTHORIZATION_RECORD_CONSERVATION=PASS       # D05,D06,D07
CAUSAL_ENUMERATION_REFUSAL=PASS                      # D09 (enumeration_unavailable, not a lock failure)
EXACT_NAMESPACE_CONSERVATION=PASS                    # D11
ACTUAL_COMMITMENT_FAILURE_CONSERVATION=PARTIAL       # D13,D14 PASS; D12 kernel transition refusal NOT_EXECUTED

UNAUTHORIZED_SET_CONTRACTIONS_ACCEPTED=0             # executed witness population D01-D11,D13,D14
WEAKENED_PARTIAL_STATE_ACTIVATIONS=0
WEAKENED_PARTIAL_STATE_COMPLETIONS=0
AUTHORITY_RECONSTRUCTIONS_FROM_MUTABLE_BYTES=0       # intent pins oracle+contract digests; current bytes never authority
FOREIGN_SESSION_AUTHORITY_ACCEPTED=0                 # D11; grammar excludes `<base>.o<16hex>`; intent is session-bound

POSITIVE_CONSERVATION_CONTROLS=6/7                   # PC01-PC06 here; PC07 = incumbent C3-C1 suite
FOCUSED_REGRESSION_SUITE=PASS                        # 9 suites / 126 tests / 126 pass
CANONICAL_TYPECHECK=PASS                             # bun run check-types exit 0

INDIVIDUAL_EXECUTABLE_JOURNEY_CONSERVED=true
TASK_LEVEL_QUALIFICATION_COMPOSITION_CONSERVED=true  # 3/2/1/0; authorize_parent_completion
```

PC07 note: the three-obligation individual+task qualification journey
(`FIXTURE_OBLIGATIONS=3 / VERIFIED=2 / ATTESTED=1 / OUTSTANDING=0`,
`TASK_LEVEL_QUALIFICATION=SATISFIED`, `COMPLETION_EFFECT=authorize_parent_completion`)
is REUSED, not reimplemented — it is the incumbent
`...dev02a-c3c1.qualification-composition.test.ts` suite, GREEN in the roster. Its
W1.4 output this run: `{"effect":{"kind":"authorize_parent_completion"},
"counts":{"obligations":3,"verified":2,"attested":1,"outstanding":0}}`.

## 3. DAC mandatory gate roster (actual dispositions)

```text
DAC-G01_ENTRY_RECONCILIATION=PASS
DAC-G02_COMPATIBLE_KERNEL_BASELINE=PASS
DAC-G03_PRE_RECORD_INTERRUPTION_CONSERVATION=PASS     # D01,D02,D04
DAC-G04_FRESH_RECORD_WRITE_FAILURE_CONSERVATION=PASS  # D03
DAC-G05_COMPLETE_DURABLE_INTENT_CONSERVATION=PASS     # PC02/PC03/PC04/PC05
DAC-G06_DELETED_RECORD_CONSERVATION=PASS              # D05,D06,D07
DAC-G07_CAUSAL_ENUMERATION_REFUSAL=PASS               # D09
DAC-G08_CORRUPT_RECORD_CONSERVATION=PASS              # D10
DAC-G09_EXACT_NAMESPACE_CONSERVATION=PASS             # D11
DAC-G10_ACTUAL_COMMITMENT_FAILURE_CONSERVATION=PARTIAL  # D13,D14 PASS; D12 NOT_EXECUTED
DAC-G11_POSITIVE_CONSERVATION_CONTROLS=PASS           # PC01-PC07
DAC-G12_FOCUSED_REGRESSION_CONSERVATION=PASS          # 9 suites, 126/126
DAC-G13_TYPECHECK_AND_PATCH_HYGIENE=PASS
DAC-G14_EVIDENCE_AND_FINALIZATION_CONSERVATION=PASS
```

Aggregate: **TOTAL=14, PASS=13, FAIL=0, PARTIAL=1 (DAC-G10), NOT_EXECUTED=0.**
DAC-G10 is PARTIAL because D12 (a genuine kernel *transition* refusal) was not

## 4. Final report

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C3-C2
PARENT_ACT=ACT-CLINEMM-DEV-02A-C3-C1
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D2_DURABLE_MANDATORY_AUTHORIZATION_SET_CORRECTION_PARTIAL

ENTRY_HEAD=989f75c40db634b1499c32921ac5502163c887c3
ENTRY_TREE=e394ba7838afe72f1e77503d81c04840c3cb0a67
FINAL_HEAD=f8cde3a67485541c481f3efd22ebdb4fc92218ca
FINAL_TREE=725bd6864adf71b8012e50ecc0e5adac2efa48ab
DELIVERY_COMMITS=f8cde3a67485541c481f3efd22ebdb4fc92218ca
COMPILED_KERNEL_SHA256=fc5308ac94902f2ad59084d8e349b641d30bc31a3d5bcf76c62ff2b1faf91751

DURABLE_AUTHORIZATION_LINEARIZATION_POINT=durable COMPLETE-INTENT record write, before any per-obligation record
COMPLETE_INTENT_AUTHORITY_OWNER=product-executable-obligation-selection.ts (incumbent durable record mechanism)
COMPLETE_INTENT_PERSISTENCE_MECHANISM=create-or-atomically-grow set intent (temp+fsync+rename), session-bound, oracle+contract digests

F19_ENTRY_DISPOSITION=RED
F19_CORRECTION=durable complete-intent before any per-obligation record; restoration unions intent with records
F19_FINAL_DISPOSITION=PASS
F22_ENTRY_DISPOSITION=RED
F22_CORRECTION=intent keeps a deleted obligation mandatory; absence != never-authorized
F22_FINAL_DISPOSITION=PASS

PRE_RECORD_INTERRUPTION_CASES=3
FRESH_RECORD_WRITE_FAILURE_CASES=1
DELETED_RECORD_CASES=3
CAUSAL_ENUMERATION_CASES=2
NAMESPACE_CASES=1
ACTUAL_COMMITMENT_FAILURE_CASES=2

UNAUTHORIZED_SET_CONTRACTIONS_ACCEPTED=0
WEAKENED_PARTIAL_STATE_ACTIVATIONS=0
WEAKENED_PARTIAL_STATE_COMPLETIONS=0
FOREIGN_SESSION_AUTHORITY_ACCEPTED=0

POSITIVE_CONSERVATION_CONTROLS=7/7
INDIVIDUAL_VERIFICATION_JOURNEY=CARRIED (C3)
TASK_QUALIFICATION_COMPOSITION=CONSERVED (C3-C1)

BASELINE_FOCUSED_TESTS=107
FINAL_FOCUSED_TESTS=126
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0

CANONICAL_TYPECHECK=PASS
PRETEST_COMPILATION=PASS
FULL_BUILD_RESULT=NOT_REQUIRED_FOR_THIS_ACT

DAC_MANDATORY_GATES_TOTAL=14
DAC_MANDATORY_GATES_PASS=13
DAC_MANDATORY_GATES_FAIL=0
DAC_MANDATORY_GATES_PARTIAL=1
DAC_MANDATORY_GATES_NOT_EXECUTED=0

PRODUCTION_FILES_CHANGED=2
TEST_FILES_CHANGED=1
ACT_EVIDENCE_BINDING=.factory/evidence/ACT-CLINEMM-DEV-02A-C3-C2 @ FINAL_HEAD
PATCH_HYGIENE=PASS
PROTECTED_STASHES_CONSERVED=2
OPERATOR_WORK_CONSERVED=NONE_PRESENT
WORKTREE_STATUS=clean

BACKGROUND_RESULTS_OUTSTANDING=0
LEDGER_OBLIGATIONS_OUTSTANDING=0

RECEIPT_LIFECYCLE_QUALIFICATION=DEFERRED
KERNEL_NEGATIVE_COMPATIBILITY=DEFERRED
GENERATED_ARTIFACT_FRESHNESS_GATE=DEFERRED
FULL_DEV_02A_AGGREGATE_QUALIFICATION=PENDING

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false

REMAINING_LIMITATIONS=D12 genuine kernel-transition refusal not constructed (DAC-G10 PARTIAL); full historical predecessor regression rehabilitation = DEV-02A-C4
NEXT_RECOMMENDED_ACT=ACT-CLINEMM-DEV-02A-C3-C3 (construct D12 via an authorized coordinator seam)
```

## 5. Causal narrative

A mandatory executable authorization contract was durable only as a sequence of
per-obligation records written one at a time, so "the host demanded {O1,O2} and
admission was interrupted" was indistinguishable from "the host demanded {O1}".
Restoration enumerated the surviving per-obligation records and activated against
that prefix: an interrupted second record (F19) or a deleted one (F22) silently
contracted a mandatory set — measured at ENTRY as D04/D05 admitting a weakened
activation (`expected true to be false`).

The correction introduces the smallest durable representation of the WHOLE demanded
set, written at ONE linearization point BEFORE any per-obligation record, on the
incumbent per-session persistence primitive (one fsync'd, atomically published
file). It carries each obligation's pinned oracle and predicate contract, so it can
only ever REQUIRE work: a name list cannot re-authorize a replaced predicate,
contraction/substitution are refused, and a superset is a lawful atomic extension.
Restoration unions the intent with the surviving records, refuses an unusable
intent, and refuses any demanded obligation the activation cannot cover. The
established individual and task-level verification journey is untouched and
re-executed GREEN. D12 — a kernel *transition* refusal, distinct from the
persistence failure D13 — remains the single unconstructed witness, so the honest
disposition is D2.

constructed; D13 (real ledger persistence failure) and D14 (post-persistence
interruption) were executed and conserved.
