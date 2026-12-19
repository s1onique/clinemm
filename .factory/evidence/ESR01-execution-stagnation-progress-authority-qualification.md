# ACT-CLINEMM-ESR-01 — Execution Stagnation Progress Authority Qualification

Date: 2026-12-20 · Repository: s1onique/clinemm · Branch: `main`
Track: ESR / runtime liveness. No TWL change, no default change, no production
source edit.

**Classification of every witness result below: `SYNTHETIC_REAL`, never LIVE.**
Real `AgentRuntime` (@cline/agents), real stagnation accounting, real bounded
decision history, real observation channels, real production policy shape
(threshold 5 / episode allowance 2 / run ceiling 4) and real terminal
authority `decideExecutionStagnationTermination`; the model transport and tool
handlers are scripted.

## Identity

- `ENTRY_HEAD` = `81ae34a5fa95969a41da6ac9e964c4661ab7ac33`
- `ENTRY_TREE` = `cc6729225b3e6a616848c4404702953d84d2bc51`
- `SUBJECT_HEAD` = `e21343e4c2a764eba9b3f310850ff5104bd81148`
- `SUBJECT_TREE` = `6c0c8c99af0f0552afbc59347e5e2e5f5d8a8748`
- `FINAL_HEAD` = the evidence-only commit that adds this manifest
  (code subject is `SUBJECT_HEAD`; no production file differs from `ENTRY_HEAD`).
- Protected stash preserved: `stash@{0}` `SEP01-baseline-vscode`.
- No active Git operation; no push, release, install or production operation.

## Incident artifact custody

- Path: `~/Downloads/clinemm-incident-manual-incident-mxv0hzu6-1-9il6tt.zip`
- Bytes: `61324`
- SHA-256: `f062c75ae61e72843da73df9fdd0a94d9e3cfce22003b3df2e928a9145876b66`
- Extracted under `/tmp/esr01-incident` only; not committed as a fixture.
- Incident build: extension `4.1.26-01e2a4f9b`, source HEAD
  `01e2a4f9b7e86e9cea634406b20ad62eb491a8d0` (ancestor of `ENTRY_HEAD`,
  59 commits behind), task/session `1797720563255_181jr` epoch 22, run
  `run_tizzRWiG`.
- Stagnation source correspondence: `git diff --quiet
  01e2a4f9b7e86e9cea634406b20ad62eb491a8d0 HEAD -- sdk/packages/shared/src/agents/execution-stagnation.ts
  sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts
  sdk/packages/shared/src/agents/execution-stagnation-decision-snapshot.ts
  sdk/packages/agents/src/agent-runtime.ts` exits `0` (empty diff). The witness
  exercises the SAME stagnation source the incident ran.

## Production seam

- Admission / fold / decision authority:
  `sdk/packages/shared/src/agents/execution-stagnation.ts`
  (`decideExecutionStagnation`, `decideExecutionStagnationTermination`,
  `isCorrectiveInstructionAvailable`, `resolveRunWideRecoveryAuthorityRetired`,
  `applyExecutionStagnationDecision`,
  `MAX_RECONNAISSANCE_CONTINUATION_ROUNDS` = `(4+1)*5*6` = 150).
- Runtime route: `sdk/packages/agents/src/agent-runtime.ts`
  (`round_observation` → `progress_acceptance` → `recovery_evaluation` →
  `recovery_charge` → `recovery_injection` → `recovery_delivery` →
  `terminal_evaluation` → `terminal_application`; abort-request and
  run-termination observation channels).
- Decision evidence: `sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts`,
  `execution-stagnation-decision-snapshot.ts`.
- Qualified composition producer: `sdk/packages/core/src/runtime/host/local-runtime-host.ts`
  via `establishTaskGlobalInferenceAuthority` (the witness constructs the same
  qualified boundary); production policy installation:
  `apps/vscode/src/sdk/cline-session-factory.ts`.

## W1 witnesses (committed, GREEN)

File: `sdk/packages/agents/src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts`
SHA-256: `39893acd466bd2a3bcf998ff76500044542eecf0f848a95bbce00ed8d2b07ae3`

Command: `cd sdk/packages/agents && bunx vitest run src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts`
Result: `12 passed (12)`, exit `0`, 101 ms test time (1.8–2.4 s wall).
Warm-up is legitimate: three real cycles of `5 inspected → charge → edit
(episode discharge) → 1 inspected → edit (streak reset)` arrive at the
incident's iteration-59-equivalent state with run=3, episode=0, streak=0; no
counter is injected.

