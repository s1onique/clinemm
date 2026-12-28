# MPS-04-C3 I4h — remaining receiving-route seams (INVESTIGATION RESULT: PARTIAL)

This note records ONLY what was actually observed with search/read this session. It is an
investigation result, not a wiring claim: the four remaining routes are NOT yet instrumented, and
that gap is the reason the terminal cut publishes `windowComplete: false` (honest `unavailable`).

## What the searches actually showed

### 1. The three UNWIRED feeds still exist and are still unwired

`apps/vscode/src/sdk/skill-exposure-report.ts` exports:

- `recordSkillExposureDiscovery` — line 82
- `recordSkillExposureSubmission` — line 159
- `recordSkillExposureRequest` — line 199

`grep -rn 'recordSkillExposureDiscovery|recordSkillExposureRequest|recordSkillExposureSubmission'
apps/vscode/src/sdk/skill-exposure-report.ts` returns ONLY those three definitions: the feeds are
defined in one file and are NOT called from any other extension source file. This matches the
already-recorded prerequisite that the registry feeds are unwired.

### 2. Slash expansion IS a real, named seam

`grep -rn 'slash' apps/vscode/src/sdk` located:

- `apps/vscode/src/sdk/slash-command-expansion.ts` (with `slash-command-expansion.test.ts`)
- `apps/vscode/src/sdk/builtin-slash-commands.ts` (with `builtin-slash-commands.test.ts`)
- `apps/vscode/src/sdk/SdkController.ts` (also references slash)

So the trusted/ordinary slash route has a REAL dedicated module and an incumbent test file. That
is the seam a trusted user-only slash expansion instrument would attach to — NOT yet wired for
skill exposure in this ACT.

### 3. The user-instruction / skill config service is real and named

`sdk/packages/core/src/extensions/config/` contains `user-instruction-service.ts` (exports
`UserInstructionConfigService` L44, `combineUserInstructionConfigServices` L218,
`createUserInstructionConfigService` L445) and `user-instruction-plugin.ts`, plus
`skill-invocation-mode.ts` and `skill-frontmatter-toggle.ts`.

### 4. A trusted user-only skill name appears ONLY in a test today

`grep -rn 'factory-retro' apps/vscode/src sdk/packages/core/src -l` returns exactly one file:
`sdk/packages/core/src/extensions/tools/__tests__/mps03-selective-repository-skill-adoption.test.ts`.

That means no PRODUCTION source path in the two searched roots names the trusted user-only skill:
the trusted-user-only route has no production seam identified by that name yet.

### 5. The model-facing catalogue was NOT found by the obvious names

`grep -rln 'skillCatalogue|availableSkills|listSkills' sdk/packages/core/src apps/vscode/src/sdk`
returned NO match (exit 1). The effective model-facing catalogue seam is therefore NOT located by
those identifiers; it must exist under a different symbol (most plausibly inside the skills
tool/description plumbing under `sdk/packages/core/src/extensions/tools/`), and this note does NOT
claim to know where.

### 6. Hub receiving composition — NOT LOCATED

No search this session identified the hub receiving-composition seam. It remains genuinely
unlocated; nothing is claimed about it.

## Honest status of the four remaining routes

| Route | Seam located? | Wired for skill exposure? |
| --- | --- | --- |
| Trusted user-only slash expansion | YES (`apps/vscode/src/sdk/slash-command-expansion.ts`) | NO |
| Ordinary slash pass-through (no double count) | Partly (same module family) | NO |
| Effective model-facing catalogue vs trusted discovery | NO (not found by those names) | NO |
| Hub receiving composition | NO | NO |

## Consequence (unchanged, and the reason for `windowComplete: false`)

No route-coverage authority exists while these routes are unwired, so the host-owned terminal cut
in `sdk-session-event-coordinator.ts`, `sdk-task-control-coordinator.ts` and the abnormal-row stamp
all pass `windowComplete: false`, publishing the honest `unavailable` section with NULL totals.
`I3.md` and `I2.md` remain deliberately unwritten.

## Exact next searches (not executed here)

1. Model-facing catalogue: grep `sdk/packages/core/src/extensions/tools/definitions.ts` and the
   skills tool description builder for the catalogue listing (do not guess a symbol name).
2. Hub composition: search `apps/vscode/src/sdk` for the hub/skill delivery composition that
   bypasses the ordinary tool dispatcher.
3. Trusted user-only: follow `slash-command-expansion.ts` to the expansion that admits a
   user-only skill, and confirm whether it dispatches the skills tool or inlines instructions.

---

## UPDATE (I4i) — the two previously UNLOCATED seams are now LOCATED

### A. Effective MODEL-FACING skill catalogue seam — LOCATED

