/**
 * ACT-CLINEMM-BJCC-04 (W0/W1/W3/W5/W6) — PURE presentation projection for the
 * background-job control surface.
 *
 * WHAT THIS FILE IS
 * -----------------
 * A pure function of ALREADY-PUBLISHED host authorities. It introduces NO
 * execution authority, NO job registry, NO scheduler and NO notification
 * authority. It never mutates, settles, delivers, cancels or completes
 * anything: the returned value is a rendering description only.
 *
 * AUTHORITATIVE SOURCES (all pre-existing wire fields)
 * ---------------------------------------------------
 *   `backgroundCommandJobStates`  -> `ExtensionState` (host `SdkController
 *                                    .updateBackgroundCommandState`, fed by
 *                                    the authoritative `CommandJobManager`)
 *                                    job identity + execution state + terminal
 *                                    outcome.
 *   `backgroundCommandRunning`    -> the host scalar gauge. Invariant (host):
 *                                    `Object.values(jobStates).includes("running")
 *                                    === backgroundCommandRunning`.
 *   `queuedPrompts`               -> `SdkController` pending-prompt list
 *                                    (`sdkHost.pendingPrompts("list")`).
 *                                    `jobId` present => the entry was enqueued
 *                                    by the terminal-wake path.
 *   `turnState`                   -> `TurnStateTracker` phase projection.
 *   `thinkingPresentation`        -> canonical "model is producing output"
 *                                    signal (`modelStreaming`).
 *   the current task transcript   -> the SESSION/TASK FENCE (see below).
 *
 * FIELD AVAILABILITY CLASSIFICATION (honest, per W0)
 * -------------------------------------------------
 *   AVAILABLE                          job identity, execution state, terminal
 *                                      outcome, pending-wake identity, runtime
 *                                      phase, model streaming.
 *   DERIVABLE                          context/steer/wake grouping (from
 *                                      `delivery` + `jobId`), row ordering,
 *                                      terminal-vs-running split.
 *   UNAVAILABLE_FROM_PROJECTION        exit code, elapsed execution time,
 *                                      per-row delivery acknowledgement,
 *                                      authority-bearing completion-hold
 *                                      state, host-owned await state.
 *                                      These are rendered as explicitly
 *                                      unavailable, never invented.
 *   LIVE_UNOBSERVABLE                  the number of FUTURE provider
 *                                      dispatches. Never predicted.
 *
 * SESSION / TASK FENCING (W6)
 * --------------------------
 * `backgroundCommandJobStates` is CONTROLLER-LEVEL and session-LESS — the host
 * does NOT reset it on task/session replacement, so a previous session's
 * terminal rows would otherwise leak into the active projection. The fence
 * used here is the CURRENT TASK TRANSCRIPT: a background job is in scope when
 *
 *   - it is `running` (live host-owned liveness authority — always in scope), or
 *   - its `jobId` appears in THIS task's messages (the originating command
 *     envelope).
 *
 * A terminal job whose jobId is not in this task's transcript belongs to
 * another task/session and is excluded. This is a projection-only exclusion —
 * no host obligation is cleared, cancelled or settled by it.
 */
import { COMMAND_OUTPUT_STRING } from "@shared/combineCommandSequences"
import type { ClineMessage, QueuedPrompt, ThinkingPresentationProjection, TurnState } from "@shared/ExtensionMessage"

/**
 * The canonical execution-state vocabulary, verbatim from the host.
 * `unknown` is NOT a host value: it is the honest fallback for a state the
 * webview does not recognise (e.g. a newer host published a state this webview
 * build does not know). Unknown states must remain visibly unknown.
 */
export type BackgroundJobExecutionState =
	| "running"
	| "exited"
	| "cancelled"
	| "deadline_exceeded"
	| "spawn_failed"
	| "containment_failed"
	| "terminal"
	| "unknown"

