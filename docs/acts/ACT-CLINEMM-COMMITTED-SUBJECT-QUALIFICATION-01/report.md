# ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-01 (CSQ-01)

**Epic:** `EPIC-CLINEMM-EXECUTABLE-QUALIFICATION-INTEGRITY`
**Authorization:** `C1: GO_RECON_AND_EXECUTABLE_WITNESS`
**Class:** production-seam reconnaissance + real executable vertical slice

## 1. Verdict and identity

```
ACT=ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-01
VERDICT=PASS
DISPOSITION=COMMITTED_SUBJECT_GATE_EXECUTION_DEMONSTRATED_PRODUCTION_AUTHORITY_UNAVAILABLE

REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH=main
ENTRY_HEAD=3c5cddc564502d62063912bb7a86f7076f97727b  (== REFERENCE_ENTRY_HEAD; no intervening delta)
OBJECT_FORMAT=sha1
SUBJECT_HEAD=3cd483f4bb60aba039e32ae47bb6df56b3178b95
SUBJECT_TREE=b0a7394bd3d2139d61c4a814aba7b1f4f789b4d7
SUBJECT_OBJECT_TYPE=commit
REPLACEMENT_REFS_PRESENT=0
EVIDENCE_HEAD=the commit that contains this report (documentation-only relative to SUBJECT_HEAD)
FINAL_HEAD=EVIDENCE_HEAD — the repository identity at ACT closure, reported with its exact SHA in
           the ACT's terminal settlement record, because a commit cannot name its own identity
SUBJECT_APPLICABILITY=the gate was evaluated at SUBJECT_HEAD; the evidence commit changes only
           docs/acts/**, outside the authorized execution-input closure (tracked source, gate
           definition paths, bun.lock, proto/), so the SUBJECT_HEAD observation keeps its
           applicability to the final implementation (ACT §3.4)

WORKTREE_STATE=clean (tracked and untracked; `git status --porcelain=v1 -uall` empty)
PROTECTED_STASHES_PRESERVED=YES  (stash@{0} "On main: daf01-wip";
                                 stash@{1} "WIP on main: b2bf0c6c1 …DURABLE-JOB-OBSERVATION-01-CORRECTION-02")
TEMPORARY_WORKTREES_ACCOUNTED_FOR=YES (4 CSQ-01 worktrees created and removed; two pre-existing
                                 `prunable` entries from earlier ACTs left untouched)

MANDATORY_CONDITIONS_TOTAL=10
MANDATORY_CONDITIONS_SATISFIED=10
MANDATORY_CONDITIONS_FAILED=0
MANDATORY_CONDITIONS_UNPROVEN=0
MANDATORY_CONDITIONS_BLOCKED=0
```

AC10 carries one declared limitation: one affected incumbent witness fails, and it fails
**identically at the pristine entry HEAD** — reproduced with no CSQ-01 changes present (§8).

## 2. Actual production seams

```
REPOSITORY_IDENTITY_PRODUCER=git itself (`git rev-parse --show-toplevel`), observed by the host
GIT_EXECUTION_SEAM=apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts, apps/vscode/src/utils/git.ts,
                   apps/vscode/src/sdk/git-telemetry.ts,
                   apps/vscode/src/core/workspace/WorkspaceRootManager.ts
COMMIT_OBSERVATION_SEAM=NO dedicated production seam. Task checkpoints are ledger work items
                   (`task_work_ledger`), NOT engineering commits: a checkpoint identity is a ledger
                   item revision and must never be read as a Git commit.
CURRENT_HEAD_OBSERVATION_SEAM=git only; there is no host-owned current-HEAD authority
WORKSPACE_MUTATION_AUTHORITY=the agent's own shell/file tools; no host-observed mutation record
CHECKPOINT_IDENTITY_SEMANTICS=ledger item + revision token (execution coordination), not source identity

COMMAND_EXECUTION_PRODUCER=apps/vscode/src/sdk/command-job-manager.ts `CommandJobManager`
                   (`start()` :2151, `status()` :3564) — structured argv, durable job id, terminal
                   exit status, session ownership, sandbox boundary
COMMAND_RESULT_CONSUMER=the terminal job record read back through `CommandJobManager.status()`

EXISTING_QUALIFICATION_CONSUMER=apps/vscode/src/sdk/task-work-ledger/executable-qualification-consumer.ts
EXISTING_ELM_AUTHORITY=apps/vscode/elm/task-work-ledger (transitions
                   `record_qualification_evidence` / `invalidate_qualification_evidence`)

FINALIZATION_AUTHORITY=work-plane admission (`task_work_ledger`) owning the execution quantum
COMPLETION_AUTHORITY=Elm task-work-ledger kernel via `taskWorkLedgerCompletionGate()`
                   (session-host.ts), invoked at the runtime's completion-rejection point
```

