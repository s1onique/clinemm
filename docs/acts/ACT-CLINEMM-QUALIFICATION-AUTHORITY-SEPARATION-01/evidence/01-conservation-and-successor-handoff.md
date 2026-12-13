# QAS-01 / 01 — Conservation, executed witnesses and successor handoff

## W1 — The permanent executable discriminator

Witness file (permanent regression, not a harness of its own):

`apps/vscode/src/sdk/__tests__/task-work-ledger.qualification-authority-separation01.qas01.test.ts`

Every witness drives the REAL production seam: real policy resolution, the real
authoritative identity boundary (`attachTaskWorkLedgerForStartedSession`), the
real compiled Elm kernel, the real model-facing ledger tool
(`buildTaskWorkLedgerTool`) and the real host-computed projection
(`projectTerminalTelemetry`). No fixture re-implements a rule.

### The RED (reproduced conflation)

`W1.1/W1.2` — with the operator mandate `=1` and the producer composed, an
ORDINARY task is committed as `executable_qualification_required`. Capability
availability and task requirement are the same bit; there is no channel by which
"available but not required" is expressible. Evidence class: `REAL_PRODUCTION_SEAM`.

### The GREEN (the separated authority)

`C02` — operator switch UNSET, producer composed: the committed requirement is
`none` in the real kernel AND durably on disk, the host-computed status is
`not_required`, and the authority decision is
`capability = available(authorized_producer)` with
`requirement = none(legacy_default)`. This state did not exist before: on the
incumbent, `capability available` could only be reached through the mandate.

### Baselines

| Witness | Observation |
| --- | --- |
| `W1.4` | ordinary task, no capability, no requirement → committed `none`, status `not_required`, capability `unavailable(no_authorized_producer)` |
| `W1.3` | mandatory task, missing evidence → status `unproven`, `qualifiedSuccessAuthorized=false` |

## W3 — The executed acceptance matrix

| Witness | Actual seam | Result | Evidence class |
| --- | --- | --- | --- |
| C02 | `attachTaskWorkLedgerForStartedSession` + kernel + durable snapshot | capability available, requirement `none`, status `not_required`, admission compatible | REAL_PRODUCTION_SEAM |
| C03 | same, with host `taskRequirement` | capability `available(authorized_producer)`, requirement `required(host_task_authorization)`, committed + durable, `executableQualificationRequired=true` | REAL_PRODUCTION_SEAM |
| C08 / C10 | operator `=0` + host-required task | requirement PRESERVED and committed; capability `unavailable(operator_disabled)`; `qualifiedSuccessAuthorized=false` | REAL_PRODUCTION_SEAM |
| C09 | operator `=1` | mandatory requirement conserved; a task-classified-ordinary input cannot weaken it | REAL_PRODUCTION_SEAM |
| C11 | ledger off + capability composed | `isQualificationAdmissionIncompatible=false`, `isTaskQualificationAdmissionIncompatible=false` | resolver (policy) |
| C12 | ledger off + required task | policy observation `true` AND the real boundary returns `null` (no ledger admitted) | REAL_PRODUCTION_SEAM |
| C13 | demonstration profile selected + ordinary task | requirement `none`, status `not_required`, `qualifiedSuccessAuthorized=false` — no credit issued | REAL_PRODUCTION_SEAM |
| C14 | real model-facing tool with a forged `qualificationRequirement` payload | committed requirement unchanged for a mandatory task; a forged value cannot establish one on an ordinary task | REAL_PRODUCTION_SEAM |
| C15 | two tasks, identical capability configuration | distinct committed requirements, distinct durable snapshots | REAL_PRODUCTION_SEAM |
| C17 | dispose → change capability config → RESUME | committed requirement conserved (`executable_qualification_required`), status `unproven` | REAL_PRODUCTION_SEAM |

Composition statement: C11 and C12 establish the ADMISSION decision (the pure
policy observation plus the connected boundary); C02/C03/C15/C17 establish the
COMMITTED requirement and the host-computed result; C14 establishes that the
model-facing surface cannot mutate it. Together they compose into the authority
proof. None is claimed as a single end-to-end run.

## W4 — Demonstration containment

