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
 *                                      phase, model streaming, LAUNCH-TIME OWNER
 *                                      SESSION ID (`backgroundCommandJobOwner
 *                                      SessionIds`, the host's existing
 *                                      PHCF01/PHCF17 owner metadata), and the
 *                                      command envelope's own host-reported
 *                                      `exitCode` / `elapsedMs`.
 *   DERIVABLE                          context/steer/wake grouping (from
 *                                      `delivery` + `jobId`), row ordering,
 *                                      terminal-vs-running split, owner scope
 *                                      (owner ∩ active session).
 *   UNAVAILABLE_FROM_PROJECTION        per-row delivery acknowledgement,
 *                                      authority-bearing completion-hold
 *                                      state, host-owned await state, live
 *                                      elapsed time for a RUNNING job (no
 *                                      per-job timestamp is published and the
 *                                      panel must not poll). These are rendered
 *                                      as explicitly unavailable, never
 *                                      invented.
 *   LIVE_UNOBSERVABLE                  the number of FUTURE provider
 *                                      dispatches. Never predicted.
 *
 * SESSION / TASK FENCING (W6, corrected in BJCC-04-C1)
 * ---------------------------------------------------
 * `backgroundCommandJobStates` is CONTROLLER-LEVEL and session-LESS — the host
 * does NOT reset it on task/session replacement, so a previous session's rows
 * would otherwise leak into the active projection.
 *
 * `running` IS NOT EVIDENCE OF OWNERSHIP (BJCC-04-C1 W1). The fence used here
 * is the OWNER METADATA the host already publishes, plus the structured
 * command envelope:
 *
 *   ownerScope === "foreign"  ⇒ the host recorded a launch-time owner session
 *                               different from the active session. The row is
 *                               excluded from the panel and is NEVER offered a
 *                               cancellation control.
 *   terminal row              ⇒ in scope only when THIS task's transcript
 *                               carries its originating STRUCTURED COMMAND
 *                               ENVELOPE (see `collectTranscriptJobs`).
 *   running row, owner known
 *   to be the active session   ⇒ in scope (live host-owned liveness for a job
 *                               this session actually launched).
 *   running row, owner ABSENT  ⇒ in scope as UNCLASSIFIED provenance (the host
 *                               did not publish an owner, which is common for
 *                               older hosts); it is labelled as such and its
 *                               cancellation request is still authorized by
 *                               the host mutation boundary, not by React.
 *
 * ARBITRARY TRANSCRIPT TEXT IS NOT AN OWNERSHIP AUTHORITY (BJCC-04-C1 W1).
 * Association is restricted to the legitimate structured command envelope: a
 * `say === "command"` message whose payload is the host's own JSON command
 * result carrying `jobId`. An ordinary user or assistant message that merely
 * MENTIONS a jobId is inert.
 *
 * This is a projection-only exclusion — no host obligation is cleared,
 * cancelled or settled by it.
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
	/**
	 * TRUE only for a RECOGNISED terminal execution state. An `unknown` state is
	 * neither running nor known-terminal: it must not be counted as a known
	 * terminal job (BJCC-04-C1 W2).
	 */
	isTerminal: boolean
	/** True for terminal classes that must never read as ordinary success. */
	isFailure: boolean
	/**
	 * The host's OWN launch-time owner classification for this job:
	 *   "active_session" — the host recorded this session as the owner.
	 *   "foreign"        — the host recorded a DIFFERENT session as the owner.
	 *   "unknown"        — the host published no owner for this identity.
	 */
	ownerScope: BackgroundJobOwnerScope
	/**
	 * ACT-CLINEMM-BJCC-05 (W3.1): why this row is presented. Distinguishes a
	 * session-owned RUNNING command from a task-correlated TERMINAL command from
	 * genuinely unknown ownership. Presentation only.
	 */
	provenance: BackgroundJobProvenance
	/** Operator-facing provenance label (always present, never implicit). */
	provenanceLabel: string
	/**
	 * Exit-code presentation. Populated ONLY from the host's own structured
	 * command envelope when it published an `exitCode`; otherwise the honest
	 * "unavailable" text — never a guessed 0.
	 */
	exitCodeLabel: string
	/**
	 * Elapsed execution time, derived ONLY from the host's own reported
	 * `elapsedMs` in the structured command envelope (the value the host
	 * measured at publication). A RUNNING job never renders it: live elapsed
	 * time would require polling, which is forbidden. Undefined (not rendered)
	 * rather than fabricated.
	 */
	elapsedLabel?: string
	/** True when a terminal wake for THIS job is still queued. */
	hasPendingTerminalWake: boolean
	/**
	 * Cancellation is offered ONLY for a running job whose ownership is not
	 * recorded as foreign. The actual authorization is verified at the HOST
	 * mutation boundary — this flag is a presentation affordance, not the
	 * authority (BJCC-04-C1 W1).
	 */
	canCancel: boolean
}