`sdk/packages/core/src/extensions/tools/definitions.ts`:

- `createSkillsTool(...)` — the `skills` tool definition (comment at L1428, tool `name: "skills"`
  at L1447). Its description is the ACTUAL model-facing text.
- L1469: `const catalogue = formatSkillsCatalogue(executor.configuredSkills);`
- L1471: `` return `${baseDescription} Available skills: ${catalogue}.`; `` — this is the
  effective model-facing catalogue actually delivered to the model.
- L1483–1502: the `formatSkillsCatalogue` documentation — "Render the MODEL-facing discovery
  catalogue for the `skills` tool", with a compact per-skill description budget and an aggregate
  catalogue budget.
- L1739–1741: `if (enableSkills && executors.skills) tools.push(createSkillsTool(...))` — the tool
  (and therefore the catalogue) is registered only when a skills executor exists.

This is the seam for E01's "model-facing catalogue does not establish exposure" check: the
catalogue text is produced from `executor.configuredSkills`, i.e. from configuration metadata, and
is NOT an observation of a load or a handoff.

### B. HUB receiving composition — LOCATED

`sdk/packages/core/src/hub/server/hub-client-contributions.ts`:

- L317: the hub skills executor `const executor: SkillsExecutorWithMetadata = (async (skillName, args) => { ... })`
  — a SEPARATE skills executor from the ordinary extension route; it resolves from the hub
  snapshot records (`snapshot.records.skill`, L290) rather than the local config service.
- L345/L348: its OWN typed refusals — `Skill "…" is configured but disabled.` and
  `Skill "…" is available only through an explicit user invocation.`
- L350: `return formatSkillInvocation(selected.skill as SkillConfig, args);` — the delivered
  material.
- L367/L370: ambiguity (`Skill "…" is ambiguous…`) and not-found (`Skill "…" not found.`).
- L443: `if (command.kind === "skill" && options?.expandSkillCommands === false)` — a slash/
  expansion branch on the hub side too.
- Its real harness already exists: `sdk/packages/core/src/extensions/tools/__tests__/mps02c2-hub-identity-conservation.test.ts`,
  which imports from `../../../hub/server/hub-client-contributions` and states at L14 that it
  drives "the REAL hub receiving composition" (helpers `hub skills executor` at L118/L130).

So the hub route HAS a concrete, testable seam — and it is NOT wired to the skill-exposure feeds.

### C. Trusted user-only slash expansion — LOCATED (and it does NOT expand configured skills)

`apps/vscode/src/sdk/slash-command-expansion.ts`:

- L191–192: configured skills are NOT expanded into the prompt — "the SDK session registers the
  `skills` tool, whose description requires the model to…" (the expansion leaves the decision to
  the tool).
- L199–202: `ACT-CLINEMM-MPS-02: a USER-ONLY skill (disable-model-invocation: …)` and the branch
  `if (command.kind === "skill" && !command.id.startsWith("builtin:"))`.

So the trusted user-only route runs through this expansion, and the expansion's own comment
records that ordinary configured skills are NOT inlined by it — relevant to E03 (no double count).

## Revised route table

| Route | Seam located? | Wired for skill exposure? |
| --- | --- | --- |
| Trusted user-only slash expansion | YES — `apps/vscode/src/sdk/slash-command-expansion.ts` (L191–202) | NO |
| Ordinary slash pass-through (no double count) | YES — same module (configured skills are not expanded, L191–192) | NO |
| Effective model-facing catalogue vs trusted discovery | YES — `sdk/packages/core/src/extensions/tools/definitions.ts` `createSkillsTool` L1428–1502, L1469–1471 | NO |
| Hub receiving composition | YES — `sdk/packages/core/src/hub/server/hub-client-contributions.ts` L317–370, L443 | NO |

All four seams are now identified with file:line. NONE is instrumented yet, so the host still has
no route-coverage authority and the terminal cut continues to pass `windowComplete: false`
(honest `unavailable`, NULL totals). `I3.md` and `I2.md` remain deliberately unwritten.

## Exact next wiring (not executed here)

1. Hub: record attempt/load/refusal at the hub skills executor (L317–370) through the existing
   optional observer, keeping `formatSkillInvocation` bytes and all refusal strings unchanged.
2. Catalogue: prove (E01) that `formatSkillsCatalogue`/`Available skills:` never produces an
   exposure or a load event.
3. Trusted slash: record a DISCOVERY (not exposure) at `slash-command-expansion.ts` L199–202, and
   assert the ordinary pass-through does not double count the eventual `skills` tool call.
4. Only then can a real host completeness fact exist to flip `windowComplete` to `true`.
