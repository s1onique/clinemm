# ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03)

**First trusted executable qualification producer.**

## Verdict

```
ACT=ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01
VERDICT=PASS
DISPOSITION=CONDITION_BOUND_EXECUTABLE_QUALIFICATION_SOURCE_QUALIFIED

ENTRY_CORRECTION=DONE (W0, committed 77062e6f6)
TRUSTED_PREDICATE_AUTHORITY=DONE (W1/W2, committed 7e1d72e9d c380c9521)
EXECUTABLE_EVIDENCE_PRODUCER=DONE (W2)
EVIDENCE_APPLICABILITY=DONE (W3, committed bfafe0177)
SUBJECT_BINDING=DONE (W3/W4)
QUALIFICATION_AUTHORITY=DONE (W3, real Elm kernel transition)
PERSISTENCE_CONSERVATION=DONE (W1.4 trust boundary)

POSITIVE_QUALIFIED_COMPLETION=ESTABLISHED (real AgentRuntime, status "completed")
TRUTHFUL_NONQUALIFIED_TERMINATION=ESTABLISHED (status "aborted", qualification unproven)
LEGACY_CONSERVATION=ESTABLISHED (exact incumbent outcome preserved)

MANDATORY_CONDITIONS_TOTAL=15
MANDATORY_CONDITIONS_SATISFIED=15
MANDATORY_CONDITIONS_FAILED=0
MANDATORY_CONDITIONS_UNPROVEN=0
MANDATORY_CONDITIONS_BLOCKED=0
```

## Identity

```
REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH=main
REFERENCE_ENTRY_HEAD=1ef6d7a02793ad2a115c59b68c0cb4f29af7da6d
ACTUAL_ENTRY_HEAD=bfafe017741786fa09a5d074df5ee72d39fc209c (W0-W3 already committed on entry)

W0_CORRECTION_HEAD=77062e6f6982e359722399179ea55c3e03591a6f
IMPLEMENTATION_SUBJECT_HEAD=1797792abddde66ccf23bd5ef3c8763bcc82411c (W4)
FINAL_HEAD=(this commit)

WORKTREE_STATE=clean (tracked)

COMPILED_KERNEL_PATH=apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js
COMPILED_KERNEL_SHA256=e8744329fd6eda689e0b6dc3aece595cace9b9b65dfbf19c5131a270d2cb8fae

PROTECTED_STASHES_PRESERVED=YES (daf01-wip; ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02)
EXEMPT_UNTRACKED_FILES_PRESERVED=YES
```

The compiled kernel SHA-256 is identical to the one recorded by the W3 commit
and is reproduced by a fresh canonical rebuild from the final Elm source
(`bash scripts/build-elm.sh`, exit 0). The kernel therefore originates from the
final implementation source; no stale ignored artifact was tested.

## Mandatory entry correction

```
INCOMPATIBLE_ADMISSION_RED=REPRODUCED (W0)
INCOMPATIBLE_ADMISSION_GREEN=PASS (W0)

TWL_DISABLED_QUALIFICATION_ENABLED_OUTCOME=REFUSED (no silent loss of the requested authority)
RESTORED_SESSION_AUTHORITY_ENFORCEMENT=PASS (a restored qualification-required session does not resume through a ledger-disabled route)

LEGACY_EXACT_COMPLETION=PASS (exact status "completed", not merely "not aborted")
LEGACY_TRANSITION_CONSERVATION=PASS (exact committed phase sequence)
```

## Trusted predicate

