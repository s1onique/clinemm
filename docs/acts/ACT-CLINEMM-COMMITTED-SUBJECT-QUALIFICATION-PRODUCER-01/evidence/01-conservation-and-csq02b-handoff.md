# CSQ-02A / 01 — Conservation, authority limits and the CSQ-02B handoff

ACT: `ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01` · Branch `main`
Entry HEAD (before this ACT's implementation commit): `f61cf8dd9df44d6946abd239983b543895f4d2c8`

## W4 — Executable conservation

Every row below was produced by a REAL subprocess against a REAL committed fixture
(or, for `W2.7`, against this repository's own commit). No mocked verdict and no
synthetic receipt.

| Control | Actual production seam | Result | Evidence class |
| --- | --- | --- | --- |
| C01 real committed PASS | producer + `CommandJobManager` + `bun test` on a committed fixture | `EXECUTED_PASS` (exit 0, `tests=1 failures=0`, manifest validated) | SYNTHETIC_REAL |
| C02 real committed FAIL | same family, different committed implementation | `EXECUTED_PASS` (outcome `fail`, exit ≠ 0, `failures>0`, validation `outcome_not_pass`) | SYNTHETIC_REAL |
| C03 dirty tracked source | checkout overwritten with the failing implementation | `EXECUTED_PASS` (committed subject still passes; checkout preserved) | SYNTHETIC_REAL |
| C04 untracked / ignored / stale artifact | untracked wrong module, untracked failing test, ignored JUnit, stale JUnit in the checkout | `EXECUTED_PASS` (none consumed; retained artifact proven distinct from the stale file) | SYNTHETIC_REAL |
| C05 moving reference | branch resolved → branch moved → frozen commit qualified | `EXECUTED_PASS` (frozen commit passes; moved branch qualified separately as `fail`) | SYNTHETIC_REAL |
| C06 invalid/unavailable subject | non-existent ref, `--upload-pack=…`, tree id | `EXECUTED_PASS` (`unavailable`, no execution, no fallback to HEAD) | SYNTHETIC_REAL |
| C07 unauthorized check | definition edited after the host established it; option-shaped selection | `EXECUTED_PASS` (refused before execution, zero side effect; the definition seam refuses the shape) | SYNTHETIC_REAL |
| C08 failed spawn | — | `NOT_EXECUTED` (limitation below) | — |
| C09 timeout | real deadline 900 ms vs ≈6 s check | `EXECUTED_PASS` (`timeout`, `deadline_exceeded`, no PASS, workspace disposed) | SYNTHETIC_REAL |
| C10 cancellation | `manager.cancel` on a RUNNING invocation | `EXECUTED_PASS` (`cancelled`, SIGTERM, job terminal, workspace disposed) | SYNTHETIC_REAL |
| C11 output forgery | failing test prints `PASS` + `{"producerOutcome":"pass"}` | `EXECUTED_PASS` (outcome `fail`; the claim is retained as DATA only) | SYNTHETIC_REAL |
| C12 empty/insufficient execution | exit 0 with 1 test against a definition requiring 5 | `EXECUTED_PASS` (`invalid_evidence` `check_discovered_insufficient_tests`) | SYNTHETIC_REAL |
| C13 evidence tampering | artifact appended after production; foreign artifact path | `EXECUTED_PASS` (`artifact_digest_mismatch`; `artifact_outside_evidence_destination`) | SYNTHETIC_REAL |
| C14 subject/invocation correlation | two real passing subjects; cross-subject, cross-invocation, cross-check validation | `EXECUTED_PASS` (`subject_mismatch`, `invocation_mismatch`, `check_mismatch`; correct correlation still valid) | SYNTHETIC_REAL |
| C15 experimental separation | producer imports nothing from the experimental demonstration profile; no demonstration credit read or written | `STRUCTURAL_CONSERVATION` | STRUCTURAL |
| C16 repository conservation | HEAD, branch, index, `status --porcelain`, refs, stash list, untracked operator fixture | `EXECUTED_PASS` (identical before/after PASS+FAIL, including over the REAL repo at `W2.7`) | REAL |
| C17 execution trust & evidence custody | recorded in the manifest's `trustModel`; nothing claimed that is not enforced | `STRUCTURAL_CONSERVATION` | STRUCTURAL |
| C18 cleanup | producer-owned workspace after success and after timeout/cancellation | `EXECUTED_PASS` (`workspaceDisposed=true`; tmp prefix count unchanged; evidence retained) | SYNTHETIC_REAL |
| C19 no automatic requirement | incumbent `resolveQualificationAuthority(policy,{producerComposed:true})` | `EXECUTED_PASS` (capability `available`, requirement `none`/`legacy_default`) | REAL_PRODUCTION_SEAM |
| C20 no completion authority | no exported symbol matching grant/settle/complete; manifest states both claims `false` | `EXECUTED_PASS` | REAL_PRODUCTION_SEAM |

**C08 (`failed spawn`) is NOT claimed.** A non-executable file is refused at the
*definition* seam (`executable_not_executable`), and the definition is re-checked by
SHA-256 before execution, so the producer cannot currently be driven to a
`spawn_failed` terminal class without bypassing its own contract. The classification
path exists (`spawn_failed` → `unavailable`) but is unexercised: reported
`NOT_EXECUTED` rather than inferred.

## Trust and containment (established values only)

```text
SOURCE_MATERIALIZATION_IDENTITY      = git archive of <COMMIT_OID> + blob-manifest re-verification
DEPENDENCY_IDENTITY                  = none required (bun:test + committed module); committed bun.lock SHA-256 recorded
DEPENDENCY_HERMETICITY               = NOT_ESTABLISHED
EXECUTION_ISOLATION                  = incumbent CommandJobManager (no new sandbox claim)
FILESYSTEM_ENFORCEMENT               = NOT_ESTABLISHED_BY_PRODUCER
NETWORK_ENFORCEMENT                  = NOT_ESTABLISHED_BY_PRODUCER
CREDENTIAL_CONSERVATION              = no credential is read, passed or logged by the producer
HOST_EVIDENCE_CUSTODY                = host-written manifest; artifacts written AFTER the workload terminates
WORKLOAD_CAN_MODIFY_AUTHORITY_RECORD = TRUE (same-user filesystem authority; recorded, not hidden)
SOURCE_MUTATION_PROTECTION           = pre/post blob-manifest comparison (mutation → invalid_evidence)
REPRODUCIBLE_BUILD_CLAIM             = NOT_CLAIMED
SLSA_COMPLIANCE_CLAIM                = NOT_CLAIMED
```

The producer isolates **which bytes are qualified**. It does not confine what the
workload may do, and every manifest says so.

## Build and focused qualification

```text
ACTUAL_BUILD_PRODUCER        = bun run build:sdk                  (exit 0)
FOCUSED_TEST_PROCESS_EXIT    = 0
  CSQ-02A witnesses          = 4 files / 19 tests passed
  incumbent QAS-01 + EQI-SC-01 + EQI-03 = 3 files / 27 tests passed
NEW_DIAGNOSTICS              = 0
ACT_OWNED_DIAGNOSTICS        = 0
GLOBAL_PACKAGING_READINESS   = pre-existing diagnostic unchanged:
  task-work-ledger.assurance-obligation-feasibility01.aof01.amendment01.test.ts(513,4) TS2345
  (the same file QAS-01 reported; untouched by this ACT and not repaired here)
DOGFOOD_FEATURE_CONSERVATION = OK (8 switches inventoried; this ACT adds no switch)
```

## DQDA-02 reconciliation

| Question | Established fact |
| --- | --- |
| Stable execution facility availability | `vscode-session-host.ts` composes `qualificationExecutor: commandJobManager`; `session-host.ts` records `producerComposed: input.qualificationExecutor !== undefined` |
| Dogfood execution facility availability | same composition path (one runtime composition; the profile neither adds nor removes the executor) |
| Stable/dogfood qualification CAPABILITY | `resolveQualificationCapability`: unset operator switch + composed producer ⇒ `available(authorized_producer)` |
| Mandatory requirement default | `resolveTaskQualificationRequirement` ⇒ `none` (`legacy_default`) — OBSERVED in C19 |
| Explicit opt-out conservation | `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=0` ⇒ `unavailable(operator_disabled)` (frozen QAS-01 matrix; incumbent suite green) |
| **DQDA-02 necessity** | `DQDA02_STANDALONE_IMPLEMENTATION_NOT_REQUIRED` — the facility is already composed; the missing consumer is the per-task authorization + ingestion surface, which is CSQ-02B, not a new activation switch |

## CSQ-02B handoff (NOT implemented here)

```text
PRODUCER_CONTRACT_QUALIFIED = validateCommittedSubjectQualificationEvidence(...)
ACTUAL_FUTURE_CONSUMER      = the incumbent task qualification authority (Elm kernel + session host), via CSQ-02B
REQUIRED_OPERATOR_TASK_AUTHORIZATION_SURFACE = per-task authorization of (repository, subject, check)
REQUIRED_QUALIFICATION_RESULT_INGESTION      = manifest validation BEFORE any credit is issued
REQUIRED_COMMITTED_REQUIREMENT_CORRELATION   = the COMMITTED requirement, not a recomputed initialization proposal
REMAINING_AUTHORITY_LIMITATIONS             = producer issues no credit; no operator UI; no model-facing tool; C08 unexercised
CSQ02B_IMPLEMENTED          = NO
CSQ03_LIVE_QUALIFICATION    = NOT_EXECUTED
AUTHORITATIVE_CREDIT_ISSUED = NO
COMPLETION_AUTHORITY_CHANGED = NO
```