| Field | Actual |
| --- | --- |
| Selector classification | qualification PROFILE selector / authority-bearing operator control — NOT a capability switch |
| Registration | `twl-executable-qualification-profile` in `DOGFOOD_FEATURE_REGISTRY`: `classification: EXPLICIT_OPT_IN`, `behaviour: CHANGES`, `authorityImpact: SECURITY_OR_AUTHORITY`, `dogfoodDefault: false`, explicit justification |
| Explicit selection conserved | yes — `readExecutableQualificationProfileOverride` untouched; a generic truthy token still resolves to `none` |
| Default changed | NO |
| EQI-SC-01 F12 containment | conserved — the demonstration binding now requires the committed REQUIREMENT **and** available capability **and** the dedicated profile identity |
| Guard | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` → `OK — 8 runtime capability switch(es) inventoried`, exit 0 |

## Conservation

```text
LEGACY_OPERATOR_REQUIREMENT_WEAKENED=NO
AUTOMATIC_REQUIREMENT_DOWNGRADE_ADDED=NO
MODEL_CONTROLLED_REQUIREMENT_AUTHORITY_ADDED=NO
UNSUPPORTED_QUALIFICATION_PROMOTED_TO_PASS=NO
EXPERIMENTAL_EVIDENCE_PROMOTED_TO_REAL=NO
NEW_COMPLETION_AUTHORITY=NO
NEW_FEATURE_FLAG_FRAMEWORK=NO
NEW_PUBLIC_ENVIRONMENT_VARIABLE=NO
NEW_PUBLIC_PROTOCOL_FIELD=NO
NEW_PERSISTENCE_SUBSYSTEM=NO
ELM_KERNEL_SOURCE_DELTA=NONE
DOGFOOD_QUALIFICATION_DEFAULT_CHANGED=NO
DEMONSTRATION_PROFILE_DEFAULT_CHANGED=NO
NON_DOGFOOD_DEFAULTS_CHANGED=NO
TWL_AUTHORITY_EXPANDED=NO
```

## Known limitation (honest classification)

`HOST_TASK_AUTHORIZATION_CALLER` — the trusted task applicability input exists on a
REAL production function (`TWLStartedSessionAttachInput.taskQualificationRequirement`,
consumed by `attachTaskWorkLedgerForStartedSession`, the function
`vscode-session-host.ts` calls), and `TWLSessionBindingOptions.qualificationRequirement`
was already the incumbent trusted activation path. The witnesses drive it through
that real function. However NO operator surface selects a task requirement today:
production passes nothing, so the default stays `none` and no production default
changed. The seam is production-reachable and model-proof; the operator-facing
authorization remains CSQ-02B work. This is reported, not hidden.

## Successor handoff

**DQDA-02 (safe capability activation).** Capability availability is now an
independent decision sourced from the authorized producer composition, so enabling
availability by default does NOT impose a mandatory requirement and does NOT refuse
ordinary admission. Explicit operator overrides keep precedence; the demonstration
profile stays independently authorized.

**CSQ-02A (real committed-subject producer).** Consume
`resolveQualificationAuthority`'s requirement to decide *applicability*; produce real
evidence for an exact committed subject. No experimental substitution.

**CSQ-02B (authoritative integration).** Provide the operator/host surface that
establishes `taskQualificationRequirement` per task, and integrate the real producer
into the existing host/Elm authority. Do not add another completion gate.

**CSQ-03 (operator live qualification).** Package/install the qualified subject
through the operator-owned workflow; no live claim before the installed artifact is
executed.

## Build and test qualification (actual, executed)

```text
WITNESS_FILE      bun run test:vitest src/sdk/__tests__/task-work-ledger.qualification-authority-separation01.qas01.test.ts
WITNESS_RESULT    12 passed (12), exit 0

FOCUSED_CORPUS    22 test files, 122 tests passed, CORPUS2_EXIT=0
                  (executable-qualification-*, truthful-qualification-*, activation-policy*,
                   model-defaults01, assurance-obligation-feasibility01.aof01.amendment01,
                   finalization-obligation-conservation01.fca02, and this ACT's witness file)

BROADER_CORPUS    (first pass, all *qualification* + activation-policy + model-defaults01)
                  149 tests: 145 passed, 4 failed — ALL 4 in
                  darwin-seatbelt-safe-yolo-yolo-qualification01.c1-qualify.test.ts
                  (the darwin Seatbelt spawn path refuses in this environment; the fixture's
                  subject is the safe-YOLO sandbox, entirely outside this ACT's diff)

TYPECHECK         bun x tsc --noEmit (apps/vscode)
                  ENTRY_DIAGNOSTICS  = 1 remaining, pre-existing
                  CANDIDATE_DIAGNOSTICS = the same single diagnostic
                  ACT_OWNED_DIAGNOSTICS = 0
                  NEW_DIAGNOSTICS = 0
                  the one diagnostic is
                  task-work-ledger.assurance-obligation-feasibility01.aof01.amendment01.test.ts(513,4)
                  — an UNTOUCHED file, whose reported mismatch is in
                  `coordinator.consumeVerification(...)` (also untouched), so it is causally
                  outside this ACT's diff. Evidence class: INFERRED (no whole-tree HEAD
                  baseline was re-run; the claim rests on the diff containing no file in
                  that diagnostic's dependency path).

DOGFOOD_GUARD     bun apps/vscode/scripts/check-dogfood-feature-conservation.ts
                  OK — 8 runtime capability switch(es) inventoried, exit 0

SDK_BUILD         NOT REQUIRED — no sdk/packages source was changed by this ACT
KERNEL_BUILD      NOT REQUIRED — ELM_KERNEL_SOURCE_DELTA=NONE (no .elm file changed)
GLOBAL_PACKAGING_READINESS = NOT ESTABLISHED (no VSIX packaging attempted; operator-owned)
```

## Executed commands

```bash
bun apps/vscode/scripts/check-dogfood-feature-conservation.ts              # exit 0
cd apps/vscode && bun run test:vitest <witness file>                       # 12/12, exit 0
cd apps/vscode && bun run test:vitest <focused corpus>                     # 122/122, exit 0
cd apps/vscode && bun x tsc --noEmit                                       # 1 pre-existing diagnostic
```