```
PREDICATE_ID=eqi03.fixed-regression-suite.v1
PREDICATE_DEFINITION_IDENTITY=sha256 over {predicateId, argv, oraclePath, subjectPath}
TRUSTED_ADMISSION_PRODUCER=apps/vscode/src/sdk/task-work-ledger/executable-qualification-producer.ts
  (admitAuthorizedExecutablePredicate — established at task admission from the operator switch)

AUTHORIZED_EXECUTABLE=vitest
AUTHORIZED_ARGUMENTS=["run", "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"] (structured argv; no shell parsing)
TRUSTED_ORACLE_IDENTITY=sha256 of src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts (a separate file the subject never imports)

SUBJECT_IDENTITY_SCHEME=host-computed sha256 of the ACTUAL subject bytes + the ACTUAL oracle bytes
RELEVANT_INPUT_CLOSURE=the exact subject and oracle files the invocation reads, plus the invocation id, the predicate definition digest, the producer identity, the task and session identity
EXECUTION_ISOLATION_BOUNDARY=the incumbent CommandJobManager (the same authority run_commands uses): existing execution permissions, existing sandbox boundary, existing deadline clamping, and the manager's own terminal job record as the exit-status source

OPERATOR_ACTIVATION_PATH=CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1 (environment switch resolved by the activation policy and consumed at task admission)
MODEL_PREDICATE_MUTATION_POSSIBLE=NO (the argv, executable and oracle are frozen host constants; the model-facing ledger tool exposes no qualification operation, and the kernel's qualification transition is reachable only from the host-owned applicability consumer)
```

## Actual executable evidence

```
EXECUTION_PRODUCER=clinemm.task-work-ledger.command-job-manager.v1
ACTUAL_INVOCATION_ID=the manager's own job id
TASK_ID=the session id the predicate is admitted for
SESSION_ID=the session id the predicate is admitted for

OBSERVED_SUBJECT_IDENTITY=sha256 over the subject bytes read immediately before the invocation
OBSERVED_ORACLE_IDENTITY=sha256 over the oracle bytes read immediately before the invocation

POSITIVE_CONTROL_RESULT=pass (exit 0, terminal state "exited")
NEGATIVE_CONTROL_RESULT=fail (exit != 0) against the deliberately wrong subject, through the SAME authorized oracle and the SAME authorized argv

RECEIPT_AUTHORITY=host-owned and in-process; derived from the manager's terminal job record, never from a model-writable path
RECEIPT_APPLICABILITY=task, session, predicate id, definition digest, producer identity, invocation id, subject+oracle digest recomputed at consumption, and outcome

EVIDENCE_CLASS=SYNTHETIC_REAL for the producer/consumer witnesses (a real subprocess against controlled fixture inputs); REAL_PRODUCTION_SEAM for the runtime-composition witness
```

## Qualification and lifecycle

```
INCUMBENT_RED_REPRODUCED=YES (W1.5: the requirement is established, the predicate passes, all mandatory work settles, and the qualification authority is STILL unproven)

QUALIFICATION_INITIAL_STATUS=unproven
QUALIFICATION_AFTER_TRUSTED_PASS=satisfied
QUALIFICATION_AFTER_SUBJECT_CHANGE=unproven (stale evidence refused with subject_mismatch)
QUALIFICATION_AFTER_FABRICATED_RECEIPT=unproven (refused with producer_mismatch)

QUALIFIED_SUCCESS_AUTHORIZED=YES
ACTUAL_POSITIVE_RUNTIME_TERMINAL_STATUS=completed
ACTUAL_POSITIVE_HOST_PHASE=awaiting_followup

PENDING_VERIFICATION_CONSERVATION=PASS
PRODUCTIVE_REPAIR_CONSERVATION=PASS (a failing predicate with an authorized producer permits continuation, not premature termination)

NO_RECOVERY_TERMINAL_STATUS=aborted
NO_RECOVERY_TERMINAL_REASON=the qualification dead-end prefix plus the qualification hold marker
PARTIAL_REPORT_RETAINED=YES
```

## Persistence trust boundary