/** The host's existing launch-time owner classification (BJCC-04-C1 W1). */
export type BackgroundJobOwnerScope = "active_session" | "foreign" | "unknown"

/**
 * ACT-CLINEMM-BJCC-05 (W3.1) — the EXPLICIT provenance classification.
 *
 * `ownerScope` says WHO the host attributes the job to. This says WHY the row is
 * in the panel at all, which is what the operator actually needs to tell apart:
 *
 *   "session_owned_running"     — a live command this SESSION launched. Its
 *                                 liveness is host-owned and current.
 *   "task_correlated_terminal"  — a terminal outcome correlated to THIS TASK
 *                                 through its structured command envelope. It is
 *                                 evidence about this task, not about any other
 *                                 session's work.
 *   "unknown_ownership"         — the host published neither an owner nor a task
 *                                 correlation this build can rely on. Rendered as
 *                                 explicitly unclassified; never promoted.
 *
 * It is presentation only and confers no authority.
 */
export type BackgroundJobProvenance = "session_owned_running" | "task_correlated_terminal" | "unknown_ownership"

/** Primary runtime activity (W3). Presentation concepts, not host phases. */
export type RuntimeActivityKind =
	| "generating"
	| "working"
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
	/** Jobs the host reports as `running` AND are not recorded as foreign. */
	runningCount: number
	/**
	 * TERMINAL jobs in the declared scope. Scope = THE ACTIVE TASK: a terminal
	 * job counts only when its originating structured command envelope is in
	 * this task's transcript (see the fence rationale above) and the host has
	 * not recorded a foreign owner.
	 */
	terminalCount: number
	/**
	 * Jobs whose host state this webview does not recognise. They are rendered
	 * with an explicit unknown state and are NEVER folded into
	 * `terminalCount`: an unknown state is not a known terminal job
	 * (BJCC-04-C1 W2).
	 */
	unknownStateCount: number
	/**
	 * Jobs the host attributes to a DIFFERENT session. They are not rendered as
	 * rows; the count exists so the exclusion stays visible instead of silent
	 * (BJCC-04-C1 W1 FOREIGN_ROW_CONSERVATION).
	 */
	foreignJobCount: number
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
	/**
	 * Host LAUNCH-TIME owner session id per jobId (the existing PHCF01/PHCF17
	 * owner metadata, published read-only). This — not `running` — is the
	 * ownership authority (BJCC-04-C1 W1).
	 */
	backgroundCommandJobOwnerSessionIds?: Record<string, string> | undefined
	/** The session identity the published snapshot was built for. */
	backgroundCommandActiveSessionId?: string | undefined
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
 * `exited` reads "exit code unavailable" when the host published no exit code;
 * when the host's own envelope carries one, the row renders the EXACT code
 * instead (BJCC-04-C1 W2). Distinguishing exit 0 from a non-zero exit always
 * comes from the host, never from inference.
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
	// The legacy terminal value without a reason. BJCC-04-C1 (W2): it says
	// "terminated", NOT "settled" — terminal execution is not evidence that an
	// observation was settled, delivered, acknowledged or completed.
	terminal: "Terminated — outcome unavailable",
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
export function canonicalizeJobExecutionState(raw: string | undefined): BackgroundJobExecutionState {
	if (raw === undefined) {
		return "unknown"
	}
	return (HOST_JOB_STATES as readonly string[]).includes(raw) ? (raw as BackgroundJobExecutionState) : "unknown"
}

function canonicalizeState(raw: string | undefined): BackgroundJobExecutionState {
	return canonicalizeJobExecutionState(raw)
}

/**
 * The structured command-envelope payload fields this projection reads. They are
 * the HOST'S OWN published command result (`vscode-run-commands-tool` /
 * `command-job-manager` snapshots), not model commentary.
 */
export interface StructuredCommandEnvelope {
	jobId: string
	exitCode?: number
	elapsedMs?: number
}

