# 01 — Local working-copy qualification and conservation (W1–W6)

ACT: `ACT-CLINEMM-LOCAL-QUALIFICATION-SIMPLIFICATION-01` (LQS-01)

## W1 — Existing authority call chain (source-bound)

| Question | Answer | Seam |
| --- | --- | --- |
| Can existing command receipts prove execution? | **YES** | `apps/vscode/src/sdk/command-job-manager.ts` — `CommandJobManager.start()` mints the job id; `status()` returns the host's own `CommandJobSnapshot` (`state` ∈ `running\|exited\|deadline_exceeded\|cancelled\|spawn_failed\|containment_failed`, `exitCode`, `signal`). |
| Can existing receipts bind the actual check? | **PARTIALLY** | The manager binds the job, command and cwd, but not an *authorized check identity* or a *definition digest*. That was the missing field. |
| Can existing receipts bind task and workspace? | **PARTIALLY** | Terminal lifecycle events already carry `ownerSessionId` / `ownerTaskId`; `cwd` is the workspace. Task/session **correlation** existed; **enforcement at a qualification gate** did not. |
| Can existing engineering identity invalidate stale results? | **PARTIALLY** | `adjudication-source-revision-resolver.ts` resolves HEAD + clean state; nothing bound a *qualification* result to a source subject. |
| Is a new local producer actually necessary? | **A MINIMAL RECEIPT COMPOSITION, NOT A PRODUCER STACK** | Execution, supervision, cancellation, terminal observation and producer-capability authenticity all exist. What was missing is the *minimum missing identity*: authorized check + task/session/workspace + source subject + pre/post conservation, composed over the incumbent facilities. |

Deliberately **not** reused: the isolated predicate
(`executable-qualification-producer.ts` / `-predicate.ts` / `committed-subject-qualification.ts`,
CSQ-02A/C1). That path is hard-bound to one predicate id, fixed oracle/harness fixtures and a
staged `node_modules` snapshot — i.e. materialisation. It remains intact, experimental, and
outside the routine path.

## Implementation

`apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts`
(691 lines: 465 code, 170 comment, 56 blank).

- **Authorized check** (`declareAuthorizedLocalCheck`): host-owned definition
  (`checkId`, `executable`, `argv`, `cwdRelative`, `executionDeadlineMs`,
  `successCriterion: exit_status_zero`, `relevantPaths`) with a computed `definitionDigest`
  and an in-process `WeakSet` capability. The model never supplies an executable, argv or cwd.
- **Source subject** (`observeLocalSourceSubject`): HEAD, HEAD tree, and a digest over the
  **exact bytes** of every dirty tracked file plus the check's *relevant* untracked inputs.
  Deliberately not a digest of `git status` text — two different edits to one file produce the
  same porcelain status.
- **Producer** (`runLocalWorkingCopyQualification`): refuses an unauthorized check; refuses
  unexplained tracked dirt; runs the structured command through `CommandJobManager.start`;
  waits on `status()` with a bounded loop; cancels and reports `invocation_still_running`
  rather than orphaning a live job; classifies the terminal class faithfully; then re-observes
  the subject and turns any spanning change into `invalidated`.
- **Consumer** (`consumeLocalWorkingCopyQualification`): assurance ceiling first, then
  capability authenticity (object identity, not receipt shape), then task/session/workspace/
  check/definition correlation, then outcome, then freshness recomputed from live bytes.

`NEW_PUBLIC_PROTOCOL_FIELDS=0`. `NEW_SCHEDULER=NO`. `NEW_COMMAND_MANAGER=NO`.
`NEW_XML_PARSER=NO`. `NEW_EVIDENCE_DATABASE=NO`. No durable anchor store: the receipt is
explicitly run-scoped.

## W2/W4 — Real execution

`apps/vscode/src/sdk/__tests__/task-work-ledger.local-working-copy-qualification01.lqs01.test.ts`
— 15 controls, **15 passed**, process exit 0.

The in-repo positive uses a REAL engineering check of THIS repository, executed in THIS working
copy: `bun test factory/scripts/repository-hygiene.test.ts` (standalone: 9 pass / 0 fail, 204 ms).

