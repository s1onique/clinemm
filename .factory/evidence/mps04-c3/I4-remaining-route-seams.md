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
