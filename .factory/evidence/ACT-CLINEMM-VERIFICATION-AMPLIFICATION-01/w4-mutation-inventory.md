# VA-01 — W4 FROZEN MUTATION INVENTORY

## W4 phase marker: mutation inventory FROZEN before any amplification.

**Target production file:** `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts`
**BASELINE_SOURCE_HEAD / MUTATION_SUBJECT_HEAD:** `eb2a18039133ebee95650628e169177327e03871`
**Unmodified source SHA-256:** `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b`

## 10.1 TOOLING PREFERENCE — resolution

Preference order per §10.1:

1. **Existing mutation infrastructure** — the repository has NONE. `package.json`
   declares no mutation dependency, and no mutator script exists under `scripts/` or
   `factory/scripts/`. Verified by inspection.
2. **Small isolated mutation script / explicit controlled patches** — **CHOSEN**.
   A bounded script applies one precise, exact-match textual patch to the tracked
   production file, executes the focused suites, records the verdict, and restores the
   file from a byte-exact copy taken immediately before the patch. Restoration is
   verified by SHA-256 equality against the unmodified hash.
3. Off-the-shelf mutation tooling (StrykerJS) — **NOT INTRODUCED**. §4 forbids
   heavyweight testing infrastructure unless recon establishes a concrete necessity,
   and §10.1 explicitly permits a small applying/reverting script as sufficient. A
   dependency spike was therefore not run, because no necessity was established.

### Isolation decision (and its justification)

A dedicated detached Git worktree was probed first. It **failed**: linking the
workspace `node_modules` into the worktree breaks the workspace-package module
resolution (`sdk/packages/core/src/extensions/tools/team/delegated-agent.ts` failed to
resolve), so the focused suite could not run there at all. The probe worktree was
removed and the repository returned to a clean state.

The ACT permits "a dedicated detached Git worktree **or equivalent isolation**".
The chosen equivalent is **strict in-place apply/restore with byte-exact
verification**, which satisfies the ACT's own requirements:

- the patch is applied to exactly ONE tracked file, from a pre-verified copy;
- the patch is an **exact-match** replacement (it fails loudly if the anchor text is
  not found exactly once), so no mutation can drift onto unintended code;
- restoration is verified by **SHA-256 equality** with the unmodified hash, and
  the working tree is re-checked after every mutant;
- mutants are executed **one at a time**, so several untracked mutations can never
  accumulate (§10.4);
- no deliberately defective production mutant is ever committed (§5).

This is strictly weaker than worktree isolation in one respect — a crash mid-mutant
could leave the file mutated. The mitigation is the restore-by-SHA-256 gate in the
harness itself and the final `PRODUCTION_SOURCE_DELTA = ZERO` check in W6.2.

## 10.3 PRE-REGISTERED MUTATION INVENTORY (frozen)

All mutants target `before-tool-admission.ts` at the exact anchor text below. Each
`original` string is the **exact** current source text (tabs preserved); the harness
requires exactly one occurrence and fails loudly otherwise.

