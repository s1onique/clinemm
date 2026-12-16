/**
 * ACT-CLINEMM-ELM-ARCHITECTURE01 / E0–E4 — Package-internal barrel.
 *
 *   @cline/agents
 *   └─ runtime/state/
 *      ├─ execution-state.ts   (canonical AgentRuntimeExecutionState)
 *      └─ task-state/
 *         ├─ model.ts          (canonical TaskModel — E1)
 *         ├─ msg.ts            (closed TaskMsg algebra — E2)
 *         ├─ update.ts         (pure taskUpdate — E3)
 *         ├─ selectors.ts      (pure projections — E4)
 *         ├─ invariants.ts     (pure invariant library — Phase 10)
 *         └─ index.ts          (this file)
 *
 * SCOPE
 * -----
 * The Elm-Architecture task-state shadow lives next to `execution-state.ts`
 * because it is *general runtime/state* — NOT specific to recovery
 * (recovery lives in `runtime/recovery/`). Mirrors the existing
 * `runtime/state/index.ts` ownership convention.
 *
 * The exports are INTENTIONALLY package-internal. The TaskModel,
 * TaskMsg, projections, and divergences stay inside
 * `@cline/agents`. The host (VSCode) reaches this module via the
 * shadow adapter only; webview cutover is deferred to E7.
 *
 * ACT-CLINEMM-E9-DORMANT-EFFECT-ALGEBRA-RETIREMENT-01 removed the
 * non-executing `TaskEffect` algebra (`effects.ts`), its `false`
 * execution flag, the `NO_EFFECTS` sentinel and the
 * `shadowOnlyEffect()` helper. `taskUpdate` returns a `TaskModel`;
 * there is no effect channel to execute or to discard.
 */

export type { TaskInvariantViolation } from "./invariants";
export { assertInvariants, checkTaskInvariants } from "./invariants";
export type {
	TaskActivityState,
	TaskFailureClass,
	TaskIdentityState,
	TaskLifecycleState,
	TaskModel,
	TaskRecoveryProjection,
	TaskTelemetryState,
} from "./model";
export { initialTaskModel, isSameTaskModel } from "./model";
export type { TaskMsg, TaskRecoveryMsgProjection } from "./msg";
export { isTaskMsg, taskMsgType } from "./msg";
export type {
	ShadowTurnPhase,
	ShadowTurnRecord,
	TaskControlsProjection,
	TaskTelemetryProjection,
} from "./selectors";
export {
	canCancel,
	canStartNewTask,
	canSubmitFollowup,
	projectControls,
	projectElapsedMs,
	projectHostTurnState,
	projectTelemetry,
	projectThinking,
	projectTurnState,
	projectTurnStateRecord,
} from "./selectors";
export type { TaskShadowObservation } from "./shadow-adapter";
export { adaptRuntimeEvent, TaskStateShadow } from "./shadow-adapter";
export { taskUpdate } from "./update";
