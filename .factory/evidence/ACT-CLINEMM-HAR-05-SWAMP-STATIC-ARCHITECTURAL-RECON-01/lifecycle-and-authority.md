# Lifecycle and Authority — ACT-CLINEMM-HAR-05 (Swamp, static)

Mode: STATIC_ONLY / UPSTREAM_READ_ONLY / CLINEMM_EVIDENCE_ONLY. `RUNTIME_EXECUTION=NOT_EXECUTED`. References resolve in `source-index.json`. A `real` checkpointer/fence/claim is only as strong as the caller that injects it; the no-op defaults are noted explicitly.

## Map 1 — Workflow start / effect / settlement / interrupt / resume

Selected ordinary execution path: CLI `workflow_run` / `workflow_resume` -> `execution_service` (`DefaultStepExecutor`, `awaitsStartRecorded = true`) with a `RunCheckpointer` injected. Defaults when un-injected: `NO_RUN_CHECKPOINTS` (no-op), `OPEN_RUN_WRITE_FENCE` (open), `unclaimedRuns` (no-op) — SW-15.

| Stage | Authority (owner) | Persistence boundary | Source refs | Label |
| --- | --- | --- | --- | --- |
| Definition/input admission | workflow definition + run inputs (write-once) | run.onPlan definitionFingerprint; run.inputs | SW-19, SW-20 | DEFAULT_SELECTED |
| Start intent | step start record (content-addressed) | `StepStart` (job/step/startedAt digest) | SW-01 | DEFAULT_SELECTED |
| Journal/commit | `WorkflowRunCheckpointer.#appendRecord`/`#appendStarts` -> `appendToOpenUnitOfWork` | commit-log unit of work; journal map; `overlapsStarts` | SW-04, SW-05, SW-06 | DEFAULT_SELECTED (with journal) |
| Lock/guard/method dispatch | `DefaultStepExecutor`: vault pass then method, after `await ctx.startRecorded` | step lock; method effect | SW-10, SW-11, SW-09 | DEFAULT_SELECTED |
| Terminal record | `saveRun` (fence-checked) -> checkpoint; ending save commits at once | run record | SW-14, SW-04 | DEFAULT_SELECTED |
| Interrupt | `RunInterruption` abort; park; run write fence close | run.status interrupted; fence closed | SW-23, run_interruption (see source) | CONDITIONAL (serve) |
| Resume/recover | `workflow_recover` -> `assessRecoveryForRun`; claim (`claimForOperatorRecover`); reset unknown | run record save | SW-17, SW-18, SW-39 | DEFAULT_SELECTED (CLI operator) |

Ordering established by source (Key discriminator A):
1. `step_started` event -> `#savingStarts` resolves the pending start with `saveRunForEvent` and awaits the save before yielding (SW-13).
2. `DefaultStepExecutor` awaits `ctx.startRecorded` before a vault read (SW-10) and before the method body (SW-11). An executor that does not opt in gets the start awaited before it runs (SW-08); the selected executor does opt in (SW-09).
3. If the start could not commit, `#awaitStart` rejects `StepStartUnrecordedError` (SW-12); the step error catch rethrows it and the run stops (SW-16); `saveRun` reverts the unrecorded start and rethrows (SW-14).

Progress-checkpoint failures are different: `WorkflowRunCheckpointer.#start` catches commit errors and logs a warning — "the run goes on and its end commit tries again" (SW-07). Only a definitive start-commit failure rejects (`RunCheckpointer` contract, SW-03). So progress errors are logged (scope: run-progress durability), while start-commit failure aborts the run (scope: required recorded-start).

Rollback/reset: on a definitive start failure the unrecorded start is reverted (`revertUnrecordedStart`, SW-14/SW-16); nothing else is undone. No automatic retry of unknown external effects exists (see discriminator B).

## Map 2 — Verification producer / receipt / consumer (Swamp CI, H12)

