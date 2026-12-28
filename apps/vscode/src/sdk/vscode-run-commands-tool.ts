/**
 * Custom `run_commands` tool that replaces the SDK's built-in version.
 *
 * This is an IDE-level feature built on top of the SDK, NOT part of the SDK.
 * It supports two execution modes, switchable dynamically per invocation:
 *
 *   - **Foreground (vscodeTerminal):** Uses VscodeTerminalManager for visible
 *     VS Code terminals with shell integration.
 *
 *   - **Background (backgroundExec):** Host-owned supervised execution via
 *     the `CommandJobManager`. The wait budget (how long the tool waits
 *     before returning control to the model) is decoupled from the
 *     execution deadline (how long the host keeps the command alive).
 *     Long-running work stays alive past the wait budget and is queried
 *     via the `command_status` tool. See command-job-manager.ts.
 */

import {
	CommandExitError,
	createShellTool,
	digestObservation,
	MAX_COMMAND_OUTPUT_CHARS,
	readObservationFactReporter,
	reportCommandProcessObservation,
	reportFilesystemPermissionObservation,
	reportObservation,
	type ShellExecutor,
	type StructuredCommandInput,
	truncateCommandOutput,
} from "@cline/core"
import {
	type AgentTool,
	COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY,
	EDIT_OBSERVATION_IDENTITY_METADATA_KEY,
} from "@cline/shared"
import { TerminalUserInterventionAction, telemetryService } from "@services/telemetry"
import { ClineTempManager } from "@services/temp"
import * as fs from "fs"
import { StateManager } from "@/core/storage/StateManager"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import { MAX_UNRETRIEVED_LINES } from "@/integrations/terminal/constants"
import {
	getUnobservedTerminalCommandDisposition,
	type ITerminalProcess,
	type TerminalCompletionDetails,
} from "@/integrations/terminal/types"
import { Logger } from "@/shared/services/Logger"
import { getShellForProfile } from "@/utils/shell"
import { describeBackgroundFailure } from "./background-failure"
import { captureBackgroundJobLivenessAuthorityRecord, getDiagnosticManagerId } from "./background-job-liveness-authority"
import { ObservationCapacityExhaustedError } from "./background-notify-coordinator"
import {
	CommandJobManager,
	type CommandJobState,
	DEFAULT_EXECUTION_DEADLINE_MS,
	DEFAULT_WAIT_BUDGET_MS,
	MAX_RESPONSE_OUTPUT_CHARS,
	MAX_STATUS_WAIT_MS,
} from "./command-job-manager"
import { triggerExtensionHostAllocationProfilerOnFirstQualifyingJob } from "./extension-host-allocation-profiler"
import { triggerExtensionHostCpuProfilerOnFirstQualifyingJob } from "./extension-host-cpu-profiler"
import { composeDelayedBackgroundOutput } from "./filesystem-permission-background-capture"
import {
	type FilesystemPermissionObservationForwarder,
	filesystemPermissionObservationRuntime,
} from "./filesystem-permission-observation-runtime"
import { abbreviateHomePath } from "./filesystem-permission-report"
import type { SdkForegroundCommandCoordinator } from "./sdk-foreground-command-coordinator"
import { isStructuredJoinAdmitted, resolveStructuredJoinDisposition } from "./structured-command-join-policy"
import {
	appendToolchainDiagnosticLine,
	deriveContextBoundToolchainReadiness,
	formatToolchainReadinessStatusLines,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainReadinessRequest,
} from "./toolchain-readiness-diagnostic"
import { isStandaloneHost } from "./vscode-terminal-execution-mode"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ShellCommand = string | StructuredCommandInput
type VscodeTerminalExecutionMode = "vscodeTerminal" | "backgroundExec"

/** Foreground VS Code terminals cannot be forcibly terminated; give long-running commands room to finish. */
export const VSCODE_FOREGROUND_RUN_COMMANDS_TIMEOUT_MS = 60 * 60 * 1000

/** Release the agent turn if a foreground command is still running after 300 seconds. */
export const FOREGROUND_COMMAND_AUTO_PROCEED_MS = 300 * 1000

/**
 * Cap on the "Proceed While Running" log file. A detached devserver can log
 * for days; once the cap is hit we stop appending and note the truncation.
 * ClineTempManager's periodic cleanup (age + total-size caps) is the backstop
 * for the files themselves.
 */
export const PROCEED_LOG_MAX_BYTES = 10 * 1024 * 1024
const PROCEED_LOG_FINAL_MESSAGE_MAX_CHARS = 4096

/**
 * ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
 * (CORR-POST-START-FAILURE-01): bounded wait for the
 * supervised-lifecycle settlement of a just-started job that
 * the host is about to cancel due to a post-launch admission
 * failure. The cap is intentionally small (5 seconds per
 * stage) so the fail-closed path does not block the tool
 * response indefinitely on an unkillable process; the
 * manager's own deadline watchdog remains the authoritative
 * termination guarantor after this wait elapses.
 *
 * ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
 * (CORR-POST-START-TIMEOUT-01): the cap is a CAP ON THE
 * TOOL'S WAIT, not on the supervised job. A timer that fires
 * is NOT a verified terminal settlement. The post-launch
 * failure containment distinguishes three outcomes and only
 * releases the reservation slot on a verified `terminal`
 * settlement; a `timeout` (or a `cancel_error`) leaves the
 * permit held and reports a "containment pending" error so
 * the host can decide whether to wait for the manager's own
 * deadline watchdog (the real authoritative termination
 * guarantor after this cap elapses). The conserved permit
 * keeps the admission slot occupied, so a fresh
 * observation-bearing launch is refused at the BCB's capacity
 * check (see POST-START-TIMEOUT-01 INVARIANT 5); the host
 * CANNOT admit another job while the supervised one is
 * still unowned. The slot is released only by the auto-
 * release hook (CORR-POST-START-LATE-TERMINAL-01) when the
 * manager's deadline watchdog reaches terminality, or by
 * coordinator disposal.
 *
 * The cancel and the settle race each get this cap (so the
 * total bounded wait is ~2x the cap). The cancel cap is
 * intentionally larger than the manager's TERM_GRACE_MS
 * (5000ms; see command-job-manager.ts:878) so the production
 * happy path (where the cancel waits for the process death)
 * has enough headroom. The settle cap is the original 5s
 * (the post-cancel wait for the terminalPromise to resolve).
 */
const POST_LAUNCH_FAIL_CLOSED_CANCEL_TIMEOUT_MS = 10_000
const POST_LAUNCH_FAIL_CLOSED_SETTLE_TIMEOUT_MS = 5_000

/**
 * ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
 * (CORR-POST-START-TIMEOUT-01): discriminated outcome of the
 * post-launch failure containment. The single critical
 * invariant is
 *
 *   Timeout ≠ terminal_observed ≠ cancel_error
 *
 * - `terminal_observed`  : the supervised job's `terminalPromise`
 *                          resolved before the bounded wait
 *                          elapsed. The permit MAY be released.
 * - `timeout`            : the bounded wait elapsed WITHOUT a
 *                          terminal settlement. The permit MUST
 *                          stay held; the supervised job may
 *                          still be running.
 * - `cancel_error`       : `manager.cancel(...)` rejected (the
 *                          supervised lifecycle's termination
 *                          call itself failed). The permit MUST
 *                          stay held; the supervised job's
 *                          terminality is UNKNOWN.
 *
 * The 3 cases are not interchangeable. A timer that fires
 * tells the tool to stop waiting; it does NOT establish that
 * the supervised job has terminated.
 */
type PostLaunchSettlementOutcome =
	| { kind: "terminal_observed"; terminalTransition: { becameIdle: boolean; jobId: string; terminalState: string } }
	| { kind: "timeout" }
	| { kind: "cancel_error"; error: unknown }
	| { kind: "cancel_settled_ok" }

/**
 * ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
 * (CORR-POST-START-TIMEOUT-01): the post-launch failure
 * containment throws this error class so the outer
 * try/catch (which would otherwise release the permit
 * on any thrown error) can distinguish the fail-closed
 * throw from other launch-time throws.
 *
 * The `permitReleasedOnThrow` field carries the
 * permit-release decision made by the fail-closed path:
 *   - `true`  : the fail-closed path already released
 *               the permit (the `terminal_observed` happy
 *               path of the post-launch repair). The
 *               outer catch MUST NOT release again.
 *   - `false` : the fail-closed path conserved the
 *               permit (the `timeout` / `cancel_error`
 *               paths of the post-launch repair). The
 *               outer catch MUST NOT release (the permit
 *               stays held; the supervised job's
 *               terminality is UNKNOWN).
 *
 * Without this distinction, the outer catch's
 * `releaseReservation(permitId)` would silently
 * re-release a permit that the fail-closed path
 * deliberately conserved — restoring the original
 * P0 conservation gap (timeout ≠ terminal ≠
 * authorized release).
 */
class PostLaunchFailClosedError extends Error {
	readonly permitReleasedOnThrow: boolean
	constructor(message: string, permitReleasedOnThrow: boolean) {
		super(message)
		this.name = "PostLaunchFailClosedError"
		this.permitReleasedOnThrow = permitReleasedOnThrow
	}
}

/** Options for creating the VSCode run_commands tool. */
export interface VscodeRunCommandsToolOptions {
	/** Workspace root directory. */
	cwd: string
	/** Lazy factory for the VscodeTerminalManager. Called once on first foreground use. */
	getTerminalManager: () => VscodeTerminalManager
	/** Timeout passed to the SDK shell tool wrapper and timeout telemetry. */
	bashTimeoutMs?: number
	/** Terminal execution mode captured when this session's tool set is built. */
	vscodeTerminalExecutionMode?: VscodeTerminalExecutionMode
	/**
	 * Registry of in-flight foreground executions, owned by SdkController.
	 * When provided, each foreground command can be detached via the
	 * "Proceed While Running" button. Foreground-only: background (SDK
	 * child_process) executions cannot be detached — their abort signal
	 * kills the process tree.
	 */
	foregroundCommands?: SdkForegroundCommandCoordinator
	/**
	 * Host-owned command-job manager (only used by the background path).
	 * Required when `vscodeTerminalExecutionMode === "backgroundExec"` —
	 * it owns execution lifetime, separates the wait budget from the
	 * execution deadline, and exposes a stable job id.
	 */
	commandJobManager?: CommandJobManager
	/**
	 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01 (RER-01 C1).
	 *
	 * The managed job id for the FOREGROUND execution currently completing, if
	 * the host allocated one.
	 *
	 * The foreground terminal is NOT a `CommandJobManager` job, so it has no
	 * job id of its own. When the host routes a foreground execution through a
	 * managed job, this hook reports that job's id — and the foreground
	 * terminal result then carries the SAME `[command-job-id]` line the
	 * background path carries, so the advertised `command-job:<jobId>`
	 * reference resolves for foreground commands too.
	 *
	 * It is resolved AT COMPLETION TIME and NEVER invented: a host that
	 * allocates no managed job for the foreground execution returns
	 * `undefined`, and the result then carries no identity line at all.
	 */
	getForegroundManagedJobId?: () => string | undefined
	/**
	 * ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01.
	 *
	 * Host-supplied TRUSTED toolchain observations for THIS host's execution
	 * context. This is the ONLY accepted source of readiness evidence: a value
	 * shaped like an observation but not produced by an authorized host source
	 * is rejected by the readiness contract, and no observation is ever
	 * manufactured (no probe, no directory scan, no PATH change, no subprocess).
	 *
	 * Absent hook => every required tool is truthfully reported UNKNOWN with
	 * one actionable operator-owned next step. Resolved at COMPLETION TIME and
	 * never inherited from the IDE parent process or the build shell.
	 */
	getToolchainReadinessObservations?: () => readonly unknown[] | undefined
	/**
	 * ACT-CLINEMM-AA-05-32-C3-C1: the HOST-OWNED effective execution-context
	 * binding for THIS ordinary command's readiness request.
	 *
	 * The AA-05-32-C3 verification producer records an observation bound to the
	 * opaque identity of the effective launch environment it really ran in. The
	 * ordinary command side must state ITS OWN effective binding from the SAME
	 * host-owned execution-environment provider, or a bound receipt can never
	 * match (the consumer rejects it as WRONG_EFFECTIVE_CONTEXT and the
	 * ordinary command is truthfully UNKNOWN forever).
	 *
	 * The value is resolved AT COMPLETION TIME from the host-owned provider, so
	 * it is the provider's one-per-lifetime frozen snapshot — never a copy of a
	 * producer's returned context. Absent hook => the request stays label-only
	 * (incumbent behaviour) and a bound receipt cannot promote it.
	 */
	resolveToolchainEffectiveBinding?: () => string | undefined
	/** Wait budget for the background path. Defaults to DEFAULT_WAIT_BUDGET_MS. */
	backgroundWaitBudgetMs?: number
	/** Execution deadline for the background path. Defaults to DEFAULT_EXECUTION_DEADLINE_MS. */
	backgroundExecutionDeadlineMs?: number
	/**
	 * ACT-CLINEMM-VTK-BWA-02 (BWA-02): host-authorized scoped foreground join
	 * mode for the managed background path.
	 *
	 * `"yield"` (default) preserves the incumbent policy: an invocation that is
	 * still running at the soft wait budget returns the running envelope.
	 * `"join"` authorizes an ordinary invocation (`notifyOnCompletion !== true`)
	 * to join its OWN job's terminal outcome across the soft wait budget using
	 * the incumbent HOBA terminal machinery (`CommandJobManager.awaitTerminal`
	 * / `terminalTransitionPromise`) and return the terminal result inline.
	 * The wait is bounded by the job's original execution deadline (no
	 * extension, no relaunch). An explicit detached invocation
	 * (`notifyOnCompletion: true`) keeps the incumbent running-envelope and
	 * notification semantics. No shell-text heuristics select the mode.
	 */
	backgroundJoinMode?: "yield" | "join"
	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: lifecycle callback for the
	 * background execution path. Fires when the tool returns RUNNING
	 * (with the active jobId) and again when the command reaches a terminal
	 * state on the same call (with undefined). The host owns this seam —
	 * the projection is wired here so the webview's TaskHeader and
	 * Cancel button can arbitrate the in-flight background command.
	 */
	onBackgroundStateChange?: (
		running: boolean,
		jobId: string | undefined,
		/**
		 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
		 * (correction01): per-job terminal reason. Present ONLY
		 * when `running === false && jobId !== undefined`. The
		 * host-owned `CommandJobManager` is the authority for the
		 * value (one of `exited`/`cancelled`/`deadline_exceeded`/
		 * `spawn_failed`/`containment_failed`). The runner forwards
		 * it verbatim so the projection can render the exact
		 * terminal pill reason (Cancelled / Deadline exceeded /
		 * etc.) rather than collapsing everything to "Completed".
		 */
		terminalState?: Exclude<CommandJobState, "running">,
		/**
		 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
		 * (RCNC02-05/06): the monotonicity evidence. When the
		 * bounded fix's `onRunningObserved(jobId)` callback (from
		 * `command-status-tool.ts:262-264`) fires, it passes
		 * `{ isLiveInManager: true }` so the controller can
		 * distinguish a STALE-by-causal-ordering direct
		 * invocation (no evidence — refuse to overwrite a terminal
		 * projection) from a NONTERMINAL observation that
		 * confirms the job is alive in the manager (reconcile a
		 * stale terminal projection back to `"running"`). The
		 * runner's start-side and terminal-side calls (this
		 * file's `notifyBackgroundStateChange`) leave
		 * `evidence` undefined: the start side writes a fresh
		 * jobId whose projection is `undefined`; the terminal
		 * side writes the per-job terminal reason (not a
		 * `running` write) and the guard below does not fire.
		 */
		evidence?: { isLiveInManager?: boolean },
		/**
		 * ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
		 * (PHCF01 / PHCF17 -- OWNER ISOLATION): the LAUNCH-TIME
		 * OWNER SESSION ID of the job
		 * (`CommandJob.ownerSessionId`).
		 *
		 * The host's per-job terminal projection is
		 * CONTROLLER-LEVEL and session-LESS, so a containment
		 * failure recorded for a job owned by a PREVIOUS session
		 * would otherwise be indistinguishable from one owned by
		 * the active session. The owner id is the real job-owner
		 * identity and lets the host scope the projection by owner.
		 *
		 * Captured at LAUNCH time (not terminal time) so the owner
		 * reflects the session that launched the job even if the
		 * active session has since changed.
		 */
		ownerSessionId?: string,
	) => void
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * coordinator-owned opt-in notify-on-terminal marker set.
	 * When supplied, the background path registers a marker on
	 * `start.state === "running" && notifyOnCompletion === true`
	 * and consumes the per-job terminal event after the tool
	 * returns. The coordinator owns the lifetime, hold/drain
	 * FIFO, and prompt-bounded wake. This option is OPTIONAL —
	 * production code MUST continue to work when it is omitted
	 * (notify=false is the default and produces zero state
	 * delta).
	 */
	backgroundNotifyCoordinator?: import("./background-notify-coordinator").BackgroundNotifyCoordinator
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * resolve the active owner (sessionId, taskId) at marker
	 * registration time. Returned values must match the
	 * coordinator's owner-key invariants (sessionId + taskId;
	 * NO epoch). The tool calls this synchronously in the
	 * RUNNING branch BEFORE attaching the terminal listener so
	 * the marker is bound to the same owner the rest of the
	 * host sees.
	 */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
	 *
	 * OPTIONAL hook fired at the SAME seam as the marker registration
	 * below — i.e., when `start.state === "running" &&
	 * notifyOnCompletion === true` and the owner is resolvable. The
	 * hook receives the just-allocated `jobId` so the
	 * MessageTranslatorState (the turn-local ownership hint consulted by
	 * the C10 completion-result filter in
	 * `SdkSessionEventCoordinator`) can record which jobs were launched
	 * by THIS turn. The hook is OPTIONAL — production code MUST continue
	 * to work when it is omitted (the BCTPA-P7b RED witness then
	 * remains observable as a degraded mode, mirroring the
	 * `backgroundNotifyCoordinator` option's "fire-and-forget path with
	 * zero state delta" pattern).
	 */
	recordLaunchedBackgroundJob?: (jobId: string) => void
}

