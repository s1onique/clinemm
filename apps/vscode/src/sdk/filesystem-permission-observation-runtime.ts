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
 * The HOST-owned, task-scoped observation authority.
 */
export class FilesystemPermissionObservationRuntime {
	private readonly store = new FilesystemPermissionObservationStore()
	/** The number of commands observed per task (the coverage input). */
	private readonly observedCommands = new Map<string, number>()
	/** Whether output was lost / evicted before observation, per task. */
	private readonly lostOutput = new Map<string, boolean>()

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
	}): readonly FilesystemPermissionObservation[] {
		const taskId = input.admittedTaskId ?? input.taskId
		const scan = scanFilesystemPermissionErrors(input.output, {
			taskId,
			commandId: input.commandId,
			...(input.structuredAttribution !== undefined ? { structuredAttribution: input.structuredAttribution } : {}),
			...(input.structuredErrno !== undefined ? { structuredErrno: input.structuredErrno } : {}),
		})
		this.observedCommands.set(taskId, (this.observedCommands.get(taskId) ?? 0) + 1)
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D3):
		// output that was NOT fully seen is NOT "no failures found". The
		// coverage is marked `partial` so the report never claims a
		// completeness it does not have.
		if (scan.truncated || input.outputDropped === true) {
			this.lostOutput.set(taskId, true)
		}
		return this.store.record(scan.observations)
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
	}): readonly FilesystemPermissionObservation[] {
		const observation = observationFromError(input.error, {
			taskId: input.taskId,
			commandId: input.commandId,
			attribution: input.attribution,
		})
		if (!observation) return []
		this.observedCommands.set(input.taskId, (this.observedCommands.get(input.taskId) ?? 0) + 1)
		return this.store.record([observation])
	}

	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2):
	 * capture a permission failure from a REAL structured EXECUTION error,
	 * with the attribution derived from the error's OWN errno.
	 *
	 * The attribution is NEVER asserted by the caller here: it is derived
	 * from the structured error object itself, so a caller cannot label a
	 * host filesystem failure as a sandbox denial.
	 *
	 *   - `EROFS`                       → `read_only_filesystem`
	 *   - `EACCES` / `EPERM`            → `host_permission_confirmed`
	 *
	 * Anything else produces no observation at all.
	 */
	captureStructuredExecutionError(input: {
		readonly taskId: string
		readonly admittedTaskId?: string
		readonly commandId: string
		readonly error: unknown
	}): readonly FilesystemPermissionObservation[] {
		const taskId = input.admittedTaskId ?? input.taskId
		const code = (input.error as { code?: unknown; errno?: unknown } | undefined)?.code
		const errno = typeof code === "string" ? code : undefined
		let attribution: FilesystemPermissionAttribution | undefined
		if (errno === "EROFS") {
			attribution = "read_only_filesystem"
		} else if (errno === "EACCES" || errno === "EPERM") {
			attribution = "host_permission_confirmed"
		}
		if (!attribution) return []
		return this.captureStructuredError({
			taskId,
			commandId: input.commandId,
			error: input.error,
			attribution,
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

	/** Drop a task's observations (task end / task switch). */
	clearTask(taskId: string): void {
		this.store.clearTask(taskId)
		this.observedCommands.delete(taskId)
		this.lostOutput.delete(taskId)
	}
}

/**
 * The process-wide HOST runtime.
 *
 * A single instance, so the completion report and the Flight Recorder
 * read the SAME observation set.
 */
export const filesystemPermissionObservationRuntime = new FilesystemPermissionObservationRuntime()
