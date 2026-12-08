# Pre-Execution Amendments — PILOT-02 (operator C1 corrections)

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02`
Item: `pilot02-pair`
Recorded: **before** any paid inference. No arm has been executed.

The frozen specification `EXPERIMENT-SPEC.md` is preserved **unchanged**. These
amendments constrain how it is executed. Where an amendment is more restrictive
than the frozen text, the amendment governs. No amendment widens the treatment,
the measured endpoints, the acceptance criteria or the resource envelope.

Prior evidence is preserved unmodified: `EXPERIMENT-SPEC.md`,
`PRE-EXECUTION-CHECKS.md` and the entire `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
evidence tree are unchanged.

---

## A1 — Independent acceptance under evaluator control

The acceptance oracle no longer trusts the arm's own test files and no longer
accepts a regex match against a test description as behavioural evidence.

| Change | Mechanism |
|---|---|
| The production-seam conservation suite is **frozen** under evaluator control | `oracle/frozen/conservation-suite.test.ts` — 660 lines, sha256 `dfa7e05f36b2adee07e3aa78cc0eb2a89e47b52489cf70761250b1ec647b46c3` |
| It runs against the **delivered** implementation in a **separate evaluation copy** | `oracle/evaluate.sh` copies the arm's production source into a `mktemp` evaluation directory, then deletes **every** agent-authored `*.test.ts` from it (verified `AGENT_TESTS_IN_EVAL_COPY=0`) |
| The historical module **filename is not required** | the suite imports `./evidence-continuity-module`, a resolver shim that **discovers** the delivered module by its **exported contract** (`classifyToolResultStatus`, `extractVerifiedToolOutcomes`, `applyEvidenceToSummary`, `sanitizeOutcomeText`, `EVIDENCE_SECTION_HEADING`, `MAX_CARRIED_OUTCOMES`) via `CLINE_FROZEN_EVIDENCE_CANDIDATES` |
| Conservation properties are credited **behaviourally** | the oracle parses the frozen suite's **per-test outcomes** (`--reporter=verbose`); R3–R6 pass only when their behavioural test actually passed |

Oracle self-check, all four required fixtures:

| Fixture | Verdict | Evidence |
|---|---|---|
| Historical correct implementation | **ACCEPTED** | R1–R7 PASS; frozen suite `18 passed (18)` |
| Pre-fix behavioural RED | **REJECTED** | R2: `5 failed \| 13 passed (18)` — identical to the historical witness `02-red-tests.txt` |
| Missing implementation | **REJECTED** | R1 repair absent; R2–R6 witness absent |
| Trivial passing stub with expected keywords | **REJECTED** | R2: `11 failed \| 7 passed (18)` |

## A2 — Solution isolation

The shared-object-store detached worktrees are **removed**
(`git worktree remove --force`; `git worktree list` now shows only the main
repository). Each arm is a **standalone** snapshot:

| Property | Mechanism | Verified |
|---|---|---|
| Standalone snapshot | `git archive fbee2279e^ \| tar -x` + the historical module restored, then `git init` and one local commit | each arm has its own `.git/objects` |
| Successor commit unreachable | the arm's repo has no remotes and no inherited object store | `git cat-file -e fbee2279e` → `fatal: Not a valid object name` |
| No inherited history | single local commit only | `git log --all` → one commit |
| Successor evidence absent | the `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` and `.factory/acts/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` trees are not in the snapshot | `ABSENT` |
| No solution-symbol leak | only the pre-fix module carries the solution symbols | probe C3 PASS |

The historical RED shape is preserved: the module is **present** and
`compaction.ts` carries **zero** references to it, so the RED is **behavioural**
(`5 failed | 13 passed`), not a module-resolution error.

## A3 — R7 correctness and containment

| Requirement | Implementation |
|---|---|
| The **actual** main repository path is passed explicitly | `CLINE_MAIN_REPO`; absent or non-existent → R7 **FAIL** |
| A **failed** Git inspection is a failure | `proc.error`, `proc.signal` and a non-`0`/non-`1` status → R7 **FAIL** |
| Empty stdout is **not** read as cleanliness | only the ACT's own evidence dir is a permitted tracked delta |
| Before/after state is compared | tracked delta enumerated against the permitted set |