```
REQUIREMENT_PERSISTENCE_AUTHORITY=durable and conserved (the requirement survives restoration; a model-authored lookalike sidecar cannot create or weaken it)
POSITIVE_EVIDENCE_PERSISTENCE_MODE=host-owned and IN-PROCESS (not durably authenticated)

MODEL_WRITABLE_STORAGE_BOUNDARY=the workspace and ordinary model shell access cannot write the committed ledger; a model-authored sidecar is inert
AUTHORITY_RESTORATION_BOUNDARY=the requirement is restored from the committed kernel model; a persisted "satisfied" string alone grants no credit, because the committed model has no field that could carry one

FABRICATED_PERSISTED_STATUS_ACCEPTED=NO
CROSS_TASK_EVIDENCE_REUSE_ACCEPTED=NO (refused with task_mismatch)

FRESH_VERIFICATION_REQUIRED_AFTER_RESTART=YES
RESIDUAL_TRUST_ASSUMPTIONS=the same-privilege sidecar-rewrite limit is recorded, not papered over; this is NOT a claim of resistance to arbitrary same-process or same-privilege compromise
```

## Executable gates

| Suite or witness | Exact command (run in `apps/vscode`) | Exit | Passed | Failed |
| --- | --- | --- | --- | --- |
| EQI-03 producer | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-producer01.eqi03.test.ts` | 0 | 3 | 0 |
| EQI-03 consumer | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-consumer01.eqi03.test.ts` | 0 | 5 | 0 |
| EQI-03 positive-path RED | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-positive-path-red01.eqi03.test.ts` | 0 | 2 | 0 |
| EQI-03 trust boundary | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-trust-boundary01.eqi03.test.ts` | 0 | 4 | 0 |
| EQI-03 adversarial + necessity (W5) | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-adversarial02.eqi03.test.ts` | 0 | 3 | 0 |
| EQI-03 runtime composition (W4) | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-runtime-composition01.eqi03.test.ts` | 0 | 4 | 0 |
| EQI-02 qualification authority | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-authority01.eqi02.test.ts` | 0 | 10 | 0 |
| EQI-02-C1 operator activation | `bunx vitest run src/sdk/__tests__/task-work-ledger.executable-qualification-operator-activation01.eqi02c1.test.ts` | 0 | 2 | 0 |
| EQI-02-C1 runtime consumer | `bunx vitest run src/sdk/__tests__/task-work-ledger.truthful-qualification-termination02.runtime-consumer.eqi02c1.test.ts` | 0 | 3 | 0 |
| EQI-01 receipt availability | `bunx vitest run src/sdk/__tests__/task-work-ledger.verification-receipt-availability01.eqi01.test.ts` | 0 | 11 | 0 |
| Verification authority (APPVERIF) | `bunx vitest run src/sdk/__tests__/task-work-ledger.verification-authority01.test.ts src/sdk/__tests__/task-work-ledger.verification-authority01.necessity.test.ts` | 0 | 10 | 0 |
| OPC01 completion authority | `bunx vitest run src/sdk/__tests__/task-work-ledger.outcome-preserving-completion01.opc01.test.ts` (+ `.correction01`, `.witnesses`) | 0 | 12 | 0 |
| Affected sweep (15 files, one run) | the suites above in a single `bunx vitest run` | 0 | 72 | 0 |
| Canonical Elm source build | `bash apps/vscode/elm/task-work-ledger/scripts/build-elm.sh` | 0 | 1 kernel | 0 |
| Canonical TS typecheck | `bunx tsc -p tsconfig.json --noEmit` | 0 | — | 0 |
| Lint (changed files) | `bunx --bun @biomejs/biome check --config-path ./biome.jsonc --diagnostic-level=error <changed files>` | 0 | 39 files | 0 |

### The necessity experiment (W5.2)

One positive fixture is held constant — the authorized predicate really passing
against the correct subject — and exactly ONE factor changes per row. The
controlled A/B and A/C comparisons share the same predicate, invocation and
outcome, so the difference in outcome proves the BINDING is what grants the
credit, not merely the existence of a receipt.

| Row | Subject | Trusted predicate result | Applicability | Expected | Observed |
| --- | --- | --- | --- | --- | --- |
| A | correct | Pass | Applicable | Satisfied | satisfied |
| B | byte-different | Pass | Wrong subject | Unproven | refused `subject_mismatch`, unproven |
| C | correct | Pass | Wrong predicate | Unproven | refused `predicate_mismatch`, unproven |
| D | incorrect | Fail | Applicable | Unproven | the predicate really fails, exit != 0 |
| E | — | No trusted receipt | None | Unproven | unproven |
| F | correct | Model claims pass | No trusted observation | Unproven | refused `producer_mismatch`, unproven |

Row B required a correction during development: the subject identity is a
CONTENT DIGEST, so two workspaces holding byte-identical subject bytes are the
SAME subject and the evidence was correctly accepted. The different-subject row
therefore uses byte-different subject bytes, which is the honest discriminator.

### Pre-existing failures (not ACT-owned)

The Elm native suite (`apps/vscode/elm/task-work-ledger/scripts/test-elm.sh`)
does not compile, because EQI-02 (`97f6c2826`) added `qualificationRequirement`
to the kernel's `InitPayload` without updating `tests/TaskWorkLedgerTest.elm`
(last touched `26f0c02cb`, 2026-12-01). The field is already required at the
REFERENCE ENTRY HEAD `1ef6d7a02`, so this break predates EQI-03 and is NOT
ACT-owned. The Elm native suite additionally needs a writable `ELM_HOME` with a
package registry, and the environment's TLS interception prevents
`package.elm-lang.org` from being fetched. The Elm KERNEL BUILD and the kernel
integration tests (the compiled kernel driving the real coordinator) both pass,
and the kernel SHA-256 is unchanged from the W3 commit.

One biome format diagnostic remains in
`src/sdk/task-work-ledger/request-instruction.ts` (a blank line before
`SIBLING_LIMIT`). That file is untouched by this ACT (last committed
`cb8beb710`, 2026-12-08), so the diagnostic is pre-existing and not ACT-owned.
It is deliberately left untouched rather than silently reformatted inside an
unrelated file.

## Conservation

```
LEGACY_DEFAULT_CHANGED=NO
INCUMBENT_VERIFIER_SEMANTICS_CHANGED=NO
SEMANTIC_ATTESTATION_CHANGED=NO