| Boundary | Required question | Source-established answer | Refs |
| --- | --- | --- | --- |
| Source subject | bound to exact commit/tree or only a label? worktree isolation? | verify-build creates a fresh detached git worktree at `inputs.commit` and runs checks there; `branch` is a label input; the worktree step is a shell model_method | SW-31 |
| Gate selection | affected-check index authoritative/complete/conservative? | `affectedCommands` is computed by the generator from a static import graph and `git diff`, and is DISPLAYED but NOT checked/recomputed in CI (comment: "nothing here recomputes it") | SW-29, H12 |
| Evidence producer | actual exit/result per required check or aggregate booleans? machinery excluded? empty set / failed -> allPassed? | per-step status recorded (`steps[]`); machinery jobs {setup,detect-changes,cleanup} excluded; `failed = steps.length - succeeded - skipped` so unknown/running counts failed; `allPassed = failed===0 && sources.length===WORKFLOWS.length` | SW-25, SW-26 |
| Review path | structured verdict parsed and gating? semantic vs executed? | `check_review_verdict.ts` requires line-initial `VERDICT: pass`; missing/provider-error fails; a review step's status is the gate decision (its prose is input) | SW-32 |
| Source/config binding | which commits/trees/workflows/scripts/prompts hashed and verified? optional fields? mismatch fail vs warn? | `configIntegrity` hashes CLAUDE.md, AGENTS.md, prompts, 3 workflows, scripts (incl. the generator itself) and tree hash of `tools/swamp-eval`; CI checks each: present-and-mismatching = ERROR, ABSENT digest or file = WARNING | SW-29 |
| Trust and transport | who may produce/upload/fetch/assert; authenticity or only integrity/equality? | attestation fetched from `swamp-club.com/api/v1/admin/attestations?commit=<head_sha>`; validation is field equality (version, subject.commit == PR head, allPassed); no signature/authenticity observed; `generatedBy:'script'` | SW-28, SW-30 |
| Replay/freshness | bound to current PR HEAD? old/missing/invalid/config-mismatch classified? warning still permits merge? | commit must equal PR head (error); freshness>24h or missing/unparseable timestamp = WARNING (does not exit 1); config-mismatch = error, config-absent = warning | SW-28, SW-29, SW-30 |
| Merge authority | exact prerequisite/skip predicates; hold/same-repo; pinned-HEAD merge | `auto-merge` needs changes+3 reviews+validate-attestation; a review `success` OR (`skipped` && change-flag != true); same-repo head; no `hold` label; `gh pr merge --squash --match-head-commit HEAD_SHA`. Branch-protection/deployment config not inspected | SW-30 |

Producer/consumer note: errors>0 fails validation (exit 1); warnings>0 still PASS ("Validation Passed with Warnings"). So a receipt with an absent config digest/hash or stale freshness is accepted. This is a trust/integrity property, not cryptographic origin authentication.

## Worker-trust overlay (bounded, W2-D)

- Orchestrator holds all state; worker is pure compute; every side-effecting call is proxied back to the orchestrator (SW-35, DOCUMENTED).
- A explicitly-placed step is dispatched via the remote port; OUTSIDE a serving orchestrator a placed step FAILS with a clear error instead of running locally (SW-33 header comment); the dispatcher is a module-global, default null, set by serve at startup and cleared at shutdown (SW-34).
- `declaredWrites` pre-marks a dispatch write-bearing so a worker disconnect FAILS the run instead of re-dispatching (SW-33).
- `eligibleWorkers` excludes unverified/draining workers, BUT a direct `placement.target` (by name/instanceUuid) BYPASSES that filter (SW-36; design doc also says a step pinned by `target:` bypasses the scheduling filter).
- Input provenance labels authored vs data by byte equality with the authored default/static trigger literal; an externally supplied value byte-equal to the authored default is labeled authored (SW-24). Provenance is a label, not permission/taint enforcement.

Limits: the concrete DispatchService, method authorization, credential reference-vs-resolved-value boundary, and OS-level worker containment were not fully read; the design doc is not proof of runtime containment; a worker selection filter is not containment.

## Key discriminators (A–E) and fallback scopes

### A. Failure to record a start before an irreversible / credential-mediated effect (F07, H08)
- Static ordering (selected executor): recorded start -> vault read -> method. `DefaultStepExecutor.awaitsStartRecorded = true` (SW-09); vault pass awaits `startRecorded` (SW-10); method runs only after `await ctx.startRecorded` (SW-11). `#awaitStart` rejects `StepStartUnrecordedError` on definitive start failure (SW-12); the run stops (SW-14/SW-16).
- What prevents effects: the pending start promise that `#savingStarts` resolves with the save (SW-13) and the `saveRun` rethrow (SW-14). Fallbacks: `NO_RUN_CHECKPOINTS` no-op (SW-15); `outcome === "no-unit"` records no journal entry (SW-05). Bypass scope: the guarantee holds for the selected executor with a real journal/commit checkpointer; not proven for every alternative executor or a no-unit/un-injected configuration.
- Future witness (not executed): reject the start-record commit at the selected production boundary; assert step dispatch count and effect count remain zero. RED = any method/effect dispatched after definitive start-record failure, or a start falsely certified durable.