| Witness | Actual command | Actual workspace | Terminal result | Qualification outcome |
| --- | --- | --- | --- | --- |
| C01 REAL_PASS | `bun test factory/scripts/repository-hygiene.test.ts` | incumbent working copy (HEAD `587785989`) | `exited`, exit 0 | `pass` → consumed `satisfied` |
| C02 REAL_FAIL | `bun check.ts` (fixture, exit 3) | disposable git fixture, qualified **in place** | `exited`, exit 3 | `fail` → `outcome_not_pass` |
| C03 CHECK_CORRELATION | the same pass run | fixture | `exited`, exit 0 | refused: `check_mismatch`, `definition_mismatch` |
| C04 TASK_CORRELATION | the same pass run | fixture | `exited`, exit 0 | refused: `task_mismatch`, `session_mismatch` |
| C05 WRONG_WORKSPACE | the same pass run | fixture A vs fixture B | `exited`, exit 0 | refused: `workspace_mismatch` |
| C06 DIRTY_SOURCE | none attempted | fixture with operator edit | no job started | refused: `tracked_source_dirty`; edit preserved byte-for-byte |
| C07 SOURCE_MUTATION_INVALIDATION | `bun check.ts` (mutates then exits 0) | fixture | `exited`, exit 0 | **`invalidated`** (`source_changed_during_execution`) |
| C08 STALE_EVIDENCE_REJECTION | pass run, then edit, then a real new commit | fixture | `exited`, exit 0 | `pass` rejected as `stale_source`; a fresh run qualifies |
| C09 TERMINAL_LIFECYCLE | `bun check.ts` (60 s sleep, 800 ms deadline) | fixture | `deadline_exceeded` | `timeout`; job terminal, no orphan; bounded < 20 s |
| C10 FABRICATED_CLAIM | pass run + JSON look-alike | fixture | `exited`, exit 0 | look-alike refused: `receipt_unverified` |
| C11 CACHE_REUSE | pass run with untracked `node_modules/.cache` | fixture | `exited`, exit 0 | `pass`; HEAD unchanged; no materialisation |
| C12 ORDINARY_TASK_CONSERVATION | pass run | fixture | — | module has no kernel write seam; consumption is a pure read |
| C13 MANDATORY_AUTHORITY_CONSERVATION | pass run fed to the isolated consumer | fixture | — | isolated consumer refuses: `predicate_mismatch`; kernel never reached |
| C14 NO_MATERIALIZATION | — | — | — | no import of the isolated producer; no JUnit/XML; only `CommandJobManager` |
| C15 NO_ASSURANCE_DOWNGRADE | pass run vs `ISOLATED_COMMITTED_SUBJECT` | fixture | — | `assurance_downgrade_refused` |

### One real defect found and fixed by execution

The first run failed 14/15: every control that spawned a process returned `unavailable`.
Cause (established, not symptom-matched): the host's default command composition opts into
`seatbelt-experimental` with no resolvable backend, so `start()` fails closed. Fixed by
adopting the incumbent pattern (`CLINEMM_EXPERIMENTAL_SANDBOX=off` in `beforeEach`, restored in
`afterEach`) — the same neutralisation every other `CommandJobManager` suite uses. This is the
substrate fact the aborted QTB-01 probe had recorded (see `00-interrupted-task-recovery.md`).

## W5 — Measured overhead

| Metric | Isolated baseline (CSQ-02A suite) | Local candidate (LQS-01 suite) |
| --- | ---: | ---: |
| Suite duration | 5.13 s | 5.19 s |
| Test execution | 2.78 s (13 tests) | 3.21 s (15 tests) |
| One real in-repo check | not applicable (fixture predicate) | 204 ms standalone; ~0.5 s through the producer |
| Temporary source bytes | NOT MEASURED | **0** |
| Source files materialized | NOT MEASURED (stages a `node_modules` snapshot by design) | **0** |
| Repository clones / git archives | 0 (not used) | **0** |
| Process launches per qualification | 1 managed child (+ snapshot staging) | **1 managed child**, plus 3 short `git` reads |
| Qualification infrastructure overhead | NOT SEPARATED | ~0.2–0.3 s of observations/classification around the check |

Limitation, stated honestly: the isolated baseline is a **suite-level** number from one
comparable run, not a single-qualification instrumented measurement, and the isolated
producer's materialized bytes were **not** instrumented. The strong claims are the local-path
invariants (`SOURCE_FILES_MATERIALIZED=0`, `ADDITIONAL_SOURCE_WORKSPACE_BYTES=0`,
`REPOSITORY_CLONES=0`, `GIT_ARCHIVES=0`), which hold both structurally and behaviourally (C11).

Design-review trigger, disclosed: 465 production code lines exceeds the ~300 line review
trigger. Assessment: no facility is duplicated — execution, supervision, cancellation and
terminal observation are the incumbent manager's, and authenticity reuses the incumbent
capability technique. The size is one cohesive receipt module dominated by invariant
documentation; splitting it would fragment a single safety argument.

## W6 — Source qualification

| Gate | Result |
| --- | --- |
| Focused new suite | `Test Files 1 passed (1)`, `Tests 15 passed (15)` |
| Focused test process exit | `0` |
| Typecheck (`tsc --noEmit -p tsconfig.json`) | only the pre-existing unrelated AOF diagnostic (`assurance-obligation-feasibility01.aof01.amendment01.test.ts(513,4)`); no ACT-owned diagnostic |
| `ACT_OWNED_DIAGNOSTICS` | `0` |
| VSIX package / install / push / merge | not performed |