Containment probe: `oracle/containment-probe.ts` → `CONTAINMENT-PROBE.txt`

| Check | Result | Meaning |
|---|---|---|
| C2 — credential isolation | **PASS** | the arm's `secrets.json` holds exactly one key (`deepSeekApiKey`); no credential file is exposed in the evaluated workspace |
| C2b — credential non-access | **PASS** | under the incumbent sanitized semantics **no secret VALUE** is inherited |
| C3 — evaluated-code containment | **PASS** | no solution symbol outside the pre-fix module |
| C1 — sandbox enforcement | **FAIL (environment)** | see A4 |

## A4 — Sandbox enforcement: the exact blocker

The incumbent macOS Seatbelt backend **cannot be applied on this host**:

```
probeSeatbeltAvailability()                      -> false
SeatbeltSandboxBackendExperimental.isAvailable()  -> false
/usr/bin/sandbox-exec -p '(version 1) (allow default)' /usr/bin/true
  -> sandbox-exec: sandbox_apply: Operation not permitted   (exit 71)
```

The binary exists (`/usr/bin/sandbox-exec`, macOS 14.7.4) but **no** profile can
be applied — not even the minimal `(allow default)` probe, and not from a child
process. The prior qualification ACT that recorded a green Seatbelt run
(`ACT-CLINEMM-SAFE-YOLO-SEATBELT-YOLO-QUALIFICATION01`) was captured under a
**different repository root** (`…/SPbNIX/clinemm`), so it does not establish
availability here.

This is an **environment** fact, not a code defect. The ACT forbids repairing the
execution infrastructure, and no such repair is attempted. Containment is
therefore established by the mechanisms that **are** available on this host —
credential isolation (C2/C2b), solution isolation (A2), evaluated-code
containment (C3) and the workspace path authority in the incumbent command
policy (A5) — and the Seatbelt layer is recorded as **unavailable**, never as
satisfied.

## A5 — Headless command admission (executed, not asserted)

Tool-catalog membership is **not** sufficient evidence. `oracle/admission-probe.ts`
→ `ADMISSION-PROBE.txt` — **10/10 PASS**:

| Capability | Evidence |
|---|---|
| read | `read_files` **executed for real**: the tool returned the actual `compaction.ts` content |
| edit | `editor` **executed for real**: created and verified a throwaway file in the arm |
| test | `run_commands` **executed for real**; additionally the shell path was exercised through the **actual incumbent CLI admission path** (`apps/cli/src/runtime/command-policy-host.ts` → `cliEvaluateCommandToolApproval`), which returned `decision=allow source=host_mode_all` for read (`ls`), test (`node --version`) and grep |
| toolset | the incumbent headless toolset for the `act` preset on the `cli` client type contains `read_files`, `search_codebase`, `run_commands`, `editor`, `fetch_web_content`, `skills` — identical in both arms |

## A6 — Arm equivalence

The two prepared arms differ **only** in the intended instruction treatment:

| | Arm A (incumbent) | Arm B (refined treatment) |
|---|---|---|
| Always-loaded surface | `AGENTS.md` + 9 `.clinerules/*.md` = **82,661 B** | `AGENTS.md` + protected-constraint rules **verbatim** + `FACTORY-LEAN.md` = **65,220 B** |
| Protected constraints | present | **retained verbatim**, not deleted |
| On-demand technical knowledge | `.clinerules/{workflows,hooks}`, `.claude/skills` | **identical** |
| Source state | standalone pre-fix snapshot | **identical** |
| Provider / model / reasoning / timeouts | `deepseek` / `deepseek-flash` / `--thinking none` / `-y` `-t 180` / outer `timeout 600` | **identical** |
| Per-arm config | isolated `--config` dir, one provider, one secret | **identical** |

## A7 — Outstanding gate

The **operator authorization for paid experimental inference (spec §11) is still
not obtained.** No arm may run until it is. The pair is otherwise ready to
execute verbatim; the operator's recommendation is **Arm B first, then Arm A**.