/**
 * Parse a STRUCTURED COMMAND ENVELOPE out of a transcript message.
 *
 * BJCC-04-C1 (W1) — ARBITRARY TRANSCRIPT TEXT IS NOT AN OWNERSHIP AUTHORITY.
 * The delivered selector matched `"jobId":"…"` in ANY message text, so ordinary
 * operator or assistant prose that merely MENTIONED a job identity silently
 * became an ownership authority. Association is now restricted to the
 * legitimate structured envelope the incumbent chat command card already keys
 * on:
 *
 *   - `type === "say"` and `say === "command"` (the command row), and
 *   - the payload after the output delimiter parses as the host's JSON command
 *     result carrying a string `jobId`.
 *
 * Anything else — including a `command` row whose payload is not the host's
 * JSON envelope — contributes NOTHING.
 */
export function parseStructuredCommandEnvelope(message: {
	type?: string | undefined
	say?: string | undefined
	text?: string | undefined
}): StructuredCommandEnvelope | undefined {
	if (message.type !== "say" || message.say !== "command") {
		return undefined
	}
	const text = message.text
	if (!text) {
		return undefined
	}
	const outputIndex = text.indexOf(COMMAND_OUTPUT_STRING)
	const payload = outputIndex === -1 ? undefined : text.slice(outputIndex + COMMAND_OUTPUT_STRING.length).trim()
	if (!payload || !payload.startsWith("{")) {
		return undefined
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(payload)
	} catch {
		return undefined
	}
	if (typeof parsed !== "object" || parsed === null) {
		return undefined
	}
	const record = parsed as Record<string, unknown>
	const jobId = record.jobId
	if (typeof jobId !== "string" || jobId.length === 0) {
		return undefined
	}
	const exitCode = typeof record.exitCode === "number" ? record.exitCode : undefined
	const elapsedMs = typeof record.elapsedMs === "number" ? record.elapsedMs : undefined
	return {
		jobId,
		...(exitCode !== undefined ? { exitCode } : {}),
		...(elapsedMs !== undefined ? { elapsedMs } : {}),
	}
}

/**
 * Legacy text-level identity extraction, retained ONLY for callers that already
 * hold a command payload. It is NOT an ownership authority and is not used by
 * `collectTranscriptJobs` (which requires `parseStructuredCommandEnvelope`).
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
 * Build the session/task-scoped job identity → envelope map from THIS task's
 * transcript. ONLY legitimate structured command envelopes contribute
 * (BJCC-04-C1 W1): arbitrary user/assistant prose that mentions a jobId is
 * inert. Read-only association; it confers no ownership and no authority.
 */
function collectTranscriptJobs(taskMessages: readonly ClineMessage[]): Map<string, StructuredCommandEnvelope> {
	const jobs = new Map<string, StructuredCommandEnvelope>()
	for (const message of taskMessages) {
		const envelope = parseStructuredCommandEnvelope(message)
		if (envelope === undefined) {
			continue
		}
		const existing = jobs.get(envelope.jobId)
		// Keep the FIRST description observed for an identity, but prefer a
		// LATER envelope that carries the host's exit code / elapsed value: the
		// terminal envelope is the richer one.
		if (existing === undefined) {
			jobs.set(envelope.jobId, envelope)
			continue
		}
		jobs.set(envelope.jobId, {
			jobId: envelope.jobId,
			...((envelope.exitCode ?? existing.exitCode) !== undefined
				? { exitCode: envelope.exitCode ?? existing.exitCode }
				: {}),
			...((envelope.elapsedMs ?? existing.elapsedMs) !== undefined
				? { elapsedMs: envelope.elapsedMs ?? existing.elapsedMs }
				: {}),
		})
	}
	return jobs
}