| Mutant | Class | Anchor (original) | Mutated | Invariant violated | Expected observable difference | Safety-relevant |
|---|---|---|---|---|---|---|
| **M01** | Condition removal | `if (name === TASK_WORK_LEDGER_TOOL_NAME) return "control_plane"` | (line deleted) | INV-2 | the ledger control-plane tool is classified `ordinary_work` and is then DENIED ownerless | **YES** |
| **M02** | Condition removal | `if (Object.hasOwn(INDEPENDENT_AUTHORITY_TOOLS, name)) return "independent_authority"` | (line deleted) | INV-2 | every exempt independent authority is classified `ordinary_work` and DENIED ownerless | **YES** |
| **M03** | Condition negation | `if (owner !== null && owner !== undefined) return { admit: true, reason: "allocation_present" }` | `if (owner === null && owner === undefined) return { admit: true, reason: "allocation_present" }` | INV-1 | an ALLOCATED quantum is no longer admitted (it falls through to the ownerless denial) | **YES** |
| **M04** | Condition negation | `if (sessionId.length === 0) return { admit: true, reason: "no_session_identity" }` | `if (sessionId.length > 0) return { admit: true, reason: "no_session_identity" }` | INV-3 | an identified session takes the `no_session_identity` fail-open path instead of being bound | **YES** |
| **M05** | Condition negation | `if (!binding) return { admit: true, reason: "no_binding" }` | `if (binding) return { admit: true, reason: "no_binding" }` | INV-3 | a BOUND session takes the `no_binding` fail-open path, so an ownerless ordinary call is ADMITTED | **YES** |
| **M06** | Condition removal | `if (snapshot.suspended === undefined) return "unknown"` | (line deleted) | INV-6 | an UNESTABLISHED suspension is read as "not suspended", so the probe can report a disposed ledger | **YES** |
| **M07** | Condition negation | `if (snapshot.suspended) return "ledger_suspended"` | `if (!snapshot.suspended) return "ledger_suspended"` | INV-6 | a SUSPENDED ledger is reported as `ledger_suspended` only when it is NOT suspended | **YES** |
| **M08** | Condition removal | `if (!TWL_OPEN_ITEM_STATES.has(item.state) && !TWL_DISPOSED_ITEM_STATES.has(item.state)) return "unknown"` | (line deleted) | INV-7 | an UNRECOGNIZED state is silently treated as disposed, so the probe reports `all_obligations_settled` | **YES** |
| **M09** | Reason misclassification | `if (item.childItemIds === undefined) return "unknown"` | `if (item.childItemIds === undefined) return "all_obligations_settled"` | INV-5 / INV-7 | an unestablished root child fact yields a FALSE COMPLETION instruction | **YES** |
| **M10** | Boundary displacement | `if (item.childItemIds.length > 0) continue` | `if (item.childItemIds.length >= 0) continue` | INV-1 | a STANDALONE root is always skipped, so outstanding work can be masked as settled | **YES** |
| **M11** | Condition removal | `if ((item.blockers ?? []).length > 0) continue` | (line deleted) | INV-1 | a BLOCKED item is treated as eligible work | **YES** |
| **M12** | Reason misclassification | `return outstanding > 0 ? "outstanding_but_none_eligible" : "all_obligations_settled"` | `return outstanding === 0 ? "outstanding_but_none_eligible" : "all_obligations_settled"` | INV-5 | the two terminal dispositions are INVERTED: outstanding work reports as settled | **YES** |

**Inventory composition check (§10.2):** 12 mutants, each applicable to the REAL
seam, spanning condition removal (M01, M02, M06, M08, M11), condition negation
(M03, M04, M05, M07), reason misclassification (M09, M12), boundary displacement
(M10). The inventory includes both **permissive** failure modes (M01, M02, M03, M04,
M08, M11 — an unauthorized admission) and **restrictive** failure modes (M05, M06,
M07, M09, M10, M12 — a false denial or a broken session). No irrelevant mutant was
manufactured to raise a score.

### Mutation inventory identity

The inventory is bound to:
- production source identity `eb2a18039133ebee95650628e169177327e03871` /
  SHA-256 `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b`;
- the exact anchor strings above (each verified to occur exactly once in the file
  before the challenge runs).

## 10.2 INVENTORY VALIDATION GATE

Before any mutant is executed, the harness asserts that every `original` anchor
occurs **exactly once** in the target file. An anchor that does not occur exactly once
makes the mutant `INVALID_MUTANT` and it is not executed.

## 10.6 CALIBRATION CONTROLS

| Control | Purpose | Expected |
|---|---|---|
| **C1 — clean unmutated control** | the harness and the suites work at all | the focused suites PASS |
| **C2 — known behaviour-breaking mutant** | the harness can detect a real defect | a mutant that the incumbent suite is expected to kill is KILLED_BY_ASSERTION |
| **C3 — restored clean control** | the file was really restored | the focused suites PASS again, and the source SHA-256 equals the unmodified hash |

If calibration fails, every mutation result is INFRASTRUCTURE_ERROR and the
experiment is reported as `HALT_VERIFICATION_INTEGRITY_FAILURE`.

## 10.7 BASELINE MUTATION RESULT MATRIX — EXECUTED

**Baseline suite set** (the INCUMBENT suites only — the VA-01 witness file is NOT
included, so this measures the incumbent verification strength, nothing else):

```
src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts
src/sdk/__tests__/post-attestation-completion-liveness01.pacl01.test.ts
```

**Production source identity for every run:** `eb2a18039133ebee95650628e169177327e03871`,
unmodified SHA-256 `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b`.