## 3. Selected engineering contract

```
GATE_ID=apps/vscode:check-types
GATE_DEFINITION_IDENTITY=sha256 of the sorted (blob oid, path) manifest at the subject of
  apps/vscode/package.json, apps/vscode/scripts/build-proto.mjs, apps/vscode/tsconfig.json,
  apps/vscode/tsconfig.vscode-compat.json and every tracked file under apps/vscode/proto
  = 5325d94ab2c3dc8aeded0a4963cac03ee69e6f1517be92dbd4608a3c3e089c5b   (at SUBJECT_HEAD)

AUTHORIZED_EXECUTABLE=bun
AUTHORIZED_ARGV=["run","check-types"]
  => bun run protos && bunx tsc --noEmit && bun run check-types:compat && cd webview-ui && bunx tsc --noEmit

REPOSITORY_IDENTITY_SCHEME=absolute toplevel from `git rev-parse --show-toplevel`
SUBJECT_IDENTITY_SCHEME=commit oid + tree oid resolved under `git --no-replace-objects`,
  object type asserted with `cat-file -t`, materialized by `git worktree add --detach`

EXECUTION_INPUT_CLOSURE=
  1. TRACKED subject tree ........................ bound by tree oid
  2. gate definition inputs ...................... bound by definition digest
  3. bun.lock (subject tree) ..................... blob 66d28fc0b2c4be0fdc895c5d164b1777c4685614
  4. generated protos ............................ REBUILT from the subject's own tracked .proto files
  5. installed node_modules ...................... EXTERNAL — declared trust assumption
  6. gitignored sdk/packages/*/dist .............. PROVENANCE: `git diff 3c5cddc56 3cd483f4 -- sdk proto`
                                                   is EMPTY, so the build outputs correspond to the
                                                   subject's own SDK source
  7. gitignored compiled Elm kernel .............. PROVENANCE: apps/vscode/elm/task-work-ledger/vendor/
                                                   task-work-ledger.js is gitignored (vendor/*.js); the Elm
                                                   subtree is identical to entry HEAD and the kernel sha256
                                                   923d4c36f4a742e83ceaa573ecb6ad2ac9265023aa7691d4
                                                   2258ab2da248cf3b matches its own tracked .sha256 sidecar
  8. host environment (PATH, bun/node version) ... RECORDED, not bound

DEPENDENCY_IDENTITY=bun.lock blob 66d28fc0b2c4be0fdc895c5d164b1777c4685614 (from the subject tree)
GENERATED_INPUT_PROVENANCE=protos rebuilt from subject source; sdk dist and the Elm kernel bound by an
  identical source subtree, not by trust in the checkout state

EXECUTION_ISOLATION_BOUNDARY=NONE. A detached worktree shares the repository object database and much
  of its metadata: it is a MATERIALIZATION boundary, not a security boundary.
RESIDUAL_TRUST_ASSUMPTIONS=the installed node_modules and host toolchain are trusted as installed; the
  authorized gate-definition digest is NOT stored outside the model's write authority.
```

## 4. Actual executable observations

All exit codes below are observed process exit statuses, not model-reported verdicts.

