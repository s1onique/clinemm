/**
 * ACT-CLINEMM-ELM-ARCHITECTURE01 / E3 — Pure `taskUpdate`.
 *
 * The Elm Architecture's single transition function. Takes the current
 * `TaskModel` and a `TaskMsg`, returns the next `TaskModel`.
 *
 * ## Purity contract (ELM02)
 *
 * `taskUpdate` performs:
 *   - **no** `Date.now()` reads — time enters via `msg.at`
 *   - **no** filesystem / network / child-process
 *   - **no** callback invocation
 *   - **no** singleton / global reads
 *   - **no** mutation of `model` (purely `readonly` inputs and
 *     structural copy-out)
 *
 * Determinism (I14): identical `(model, msg)` pairs always produce
 * deeply-equal results. Verified by `task-state.update.test.ts`.
 *
 * ## Transition policy matrix (CORRECTION01, R3)
 *
 * Activity messages (`model_stream_started`, `tool_started`,
 * `approval_requested`) obey one explicit policy. The matrix is
 * the contract; downstream tests and invariants enforce it.
 *
 * ```text
 *                 model_stream_started  tool_started  approval_requested
 *   idle          promote->running      promote->run  promote->running
 *   running       VALID                 VALID          VALID
 *   resumable     IGNORED_STALE         IGNORED_STALE  IGNORED_STALE
 *   completed     IGNORED_STALE         IGNORED_STALE  IGNORED_STALE
 *   failed        IGNORED_STALE         IGNORED_STALE  IGNORED_STALE
 *   cancelled     IGNORED_STALE         IGNORED_STALE  IGNORED_STALE
 * ```
 *
 * The `IGNORED_STALE` policy prevents late async events belonging to
 * a stopped epoch from reactivating the shadow. This is the rule I01
 * ("terminal_no_activity") and I02 ("active_not_idle") enforce, but
 * the policy applies to `resumable` as well: a `resumable` lifecycle
 * is treated as "stopped epoch" for activity purposes. The only way
 * to leave `resumable` for `running` is the explicit
 * `same_task_continued` message, which itself clears activity.
 *
 * ## Tool representation (CORRECTION01, R1)
 *
 * `TaskActivityState.tooling` is replaced by
 * `TaskActivityState.activeToolCallIds: readonly string[]`. The
 * projection `tooling` is `activeToolCallIds.length > 0`.
 *
 * `tool_started(id)` adds the ID if unseen, increments the cumulative
 * `toolCalls` counter only on a previously-unseen ID. `tool_finished(id)`
 * removes only the matching ID. This prevents the false-idle bug
 * observed when one of N parallel tools finishes while siblings remain
 * in flight.
 *
 * ## Transition classification
 *
 * There is no effect channel: the reducer returns state and nothing
 * else (ACT-CLINEMM-E9-DORMANT-EFFECT-ALGEBRA-RETIREMENT-01 retired
 * the non-executing `TaskEffect` algebra). Every branch therefore
 * falls into one of the following classes:
 *
 *   - `VALID`              — the canonical transition is applied.
 *   - `IDEMPOTENT`         — the message is a no-op in this state.
 *   - `IGNORED_STALE`      — the message refers to a previous epoch
 *                            (e.g. tool_finished after task_completed).
 *   - `INVARIANT_VIOLATION`— an impossible sequence was observed;
 *                            the model is left unchanged and the
 *                            divergence record will surface this.
 *
 * The reducer never throws on real-world asynchronous reorderings.
 * The shadow mode tolerates drift so production can continue.
 */

import type { TaskFailureClass, TaskModel } from "./model";
import { isTaskMsg, type TaskMsg } from "./msg";

/**
 * Pure transition. `model` is never mutated; the returned `TaskModel`
 * is a fresh object.
 */
export function taskUpdate(model: TaskModel, msg: TaskMsg): TaskModel {
	if (!isTaskMsg(msg)) {
		return model;
	}
	switch (msg.type) {
		case "task_requested":
			return updateTaskRequested(model, msg);
		case "session_started":
			return updateSessionStarted(model, msg);
		case "task_reset":
			return updateTaskReset(model, msg);
		case "model_stream_started":
			return updateModelStreamStarted(model, msg);
		case "model_stream_finished":
			return updateModelStreamFinished(model, msg);
		case "tool_started":
			return updateToolStarted(model, msg);
		case "tool_finished":
			return updateToolFinished(model, msg);
		case "approval_requested":
			return updateApprovalRequested(model, msg);
		case "approval_resolved":
			return updateApprovalResolved(model, msg);
		case "recovery_changed":
			return updateRecoveryChanged(model, msg);
		case "task_completed":
			return updateTaskCompleted(model, msg);
		case "task_failed":
			return updateTaskFailed(model, msg);
		case "task_became_resumable":
			return updateTaskBecameResumable(model, msg);
		case "task_cancelled":
			return updateTaskCancelled(model, msg);
		case "same_task_continued":
			return updateSameTaskContinued(model, msg);
		default: {
			// Exhaustiveness guard. The compiler will error here if a
			// new variant is added without a case.
			const exhaustive: never = msg;
			void exhaustive;
			return model;
		}
	}
}

