# ACT-CLINEMM-DEV-02A-C3-C1 — task-level qualification composition and residual authority conservation

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C3-C1
PARENT_ACT=ACT-CLINEMM-DEV-02A-C3
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D2_INDIVIDUAL_AND_TASK_QUALIFICATION_COMPOSITION_PARTIAL

ENTRY_HEAD=362ef089160d809976803e6860d35fb431a41ae1
ENTRY_TREE=4b438665fb3c54e9d8b59ca6dbfe409ac89fb613
ENTRY_BRANCH=main
ENTRY_WORKTREE_STATUS=clean
ENTRY_PROTECTED_STASHES=2 (daf01-wip, durable-job-observation-01-correction-02)
```

## 1. What was established (executed)

The primary objective of this ACT is met: the incumbent task-level executable
qualification is reachable, it is fed by a REAL executed engineering check, and
the kernel's own decision after it is `authorize_parent_completion`.

```text
INDIVIDUAL_EXECUTABLE_JOURNEY=PASS      (preserved from C3: 2 verified, 1 attested, 0 outstanding)
DISTINCT_EXECUTED_AUTHORIZED_ORACLES=2  (preserved; obligation-level)

FIXTURE_OBLIGATIONS=3
FIXTURE_VERIFIED=2
FIXTURE_ATTESTED=1
FIXTURE_OUTSTANDING=0

TASK_QUALIFICATION_CAUSAL_CLASSIFICATION=FIXTURE_OMITTED_INCUMBENT_QUALIFICATION_INVOCATION
TASK_QUALIFICATION_PRODUCER=clinemm.task-work-ledger.local-working-copy.v1
TASK_QUALIFICATION_PREDICATE=c3c1.task-qualification.aggregation.v1
TASK_QUALIFICATION_EVIDENCE_SCOPE=local-working-copy
TASK_QUALIFICATION_RECEIPT=<a real CommandJobManager job id>   (see qualification.json)
TASK_QUALIFICATION_EVIDENCE_CONSUMED=consumeBoundLocalQualification -> coordinator.recordQualificationEvidence
TASK_QUALIFICATION_STATE=satisfied

NEGATIVE_COMPLETION_EFFECT=hold_parent_completion
NEGATIVE_COMPLETION_REASON=executable_qualification_unproven
POSITIVE_COMPLETION_EFFECT=authorize_parent_completion
POSITIVE_COMPLETION=PASS

COMPOSITION_CONTROLS_EXECUTED=11
COMPOSITION_CONTROLS_PASS=11
```

### 1.1 The causal classification, precisely

C3's fixture attached with `taskQualificationRequirement=executable_qualification_required`
and a `qualificationExecutor`, settled both obligations and the semantic root —
and then asked the completion decision. It never invoked EITHER incumbent
task-level producer. The two existing producers are:

| Producer | Entry point | Evidence scope |
| --- | --- | --- |
| isolated committed-subject | `produceExecutableQualificationEvidence` -> `consumeExecutableQualificationEvidence` | the authorized predicate's own oracle digest |
| **local working copy** | `runLocalWorkingCopyQualification` -> `consumeBoundLocalQualification` | `local-working-copy` |

The production gate (`taskWorkLedgerCompletionGate`) reaches BOTH through
`runAuthorizedQualificationIfRequired` and
`runAuthorizedLocalQualificationIfRequired`. A task-level qualification
therefore requires the host to record an authorizing CONTRACT at the attach
boundary (`localQualificationContract`, or the operator's own
`CLINEMM_TWL_LOCAL_QUALIFICATION` selection). C3's fixture recorded neither, so
`qualificationEvidence` stayed `null` and the kernel held. So the failing
condition was a FIXTURE OMISSION, not a kernel defect and not a completion
policy that needs weakening.

**No production file was changed by this ACT.** The three discarded C3 producer
candidate changes were not resurrected: no new RED production witness appeared.

## 2. The controls (executed)

| ID | Condition | Result |
| --- | --- | --- |
| Q01 | obligations settled, task qualification absent | `hold_parent_completion` / `executable_qualification_unproven` |
| Q02 | task qualification satisfied, O2 unresolved | HELD (`unfinished_mandatory_items`, count 1) with `qualificationState=pass` |
| Q03 | both obligations + qualification satisfied, root unresolved | HELD (`items_awaiting_semantic_attestation`) with `qualificationState=pass` |
| Q04 | everything settled and legitimately qualified | the incumbent gate ADMITS (`gateHold=null`) |
| Q05 | task-level predicate false | no qualified success (`outcome=fail, exit 1`), HOLD |
| Q06 | task-level evidence unavailable | no qualified success (`outcome=unavailable`), HOLD |
| Q07 | stale after a committed subject mutation | stale authority WITHDRAWN, re-execution fails, HOLD |
| Q08 | a hand-authored observation submitted as task evidence | REFUSED (`producer_unverified` class: no producer capability) |
| Q09 | the task-level receipt submitted for an obligation | O1 stays unverified; the task receipt never appears in its receipts |
| Q10 | duplicate/repeated qualification | evidence and authority byte-conserved; no widening |
| Q11 | no requirement and no executable obligations | ordinary completion preserved (`authorize_parent_completion`) |

## 3. Generated artifact identity (W0.1)

```text
ELM_BUILD_COMMAND=bash apps/vscode/elm/task-work-ledger/scripts/build-elm.sh
ELM_SOURCE_IDENTITY=committed sources at 362ef0891 (Main/Domain/Transition/Codec + elm.json)
COMPILED_KERNEL_PATH=apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js
ENTRY_KERNEL_SHA256=fc5308ac...f91751 (gitignored artifact present at entry)
FINAL_KERNEL_SHA256=fc5308ac...f91751 (identical after a rebuild from the committed sources)
ASSURANCE_VOCABULARY_DISCRIMINATOR=the fixture's committed obligations keep assuranceRequirement=executable_verification and settle as verified
```

The rebuild is REPRODUCIBLE, which is what binds the loaded artifact to the
intended sources. Freshness is recorded as PARTIAL rather than PASS because no
source-level PACKAGING freshness gate was implemented (W5.3 was not executed),
and the negative witnesses for an incompatible / unknown assurance value were
not added.

## 4. Regression and compilation

```text
ORIGINAL_REGRESSION_ROSTER=8 predecessor suites (C1 plural-ingress, C2 restoration-liveness,
                             C2 adversarial-strengthening, C3 adversarial, C3 durable-conservation,
                             C3 positive-journey, C3 producer-reachability, C3-C1 composition)
