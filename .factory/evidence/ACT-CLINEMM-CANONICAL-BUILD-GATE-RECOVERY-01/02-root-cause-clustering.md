# BGR-01 — W2 root-cause clustering of the canonical gate diagnostics

REFERENCE_SUBJECT=cdf0bb867e1c5e70eaaa4bf1be9de44e82eb7545
CANONICAL_GATE=bun run vscode:prepublish   (cwd=apps/vscode)
OBSERVED_DIAGNOSTICS=29   (host typecheck stage: bunx tsc --noEmit)
SOURCE_OF_RAW_DIAGNOSTICS=.factory/evidence/ACT-CLINEMM-CANONICAL-BUILD-GATE-RECOVERY-01/01-canonical-gate-reproduction.log

## The finding that reframes the workstream

The 29 diagnostics are NOT 29 independent source defects. They are ONE
environmental defect — a STALE COMPILED SDK `dist/` — observed through 29
type-resolution failures.

Decisive executable evidence:

| Step | Command | Result |
| --- | --- | --- |
| 1 | `bun run vscode:prepublish` (cwd=apps/vscode) | GATE_EXIT=2, 29 `error TS` diagnostics |
| 2 | `bun run build:sdk` (repo root) | BUILD_SDK_EXIT=0 |
| 3 | `bunx tsc --noEmit` (cwd=apps/vscode), after step 2 | TSC_EXIT=0, **0 diagnostics** |

Step 3 re-ran the SAME host-typecheck stage of the SAME canonical gate,
with the SAME sources, after the canonical SDK build step. The count went
29 -> 0. No source file was edited between step 1 and step 3.

This is exactly the build ordering the repository's own operations contract
requires: "SDK packages resolve each other through compiled `dist/` ... You
MUST run `bun run build:sdk` after changing SDK dependencies/source before
running the CLI or SDK tests" (`.agents/skills/clinemm-repo-operations/references/operations.md`).

The canonical gate producer itself encodes this ordering: `run_canonical_build()`
in `scripts/build_dogfood_vsix_lib.py` runs `bun install --frozen-lockfile`,
then `bun run build:sdk`, and only THEN `bun run vscode:prepublish`.
The reproduction in W1 omitted the `build:sdk` step, which is why the gate
appeared to fail.

## Root-cause clusters

Each diagnostic is assigned to the symbol whose absence produced it.

| # | Root cause | Missing symbol | Occurrences | Where the symbol actually lives (source of truth) |
| --- | --- | --- | --- | --- |
| R1 | Stale `@cline/shared` `dist/` barrel | `ExecutionStagnationDecisionSnapshot` (+ `...Availability`, `...Input`, `buildExecutionStagnationDecisionSnapshot`) | 15 | `sdk/packages/shared/src/agents/execution-stagnation-decision-snapshot.ts` (declared L94/L237/L265), re-exported by `sdk/packages/shared/src/agents/index.ts` L188-192 |
| R2 | Stale `@cline/shared` `dist/` trace surface | `ModelBehaviorTraceSink.onLogicalAdmission` / `ModelBehaviorTraceEvent` `"logical_admission"` | 7 | `sdk/packages/shared/src/runtime/model-behavior-trace.ts` L2683 (`onLogicalAdmission?: (observation: ModelBehaviorTraceObservation) => void`) |
| R3 | Stale `@cline/shared` `dist/` provenance surface | `validateInstructionProvenanceCarrier` | 2 | `sdk/packages/shared/src/runtime/instruction-provenance.ts` L390 |
| R4 | Stale `@cline/agents` `dist/` runtime surface | `AgentRuntime.executionStagnationDecisionSnapshot` | 1 | `sdk/packages/agents/src/agent-runtime.ts` L3207 |
| R5 | Stale `@cline/core` `dist/` host surface | `ClineCore.getActiveRuntimeDecisionSnapshot` | 1 | `sdk/packages/core/src/ClineCore.ts` L745 |
| R6 | Downstream of R1/R4 (cascade, not independent) | `ExecutionStagnationDecisionRecordKind` missing `"recovery_charge"`; `ExecutionStagnationDecisionRecord.recoveryAttemptRef`; 2x implicit-`any` `record` params | 4 | `sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts` L76-81 (`"recovery_charge"` IS a member of `ExecutionStagnationDecisionRecordKind`), L329 (`readonly recoveryAttemptRef?: string` IS a member of `ExecutionStagnationDecisionRecord`) |