// =========================================================================
// Identity / session transitions
// =========================================================================

function updateTaskRequested(
	model: TaskModel,
	msg: {
		readonly type: "task_requested";
		readonly taskId: string;
		readonly at: number;
	},
): TaskModel {
	// A new task identity resets the epoch (I09) and clears activity.
	return {
		...model,
		identity: {
			taskId: msg.taskId,
			startedAt: msg.at,
			endedAt: undefined,
		},
		lifecycle: { kind: "running" },
		activity: {
			modelStreaming: false,
			activeToolCallIds: [],
			awaitingApproval: false,
		},
		telemetry: {
			toolCalls: 0,
			recoveryBudgetFailures: 0,
		},
	};
}

function updateSessionStarted(
	model: TaskModel,
	msg: {
		readonly type: "session_started";
		readonly sessionId: string;
		readonly at: number;
	},
): TaskModel {
	return {
		...model,
		identity: {
			...model.identity,
			sessionId: msg.sessionId,
			startedAt: model.identity.startedAt ?? msg.at,
		},
	};
}

function updateTaskReset(
	_model: TaskModel,
	_msg: { readonly type: "task_reset"; readonly at: number },
): TaskModel {
	void _model;
	void _msg;
	return {
		identity: {},
		lifecycle: { kind: "idle" },
		activity: {
			modelStreaming: false,
			activeToolCallIds: [],
			awaitingApproval: false,
		},
		recovery: { state: "idle", episodeFailures: 0, circuitNoticeCount: 0 },
		telemetry: { toolCalls: 0, recoveryBudgetFailures: 0 },
	};
}

// =========================================================================
// Activity transitions (CORRECTION01: stale-event policy applies to all
// activity messages uniformly; tool calls are tracked by ID, not boolean)
// =========================================================================

function updateModelStreamStarted(
	model: TaskModel,
	_msg: { readonly type: "model_stream_started"; readonly at: number },
): TaskModel {
	void _msg;
	// CORRECTION01 R3: same stale-event policy as `updateToolStarted`.
	// A stray stream start belonging to a stopped epoch must not
	// reactivate the shadow. `resumable` is treated as stopped epoch.
	if (isStale(model.lifecycle)) {
		return model;
	}
	return {
		...model,
		identity: { ...model.identity, endedAt: undefined },
		lifecycle: promoteToRunning(model.lifecycle),
		activity: { ...model.activity, modelStreaming: true },
	};
}

function updateModelStreamFinished(
	model: TaskModel,
	_msg: { readonly type: "model_stream_finished"; readonly at: number },
): TaskModel {
	// Do NOT auto-promote to `completed` here. Stream-end does not
	// prove the turn completed. The next `task_completed` message
	// performs it. (Phase 7 explicit semantic.)
	// Stale stream-finished after a stopped epoch is IGNORED_STALE
	// too: don't clobber whatever the shadow has projected.
	if (isStale(model.lifecycle)) {
		return model;
	}
	return {
		...model,
		activity: { ...model.activity, modelStreaming: false },
	};
}

function updateToolStarted(
	model: TaskModel,
	msg: {
		readonly type: "tool_started";
		readonly toolCallId: string;
		readonly at: number;
	},
): TaskModel {
	void msg;
	// I01 / I02: terminal lifecycle never becomes active again from
	// a stray tool_started. Stale events are IGNORED_STALE.
	// CORRECTION01 R3: `resumable` is also stale for activity.
	if (isStale(model.lifecycle)) {
		return model;
	}
	// CORRECTION01 R1: parallel tools are tracked by ID. An unseen ID
	// increments the cumulative toolCalls counter and adds to the set;
	// a re-emit of an already-active ID is a no-op for the counter but
	// also a no-op for the set (deduped).
	const ids = model.activity.activeToolCallIds;
	const alreadyActive = ids.includes(msg.toolCallId);
	const nextIds = alreadyActive ? ids : [...ids, msg.toolCallId];
	return {
		...model,
		identity: { ...model.identity, endedAt: undefined },
		lifecycle: promoteToRunning(model.lifecycle),
		activity: { ...model.activity, activeToolCallIds: nextIds },
		telemetry: alreadyActive
			? model.telemetry
			: {
					toolCalls: model.telemetry.toolCalls + 1,
					recoveryBudgetFailures: model.telemetry.recoveryBudgetFailures,
				},
	};
}