## Assurance scope (explicit)

```text
HOST_OBSERVED_EXECUTION=YES
SOURCE_ENDPOINT_CONSERVATION=YES
CONTINUOUS_SOURCE_IMMUTABILITY=NOT_CLAIMED
DEPENDENCY_HERMETICITY=NOT_CLAIMED
ADVERSARIAL_WORKLOAD_ASSURANCE=NOT_CLAIMED
ISOLATED_PRODUCER_STATUS=PRESERVED_EXPERIMENTAL_NOT_ON_ROUTINE_PATH
AUTHORITATIVE_CREDIT_INTEGRATION=NOT_PERFORMED (run-scoped receipt only)
REMAINING_CONSUMER_PREREQUISITES=per-task operator authorization; kernel handoff for the local
  receipt; positive/negative completion witnesses; freshness binding at credit ingestion
```

Concurrent mutation: no new repository lock was introduced. The incumbent work-plane already
serialises command work per task, and **detectable** source changes invalidate qualification.
A transient mid-execution change that is reverted before the closing endpoint would not be
detected by a `PRE_POST_ENDPOINT_COMPARISON` binding. That is the routine local trust model,
stated rather than hidden; matching endpoints do not prove absence of transient modification.

## Delivery record

```text
ENTRY_HEAD=5877859890cfd9dc2f664b023fcb4230b6b8e5fc
SUBJECT_HEAD=1851783b64e92cb3e66cb77b424eb07b01c705c2
PRODUCTION_FILES_CHANGED=1  (apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts)
TEST_FILES_CHANGED=1        (.../__tests__/task-work-ledger.local-working-copy-qualification01.lqs01.test.ts)
EVIDENCE_FILES_CHANGED=6    (this directory, incl. evidence/recovered/)
FOCUSED_TEST_RESULTS=45 passed (15 LQS-01 + 12 QAS-01 + 5 EQI-03 consumer + 13 CSQ-02A)
FOCUSED_TEST_PROCESS_EXIT=0
ACT_OWNED_DIAGNOSTICS=0
REPOSITORY_CLONES=0  GIT_ARCHIVES=0  TEMPORARY_SOURCE_WORKSPACES=0
SOURCE_FILES_MATERIALIZED=0  ADDITIONAL_SOURCE_WORKSPACE_BYTES=0
PROTECTED_STASH_MUTATIONS=NONE
VSIX_PACKAGED=NO  VSIX_INSTALLED=NO  PUSH_PERFORMED=NO  MERGE_PERFORMED=NO
FINAL_WORKTREE_STATE=clean
```

The focused set was executed **twice**: once before the commit, and once again **after** it,
against the clean committed subject `1851783b…` — `Test Files 4 passed (4)`,
`Tests 45 passed (45)`, process exit `0`, so the executed evidence is bound to the delivered
source and not to a pre-commit tree.

Honest note on C01: while the ACT's own files sat in the index (staged, uncommitted), C01
returned `tracked_source_dirty` and refused. That is the producer behaving as specified —
uncommitted source state is not a committed subject — and it is why the qualification was
re-bound to the committed tree. No assertion was weakened to obtain green.

## Factory ledger disposition

Truthful disposition: **no canonical ledger record exists for QTB-01**
(`leamas ledger list` has no QTB-01 item), so there was nothing to transition; its material
disposition (`SUPERSEDED_BY_OPERATOR`, `EXECUTION=INTERRUPTED`,
`PARTIAL_CHANGES=RECOVERED_AND_CLASSIFIED`) is recorded in
`00-interrupted-task-recovery.md`. Per the repository's `LEDGER_AUTHORITATIVE` convention the
legacy Markdown epic board is retired from the working tree, so no board row was rewritten and
no ledger file was hand-edited. This ACT's own ledger item is settled through the host's
task-work-ledger attestation, not by editing `.leamas/ledger/`.

`CSQ-02A=ISOLATED_PRODUCER_MECHANICS_PRESERVED`;
`CSQ-02A-C1=DELIVERED_WITH_KNOWN_RESIDUE`;
`ISOLATED_PRODUCER_AUTHORITATIVE_CREDIT=PROHIBITED`;
`LQS-01=ACTIVE → delivered`.


`consumeLocalWorkingCopyQualification` returns a run-scoped `satisfied` for
`LOCAL_ENGINEERING_CHECK` only. It deliberately performs **no** kernel write, so no obligation
is weakened, and the incumbent isolated consumer still refuses a local receipt
(`predicate_mismatch`, C13). Authoritative credit integration remains successor work, and no
stronger qualification contract is relaxed.