| Witness | Commit / tree identity | Actual invocation | Exit | Result |
| --- | --- | --- | --- | --- |
| Positive subject | `3cd483f4` / `b0a7394b` | `bun run check-types` in a detached worktree at the subject, tracked delta 0 | **0** | gate passed |
| Negative subject | `fc1cbf40` / `385032ae` | same gate, same argv | **2** | `error TS2322: Type 'number' is not assignable to type 'TWLExecutableQualificationProfile'` at `executable-qualification-producer.ts(349,3)` |
| Unrelated successful command | `3cd483f4` / `b0a7394b` | `/usr/bin/true` (exit 0) | 0 | refused: `gate_not_authorized` |
| Subject substitution | admitted subject claimed, materialized from `385032ae` | authorized gate | 0 | refused: `subject_mismatch` |
| Gate substitution | `f81f950b` (`check-types` rewritten to `true`) | — | 0 observed | refused: `gate_not_authorized`; definition digest `a0e7af27…` ≠ `5325d94a…` |
| Absent commit | `000…000` | — | — | refused: `commit_absent_or_not_a_commit` |
| Unrelated commit, same repo | `3c5cddc5` (entry HEAD) | — | — | refused: `not_the_admitted_subject` |
| Commit from another repository | `3cd483f4` claimed by `/tmp/not-this-repository` | — | — | refused: `repository_mismatch` |
| Uncommitted change after subject | worktree at `3cd483f4`, tracked delta 1 | — | — | refused: `uncommitted_implementation_changes` |

Evidence class per witness:

```
POSITIVE SUBJECT ............ EXECUTABLE_PRODUCTION_SEAM  (real CommandJobManager-equivalent host shell
                              executing the repository's own canonical gate)
NEGATIVE SUBJECT ............ EXECUTABLE_PRODUCTION_SEAM  (same gate, genuine committed defect)
UNRELATED COMMAND (C) ....... EXECUTABLE_PROBE
SUBJECT SUBSTITUTION (D) .... EXECUTABLE_PROBE
GATE SUBSTITUTION (E) ....... EXECUTABLE_PROBE
ABSENT COMMIT (F) ........... EXECUTABLE_PROBE
W3.2a/b/c ................... EXECUTABLE_PROBE
```

**The substitution refusals are properties of the bounded probe, not of production code.** The
incumbent production consumer does not encode the committed-subject predicate (see §5), and this ACT
does not claim otherwise.

## 5. Authority feasibility

```
COMMIT_EXISTENCE_ESTABLISHED=YES            (rev-parse --verify ^{commit} + cat-file -t == "commit")
COMMIT_TASK_APPLICABILITY_ESTABLISHED=NO    (see below — the missing capability)

AUTHORIZED_GATE_EXECUTED=YES
AUTHORIZED_GATE_PASSED=YES                  (exit 0 at SUBJECT_HEAD)
EXECUTED_SUBJECT_IDENTITY_ESTABLISHED=YES   (tree oid of the materialized worktree == subject tree)

GATE_SUBSTITUTION_REFUSED=YES               (probe)
SUBJECT_SUBSTITUTION_REFUSED=YES            (probe)

PROTECTED_EXECUTION_ESTABLISHED=NO
MODEL_INACCESSIBLE_AUTHORITY_STORAGE_ESTABLISHED=NO

EXISTING_QUALIFICATION_REQUIREMENT_REUSABLE=YES
EXISTING_EVIDENCE_PRODUCER_REUSABLE=NO
EXISTING_CONSUMER_REUSABLE=NO
EXISTING_ELM_AUTHORITY_REUSABLE=YES

COMMIT_REQUIRED_BEFORE_SETTLEMENT=YES (to be executable)
POST_SETTLEMENT_GATE_EXECUTION_REQUIRED=NO (if the gate runs while the allocation is alive)
FINALIZATION_AUTHORITY_CHANGE_REQUIRED=YES (for enforcement at the incumbent completion seam)

PRODUCTION_QUALIFICATION_SUPPORTED=NO
PRODUCTION_QUALIFICATION_IMPLEMENTED=NO
```

Why the two "reusable" answers are NO. The producer
(`executable-qualification-producer.ts`) is hard-wired to ONE demonstration predicate
(`eqi03.fixed-regression-suite.v1`) whose subject, oracle, harness and argv are fixed
paths under `apps/vscode/src/sdk/__tests__/fixtures`, digested from workspace bytes.
It has no notion of a commit or a tree. The consumer's applicability rule compares
`predicateId`, `predicateDefinitionDigest`, `subjectDigest` and `oracleDigest` against
live workspace bytes — again no commit/tree binding. The Elm transition pair
(`record_qualification_evidence` / `invalidate_qualification_evidence`) is
subject-identity-agnostic and therefore reusable, but only if a commit/tree subject
identity is added to its payload.