/** Bounded command description for the FIRST structured envelope of a job. */
function describeFromTranscript(taskMessages: readonly ClineMessage[], jobId: string): string | undefined {
	for (const message of taskMessages) {
		const envelope = parseStructuredCommandEnvelope(message)
		if (envelope?.jobId === jobId) {
			return describeCommandText(message.text)
		}
	}
	return undefined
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
		unknownStateCount: 0,
		foreignJobCount: 0,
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
 * Project the runtime activity (W3, corrected in BJCC-04-C1).
 *
 * Every branch is driven by an ACTUAL runtime authority. In particular:
 *   - "Generating" requires `thinkingPresentation.modelStreaming` (the canonical
 *     "model is producing output" signal) — never model commentary. It is a
 *     MODEL-OUTPUT observation only: it does not assert anything about the
 *     lifetime of the surrounding provider request.
 *   - A `streaming` phase WITHOUT model-output evidence is NOT tool execution
 *     (BJCC-04-C1 W2). The delivered selector emitted "Executing tool" for it,
 *     which manufactured an execution fact from the absence of another fact.
 *     It now reads as an explicitly unclassified working phase.
 *   - Host-owned waiting is NOT inferred: the host await state is not published
 *     to the webview (UNAVAILABLE_FROM_PROJECTION), so no "waiting for background
 *     job" primary state is ever emitted.
 *   - ERROR / PAUSED / WAITING-FOR-USER are NEVER erased by pending terminal
 *     wakes (BJCC-04-C1 W2). The delivered ordering let the pending-wake branch
 *     precede `error` and `resumable`, so an erroring task with undelivered
 *     background results was presented as merely "results pending delivery".
 *     Pending delivery now only suppresses a would-be "Completed".
 *   - `idle` and `completed` are distinct labels, and TURN completion is not
 *     presented as TASK completion.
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

	// 1. Observed model output is the only authority for "Generating".
	if (modelStreaming) {
		return make("generating", "Generating")
	}
	// 2. INCUMBENT authority-backed phases come next, and they are never
	//    displaced by queue cardinality: an error, a pause, an approval wait and
	//    a waiting-for-user phase are all REAL states of the task.
	if (phase === "error") {
		return make("error", "Error")
	}
	if (phase === "resumable") {
		return make("resumable", "Paused")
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
	//    as successful completion (W3).
	if (pendingTerminalWakeCount > 0) {
		return make("background_results_pending", "Background results pending delivery")
	}
	if (phase === "completed") {
		return make("completed", "Completed")
	}
	// 5. A streaming phase with NO model-output evidence: the provider-request
	//    lifetime is NOT implied and tool execution is NOT implied. Rendered as
	//    an explicitly unclassified working phase.
	if (phase === "streaming") {
		return make("working", "Working — model output not observed")
	}
	// 6. `idle` is NOT completed: the task is live but nothing is progressing.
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
	const ownerSessionIds = input.backgroundCommandJobOwnerSessionIds ?? {}
	const activeSessionId = input.backgroundCommandActiveSessionId

	/**
	 * OWNERSHIP CLASSIFICATION (BJCC-04-C1 W1) — from the host's own owner
	 * metadata only. `running` is NOT consulted here.
	 */
	const classifyOwner = (jobId: string): BackgroundJobOwnerScope => {
		const owner = ownerSessionIds[jobId]
		if (owner === undefined) {
			return "unknown"
		}
		if (activeSessionId === undefined) {
			// The host published an owner but not the session the snapshot was
			// built for: the comparison is impossible, so the row is honestly
			// UNKNOWN rather than assumed to be ours.
			return "unknown"
		}
		return owner === activeSessionId ? "active_session" : "foreign"
	}

	const rows: BackgroundJobRowProjection[] = []
	let foreignJobCount = 0
	for (const [jobId, rawState] of Object.entries(jobStates)) {
		const executionState = canonicalizeState(rawState)
		const isRunning = executionState === "running"
		// An `unknown` state is NOT a known terminal job (BJCC-04-C1 W2).
		const isTerminal = !isRunning && executionState !== "unknown"
		const ownerScope = classifyOwner(jobId)
		// OWNERSHIP FENCE: a job the host attributes to ANOTHER session is never
		// rendered and never offered a cancellation control, regardless of its
		// execution state.
		if (ownerScope === "foreign") {
			foreignJobCount += 1
			continue
		}
		const envelope = transcriptJobs.get(jobId)
		// SESSION/TASK FENCE: a terminal (or unclassified) job is in scope only
		// when THIS task's transcript carries its originating structured command
		// envelope. A RUNNING job is in scope when its ownership is not foreign —
		// live host-owned liveness — or, when the owner is unknown, because the
		// host published no owner to compare against.
		if (!isRunning && envelope === undefined) {
			continue
		}
		const exitCode = envelope?.exitCode
		const elapsedMs = envelope?.elapsedMs
		// BJCC-05 (W3.1): explicit provenance. A RUNNING row is presented because
		// the host reports it live for an identity it does not attribute to another
		// session; a TERMINAL row is presented because THIS task's transcript
		// carries its structured envelope. Neither is promoted into the other.
		const provenance: BackgroundJobProvenance = isRunning
			? ownerScope === "active_session"
				? "session_owned_running"
				: "unknown_ownership"
			: "task_correlated_terminal"
		const provenanceLabel =
			provenance === "session_owned_running"
				? "Launched by this session (live)"
				: provenance === "task_correlated_terminal"
					? "Terminal result correlated to this task"
					: "Ownership not published by the host"
		rows.push({
			jobId,
			commandDescription: describeFromTranscript(taskMessages, jobId),
			executionState,
			stateLabel: STATE_LABELS[executionState],
			isRunning,
			isTerminal,
			isFailure: FAILURE_STATES.has(executionState),
			ownerScope,
			provenance,
			provenanceLabel,
			// EXACT terminal outcome from the host's own envelope when it
			// published one; otherwise the explicit unavailable text.
			exitCodeLabel: exitCode === undefined ? EXIT_CODE_UNAVAILABLE : `Exit code ${exitCode}`,
			// Elapsed time comes from the host's own reported `elapsedMs`, and is
			// rendered only for a job that is no longer running (a live elapsed
			// value would require polling, which is forbidden). BJCC-05 (W3.6):
			// this is the value the host measured AT PUBLICATION — it is NOT a
			// final execution duration and is never labelled as one.
			elapsedLabel:
				isRunning || elapsedMs === undefined
					? undefined
					: `${(elapsedMs / 1000).toFixed(1)}s measured at publication (not a final duration)`,
			hasPendingTerminalWake: wakeJobIds.has(jobId),
			// Cancellation is offered ONLY for a running job. `ownerScope` is
			// already known NOT to be foreign here (the ownership fence above
			// excludes every foreign identity), so this remains a presentation
			// affordance; the HOST mutation boundary is the authority.
			canCancel: isRunning,
		})
	}

	// Running jobs first (W1 layout), then terminal jobs in reverse insertion
	// order so the most recently settled identity is nearest the running block.
	const runningRows = rows.filter((row) => row.isRunning)
	const terminalRows = rows.filter((row) => row.isTerminal).reverse()
	const unknownStateRows = rows.filter((row) => row.executionState === "unknown")

	const summaryBase = classifyQueuedPrompts(queuedPrompts)
	const summary: BackgroundJobSummaryProjection = {
		...summaryBase,
		runningCount: runningRows.length,
		terminalCount: terminalRows.length,
		unknownStateCount: unknownStateRows.length,
		foreignJobCount,
	}

	const activity = projectRuntimeActivity({
		turnState: input.turnState,
		thinkingPresentation: input.thinkingPresentation,
		runningCount: summary.runningCount,
		pendingTerminalWakeCount: summary.pendingTerminalWakeCount,
	})

	return {
		rows: [...runningRows, ...terminalRows, ...unknownStateRows],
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
	// ACT-CLINEMM-BJCC-06 (W5/W6): every clause is COMMAND terminology with an
	// explicit scope. The heading above this line is the persistent
	// "Background commands", so the clauses never repeat "background", never
	// present a partial projection as a comprehensive execution history, and
	// never let a finished command read as a successful one.
	if (summary.runningCount > 0) {
		parts.push(`${summary.runningCount} running ${plural(summary.runningCount, "command", "commands")} in this session`)
	}
	if (summary.terminalCount > 0) {
		// "finished" states the boundary, not the outcome: exit code 0 and a
		// non-zero exit are both finished, and neither is claimed here.
		parts.push(`${summary.terminalCount} finished ${plural(summary.terminalCount, "command", "commands")} in this task`)
	}
	// An unrecognised host state is neither running nor finished: it is surfaced
	// as its own honest clause so it is never silently folded into either.
	if (summary.unknownStateCount > 0) {
		parts.push(
			`${summary.unknownStateCount} ${plural(summary.unknownStateCount, "command", "commands")} with unknown outcome`,
		)
	}
	if (summary.pendingTerminalWakeCount > 0) {
		// BJCC-05 (W3.2): this is QUEUE-ENTRY cardinality (one wake per queued
		// delivery entry), not the number of unique terminal results, and it is
		// never presented as a running command.
		parts.push(
			`${summary.pendingTerminalWakeCount} pending delivery ${plural(summary.pendingTerminalWakeCount, "entry", "entries")}`,
		)
	}
	// Jobs the host attributes to another session are excluded from the rows but
	// the exclusion stays visible (never a silent drop).
	if (summary.foreignJobCount > 0) {
		parts.push(`${summary.foreignJobCount} from another session`)
	}
	if (parts.length === 0) {
		return "No background commands in this task"
	}
	// ACT-CLINEMM-BJCC-06 (W5): the task/session scope of this projection is
	// EXPLICIT. The counts are the rows this panel currently projects — they are
	// not a comprehensive history of every command the host has ever run.
	parts.push("(this task's transcript)")
	return parts.join(" · ")
}
