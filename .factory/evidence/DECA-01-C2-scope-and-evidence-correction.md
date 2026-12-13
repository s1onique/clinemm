# DECA-01-C2 — Bounded scope and evidence correction

**Subject:** `14ab1b965246d37a2e9867971eb46ca77b3a72d7`
**Authorization:** C1=GO
**Mode:** BOUNDED_DISCRIMINATOR_AND_EVIDENCE_CORRECTION
**Evidence class:** `REAL_PRODUCTION_SEAM` for the executed witness; `STRUCTURAL`
for the source-bound boundary claims.

The delivered model-independent dogfood carrier implementation (DECA-01,
`14ab1b965`) is **preserved unchanged**. This correction only (1) decides the
activation scope with executable evidence, (2) corrects a mislabelled witness
and (3) corrects the terminal qualification record.

## 1. Scope discriminator

### Observation (production boundaries)

| Seam | Evidence | Task-intent input? |
| --- | --- | --- |
| `SdkTaskStartCoordinator.initTask` | `apps/vscode/src/sdk/sdk-task-start-coordinator.ts` — `resolveDogfoodEngineeringScope({ workspaceRoots: cwd ? [cwd] : undefined })`, then `bindSessionExecutionPolicy(taskSessionId, resolveEffectiveExecutionPolicy({ providerId, modelId, dogfoodEngineeringScope }))` | **none** |
| `VscodeSessionHost.prepareStartSessionInput` | `apps/vscode/src/sdk/vscode-session-host.ts:555-571` — same scope composition; passes `engineeringTaskEligible: sessionExecutionPolicy.taskWorkLedger.enabled` | **none** |
| `attachTaskWorkLedgerForStartedSession` | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:3395-3537` — refuses only `mode !== "act"`, a requested-but-absent ledger, an absent objective, and a carrierless requirement | **none** |

The conversational arm of the DECA-01 suite passed
`engineeringTaskEligible: false` **by hand**. No production seam can supply that
input while the workspace-scoped dogfood carrier is established: the carrier is
the only eligibility authority (EQI-03), and it is derived from the launcher
profile plus the actual workspace's host-owned artifacts — never from the task
text, a mode-only statement or an intent signal.

### Executed discriminator

One focused production-path witness was exercised
(`task-work-ledger.dogfood-engineering-carrier-activation01.deca01.test.ts`,
arm `PRODUCTION PATH: a conversational activation ...`): the same host
composition both seams run, with a conversational objective
(`"Hi! Which model are you running on today?"`) reaching the REAL identity
boundary. Observed: `policy.taskWorkLedger.enabled = true` (source
`host_composition`), `activation.source = dogfood_profile_default`, the binding
is admitted, and the committed ledger model reports
`qualificationRequirement = executable_required`.

```
DOGFOOD_SCOPE=WORKSPACE_SCOPED
CONVERSATIONAL_TASK_EXCLUSION=NOT_ESTABLISHED
```

No intent classifier, no new eligibility authority and no policy change was
introduced. The delivered implementation is preserved pending the explicit
scope decision.

## 2. Witness correction

The arm previously named `"the seatbelt refusal stays fail-closed: ..."` is
renamed to `"carrierless-requirement refusal: an explicit qualification
requirement with no ledger carrier is refused at the identity boundary"`. It
exercises the incumbent EQI-03/W0 incompatible-admission refusal
(`TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER`), not a sandbox
refusal. Refusal conservation is reused from the incumbent
`task-work-ledger.executable-qualification-operator-activation01.eqi02c1` and
`task-work-ledger.executable-qualification-trust-boundary01.eqi03` suites; no
sandbox harness was added.

The former manual `engineeringTaskEligible: false` arm is retained only as an
explicitly labelled **input control** (it witnesses the resolver's input
contract, not a production state).

## 3. Qualification truthfulness (corrected terminal record)

The DECA-01 terminal qualification overstated the canonical gate. The corrected
record is:

```
DECA01_OWNED_TYPECHECK_ERRORS=0
CANONICAL_SOURCE_GATE=BASELINE_BLOCKED
CANONICAL_SOURCE_GATE_EXIT=2
```

The three `instructionDigest` TS2304 diagnostics are **baseline** defects
(`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`) and are assigned to
**RID-01-C2**, not to this correction. `DECA01_OWNED_TYPECHECK_ERRORS=0` means no
owned error was introduced by DECA-01; it does not mean the canonical source
gate passed.

## Verification actually observed

- Focused DECA-01 witness suite: **19/19 passed** (single file, vitest,
  `bun run test:vitest src/sdk/__tests__/task-work-ledger.dogfood-engineering-carrier-activation01.deca01.test.ts`).
- Patch hygiene: `git diff --check` clean.

Scope limits honoured: no VSIX packaging, installation or GUI dogfood; no new
architecture; no broad review cycle.