### B. Unknown effect after interruption (F09/F02, H03/H08)
- Interruption leaves unknown steps `unknown` (SW-17). `assessRecoveryForRun`: guarded unknown steps (step.guard present) count guarded; unguarded count unguarded; `canAutoRecover = !fingerprintMismatch && unguardedSteps.length === 0`. `workflow_recover` refuses unguarded unknown unless `--acknowledge-unknown` (operator risk acceptance, SW-18). No automatic retry of an unknown effect exists; retry selection refuses non-terminal runs and rejected approvals (SW-40).
- A guard marks a step "guarded" by its PRESENCE, not by evaluating whether work is already complete or safe; the operator's `--acknowledge-unknown` is the only affirmative decision, and it is not proof the effect is safe.
- Future witness (not executed): unknown start + no conclusive evidence of external effect; assert no unguarded duplicate effect and no manufactured completion. RED = an unguarded duplicate effect or a completion produced with no authorized resolution.

### C. Old owner in-flight save vs successor claim / changed definition-input (F04/F03, H04/H08)
- Fence: `RunWriteFence` (SW-22); `ServeRunWriteFence` marks closed/takenOver and waits up to 2s for in-flight saves (SW-23); a save whose write had already begun still lands. `saveRun` skips when the fence is closed (SW-14). Default `OPEN_RUN_WRITE_FENCE` is a no-op (SW-15).
- Revalidation on resume: definition fingerprint mismatch refuses recovery (SW-17); changed inputs refused by write-once guard (SW-20); legacy run without definitionFingerprint refused (SW-17). A stale owner's record is rejected only at the run-record write boundary if the fence is closed and the write had not begun; a fence is NOT containment of an in-flight external effect.
- Future witness (not executed): old owner challenges the write boundary after takeover; assert a stale commit cannot write successor-visible state. Separately: altered frozen input/definition tries to resume; assert refusal without explicit re-admission. RED = stale owner commits successor-visible state, or altered admitted value/definition initiates work without authorized re-admission.

### D. Source-consistent but non-vacuity/authority-defective attestation (F10, H12)
- Hard errors: unknown version; `subject.commit != PR head_sha`; `gate.allPassed != true` (SW-28). Non-vacuity: `allPassed = failed===0 && sources.length===WORKFLOWS.length`; `failed = steps.length - succeeded - skipped` so unknown/running counts failed; machinery jobs excluded (SW-25/SW-26); `matchRunsToWorkflows` requires exactly one run per workflow by name (SW-27).
- Soft (warning-only) decisions: missing config digest or file at commit (SW-29); freshness>24h or missing timestamp (SW-28). `affectedCommands` is displayed not verified (SW-29/H12). Validation passes with warnings (SW-30).
- Precise static predicate: an attestation.json with `subject.commit == head`, `gate.allPassed == true`, `version == 1`, and OMITTED configIntegrity fields would pass validation (errors==0; warnings>0 -> still PASS). That is a static non-vacuity/authority-defective candidate: allPassed is asserted by a script over recorded run status; the consumer checks equality, not that required executed checks actually produced the counts.
- Future witness (not executed): feed a malformed/stale/wrong-subject/falsely-asserted gate receipt into the real qualification consumer (offline, future ACT). RED = required execution or source identity can be missing while qualified success is granted. Distinguish authorized semantic attestation from executable qualification; no synthetic-as-live or host receipt forgery.

### E. Data-origin confusion or unsafe remote fallback (F08/F06, H06/H10)
- Origin confusion candidate: input provenance labels a value authored by byte equality with the authored default/static trigger literal (SW-24); an external value identical to the authored default is labeled authored. Provenance is a classification, NOT permission; no code read where authored-vs-data alone authorizes an effect was found (scope: provenance label only).
- Remote fallback: OUTSIDE a serving orchestrator a placed step FAILS instead of running locally (SW-33 comment); dispatcher default null (SW-34). A target-pinned placement bypasses the unverified/draining worker filter (SW-36); `declaredWrites` forces fail-instead-of-redispatch (SW-33).
- Future witness (not executed): externally supplied value identical to authored default, or a placed-but-unavailable worker. RED = provenance/authority promotion solely by byte equality where it authorizes effect, or unapproved local dispatch after a remote placement failure. Source does not show local fallback for a placed step; this is a candidate boundary worth a future witness, not a claim of exploit.