| ID | Observed on current HEAD (`81ae34a5f`) |
| --- | --- |
| Q01 | Incident tail reproduced: 15 inspected rounds, evaluation reasons `below_threshold×4, available, below_threshold×4, available, below_threshold×4, episode_allowance_exhausted`; charges at tail rounds 5 and 10 with episode `0→1→2`, run `3→4→5`, attempt `1,2`, streak `5→0`; each charge is one sequence after its `available` evaluation and joins to the inspected round; abort payload `abortOrigin=runtime_controlled_stop`, `stopAuthority=terminal_authority`, `stopReason=execution_stagnation_recovery_exhausted`, `stagnationTerminalEvaluation=recovery_exhausted`, `stagnationCurrentlyExhaustedBy=episode_allowance`, `stagnationExhaustionPredicatePrecedence=episode_allowance_first`, `stagnationLastRecoveryAttempt=2`, `stagnationAuthorizedInterventionReachable=false`. Matches incident seq 165–195 modulo the observer-boundary diagnostic record (ROBC-01 probe disarmed in witness) and iteration offset. |
| Q02 | Qualified finite task-global composition ADMITS recovery at run=4 (`evaluationReason=available`, charge run `4→5`, episode `1→2`); terminal observation resolves `containment=QUALIFIED_COMPOSITION`. Legacy composition REFUSES at run=4 (`run_ceiling_exhausted`, 4 charges total, max run counter 4, run stops at tail round 10). |
| Q03 | `isCorrectiveInstructionAvailable`: `(1,3)=true`, `(1,4)=false` legacy / `true` qualified, `(2,·)=false` in both compositions, `(3,5)=false`. At episode=2 AND run=4 (both predicates true) migrated reports `episode_allowance_exhausted`, legacy reports `both_exhausted`; reported limit is `episode_allowance` with `episode_allowance_first` in both. |
| Q04 | Accepted progress discharges only the episode allowance (`transition=episode_reset`, episode `1→0`) and the streak (`transition=streak_reset`, `1→0`); run counter preserved by value on every round; no round inflates either budget; every inspected round advances the streak by exactly 1; budgets move only at `recovery_charge` (+1 each); total run growth (5) == number of charges. |
| Q05 | 5 charges = 5 injections (`chargeSeq` join, `observedInstructionDigest == instructionDigest`, `outcome=injected`) = 5 unique `recoveryAttemptRef` deliveries across 39 carrier requests (no duplicate delivery credit); exactly one `terminal_evaluation` and one `terminal_application` (`terminalEvaluationSeq` join, `terminalOutcome=applied`), application is the last record, no charge after terminal evaluation, one abort request and one run termination. |
| Q06 | With 20 extra scripted rounds available, the run stops at tail round 15; `dispatched=consumed=39`; max episode charge 2; no auto-resume, no repeated application. |
| Q07 | Trusted `read_files` repeating identity behaves like inspection (streak 1..5, one charge, restart at 1). Trusted novel identity is a BOUNDED grace of exactly 150 rounds (`MAX_RECONNAISSANCE_CONTINUATION_ROUNDS`), preserves streak=1 (never accepted progress, `productivity=inspected`), then streak advances 2,3,4,5 → one bounded charge. Same envelope from untrusted name `read_source_file` grants no identity (`preserved=0`). |
| Q08 | Abort-request channel retains `abortOrigin/stopAuthority/stopReason/stagnationTerminalOutcome=requested`; run-termination channel retains `status=aborted`, `stopReason=execution_stagnation_recovery_exhausted`, `stagnationTerminalEvaluation=recovery_exhausted`, `stagnationTerminalOutcome=applied`, evaluation sequence join and the actual `stagnationTerminalApplication` record. The host phase writer `session-event-turn-complete-interrupted-resumable` is not exercised here (apps/vscode boundary; unqualified by this fixture). |

## Contract adjudication

