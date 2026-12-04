/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The HOST-SIDE runtime that captures filesystem permission failures at
 * the real command-execution boundary and owns the task-scoped
 * observation set.
 *
 * WHY THIS LAYER
 * --------------
 * The capture itself lives in `@cline/core`
 * (`extensions/tools/executors/filesystem-permission-observation.ts`) so
 * that it is available to every command-execution route (foreground
 * terminal, supervised background job, SDK shell executor) without a
 * second command lifecycle. This module is the HOST's single owner of
 * the resulting observation set: it is the ONE authority the completion
 * report and the consolidated Flight Recorder both read, so the two can
 * never disagree.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - It does not introduce a second telemetry store: the observation
 *     set is an in-process, task-keyed structure owned here.
 *   - It does not change approval, execution or sandbox semantics.
 *   - It does not consume an inference round.
 *   - It never fabricates a path, an operation or an attribution.
 */

import {
	type FilesystemPermissionAttribution,
	type FilesystemPermissionCoverage,
	type FilesystemPermissionObservation,
	FilesystemPermissionObservationStore,
	observationFromError,
	scanFilesystemPermissionErrors,
} from "@cline/core"
import type { ClineFilesystemPermissionReport } from "@shared/ExtensionMessage"
import {
	buildFilesystemPermissionReport,
	buildFilesystemPermissionReportSection,
	type FilesystemPermissionReportSection,
} from "./filesystem-permission-report"

/**
 * The SINGLE exactly-once forwarding boundary shared by every capture path.
 *
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F2): the
 * structured and textual capture paths must hand their observations to the
 * SAME boundary. Pre-repair the structured path's retained set was discarded
 * at the call site, so a structured denial reached the completion report but
 * never the Flight Recorder.
 */
export type FilesystemPermissionObservationForwarder = (observation: FilesystemPermissionObservation) => void

/**
 * The BOUNDED capacities of the host runtime's per-task bookkeeping.
 *
 * WHY THESE BOUNDS EXIST (CORRECTION-01 continuation, F2)
 * ------------------------------------------------------
 * `clearTask` releases a task's state, so the maps below only hold LIVE tasks
 * — except for the retired-task identity memory, which by construction holds
 * tasks that no longer exist. Without a bound that memory grows once per
 * cleared task for the lifetime of the extension host.
 *
 * The capacities are deliberately generous: they are SAFETY bounds, not
 * tuning knobs.
 *
 * EVICTION IS NEVER SILENT. When a retired identity is evicted the runtime can
 * no longer PROVE that a later delivery for that id belongs to a task nobody
 * retired — so it stops claiming exact replay accounting (see
 * {@link FilesystemPermissionObservationRuntime.coverageFor}). The same is
 * true when an auxiliary counter is evicted: the counter is gone, so the
 * report must not claim a completeness it cannot substantiate.
 */
const FILESYSTEM_PERMISSION_MAX_RETIRED_TASKS = 128
const FILESYSTEM_PERMISSION_MAX_AUXILIARY_TASKS = 256
export class FilesystemPermissionObservationRuntime {
	private readonly store = new FilesystemPermissionObservationStore()
	/** The number of commands observed per task (the coverage input). */
	private readonly observedCommands = new Map<string, number>()
	/** Whether output was lost / evicted before observation, per task. */
	private readonly lostOutput = new Map<string, boolean>()
	/**
	 * ACT-...-CORRECTION-01 (F2): tasks whose state has been CLEARED through
	 * the authorized lifecycle.
	 *
	 * A command delivered AFTER its task was cleared must not recreate the
	 * cleared state: the storage substrate is gone (the user cleared the
	 * task), so a late delivery would resurrect a task that no longer
	 * exists. These tasks are RE-OPENED only by an authorized lifecycle
	 * (`beginTask`).
	 *
	 * BOUNDED (F2 continuation): this is a FIFO of retired identities with a
	 * fixed capacity, because a retired task never comes back on its own and
	 * an unbounded set would grow once per cleared task for the whole
	 * extension-host lifetime. Eviction is recorded in
	 * {@link evictedRetiredTaskCount}; from that moment the runtime can no
	 * longer prove that an UNKNOWN task id was never retired, so it stops
	 * claiming exact replay accounting instead of silently failing open.
	 */
	private readonly retiredTasks = new Map<string, true>()
	/** Retired identities dropped by the bound above. */
	private evictedRetiredTaskCount = 0

