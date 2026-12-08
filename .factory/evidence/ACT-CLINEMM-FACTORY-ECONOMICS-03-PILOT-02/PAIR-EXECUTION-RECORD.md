# Terminal Disposition — PILOT-02

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02`
Item: `pilot02-pair`
Recorded: 2026-12-08, **before** any paid inference.

## Disposition

**`BLOCKED_EXECUTION_CONTAINMENT`**

No arm was executed. No paid inference occurred. No comparative economic claim is
made by this ACT.

## Why the pair did not run

The operator declined authorization for paid inference on this host and directed
that PILOT-02 close as `BLOCKED_EXECUTION_CONTAINMENT`.

The blocking fact is an **environment** limitation, not a code defect and not an
authorization formality:

```
probeSeatbeltAvailability()                      -> false
SeatbeltSandboxBackendExperimental.isAvailable()  -> false
/usr/bin/sandbox-exec -p '(version 1) (allow default)' /usr/bin/true
  -> sandbox-exec: sandbox_apply: Operation not permitted   (exit 71)
```

The binary exists (`/usr/bin/sandbox-exec`, macOS 14.7.4) but **no** Seatbelt
profile can be applied — not even the minimal `(allow default)` probe, and not
from a child process. The incumbent sandbox substrate is therefore
**unavailable**, and the evaluated code consequently runs **without** the
containment layer the ACT requires.

Two containment obligations are consequently **NOT ESTABLISHED** on this host:

| Obligation | Status | Reason |
|---|---|---|
| Sandbox enforcement against an external sentinel | **NOT ESTABLISHED** | the Seatbelt substrate cannot be applied (C1 FAIL) |
| Credential **filesystem** non-access for evaluated code | **NOT ESTABLISHED** | the arm's `secrets.json` is a sibling of the evaluated tree and is readable without a sandbox (C2c FAIL) |

The ACT forbids repairing the execution infrastructure, so neither obligation was
worked around. No further correction cycle was attempted.

## What IS established (preserved for resumption in an isolated environment)

| Item | Status | Evidence |
|---|---|---|
| Bounded production defect with an existing executable RED/GREEN witness | **ESTABLISHED** | `ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01`; RED `5 failed \| 13 passed (18)`, GREEN `18 passed (18)` |
| Isolated equivalent pre-fix source states | **ESTABLISHED** | standalone snapshots (`git archive fbee2279e^` + historical module + `git init`), independent object stores, no remotes |
| Historical solution / successor evidence unreachable | **ESTABLISHED** | `git cat-file -e fbee2279e` → `fatal: Not a valid object name`; successor `.factory` trees ABSENT; no solution symbol outside the pre-fix module |
| Independent acceptance under evaluator control | **ESTABLISHED** | frozen suite (`sha256 dfa7e05f…47b46c3`) run in a separate evaluation copy with `AGENT_TESTS_IN_EVAL_COPY=0`; module discovered by exported contract, historical filename not required; conservation credited from per-test outcomes |
| Oracle self-check, four required fixtures | **PASS** | ACCEPTED / REJECTED (`5 failed\|13 passed`) / REJECTED / REJECTED (`11 failed\|7 passed`) — `ORACLE-SELFCHECK.txt` |
| Protected constraints preserved in both arms | **ESTABLISHED** | Arm B retains the protected-constraint rules **verbatim** plus `FACTORY-LEAN.md` |
| Identical model / reasoning / runtime / envelope | **ESTABLISHED** | `deepseek`/`deepseek-flash`, `--thinking none`, `-y`, `-t 180`, outer `timeout 600`, identical in both arms |
| Headless command admission (read / edit) | **ESTABLISHED** | `read_files` and `editor` **executed for real** through the incumbent tools; shell path admitted through the actual CLI admission path (`decision=allow source=host_mode_all`) |
| Arm equivalence except the instruction treatment | **ESTABLISHED** | Arm A 82,661 B always-loaded vs Arm B 65,220 B; same source state, config, model and timeouts |
| R7 containment of the main repository | **ESTABLISHED** | explicit `CLINE_MAIN_REPO`; failed Git inspection is a FAIL; only this ACT's evidence dir is a permitted tracked delta |

## Corrected terminal claims

Three claims in the earlier draft of this ACT's evidence were **overstated** and
have been corrected in place:

1. **The Bash executor in `admission-probe.ts` is a STUB.** `bash: async () => []`
   means executing `run_commands` through the constructed tool did **not** run a
   real shell command. The check is now labelled
   `run_commands input accepted (STUB executor — not a real shell execution)`.
   The real shell admission evidence is the separate incumbent CLI admission path
   (`cliEvaluateCommandToolApproval` → `decision=allow source=host_mode_all`).
2. **Credential filesystem non-access is NOT established.** The C2 check covers
   credential **shape** and **workspace exposure** only; the new C2c check
   records the filesystem obligation as a FAIL, not a pass.
3. **Seatbelt enforcement is unavailable.** Recorded as C1 FAIL and as the
   blocking fact above — never as satisfied.

## Credentials

Temporary credential copies were **secured** before closure: the values in
`/tmp/fem03-pilot02/{arm-a,arm-b}/cline-home/data/secrets.json` and the prior
pair's `/tmp/fem03-deepseek/{arm-a,arm-b}/cline-home/data/secrets.json` were
overwritten with `REDACTED-SECURED-BEFORE-CLOSURE` (file mode `0600` retained).
The incumbent `~/.cline/data/secrets.json` was **not** modified — it is not a
temporary copy.

## Preserved artifacts (for resumption)

```
.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02/
  EXPERIMENT-SPEC.md              frozen specification (unchanged)
  PRE-EXECUTION-CHECKS.md         pre-execution prerequisite checks (unchanged)
  PRE-EXECUTION-AMENDMENTS.md     operator C1 amendments (A1-A7)
  ORACLE-SELFCHECK.txt            four-fixture oracle self-check
  ADMISSION-PROBE.txt             headless command admission evidence
  CONTAINMENT-PROBE.txt           containment evidence (C1 FAIL, C2c FAIL)
  PAIR-EXECUTION-RECORD.md        this terminal disposition
  oracle/accept.ts                independent acceptance oracle
  oracle/evaluate.sh              frozen-suite evaluation runner
  oracle/frozen/                  frozen conservation suite + contract-discovery shim
  oracle/admission-probe.ts       headless admission probe
  oracle/containment-probe.ts     containment probe
```

Prepared arms remain intact at `/tmp/fem03-pilot02/{arm-a,arm-b}` (sources,
instruction surfaces and isolated config, with credentials secured).

## Resumption

The experiment will be resumed in an **independently isolated execution
environment** where the incumbent sandbox substrate is available and credential
filesystem non-access can be established. No further correction cycle, sandbox
repair, new infrastructure, or weakening of the containment requirements is
performed by this ACT.