TOTAL = 15 + 7 + 2 + 1 + 1 + 4 = 29

### The R6 cluster is a decisive discriminator

R6's four diagnostics are NOT independent defects. Each one is a *false
negative produced by the stale type surface*:

- `TS2367` at dec01c3.test.ts:559 compares a record kind against
  `"recovery_charge"`. `"recovery_charge"` IS a member of
  `ExecutionStagnationDecisionRecordKind` in
  `sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts:81`.
  The compiler reported "no overlap" only because it was reading a STALE
  `dist/` copy of that union.
- `TS2339` at dec01c3.test.ts:562 reads `record.recoveryAttemptRef`.
  `recoveryAttemptRef` IS declared on `ExecutionStagnationDecisionRecord`
  at `execution-stagnation-decision-history.ts:329`. Same cause.
- The two `TS7006` implicit-`any` diagnostics are the classic downstream
  effect of a property not resolving: the callback parameter's contextual
  type was lost, so the parameter degraded to implicit `any`.

A repair that "fixed" R6 by editing the test files (adding an explicit
`any`, deleting the comparison, or asserting the union member is absent)
would have destroyed a correct production contract to silence a stale
build artifact. R6 must be repaired by REBUILDING, not by editing.

## Why the source is correct and the artifact is stale

The type declarations were added to source on 2026-12-12 04:40
(`sdk/packages/shared/src/agents/execution-stagnation-decision-snapshot.ts`,
mtime), while `sdk/packages/shared/dist/index.d.ts` was compiled on
2026-12-09 22:00 — three days EARLIER. The compiled artifact predates the
source it was supposed to represent.

Note on measurement method: `sdk/packages/shared/dist/index.d.ts` does not
literally contain the string `ExecutionStagnationDecisionSnapshot` even
after a correct rebuild, because it re-exports the agents barrel with
`export * from "./agents"` (dist/index.d.ts L2) and `export *` does not
repeat the member names in the barrel's own text. The symbol IS present in
`sdk/packages/shared/dist/agents/index.d.ts` L10-11 (verified by direct
grep) — that is the correct place to measure it. An earlier literal grep of
the outer barrel produced a misleading 0 and was discarded as a
measurement artifact, not a finding.

## Scope consequence

No source defect was identified. The repair is a BUILD-ORDERING
correction, not a code change. Consequences:

- W3 ("repair the real build blockers without weakening compiler
  settings") has NO source defect to repair. The blocker is procedural:
  the canonical gate must be executed with its `bun run build:sdk`
  prerequisite, exactly as the repository's canonical producer
  (`run_canonical_build`) and its operations contract both specify.
- No `@ts-ignore`, no `ts-expect-error`, no new cast, no relaxed
  compiler setting, and no tsconfig exclusion is warranted or made.
- The prior review's "132 new confirmed P0 defects" figure is NOT
  reproducible against the canonical gate and is not a canonical-gate
  blocker; the canonical gate's own host-typecheck stage reported 29.
  The "103 Core diagnostics" figure comes from a different producer
  (sdk/packages/core), outside the canonical gate.

## Evidence index

| Artifact | Path |
| --- | --- |
| Raw canonical gate output (29 diagnostics, GATE_EXIT=2) | `.factory/evidence/ACT-CLINEMM-CANONICAL-BUILD-GATE-RECOVERY-01/01-canonical-gate-reproduction.log` |
| Post-`build:sdk` host typecheck (0 diagnostics, TSC_EXIT=0) | `.factory/evidence/ACT-CLINEMM-CANONICAL-BUILD-GATE-RECOVERY-01/03-host-typecheck-after-sdk-build.log` |
| This clustering | `.factory/evidence/ACT-CLINEMM-CANONICAL-BUILD-GATE-RECOVERY-01/02-root-cause-clustering.md` |
