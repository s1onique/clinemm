# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-14 — EXECUTABLE OBSERVER, CANONICAL INTEGRATION AND SELECTIVE CQ CLOSURE

**Terminal disposition: D2 — QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED.**

W0 custody and the W1 first executable correspondence milestone are COMPLETE
and committed. The remaining W1 roster, W2 canonical-gate registration, W3
native scoped gate and W4 selective CQ renewal are NOT executed in this
quantum and are recorded below with their exact next scope. No production
change was made (`PRODUCTION_DELTA=NONE`).

## 1. W0 — admission and frozen evidence

| Fact | Observed value |
| --- | --- |
| Admitted subject HEAD | `191c3926831f8f02dd96640c5d7fd4cf3e09dbca` |
| Admitted subject tree | `69e08507fc0ad443737b8282157783bd6117754f` |
| Branch / upstream | `main` / `origin/main` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Porcelain at admission | clean |
| In-progress operation | none |
| Preserved stash | `stash@{0}: On main: SEP01-baseline-vscode` |
| Foreign worktrees | 4 prunable detached worktrees untouched |
| C13 evidence manifest | 94 entries, `shasum -c` = 94 OK |

Frozen anchors verified byte-exact at admission: `SdkController.ts`
`93eb2095…`, `sdk-session-event-coordinator.ts` `33b276c0…`,
`sdk-task-start-coordinator.ts` `8b051b1d…`, `…c10.composed-owner-lifecycle.dfy`
`090c498e…`, `…c13.harness.dfy` `6a8ded55…`, `…c13.observer-roster.ts`
`a6df4bfd…`, `…c13.closure-receipt.ts` `ae6d6952…`,
`…c13.c11-oracle-receipt.sh` `4b4d6819…`, `gate/kernels.ts` `df9d93cd…`,
`…opd01c5c5.correspondence.manifest.json` `ed11427b…`, and the two C11 tests
`a420288e…` / `c168a6d1…`.

**Path correction recorded:** the brief names the three witness files under
`apps/vscode/src/sdk/tests/`; they actually live at
`apps/vscode/src/sdk/__tests__/`. The hashes match the frozen values exactly.

Toolchain actually used (pinned nix shell, `XDG_CACHE_HOME` redirected to a
writable path because the default nix fetcher cache is read-only):
Dafny **4.11.0**, Z3 **4.16.0**, Node **v22.22.3**, npm 10.9.8.

## 2. W1 — first executable model-vs-seam semantic correspondence

The C13 harness emits **only** the ten corrected C11 rows; the 19 C13 observer
markers were checked for presence, JSON shape and selected empty problem arrays.
That is a log-coverage diagnostic, not a correspondence — a well-formed payload
with the wrong value passed it.

Committed delta (`3534d7a0323f0135e6867b0d863e270fdb9399b0`, tree
`2bed0db0584b2e70883a6313ffcf593628c32264`):

* `tools/formal-verification/verification/opd01c9c1c14.harness.dfy` — versioned
  qualification-only successor. It **conserves the ten C13 corrected rows
  byte-identically** and derives the F3 admission/rejection expectations from
  the same verified composed relations (`ComposedStep10` / `ComposedStep7` /
  `C8.Admits` / `C8.Deposit`). The C10 model and the C13 harness bytes are
  untouched.