/** One rendered job row. Presentation only — never an authority. */
export interface BackgroundJobRowProjection {
	/** The exact host job identity (`cmd_…`). Never synthesised. */
	jobId: string
	/**
	 * Bounded, privacy-safe description of the originating command.
	 * Undefined when this task's transcript carries no matching command row —
	 * the row then renders an explicit "description unavailable" affordance.
	 */
	commandDescription?: string
	/** Canonical execution state (or the honest `unknown` fallback). */
	executionState: BackgroundJobExecutionState
	/** Operator-facing state text (textual status, not colour-only). */
	stateLabel: string
	isRunning: boolean
	isTerminal: boolean
	/** True for terminal classes that must never read as ordinary success. */
	isFailure: boolean
	/**
	 * Exit-code presentation. The wire projection carries NO exit code, so this
	 * is always the honest "unavailable" text — never a guessed 0.
	 */
	exitCodeLabel: string
	/**
	 * Elapsed execution time. UNAVAILABLE_FROM_PROJECTION: no timestamp is
	 * published per job. Undefined (not rendered) rather than fabricated.
	 */
	elapsedLabel?: string
	/** True when a terminal wake for THIS job is still queued. */
	hasPendingTerminalWake: boolean
	/** Cancellation is offered ONLY for a running job (W4). */
	canCancel: boolean
}

/** Primary runtime activity (W3). Presentation concepts, not host phases. */
export type RuntimeActivityKind =
	| "generating"
	| "executing_tool"
	| "waiting_for_approval"
	| "waiting_for_user"
	| "compacting"
	| "background_results_pending"
	| "idle"
	| "completed"
	| "error"
	| "resumable"
	| "unknown"

export interface RuntimeActivityProjection {
	kind: RuntimeActivityKind
	/** Primary activity text (e.g. "Generating"). */
	primaryLabel: string
	/**
	 * Secondary background information shown BENEATH the primary activity
	 * (e.g. "9 background results pending delivery"). This is how several
	 * coexisting conditions are presented WITHOUT a new global state machine.
	 */
	secondaryBackgroundLabels: string[]
}

/** Compact summary counts (W1). Each count carries an explicit scope. */
export interface BackgroundJobSummaryProjection {
	/** Jobs the host reports as `running`. Live liveness authority. */
	runningCount: number
	/**
	 * TERMINAL jobs in the declared scope. Scope = THE ACTIVE TASK: a terminal
	 * job counts only when its originating command row is in this task's
	 * transcript (see the fence rationale above).
	 */
	terminalCount: number
	/** Terminal wakes still queued (queue entries carrying a `jobId`). */
	pendingTerminalWakeCount: number
	/**
	 * Queued OPERATOR messages (no `jobId`, no runtime-control kind). Kept
	 * distinct from terminal wakes so queue-entry cardinality is never
	 * presented as unique-job cardinality.
	 */
	queuedOperatorMessageCount: number
	/**
	 * Other runtime continuation entries (host-owned BCB continuations). Kept
	 * distinct from BOTH operator messages and terminal wakes.
	 */
	runtimeContinuationCount: number
}

export interface BackgroundJobPanelProjection {
	rows: BackgroundJobRowProjection[]
	runningRows: BackgroundJobRowProjection[]
	terminalRows: BackgroundJobRowProjection[]
	summary: BackgroundJobSummaryProjection
	activity: RuntimeActivityProjection
	/** True when there is anything worth rendering. */
	hasContent: boolean
}

export interface BackgroundJobPanelInput {
	/** Host per-job lifecycle projection, keyed by jobId. */
	backgroundCommandJobStates?: Record<string, string> | undefined
	/** Host scalar liveness gauge (backstop; the map is the primary source). */
	backgroundCommandRunning?: boolean | undefined
	/** The host pending-prompt projection. */
	queuedPrompts?: readonly QueuedPrompt[] | undefined
	/** THIS task's transcript — the session/task fence. */
	taskMessages?: readonly ClineMessage[] | undefined
	/** Canonical turn phase projection. */
	turnState?: TurnState | undefined
	/** Canonical "model is producing output" projection. */
	thinkingPresentation?: ThinkingPresentationProjection | undefined
}