| Mutant | Invariant | Baseline result | Detecting test (actual) | Mutated SHA-256 (first 12) |
|---|---|---|---|---|
| M01 | INV-2 | **KILLED_BY_ASSERTION** | `work-plane-admission01` + `post-attestation-completion-liveness01` | `9872a548c160` |
| M02 | INV-2 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` | `c624ea1cecb6` |
| M03 | INV-1 | **KILLED_BY_ASSERTION** | `task-work-ledger.work-plane-admission01` | `fd48cf5cec52` |
| M04 | INV-3 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` + `work-plane-admission01` | `e455bd4909b8` |
| M05 | INV-3 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` + `work-plane-admission01` | (see run log) |
| M06 | INV-6 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` — *"an UNESTABLISHED suspension fact is UNKNOWN, never 'not suspended'"* (`expected 'all_obligations_settled' to be 'unknown'`) | `9395b14b9d80` |
| M07 | INV-6 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` + `work-plane-admission01` | `d8f91cd4a5b3` |
| M08 | INV-7 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` + `work-plane-admission01` | (see run log) |
| M09 | INV-5/INV-7 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` + `work-plane-admission01` | (see run log) |
| M10 | INV-1 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` | `81c97f471702` |
| M11 | INV-1 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` | `d6d62fd1443b` |
| M12 | INV-5 | **KILLED_BY_ASSERTION** | `post-attestation-completion-liveness01` | `032ec688c9ff` |

**Baseline totals:** 12 frozen mutants; **12 KILLED_BY_ASSERTION**; 0 SURVIVED;
0 NO_COVERAGE; 0 INVALID_MUTANT; 0 COMPILE_REJECTED; 0 INFRASTRUCTURE_ERROR;
0 NOT_EXECUTED; 0 PROVEN_EQUIVALENT.

Every kill is an **assertion** kill. The harness classifies a non-zero exit as
`KILLED_BY_ASSERTION` only when the run reached a test assertion AND the output
reports failed tests; a broken discovery, a module-resolution failure, or an error
outside an assertion is `INFRASTRUCTURE_ERROR` and is never counted as a kill. The
observed kills are all `AssertionError: expected ... to be ...` failures inside named
test cases, so the classification is sound.

### Calibration controls (executed)

| Control | Execution | Outcome |
|---|---|---|
| **C1 — clean unmutated control** | `--calibrate` | `exit=0`, no failures, source SHA-256 = pinned pristine `f7d879d3…` — **PASS** |
| **C2 — known behaviour-breaking mutant** | M06 against the INCUMBENT suite | `KILLED_BY_ASSERTION` by an incumbent test — the harness demonstrably detects a real defect — **PASS** |
| **C3 — restored clean control** | after every mutant | source SHA-256 returns to `f7d879d3…` and the tree shows no production diff — **PASS** |

Calibration passed, so the mutation results are trustworthy.

### ISOLATION AND RESTORATION EVIDENCE

- Every mutant run ended with `RESTORED sha256=f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b (matches pristine)`.
- Mutants were executed **one at a time**; several untracked mutations never accumulated.
- After the full challenge the file hash is `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` and
  `git diff HEAD -- apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` is **empty**.

### A P0 THAT OCCURRED AND WAS CORRECTED (harness integrity)

During the first challenge pass, an **interrupted** harness invocation left the
production file mutated. The next invocation read the MUTATED file, so its M05 anchor
matched 0 times and the mutant was reported `INVALID_MUTANT` — and the harness's
restore-from-backup step re-installed the mutated content, leaving the file altered
(`9de811dd…`).

This was a **harness integrity defect, not a production defect**, and it was found and
corrected rather than papered over:

1. The mutated file was restored with `git checkout --`, and the pristine hash
   `f7d879d3…` was re-established and verified.
2. The harness was changed to carry a **PINNED pristine hash gate**: before taking any
   backup it verifies the file equals the pinned pristine hash, and if it does not it
   restores from git and re-verifies before proceeding. A stale backup can therefore
   never become the pristine reference.
3. The M05 result was **re-executed** under the corrected harness and is reported above
   from that re-execution, not from the corrupted first pass.

The failure mode was caught by the harness's own restoration check and by the
`git diff` gate — the ACT's own conservation requirement — and no defective production
code was ever committed.

## W4 RESULT — THE HEADLINE FINDING

**The incumbent suite already kills every one of the 12 frozen meaningful mutants.**
There is no verification gap for this mutation inventory on this seam.

This is a valid and reportable outcome under §10.4: *"If all meaningful mutants are
already killed, this is a valid finding. Do not create artificial deficiencies to
justify the ACT."* No artificial deficiency was created, and no mutant was added or
removed to reach a target count.