- **Budget contract and precedence.** Under the qualified finite task-global
  composition (`resolveRunWideRecoveryAuthorityRetired(containment) === true`)
  the run-wide recovery counter is OBSERVATIONAL: admission is bounded by the
  episode allowance only, and the evaluation reason is forced to
  `episode_allowance_exhausted`. The witness proves both halves causally:
  `available` at run 4 / episode 1 and `episode_allowance_exhausted` at run 5 /
  episode 2 are produced ONLY under the qualified composition; the legacy
  composition refuses at run 4 (`run_ceiling_exhausted`) and never charges
  `4→5`. The incident's own trace (`available` with run=4, `episode_allowance`
  reported with run=5) proves the qualified composition was in force in the
  incident. **`5 > 4` is therefore not a hard-cap violation; it is the
  intentional migrated policy.** The residual W0 naming risk is documentary:
  the field name `stagnationMaxTotalRecoveryInstructions` reads like a hard
  bound while under the qualified composition it is observational. No code
  change is made (a rename would change an exported diagnostic vocabulary
  without a proven correctness defect).
- **Productivity contract.** Production classifies by tool-call kind
  (`edited` / `executed` / `awaiting` vs `inspected` / `idle` / `failed`) and
  by a trusted, bounded observation-identity novelty grace. It cannot observe
  semantic usefulness. The incident archive has no tool payloads, outputs or
  reasoning, so usefulness of the 15 inspected rounds is
  **`CAPTURE_INSUFFICIENT`** (not a classification defect: no attributable
  genuinely-useful progress is shown to be misclassified, and 15 inspected
  rounds so classified IS the intended contract).
- **Repair / necessity.** No defect reproduced ⇒ **no behaviour change, no
  default change, no authority change**. The witness file is the only code
  artifact added.

## Conservation

- No extra charge when prohibited (legacy run stayed at run counter 4; episode
  cap never exceeded; no charge after terminal evaluation).
- No loss or duplication of attributable deliveries (5 unique attempt refs; 39
  carrier requests, 5 delivery credits).
- No continuation or auto-resume after the terminal decision (20 extra scripted
  rounds never dispatched; application record is last).
- No new authority or execution permission; no TWL or dogfood default change.
- True stagnation still terminates in bounded fashion; cancellation, completion
  and resumable semantics untouched (no production source modified).

## Executable gates (exact commands, exits)

| Gate | Command | Exit | Result |
| --- | --- | --- | --- |
| W1 witness | `cd sdk/packages/agents && bunx vitest run src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts` | 0 | 12 passed (12) |
| Related stagnation suites | `cd sdk/packages/agents && bunx vitest run src/agent-runtime.stagnation-policy-migration.spm01.test.ts src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts src/agent-runtime.execution-stagnation-recovery01.test.ts` | 0 | all passed |
| Related suite (pre-existing failure) | `… src/agent-runtime.stagnation-authority-semantics01.test.ts` | 1 | 1 pre-existing failure (builder source-string assertion `if (operatorResourceLimits)`); no production source changed by this ACT, so independent of this change |
| Agents package typecheck | `cd sdk/packages/agents && bun tsc -p tsconfig.dev.json --noEmit` | 0 | clean |
| Biome check (new file) | `bunx --bun @biomejs/biome check --diagnostic-level=error <witness file>` | 0 | clean after one format pass |
| Repository hygiene | `bun run verify:repository-hygiene` | 0 | `repository-root hygiene gate PASS: 21603 tracked paths, 0 ephemeral root fixtures` |
| Extension typecheck | `cd apps/vscode && bun run check-types` | 0 | protos + `tsc --noEmit` + compat + webview all clean (45.5 s) |

## Residuals and exact reopen conditions

- **Productivity / semantic usefulness** — `CAPTURE_INSUFFICIENT`. Reopen only
  with an archive carrying tool payloads/outputs (or an explicit host-trusted
  progress signal) showing a specific genuinely-useful progress round
  classified `inspected` under the intended contract.
- **Host phase writer** — the `session-event-turn-complete-interrupted-resumable`
  publication is not exercised by this runtime fixture; qualify it at the
  `apps/vscode` boundary if required.
- **Diagnostic naming** — `stagnationMaxTotalRecoveryInstructions` reports an
  observational value under the qualified composition. Documentation/rename is
  a separate bounded change, not a correctness repair.
- **Incident history gap** — the exported stagnation history contains seq
  131–194 only (64 records) against 194 retained; seq 1–130 were NOT
  reconstructed.
- `VSIX_ARTIFACT_IDENTITY=NOT_BUILT`; `LIVE_QUALIFICATION=PENDING_OPERATOR`.