PREDECESSOR_BASELINE_FAILURES=NOT_ESTABLISHED (no isolated entry-source baseline subject was run)
PREDECESSOR_FINAL_FAILURES=0 of 107 executed tests
NEW_PREDECESSOR_REGRESSIONS=0 (relative to the FINAL run only; the entry baseline was not materialized)
F18_CAUSAL_ENUMERATION_REFUSAL=NOT_STRENGTHENED
F19_PRE_RECORD_INTERRUPTION=NOT_EXECUTED
F22_DELETED_RECORD_CONSERVATION=NOT_EXECUTED
F20_NAMESPACE_CONSERVATION=NOT_EXTENDED

CANONICAL_TYPECHECK=bun x tsc --noEmit -> exit 0
PRETEST_COMPILATION=NOT_RETESTED
FULL_BUILD_RESULT=NOT_EXECUTED   (a passing typecheck is not evidence of a full build)
```

## 5. Limitations, honestly classified

The durability and namespace guarantees this ACT was asked to STRENGTHEN
(F19, F22, F18, F20, the commitment-failure taxonomy, A08-C1, A09-C1, A13-C1),
the generated-kernel NEGATIVE compatibility witnesses, the packaging freshness
gate, and a genuine ENTRY-versus-FINAL baseline comparison remain outstanding.
They were not executed in this session, so they are recorded NOT_EXECUTED or
PARTIAL and NOT counted as passes.

```text
UNAUTHORIZED_SET_CONTRACTIONS_ACCEPTED=0 (for the witnesses actually executed)
WEAKENED_PARTIAL_STATE_COMPLETIONS=0
FALSE_VERIFICATIONS_ACCEPTED=0
STALE_RECEIPTS_ACCEPTED=0
UNAUTHORIZED_DOWNGRADES_ACCEPTED=0
DUPLICATE_LOGICAL_SETTLEMENTS=0

FULL_HISTORICAL_REGRESSION_REHABILITATION=PENDING_C4
FULL_DEV_02A_AGGREGATE_QUALIFICATION=PENDING_C4
ORDINARY_PRODUCT_CALLER_REACHABILITY=SOURCE_LEVEL_ONLY
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED
VSIX_PACKAGED=false  EXTENSION_INSTALLED=false  GUI_LAUNCHED=false
```

Reproduce:

```bash
cd apps/vscode
bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.deterministic-execution-verification02a.dev02a-c3c1.qualification-composition.test.ts
```

`NEXT_RECOMMENDED_ACT`: execute the residual durable-set counterexamples
(F19 pre-record interruption, F22 deleted record, F18 causal enumeration, F20
suffix-shaped identity), add A08-C1/A09-C1/A13-C1, add the kernel negative
compatibility witnesses and the packaging freshness gate, and materialize an
isolated entry-source baseline for a genuine ENTRY-versus-FINAL comparison.
