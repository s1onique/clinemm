# Comparative Record — PILOT-02

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02`
Item: `pilot02-record`
Recorded: 2026-12-08

## Outcome

**`BLOCKED_EXECUTION_CONTAINMENT` — no comparative record is possible.**

No arm was executed. The pair was never run, so there are **no** Arm A / Arm B
measurements to compare. The ACT's primary question — whether a reduced Factory
instruction surface improves the economics of a representative production repair
— is **untested** by this ACT.

This is stated plainly rather than dressed up as a null result: a null result
would require both arms to have run and both to have been measured. Neither
happened.

## Why

The operator declined authorization for paid inference on this host and directed
that PILOT-02 close as `BLOCKED_EXECUTION_CONTAINMENT`. The blocking fact is an
**environment** limitation:

```
probeSeatbeltAvailability()                      -> false
SeatbeltSandboxBackendExperimental.isAvailable()  -> false
/usr/bin/sandbox-exec -p '(version 1) (allow default)' /usr/bin/true
  -> sandbox-exec: sandbox_apply: Operation not permitted   (exit 71)
```

No Seatbelt profile can be applied on this host, so the evaluated code would run
without the containment layer the ACT requires. Two containment obligations are
therefore **NOT ESTABLISHED**: sandbox enforcement against an external sentinel
(C1 FAIL) and credential filesystem non-access for evaluated code (C2c FAIL).

The ACT forbids repairing the execution infrastructure; no repair, workaround or
weakening of the containment requirements was attempted, and no further
correction cycle was run.

## The acceptance endpoints the ACT asked for

| Endpoint | Result |
|---|---|
| Production-seam RED/GREEN verdict, **per arm** | **NOT OBSERVED** — no arm delivered an implementation. The RED baseline is established for the *pre-fix* state only (`5 failed \| 13 passed (18)`); no GREEN verdict exists for either arm. |
| Conservation checks, per arm | **NOT OBSERVED** — the frozen suite has no delivered implementation to run against. |
| Normal runtime completion vs abort | **NOT OBSERVED** — neither arm ran. |
| Aggregate tokens / iterations / provider attempts | **NOT OBSERVED** — no provider request was made; expenditure is **zero**, and zero here is *absence of measurement*, not a measured zero. |
| Reported estimated expenditure | **NOT AVAILABLE** — no `run_result` exists. Reconciliation limitations are moot: there is no estimate to reconcile against a bill. |
| Wall time | **NOT OBSERVED** — neither arm ran. |
| Operator interventions | **NOT OBSERVED** — the single operator turn was the authorization decision itself, which is not an intervention inside a run. |
| Actual treatment delivery | **NOT OBSERVED** — treatment delivery is observable only from a delivered provider-request capture; no capture exists. |
| **Independently accepted outcome in both arms** | **NOT ACHIEVED** — this is the ACT's precondition for a direct cost-per-success comparison, and it was not met. |

## Economic conclusion

**No cost-per-success comparison is made.** Neither the primary endpoint
(estimated expenditure per independently verified outcome) nor the screening
threshold in the frozen spec (§10: ≥25% reduction in expenditure per verified
outcome or in attempts, with `ACCEPTED` in the treatment arm, no correctness
regression and no compensating operational burden) can be evaluated.

`LEAN_FACTORY_SIGNAL_POSITIVE`, `LEAN_FACTORY_SIGNAL_NEGATIVE` and
`LEAN_FACTORY_SIGNAL_INCONCLUSIVE` are all **not** asserted. The correct
disposition is `BLOCKED_EXECUTION_CONTAINMENT`, which the frozen spec lists
alongside `TREATMENT_UNESTABLISHED` and `BLOCKED_EXECUTION_AUTHORIZATION`.

Note for the resumption environment: this ACT's disposition is **not** evidence
against the refined treatment. It is the absence of measurement. PILOT-01's
DeepSeek pair already produced a positive screening signal for a *different*
treatment (full instruction-surface ablation on a smoke scenario); PILOT-02's
refined treatment (protected constraints retained verbatim plus Factory Lean,
on a real production defect) remains **untested**.

## What is preserved for resumption

| Element | State | Location |
|---|---|---|
| Frozen specification | unchanged | `EXPERIMENT-SPEC.md` |
| Pre-execution prerequisite checks | unchanged | `PRE-EXECUTION-CHECKS.md` |
| Operator C1 amendments (A1–A7) | recorded | `PRE-EXECUTION-AMENDMENTS.md` |
| Terminal disposition | recorded | `PAIR-EXECUTION-RECORD.md` |
| Frozen acceptance suite + contract-discovery shim | verified, 4/4 fixtures | `oracle/frozen/`, `ORACLE-SELFCHECK.txt` |
| Independent acceptance oracle | verified | `oracle/accept.ts`, `oracle/evaluate.sh` |
| Headless command admission evidence | 10/10, stub-executor claim corrected | `ADMISSION-PROBE.txt`, `oracle/admission-probe.ts` |
| Containment evidence | C1 FAIL, C2c FAIL (negative evidence) | `CONTAINMENT-PROBE.txt`, `oracle/containment-probe.ts` |
| Prepared arms (sources, instruction surfaces, isolated config; credentials secured) | intact | `/tmp/fem03-pilot02/{arm-a,arm-b}` |
| Selected defect and its RED/GREEN witness | unchanged | `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01/` |

## Constraints honoured

No new framework, analyzer, telemetry subsystem, policy engine or supervisor. No
production change outside the isolated experiment workspaces and this ACT's
evidence tree. No change to AER, TWL, HEP or resource policy. No VSIX packaging
and no GUI launch. No automatic additional trials. Prior evidence preserved
unmodified — including the entire `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
tree and the historical
`ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01` evidence. Temporary
credential copies secured; the incumbent `~/.cline` secrets untouched.
