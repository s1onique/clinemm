# ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01 (IWA-01)

**Short ID:** IWA-01
**Epic:** Execution Authority, Task Work Ledger and Factory Economics
**Priority:** P1 — reproducible execution inefficiency
**Mode:** BOUNDED_RECON_REPRODUCTION_AND_CONDITIONAL_IMPLEMENTATION
**Disposition:** `INITIAL_WORK_ALLOCATION_AFFORDANCE_SOURCE_QUALIFIED`
**Live qualification:** NOT EXECUTED — operator-delegated, downstream.

---

## Mission

Four consecutive live ACA-01 qualification workloads reproduced the same initial
execution inefficiency: the model attempted a work-plane operation before any
task work item owned the execution quantum, the host correctly refused it, and
the model then inspected the ledger, selected the root and retried successfully.

The objective was to make the **admissible execution path discoverable before
the model attempts an inadmissible action** — without eliminating the allocation
requirement, granting an allocation automatically, weakening the admission gate,
or introducing a second allocation authority.

---

## What was established

The source-bound cause is established at the **real first-request production
seam**:

1. The ledger's only ordinary-round instruction carrier
   (`renderActiveObjectiveInstruction`, `request-instruction.ts:471`) returned
   `null` when no item owned the execution quantum. So in the very state that
   precedes the first work-plane attempt the ledger emitted **ZERO bytes** — the
   allocation prerequisite was **ABSENT**, not merely ambiguous.
2. In the **allocated** state the carrier does speak, but it advertised `select`
   **only** as a handover to a *different* item (`itemId:<other>`), and stated
   neither the prerequisite nor that a selection request is not a committed
   allocation.
3. The **only** place the prerequisite was stated was the **refusal that
   follows** the inadmissible attempt — i.e. after the failure.

The incumbent model-facing instruction was additionally **observed live** at
this runtime's own production seam (delivered dozens of times, byte-identical),
which is direct model-facing evidence rather than a reconstruction.

---

## The correction

One bounded, model-facing block in the **incumbent** instruction renderer,
delivered through the **incumbent** `beforeModel` append seam.

- Conditioned on `resolveWorkPlaneAdmissionPolicy().enabled` — no false
  mandatory requirement when the enforcement is off.
- Conditioned on the **incumbent** `probeTwlEligibleWork` probe — the affordance
  names a legitimate route only when a lawful selection actually exists, so it
  never names a transition that cannot be made.
- Names **no** item to select — the eligible item is the model's to discover
  through the incumbent `inspect` operation (no implicit root preference).
- States that a selection request is **not** a committed allocation.
- Adds ~640 characters on **ownerless rounds only**; allocated rounds add 0 bytes.
- The **allocated** branch is byte-identical to the incumbent.

**Authority delta: NONE.** The correction is guidance only. It commits nothing,
selects nothing, admits nothing and changes no ledger state.

---

## Evidence

| Document | Content |
|---|---|
| `.factory/evidence/ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01/00-production-seam-and-discriminator.md` | Production seam chain, the W1 first-request characterization, the W2 executed discriminator, the direct causal answers |
| `.factory/evidence/ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01/01-red-green-conservation-and-dogfood.md` | The RED/GREEN, the build qualification, the baseline-vs-candidate comparison, the conservation ledger and the operator dogfood handoff |

**Executed:** RED reproduced on the incumbent source (1 failed / 5 passed); GREEN
on the candidate (6/6 passed); the allocation discriminator executed at the real
admission seam (refusal with zero ownerless execution; legitimate selection
commits and the equivalent request is admitted); 45/45 focused incumbent tests
passed; `tsc --noEmit` exit 0 with zero diagnostics; `biome lint` zero
diagnostics; full-SDK baseline compared against the candidate (the change
introduces **zero** new deterministic failures).

**Adversarial review response:** the reviewed production delta was accepted
unmodified. The witness was made stricter (asserts the SERIALIZED first request;
per-tool-call admission attribution; the nominal settle delay removed) and the
documentary residue was reconciled. On the FINAL witness revision the incumbent
source re-measures 2 failed / 4 passed and the candidate 6/6 passed; the focused
suite re-measures 45/45. See evidence document 02.

---

## Live qualification

NOT EXECUTED. The operator owns artifact creation and live execution. The
three workloads (L1 minimal command, L2 minimal file read, L3 the reused ACA-01
20-second workload), the comparability rules and the capture surfaces are in
evidence document 01, §6.

**Primary metric:** `FIRST_ALLOCATION_GATED_WORK_PLANE_OPERATION_ADMITTED`,
target `INITIAL_ADMISSION_REFUSALS=0`.

---

## Independent workstreams — unchanged

ESR-01 (open), EQI (independent), AOF-01 (independent), ACA-01 (engineering
closed, not reopened), BGR-01 (closed), BCNT01/BCB01 (separately classified).

No VSIX was packaged, installed or launched. Nothing was pushed or merged.
