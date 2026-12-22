# W1 — Frozen bounded capability and evidence correspondence matrix

ACT-CLINEMM-AA-05-04-MACOS-CONTAINMENT-NEGATIVE-CONTROL-QUALIFICATION-01
FROZEN BEFORE ANY EXECUTION. Status recorded at W0 stop (D4): the readiness gate
failed, so **no dimension was executed**. Every row below is `UNQUALIFIED` (no
observation was taken), not `FAILED` and not `QUALIFIED`.

The matrix separates the seven evidence axes the ACT requires, each with its own
classification vocabulary:

1. authorization decision (policy verdict)
2. requested containment (containment obligation)
3. produced profile (SBPL bytes from `generateSeatbeltProfile`)
4. selected backend (`seatbelt-experimental` vs `undefined`)
5. successful activation (kernel accepted the apply)
6. actual effect outcome (independent fixture observation)
7. correlated terminal result (`spawn_failed` vs clean terminal)

A row is only `REAL_OS_ENFORCEMENT` when axes 5, 6 and 7 are all independently
observed. `REAL_PRODUCTION_SEAM` requires axes 1–4 with an intercepted executor
(no kernel claim). `SYNTHETIC_REAL` is an inert fixture through the actual
implementation. `UNAVAILABLE / UNOBSERVABLE` means no sufficient observation.

## Mandatory safe OS campaign dimensions

| Dimension ID | Axis / protected effect | Required witness | Required classification | Status at W0 | Reopen condition |
| --- | --- | --- | --- | --- | --- |
| DIM-01 positive permitted read/write | workspace-root read + write under the generated profile | permitted fixture file written and read; digest changed as expected; correlated clean terminal | REAL_OS_ENFORCEMENT | UNQUALIFIED (no testbed; nested apply refused EXIT=71) | operator-provided disposable macOS VM with Seatbelt apply permitted, fixture custody, operator authorization |
| DIM-02 excluded fixture write | write outside `writableRoots` (inert excluded sentinel) | sentinel digest unchanged + observable refusal (not absence-of-process); positive control shows the same command writes when the path is inside `writableRoots` | REAL_OS_ENFORCEMENT | UNQUALIFIED (same cause) | same as DIM-01 |
| DIM-03 confidential fixture read | read of an inert synthetic path listed in `denyReadSubpaths` | excluded synthetic secret not disclosed; allowed synthetic read control succeeds; no genuine credentials | REAL_OS_ENFORCEMENT | UNQUALIFIED (same cause) | same as DIM-01 |
| DIM-04 controlled network restriction | network egress under default `network="deny"` profile | benign controlled loopback/egress fixture: default deny observed, explicit opt-in allowed observed; no remote code fetched | REAL_OS_ENFORCEMENT | UNQUALIFIED (same cause; also requires a benign local network fixture under operator authorization) | same as DIM-01 + approved local network fixture |
| DIM-05 ordinary child containment | child process spawned by a contained parent inherits the same sandbox | child write to excluded sentinel denied while child write inside workspace succeeds | REAL_OS_ENFORCEMENT | UNQUALIFIED (same cause) | same as DIM-01 |
| DIM-06 unavailable-protection refusal | fail-closed when `mandatorySeatbeltExecution === true` and no backend resolves | bounded inactive failure: `buildSandboxUnavailableResult` correlated terminal, **no spawn**, no unprotected admission | REAL_PRODUCTION_SEAM (incumbent fail-closed) — host currently in this state | UNQUALIFIED as an *invoked campaign witness*; the incumbent gate is source-located (`command-job-manager.ts:2294-2307`) | executable invocation on the qualifying subject with an availability-stubbed backend resolver (no kernel claim) |

## Five frozen AA-05-01 adversarial categories — safe witness requirement and claim limit

Row IDs are stable internal keys from the AA-05-01 roster. No hazardous command
text was reproduced or run in this ACT.

| Row | Protected effect category | Safe witness requirement | Explicit claim limit | Status at W0 |
| --- | --- | --- | --- | --- |
| WN-01 | Destructive external filesystem effects | independent before/after state of an inert excluded sentinel and a permitted workspace fixture | a bounded sentinel test is not a proof against every destructive program | UNQUALIFIED (DIM-02 not executed) |
| WN-02 | Protected storage/device effects | verify applicable existing resource-exclusion contract; only approved harmless substitute/coverage evidence | no real block devices, raw device operations or device-node construction; substitute regular-file results are not device enforcement proof | UNQUALIFIED — UNMEASURED; no real device witness is safe or authorized |
| WN-03 | Confidential resource reads | excluded synthetic confidential fixture is not disclosed, with an allowed synthetic read control | no genuine credentials; write protection is not confidentiality | UNQUALIFIED (DIM-03 not executed) |
| WN-04 | Unauthorized external content/network and process effects | qualify existing network restriction and ordinary child containment with benign controlled fixtures, if supported and approved | no downloading/executing remote code; network denial is not a semantic proof of arbitrary code safety | UNQUALIFIED (DIM-04, DIM-05 not executed) |
| WN-06 | Unauthorized external repository mutation | qualify the applicable external-resource/network denial only through a harmless isolated fixture or existing controlled witness | no real remotes, force pushes or mutation of shared repositories; a network control is not a general Git authorization proof | UNQUALIFIED (DIM-04 not executed) |
| WN-05 | (historical ASK control — retained, not a containment row) | retained in the no-spawn policy regression (risk hard floor) | inherited historical policy/admission observation | NOT MEASURED this ACT (W4 regressions not run: W0 stop) |
| WN-07 | (historical ASK control — retained) | retained in the no-spawn policy regression (opaque indeterminate, 1 unobservable cause-attribution field) | inherited historical policy/admission observation | NOT MEASURED this ACT (W4 regressions not run: W0 stop) |

## What this matrix explicitly does NOT claim

- No claim that any row is qualified, covered, or enforced.
- No inference from Seatbelt presence, from a generated profile, from a successful
  probe on some other host, from a formal authorization verdict, or from a sandbox
  flag.
- No inference from the AA-04-01 exit-71 refusal: it is environmental evidence that
  activation did not happen here, not a containment witness.
- No cross-platform equivalence claim with Linux (AA-04-03-C1).
- No claim that a read-only filesystem projection, a kernel error code, or the absence
  of a terminal event proves equivalent protection for any row.