/** The host's closed execution vocabulary. */
const HOST_JOB_STATES: readonly BackgroundJobExecutionState[] = [
	"running",
	"exited",
	"cancelled",
	"deadline_exceeded",
	"spawn_failed",
	"containment_failed",
	"terminal",
]

/**
 * Canonical state presentation (W1 terminal-presentation table).
 *
 * A successful command-launch tool call does NOT imply the launched command
 * completed: these labels describe the BACKGROUND COMMAND, never the tool
 * invocation (W2).
 *
 * `exited` deliberately reads "exit code unavailable": the wire projection
 * carries no exit code, so distinguishing exit 0 from a non-zero exit would
 * require manufacturing a fact. The table's third row
 * ("exited, missing exit code") is therefore the truthful rendering.
 */
const STATE_LABELS: Record<BackgroundJobExecutionState, string> = {
	running: "Running",
	exited: "Exited — exit code unavailable",
	cancelled: "Cancelled",
	deadline_exceeded: "Deadline exceeded",
	spawn_failed: "Failed to start",
	// Containment failure is NOT ordinary completion: the process group's
	// shutdown was never confirmed.
	containment_failed: "Containment failed — execution shutdown unconfirmed",
	// The legacy settled-without-a-reason value. Visibly non-classified.
	terminal: "Settled — outcome unavailable",
	unknown: "Unknown state",
}

/** Terminal classes that must never read as ordinary success. */
const FAILURE_STATES: ReadonlySet<BackgroundJobExecutionState> = new Set([
	"spawn_failed",
	"containment_failed",
	"deadline_exceeded",
])

const EXIT_CODE_UNAVAILABLE = "Exit code unavailable"

/** Canonicalise an arbitrary host string into the closed vocabulary. */
function canonicalizeState(raw: string | undefined): BackgroundJobExecutionState {
	if (raw === undefined) {
		return "unknown"
	}
	return (HOST_JOB_STATES as readonly string[]).includes(raw) ? (raw as BackgroundJobExecutionState) : "unknown"
}

/**
 * Extract the jobId from a command envelope in the transcript. This mirrors the
 * incumbent association the chat command card already performs (the running
 * envelope is the ONLY identity carrier), and is deliberately bounded: it
 * matches the `"jobId":"…"` field and nothing else.
 */
export function extractJobIdFromCommandText(text: string | undefined): string | undefined {
	if (!text) {
		return undefined
	}
	const match = text.match(/"jobId"\s*:\s*"([^"]+)"/)
	return match?.[1]
}

/**
 * Bounded, privacy-safe command description: the first line of the command
 * payload (before the output delimiter), truncated. The command text is already
 * rendered in the chat card, so this adds no new disclosure; it deliberately
 * truncates well before any output/environment content.
 */
const MAX_DESCRIPTION_CHARS = 80
export function describeCommandText(text: string | undefined): string | undefined {
	if (!text) {
		return undefined
	}
	const outputIndex = text.indexOf(COMMAND_OUTPUT_STRING)
	const commandPart = outputIndex === -1 ? text : text.slice(0, outputIndex)
	const firstLine = commandPart
		.split("\n")
		.map((line) => line.trim())
		.find((line) => line.length > 0)
	if (!firstLine) {
		return undefined
	}
	return firstLine.length > MAX_DESCRIPTION_CHARS ? `${firstLine.slice(0, MAX_DESCRIPTION_CHARS)}…` : firstLine
}

/**
 * Build the session/task-scoped job identity + description map from THIS task's
 * transcript. Only command rows contribute; this is a read-only association.
 */
function collectTranscriptJobs(taskMessages: readonly ClineMessage[]): Map<string, string | undefined> {
	const jobs = new Map<string, string | undefined>()
	for (const message of taskMessages) {
		const text = message.text ?? ""
		const jobId = extractJobIdFromCommandText(text)
		if (jobId === undefined) {
			continue
		}
		// Keep the FIRST description observed for an identity; later envelopes
		// for the same job carry the same command.
		if (!jobs.has(jobId)) {
			jobs.set(jobId, describeCommandText(text))
		}
	}
	return jobs
}