function updateToolFinished(
	model: TaskModel,
	msg: {
		readonly type: "tool_finished";
		readonly toolCallId: string;
		readonly at: number;
	},
): TaskModel {
	void msg;
	// Stale tool_finished after a stopped epoch is `IGNORED_STALE`.
	if (isStale(model.lifecycle)) {
		return model;
	}
	// CORRECTION01 R1: remove only the matching ID. Other in-flight
	// tools remain active. If the ID is not present (orphan finish),
	// the model is unchanged.
	const ids = model.activity.activeToolCallIds;
	if (!ids.includes(msg.toolCallId)) {
		return model;
	}
	const nextIds = ids.filter((id) => id !== msg.toolCallId);
	return {
		...model,
		activity: { ...model.activity, activeToolCallIds: nextIds },
	};
}

function updateApprovalRequested(
	model: TaskModel,
	_msg: { readonly type: "approval_requested"; readonly at: number },
): TaskModel {
	void _msg;
	// CORRECTION01 R3: same stale-event policy. An approval that
	// belongs to a stopped epoch must not reactivate the shadow.
	if (isStale(model.lifecycle)) {
		return model;
	}
	return {
		...model,
		identity: { ...model.identity, endedAt: undefined },
		lifecycle: promoteToRunning(model.lifecycle),
		activity: { ...model.activity, awaitingApproval: true },
	};
}

function updateApprovalResolved(
	model: TaskModel,
	_msg: { readonly type: "approval_resolved"; readonly at: number },
): TaskModel {
	// Resolving an approval on a stopped epoch is a no-op too.
	if (isStale(model.lifecycle)) {
		return model;
	}
	return {
		...model,
		activity: { ...model.activity, awaitingApproval: false },
	};
}

// =========================================================================
// Recovery transition
// =========================================================================

function updateRecoveryChanged(
	model: TaskModel,
	msg: {
		readonly type: "recovery_changed";
		readonly projection: {
			readonly state: TaskModel["recovery"]["state"];
			readonly episodeFailures: number;
			readonly circuitNoticeCount: number;
		};
		readonly at: number;
	},
): TaskModel {
	const prev = model.recovery.episodeFailures;
	const next = msg.projection.episodeFailures;
	const delta = next > prev ? next - prev : 0;
	return {
		...model,
		recovery: {
			state: msg.projection.state,
			episodeFailures: next,
			circuitNoticeCount: msg.projection.circuitNoticeCount,
		},
		telemetry: {
			toolCalls: model.telemetry.toolCalls,
			recoveryBudgetFailures: model.telemetry.recoveryBudgetFailures + delta,
		},
	};
}

// =========================================================================
// Terminal / continuation transitions
// =========================================================================

function updateTaskCompleted(
	model: TaskModel,
	msg: { readonly type: "task_completed"; readonly at: number },
): TaskModel {
	// CORRECTION01 (C3.CONT.2-CORRECTION01): terminal-precedence
	// policy. A late `task_completed` arriving AFTER the visible
	// task has been cancelled or set to resumable MUST be ignored.
	// The user's explicit cancellation / boundary intent takes
	// precedence over any stranded canonical completion the
	// runtime emits during shutdown. Activity messages are
	// already isStale-gated by their own reducers — this gate is
	// the matching terminal-lifecycle gate. See C3.CONT.2 for the
	// W07/W08 race evidence that motivated this correction.
	//
	// Policy implemented in THIS reducer (single axis: lifecycle):
	//   current lifecycle | task_completed
	//   ------------------+-----------------
	//   cancelled          | STALE  ← freeze
	//   resumable          | STALE  ← freeze
	//   any other          | Apply  (idle / running / completed / failed)
	//
	// Terminal-to-terminal orderings (completed → failed, failed →
	// completed) are NOT governed by this gate — they remain
	// last-arrival-wins for now. Out of scope of C2.3; flagged as
	// TERMINAL_TO_TERMINAL_PRECEDENCE = UNRESOLVED on the board.
	//
	// Cross-epoch terminal ownership (a stranded terminal from a
	// cancelled run arriving AFTER same_task_continued) is governed
	// at the observation boundary (TaskShadowReverseTranslator in
	// apps/vscode/src/sdk/task-state-shadow-observer.ts), NOT here,
	// because `task_completed` carries no runId. See
	// C3.CONT.2-CORRECTION02 for the run-epoch terminal ownership
	// gate.
	if (
		model.lifecycle.kind === "cancelled" ||
		model.lifecycle.kind === "resumable"
	) {
		return model;
	}
	return {
		...model,
		identity: { ...model.identity, endedAt: msg.at },
		lifecycle: { kind: "completed" },
		activity: {
			modelStreaming: false,
			activeToolCallIds: [],
			awaitingApproval: false,
		},
	};
}