	/**
	 * Retain observations, then forward EXACTLY the newly retained ones
	 * through the caller's forwarding boundary.
	 *
	 * Every capture path funnels through this method, so there is exactly
	 * one place where retention and forwarding can disagree — and it does
	 * not.
	 */
	private retain(
		observations: readonly FilesystemPermissionObservation[],
		forward?: FilesystemPermissionObservationForwarder,
	): readonly FilesystemPermissionObservation[] {
		if (observations.length === 0) return []
		if (this.retiredTasks.has(observations[0]!.taskId)) {
			// Refused: the task's state was cleared and no authorized
			// lifecycle has re-opened it. Nothing is retained, nothing is
			// forwarded and no coverage counter is recreated.
			return []
		}
		const retained = this.store.record(observations)
		if (forward) {
			for (const observation of retained) forward(observation)
		}
		return retained
	}

	/**
	 * Capture permission failures from a command's OUTPUT.
	 *
	 * The output handed here is the RAW command output — before the
	 * model-visible truncation — whenever the production seam permits it,
	 * so a denial in the elided middle is still observed.
	 *
	 * `structuredAttribution` is passed ONLY when the host holds REAL
	 * structured evidence for this command (e.g. the sandbox backend's
	 * own denial report). Without it, the observations are recorded as
	 * `output_inferred` with an `unknown` attribution — sandbox causality
	 * is NEVER inferred from an error string.
	 */
	captureCommandOutput(input: {
		readonly taskId: string
		/**
		 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D4):
		 * the AUTHORITATIVE task identity captured at COMMAND ADMISSION.
		 *
		 * The task that owns the command is decided when the command is
		 * admitted, not when its output is delivered. Between admission and
		 * delivery the active task can change (a task switch, a resumed
		 * task); filing the observation under the DELIVERY-time owner would
		 * attribute the command's failure to a task that never ran it.
		 *
		 * When present, this identity WINS over `taskId`.
		 */
		readonly admittedTaskId?: string
		readonly commandId: string
		readonly output: string
		readonly structuredAttribution?: FilesystemPermissionAttribution
		readonly structuredErrno?: string
		/**
		 * Whether the host already knows that part of this command's output
		 * was dropped before the observation seam could see it.
		 */
		readonly outputDropped?: boolean
		/**
		 * The SINGLE exactly-once forwarding boundary. Every newly retained
		 * observation is handed to it exactly once; a replayed delivery
		 * hands over nothing.
		 */
		readonly forward?: FilesystemPermissionObservationForwarder
	}): readonly FilesystemPermissionObservation[] {
		const taskId = input.admittedTaskId ?? input.taskId
		// A cleared task is not recreated by a late delivery.
		if (this.retiredTasks.has(taskId)) return []
		const scan = scanFilesystemPermissionErrors(input.output, {
			taskId,
			commandId: input.commandId,
			...(input.structuredAttribution !== undefined ? { structuredAttribution: input.structuredAttribution } : {}),
			...(input.structuredErrno !== undefined ? { structuredErrno: input.structuredErrno } : {}),
		})
		// ACT-...-CORRECTION-01 continuation (F2): the per-task counters are
		// BOUNDED, and a delivery for an id the bounded retired-task memory no
		// longer remembers is accepted but reported as inexact.
		this.bumpObservedCommands(taskId)
		this.notePossibleRetiredIdentityLoss(taskId)
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D3):
		// output that was NOT fully seen is NOT "no failures found". The
		// coverage is marked `partial` so the report never claims a
		// completeness it does not have.
		if (scan.truncated || input.outputDropped === true) {
			this.lostOutput.set(taskId, true)
		}
		return this.retain(scan.observations, input.forward)
	}

	/**
	 * The observations RETAINED by the last capture — the exact set the
	 * Flight Recorder must carry, so the recorder and the completion
	 * report agree by construction.
	 */
	retainedObservations(taskId: string): readonly FilesystemPermissionObservation[] {
		return this.store.observationsFor(taskId)
	}

	/**
	 * Capture a permission failure from a REAL structured error.
	 */
	captureStructuredError(input: {
		readonly taskId: string
		readonly commandId: string
		readonly error: unknown
		readonly attribution: FilesystemPermissionAttribution
		readonly forward?: FilesystemPermissionObservationForwarder
	}): readonly FilesystemPermissionObservation[] {
		if (this.retiredTasks.has(input.taskId)) return []
		const observation = observationFromError(input.error, {
			taskId: input.taskId,
			commandId: input.commandId,
			attribution: input.attribution,
		})
		if (!observation) return []
		this.bumpObservedCommands(input.taskId)
		this.notePossibleRetiredIdentityLoss(input.taskId)
		return this.retain([observation], input.forward)
	}

	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2):
	 * capture a permission failure from a REAL structured EXECUTION error.
	 *
	 * ACT-...-CORRECTION-01 (F2): THE RESPONSIBLE AUTHORITY IS NEVER INFERRED
	 * FROM THE ERRNO ALONE.
	 *
	 *   - `EROFS` states a property of the mounted filesystem, so it stays a
	 *     positive attribution (`read_only_filesystem`).
	 *   - `EACCES` / `EPERM` do NOT identify an authority. A ClineMM sandbox
	 *     DENIAL is surfaced by Seatbelt as `EPERM`, and a host restriction
	 *     also yields `EACCES`/`EPERM`; the errno cannot discriminate. The
	 *     attribution is therefore the honest `unknown`, and naming an
	 *     authority requires the caller to supply REAL structured evidence
	 *     (see `captureStructuredError`).
	 *
	 * Anything that is not a permission failure produces no observation.
	 */
	captureStructuredExecutionError(input: {
		readonly taskId: string
		readonly admittedTaskId?: string
		readonly commandId: string
		readonly error: unknown
		readonly forward?: FilesystemPermissionObservationForwarder
	}): readonly FilesystemPermissionObservation[] {
		const taskId = input.admittedTaskId ?? input.taskId
		if (this.retiredTasks.has(taskId)) return []
		const code = (input.error as { code?: unknown; errno?: unknown } | undefined)?.code
		const errno = typeof code === "string" ? code : undefined
		let attribution: FilesystemPermissionAttribution | undefined
		if (errno === "EROFS") {
			attribution = "read_only_filesystem"
		} else if (errno === "EACCES" || errno === "EPERM") {
			// Real structured evidence, but NO established authority.
			attribution = "unknown"
		}
		if (!attribution) return []
		return this.captureStructuredError({
			taskId,
			commandId: input.commandId,
			error: input.error,
			attribution,
			...(input.forward !== undefined ? { forward: input.forward } : {}),
		})
	}

	/**
	 * Mark that output for a task was lost / evicted / truncated BEFORE
	 * the observation seam could see it. The task's coverage becomes
	 * `partial` — the limitation is EXPOSED, not hidden.
	 */
	markOutputLost(taskId: string): void {
		this.lostOutput.set(taskId, true)
	}

	/** The retained observations for a task. */
	observationsFor(taskId: string): readonly FilesystemPermissionObservation[] {
		return this.store.observationsFor(taskId)
	}

	/** The capture coverage of a task. */
	coverageFor(taskId: string): FilesystemPermissionCoverage {
		return this.store.coverageFor(taskId, {
			observedCommands: this.observedCommands.get(taskId) ?? 0,
			lostOutput: this.lostOutput.get(taskId) ?? false,
		})
	}

	/**
	 * The host-generated completion-report section for a task.
	 *
	 * The SAME function feeds the Flight Recorder export, so the
	 * completion report and the recorder agree by construction.
	 */
	sectionFor(taskId: string): FilesystemPermissionReportSection {
		return buildFilesystemPermissionReportSection({
			observations: this.store.observationsFor(taskId),
			coverage: this.coverageFor(taskId),
			omittedObservations: this.store.omittedCountFor(taskId),
		})
	}

	/**
	 * The message-shaped payload the completion row renders.
	 *
	 * It is produced from the SAME computation as {@link sectionFor}, so
	 * the displayed section and the exported payload agree by
	 * construction.
	 */
	reportFor(taskId: string): ClineFilesystemPermissionReport {
		return buildFilesystemPermissionReport({
			observations: this.store.observationsFor(taskId),
			coverage: this.coverageFor(taskId),
			omittedObservations: this.store.omittedCountFor(taskId),
		}).report
	}

	/**
	 * Record one observed command for a task and keep the auxiliary maps
	 * bounded.
	 *
	 * Both maps are per LIVE task (they are released by `clearTask`), but a task
	 * that is never cleared would otherwise grow them forever. The bound is a
	 * SAFETY bound: an evicted counter cannot be reconstructed, so the evicted
	 * task's coverage is downgraded to `partial` instead of silently reporting
	 * a completeness the runtime no longer has.
	 */
	private bumpObservedCommands(taskId: string): void {
		this.observedCommands.set(taskId, (this.observedCommands.get(taskId) ?? 0) + 1)
		this.boundAuxiliaryState()
	}

	private boundAuxiliaryState(): void {
		for (const map of [this.observedCommands, this.lostOutput] as const) {
			while (map.size > FILESYSTEM_PERMISSION_MAX_AUXILIARY_TASKS) {
				const oldest = map.keys().next()
				if (oldest.done) break
				const evictedTaskId = oldest.value
				map.delete(evictedTaskId)
				// The evicted task's accounting is gone. Say so, rather than
				// letting the report claim exactness it cannot substantiate.
				this.store.markReplayAccountingInexact(evictedTaskId)
			}
		}
	}

	/**
	 * The bounded retired-task memory no longer remembers `taskId`, so the
	 * runtime cannot prove this delivery does not belong to a task the operator
	 * already cleared. The delivery is still accepted (a live task must keep
	 * working), but its coverage is EXPOSED as `partial` — the limitation is
	 * reported, never hidden.
	 */
	private notePossibleRetiredIdentityLoss(taskId: string): void {
		if (this.evictedRetiredTaskCount === 0) return
		// A task the store already knows was ADMITTED (through `beginTask`) or is
		// already being observed is not an unknown id: its state is live, so
		// exact replay accounting still holds for it.
		if (this.store.hasTask(taskId)) return
		this.store.markReplayAccountingInexact(taskId)
	}

	/**
	 * Drop a task's observations (task end / task switch).
	 *
	 * ACT-...-CORRECTION-01 (F2): the task is RETIRED, not merely emptied. A
	 * command delivered after this point can no longer recreate the cleared
	 * state; re-opening requires the authorized lifecycle {@link beginTask}.
	 *
	 * The retired identity memory is BOUNDED (F2 continuation): the oldest
	 * retired identity is evicted when the capacity is reached, and the loss of
	 * that memory is recorded so a later delivery for an unknown id can no
	 * longer be silently trusted.
	 */
	clearTask(taskId: string): void {
		this.store.clearTask(taskId)
		this.observedCommands.delete(taskId)
		this.lostOutput.delete(taskId)
		// Re-inserting refreshes recency, so the FIFO evicts the identity that
		// has been retired longest.
		this.retiredTasks.delete(taskId)
		this.retiredTasks.set(taskId, true)
		while (this.retiredTasks.size > FILESYSTEM_PERMISSION_MAX_RETIRED_TASKS) {
			const oldest = this.retiredTasks.keys().next()
			if (oldest.done) break
			this.retiredTasks.delete(oldest.value)
			this.evictedRetiredTaskCount += 1
		}
	}

	/**
	 * The AUTHORIZED lifecycle for a task: a new admission of that task.
	 *
	 * Only this re-opens a task retired by {@link clearTask}. Without it, a
	 * late delivery would resurrect state the operator explicitly cleared.
	 *
	 * The cleared state is GONE — `beginTask` re-opens the identity, it does
	 * not restore observations — so the task starts with fresh accounting.
	 */
	beginTask(taskId: string): void {
		this.retiredTasks.delete(taskId)
		this.observedCommands.delete(taskId)
		this.lostOutput.delete(taskId)
		// Re-open through the store's authorized lifecycle: the cleared state is
		// gone, and the fresh bucket is the marker that this identity was
		// ADMITTED — so a later delivery for it is a known task, not an id the
		// bounded retired-task memory may have forgotten.
		this.store.beginTask(taskId)
	}

	/** Whether a task has been cleared and not re-opened. */
	isRetired(taskId: string): boolean {
		return this.retiredTasks.has(taskId)
	}

	/** How many retired identities the bound has dropped. */
	evictedRetiredTaskCountForDiagnostics(): number {
		return this.evictedRetiredTaskCount
	}
}

/**
 * The process-wide HOST runtime.
 *
 * A single instance, so the completion report and the Flight Recorder
 * read the SAME observation set.
 */
export const filesystemPermissionObservationRuntime = new FilesystemPermissionObservationRuntime()