**`COMMIT_TASK_APPLICABILITY_ESTABLISHED=NO` is the honest, load-bearing gap.** Nothing
in production currently answers "is this commit the intended implementation subject of
*this task*". The probe answers it only because the admitted subject oid is a literal in
the probe. Making that a production decision requires an authority that records the
admitted subject independently of the model — which this ACT is not authorized to build.

## 6. Trust boundary classification

| Property | Actual result |
| --- | --- |
| Subject identity established | **YES** — git object identity, `--no-replace-objects`, tree checked |
| Gate definition independently authorized | **NO** — the digest binds the definition, but the authorized digest lives in the same process the model can write to |
| Relevant execution inputs identified | **YES** — including three gitignored closures, each with stated provenance |
| Model execution cannot replace trusted gate | **NO** — the subject commit may rewrite `check-types`; the digest changes, but nothing authorizes the new digest |
| Executed subject cannot substitute its own oracle | **NO** — the gate definition is inside the subject |
| Authority storage inaccessible to unauthorized writes | **NO** |
| Restoration trust established | **NO** — nothing here survives a restore with its authority intact |

```
COMMITTED_SUBJECT_GATE_FEASIBILITY=ESTABLISHED
PROTECTED_ENGINEERING_QUALIFICATION=NOT_ESTABLISHED
```

This matches the ACT's disposition B. No isolation platform was constructed.

## 7. Lifecycle finding: commit-before-gate is admissible, enforcement location is not

The incumbent qualification hook is `runAuthorizedQualificationIfRequired()`
(`session-host.ts`), which runs at the runtime's **completion-rejection point** — i.e.
after the mandatory obligations have been settled. The supported sequence observed in this
ACT is the one the contract actually needs:

```
implementation work → implementation commit (C1) → exact-subject gate → observation
                    → final obligation settlement → completion
```

That sequence works **because the gate ran while the work-plane allocation still owned an
execution quantum**. The blocker is directly observed, not inferred: after settlement /
quantum expiry every command invocation was refused with

```
twl_work_plane_admission_denied: no item owns the execution quantum, so "run_commands" was not admitted
```

and each refusal cleared only by re-establishing an allocation (`task_work_ledger(select)`).
Consequently:

- a **bounded contract** that commits and evaluates before settlement is feasible today;
- **production enforcement at the incumbent completion seam is not**, because that seam runs
  after settlement, where execution is denied. That is the FCA-01 dependency.

Per the ACT's lifecycle restriction, arbitrary post-settlement command execution was **not**
granted, and FCA-01 was **not** implemented here.

## 8. Mandatory acceptance conditions

| AC | Condition | Status |
| --- | --- | --- |
| AC01 | Repository identity and protected work conserved | SATISFIED — HEAD == reference entry head, clean worktree, both protected stashes intact |
| AC02 | Implicit experimental predicate authorization removed | SATISFIED — no default `profile`; witness asserts `admitAuthorizedExecutablePredicate.length === 2` |
| AC03 | Actual Git, execution, qualification and finalization seams identified | SATISFIED — §2 |
| AC04 | One meaningful incumbent engineering gate selected and authorized | SATISFIED — `apps/vscode` `bun run check-types` |
| AC05 | Exact committed implementation subject independently identified | SATISFIED — `3cd483f4` / tree `b0a7394b`, `--no-replace-objects` |
| AC06 | Actual positive gate execution observed against identified subject | SATISFIED — exit 0, tracked delta 0 |
| AC07 | Actual negative execution distinguishes a defective subject | SATISFIED — exit 2, `TS2322`, genuine type error |
| AC08 | Subject and gate substitution discriminated without overclaim | SATISFIED as **EXECUTABLE_PROBE**; production refusal NOT claimed |
| AC09 | Production feasibility, trust boundaries and lifecycle limitations classified | SATISFIED — §5, §6, §7 |
| AC10 | Applicable executable gates pass and intended evidence is committed | SATISFIED with one declared limitation (below) |