function updateTaskFailed(
	model: TaskModel,
	msg: {
		readonly type: "task_failed";
		readonly classification: TaskFailureClass;
		readonly at: number;
	},
): TaskModel {
	// CORRECTION01 (C3.CONT.2-CORRECTION01): mirror terminal-
	// precedence policy for `task_failed`. A late failure from a
	// cancelled epoch cannot poison the visible "cancelled"
	// signal. See updateTaskCompleted above for the full policy
	// and the rationale. Cross-epoch (run-epoch) ownership of
	// late terminal failures is governed at the observation
	// boundary (see C3.CONT.2-CORRECTION02), not here.
	if (
		model.lifecycle.kind === "cancelled" ||
		model.lifecycle.kind === "resumable"
	) {
		return model;
	}
	return {
		...model,
		identity: { ...model.identity, endedAt: msg.at },
		lifecycle: { kind: "failed", reason: msg.classification },
		activity: {
			modelStreaming: false,
			activeToolCallIds: [],
			awaitingApproval: false,
		},
	};
}

function updateTaskBecameResumable(
	model: TaskModel,
	msg: { readonly type: "task_became_resumable"; readonly at: number },
): TaskModel {
	// CORRECTION01 R3: `resumable` is "stopped epoch" for activity
	// purposes. All activity fields are cleared on entry so the
	// invariants (I07 RESUMABLE_NOT_STREAMING, etc.) hold on entry
	// and the stale guard prevents any future activity message from
	// reactivating the shadow until a `same_task_continued` arrives.
	return {
		...model,
		identity: { ...model.identity, endedAt: msg.at },
		lifecycle: { kind: "resumable" },
		activity: {
			modelStreaming: false,
			activeToolCallIds: [],
			awaitingApproval: false,
		},
	};
}

function updateTaskCancelled(
	model: TaskModel,
	msg: { readonly type: "task_cancelled"; readonly at: number },
): TaskModel {
	return {
		...model,
		identity: { ...model.identity, endedAt: msg.at },
		lifecycle: { kind: "cancelled" },
		activity: {
			modelStreaming: false,
			activeToolCallIds: [],
			awaitingApproval: false,
		},
	};
}

function updateSameTaskContinued(
	model: TaskModel,
	_msg: { readonly type: "same_task_continued"; readonly at: number },
): TaskModel {
	// I08: startedAt preserved. endedAt cleared. Lifecycle returns
	// to `running` (mirrors the host's "first terminal wins within
	// current stopped interval" reopenable-freeze semantics).
	// Activity starts fresh — no carryover from the previous epoch.
	return {
		...model,
		identity: { ...model.identity, endedAt: undefined },
		lifecycle: { kind: "running" },
		activity: {
			modelStreaming: false,
			activeToolCallIds: [],
			awaitingApproval: false,
		},
	};
}

/**
 * Whether a lifecycle is "stale" for activity purposes (CORRECTION01 R3).
 *
 * True for terminal kinds (completed, failed, cancelled) AND for
 * `resumable`. Activity messages addressed to a stale lifecycle are
 * `IGNORED_STALE` so the shadow is never reactivated by an event that
 * belongs to a stopped epoch. Only `same_task_continued` (or
 * `task_requested` for a brand-new task) can leave a stopped lifecycle
 * behind.
 */
function isStale(lifecycle: TaskModel["lifecycle"]): boolean {
	return (
		lifecycle.kind === "completed" ||
		lifecycle.kind === "failed" ||
		lifecycle.kind === "cancelled" ||
		lifecycle.kind === "resumable"
	);
}

/**
 * Whether a lifecycle is strictly terminal (cannot be un-terminalized).
 * Mirrors the host's behavior for `setTurnPhase("completed")` writes
 * that should not be reverted by a stray `model_stream_started`.
 *
 * `resumable` is *not* terminal — it can be un-terminalized via
 * `same_task_continued`. It is, however, stale for activity messages.
 */
function isTerminal(lifecycle: TaskModel["lifecycle"]): boolean {
	return (
		lifecycle.kind === "completed" ||
		lifecycle.kind === "failed" ||
		lifecycle.kind === "cancelled"
	);
}

/**
 * Promote an idle lifecycle to "running" whenever activity is becoming
 * true. `resumable` and the terminal kinds are left untouched.
 *
 * Note: callers gate activity transitions with `isStale()` first, so
 * `promoteToRunning` is only ever reached for `idle` or `running`.
 * The defensive checks for terminal/resumable/running remain as
 * belt-and-braces guarantees.
 */
function promoteToRunning(
	lifecycle: TaskModel["lifecycle"],
): TaskModel["lifecycle"] {
	if (isTerminal(lifecycle) || lifecycle.kind === "resumable") return lifecycle;
	if (lifecycle.kind === "running") return lifecycle;
	return { kind: "running" };
}