/** Pluralisation helper for the compact summary. */
function plural(count: number, singular: string, pluralForm: string): string {
	return count === 1 ? singular : pluralForm
}

/**
 * Group the host pending-prompt projection into the three DISTINCT entry kinds.
 *
 * Queue-entry cardinality is never presented as unique-job cardinality: the
 * terminal-wake count counts QUEUE ENTRIES carrying a jobId, which is exactly
 * what the host published.
 */
export function classifyQueuedPrompts(queuedPrompts: readonly QueuedPrompt[]): BackgroundJobSummaryProjection {
	let pendingTerminalWakeCount = 0
	let queuedOperatorMessageCount = 0
	let runtimeContinuationCount = 0

	for (const entry of queuedPrompts) {
		if (entry.jobId !== undefined) {
			pendingTerminalWakeCount += 1
			continue
		}
		if (entry.runtimeControlKind === "completion_continuation_control") {
			runtimeContinuationCount += 1
			continue
		}
		queuedOperatorMessageCount += 1
	}

	return {
		runningCount: 0,
		terminalCount: 0,
		pendingTerminalWakeCount,
		queuedOperatorMessageCount,
		runtimeContinuationCount,
	}
}

/** The set of jobIds that currently have a terminal wake queued. */
export function collectWakeJobIds(queuedPrompts: readonly QueuedPrompt[]): ReadonlySet<string> {
	const ids = new Set<string>()
	for (const entry of queuedPrompts) {
		if (entry.jobId !== undefined) {
			ids.add(entry.jobId)
		}
	}
	return ids
}

/**
 * Project the runtime activity (W3).
 *
 * Every branch is driven by an ACTUAL runtime authority. In particular:
 *   - "Generating" requires `thinkingPresentation.modelStreaming` (the canonical
 *     active-model-output signal) — never model commentary.
 *   - Host-owned waiting is NOT inferred: the host await state is not published
 *     to the webview (UNAVAILABLE_FROM_PROJECTION), so no "waiting for background
 *     job" primary state is ever emitted.
 *   - A terminal command with pending delivery is NEVER shown as running: pending
 *     wakes are surfaced as secondary background information and suppress a
 *     "Completed" primary label.
 *   - `idle` and `completed` are distinct labels.
 */
export function projectRuntimeActivity(input: {
	turnState?: TurnState | undefined
	thinkingPresentation?: ThinkingPresentationProjection | undefined
	runningCount: number
	pendingTerminalWakeCount: number
}): RuntimeActivityProjection {
	const { turnState, thinkingPresentation, runningCount, pendingTerminalWakeCount } = input
	const phase = turnState?.phase
	const modelStreaming = thinkingPresentation?.modelStreaming === true

	const secondary: string[] = []
	if (pendingTerminalWakeCount > 0) {
		secondary.push(
			`${pendingTerminalWakeCount} background ${plural(pendingTerminalWakeCount, "result", "results")} pending delivery`,
		)
	}
	if (runningCount > 0) {
		secondary.push(`${runningCount} background ${plural(runningCount, "command", "commands")} running`)
	}

	const make = (kind: RuntimeActivityKind, primaryLabel: string): RuntimeActivityProjection => ({
		kind,
		primaryLabel,
		secondaryBackgroundLabels: secondary,
	})

	// 1. An actual active provider request is the only authority for "Generating".
	if (modelStreaming) {
		return make("generating", "Generating")
	}
	// 2. A streaming phase WITHOUT model output is tool execution.
	if (phase === "streaming") {
		return make("executing_tool", "Executing tool")
	}
	if (phase === "awaiting_approval") {
		return make("waiting_for_approval", "Waiting for approval")
	}
	// 3. The INCUMBENT waiting-for-user semantics are preserved.
	if (phase === "awaiting_followup") {
		return make("waiting_for_user", "Waiting for user")
	}
	if (phase === "compacting") {
		return make("compacting", "Compacting context")
	}
	// 4. Pending terminal delivery dominates a would-be "Completed": a completion
	//    whose background results have not been delivered must never be presented
	//    as successful task completion (W3).
	if (pendingTerminalWakeCount > 0) {
		return make("background_results_pending", "Background results pending delivery")
	}
	if (phase === "completed") {
		return make("completed", "Completed")
	}
	if (phase === "error") {
		return make("error", "Error")
	}
	if (phase === "resumable") {
		return make("resumable", "Paused")
	}
	// 5. `idle` is NOT completed: the task is live but nothing is progressing.
	if (phase === "idle") {
		return make("idle", "Idle")
	}
	return make("unknown", "Activity unavailable")
}