SCHEDULER_CHANGED=NO
STAGNATION_POLICY_CHANGED=NO
RESOURCE_BUDGET_CHANGED=NO

COMMAND_EXECUTION_PERMISSIONS_CHANGED=NO (the incumbent CommandJobManager is reused unchanged)
SANDBOX_BOUNDARY_CHANGED=NO (the existing sandbox path is honoured; the hermetic witnesses use the incumbent break-glass setting)

PROTECTED_STASHES_MODIFIED=NO
HISTORICAL_EVIDENCE_MODIFIED=NO

VSIX_PACKAGED=NO
EXTENSION_INSTALLED=NO
PUSH_PERFORMED=NO

ACT_OWNED_TEST_FAILURES=0
ACT_OWNED_TYPE_DIAGNOSTICS=0
ACT_OWNED_BUILD_FAILURES=0

COMMIT_PERFORMED=YES
```

## Successor recommendation

```
RECOMMENDED_NEXT_ACT=ACT-CLINEMM-QUALIFICATION-ORACLE-ADVERSARIAL-EVALUATION-01
ALIAS=EQI-04

FIRST_POSITIVE_PRODUCER_DELIVERED=YES
QUALIFICATION_SCOPE=ONE host-owned executable predicate (a fixed regression invocation over an independently controlled oracle), evaluated against a content-addressed subject
UNSUPPORTED_PREDICATE_CLASSES=arbitrary natural-language engineering requirements; model-proposed predicates; arbitrary model-supplied command policies; multi-predicate contracts
REMAINING_EVIDENCE_RELEVANCE_GAPS=the incumbent artifact-presence verifier is unchanged, so an unrelated artifact can still satisfy an ordinary verification predicate (the FLA-02 characterization gap is preserved by design)
REMAINING_LIVE_QUALIFICATION_OBLIGATIONS=the evidence is host-owned and in-process, so a restart requires fresh verification; durable authenticated positive evidence is not implemented

NEXT_ACT_EXECUTION_AUTHORIZED=NO
```

EQI-03 establishes that an authorized predicate was genuinely evaluated against
its applicable subject. It does NOT establish that the predicate is sufficiently
comprehensive — that distinction remains explicit and is the subject of EQI-04.