* `tools/formal-verification/verification/opd01c9c1c14.strict-correspondence.ts`
  — strict field-by-field comparator: exact roster, fails closed on
  missing / extra / duplicate / malformed rows, declares `stamp`
  diagnostic-only (the observed stamp is the shared minter sequence, never
  equated to the model's internal counter).
* `apps/vscode/src/sdk/__tests__/opd01c9c1c11.ordinary-q5-correspondence.test.ts`
  — the real F3 witness now emits the ACTUAL observed current-owner state in
  the harness key space (`OPD01C9C1C14_F3_OBSERVED`) instead of boolean
  `unchanged` flags.

### Conservation of the ten C13 rows

The ten rows emitted by the C14 oracle are byte-identical to the C13 evidence
raw stdout: `diff` empty, both
`c1b3ddb2d1a6f8788e87e30e9286d9e1c80b30e473694f59dba5a0918578d08c`.

### Evidence-driven RED and correction

Run 1 was a **genuine RED**: 85 fields compared, 78 passed, 7 mismatches, all
in `C14_F3_GENUINE_ADMITTED`. The model had modeled the genuine ingress as an
immediate terminal settlement (truthful `AwaitingFollowup`, `eff=1`, marker
cleared, cause `execution_stagnation_exhausted`). The REAL seam showed the
opposite: with an owned running background job the coordinator **defers** the
terminal by depositing the bounded Q5 marker — observed `markerBound=true`,
`markerInterrupted=true`, `markerGen=2`, `markerOcc=1`, phase still
`Streaming`, `eff=0`, cause `unavailable`.

That observed shape is exactly the verified `C8.Deposit` relation with
`interrupted=true` — the same shape the conserved row
`C11_F6_3_DEPOSIT_INTERRUPTED_CORRECTED` already emits. The qualification-only
premise was corrected (admission conclusion unchanged; only the admitted
EFFECT corrected from settle to defer) and the **same trace** re-run:
**85/85 GREEN, zero mismatches, zero problems**, ten rows still conserved.

The RED receipt is preserved (`evidence/c14-strict-correspondence-RED-run1.json`);
this is a qualification-model premise correction, NOT a production violation.

### Roster map (observer markers → semantic vs metadata)

| Marker | Class |
| --- | --- |
| `…_ROSTER`, `…_MISMATCHES`, `…_PRE_POST`, `…_ORACLE_IDENTITY`, `…_ORACLE_PROBLEMS`, `…_CONSERVATION_PROBLEMS` | metadata / conservation checks, not transition rows |
| `…_F3_REJECTION` | semantic — now bound to C14 model rows (this delta) |
| `…_F1_ACTIVATION`, `…_F1_STEER`, `…_F1_FRESH_INITTASK`, `…_F1_ROSTER` | semantic — **pending** |
| `…_F4_ROSTER` | semantic — **pending** |
| `…_F5_CHAIN` | semantic — **pending** |
| `…_F6_BRANCH_ORDER`, `…_F6_SURVIVED`, `…_SURVIVED_ROSTER` | semantic — **pending** |
| `…_F6_COMPLETION_BARRIER`, `…_W3BC_ROSTER` | semantic — **pending** |
| `…_P1_MULTIPLICITY` | semantic — **pending** |

## 3. Not executed in this quantum (exact reopen scope)

* **W1 remaining roster** — F1, F4, F5, F6 branch-order / survival /
  completion-barrier, P1 multiplicity model rows + observations, and the
  19-marker → semantic/metadata map committed as a frozen artefact.
* **Fresh formal execution on the final model** — the transitive closure was
  NOT re-verified per module and `dafny audit` was NOT run for the C14 harness.
* **Same-shape wrong-value controls and affected mutants** — NOT run.
* **W2 canonical OPD registration** — `gate/kernels.ts::OPD_TARGET` still
  registers only `c3c3, c8, c5c5, c10, c13`; the C14 closure is NOT registered
  and the AFV route (`vitest.config.opd01c3c9.ts`) is unchanged.
* **W3 native scoped gate** — NOT run for C14 (a fresh receipt is required
  because the gate closure changes; the prior C13 PASS stays valid only at its
  original scope).
* **W4 selective CQ renewal** — NOT run. The 13 affected subjects remain at
  their pre-C14 status (`vtk-kernel.*` STALE/RUN_CANDIDATE, `multi-target-
  aggregation` UNKNOWN/DIAGNOSE, six legacy target receipts UNSUPPORTED).
* **Ledger settlement** — root NOT attested.

## 4. Host checks on the committed subject

| Check | Result |
| --- | --- |
| `bun factory/scripts/check-repository-hygiene.ts` | PASS, exit 0 (27816 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths) |
| `(cd apps/vscode && bunx tsc --noEmit)` | see `evidence/c14-host-typecheck.log` |

## 5. Production delta

`PRODUCTION_DELTA=NONE`. The committed delta touches only qualification-only
files (the two new C14 files, the F3 witness and this evidence directory).
No runtime, Elm, schema, feature, dependency or architecture change; no
testbed; no VSIX.

`ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`,
`LIVE_QUALIFICATION=PENDING_OPERATOR`.