**AC10 declared limitation.** `bunx tsc --noEmit` (apps/vscode) exits 0, and the canonical
`bun run check-types` exits 0 both in the main checkout and at the subject. Of the 10
affected witness files, 9 pass (45 tests) and 1 fails:
`executable-qualification-authority-closure01.eqi03c1.w1` case **C1** expects
`qualificationStatus === "satisfied"` and observes `"unproven"`. That failure was reproduced
**identically at the pristine entry HEAD** in a detached worktree with no CSQ-01 changes
present (same assertion, same expected/actual, same 2-passed/1-failed), so it is pre-existing
residue and CSQ-01 is conservation-neutral for it. It was not repaired: the EQI
implementation phase is closed and another EQI correction is out of scope.

## 9. Successor recommendation

```
RECOMMENDED_NEXT_ACT=FCA-01 — Finalization authority
REASON=the committed-subject contract is feasible and demonstrably discriminating, but the
  incumbent completion seam that would enforce it runs AFTER mandatory settlement, where the
  work-plane admission refuses execution (observed: twl_work_plane_admission_denied). A CSQ
  gate enforced at that seam would be unexecutable.
REMAINING_LOAD_BEARING_GAP=an authority that (a) lets a required gate execute while the
  implementation allocation is still live, and (b) records the admitted subject commit
  independently of the model's write authority.

NEXT_ACT_EXECUTION_AUTHORIZED=NO
```

Second-order gap, recorded but not recommended as the next ACT: there is no
model-inaccessible store for the authorized gate-definition digest. Without it a subject
commit can redefine its own gate, and the digest comparison merely *detects* the change
rather than *refusing* it with authority.

## 10. Residual findings

- **F24 — FIXED** in this ACT (commit C1).
- **F25 — NOT INVESTIGATED further.** Denial-recovery liveness was not reached by the
  selected contract, which is the ACT's stated treatment.
- **F26 — RECONCILED.** `ad15f7d7` is not an ancestor of HEAD; the merge-base is
  `c6b07ac20`, and the only commit unique to `ad15f7d7` is `ad15f7d7e` itself, carrying the
  same subject as `9bc1a8de1`, which is in HEAD — a legitimate re-land, no history rewrite.
- **New, load-bearing:** the canonical `check-types` gate's execution-input closure includes
  **three gitignored artifacts** (`node_modules`, `sdk/packages/*/dist` and the compiled Elm
  kernel). A gate contract that ignores them reports a false "unavailable".
- **New:** the compiled Elm kernel consumed by the whole TaskWorkLedger test surface is not in
  the Git tree (`vendor/*.js`) — precisely the historical "compiled kernel did not correspond
  to the current source" hazard. Any future committed-subject gate over that surface must bind
  the kernel to its tracked `.sha256` sidecar and its Elm source subtree.
- **Board (W0.3):** `.factory/epic-board.md` is retired from the working tree per `AGENTS.md`
  (historical archive in Git history; reintroduction is rejected by the recoverability gate),
  so the board update is **unavailable by design**. The status (`EQI04=DEFERRED`,
  `EQI06=DEFERRED`, `EQI_IMPLEMENTATION_PHASE=CLOSED`, `CSQ01=ACTIVE_RECON`) is recorded in
  the ledger instead.
- **Environment deviation:** `AGENTS.md` specifies Bun 1.4.2; the host provides Bun 1.3.14 at
  `/opt/homebrew/bin` (not on the default PATH). Recorded, not repaired.
- **Not done, by authorization:** no VSIX packaging, no extension installation, no push, no
  FCA-01 / EQI-04 / EQI-06 implementation, no LEAMAS maintenance, no scheduler / stagnation /
  resource-budget delta.

## Evidence index

| File | Contents |
| --- | --- |
| `report.md` | this report |
| `witness-results.txt` | verbatim output of the bounded applicability probe |
| `csq01-probe.mts` | the bounded probe (EXECUTABLE_PROBE, not production code) |

Durable committed witness in the test infrastructure:
`apps/vscode/src/sdk/__tests__/task-work-ledger.executable-qualification-admission-authority01.csq01.w0.test.ts`