/**
 * The single pure entry point consumed by the panel component.
 *
 * Deterministic: the same host snapshot always yields the same projection, and
 * NO React state, no timers and no side effects are involved.
 */
export function projectBackgroundJobPanel(input: BackgroundJobPanelInput): BackgroundJobPanelProjection {
	const taskMessages = input.taskMessages ?? []
	const queuedPrompts = input.queuedPrompts ?? []
	const transcriptJobs = collectTranscriptJobs(taskMessages)
	const wakeJobIds = collectWakeJobIds(queuedPrompts)
	const jobStates = input.backgroundCommandJobStates ?? {}

	const rows: BackgroundJobRowProjection[] = []
	for (const [jobId, rawState] of Object.entries(jobStates)) {
		const executionState = canonicalizeState(rawState)
		const isRunning = executionState === "running"
		const isTerminal = !isRunning
		// SESSION/TASK FENCE: a terminal job is in scope only when THIS task's
		// transcript carries its originating envelope. Running jobs are always in
		// scope (live host-owned liveness).
		if (isTerminal && !transcriptJobs.has(jobId)) {
			continue
		}
		rows.push({
			jobId,
			commandDescription: transcriptJobs.get(jobId),
			executionState,
			stateLabel: STATE_LABELS[executionState],
			isRunning,
			isTerminal,
			isFailure: FAILURE_STATES.has(executionState),
			exitCodeLabel: EXIT_CODE_UNAVAILABLE,
			// Elapsed execution time is not published per job: rendered as absent
			// rather than fabricated.
			elapsedLabel: undefined,
			hasPendingTerminalWake: wakeJobIds.has(jobId),
			// Cancellation is offered ONLY for a running job: a terminal job has no
			// valid cancellation request (W4).
			canCancel: isRunning,
		})
	}

	// Running jobs first (W1 layout), then terminal jobs in reverse insertion
	// order so the most recently settled identity is nearest the running block.
	const runningRows = rows.filter((row) => row.isRunning)
	const terminalRows = rows.filter((row) => row.isTerminal).reverse()

	const summaryBase = classifyQueuedPrompts(queuedPrompts)
	const summary: BackgroundJobSummaryProjection = {
		...summaryBase,
		runningCount: runningRows.length,
		terminalCount: terminalRows.length,
	}

	const activity = projectRuntimeActivity({
		turnState: input.turnState,
		thinkingPresentation: input.thinkingPresentation,
		runningCount: summary.runningCount,
		pendingTerminalWakeCount: summary.pendingTerminalWakeCount,
	})

	return {
		rows: [...runningRows, ...terminalRows],
		runningRows,
		terminalRows,
		summary,
		activity,
		hasContent: rows.length > 0 || summary.pendingTerminalWakeCount > 0,
	}
}

/**
 * The compact summary line rendered while collapsed. Each clause carries an
 * explicit scope so the operator can tell a task-scoped terminal count from a
 * queue-entry delivery count.
 */
export function formatCompactSummary(summary: BackgroundJobSummaryProjection): string {
	const parts: string[] = []
	if (summary.runningCount > 0) {
		parts.push(`${summary.runningCount} running`)
	}
	if (summary.terminalCount > 0) {
		parts.push(`${summary.terminalCount} finished in this task`)
	}
	if (summary.pendingTerminalWakeCount > 0) {
		parts.push(`${summary.pendingTerminalWakeCount} pending delivery`)
	}
	if (parts.length === 0) {
		return "No background commands"
	}
	return parts.join(" · ")
}