// ---------------------------------------------------------------------------
// Foreground execution — VscodeTerminalManager
// ---------------------------------------------------------------------------

function quoteShellArg(arg: string): string {
	if (arg.length === 0) {
		return "''"
	}
	if (!/[\s"'\\$`!&|;<>(){}[\]*?~]/.test(arg)) {
		return arg
	}
	return `'${arg.replace(/'/g, `'\\''`)}'`
}

export function formatCommandForTerminal(command: ShellCommand): string {
	if (typeof command === "string") {
		return command
	}
	if (!("args" in command)) {
		return command.command
	}
	return [command.command, ...(command.args ?? [])].map(quoteShellArg).join(" ")
}

/**
 * Stream the rest of a detached command's output to a log file: write the
 * lines buffered so far, then append each further 'line' event until
 * 'completed'. The write volume is capped at PROCEED_LOG_MAX_BYTES; the
 * stream is closed when the command completes or its process/acquisition
 * fails. Completion covers command end, Ctrl+C, terminal close, and the
 * markerless fallback.
 */
interface DetachedCommandLog {
	path: string
	attach(process: ITerminalProcess): void
	fail(error: unknown): void
}

function createDetachedCommandLog(terminalCommand: string, existingLines: string[]): DetachedCommandLog {
	const logFilePath = ClineTempManager.createTempFilePath("proceed-while-running")
	const stream = fs.createWriteStream(logFilePath, { flags: "a" })
	const sizeCapMessage = `[Log size cap of ${PROCEED_LOG_MAX_BYTES} bytes reached; further output is not logged.]`
	stream.on("error", (error) => {
		Logger.error(`[VscodeRunCommands] Failed writing proceed-while-running log ${logFilePath}:`, error)
	})

	let bytesWritten = 0
	const tryWriteLine = (line: string): boolean => {
		const chunk = `${line}\n`
		const chunkBytes = Buffer.byteLength(chunk)
		if (bytesWritten + chunkBytes > PROCEED_LOG_MAX_BYTES) {
			return false
		}
		bytesWritten += chunkBytes
		stream.write(chunk)
		return true
	}

	let sizeCapReached = !tryWriteLine(`[Running command: ${terminalCommand}]`)
	for (const line of existingLines) {
		if (!tryWriteLine(line)) {
			sizeCapReached = true
			break
		}
	}

	let settled = false
	let removeAttachedListeners = (): void => {}
	const end = (message: string): void => {
		if (settled) {
			return
		}
		settled = true
		removeAttachedListeners()
		// Output obeys the strict cap, but reserve a small bounded allowance for
		// the terminal status so a full log never hides completion or failure.
		stream.write(`${message.slice(0, PROCEED_LOG_FINAL_MESSAGE_MAX_CHARS)}\n`)
		stream.end()
	}

	return {
		path: logFilePath,
		attach: (process) => {
			const onLine = (line: string): void => {
				// Check the cap before writing: a single huge line (e.g. a dumped
				// binary blob or minified bundle) must not blow past the cap.
				if (!tryWriteLine(line)) {
					tryWriteLine(sizeCapMessage)
					process.removeListener("line", onLine)
				}
			}
			const onCompleted = (details?: TerminalCompletionDetails): void => {
				const exitCode = details?.exitCode
				end(
					details?.terminalClosed
						? "[Terminal closed while the command was running; output may be incomplete]"
						: details?.unobservedCommand
							? "[Command completion could not be observed; the command may still be running]"
							: exitCode !== undefined && exitCode !== null
								? `[Command completed with exit code ${exitCode}]`
								: "[Command completed]",
				)
			}
			const onError = (error: Error): void => end(`[Command failed after detaching: ${error.message}]`)
			removeAttachedListeners = () => {
				process.removeListener("line", onLine)
				process.removeListener("completed", onCompleted)
				process.removeListener("error", onError)
			}
			if (sizeCapReached) {
				tryWriteLine(sizeCapMessage)
			} else {
				process.on("line", onLine)
			}
			process.once("completed", onCompleted)
			process.once("error", onError)
		},
		fail: (error) => {
			const message = error instanceof Error ? error.message : String(error)
			end(`[Command failed before log capture completed: ${message}]`)
		},
	}
}

type DetachReason = "user" | "timeout"

function formatDetachedResult(logFilePath: string, output: string, reason: DetachReason): string {
	return [
		reason === "user"
			? "The user chose to proceed while the command is starting or still running in their terminal."
			: `The command was still starting or running after ${FOREGROUND_COMMAND_AUTO_PROCEED_MS / 1000} seconds, so Cline automatically proceeded while leaving it running in the terminal.`,
		`This is partial output; further output is being redirected to this file, which you can read to check progress: ${logFilePath}`,
		output.length > 0 ? `Output so far:\n${output}` : "No output so far.",
	].join("\n")
}

type PreStartControl = "detach" | "abort"

/** Exported for direct unit testing of the CommandExitError/terminalClosed mapping. */
/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01 (RER-01 C1).
 *
 * Resolve the managed job id for the FOREGROUND execution that is completing.
 *
 * The hook is OPTIONAL and resolved at COMPLETION TIME. It is NEVER invented:
 *   - a host that supplies no hook allocates no managed job for the foreground
 *     execution, so there is nothing to cite and the result carries no
 *     identity line;
 *   - a hook that returns an empty or non-string value is treated as "no
 *     managed job";
 *   - a hook that THROWS grants nothing (observation never widens by
 *     accident, and a failure never fails the command).
 */
/**
 * ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01.
 *
 * The toolchain names the frozen dogfood workloads require: Bun, its package
 * runner, Node and Node's package runner. They are the tools whose readiness
 * the diagnostic reports separately; reporting a tool is not a grant to run it
 * and never implies a package, test target or dependency is present.
 *
 * ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01: the single
 * `nix` identity is added to the ordinary readiness roster (mirroring the
 * closed producer catalog). Reporting Nix readiness is strictly weaker than
 * Nix devshell, flake, pin, daemon, store, cache, dependency or test readiness
 * — it is a bounded version-probe status only and confers no execution grant.
 */
export const TOOLCHAIN_READINESS_REQUIRED_TOOLS = ["bun", "bunx", "node", "npx", "nix", "dafny"] as const

/**
 * A non-sensitive package label for the selected working directory: the
 * workspace root is `workspace`, a descendant is its dot-joined relative path,
 * anything else is `external`. No absolute path is ever produced.
 */
function toolchainReadinessPackageIdentity(workspaceRoot: string, commandCwd: string): string {
	if (commandCwd === workspaceRoot) return "workspace"
	const prefix = workspaceRoot.endsWith("/") ? workspaceRoot : `${workspaceRoot}/`
	if (!commandCwd.startsWith(prefix)) return "external"
	const relative = commandCwd.slice(prefix.length).replace(/\/+/g, ".")
	return relative.length === 0 ? "workspace" : relative.slice(0, 64)
}

/**
 * The TRUSTED toolchain configuration revision this host is running under.
 *
 * It is a host-owned, non-sensitive label that changes whenever the trusted
 * toolchain configuration changes, so an observation recorded under an older
 * revision is INVALIDATED rather than reused. It is deliberately NOT derived
 * from the command, the repository, the IDE parent process or the build shell.
 */
export function resolveToolchainConfigurationRevision(): string {
	// The runtime profile is the only approved host configuration identity that
	// exists today for toolchain selection; it is host-owned and fail-closed.
	const profile = process.env.CLINEMM_RUNTIME_PROFILE?.trim()
	return profile && /^[A-Za-z0-9._:-]{1,32}$/.test(profile) ? `profile:${profile}` : "profile:default"
}

/**
 * ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01.
 *
 * The execution environment label the AA-05-24 consumer resolves for a
 * foreground command in THIS host. Shared so the verification PRODUCER records
 * an observation under exactly the label the CONSUMER will request: a matching
 * observation can then support a positive status and a mismatched one cannot.
 */
export function resolveToolchainExecutionEnvironment(profileId: string): string {
	return isStandaloneHost() ? "standaloneTerminal" : profileId ? `vscodeTerminal:${profileId}` : "vscodeTerminal"
}

/**
 * The AA-05-24 execution context for a verification of the explicitly
 * configured toolchain in the selected execution context.
 *
 * It reuses the SAME host labels the consumer uses and performs NO probe, NO
 * subprocess and NO filesystem read. The selected package identity is the
 * workspace itself (`workspace`): the operator action verifies the toolchain of
 * the selected execution context, not of an arbitrary descendant directory.
 */
export function resolveToolchainVerificationContext(
	workspaceRoot: string,
): import("./toolchain-readiness-diagnostic").ToolchainExecutionContext {
	const profileId = StateManager.get().getGlobalSettingsKey("defaultTerminalProfile") || "default"
	return {
		environment: resolveToolchainExecutionEnvironment(profileId),
		packageIdentity: toolchainReadinessPackageIdentity(workspaceRoot, workspaceRoot),
		configurationRevision: resolveToolchainConfigurationRevision(),
	}
}

/**
 * Build the context-bound readiness request for one foreground execution from
 * the trusted host context the tool already holds. NO observation is invented:
 * the host supplies observations only through `getToolchainReadinessObservations`,
 * and with none supplied every tool is truthfully UNKNOWN with one operator
 * next step. PURE: no probe, no subprocess, no filesystem read.
 */
function buildToolchainReadinessRequest(input: {
	workspaceRoot: string
	commandCwd: string
	environment: string
	configurationRevision: string
	getToolchainReadinessObservations?: (() => readonly unknown[] | undefined) | undefined
	/**
	 * ACT-CLINEMM-AA-05-32-C3-C2: the launch this request describes hands the
	 * command to a boundary that decides its own environment (the VS Code
	 * terminal), so the host holds NO captured launch material to bind.
	 */
	effectiveContextUnestablished?: boolean
}): ToolchainReadinessRequest {
	let observations: readonly unknown[] | undefined
	if (typeof input.getToolchainReadinessObservations === "function") {
		try {
			observations = input.getToolchainReadinessObservations()
		} catch {
			observations = undefined
		}
	}
	// ACT-CLINEMM-AA-05-32-C3-C2 (W1 N1/N2 RED): AA-05-32-C3-C1 had the ordinary
	// side state the HOST PROVIDER'S memoised snapshot binding at completion
	// time. W1 MEASURED that this launch is `runCommand(terminalInfo, command)`
	// — two arguments; no environment and no binding cross that boundary — so
	// the stated binding was never the context the child actually consumed, and
	// a label-identical DIFFERENT context was promoted KNOWN_AVAILABLE. A launch
	// whose boundary decides its own environment is therefore declared
	// UNESTABLISHED and readiness is withheld, never promoted from a snapshot.
	return {
		tools: TOOLCHAIN_READINESS_REQUIRED_TOOLS,
		context: {
			environment: input.environment,
			packageIdentity: toolchainReadinessPackageIdentity(input.workspaceRoot, input.commandCwd),
			configurationRevision: input.configurationRevision,
			...(input.effectiveContextUnestablished === true ? { effectiveContextUnestablished: true } : {}),
		},
		observations: observations ?? [],
		now: Date.now(),
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	}
}

/**
 * Resolve the readiness status lines for a completing command. Absent hook,
 * throwing hook or malformed request yield NO lines (never a false status and
 * never a failed command); the diagnostic never widens by accident.
 */
function resolveToolchainReadinessLines(
	getToolchainReadiness: (() => ToolchainReadinessRequest | undefined) | undefined,
): string | undefined {
	if (typeof getToolchainReadiness !== "function") return undefined
	let request: ToolchainReadinessRequest | undefined
	try {
		request = getToolchainReadiness()
	} catch {
		return undefined
	}
	if (request === undefined || request === null) return undefined
	try {
		return formatToolchainReadinessStatusLines(deriveContextBoundToolchainReadiness(request))
	} catch {
		return undefined
	}
}

function resolveForegroundManagedJobId(options: {
	readonly getForegroundManagedJobId?: (() => string | undefined) | undefined
}): string | undefined {
	const resolve = options.getForegroundManagedJobId
	if (typeof resolve !== "function") return undefined
	let jobId: string | undefined
	try {
		jobId = resolve()
	} catch {
		return undefined
	}
	if (typeof jobId !== "string") return undefined
	const trimmed = jobId.trim()
	return trimmed.length > 0 ? trimmed : undefined
}

export async function executeForeground(
	command: ShellCommand,
	cwd: string,
	terminalManager: VscodeTerminalManager,
	maxOutputChars: number,
	abortSignal?: AbortSignal,
	foregroundCommands?: SdkForegroundCommandCoordinator,
	terminalProfileId?: string,
	/**
	 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
	 *
	 * The established trace-observation channel from the tool context. It
	 * carries the runtime-owned sink + identity + the command's positional
	 * index. The foreground terminal's completion details are the ONLY
	 * authority for this command's process outcome, so the observation is
	 * reported HERE — at the boundary where the exit code is first known.
	 */
	observationMetadata?: Record<string, unknown>,
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
	 *
	 * Receives the command's RAW output — BEFORE the model-visible
	 * truncation — so the host can observe filesystem permission
	 * failures that would otherwise be elided.
	 *
	 * The callback is a pure observer: it may not alter the command's
	 * exit classification, its output, or its approval semantics.
	 *
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D3):
	 * `outputDropped` reports that the host already DROPPED part of this
	 * command's output before the observation seam could see it. The
	 * coverage is then `partial`, never `available`.
	 */
	captureRawOutput?: (rawOutput: string, outputDropped?: boolean) => void,
	/**
	 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01 (RER-01 C1).
	 *
	 * The managed job id for this foreground execution, when the host
	 * allocated one. Resolved at COMPLETION TIME and NEVER invented — see
	 * `resolveForegroundManagedJobId`. When it is absent the foreground
	 * terminal result carries no identity line, which is the truthful state
	 * for a foreground terminal that is not a managed job.
	 */
	getForegroundManagedJobId?: () => string | undefined,
	/**
	 * ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01.
	 *
	 * Resolves the CONTEXT-BOUND toolchain readiness status for this foreground
	 * execution at COMPLETION TIME. Purely additive: it classifies host-held
	 * readiness evidence, changes no exit code, error class, output, approval
	 * or environment, and performs no probe, no discovery and no execution.
	 */
	getToolchainReadiness?: () => ToolchainReadinessRequest | undefined,
): Promise<string> {
	const terminalCommand = formatCommandForTerminal(command)

	// "Proceed While Running": register a per-invocation handle so the user can
	// detach this command. If they do not act, automatically detach after 300
	// seconds so a long-running command cannot block the agent turn indefinitely.
	// Detaching redirects the remaining output to a log file and resolves the
	// awaited promise; the command keeps running in the user's terminal (and the
	// terminal stays busy until it completes).
	//
	// Registered BEFORE terminal acquisition so every command in a parallel
	// run_commands batch is registered before the user can click the button.
	// A command still awaiting its terminal when the user detaches records the
	// request and applies it the moment its process starts — otherwise that
	// late command would re-block the turn the button just released.
	const state: { phase: "waiting" | "started" | "detached" | "aborted" } = { phase: "waiting" }
	let detachedLog: DetachedCommandLog | undefined
	let detachReason: DetachReason | undefined
	let applyDetach: ((reason: DetachReason) => void) | undefined
	let resolvePreStartControl!: (control: PreStartControl) => void
	const preStartControl = new Promise<PreStartControl>((resolve) => {
		resolvePreStartControl = resolve
	})
	const requestDetach = (reason: DetachReason): void => {
		if (state.phase === "waiting") {
			state.phase = "detached"
			detachReason = reason
			detachedLog = createDetachedCommandLog(terminalCommand, [])
			if (reason === "user") {
				telemetryService.captureTerminalUserIntervention(TerminalUserInterventionAction.PROCESS_WHILE_RUNNING, "vscode")
			}
			resolvePreStartControl("detach")
		} else if (state.phase === "started") {
			applyDetach?.(reason)
		}
	}
	const unregister = foregroundCommands?.register({
		detach: () => requestDetach("user"),
	})
	const autoProceedTimer = setTimeout(() => requestDetach("timeout"), FOREGROUND_COMMAND_AUTO_PROCEED_MS)
	const onAbort = (): void => {
		if (state.phase === "waiting") {
			state.phase = "aborted"
			resolvePreStartControl("abort")
		} else if (state.phase === "started") {
			applyAbort?.()
		}
	}
	let applyAbort: (() => void) | undefined
	abortSignal?.addEventListener("abort", onAbort, { once: true })
	if (abortSignal?.aborted) {
		onAbort()
	}

	try {
		const terminalPromise = terminalManager.getOrCreateTerminal(cwd, terminalProfileId)
		const startDetached = (terminalInfo: Awaited<typeof terminalPromise>, log: DetachedCommandLog): void => {
			try {
				const process = terminalManager.runCommand(terminalInfo, terminalCommand)
				log.attach(process)
				void process.catch((error) => log.fail(error))
				process.detach()
			} catch (error) {
				log.fail(error)
			}
		}
		const acquisition = terminalPromise.then(
			(terminalInfo) => ({ type: "terminal" as const, terminalInfo }),
			(error: unknown) => ({ type: "error" as const, error }),
		)
		const finishDetachedAcquisition = (outcome: Awaited<typeof acquisition>, log: DetachedCommandLog): void => {
			if (outcome.type === "terminal") {
				startDetached(outcome.terminalInfo, log)
			} else {
				log.fail(outcome.error)
			}
		}
		const finishAbortedAcquisition = (outcome: Awaited<typeof acquisition>): void => {
			if (outcome.type === "terminal") {
				terminalManager.releaseTerminalReservation(outcome.terminalInfo)
			}
		}
		const firstOutcome = await Promise.race([
			acquisition,
			preStartControl.then((control) => ({ type: "control" as const, control })),
		])

		if (firstOutcome.type === "control") {
			if (firstOutcome.control === "abort") {
				// Acquisition is already in flight and may return a synchronously
				// reserved terminal after this tool result settles. Consume it so a
				// pre-start cancellation cannot leave that terminal permanently busy.
				void acquisition.then(finishAbortedAcquisition)
				throw new Error("Command execution aborted")
			}

			const log = detachedLog
			if (!log) {
				throw new Error("Detached command log was not initialized")
			}
			void acquisition.then((outcome) => finishDetachedAcquisition(outcome, log))
			return formatDetachedResult(log.path, "", detachReason ?? "timeout")
		}

		// Acquisition and a user action can resolve in the same microtask turn.
		// Re-check the invocation phase after the await so an already-queued
		// terminal outcome cannot overwrite a detach or abort that happened while
		// the promise continuation was pending.
		if (state.phase === "aborted") {
			finishAbortedAcquisition(firstOutcome)
			throw new Error("Command execution aborted")
		}
		if (state.phase === "detached") {
			const log = detachedLog
			if (!log) {
				throw new Error("Detached command log was not initialized")
			}
			finishDetachedAcquisition(firstOutcome, log)
			return formatDetachedResult(log.path, "", detachReason ?? "timeout")
		}
		if (firstOutcome.type === "error") {
			throw firstOutcome.error
		}

		state.phase = "started"
		const { terminalInfo } = firstOutcome

		const process = terminalManager.runCommand(terminalInfo, terminalCommand)
		const outputLines: string[] = []
		let droppedLines = 0

		// Accumulate output lines to return the full output once the command completes.
		// The chat shows command output at completion, not incrementally.
		//
		// This is a second buffer on top of the process's own `fullOutput` (capped at
		// MAX_FULL_OUTPUT_SIZE — see VscodeTerminalProcess), so it needs its own cap:
		// a long-running command emitting many lines must not accumulate them here
		// without bound. Once the cap is hit, keep only the head and tail — matching
		// truncateCommandOutput's own head/tail strategy below — since build/test
		// failures usually appear at the end of output.
		const maxBufferedLines = MAX_UNRETRIEVED_LINES
		const bufferLine = (line: string): void => {
			if (outputLines.length < maxBufferedLines) {
				outputLines.push(line)
			} else {
				outputLines.shift()
				outputLines.push(line)
				droppedLines++
			}
		}
		process.on("line", bufferLine)

		try {
			applyAbort = () => {
				// A cancelled task must actually stop the running command, not just
				// stop observing it. VS Code has no API to kill a terminal's
				// foreground process, so send Ctrl+C (SIGINT) before detaching our
				// listeners; continue() alone would leave the command running in the
				// user's terminal after cancellation.
				try {
					terminalManager.sendInterrupt(terminalInfo)
				} catch (error) {
					Logger.warn(
						`[VscodeRunCommands] Failed to interrupt command on cancellation: ${
							error instanceof Error ? error.message : String(error)
						}`,
					)
				}
				process.continue()
			}

			applyDetach = (reason) => {
				if (detachedLog !== undefined) {
					return
				}
				detachReason = reason
				detachedLog = createDetachedCommandLog(terminalCommand, outputLines)
				detachedLog.attach(process)
				if (reason === "user") {
					telemetryService.captureTerminalUserIntervention(
						TerminalUserInterventionAction.PROCESS_WHILE_RUNNING,
						"vscode",
					)
				}
				// detach() flushes any partial line (reaching both bufferLine and
				// the log) before resolving the awaited promise. After that the
				// partial output is final: stop buffering so the remaining
				// (log-only) output doesn't mutate outputLines while it's read.
				process.detach()
				process.removeListener("line", bufferLine)
			}

			// Wait for completion (or detach, which also resolves the promise)
			await process

			if (abortSignal?.aborted) {
				throw new Error("Command execution aborted")
			}

			const bufferedOutput =
				droppedLines > 0
					? [...outputLines, `\n... (${droppedLines} earlier lines dropped) ...\n`].join("\n")
					: outputLines.join("\n")
			// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
			//
			// The filesystem-permission observation is captured HERE —
			// BEFORE the model-visible truncation — so a denial in the
			// elided middle is still observed. The capture is a
			// host-side read of the command's own output; it does not
			// change the command's exit classification, its approval
			// semantics, or the output the model receives.
			captureRawOutput?.(bufferedOutput, droppedLines > 0)
			const output = truncateCommandOutput(bufferedOutput.trim(), {
				maxChars: maxOutputChars,
			})

			if (detachedLog !== undefined) {
				return formatDetachedResult(detachedLog.path, output, detachReason ?? "timeout")
			}

			const completionDetails = process.getCompletionDetails?.()

			// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01:
			//
			// The terminal's completion details are the ONLY authority for
			// this command's PROCESS outcome, so the observation is
			// reported HERE — at the boundary where the exit code first
			// becomes known.
			//
			// The classification is EXACTLY the distinction the source can
			// make:
			//
			//   - terminal closed mid-command → `unknown` (no exit code was
			//     observed, and the command did NOT exit cleanly);
			//   - completion could not be observed → `unknown` (the command
			//     may still be running; it is NOT an exit);
			//   - an exit code was observed  → `exited` with that EXACT
			//     code;
			//   - completion observed but no exit code → `unknown` with NO
			//     exit code (never 0).
			//
			// A synthesized `CommandExitError(1)` is NOT process evidence:
			// the `1` in those two branches is a wrapper convention, not an
			// observed exit code, so it is NEVER reported as one.
			const observedExitCode = completionDetails?.exitCode
			const foregroundTerminalState = completionDetails?.terminalClosed
				? "unknown"
				: completionDetails?.unobservedCommand
					? "unknown"
					: observedExitCode !== undefined && observedExitCode !== null
						? "exited"
						: "unknown"
			reportCommandProcessObservation(
				observationMetadata,
				{
					terminalState: foregroundTerminalState,
					exitCode: foregroundTerminalState === "exited" ? observedExitCode : undefined,
					signal: completionDetails?.signal ?? undefined,
				},
				"foreground",
				"foreground_terminal_completion",
			)

			// A terminal closed mid-command has no exit code and no reliable output —
			// whatever the command was doing (e.g. running a test suite) was interrupted,
			// so this must never look like success to the agent.
			if (completionDetails?.terminalClosed) {
				const result =
					output.length > 0
						? `[Terminal closed while the command was running; output may be incomplete]\n${output}`
						: "[Terminal closed while the command was running; no output was captured]"
				throw new CommandExitError(1, result)
			}

			if (completionDetails?.unobservedCommand) {
				const disposition = getUnobservedTerminalCommandDisposition(completionDetails.unobservedCommand)
				const lifecycle =
					disposition === "disposeBeforeNextTerminalAcquisition"
						? "The terminal remains open for now, but starting another foreground command will attempt to close it, stopping the command if it is still running."
						: "The terminal has been left open and will not be closed automatically."
				const result =
					output.length > 0
						? `[Command completion could not be observed; the command may still be running and must not be assumed to have succeeded. ${lifecycle}]\n${output}`
						: `[Command completion could not be observed; the command may still be running and must not be assumed to have succeeded. ${lifecycle}]`
				throw new CommandExitError(1, result)
			}

			// Plumb the exit code from onDidEndTerminalShellExecution through to the tool
			// result. When shell integration reports a non-zero exit code, throw
			// CommandExitError so the SDK's shell tool wrapper marks the result as
			// `success: false` and includes the exit code in the error message —
			// matching the background (child_process) executor's behavior.
			// If no exit code was captured after an observed completion, return the
			// output as-is. Unobserved completion is handled explicitly above.
			const exitCode = completionDetails?.exitCode
			if (exitCode !== undefined && exitCode !== null && exitCode !== 0) {
				// ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01:
				// additive host-owned diagnostic on the observed terminal result.
				// It classifies the already-observed outcome; it changes no exit
				// code, error class, authorization or environment. The raw
				// output text is UNTRUSTED and is only used to classify what the
				// command REPORTED (never to establish readiness).
				const diagnosticLine = appendToolchainDiagnosticLine({
					terminalState: "exited",
					exitCode,
					output: bufferedOutput,
				})
				// ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01:
				// the per-tool, CONTEXT-BOUND readiness status for the environment
				// this command actually ran in. Reported separately from the
				// attempt outcome above: a ready tool is not an invocation, and
				// an invocation is not a test result. Purely additive status text.
				const readinessLines = resolveToolchainReadinessLines(getToolchainReadiness)
				const additiveLines = [diagnosticLine, readinessLines].filter((line): line is string => Boolean(line))
				const additive = additiveLines.length > 0 ? `\n${additiveLines.join("\n")}` : ""
				const result =
					output.length > 0
						? `[Command exited with code ${exitCode}]\n${output}${additive}`
						: `[Command exited with code ${exitCode}]${additive}`
				throw new CommandExitError(exitCode, result)
			}

			// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01
			// (RER-01 C1): the foreground TERMINAL result must expose a
			// referenceable identity.
			//
			// The ledger advertises the reference syntax
			// `command-job:<jobId>` — "the job id is shown in the command's
			// tool result". The BACKGROUND path exposes the job id (the
			// `runningPayload` envelope, and the fast-path terminal result).
			// The FOREGROUND path did NOT: it returned bare stdout, so the
			// model could never construct the reference it was told to cite,
			// and the capability was unreachable for exactly the commands the
			// model runs most often.
			//
			// The foreground terminal is NOT managed by `CommandJobManager`, so
			// it has NO job id. What it DOES have is the terminal identity the
			// foreground command coordinator owns. Rather than invent a second
			// evidence carrier, the foreground result advertises the
			// REFERENCE FORM that IS resolvable for it — and the honest answer
			// for the foreground path is that a foreground terminal result is
			// NOT a `CommandJobManager` runtime observation, so it carries the
			// job-id line only when the host actually allocated a managed job
			// for this execution.
			//
			// `getForegroundJobId` is the host-supplied hook that reports the
			// managed job id for THIS foreground execution, when one exists.
			// It is resolved at call time and NEVER invented: a host that
			// allocates no managed job returns undefined, and the result then
			// carries no identity line at all — the truthful state.
			// ACT-CLINEMM-ESPC-03-C1 (C01) — THE TRUSTED TERMINAL OBSERVATION
			// IDENTITY.
			//
			// THIS IS THE BOUNDARY THAT JOINTLY KNOWS:
			//   - TERMINALITY and POSITIVITY: the terminal's completion
			//     details were observed, the command did not detach
			//     (`detachedLog === undefined`), the terminal did not close
			//     mid-command, completion was not unobserved and the observed
			//     exit code is exactly 0 — every other outcome threw above;
			//   - the RAW delivered content: `output` is the command's own
			//     stdout/stderr, BEFORE this host appends its volatile
			//     `[command-job-id] <id>` presentation line below.
			//
			// The identity is therefore a STABLE CONTENT DIGEST: the same
			// delivered observation obtained by two different managed-job
			// occurrences is the SAME evidence. The presentation line is
			// still appended byte-for-byte — the job reference is never
			// deleted to hide the defect.
			//
			// ABSENCE IS "NOT ESTABLISHED": a non-zero exit, a cancelled or
			// detached or unobserved completion, a spawn failure and the
			// background RUNNING handoff report NOTHING here.
			// ACT-CLINEMM-ESPC-03-C1-C8 (R23) — THE COMPLETENESS GUARD ON THE
			// FOREGROUND TRUSTED OBSERVATION IDENTITY.
			//
			// A positive terminal outcome over output the host ITSELF dropped
			// (`droppedLines > 0` — the buffered-line cap) or ELIDED
			// (`truncateCommandOutput` changed the delivered content) is NOT a
			// COMPLETE delivered observation. Digesting those partial bytes
			// would admit a trusted identity for a view the command never
			// delivered in full, and would credit NOVELTY to an incomplete
			// observation.
			//
			// Both conjuncts are the INCUMBENT host's own facts — the drop
			// counter this executor owns and the equality of the delivered
			// content with the pre-truncation content. No new state, no new
			// protocol and no change to the delivered bytes, the exit
			// classification, the job reference or the command's execution:
			// only the ADMISSION of the identity is withheld.
			const foregroundObservationComplete = droppedLines === 0 && output === bufferedOutput.trim()
			if (foregroundTerminalState === "exited" && observedExitCode === 0 && foregroundObservationComplete) {
				reportObservation(readObservationFactReporter(observationMetadata), {
					observationId: digestObservation(output),
				})
			}
			const foregroundJobId = resolveForegroundManagedJobId({
				getForegroundManagedJobId,
			})
			if (foregroundJobId !== undefined) {
				return `${output}\n[command-job-id] ${foregroundJobId}`
			}
			return output
		} finally {
			process.removeListener("line", bufferLine)
		}
	} finally {
		clearTimeout(autoProceedTimer)
		abortSignal?.removeEventListener("abort", onAbort)
		unregister?.()
	}
}

// ---------------------------------------------------------------------------
// Tool factory
// ---------------------------------------------------------------------------

/**
 * The shell selected by the user's terminal profile setting at one moment:
 * the profile ID for foreground terminal creation and the shell executable
 * it resolves to for background spawning and description building.
 */
interface ShellSnapshot {
	profileId: string
	shell: string
}

/** Resolves the shell the user's terminal profile setting selects right now. */
function takeShellSnapshot(): ShellSnapshot {
	// The setting is typed string, but guard empty values the same way the
	// settings handlers do (they skip persisting "" but older stores may hold one).
	const profileId = StateManager.get().getGlobalSettingsKey("defaultTerminalProfile") || "default"
	return { profileId, shell: getShellForProfile(profileId) }
}

/**
 * Creates the custom `run_commands` tool for the VSCode extension.
 *
 * This tool suppresses and replaces the SDK's built-in `run_commands` tool.
 * The terminal execution mode is captured when the session's tool set is
 * built; switching modes rebuilds the active SDK session so the tool timeout
 * and execution path follow it.
 *
 * The shell is snapshotted each time the runtime reads the tool description,
 * which happens when a model request is built. Tool calls produced by that
 * request execute with the same snapshot, so changing the terminal profile
 * while the model is generating does not change the shell under commands the
 * model has already planned: the new shell is named in the next request (the
 * one carrying these tool results) and used by the commands it produces.
 */
export function createVscodeRunCommandsTool(options: VscodeRunCommandsToolOptions): AgentTool<unknown, unknown> {
	const state = { snapshot: takeShellSnapshot() }
	// ACT-CLINEMM-ACE-02-STRUCTURED-COMMAND-ADMISSION-AND-EXECUTION-AUTHORITY-CONSERVATION-01:
	//
	// The direct-argv model contract is bound to the HOST-SELECTED BACKGROUND
	// EXECUTION ROUTE and to no other one. That route's receiving path
	// (`CommandJobManager.start`) already consumes a structured invocation as
	// executable + argv with NO shell rendering — the shape it has always
	// received from internal callers. The foreground terminal route renders
	// shell text (`formatCommandForTerminal`), so it must NOT be registered
	// with the direct-argv contract: a newly admitted `{command, args}` entry
	// would otherwise be silently reinterpreted as shell text.
	const executionMode = options.vscodeTerminalExecutionMode ?? "vscodeTerminal"
	const tool = createShellTool(createVscodeShellExecutor(options, state), {
		cwd: options.cwd,
		bashTimeoutMs: options.bashTimeoutMs,
		shell: () => {
			state.snapshot = takeShellSnapshot()
			return state.snapshot.shell
		},
		directArgvAdmission: executionMode === "backgroundExec",
	})
	// ACT-CLINEMM-INVALID-TOOL-INPUT-PREAPPROVAL01: `createShellTool` now
	// returns `AgentTool<RunCommandsInput, ToolOperationResult[]>`. The
	// public surface here is intentionally `AgentTool<unknown, unknown>`
	// because the SDK runtime treats tool inputs as `unknown` at the
	// boundary. The narrow type is preserved on the runtime side via the
	// `validateInput` method that the canonical schema produces.
	return tool as AgentTool<unknown, unknown>
}

function createVscodeShellExecutor(options: VscodeRunCommandsToolOptions, state: { snapshot: ShellSnapshot }): ShellExecutor {
	const { cwd, getTerminalManager } = options
	const executionMode = options.vscodeTerminalExecutionMode ?? "vscodeTerminal"
	const terminalType = isStandaloneHost() ? "standalone" : "vscode"

	// Lazy-init terminal manager reference
	let terminalManager: VscodeTerminalManager | undefined

	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
	//
	// The filesystem-permission observation capture.
	//
	// The capture is a PURE OBSERVER over the command's own output. It
	// never alters the command's exit classification, its output, its
	// approval semantics or its telemetry.
	//
	// The identity it files under is the AUTHORITATIVE one:
	//   - `taskId` — the active owner (session + task) resolved by the
	//     host; a command with no resolvable owner is NOT filed (an
	//     observation that cannot be correlated to a task would be
	//     un-ownable evidence).
	//   - `commandId` — the runtime-stamped tool-call identity plus the
	//     command's positional index, so the SAME receipt is never
	//     counted twice.
	//
	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2):
	// the identity of ONE command receipt, derived from the runtime-stamped
	// tool-call identity plus the command's positional index.
	const resolveCommandId = (metadata: Record<string, unknown> | undefined): string | undefined => {
		const identity = metadata?.[EDIT_OBSERVATION_IDENTITY_METADATA_KEY] as Record<string, unknown> | undefined
		const toolCallId = typeof identity?.toolCallId === "string" ? identity.toolCallId : undefined
		const rawIndex = metadata?.[COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY]
		const commandIndex = typeof rawIndex === "number" ? rawIndex : undefined
		return toolCallId
			? commandIndex !== undefined
				? `${toolCallId}#${commandIndex}`
				: toolCallId
			: commandIndex !== undefined
				? `command#${commandIndex}`
				: undefined
	}

	// ACT-...-CORRECTION-01 (F2): THE SINGLE EXACTLY-ONCE FORWARDING BOUNDARY.
	//
	// Both capture paths — the RAW OUTPUT (textual) path and the STRUCTURED
	// EXECUTION ERROR path — hand their newly retained observations to this
	// one forwarder. Pre-repair the structured path's retained set was
	// discarded here, so a structured denial reached the completion report but
	// never the consolidated Flight Recorder, and the two disagreed.
	//
	// The SAME retained observations are reported through the EXISTING
	// command-process observation channel (the same sink, the same
	// runtime-stamped identity, the same recorder). No second export
	// mechanism is introduced.
	const permissionObservationForwarder = (
		metadata: Record<string, unknown> | undefined,
	): FilesystemPermissionObservationForwarder => {
		return (observation) => {
			reportFilesystemPermissionObservation(metadata, {
				...(observation.errno !== undefined ? { errno: observation.errno } : {}),
				...(observation.operation !== undefined ? { operation: observation.operation } : {}),
				...(observation.path !== undefined ? { displayPath: abbreviateHomePath(observation.path) } : {}),
				attribution: observation.attribution,
				evidence: observation.evidence,
			})
		}
	}

	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2):
	// capture a REAL structured EXECUTION error (a host filesystem error
	// carrying a real errno) as a structured permission observation.
	//
	// The attribution is derived from the error's OWN errno inside the
	// runtime — never asserted here — so this hook cannot mislabel a host
	// filesystem failure as a sandbox denial. (F2: the errno cannot establish
	// an AUTHORITY either, so EACCES/EPERM are recorded honestly as
	// `unknown`.)
	const captureStructuredFailure = (
		error: unknown,
		context?: { metadata?: Record<string, unknown> },
		admittedTaskId?: string,
	): void => {
		try {
			const taskId = admittedTaskId ?? options.resolveActiveOwner?.()?.taskId
			if (!taskId) return
			const commandId = resolveCommandId(context?.metadata)
			if (!commandId) return
			filesystemPermissionObservationRuntime.captureStructuredExecutionError({
				taskId,
				admittedTaskId,
				commandId,
				error,
				forward: permissionObservationForwarder(context?.metadata),
			})
		} catch {
			// An observation failure must never affect command execution.
		}
	}

	// The capture NEVER throws into the command path: a failure to
	// observe must not break command execution.
	//
	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D4):
	// the observation is filed under the task that OWNED the command at
	// ADMISSION. `admittedTaskId` is that identity; it is captured by the
	// caller BEFORE the command starts and is therefore immune to a task
	// switch between admission and delivery. The delivery-time owner is
	// used ONLY as a fallback when no admission identity was captured.
	//
	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D2):
	// only the observations NEWLY retained by this capture are forwarded
	// to the Flight Recorder. The predecessor re-forwarded every retained
	// observation of the command on every capture, so a replayed receipt
	// was forwarded twice.
	const captureRawOutput = (
		rawOutput: string,
		context?: { metadata?: Record<string, unknown> },
		admitted?: { taskId?: string; outputDropped?: boolean },
	): void => {
		try {
			const owner = options.resolveActiveOwner?.()
			const taskId = admitted?.taskId ?? owner?.taskId
			if (!taskId) {
				// Un-ownable observation: skip rather than mis-file it.
				return
			}
			const metadata = context?.metadata
			const identity = metadata?.[EDIT_OBSERVATION_IDENTITY_METADATA_KEY] as Record<string, unknown> | undefined
			const toolCallId = typeof identity?.toolCallId === "string" ? identity.toolCallId : undefined
			const rawIndex = metadata?.[COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY]
			const commandIndex = typeof rawIndex === "number" ? rawIndex : undefined
			const commandId = toolCallId
				? commandIndex !== undefined
					? `${toolCallId}#${commandIndex}`
					: toolCallId
				: commandIndex !== undefined
					? `command#${commandIndex}`
					: undefined
			if (!commandId) {
				// Without a command identity the receipt cannot be
				// de-duplicated, so nothing is filed.
				return
			}
			const added = filesystemPermissionObservationRuntime.captureCommandOutput({
				taskId,
				admittedTaskId: admitted?.taskId,
				commandId,
				output: rawOutput,
				...(admitted?.outputDropped === true ? { outputDropped: true } : {}),
				// ACT-...-CORRECTION-01 (F2): the SAME forwarding boundary as
				// the structured path. Only the NEWLY retained observations
				// reach it — forwarding the whole retained set on every
				// capture double-counted a replayed receipt.
				forward: permissionObservationForwarder(metadata),
			})
			void added
		} catch {
			// An observation failure must never affect command execution.
		}
	}

	// ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 (W4.3):
	// The capacity/obligation-state revision observed at the last
	// admission refusal. It is the progress token for the refusal
	// path: a refusal that observes an UNCHANGED revision is not
	// progress and escalates to the explicit blocked disposition
	// instead of starting another autonomous recovery episode.
	let lastCapacityRecoveryRevision: number | undefined
	// ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 (P1):
	// the recovery-availability revision observed at the last refusal.
	// It is part of the relevant state: a refusal that observed a
	// CHANGED recovery revision has made genuine progress.
	let lastCapacityRecoveryAvailabilityRevision: number | undefined

	return async (command, commandCwd, context): Promise<string> => {
		Logger.log(`[VscodeRunCommands] Executing command in ${executionMode} mode`)

		// Execute with the shell named in the model request that produced this
		// tool call, not the setting's current value (see createVscodeRunCommandsTool).
		const { profileId, shell } = state.snapshot

		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D4):
		// the AUTHORITATIVE owner of this command, resolved at ADMISSION.
		//
		// The task that owns a command is decided when the command is
		// admitted. Between admission and delivery the active task can
		// change (a task switch, a resumed task, a cleared task). Filing the
		// observation under the DELIVERY-time owner would attribute the
		// command's failure to a task that never ran it.
		const admittedOwner = options.resolveActiveOwner?.()
		const admittedTaskId = admittedOwner?.taskId

		if (executionMode === "backgroundExec") {
			// Background path — host-owned supervised execution.
			//
			// WAIT_BUDGET_MS (default 15s) controls how long this tool
			// invocation waits before returning control to the model.
			// Expiry does NOT terminate the process — the tool returns
			// RUNNING + jobId.
			//
			// EXECUTION_DEADLINE_MS (default 10 min) is the host-owned
			// maximum lifetime. Expiry terminates the owned process tree
			// and records DEADLINE_EXCEEDED. The model may follow up via
			// the `command_status` tool.
			//
			// The job manager is required for this path; if the host did
			// not provide one, we fail loudly (this branch is gated by the
			// builder that supplies the manager).
			const manager = options.commandJobManager
			if (!manager) {
				throw new Error("[VscodeRunCommands] backgroundExec mode requires commandJobManager")
			}
			const waitBudgetMs = options.backgroundWaitBudgetMs ?? DEFAULT_WAIT_BUDGET_MS
			const executionDeadlineMs = options.backgroundExecutionDeadlineMs ?? DEFAULT_EXECUTION_DEADLINE_MS
			// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: lifecycle callback. Fires
			// once when the tool returns RUNNING (with the active jobId) and
			// again when the command reaches a terminal state on the same call
			// (with undefined). The host owns the projection — the projection
			// is dead state until this fires.
			//
			// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
			// (correction01 / Factory
			// HALT_TERMINAL_CARD_MULTI_JOB_PROJECTION_FALSE_GREEN):
			// the terminal notification MUST carry the terminating
			// jobId (and the exact terminal reason) so the host
			// projection can flip a SINGLE job in a multi-job
			// session. The previous implementation fired
			// `(false, undefined)` ONLY on the >0->0 cardinal
			// transition, which silently left every other running
			// sibling in "running" state forever. The new contract:
			//   (true,  jobId)                → states[jobId] = "running"
			//   (false, jobId, terminalState) → states[jobId] = terminalState
			//                                    (e.g. "exited",
			//                                    "cancelled",
			//                                    "deadline_exceeded")
			// The aggregate >0->0 signal is derived by the host from
			// the count of "running" entries in the map; BTCONT is
			// gated on the derived scalar in the same way it was
			// gated on the >0->0 flip before.
			const notifyBackgroundStateChange = (
				running: boolean,
				jobId: string | undefined,
				terminalState?: Exclude<CommandJobState, "running">,
				ownerSessionId?: string,
			): void => {
				// ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
				// BJLA diagnostic — capture `background_state_change_published`
				// BEFORE invoking the host's projection callback. This is the
				// load-bearing T-projection timestamp for the LA3
				// discriminator (runner publishes `false` but UI projection
				// stays `true`). The manager-instance identity is the
				// correlation token for LA2 / LA5. No semantic delta when
				// capture is OFF.
				captureBackgroundJobLivenessAuthorityRecord({
					event: "background_state_change_published",
					capturedAt: Date.now(),
					managerInstance: getDiagnosticManagerId(manager),
					running,
					jobId: jobId ?? null,
				})
				try {
					options.onBackgroundStateChange?.(running, jobId, terminalState, undefined, ownerSessionId)
				} catch (error) {
					Logger.warn(
						`[VscodeRunCommands] onBackgroundStateChange callback threw (running=${running}, jobId=${jobId}, terminalState=${terminalState ?? "n/a"}): ${
							error instanceof Error ? error.message : String(error)
						}`,
					)
				}
			}

			let start: Awaited<ReturnType<typeof manager.start>> | undefined
			// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION:
			// Reserve 1 observation-capacity slot BEFORE
			// `manager.start()` is called. The reservation is the
			// load-bearing seam: if the BCB cannot guarantee a
			// backing slot for the eventual obligation, the
			// command MUST NOT be launched (HTEC01 design
			// blocker / CORR04 documented this as the bounded
			// repair). The reservation is released on:
			//   - fast-path terminal in-band (no obligation)
			//   - launch failure (no job exists)
			//   - successful consumption (Path A/B/C/C')
			//   - coordinator disposal
			// The reservation is attached to the jobId on
			// `registerMarker` (notify=true) or
			// `recordNonNotifyTerminalObservation` (notify=false).
			// Fail-closed semantics: when the BCB or
			// `resolveActiveOwner` is missing in production, an
			// observation-bearing launch is refused (no
			// silent capacity bypass). See
			// `apps/vscode/src/sdk/background-notify-coordinator.ts`
			// for the synchronous, atomic-in-the-JS-event-loop
			// admission contract.
			const notifyRequested = context.metadata?.notifyOnCompletion === true
			let permitId: string | undefined
			const ownerResolution = options.resolveActiveOwner?.() ?? undefined
			const requiresObservationContract = true
			const admissionResult = requiresObservationContract
				? options.backgroundNotifyCoordinator?.tryReserveObservationCapacity({
						owner: ownerResolution,
					})
				: undefined
			if (
				requiresObservationContract &&
				notifyRequested &&
				(!options.backgroundNotifyCoordinator || !options.resolveActiveOwner || !ownerResolution)
			) {
				// Fail-closed: an observation-bearing launch
				// without the admission authority is a bypass.
				// This is the load-bearing invariant (ADM-21).
				throw new Error(
					"[Observation-capacity admission failed: a notify-enabled background command was attempted without the BCB admission authority. This is a fail-closed refusal, NOT a transient error; the host (SdkController) is expected to provide backgroundNotifyCoordinator + resolveActiveOwner in production.]",
				)
			}
			if (admissionResult?.kind === "at_capacity") {
				// ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01 (W4.1):
				// an exhausted observation budget is a TYPED runtime
				// condition, not an ordinary shell failure. The plan
				// is computed from authoritative runtime facts
				// (owner-scoped recoverable terminal facts, still
				// running obligations, foreign-owner occupancy
				// count, pending reservations, progress revision).
				//
				// W4.3 progress discipline: at most ONE autonomous
				// recovery episode is started for an UNCHANGED
				// exhausted state. A refusal that observes an
				// unchanged progress revision is not progress — the
				// state escalates to the explicit blocked
				// disposition and the SAME command is not
				// re-executed.
				const plan = options.backgroundNotifyCoordinator?.planObservationCapacityRecovery({
					owner: ownerResolution,
				})
				// ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01
				// (P1): the refusal is "unchanged" only when NEITHER the
				// capacity revision NOR the recovery-availability revision
				// moved. A refusal that observed a changed recovery
				// revision (a new terminal fact became recoverable)
				// HAS made progress and must not be escalated to the
				// blocked disposition.
				const blocked =
					plan !== undefined &&
					plan.disposition === "blocked" &&
					plan.progressRevision === (lastCapacityRecoveryRevision ?? -1) &&
					plan.recoveryRevision === (lastCapacityRecoveryAvailabilityRevision ?? -1)
				const actionable = plan?.actionableJobIds ?? []
				const detail =
					plan === undefined
						? `used=${admissionResult.capacity.used}/total=${admissionResult.capacity.total}`
						: `used=${plan.capacity.used}/total=${plan.capacity.total}:disposition=${plan.disposition}:progress_revision=${plan.progressRevision}:recovery_revision=${plan.recoveryRevision}:actionable_job_ids=${actionable.length}:outstanding=${plan.outstandingOwnerJobIds.length}:foreign_owner_count=${plan.foreignOwnerOccupancy}:foreign_obligation_occupancy=${plan.foreignObligationOccupancy}:pending_reservations=${plan.pendingReservations}`
				if (plan !== undefined) {
					lastCapacityRecoveryRevision = plan.progressRevision
					lastCapacityRecoveryAvailabilityRevision = plan.recoveryRevision
				}
				const message = blocked
					? `[Observation-capacity admission refused: at_capacity (${detail}). The runtime cannot guarantee a terminal-observation backing slot for a new background command, and the observation-capacity state has not changed since the last refusal (progress_revision=${plan?.progressRevision}). This is an EXPLICIT BLOCKED state: autonomous retries of the same command are stopped, existing obligations and terminal evidence are preserved, and unrelated safe observation and operator recovery remain usable. Operator action required: observe the outstanding owner obligations (e.g. via command_status) or cancel the owning task to release its credits.]`
					: `[Observation-capacity admission refused: at_capacity (${detail}). The runtime cannot guarantee a terminal-observation backing slot for a new background command. Existing obligations are preserved. ${actionable.length > 0 ? `Recoverable owner terminal facts are available through the existing command_status path (job ids: ${actionable.join(", ")}).` : `No owner-scoped terminal fact is currently recoverable; the outstanding obligations are either still running or belong to another owner.`} Do not re-launch the same command until the capacity state changes.]`
				if (plan !== undefined) {
					throw new ObservationCapacityExhaustedError(plan, message)
				}
				throw new Error(message)
			}
			if (admissionResult?.kind === "invalid_owner") {
				throw new Error(
					"[Observation-capacity admission refused: invalid_owner (no active session/task at launch). The host owns the disposition; this is a fail-closed refusal for an observation-bearing launch with no resolvable owner.]",
				)
			}
			if (admissionResult?.kind === "disposed") {
				throw new Error(
					"[Observation-capacity admission refused: disposed (the BCB has been disposed). The host must not admit new background commands after disposal.]",
				)
			}
			if (admissionResult?.kind === "reserved") {
				permitId = admissionResult.permitId
			}
			try {
				start = await manager.start(
					{
						command,
						cwd: commandCwd || cwd,
						shell,
						// Set SHELL env to match the shell we're spawning so
						// child processes see the correct value instead of
						// the inherited parent's.
						env: { SHELL: shell },
						waitBudgetMs,
						executionDeadlineMs,
						maxOutputChars: MAX_RESPONSE_OUTPUT_CHARS,
					},
					context,
				)
				// ACT-CLINEMM-VTK-BWA-02 (BWA-02): host-authorized scoped
				// foreground join. When the host authorized the "join" mode
				// and this is an ordinary (non-notify) invocation that is
				// still running at the soft wait budget, join THIS job's own
				// terminal outcome via the incumbent HOBA terminal machinery
				// instead of returning a running envelope. One identity
				// (`start.jobId`), no relaunch, no deadline extension: the
				// wait is bounded by the manager's own execution deadline
				// watchdog, which finalizes the job and settles the deferred.
				// Abort ownership is deliberately NOT released (unlike the
				// running handoff), so a caller abort cancels the running
				// command through the manager's incumbent abort listener.
				// An explicit detached invocation (`notifyOnCompletion: true`)
				// keeps the incumbent running-envelope semantics.
				if (
					isStructuredJoinAdmitted({
						mode: options.backgroundJoinMode ?? "yield",
						notify: notifyRequested,
						startRunning: start.state === "running",
					})
				) {
					// ACT-CLINEMM-VTK-BWA-02-C1 (C03/SJ03/SJ07): explicit
					// await-failure disposition. The host authorized this
					// invocation as an admitted JOIN; a non-OK await result
					// MUST NOT silently fall through into the ordinary
					// running envelope (that would be an implicit detach),
					// MUST NOT claim success, and MUST NOT guess a terminal
					// job state. Discriminate the ACTUAL return reason:
					//
					//   "unknown_job" — the manager no longer retains a record
					//   for this job id (terminal FIFO eviction / disposal
					//   race). The terminal outcome is UNAVAILABLE; fail
					//   closed with a truthful unavailable error.
					//
					//   "await_interrupted" — STRUCTURALLY UNREACHABLE from
					//   this call: no caller `signal` is supplied (abort
					//   ownership is RETAINED, so a caller abort cancels the
					//   command through the manager's incumbent abort
					//   listener and the terminal deferred resolves with the
					//   truthful `cancelled` state). Guarded explicitly so a
					//   future call-site change cannot turn it into an
					//   implicit detach.
					//
					//   "await_bound_exceeded" — STRUCTURALLY UNREACHABLE
					//   from this call: no `maxWaitMs` bound is supplied, so
					//   the wait is bounded only by the command's OWN
					//   original execution deadline (no extension). Guarded
					//   explicitly for the same reason.
					//
					// No branch here launches a second command, fabricates a
					// cancellation, synthesizes a successful terminal result
					// or invents a job state.
					const awaited = await manager.awaitTerminal({ jobId: start.jobId })
					// ACT-CLINEMM-VTK-BWA-02-C2: the join disposition is decided by the
					// extracted deterministic policy (the same policy the verified Dafny
					// model and the correspondence differential are bound to).
					const joinDisposition = resolveStructuredJoinDisposition({
						mode: options.backgroundJoinMode ?? "yield",
						notify: notifyRequested,
						startRunning: start.state === "running",
						awaitOutcome: awaited.ok ? "ok" : awaited.code,
					})
					if (joinDisposition === "join_terminal" && awaited.ok) {
						const snapshot = awaited.snapshot
						// Terminal projection of the SAME authoritative job
						// identity; the incumbent terminal-result path below
						// consumes it exactly like a fast-path terminal start.
						start = {
							...start,
							state: snapshot.state,
							stdout: snapshot.stdout,
							stderr: snapshot.stderr,
							exitCode: snapshot.exitCode,
							signal: snapshot.signal,
							outputTruncated: snapshot.outputTruncated,
							elapsedMs: snapshot.elapsedMs,
							deadlineRemainingMs: snapshot.deadlineRemainingMs,
						}
					} else if (joinDisposition === "join_unavailable" && !awaited.ok) {
						if (awaited.code === "unknown_job") {
							throw new Error(
								`[Structured command join outcome unavailable: the host command manager no longer retains a record for job ${start.jobId} (unknown_job). The invocation was launched once and is NOT detached; no success is claimed and no terminal state is guessed. The command's own deadline authority was not modified.]`,
							)
						}
						throw new Error(
							`[Structured command join wait ended without a terminal outcome (${awaited.code}) for job ${start.jobId}. The invocation is NOT detached (retained join ownership), no success is claimed and no terminal state is guessed.]`,
						)
					} else {
						// Structurally unreachable: the disposition is a pure function of the
						// admission and await outcome. Fail closed without guessing state.
						throw new Error(
							`[Structured command join internal invariant violated: disposition ${joinDisposition} did not match the await outcome (ok=${awaited.ok}) for job ${start.jobId}.]`,
						)
					}
				}
				// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the telemetry label must
				// name the ACTUAL host (`standalone` vs `vscode`), not a
				// hard-coded `"vscode"`. Upstream emits the resolved
				// `terminalType`; the fork's background path had kept the
				// literal, so standalone hosts reported their background
				// executions under the wrong host label. `terminalType` is
				// already resolved above from `isStandaloneHost()`.
				telemetryService.captureTerminalExecution(true, terminalType, "child_process", {
					...(start.exitCode !== undefined ? { exitCode: start.exitCode } : {}),
					terminalExecutionMode: "backgroundExec",
				})
				// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01:
				//
				// The SYNCHRONOUS terminal observation for a background
				// command that finished within the wait budget.
				//
				// `manager.start()` returns the manager's authoritative
				// terminal snapshot in this case, so the process outcome
				// IS known here and is reported exactly once.
				//
				// The exit code is carried ONLY when the manager actually
				// observed one. A synthesized `CommandExitError(1)` later
				// in this function is a wrapper convention and is NEVER
				// reported as a process exit code.
				if (start.state !== "running") {
					reportCommandProcessObservation(
						context.metadata,
						{
							terminalState: start.state as
								| "exited"
								| "cancelled"
								| "deadline_exceeded"
								| "spawn_failed"
								| "containment_failed"
								| "unknown",
							exitCode: start.exitCode,
							signal: start.signal,
							jobId: start.jobId,
						},
						"background",
						"background_job_manager_terminal",
					)
				}
				// Combine stderr into stdout for the model-facing terminal
				// result so diagnostics written to stderr are not silently
				// lost. Mirrors the bash executor's combineOutput behavior.
				const combinedOutput = start.stderr.length > 0 ? `${start.stdout}\n[stderr]\n${start.stderr}` : start.stdout
				// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
				//
				// The background path's permission observation is captured
				// HERE — from the RAW stdout/stderr of the supervised job,
				// before any model-visible transformation. A permission
				// failure is observed even when the command exits 0.
				//
				// CORRECTION01 (W2 D4): the observation is filed under the
				// task that owned the command at ADMISSION.
				captureRawOutput(combinedOutput, context, { taskId: admittedTaskId })
				// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION:
				// fast-path terminal in-band: the command finished within
				// the wait budget, the model receives the terminal result
				// synchronously via `combinedOutput` / `CommandExitError`,
				// and NO observation obligation is created. Release the
				// pre-launch permit immediately so the slot is free for
				// the next admission. The fast-path case is the only case
				// where the permit is released WITHOUT creating a marker /
				// non-notify observation.
				if (start.state !== "running" && permitId !== undefined) {
					options.backgroundNotifyCoordinator?.releaseReservation(permitId)
					permitId = undefined
				}
				// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
				// (CORR-POST-START-FAILURE-01 + CORR-POST-START-TIMEOUT-01):
				// bounded post-launch failure containment. When a
				// post-launch admission step fails (attach /
				// register / record), the job has ALREADY been
				// started via `manager.start()` and is running.
				// The pre-fix code released the permit and threw,
				// leaving the job running unowned by the BCB. The
				// bounded repair:
				//
				//   1. Run two concurrent operations: the
				//      `manager.cancel(...)` call (which goes
				//      through the production termination path —
				//      SIGTERM -> escalate -> SIGKILL ->
				//      `terminalPromise` resolves) AND a bounded
				//      race between the supervised job's
				//      `terminalPromise` and a
				//      POST_LAUNCH_FAIL_CLOSED_SETTLE_TIMEOUT_MS
				//      timer.
				//   2. The settlement is observed by ONE of
				//      three outcomes:
				//        - `terminal_observed`: the supervised
				//          job's terminalPromise resolved; the
				//          permit MAY be released.
				//        - `timeout`: the bounded wait elapsed
				//          without observing terminality; the
				//          permit MUST stay held; the manager's
				//          own deadline watchdog is the
				//          authoritative termination guarantor.
				//        - `cancel_error`: the cancel call itself
				//          rejected; the supervised job's
				//          terminality is UNKNOWN; the permit
				//          MUST stay held.
				//   3. Release the permit ONLY on
				//      `terminal_observed`. The other two
				//      outcomes conserve the slot so a later
				//      admission cannot consume it. The host
				//      (SdkController) decides what to do next
				//      (cancel via a different channel, wait
				//      for the manager's deadline watchdog,
				//      etc.).
				//   4. Throw the fail-closed error. The error
				//      message identifies the phase, the detail,
				//      and the bounded-repair outcome so the
				//      host's diagnostic capture can attribute
				//      the failure correctly.
				//
				// This is the LOAD-BEARING repair for the
				// post-launch orphan hazard. It is applied at
				// all four post-launch failure sites (notify
				// attach, notify register, non-notify attach,
				// non-notify record). The helper is
				// `async () => Promise<never>` -- it always
				// throws, so TypeScript narrows the caller's
				// code after the `await` to unreachable (no
				// fallthrough to the downstream registration
				// / projection logic).
				//
				// Bind `start` to a narrowed local so the helper
				// closure sees a non-undefined type. The outer
				// `start` is declared as
				// `Awaited<...> | undefined` (line 761); after the
				// `await manager.start()` it is defined, but the
				// closure would not see that narrowing. `startedJob`
				// is the narrowed handle.
				const startedJob = start
				// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
				// (CORR-POST-START-TIMEOUT-01): the post-launch
				// failure containment is split into a settlement
				// step (run BEFORE `failClosedPostLaunch` is
				// invoked) and a reporting step. The settlement
				// step returns a `PostLaunchSettlementOutcome`
				// and the reporting step decides whether to
				// release the permit. Splitting the two ensures
				// the permit-release decision is gated on the
				// actual observed terminality, not on a timer.
				//
				// (CORR-POST-START-LATE-TERMINAL-01): a
				// LATE-arriving terminal settlement (after the
				// bounded wait elapses with `timeout` or after
				// a hung `cancel` produces `cancel_error`) MUST
				// release the permit exactly once. The helper
				// itself only knows the settlement observed
				// during the bounded wait; a settlement arriving
				// later must be handled by an exactly-once
				// cleanup hook attached to the supervised job's
				// `terminalPromise` BEFORE the helper engages.
				// The hook is installed unconditionally here
				// (regardless of which settlement branch wins)
				// because the supervisor's deadline watchdog
				// is the authoritative termination guarantor
				// and will reach terminality eventually. The
				// hook is fire-and-forget; the helper does NOT
				// await it (the helper returns immediately
				// after the bounded wait). Idempotency: the
				// BCB's `releaseReservation` returns `not_found`
				// for a re-release, so the hook is safe even
				// if it fires after the helper already released
				// the permit on the `terminal_observed` happy
				// path. Disposal: the hook handles
				// `{ kind: "disposed" }` gracefully (no-op).
				// Job identity: the hook validates
				// `transition.jobId === startedJob.jobId` to
				// guarantee it does not release another owner's
				// permit if the supervised job's terminal
				// transition is somehow for a different job
				// (defense in depth).
				//
				// The implementation runs two concurrent
				// operations:
				//
				//   1. `cancelTask` — calls `manager.cancel(...)`
				//      and writes the result to `cancelSettled`
				//      when it resolves OR rejects.
				//   2. `settleRace` — races the supervised job's
				//      `terminalPromise` against a bounded timer
				//      (POST_LAUNCH_FAIL_CLOSED_SETTLE_TIMEOUT_MS).
				//      On every outcome the timer is cleared so
				//      the Node timer queue does not retain a
				//      leaked handle past this scope.
				//
				// The two run concurrently; whichever settles
				// first determines the outcome. The
				// POST-START-TIMEOUT-02 test covers the case
				// where `cancelTask` itself never resolves: in
				// that case `settleRace` wins on the timer and
				// we report `timeout` (NOT a hung tool).
				//
				// Order of outcome precedence:
				//   terminal_observed > cancel_error > timeout
				// because `terminal_observed` is the only state
				// that authorizes a permit release; `cancel_error`
				// indicates the supervised-lifecycle call itself
				// failed; `timeout` indicates we lost the race
				// without seeing either terminality or a cancel
				// rejection.
				// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
				// (CORR-POST-START-TIMEOUT-01): the post-launch
				// failure containment is split into a settlement
				// step (run BEFORE `failClosedPostLaunch` is
				// invoked) and a reporting step. The settlement
				// step returns a `PostLaunchSettlementOutcome`
				// and the reporting step decides whether to
				// release the permit. Splitting the two ensures
				// the permit-release decision is gated on the
				// actual observed terminality, not on a timer.
				//
				// The implementation runs the cancel and the
				// settle race as TWO STAGES with INDEPENDENT
				// bounds:
				//
				//   Stage 1: cancel with bounded wait.
				//     `manager.cancel(...)` is awaited. The
				//     cancel itself is bounded by a timer
				//     (POST_LAUNCH_FAIL_CLOSED_SETTLE_TIMEOUT_MS)
				//     so a hung cancel does NOT block the tool.
				//     The cancel timer is cleared on every
				//     outcome (success, error, or timer fire).
				//
				//   Stage 2: settle race (post-cancel).
				//     AFTER the cancel settles "ok", the
				//     settle race begins. The settle race
				//     races the supervised job's
				//     `terminalPromise` against a bounded
				//     timer. The settle timer is cleared on
				//     every outcome.
				//
				// Total budget: ~2x the per-stage bound
				// (cancel-time + settle-time). For the
				// production happy path, the cancel settles
				// when the supervised process death
				// resolves the terminalPromise in the same
				// code path, and the settle race is
				// near-instant. For the unhappy paths, the
				// per-stage caps bound the tool's response
				// time.
				//
				// Order of outcome precedence:
				//   terminal_observed > cancel_error > timeout
				// because `terminal_observed` is the only
				// state that authorizes a permit release;
				// `cancel_error` indicates the supervised-
				// lifecycle call itself failed; `timeout`
				// indicates the settle race's bounded wait
				// elapsed without observing terminality.
				// `cancel_settled_ok` is the internal
				// sentinel that signals "stage 1 done, run
				// stage 2"; it is consumed by the outer
				// code and never reaches the reporter.
				const cancelSettled: { error: unknown; ok: boolean; timedOut: boolean } = {
					error: undefined,
					ok: false,
					timedOut: false,
				}
				// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
				// (CORR-POST-START-TIMEOUT-01): the settlement
				// step is LAZY — it is only computed when
				// `failClosedPostLaunch` is invoked (i.e. when
				// a post-launch admission step fails). On the
				// happy path, no cancel is issued and the
				// settle race is never run; the
				// `settlementOutcome` is undefined and the
				// marker registration proceeds immediately
				// after `manager.start()` returns. On the
				// post-launch failure path, the lazy function
				// is invoked, the cancel is issued, the settle
				// race is run, and the result is consumed by
				// the reporter.
				const computeSettlement = async (): Promise<PostLaunchSettlementOutcome> => {
					// Stage 1: cancel with a bounded wait. The
					// cancel timer is cleared on every outcome.
					const cancelSettle: PostLaunchSettlementOutcome = await (async () => {
						let cancelTimerHandle: ReturnType<typeof setTimeout> | undefined
						const cancelTimerPromise = new Promise<"timeout">((resolve) => {
							cancelTimerHandle = setTimeout(() => resolve("timeout"), POST_LAUNCH_FAIL_CLOSED_CANCEL_TIMEOUT_MS)
						})
						const cancelPromise = manager
							.cancel({
								jobId: startedJob.jobId,
								origin: "other:host_admission_failure",
							})
							.then(
								(): "ok" => {
									cancelSettled.ok = true
									return "ok"
								},
								(error): "error" => {
									cancelSettled.error = error
									return "error"
								},
							)
						const cancelOutcome = await Promise.race([cancelPromise, cancelTimerPromise])
						if (cancelTimerHandle !== undefined) {
							clearTimeout(cancelTimerHandle)
						}
						if (cancelOutcome === "timeout") {
							// The cancel itself hung. The
							// supervised job's terminality
							// is UNKNOWN. The permit MUST
							// stay held.
							cancelSettled.timedOut = true
							return {
								kind: "cancel_error",
								error: new Error(
									`manager.cancel() did not settle within the bounded wait (${POST_LAUNCH_FAIL_CLOSED_CANCEL_TIMEOUT_MS}ms)`,
								),
							}
						}
						if (cancelOutcome === "error") {
							// The cancel threw. The
							// supervised job's terminality
							// is UNKNOWN. The permit MUST
							// stay held.
							return { kind: "cancel_error", error: cancelSettled.error }
						}
						// Cancel settled "ok". Move to Stage 2.
						return { kind: "cancel_settled_ok" as const }
					})()
					// Stage 2: settle race (post-cancel). The
					// settle race is the ONLY authoritative
					// terminality signal: it races the
					// supervised job's `terminalPromise`
					// against a bounded timer. Runs ONLY
					// after the cancel has settled "ok";
					// otherwise the stage-1 outcome is the
					// settlement.
					return await (async (): Promise<PostLaunchSettlementOutcome> => {
						if (cancelSettle.kind !== "cancel_settled_ok") {
							return cancelSettle
						}
						let settleTimerHandle: ReturnType<typeof setTimeout> | undefined
						const settleTimerPromise = new Promise<"timeout">((resolve) => {
							settleTimerHandle = setTimeout(() => resolve("timeout"), POST_LAUNCH_FAIL_CLOSED_SETTLE_TIMEOUT_MS)
						})
						// The supervised job's
						// `terminalPromise` is the ONLY
						// authoritative terminality
						// signal. It is guaranteed to
						// resolve (it never rejects —
						// see
						// `command-job-manager.ts:218-220`);
						// the `.catch` is defense-in-depth.
						const terminalSettled = startedJob.terminalPromise.then(
							(transition): PostLaunchSettlementOutcome => ({
								kind: "terminal_observed",
								terminalTransition: {
									becameIdle: transition.becameIdle,
									jobId: transition.jobId,
									terminalState: transition.terminalState as string,
								},
							}),
							(error): PostLaunchSettlementOutcome => ({ kind: "cancel_error", error }),
						)
						const outcome = await Promise.race([
							terminalSettled,
							settleTimerPromise.then((): PostLaunchSettlementOutcome => ({ kind: "timeout" })),
						])
						// Clear the settle timer on every
						// outcome; the race may have settled
						// via `terminal_observed` and the
						// timer would otherwise remain armed
						// in the Node timer queue.
						if (settleTimerHandle !== undefined) {
							clearTimeout(settleTimerHandle)
						}
						return outcome
					})()
				}
				const failClosedPostLaunch = async (phase: "attach" | "register" | "record", detail: string): Promise<never> => {
					// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
					// (CORR-POST-START-LATE-TERMINAL-01): install the
					// exactly-once auto-release hook on the supervised
					// job's `terminalPromise` BEFORE the bounded
					// settlement step runs. The hook is the ONLY
					// release path for the fail-closed case because
					// the BCB's normal consume path is unreachable
					// (the post-launch admission step rejected the
					// obligation registration, so the consume paths
					// cannot find this jobId). The hook fires
					// fire-and-forget on the supervised job's eventual
					// terminal transition. It validates the expected
					// jobId (defense in depth: avoids releasing
					// another owner's permit if the manager ever
					// produces a transition for a different job),
					// is exactly-once via a closure flag, and is
					// dispose-safe (handles the BCB's `disposed`
					// result as a no-op). Idempotency: a re-release
					// of the same permit is a BCB `not_found`
					// no-op, so the hook is safe even when the
					// bounded-settlement branch already released
					// the permit on the `terminal_observed` happy
					// path (the closure flag short-circuits the
					// second call entirely).
					if (permitId !== undefined && startedJob.terminalPromise) {
						let lateTerminalReleased = false
						const expectedPermitId = permitId
						const expectedJobId = startedJob.jobId
						startedJob.terminalPromise.then((transition) => {
							if (lateTerminalReleased) {
								return
							}
							lateTerminalReleased = true
							if (transition.jobId !== expectedJobId) {
								// Defense in depth: the manager's contract
								// is one terminalPromise per jobId, so
								// this should never fire. If it does,
								// do not release the permit (it belongs
								// to a different owner).
								return
							}
							const result = options.backgroundNotifyCoordinator?.releaseReservation(expectedPermitId)
							// `released` : the permit was held; we
							// successfully recovered the slot. The
							// late terminal settlement is now
							// reflected in the BCB's bookkeeping.
							// `not_found` : the permit was already
							// released (by the bounded-settlement
							// branch on the `terminal_observed` happy
							// path, or by coordinator disposal). No-op.
							// `disposed` : the BCB was disposed between
							// the helper's fail-closed throw and the
							// supervised job's terminality. No-op.
							void result
						})
					}
					// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
					// (CORR-POST-START-TIMEOUT-01): the permit-release
					// decision is gated on the SETTLEMENT OUTCOME, not
					// on a timer.
					//
					// - `terminal_observed` : the supervised job's
					//   terminalPromise resolved before the bounded
					//   wait. The job is now in the manager's
					//   terminal map. Release the permit.
					//
					// - `timeout` : the bounded wait elapsed WITHOUT
					//   observing terminality. The supervised job
					//   may still be running. DO NOT release the
					//   permit. Throw a "containment pending" error
					//   so the host knows the slot is conserved.
					//   The manager's own deadline watchdog
					//   (executionDeadlineMs, default 30s) remains
					//   the authoritative termination guarantor
					//   after this wait.
					//
					// - `cancel_error` : `manager.cancel(...)` itself
					//   rejected. The supervised job's terminality
					//   is UNKNOWN. DO NOT release the permit. Throw
					//   a "containment pending" error.
					//
					// A late-arriving terminal settlement (after
					// this function returns) is handled by the
					// auto-release hook installed at the TOP of
					// this helper (CORR-POST-START-LATE-TERMINAL-01).
					// The hook attaches a single exactly-once
					// `.then()` to the supervised job's
					// `terminalPromise` BEFORE the bounded
					// settlement step runs. When the supervisor
					// eventually reaches terminality (whether
					// during the bounded wait or after it), the
					// hook releases the permit exactly once,
					// independent of the settlement outcome. The
					// fail-closed path does NOT register an
					// obligation with the BCB (the obligation
					// registration was rejected at the
					// post-launch admission step), so the BCB's
					// normal consume path cannot release the
					// permit; the hook is the ONLY release path
					// for this fail-closed case. The hook is
					// fire-and-forget: the helper does NOT
					// await it. The hook is exactly-once via a
					// closure flag. The hook is dispose-safe
					// (handles { kind: 'disposed' } gracefully).
					// The hook validates the expected jobId
					// (defense in depth).
					// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
					// (CORR-POST-START-TIMEOUT-01): the settlement
					// is computed LAZILY here. On the happy
					// path (post-launch admission succeeds),
					// this function is never called, so the
					// settlement is never computed and the
					// supervised job is NOT cancelled. The
					// settlement is only computed when a
					// post-launch admission step fails AND
					// the fail-closed repair is engaged.
					// The settlement step ran and returned a
					// discriminated outcome. The auto-release
					// hook (CORR-POST-START-LATE-TERMINAL-01)
					// has already been installed above; this
					// is the bounded-settlement branch only.
					const settlementOutcome = await computeSettlement()
					if (settlementOutcome.kind === "terminal_observed" && permitId !== undefined) {
						options.backgroundNotifyCoordinator?.releaseReservation(permitId)
						permitId = undefined
					}
					// Build the error message. The text is
					// intentionally distinct between the three
					// outcomes:
					//
					// - terminal_observed: "cancelled through the
					//   supervised lifecycle and the permit has
					//   been released" (preserved verbatim so the
					//   existing happy-path test
					//   POST-START-FAILURE-01 still passes).
					//
					// - timeout: NO "cancelled" claim, NO
					//   "permit has been released" claim. The
					//   message identifies the bounded-wait
					//   timeout and the containment-pending
					//   disposition so the host's diagnostic
					//   capture can attribute the failure
					//   correctly.
					//
					// - cancel_error: similar to timeout but
					//   identifies the cancel-call failure as
					//   the cause of the unknown-state outcome.
					if (settlementOutcome.kind === "terminal_observed") {
						throw new PostLaunchFailClosedError(
							`[Observation-capacity admission failed: post-launch ${phase} refused (${detail}). The runtime cannot guarantee a terminal-observation backing slot for a job that was already started. The job has been cancelled through the supervised lifecycle and the permit has been released. This is a fail-closed refusal, NOT a transient error; the host owns the disposition.]`,
							true,
						)
					}
					if (settlementOutcome.kind === "timeout") {
						// Containment pending. The bounded wait
						// elapsed; the supervised job MAY still
						// be running. The reservation slot
						// stays held. The host is the only
						// authority that can decide the next
						// action.
						throw new PostLaunchFailClosedError(
							`[Observation-capacity admission failed: post-launch ${phase} refused (${detail}). The runtime cannot guarantee a terminal-observation backing slot for a job that was already started. The post-launch settlement bounded wait (${POST_LAUNCH_FAIL_CLOSED_SETTLE_TIMEOUT_MS}ms) elapsed WITHOUT observing the supervised job's terminal state (containment pending); the manager's own deadline watchdog remains the authoritative termination guarantor. The reservation slot has been CONSERVED (not released) because timeout does not establish that the supervised job has terminated. This is a fail-closed refusal, NOT a transient error; the host owns the disposition.]`,
							false,
						)
					}
					// cancel_error
					if (settlementOutcome.kind !== "cancel_error") {
						// `cancel_settled_ok` is consumed
						// internally by stage 2; it MUST
						// NOT reach this reporter. If it
						// does, treat it as a defensive
						// fallback (throw a timeout-style
						// error; do not release the
						// permit). This branch is
						// unreachable in normal
						// operation; the type narrowing
						// makes it a static guarantee.
						throw new PostLaunchFailClosedError(
							`[Observation-capacity admission failed: post-launch ${phase} refused (${detail}). The runtime cannot guarantee a terminal-observation backing slot for a job that was already started. Internal invariant violation: the post-launch settlement returned an unexpected outcome (kind=${settlementOutcome.kind}). The reservation slot has been CONSERVED (not released) as a defensive measure. This is a fail-closed refusal, NOT a transient error; the host owns the disposition.]`,
							false,
						)
					}
					const errMessage =
						settlementOutcome.error instanceof Error
							? settlementOutcome.error.message
							: String(settlementOutcome.error)
					throw new PostLaunchFailClosedError(
						`[Observation-capacity admission failed: post-launch ${phase} refused (${detail}). The runtime cannot guarantee a terminal-observation backing slot for a job that was already started. The supervised-lifecycle cancel call itself failed (${errMessage}); the supervised job's terminality is UNKNOWN and the reservation slot has been CONSERVED (not released). This is a fail-closed refusal, NOT a transient error; the host owns the disposition.]`,
						false,
					)
				}
				// RUNNING returns a structured snapshot so the model can
				// observe status + jobId. Terminal results retain the
				// existing stdout/exitCode shape for backward compatibility.
				// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
				// The marker registration + wake-consumer listener
				// is bound to the genuine background handoff
				// (`start.state === "running"`). When the command
				// finishes within the wait budget (FAST-PATH), the
				// model already receives the synchronous terminal
				// result via `combinedOutput` / `CommandExitError`
				// below; registering a marker + wake in that case
				// would produce a DUPLICATE wake (synchronous tool
				// result + later notification). The frozen contract
				// is notify-on-terminal for a BACKGROUND handoff —
				// synchronous terminality is observable in-band and
				// needs no wake. (Correction01 closes the
				// overpromoted "fast-path never registered" claim:
				// fast-path = synchronous; running = detached.)
				if (
					start.state === "running" &&
					notifyRequested &&
					options.backgroundNotifyCoordinator &&
					options.resolveActiveOwner &&
					permitId !== undefined
				) {
					// ACT-CLINEMM-EXTENSION-HOST-ALLOCATION-AUTHORITY01: observational trigger for the V8 allocation sampler. Fires exactly once per process (state-machine guard). NEVER throws; NEVER alters command semantics.
					triggerExtensionHostAllocationProfilerOnFirstQualifyingJob()
					// ACT-CLINEMM-EXTENSION-HOST-CONTINUOUS-CPU-SAMPLING01: sibling observational trigger for the rolling V8 CPU profiler. Shares the same trigger seam (notify-enabled background command) but uses an INDEPENDENT state machine + env knob (CLINEMM_DIAG_CPU_PROFILE). NEVER throws; NEVER alters command semantics.
					triggerExtensionHostCpuProfilerOnFirstQualifyingJob()
					// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
					// (CORR-OWNER-HANDOFF-01): the reservation was issued
					// against the LAUNCH-TIME owner (S1/T1) before
					// `manager.start()`. After the await, the active
					// owner may have switched (e.g. S2/T2) — the
					// owner-switch hazard repaired in HTEC01. The
					// notify path MUST attach/register the marker
					// under the SAME owner that the permit was reserved
					// for, NOT the current active owner. Re-resolving
					// the owner here recreates the HTEC01 hazard
					// (admit under S1, register under S2, BCB rejects
					// on owner_mismatch, the job is now in flight
					// without an obligation).
					const owner = ownerResolution
					if (owner) {
						// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION:
						// attach the permit to the jobId BEFORE the
						// marker is registered. The BCB will reject
						// the registration if the permit is not
						// attached to this exact jobId.
						const attachResult = options.backgroundNotifyCoordinator.attachReservationToJob({
							permitId,
							jobId: start.jobId,
							owner,
						})
						if (attachResult.kind !== "attached" && attachResult.kind !== "already_attached") {
							// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
							// (CORR-POST-START-FAILURE-01): the permit
							// could not be attached. The job is
							// ALREADY running (manager.start() returned
							// running). The bounded repair cancels the
							// job through the supervised lifecycle,
							// awaits settlement, releases the permit,
							// and throws fail-closed -- the job does
							// NOT continue untracked. See
							// `failClosedPostLaunch` defined above.
							await failClosedPostLaunch("attach", `permit attach refused (${attachResult.kind})`)
						}
						const registerResult = options.backgroundNotifyCoordinator.registerMarker({
							jobId: start.jobId,
							sessionId: owner.sessionId,
							taskId: owner.taskId,
							permitId,
						})
						if (registerResult.kind === "permit_not_attached") {
							// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
							// (CORR-POST-START-FAILURE-01): defense in
							// depth -- the attach step above should
							// have already succeeded, so this is
							// only reachable if the BCB state
							// changed in between. The bounded repair
							// cancels the job, awaits settlement,
							// releases the permit, and throws
							// fail-closed.
							await failClosedPostLaunch(
								"register",
								"permit was not attached at registerMarker time (BCB state changed between attach and register)",
							)
						}
						// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
						// Record this jobId in the per-turn
						// `MessageTranslatorState` ownership hint at the
						// SAME seam as the marker registration so the C10
						// completion-result filter knows this completion
						// belongs to a job THIS turn launched. The hook is
						// optional — production code MUST continue to work
						// when it is omitted (the BCTPA-P7b RED witness
						// then remains observable as a degraded mode).
						options.recordLaunchedBackgroundJob?.(start.jobId)
						// Attach the per-job wake consumer to the
						// terminalPromise. The listener fetches
						// terminal classification via manager.status
						// AFTER terminalPromise resolves (so the
						// status() lookup sees a stable terminal
						// record) and forwards the fact to the
						// coordinator's consumeTerminal method.
						const jobId = start.jobId
						start.terminalPromise.then(async () => {
							const status = await manager.status({ jobId, waitMs: 0 })
							if (!status.ok) {
								// Job evaporated between terminalPromise
								// resolving and our status() call. Mark
								// as a no-wake so the consumer cannot
								// resurrect the agent. The coordinator
								// treats this as "no_marker" anyway
								// (the marker was already consumed or
								// never existed) but logging is useful
								// for diagnostics.
								return
							}
							const snapshot = status.snapshot
							const terminalState = snapshot.state
							const exitCode = snapshot.exitCode
							// containment_failed is the "no wake"
							// trigger per N9. The manager exposes
							// the verdict as snapshot.state ===
							// "containment_failed" (CORRECTION03)
							// OR via snapshot.containmentFailed
							// (the postcondition discriminator).
							// We treat the state itself as the
							// authority and forward it as the
							// `isContainmentFailed` flag.
							const isContainmentFailed = terminalState === "containment_failed"
							// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01
							// (W2): PERMISSION FAILURE DURING A DELAYED SUPERVISED
							// BACKGROUND COMPLETION.
							//
							// The fast-path capture above only sees the output that
							// existed when the job was ADMITTED. A job that outlives
							// the wait budget produces its output LATER — after the
							// tool call already returned — so a permission failure
							// in that late output was never observed at all.
							//
							// The terminal snapshot is the AUTHORITATIVE output of
							// the completed job, so the permission observation is
							// captured here, from that snapshot, under the task
							// that owned the command at ADMISSION.
							//
							// The capture is a PURE OBSERVER: it cannot change the
							// terminal classification, the notification, or the
							// completion outcome.
							const delayed = composeDelayedBackgroundOutput(snapshot)
							if (delayed.output.length > 0) {
								captureRawOutput(delayed.output, context, {
									taskId: admittedTaskId,
									// The snapshot is BOUNDED by the job manager's
									// retained-output cap, so the observation must
									// not claim to have seen everything.
									outputDropped: delayed.outputDropped,
								})
							}
							// ACT-CLINEMM-ELM-SEAM03-BACKGROUND-NOTIFY-AUTHORITY:
							// NEEDS-EXPLICIT-CUTOVER. The Elm kernel shadow
							// (apps/vscode/elm/background-notify-authority) is
							// now in place and the BNAEC01 differential
							// correspondence test passes 19/19. The TypeScript
							// consumeTerminal method remains the LIVE authority
							// at this call site. The next ACT
							// (ACT-CLINEMM-ELM-SEAM04-BACKGROUND-NOTIFY-
							// AUTHORITY-CUTOVER) is the explicit successor for
							// the live cutover. Until that ACT lands, the TS
							// path remains authoritative. Do not invoke the
							// Elm adapter here.
							options.backgroundNotifyCoordinator!.consumeTerminal({
								jobId,
								terminalState,
								exitCode,
								reason: snapshot.signal,
								isContainmentFailed,
								outputTail: snapshot.stdout?.slice(-1024),
							})
						})
					}
				}

				// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
				// (CORR-NONNOTIFY-HANDOFF-01): non-notify fire-and-forget
				// background jobs MUST establish their observation obligation
				// at the RUNNING handoff, NOT at terminality. The previous
				// placement inside `terminalPromise.then(...)` (which only
				// fires once the job has reached terminal state) had three
				// failure modes:
				//
				//   1. Between `manager.start()` returning "running" and the
				//      job reaching terminality, the BCB has no obligation
				//      for this jobId. A `command_status` call cannot find
				//      a non-notify observation to consume; the BCB01 §0.1
				//      second conjunct (unconsumed terminal results == 0)
				//      cannot be evaluated while the job is running.
				//   2. If the active owner switches between the running
				//      handoff and the terminal handoff, the attach on the
				//      terminal side re-resolves the owner and can fail
				//      owner_mismatch — at which point the permit is
				//      released, but the running job's obligation ownership
				//      was never established. The slot is freed but the
				//      terminal fact is now unowned.
				//   3. The fast-path "release on attach failure" inside the
				//      terminal callback is the dangerous sequence called
				//      out in the review: the in-flight job has no
				//      observation ownership, and the permit has been
				//      returned. A follow-up `command_status` finds nothing
				//      to consume.
				//
				// The corrected placement establishes the obligation while
				// the job is running (after `manager.start()` returns
				// "running", with a captured launch-time owner). On any
				// failure, the permit is released and the host is fail-
				// closed (refuses to start the marker). The terminal
				// callback no longer creates the obligation; it only
				// forwards the terminal fact to the projection.
				if (
					start.state === "running" &&
					!notifyRequested &&
					options.backgroundNotifyCoordinator &&
					permitId !== undefined &&
					ownerResolution
				) {
					const owner = ownerResolution
					// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
					// (CORR-OWNER-HANDOFF-01): attach the permit to the
					// jobId under the LAUNCH-TIME owner (S1/T1) — the
					// same owner the permit was reserved for. The
					// current active owner may have switched (S2/T2);
					// re-resolving would recreate the HTEC01 hazard.
					const attachResult = options.backgroundNotifyCoordinator.attachReservationToJob({
						permitId,
						jobId: start.jobId,
						owner,
					})
					if (attachResult.kind !== "attached" && attachResult.kind !== "already_attached") {
						// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
						// (CORR-POST-START-FAILURE-01): the permit
						// could not be attached at the running
						// handoff. The job is ALREADY running.
						// The bounded repair cancels the job
						// through the supervised lifecycle, awaits
						// settlement, releases the permit, and
						// throws fail-closed. See
						// `failClosedPostLaunch` defined above.
						await failClosedPostLaunch("attach", `non-notify permit attach refused (${attachResult.kind})`)
					}
					// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION01:
					// register the non-notify terminal observation
					// at the running handoff so the BCB01 §0.1
					// invariant (unconsumed terminal results == 0)
					// is observable as soon as the job is admitted.
					// The owning agent observes the terminal fact
					// through `command_status` (the canonical
					// production consumer at
					// `command-status-tool.ts:289-298`).
					const recordResult = options.backgroundNotifyCoordinator.recordNonNotifyTerminalObservation({
						jobId: start.jobId,
						sessionId: owner.sessionId,
						taskId: owner.taskId,
						permitId,
					})
					if (recordResult.kind === "permit_not_attached") {
						// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
						// (CORR-POST-START-FAILURE-01): defense in
						// depth -- the attach step above should
						// have already succeeded, so this is
						// only reachable if the BCB state changed
						// in between. The bounded repair cancels
						// the job, awaits settlement, releases the
						// permit, and throws fail-closed.
						await failClosedPostLaunch(
							"record",
							"non-notify permit was not attached at recordNonNotifyTerminalObservation time (BCB state changed between attach and record)",
						)
					}
				}

				if (start.state === "running") {
					// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
					// (correction01 / Factory
					// HALT_MULTI_JOB_START_SIGNAL_DROPPED): the start
					// notification MUST fire per RUNNING job, regardless
					// of aggregate 0->1 cardinality. The earlier
					// `becameActive` gate silently dropped the start
					// signal for any concurrent 1->2+ start (e.g. J2
					// started while J1 was already running). That left
					// the projection map missing J2's "running" entry
					// and broke the per-job derivation of
					// `backgroundCommandRunning` and `backgroundCommandTaskId`.
					//
					// The terminal side was already corrected to fire
					// per-job (see the terminalPromise listener below).
					// This brings the start side to the same symmetry:
					//
					//   every job for which run_commands returns
					//   status:"running" emits exactly one
					//   (true, thatJobId) BEFORE any terminal tuple for
					//   that job.
					notifyBackgroundStateChange(true, start.jobId, undefined, ownerResolution?.sessionId)
					// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01-CORRECTION03:
					// attach an async listener so the projection flips
					// back to false when the process completes
					// asynchronously (after this tool call returns). The
					// listener reads `becameIdle` from the resolved
					// `terminalPromise` — race-safe under concurrent
					// terminal-completions. If `becameIdle` is false,
					// this completion was a 2->1 (or higher) transition;
					// another job is still active and the projection must
					// stay true (no-op).
					// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
					// (correction01 / Factory
					// HALT_TERMINAL_CARD_MULTI_JOB_PROJECTION_FALSE_GREEN):
					// the listener MUST fire per-job, regardless of
					// `becameIdle`. The aggregate >0->0 signal is now
					// derived from the host's running-count of the
					// projection map (the host's scalar field stays in
					// sync via `updateBackgroundCommandState`'s recompute).
					// The terminal reason (`terminalState`) is forwarded
					// verbatim so the projection renders the exact pill
					// (Cancelled / Deadline exceeded / etc.) instead of
					// collapsing every terminal into "Completed".
					start.terminalPromise.then(({ jobId, terminalState }) => {
						notifyBackgroundStateChange(false, jobId, terminalState, ownerResolution?.sessionId)
						// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
						// (CORR-NONNOTIFY-HANDOFF-01): the non-notify
						// observation obligation is now established at the
						// RUNNING handoff (above), not at terminality. By the
						// time this terminal callback fires, the BCB already
						// owns the obligation for this jobId under the
						// LAUNCH-TIME owner (CORR-OWNER-HANDOFF-01). The
						// canonical production consumer (the `command_status`
						// tool, Path C) drains the obligation when the agent
						// observes the terminal fact; this callback only
						// forwards the terminal pill to the projection map.
					})
					// ACT-CLINEMM-BACKGROUND-COMMAND-PROCEED-WHILE-RUNNING-ABORT-OWNERSHIP-RELEASE01:
					// The foreground->background handoff is irrevocably true
					// at this point. Per the upstream
					// `sdk/ARCHITECTURE.md §proceed-while-running` contract,
					// the executor must release its abort ownership: a later
					// caller-supplied abort on the same `context.signal` MUST
					// NOT cancel the detached managed job. Release the
					// listener installed by `CommandJobManager.start()` at
					// command-job-manager.ts:1986-2010. The release is a
					// no-op when no caller signal was attached.
					manager.releaseForegroundAbortOwnership(start.jobId)
					// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01:
					//
					// The NONTERMINAL handoff. The manager owns the process
					// tree and the eventual terminal fact, so the process
					// outcome is NOT yet known here.
					//
					// The observation is `running` — NEVER a success and
					// NEVER an exit code. The terminal observation arrives
					// LATER, possibly long after this tool call has
					// returned.
					reportCommandProcessObservation(
						context.metadata,
						{
							terminalState: "running",
							jobId: start.jobId,
						},
						"background",
						"background_job_manager_handoff",
					)
					// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01:
					//
					// The DELAYED terminal observation for a background
					// command whose execution outlives its tool call.
					//
					// The manager's `terminalPromise` resolves from the
					// authoritative `finalize()` boundary, which is where
					// the REAL exit code and the exact terminal class
					// (exited / cancelled / deadline_exceeded /
					// spawn_failed / containment_failed) are known —
					// INDEPENDENTLY of whether the model ever polls
					// `command_status`.
					//
					// The owner identity is captured HERE, at the LAUNCH,
					// from the tool context that started the job. It is
					// NEVER reconstructed from the currently-active
					// session when terminality occurs, so a session switch
					// cannot misattribute the terminal fact.
					//
					// The observation is fire-and-forget: it MUST NOT add
					// an `await` to the command execution path.
					//
					// The launch-time owner identity is bound to a CONST
					// here. `start` is a mutable binding, so TypeScript
					// cannot narrow it inside this deferred callback; the
					// const also makes the "the terminal fact belongs to
					// the job that was launched HERE" invariant explicit
					// and immune to any later reassignment of `start`.
					const launchedJobId = start.jobId
					void start.terminalPromise.then(async () => {
						try {
							const status = await manager.status({ jobId: launchedJobId, waitMs: 0 })
							if (!status.ok) {
								// The job's terminal record evaporated before
								// the fact could be read. The terminal class is
								// UNKNOWN — never invented, never "exited".
								reportCommandProcessObservation(
									context.metadata,
									{ terminalState: "unknown", jobId: launchedJobId },
									"background",
									"background_job_manager_terminal",
								)
								return
							}
							const snapshot = status.snapshot
							// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01):
							// retain the bounded output tail for a DEFAULT
							// (non-notify) observation at the terminalization seam,
							// BEFORE the manager's bounded FIFO reclaims the heavy
							// snapshot. The coordinator call is a NO-OP when no
							// non-notify observation exists for this job (notify jobs
							// carry their evidence in the incumbent wake prompt), so
							// the notify path is unaffected. This is pure RETENTION:
							// it changes no obligation, settlement, capacity or
							// authority, and it never delays command execution.
							if (ownerResolution) {
								// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — FINAL
								// CLOSURE: the retained evidence must carry its TRUTHFUL
								// availability and truncation metadata.
								//
								// The predecessor sliced the tail HERE (`slice(-1024)`)
								// and passed only the RESULT onward, so the
								// formatter could not tell a complete tail from a
								// truncated one, and the original truncation
								// information was lost BEFORE formatting. Two facts
								// are now preserved:
								//
								//   1. `outputTruncated` — the job manager's own flag,
								//      true when EITHER stream dropped content
								//      before the retention seam read it. The
								//      delivered message then states that the
								//      output was ALREADY incomplete.
								//   2. The host's own tail cut — detected HERE, from
								//      the UNTRUNCATED stream lengths, because the
								//      cut happens immediately below. The
								//      formatters downstream detect the host cut
								//      by LENGTH against their per-fact cap, but
								//      the tail they receive has ALREADY been
								//      sliced to that same cap here, so their
								//      length test can never fire for a
								//      seam-produced tail. Without this conjunct
								//      the seam's own cut is invisible and the
								//      delivered message would present partial
								//      evidence as if it were whole.
								//
								// The STDERR contract is preserved too: the
								// incumbent combines stderr into stdout with the
								// literal `\n[stderr]\n` separator for the
								// model-facing result (see the fast-path
								// `combinedOutput` above). The retained evidence
								// uses the SAME separator, so a diagnostic written
								// to stderr is not silently lost from the
								// delivered fact.
								// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) —
								// RESIDUAL CLEANUP. The truncation flag travels with
								// the evidence as the UNION of TWO independent
								// facts:
								//
								//   1. the JOB MANAGER's original truncation flag
								//      (`snapshot.outputTruncated`), true when
								//      EITHER stream already dropped content before
								//      this seam read it; and
								//   2. the HOST's own 1024-character tail cut
								//      applied immediately below.
								//
								// The second conjunct is computed from the
								// UNTRUNCATED stream lengths, BEFORE the cut, so
								// it is observable here. It cannot be recovered
								// downstream: the formatters detect the host cut
								// by testing the RECEIVED tail's length against
								// their per-fact cap, but the tail they receive
								// has already been sliced to that very cap, so
								// their length test never fires for a
								// seam-produced tail.
								//
								// Without this conjunct, a job whose stdout
								// exceeded the cut but whose manager flag was
								// false was delivered as if COMPLETE, while the
								// model received only the last 1024 characters.
								const stdoutTruncatedByHost = (snapshot.stdout?.length ?? 0) > 1024
								const stderrTruncatedByHost = (snapshot.stderr?.length ?? 0) > 1024
								const stdoutTail = snapshot.stdout?.slice(-1024)
								const stderrTail = snapshot.stderr?.slice(-1024)
								const combinedTail =
									stdoutTail !== undefined && stderrTail !== undefined && stderrTail.length > 0
										? `${stdoutTail}\n[stderr]\n${stderrTail}`
										: stdoutTail !== undefined && stdoutTail.length > 0
											? stdoutTail
											: stderrTail
								options.backgroundNotifyCoordinator?.retainNonNotifyTerminalOutput({
									jobId: launchedJobId,
									sessionId: ownerResolution.sessionId,
									taskId: ownerResolution.taskId,
									outputTail: combinedTail,
									// The producer's own truncation report travels with
									// the evidence, so the formatter can say
									// truthfully that the output was incomplete —
									// whether the incompleteness came from the job
									// manager's retention cap or from this seam's
									// own tail cut.
									outputTruncated:
										snapshot.outputTruncated === true || stdoutTruncatedByHost || stderrTruncatedByHost,
								})
							}
							reportCommandProcessObservation(
								context.metadata,
								{
									terminalState: snapshot.state as
										| "running"
										| "exited"
										| "cancelled"
										| "deadline_exceeded"
										| "spawn_failed"
										| "containment_failed"
										| "unknown",
									// The REAL observed exit code — absent when
									// the process authority did not report one.
									// It is NEVER defaulted to 0.
									exitCode: snapshot.exitCode,
									signal: snapshot.signal,
									jobId: launchedJobId,
								},
								"background",
								"background_job_manager_terminal",
							)
						} catch {
							// Failure isolation: a failed observation never
							// affects command execution.
						}
					})
					// ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01 (ACA-01):
					// the CONTEXTUAL await affordance.
					//
					// The incumbent running envelope carries the
					// authoritative job identity, but nothing told the
					// model that the identity can be AWAITED. The model
					// therefore had no local, cheap pointer to the
					// incumbent bounded-wait mechanism and could
					// re-launch the same operation merely to obtain its
					// result. This attaches that pointer HERE — at the
					// seam that already produces the running result —
					// rather than adding another instruction layer or a
					// new tool.
					//
					// The guidance is HOST-GENERATED and derived ONLY
					// from trusted host state:
					//   - the AUTHORITATIVE `start.jobId` (the identity the
					//     manager produced — never derived from model
					//     text, stdout, or a guess), and
					//   - the INCUMBENT observation ceiling
					//     `MAX_STATUS_WAIT_MS` (the same constant
					//     `command_status` clamps to — so this introduces
					//     no second timeout authority).
					//
					// The subprocess's stdout/stderr are UNTRUSTED result
					// data and are NEVER interpolated into this guidance
					// (ACA §I13).
					//
					// The payload stays ONE complete JSON object: the
					// incumbent consumers parse the whole result string,
					// so no prose is appended outside the JSON and no
					// incumbent key is renamed, removed or re-typed
					// (ACA §I11).
					// ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01-CORRECTION-01
					// (ACA-01-C1, W2 — NOTIFICATION CONSERVATION):
					// This running branch is REACHABLE for NOTIFY-OWNED operations
					// as well as ordinary ones — the notify marker is registered
					// earlier in the same `start.state === "running"` branch
					// (vscode-run-commands-tool.ts:1949) and there is NO
					// notify-specific early return before this envelope. The
					// incumbent notification contract (command-status-tool.ts:284-288)
					// states that for a notify-owned job `command_status` reports
					// `notification=pending` and the model should "continue with other
					// work rather than re-waiting in a loop", because the background
					// completion notification is the terminal-completion authority.
					//
					// The UNCONDITIONAL "keep waiting on the same job id" wording would
					// therefore instruct a notify-owned job's model to repeatedly await
					// a job for which a notification is pending — contradicting that
					// incumbent contract. The continuation advice is consequently
					// CONDITIONAL on whether THIS job is notification-owned, and it
					// refers to the EXISTING `notification=pending` contract instead of
					// introducing a new notification-state derivation.
					//
					// `notifyRequested` is the incumbent launch-time
					// notification-ownership decision already computed above (line 1262)
					// — this correction derives NO new notification state, and it
					// changes no command manager, coordinator, ownership, deadline,
					// cancellation, notification arbitration, AOL eligibility, TWL or
					// stagnation authority.
					const notificationOwned = notifyRequested
					// ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01-C1 (HOBA-01-C1, W3).
					//
					// CONFLICTING PRODUCER, REPAIRED. This envelope previously
					// ended with the UNCONDITIONAL advice "The bounded wait may
					// return running again; if so, keep waiting on the same job
					// id." Since HOBA-01 the `command_status` contract states the
					// opposite preference: a bounded wait that returns
					// `state=running` ENDS the tool phase and costs another model
					// request, so a caller blocked solely on the final result must
					// use the host-owned terminal await. Leaving the old sentence
					// here produced contradictory model-facing guidance — one
					// producer recommending terminal awaiting, another requesting
					// repeated 30-second waits.
					//
					// Only the guidance sentence changes. The bounded-wait
					// affordance, its advertised payload, the job identity, the
					// notification-ownership branch and every authority below are
					// untouched.
					const awaitInstruction =
						"The command is still running; its terminal outcome is not established yet. " +
						"If you need its result, observe this existing job with command_status. " +
						`If you are blocked SOLELY on the final result, use {"jobId":"${start.jobId}","awaitTerminal":true}: ` +
						"the host waits for the authoritative terminal outcome in ONE invocation and charges no further request. " +
						`For a deliberately bounded observation instead, use {"jobId":"${start.jobId}","waitMs":${MAX_STATUS_WAIT_MS}}; ` +
						"a bounded wait that returns state=running costs you another request, so PREFER awaitTerminal over repeated bounded waits. " +
						"do not relaunch the command merely to obtain its result. " +
						"Continue other independent authorized work while the command runs."
					// The notify-owned variant must NOT instruct the model to repeatedly
					// await a job whose completion notification is pending — under the
					// incumbent `notification=pending` contract the notification (not
					// the model) is the terminal-completion authority.
					const notificationAwareInstruction = notificationOwned
						? "The command is still running; its terminal outcome is not established yet. " +
							"This job is notification-owned: command_status reports notification=pending for it, " +
							"so a background completion WILL notify you — do not repeatedly await this job; " +
							"continue with other independent authorized work and let the notification deliver the result. " +
							"do not relaunch the command merely to obtain its result."
						: awaitInstruction
					const runningPayload = {
						status: "running" as const,
						jobId: start.jobId,
						elapsedMs: start.elapsedMs,
						deadlineRemainingMs: start.deadlineRemainingMs,
						outputTruncated: start.outputTruncated,
						stdout: start.stdout,
						// The actionable continuation affordance.
						await: {
							tool: "command_status",
							jobId: start.jobId,
							waitMs: MAX_STATUS_WAIT_MS,
							instruction: notificationAwareInstruction,
						},
					}
					return JSON.stringify(runningPayload)
				}
				// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01-CORRECTION03:
				// terminal path — the command completed before the
				// wait budget expired. Use the terminalPromise with
				// `becameIdle` (race-safe transition metadata from the
				// manager's `finalize()` seam). For fast-path commands,
				// the promise is already resolved and the `.then()`
				// fires in the next microtask; for slow-path commands
				// that completed during the wait-budget race, the
				// `.then()` fires the same way (the manager's
				// `exitTransition` resolves before `makeStartResult`).
				//
				// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
				// (correction01): fire the per-job terminal signal
				// UNCONDITIONALLY (not gated on `becameIdle`) so the
				// host projection can flip a SINGLE job in a multi-job
				// session. The aggregate >0->0 signal is derived from
				// the host's running-count of the projection map, not
				// from the runner's callback cardinality. This site
				// stays a no-op when the manager never reached the
				// RUNNING branch (the fast-path case where the tool
				// returned terminal synchronously) — the synchronous
				// terminal state is already handled by the early-return
				// paths below; no projection update is required.
				//
				// (Guarded by `start.becameActive` — the flag that
				// indicates the job actually entered the manager's
				// active Map. The RUNNING handler at line 822 only
				// fires `(true, jobId)` when `becameActive === true`;
				// the matching per-job terminal signal must be
				// gated by the same condition so the projection
				// map does not accumulate phantom entries for
				// synchronous-fast-path terminals that never had a
				// corresponding start signal.)
				if (start.becameActive) {
					start.terminalPromise.then(({ jobId, terminalState }) => {
						notifyBackgroundStateChange(false, jobId, terminalState, ownerResolution?.sessionId)
					})
				}
				// Terminal path. Preserve existing CommandExitError so the
				// SDK wrapper records the existing telemetry; for success,
				// return stdout as before.
				//
				// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01: the
				// fast path's terminal observation was already reported
				// SYNCHRONOUSLY from `start` (the manager's authoritative
				// terminal snapshot), so NO second terminal observation is
				// emitted here — a duplicate terminal record for the same
				// execution would violate the cardinality contract.
				// ACT-CLINEMM-ESPC-03-C1 (C01) — THE BACKGROUND FAST-PATH
				// TERMINAL OBSERVATION IDENTITY.
				//
				// `start.state === "exited" && start.exitCode === 0` is the ONLY
				// positive terminal outcome of the managed job. The identity is
				// the digest of `combinedOutput` — the job's own delivered
				// output — taken BEFORE the host appends its volatile
				// `[command-job-id] <jobId>` presentation line below.
				//
				// The RUNNING handoff above returned a JSON envelope with
				// `status: "running"` and reported NOTHING: a resolved promise
				// is not a terminal outcome. The deadline_exceeded, cancelled,
				// spawn_failed, containment_failed and non-zero exit branches
				// below throw and report NOTHING.
				// ACT-CLINEMM-ESPC-03-C1-C8 (R23) — THE COMPLETENESS GUARD ON THE
				// MANAGED FAST-PATH OBSERVATION IDENTITY.
				//
				// `start.outputTruncated` is the job manager's OWN authority that
				// a stream DROPPED content before this seam read it. A positive
				// terminal outcome over that snapshot is NOT a COMPLETE delivered
				// observation, so the identity is WITHHELD — ONLY the admission
				// of the identity is withheld: the delivered bytes, the exit
				// classification, the job reference and the command's execution
				// are unchanged, and this branch still returns the positive
				// terminal result below.
				if (start.state === "exited" && start.exitCode === 0) {
					if (start.outputTruncated !== true) {
						reportObservation(readObservationFactReporter(context.metadata), {
							observationId: digestObservation(combinedOutput),
						})
					}
					// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01
					// (RER-01 C1): the foreground TERMINAL result must expose
					// the job id.
					//
					// The reference syntax the ledger advertises is
					// `command-job:<jobId>` — "the job id is shown in the
					// command's tool result". The BACKGROUND path already
					// returns `jobId` (the `runningPayload` above). The
					// FOREGROUND path did NOT: it returned bare stdout, so
					// the model could never construct the reference it was
					// told to cite, and the capability was unreachable for
					// exactly the commands the model runs most often.
					//
					// The job id is APPENDED, never substituted: the stdout the
					// model reads is preserved verbatim, and the identity is
					// added as a trailing line so the result stays a plain
					// string (the tool's contract) and any existing consumer
					// that reads the output still sees it.
					return `${combinedOutput}\n[command-job-id] ${start.jobId}`
				}
				if (start.state === "deadline_exceeded") {
					const text =
						combinedOutput.length > 0
							? `[Command exceeded the host execution deadline]\n${combinedOutput}`
							: `[Command exceeded the host execution deadline]`
					throw new CommandExitError(start.exitCode ?? 1, text)
				}
				if (start.state === "cancelled") {
					const text =
						combinedOutput.length > 0 ? `[Command was cancelled]\n${combinedOutput}` : `[Command was cancelled]`
					throw new CommandExitError(start.exitCode ?? 1, text)
				}
				if (start.state === "spawn_failed") {
					// ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01:
					// additive host-owned diagnostic; START_FAILED, never mislabeled
					// as a missing tool or an ordinary exit.
					const spawnDiagnostic = appendToolchainDiagnosticLine({
						terminalState: "spawn_failed",
						output: combinedOutput,
						occurrenceId: start.jobId,
					})
					const base = start.signal ?? "Command failed to spawn"
					throw new Error(spawnDiagnostic ? `${base}\n${spawnDiagnostic}` : base)
				}
				// exited with non-zero — preserve CommandExitError shape.
				// ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01:
				// additive host-owned diagnostic. `start.state` is "exited" or
				// "containment_failed" here; both keep their incumbent
				// CommandExitError class and exit code.
				const backgroundDiagnostic = appendToolchainDiagnosticLine({
					terminalState: start.state === "containment_failed" ? "containment_failed" : "exited",
					exitCode: start.exitCode,
					output: combinedOutput,
					occurrenceId: start.jobId,
				})
				throw new CommandExitError(
					start.exitCode ?? 1,
					`${
						combinedOutput.length > 0
							? `[Command exited with code ${start.exitCode ?? 1}]\n${combinedOutput}`
							: `[Command exited with code ${start.exitCode ?? 1}]`
					}${backgroundDiagnostic ? `\n${backgroundDiagnostic}` : ""}`,
				)
			} catch (error) {
				// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2):
				// capture a REAL structured execution error (a host filesystem
				// error carrying a real errno) before it is re-thrown. The
				// observation never changes the error or the outcome.
				captureStructuredFailure(error, context, admittedTaskId)
				// ACT-CLINEMM-HTEC02-PRELAUNCH-OBSERVATION-CAPACITY-ADMISSION
				// (CORR-POST-START-TIMEOUT-01): when the
				// `failClosedPostLaunch` helper throws, the
				// throw carries the permit-release decision
				// via the `permitReleasedOnThrow` flag. The
				// outer catch MUST honor that decision:
				//   - `true`  : the fail-closed path already
				//               released the permit (the
				//               `terminal_observed` happy
				//               path). The outer catch MUST
				//               NOT release again.
				//   - `false` : the fail-closed path conserved
				//               the permit (the `timeout` /
				//               `cancel_error` paths of the
				//               post-launch repair). The
				//               outer catch MUST NOT release
				//               either; the permit stays
				//               held because the supervised
				//               job's terminality is UNKNOWN
				//               (timeout) or the cancel
				//               call itself failed
				//               (cancel_error).
				//   - The throw is NOT a `PostLaunchFailClosedError`
				//     (e.g. the launch-time pre-cancel throw,
				//     or a `CommandExitError` from the fast
				//     path). The pre-cancel throws happen
				//     BEFORE any settlement step; the
				//     `failClosedPostLaunch` helper was
				//     never called; the permit was never
				//     attached to an obligation. The catch
				//     releases the permit (this matches
				//     the original pre-fix behavior).
				const isFailClosedThrow = error instanceof PostLaunchFailClosedError
				if (permitId !== undefined && (!isFailClosedThrow || error.permitReleasedOnThrow)) {
					options.backgroundNotifyCoordinator?.releaseReservation(permitId)
					permitId = undefined
				}
				// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01:
				//
				// A command that FAILED TO LAUNCH is NOT an exited
				// subprocess. When `manager.start()` itself throws, no
				// process was ever spawned, so the observation is
				// `spawn_failed` with NO exit code.
				//
				// The exit code is NEVER synthesized from the wrapper
				// error: a `CommandExitError(1)` thrown by the fast path
				// carries a wrapper convention, not an observed exit code,
				// and it is NOT reported as one.
				if (start === undefined) {
					reportCommandProcessObservation(
						context.metadata,
						{ terminalState: "spawn_failed" },
						"background",
						"background_job_manager_launch",
					)
				}
				// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01-CORRECTION03:
				// on any thrown error (CommandExitError, spawn_failed,
				// etc.) the background command is no longer in-flight.
				// Use the terminalPromise with `becameIdle` so the
				// projection flip is race-safe under concurrent
				// terminal-completions. The RUNNING branch above already
				// attached a listener for the async case; we add another
				// here for the catch path (errors can also fire after
				// manager.start() returns).
				//
				// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
				// (correction01): fire per-job (not gated on
				// `becameIdle`) so multi-job projection stays
				// accurate. The terminal reason (`terminalState`)
				// is forwarded so cancelled/deadline_exceeded
				// render correctly in the chat row. Same
				// `becameActive` guard as the fast-path branch
				// above — only fire if the job had a
				// corresponding start signal.
				if (start?.terminalPromise && start.becameActive) {
					start.terminalPromise.then(({ jobId, terminalState }) => {
						notifyBackgroundStateChange(false, jobId, terminalState, ownerResolution?.sessionId)
					})
				}
				// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: use the resolved host
				// label (`standalone` vs `vscode`) — see the success-path
				// capture above.
				telemetryService.captureTerminalExecution(false, terminalType, "child_process", {
					...(error instanceof CommandExitError && { exitCode: error.exitCode }),
					...describeBackgroundFailure(error),
					terminalExecutionMode: "backgroundExec",
				})
				throw error
			}
		}

		// Foreground path — use VscodeTerminalManager
		if (!terminalManager) {
			terminalManager = getTerminalManager()
		}
		try {
			return await executeForeground(
				command,
				commandCwd || cwd,
				terminalManager,
				MAX_COMMAND_OUTPUT_CHARS,
				context.signal,
				options.foregroundCommands,
				profileId,
				// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01: the
				// foreground terminal's completion details are the ONLY
				// authority for this command's process outcome.
				context.metadata,
				// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01: the raw-output
				// observer for the filesystem-permission capture. It receives
				// the command's output BEFORE the model-visible truncation, and
				// reports whether the host already dropped part of it.
				//
				// CORRECTION01 (W2 D4): the observation is filed under the task
				// that owned the command at ADMISSION.
				(rawOutput: string, outputDropped?: boolean) =>
					captureRawOutput(rawOutput, context, { taskId: admittedTaskId, outputDropped }),
				// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01
				// (RER-01 C1): the managed job id for this foreground
				// execution, when the host allocated one. It is resolved at
				// COMPLETION TIME and never invented, so a foreground terminal
				// that is not a managed job carries no identity line.
				options.getForegroundManagedJobId,
				// ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01:
				// the context-bound readiness status for THIS command's
				// environment, resolved at completion time. Constructed from the
				// trusted host context only: no probe, no discovery and no
				// observation invention.
				() =>
					buildToolchainReadinessRequest({
						workspaceRoot: cwd,
						commandCwd: commandCwd || cwd,
						environment: isStandaloneHost()
							? "standaloneTerminal"
							: profileId
								? `vscodeTerminal:${profileId}`
								: "vscodeTerminal",
						configurationRevision: resolveToolchainConfigurationRevision(),
						getToolchainReadinessObservations: options.getToolchainReadinessObservations,
						// ACT-CLINEMM-AA-05-32-C3-C2 (W1 N1/N2 RED): this command's
						// launch is the foreground terminal, whose environment the
						// IDE decides. The host holds no captured launch material to
						// bind, so the request declares the effective context
						// UNESTABLISHED and readiness is withheld — never promoted
						// from the host provider's memoised snapshot.
						effectiveContextUnestablished: true,
					}),
			)
		} catch (error) {
			// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2):
			// capture a REAL structured execution error before it is
			// re-thrown. The observation never changes the error or the
			// outcome.
			captureStructuredFailure(error, context, admittedTaskId)
			throw error
		}
	}
}
