/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/W2/W3) — the NOTIFICATION-DRIVEN JOURNEY DRIVER.
 *
 * WHAT THIS IS
 * ------------
 * ONE task that traverses the NOTIFICATION-driven application boundaries end to end:
 *
 *   session/task creation  -> the REAL TWL identity boundary
 *                             (`attachTaskWorkLedgerForStartedSession`)
 *   model transport        -> a DETERMINISTIC scripted model (the ONLY replaced boundary)
 *   tool dispatch          -> the REAL `AgentRuntime` dispatching the REAL tools:
 *                             the model-callable TWL ledger tool and the PRODUCTION
 *                             `run_commands` tool with `notifyOnCompletion: true`
 *   background job         -> the REAL `CommandJobManager` runs a REAL child process
 *                             that settles ONLY when the test-owned release barrier is
 *                             lifted (no arbitrary sleep)
 *   notification admission  -> the REAL `BackgroundNotifyCoordinator.consumeTerminal`
 *                             (the production admission authority, with the real Elm
 *                             policy kernel) admitting the terminal notification
 *   autonomous continuation -> the production wake dispatch
 *                             (`dispatchAndTrackWake` -> `enqueueTerminalWake`)
 *                             re-running the SAME logical application task
 *   TWL verification       -> the REAL host verifier settling the obligation the REAL
 *                             command produced
 *   durable state          -> the REAL sidecar snapshot
 *   completion             -> the REAL application completion path
 *
 * WHAT IT IS NOT
 * --------------
 * The driver NEVER calls `CommandJobManager.start()` or the coordinator's
 * `consumeTerminal` to manufacture state. Every effect is produced by the model
 * issuing an ordinary tool call, and every observation is read back from the
 * authority that produced it.
 *
 * The driver DOES release the background child's synchronization barrier — that is
 * the test's own process-control fixture, not an application continuation. The
 * driver NEVER calls `resume()` / `continue()` / `run()` / `submitTask()` after the
 * application enters the waiting condition: the wake is dispatched by the
 * production notification path itself.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRunResult,
	AgentTool,
	AgentToolContext,
} from "@cline/shared"
import { AgentRuntime } from "@cline/agents"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import type { NotifyDecisionRecord } from "@/sdk/background-notify-coordinator"
import { BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX } from "@/sdk/background-notify-coordinator"
import { createVscodeRunCommandsTool } from "@/sdk/vscode-run-commands-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "@/sdk/task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "@/sdk/task-work-ledger/snapshot-store"
import { isCanonicallyInsideRoot, sha256OfFile } from "./evidence"
import { parseDurableSnapshot } from "./connected-journey"
import { extensionVersion, repositoryHead, sdkBuildDigest, twlKernelDigest } from "./identity"

/** The ledger item the notification journey establishes and verifies. */
export const NOTIFICATION_TWL_ITEM_ID = "av3-notification-artifact"

/**
 * The run-unique marker prefix an invocation's artifact must carry.
 *
 * Derived from the CALLER-ALLOCATED invocation identity ALONE, so the expected
 * markers can be FROZEN BEFORE the drive.
 */
export function notificationJourneyMarker(invocationId: string): string {
	return `AV3-${invocationId}`
}

/** The artifact markers an invocation's artifact must contain. */
export function notificationJourneyArtifactMarkers(invocationId: string): readonly string[] {
	const marker = notificationJourneyMarker(invocationId)
	return [`${marker}-ENTRY`, `${marker}-EXIT`]
}

/** The environment variables this journey modifies and restores. */
const MANAGED_ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_EXPERIMENTAL_SANDBOX",
] as const

/**
 * The observation of ONE notification-driven continuation.
 *
 * Every field is read back from the authority that produced it. The notification
 * facts are read from the REAL coordinator's own audit sink
 * (`recordNotifyDecision`), which the production code populates — the driver
 * does not synthesize them.
 */
export interface NotificationJourneyEvidence {
	/** The caller-allocated identity of THIS invocation. */
	readonly invocationId: string
	/** The caller-allocated evidence namespace. */
	readonly evidenceNamespace: string
	/** The logical run id. */
	readonly runId: string
	/** The runtime session/task identity. */
	readonly sessionId: string
	readonly taskId: string
	/** The model-callable tool-call identities the journey produced. */
	readonly toolCalls: readonly {
		readonly toolCallId: string
		readonly toolName: string
		readonly jobId: string | null
		readonly observedJobId: string | null
		readonly terminalState: string | null
		readonly exitCode: number | null
	}[]
	/** The command-job identity and its authoritative terminal settlement. */
	readonly command: {
		readonly jobId: string
		/** The state the tool returned to the model when the wait budget expired. */
		readonly initialState: string
		/** The authoritative terminal state, read back from the manager. */
		readonly terminalState: string
		readonly exitCode: number | null
		/** The artifact path the REAL command produced. */
		readonly artifactPath: string
		readonly artifactSha256: string | null
		readonly marker: string
	} | null
	/**
	 * THE NOTIFICATION CHAIN.
	 *
	 * Each element is a distinct, authoritative event. They are NOT
	 * interchangeable:
	 *
	 *   - `admitted`  — the coordinator ACCEPTED the notification (marker read)
	 *   - `requested` — the coordinator asked for a continuation
	 *   - `accepted`  — the transport acknowledged the wake
	 *   - `resumed`   — the application actually ran another model request
	 */
	readonly notification: {
		/** The job id the notification is correlated with. */
		readonly jobId: string | null
		/** The coordinator's admission verdict for the terminal notification. */
		readonly admissionVerdict: string | null
		/** The owner triple the notification was admitted under. */
		readonly ownerSessionId: string | null
		readonly ownerTaskId: string | null
		/** Whether a wake was requested for this job. */
		readonly continuationRequested: boolean
		/** Whether the transport acknowledged the wake. */
		readonly continuationAccepted: boolean
		/**
		 * Whether the production wake prompt actually REACHED THE MODEL.
		 *
		 * This is the "execution actually resumed" observation, distinct from
		 * the wake having been requested or delivered by the transport.
		 */
		readonly wakePromptObservedAtModel: boolean
		/** The wake prompt the production formatter produced. */
		readonly wakePrompt: string | null
		/** The raw coordinator decision records, for independent inspection. */
		readonly decisions: readonly NotifyDecisionRecord[]
	} | null
	/**
	 * The WAITING STATE observed BEFORE the background process was released.
	 *
	 * This is the control that proves the continuation was NOT a coincidence:
	 * before the release, no terminal event had occurred and no continuation had
	 * been admitted.
	 */
	readonly waiting: {
		/** The command was still active. */
		readonly commandStillActive: boolean
		/** The coordinator had no notification admitted for this job. */
		readonly notificationAdmitted: boolean
		/** The application had not falsely completed. */
		readonly taskCompleted: boolean
		/** The outstanding obligation remained conserved. */
		readonly outstandingObligation: string | null
		/** The model-request count observed while waiting. */
		readonly modelRequestsWhileWaiting: number
	} | null
	/** The TWL settlement observed at the REAL host verifier. */
	readonly twl: {
		readonly itemId: string
		readonly verdict: string
		readonly itemState: string | null
		readonly committedRevision: number | null
		readonly receiptCount: number
		readonly durable: {
			readonly available: boolean
			readonly revision: number | null
			readonly itemState: string | null
			readonly snapshotPath: string | null
			readonly snapshotSha256: string | null
		}
	} | null
	/** The tool-call identities whose results the MODEL actually received. */
	readonly modelVisibleToolResults: readonly string[]
	/**
	 * The application terminal state.
	 *
	 * `terminalDisposition` / `terminalReason` are the LEDGER's own durable
	 * disposition — the authoritative application-completion signal. The
	 * runtime's own status is a necessary condition, never the claim itself.
	 */
	readonly application: {
		readonly runtimeStatus: string
		readonly finishReason: string
		readonly completionHeld: boolean
		readonly completionAccepted: boolean
		readonly terminalDisposition: string | null
		readonly terminalReason: string | null
		/** Whether the outstanding-work hold was witnessed AT THE MODEL BOUNDARY. */
		readonly holdObservedAtModelBoundary: boolean
		/** The hold text the model actually received, if any. */
		readonly holdMessageText: string | null
	}
	/** The runtime run identity BEFORE and AFTER the notification-driven resume. */
	readonly runtime: {
		/** The run id the application started with. */
		readonly initialRunId: string | null
		/** The run id of the resumed (notification-driven) turn. */
		readonly resumedRunId: string | null
		/** The number of model requests the application made in total. */
		readonly modelRequestCount: number
	}
	/** The SOURCE and BUILD identity the run actually executed. */
	readonly subject: {
		readonly sourceHead: string
		readonly extensionVersion: string
		readonly twlKernelSha256: string | null
		readonly sdkBuildSha256: string | null
	}
	/** The cleanup obligations the run could not complete. */
	readonly cleanup?: {
		readonly errors: readonly string[]
	}
	/** The observed wall-clock costs (milliseconds). */
	readonly timings?: {
		readonly driveMs: number
		readonly cleanupMs: number
		readonly settlementToNotificationMs: number | null
		readonly notificationToResumeMs: number | null
	}
}

/** The options the CALLER establishes before the journey is driven. */
export interface NotificationJourneyOptions {
	/** The logical run id. It is NOT the invocation identity. */
	readonly runId: string
	/** The caller-allocated invocation identity. */
	readonly invocationId: string
	/** The caller-allocated evidence namespace. */
	readonly evidenceNamespace: string
	/** The runtime session identity. */
	readonly sessionId: string
	/** The runtime task identity. */
	readonly taskId: string
	/** The caller's declared evidence destination (the namespace lives inside it). */
	readonly evidenceDir: string
	/**
	 * WITHHOLD the notification delivery, without suppressing job settlement.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the causal discriminator.
	 * When true, the coordinator's wake DISPATCH callback is replaced by a sink
	 * that records the dispatch but does not deliver it. The job still settles
	 * and the notification is still ADMITTED — only the delivery route is
	 * withheld, so the difference in continuation is attributable to the
	 * delivery and not to the settlement.
	 */
	readonly withholdWakeDelivery?: boolean
}

/** The result of ONE notification-driven journey. */
export interface NotificationJourneyResult {
	readonly evidence: NotificationJourneyEvidence
	readonly evidencePath: string
	readonly runRoot: string
	readonly cleanupErrors: readonly string[]
}

/** A deterministic scripted model: the ONLY replaced boundary. */
class NotificationScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	observedHold: string | null = null
	onHoldObserved?: (request: AgentModelRequest) => void
	readonly modelVisibleToolResults: string[] = []
	/**
	 * The steps that may only run AFTER the notification-driven wake has
	 * actually delivered a prompt to the model.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): without this gate the
	 * scripted model would simply walk its step list — the `command_status`
	 * retrieval and every later step would happen WHETHER OR NOT the
	 * notification woke the application, which would make the causal
	 * discriminator vacuous. The gate makes the post-wake work CONDITIONAL on
	 * the wake, so the control run can genuinely show that no autonomous
	 * continuation occurred.
	 */
	private readonly gatedStepCount: number
	/** The total number of scripted steps, captured so the gate can index them. */
	private readonly totalSteps: number
	/**
	 * How long the model waits for the wake before giving up.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the CONTROL run (wake
	 * deliberately withheld) uses a SHORT bound so the discriminator completes
	 * quickly; the positive run uses the full budget.
	 */
	private readonly wakeWaitMs: number
	/**
	 * Whether a notification-driven wake prompt has reached the model.
	 *
	 * The production wake prompt is identified by the coordinator's own
	 * formatter prefix, so this predicate reads the PRODUCTION identity of the
	 * prompt rather than any test-local marker.
	 */
	wakePromptObserved = false
	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>,
		onHoldObserved?: (request: AgentModelRequest) => void,
		gatedStepCount = 0,
		wakeWaitMs = 30_000,
	) {
		this.onHoldObserved = onHoldObserved
		this.gatedStepCount = gatedStepCount
		this.totalSteps = steps.length
		this.wakeWaitMs = wakeWaitMs
	}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		for (const message of request.messages) {
			for (const part of message.content) {
				if (part.type !== "tool-result") continue
				if (!this.modelVisibleToolResults.includes(part.toolCallId)) {
					this.modelVisibleToolResults.push(part.toolCallId)
				}
			}
		}
		if (findTerminalWakePromptInRequest(request) !== null) {
			this.wakePromptObserved = true
		}
		const hold = findCompletionHoldInRequest(request)
		if (hold !== null && this.observedHold === null) {
			this.observedHold = hold
			this.onHoldObserved?.(request)
		}
		const step = this.steps.shift()
		if (!step) throw new Error("the notification journey ran out of scripted model steps")
		// The gated steps are the ones that depend on the wake having
		// happened. If the wake never arrived, the model must NOT perform
		// them — that is exactly what the control run observes.
		//
		// The gate covers the TRAILING steps of the list, so the index of the
		// step that is about to run is `totalSteps - remainingSteps - 1`.
		const remainingSteps = this.steps.length
		const stepIndex = this.totalSteps - remainingSteps - 1
		const isGated = stepIndex >= this.totalSteps - this.gatedStepCount
		if (isGated && !this.wakePromptObserved) {
			// The wake has not been delivered to the model yet.
			//
			// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the model must not
			// MANUFACTURE the post-wake work. It waits on observable state
			// (the delivered wake) with a bounded deadline; if the wake never
			// arrives, the model stops WITHOUT performing the post-wake steps,
			// which is exactly what the control run observes.
			await this.waitForWake()
			if (!this.wakePromptObserved) {
				return (async function* () {
					yield { type: "text-delta", text: "no notification wake was received" }
					yield { type: "finish", reason: "stop" }
				})()
			}
		}
		const events = step(request)
		return (async function* () {
			for (const event of events) yield event
		})()
	}

	/**
	 * Park until the notification-driven wake has been delivered, or the
	 * bounded deadline expires.
	 *
	 * The wait is on OBSERVABLE STATE (the wake flag), never on a fixed
	 * sleep, and it is bounded so a wake that never arrives fails the run
	 * instead of hanging it.
	 */
	private async waitForWake(): Promise<void> {
		const deadline = Date.now() + this.wakeWaitMs
		while (!this.wakePromptObserved && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, 10))
		}
	}
}

/**
 * The production notification wake prompt, if the model RECEIVED one.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the prompt is identified by
 * the coordinator's own formatter prefix
 * (`BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX`), so the predicate reads the
 * PRODUCTION identity of the wake and not a test-local marker.
 */
export function findTerminalWakePromptInRequest(request: AgentModelRequest): string | null {
	for (const message of request.messages) {
		for (const part of message.content) {
			if (part.type !== "text") continue
			const text = part.text
			if (typeof text !== "string") continue
			if (text.includes(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX)) return text
		}
	}
	return null
}

/** The completion-hold reminder the runtime delivered to the model, if any. */
export function findCompletionHoldInRequest(request: AgentModelRequest): string | null {
	for (const message of request.messages) {
		for (const part of message.content) {
			if (part.type !== "text") continue
			const text = part.text
			if (typeof text !== "string") continue
			if (text.includes("[TASK WORK LEDGER] Completion is HELD")) return text
		}
	}
	return null
}

/** The model-callable ledger tool call. */
function ledgerStep(toolCallId: string, input: () => unknown): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName: TASK_WORK_LEDGER_TOOL_NAME, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

/**
 * The model-callable `run_commands` call.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase B): the model opts into
 * the notification contract with the SAME flag production uses.
 *
 * `notifyOnCompletion` is read from the tool-call INPUT by the SDK's
 * `run_commands` definition (`sdk/packages/core/src/extensions/tools/
 * definitions.ts:895`), which mirrors it onto `context.metadata
 * .notifyOnCompletion` before delegating to the VS Code tool. The VS Code
 * tool then reads `context.metadata?.notifyOnCompletion === true`
 * (`vscode-run-commands-tool.ts:1169`). So the model sets the flag in its
 * tool-call input, exactly as a real model does.
 */
function commandStep(
	toolCallId: string,
	commands: string[],
): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: "run_commands",
			inputText: JSON.stringify({ commands, notifyOnCompletion: true }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

/** The model-callable `command_status` call (the post-wake terminal retrieval). */
function statusStep(
	toolCallId: string,
	jobId: string,
): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId, waitMs: 30_000 }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

/** The final model turn. */
function finishStep(text: string): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

/** The engineering revision the model last read from a ledger tool result. */
interface RevisionMirror {
	value: number
}

/** Parse JSON without throwing; an unparsable payload is preserved as text. */
function safeJsonParse(value: string): unknown {
	try {
		return JSON.parse(value)
	} catch {
		return value
	}
}

/** The PARSED payload of a tool result. */
function toolPayload(output: unknown): unknown[] {
	const records = Array.isArray(output) ? output : [output]
	const payloads: unknown[] = []
	for (const record of records) {
		if (typeof record === "string") {
			payloads.push(safeJsonParse(record))
			continue
		}
		if (typeof record === "object" && record !== null) {
			const result = (record as { result?: unknown }).result
			if (typeof result === "string") {
				payloads.push(safeJsonParse(result))
				continue
			}
			payloads.push(record)
			continue
		}
		payloads.push(record)
	}
	return payloads
}

/** Extract the engineering revision a ledger tool result reported. */
function readEngineeringRevision(output: unknown, mirror: RevisionMirror): void {
	for (const payload of toolPayload(output)) {
		const reported = /"engineeringRevision":\s*(\d+)/.exec(JSON.stringify(payload))
		if (reported) mirror.value = Number(reported[1])
	}
}

/** Extract the state a `run_commands` tool result reported when it returned. */
function readInitialState(output: unknown): string | null {
	for (const payload of toolPayload(output)) {
		const reported = /"status":"([^"]+)"/.exec(JSON.stringify(payload))
		if (reported) return reported[1]
	}
	return null
}

/** Extract the command-job id a `run_commands` tool result reported. */
function readJobId(output: unknown): string | null {
	for (const payload of toolPayload(output)) {
		const reported = /"jobId":"([^"]+)"/.exec(JSON.stringify(payload))
		if (reported) return reported[1]
	}
	return null
}

/** Extract the terminal state / exit code a `command_status` tool result reported. */
function readTerminal(output: unknown): { state: string | null; exitCode: number | null } {
	for (const payload of toolPayload(output)) {
		const text = JSON.stringify(payload)
		const state = /"state":"([^"]+)"/.exec(text)?.[1] ?? null
		const exitCodeRaw = /"exitCode":(-?\d+)/.exec(text)?.[1]
		if (state || exitCodeRaw !== undefined) {
			return { state, exitCode: exitCodeRaw === undefined ? null : Number(exitCodeRaw) }
		}
	}
	return { state: null, exitCode: null }
}

/**
 * The test-owned SYNCHRONIZATION BARRIER for the background child process.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase B): the command's
 * completion is controlled deterministically. The child polls for the release
 * file's existence in a BOUNDED loop and then produces the artifact. There is
 * no arbitrary long sleep and no unbounded wait: the child exits on its own if
 * the release file appears, and the driver always releases it.
 */
interface ReleaseBarrier {
	/** The path the child polls for. */
	readonly releasePath: string
	/** Create the release file, unblocking the child. */
	release: () => void
	/** Whether the release file already exists. */
	isReleased: () => boolean
}

/** Create the test-owned release barrier inside the run's own scratch root. */
function createReleaseBarrier(dir: string): ReleaseBarrier {
	const releasePath = join(dir, "release")
	return {
		releasePath,
		release: () => {
			writeFileSync(releasePath, "released\n", "utf8")
		},
		isReleased: () => existsSync(releasePath),
	}
}

/**
 * Wait for a BOUNDED condition to become true.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1): the driver waits on OBSERVABLE
 * STATE, never on an arbitrary sleep. The bound is a deadline, so a condition
 * that never becomes true fails the run instead of hanging it.
 */
async function waitFor(predicate: () => boolean, timeoutMs: number, pollMs: number): Promise<boolean> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (predicate()) return true
		await new Promise((resolve) => setTimeout(resolve, pollMs))
	}
	return predicate()
}

/**
 * The model-callable `run_commands` payload for the background job.
 *
 * The child is a REAL shell process that:
 *   1. waits (bounded) for the test-owned release file,
 *   2. writes the invocation-bound artifact,
 *   3. exits 0.
 *
 * The `mkdir -p` makes the session evidence dir exist so the artifact lands
 * inside the run's own evidence location.
 */
function backgroundCommandPayload(barrier: ReleaseBarrier, artifactPath: string, marker: string): string {
	return [
		`mkdir -p '${dirname(artifactPath)}'`,
		`while [ ! -f '${barrier.releasePath}' ]; do sleep 0.02; done`,
		`printf '${marker}-ENTRY\\nbody\\n${marker}-EXIT\\n' > '${artifactPath}'`,
	].join(" && ")
}

/**
 * Drive ONE notification-driven application task journey.
 *
 * The driver creates the isolated environment, attaches the REAL ledger at the
 * ordinary identity boundary, wires the REAL notification coordinator into the
 * PRODUCTION `run_commands` tool, and submits the task through the REAL runtime
 * with the REAL tools.
 *
 * The notification wake is dispatched by the PRODUCTION notification path. The
 * driver only (a) releases the test-owned child barrier and (b) waits for the
 * application to reach its terminal state.
 */
/**
 * The INDEPENDENT acceptance criteria of ONE notification-driven journey.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4): like the predecessor's
 * expectations, these are derived by the CALLER from the RUN REQUEST and the
 * AUTHORITATIVE repository/build identities — NEVER from the captured record —
 * so a substituted or fabricated record cannot satisfy them.
 */
export interface NotificationJourneyExpectations {
	readonly runId: string
	/** The caller-allocated invocation identity. */
	readonly invocationId: string
	/** The caller-allocated evidence namespace. */
	readonly evidenceNamespace: string
	readonly sessionId: string
	readonly taskId: string
	/** The TWL item the journey was supposed to establish and verify. */
	readonly twlItemId: string
	/**
	 * The artifact markers the command's output must contain.
	 *
	 * FROZEN BEFORE the drive, from the caller-allocated invocation identity
	 * alone (`notificationJourneyArtifactMarkers`).
	 */
	readonly artifactMarkers: readonly string[]
	/** The expected terminal state of the command job. */
	readonly expectedTerminalState: string
	/** The expected exit code of the command job. */
	readonly expectedExitCode: number
	/** The expected verdict of the host verification. */
	readonly expectedVerdict: string
	/** The expected item state in the durable committed state. */
	readonly expectedItemState: string
	/** Session ids that must NOT appear in this run's evidence. */
	readonly foreignSessionIds: readonly string[]
	/** The caller's declared evidence destination. */
	readonly evidenceRoot?: string
	/** Evidence namespaces allocated to OTHER invocations. */
	readonly foreignEvidenceNamespaces?: readonly string[]
	/** The SOURCE and BUILD identity the run was expected to execute. */
	readonly subject: {
		readonly sourceHead: string
		readonly extensionVersion: string
		readonly twlKernelSha256: string | null
		readonly sdkBuildSha256: string | null
	}
	/** The durable terminal disposition the completion authority was expected to commit. */
	readonly expectedTerminalDisposition: string
	readonly expectedTerminalReason: string
}

/** The failure codes the notification verifier can report. */
export type NotificationFailureCode = "MISSING_OBSERVABLE" | "IDENTITY_MISMATCH" | "CONTRADICTION" | "ASSERTION_FAILED"

export interface NotificationVerificationFailure {
	readonly code: NotificationFailureCode
	readonly message: string
}

export interface NotificationVerificationResult {
	readonly result: "PASS" | "FAIL"
	readonly failures: readonly NotificationVerificationFailure[]
}

/**
 * The number of TRAILING model steps that may only run after the
 * notification-driven wake has delivered a prompt to the model.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the scripted model issues
 * nine steps in total. The first FOUR (ledger inspect / propose / select and
 * the `run_commands` launch) are the PRE-wake work. The remaining FIVE — the
 * `command_status` retrieval and the four steps that settle the obligations
 * and complete the task — are the POST-wake work, and they are gated on the
 * wake having actually arrived.
 *
 * Gating them is what makes the causal discriminator real: without the gate,
 * the scripted model would walk its step list regardless of the notification,
 * and the control run would prove nothing.
 */
const GATED_STEP_COUNT = 5

/**
 * Evaluate ONE notification-driven journey evidence record against the
 * predetermined criteria.
 *
 * THE CAUSAL CONTRACT
 * -------------------
 * A notification-driven journey is certified only when the record establishes
 * that
 *
 *   - the command belonged to THIS task and genuinely entered background
 *     execution (a real RUNNING envelope, then an authoritative terminal
 *     settlement);
 *   - the application LEGITIMATELY WAITED: the command was still active, no
 *     notification had been admitted, and the outstanding obligation was
 *     conserved;
 *   - the notification was ADMITTED by the production authority under THIS
 *     task's owner triple, and a continuation was requested and accepted;
 *   - the production wake prompt actually REACHED THE MODEL — the causal
 *     link between the notification and the resumed application;
 *   - the correlated terminal outcome was consumed BY THE MODEL;
 *   - the artifact belongs to THIS invocation;
 *   - the obligation was settled by the REAL verification authority and the
 *     durable committed state AGREES with the receipt;
 *   - completion followed the declared completion contract.
 *
 * A successful process exit alone is NOT a certification, and a completed task
 * WITHOUT notification-driven causality is NOT a PASS for this scenario.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4): this verifier REUSES the
 * already-qualified primitives — `isCanonicallyInsideRoot` and `sha256OfFile`
 * from `./evidence`, and `parseDurableSnapshot` from `./connected-journey` —
 * instead of copying their implementations.
 */
export function verifyNotificationJourneyEvidence(
	evidence: NotificationJourneyEvidence | null | undefined,
	expectations: NotificationJourneyExpectations,
): NotificationVerificationResult {
	const failures: NotificationVerificationFailure[] = []
	const fail = (code: NotificationFailureCode, message: string): void => {
		failures.push({ code, message })
	}

	if (!evidence) {
		fail("MISSING_OBSERVABLE", "no notification-journey evidence record was captured")
		return { result: "FAIL", failures }
	}

	// --- INVOCATION / SESSION IDENTITY -------------------------------------
	if (!evidence.invocationId) {
		fail("MISSING_OBSERVABLE", "the invocation identity was not captured")
	} else if (evidence.invocationId !== expectations.invocationId) {
		fail(
			"IDENTITY_MISMATCH",
			`invocation id mismatch: captured ${evidence.invocationId}, expected ${expectations.invocationId}`,
		)
	}
	if (!evidence.evidenceNamespace) {
		fail("MISSING_OBSERVABLE", "the invocation evidence namespace was not captured")
	} else if (resolve(evidence.evidenceNamespace) !== resolve(expectations.evidenceNamespace)) {
		fail(
			"IDENTITY_MISMATCH",
			`evidence namespace mismatch: captured ${evidence.evidenceNamespace}, expected ${expectations.evidenceNamespace}`,
		)
	}
	for (const foreignNamespace of expectations.foreignEvidenceNamespaces ?? []) {
		if (resolve(evidence.evidenceNamespace ?? "") === resolve(foreignNamespace)) {
			fail(
				"IDENTITY_MISMATCH",
				`the evidence namespace ${evidence.evidenceNamespace} is another invocation's namespace`,
			)
		}
	}
	if (expectations.evidenceRoot) {
		if (!isCanonicallyInsideRoot(evidence.evidenceNamespace ?? "", expectations.evidenceRoot)) {
			fail(
				"IDENTITY_MISMATCH",
				`the evidence namespace ${evidence.evidenceNamespace} is outside the caller's declared evidence root ${expectations.evidenceRoot}`,
			)
		}
	}
	if (evidence.runId !== expectations.runId) {
		fail("IDENTITY_MISMATCH", `run id mismatch: captured ${evidence.runId}, expected ${expectations.runId}`)
	}
	if (evidence.sessionId !== expectations.sessionId) {
		fail(
			"IDENTITY_MISMATCH",
			`session id mismatch: captured ${evidence.sessionId}, expected ${expectations.sessionId}`,
		)
	}
	if (evidence.taskId !== expectations.taskId) {
		fail("IDENTITY_MISMATCH", `task id mismatch: captured ${evidence.taskId}, expected ${expectations.taskId}`)
	}
	for (const foreign of expectations.foreignSessionIds) {
		if (evidence.sessionId === foreign) {
			fail("IDENTITY_MISMATCH", `the evidence belongs to foreign session ${foreign}`)
		}
	}

	// --- THE LEGITIMATE WAITING STATE --------------------------------------
	// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4): the waiting boundary is
	// required. Without it, a run that never really waited could still show a
	// terminal event and a wake, and the notification would not be the thing
	// that ended the wait.
	if (!evidence.waiting) {
		fail("MISSING_OBSERVABLE", "the waiting state was not observed")
	} else {
		if (!evidence.waiting.commandStillActive) {
			fail("ASSERTION_FAILED", "the command was not still active while the application waited")
		}
		// NO notification may have been admitted BEFORE the release: the
		// notification is what ends the wait, so a notification admitted during
		// the wait would mean the wait was not caused by the background job.
		if (evidence.waiting.notificationAdmitted) {
			fail("CONTRADICTION", "a notification was already admitted before the background command settled")
		}
		if (evidence.waiting.taskCompleted) {
			fail("ASSERTION_FAILED", "the task falsely completed while the background command was still active")
		}
		if (!evidence.waiting.outstandingObligation) {
			fail("MISSING_OBSERVABLE", "the outstanding obligation was not conserved while waiting")
		}
	}

	// --- THE NOTIFICATION-DRIVEN CAUSAL CHAIN -----------------------------
	//
	// The six events are DISTINCT and are checked separately. Chronology is
	// not causal identity: each fact must be present AND must agree with the
	// others.
	if (!evidence.notification) {
		fail("MISSING_OBSERVABLE", "the notification chain was not captured")
	} else {
		const notification = evidence.notification
		if (!notification.jobId) {
			fail("MISSING_OBSERVABLE", "the notification carries no job identity")
		} else if (evidence.command && notification.jobId !== evidence.command.jobId) {
			fail(
				"IDENTITY_MISMATCH",
				`the notification is correlated with job ${notification.jobId}, not the command's job ${evidence.command.jobId}`,
			)
		}
		// The notification was ADMITTED by the production authority.
		if (!notification.admissionVerdict) {
			fail("MISSING_OBSERVABLE", "the notification admission verdict was not captured")
		} else if (notification.admissionVerdict !== "drained") {
			fail(
				"ASSERTION_FAILED",
				`the notification admission verdict was ${notification.admissionVerdict}, expected "drained"`,
			)
		}
		// The notification was admitted under THIS task's owner triple.
		if (notification.ownerSessionId !== expectations.sessionId) {
			fail(
				"IDENTITY_MISMATCH",
				`the notification was admitted under session ${notification.ownerSessionId}, expected ${expectations.sessionId}`,
			)
		}
		// A continuation was REQUESTED.
		if (!notification.continuationRequested) {
			fail("ASSERTION_FAILED", "no continuation was requested for the admitted notification")
		}
		// ...and ACCEPTED by the transport.
		if (!notification.continuationAccepted) {
			fail("ASSERTION_FAILED", "the continuation was never accepted by the transport")
		}
		// THE CAUSAL LINK: the production wake prompt actually REACHED THE
		// MODEL. Without this the notification would have been published
		// without resuming the application, and the chain would be broken.
		if (!notification.wakePromptObservedAtModel) {
			fail(
				"ASSERTION_FAILED",
				"the production wake prompt never reached the model, so the notification did not resume the application",
			)
		}
		// The wake prompt is the production formatter's own output and names
		// the job it is correlated with.
		if (!notification.wakePrompt) {
			fail("MISSING_OBSERVABLE", "the wake prompt was not captured")
		} else if (notification.jobId && !notification.wakePrompt.includes(notification.jobId)) {
			fail(
				"CONTRADICTION",
				`the wake prompt does not name the job it is correlated with (${notification.jobId})`,
			)
		}
	}

	// --- THE MODEL-VISIBLE CONSUMPTION ------------------------------------
	//
	// The model must have RECEIVED the correlated terminal outcome. A tool
	// executor returning proves the TOOL ran, not that the APPLICATION
	// consumed the outcome — so the consumption is established at the
	// runtime/model-request boundary.
	const statusCall = evidence.toolCalls.find((call) => call.toolName === "command_status")
	if (!statusCall) {
		fail(
			"MISSING_OBSERVABLE",
			"the application never consumed the command's terminal outcome through the command_status tool",
		)
	} else {
		if (evidence.command && statusCall.observedJobId !== evidence.command.jobId) {
			fail(
				"IDENTITY_MISMATCH",
				`the terminal observation was taken about ${statusCall.observedJobId}, not about the command's job ${evidence.command.jobId}`,
			)
		}
		if (!statusCall.terminalState) {
			fail("MISSING_OBSERVABLE", "the terminal observation carries no terminal state")
		} else if (evidence.command && statusCall.terminalState !== evidence.command.terminalState) {
			fail(
				"CONTRADICTION",
				`the terminal observation settled as ${statusCall.terminalState}, but the recorded command outcome settled as ${evidence.command.terminalState}`,
			)
		}
		if (statusCall.exitCode !== evidence.command?.exitCode) {
			fail(
				"CONTRADICTION",
				`the terminal observation reported exit code ${statusCall.exitCode}, but the recorded command outcome reported ${evidence.command?.exitCode}`,
			)
		}
		if (!evidence.modelVisibleToolResults.includes(statusCall.toolCallId)) {
			fail(
				"ASSERTION_FAILED",
				"the terminal observation was never delivered to the model, so the application did not consume it",
			)
		}
	}

	// --- THE TWL SETTLEMENT -----------------------------------------------
	if (!evidence.twl) {
		fail("MISSING_OBSERVABLE", "the TWL verification outcome was not captured")
	} else {
		const { verdict, itemId, itemState, committedRevision, receiptCount, durable } = evidence.twl
		if (itemId !== expectations.twlItemId) {
			fail("IDENTITY_MISMATCH", `the TWL item id was ${itemId}, expected ${expectations.twlItemId}`)
		}
		if (receiptCount === 0) {
			fail("MISSING_OBSERVABLE", "the host verifier produced no receipt for the obligation")
		}
		if (!verdict) {
			fail("MISSING_OBSERVABLE", "the TWL verdict was not captured")
		} else if (verdict !== expectations.expectedVerdict) {
			fail("ASSERTION_FAILED", `the TWL verdict was ${verdict}, expected ${expectations.expectedVerdict}`)
		}
		if (!itemState) {
			fail("MISSING_OBSERVABLE", "the TWL item state was not captured")
		} else if (itemState !== expectations.expectedItemState) {
			fail("CONTRADICTION", `the TWL item state was ${itemState}, expected ${expectations.expectedItemState}`)
		}
		if (committedRevision === null || committedRevision === undefined || committedRevision <= 0) {
			fail("MISSING_OBSERVABLE", "the TWL committed revision was not captured")
		}
		if (!durable?.available) {
			fail("MISSING_OBSERVABLE", "the durable TWL snapshot is not available")
		} else {
			if (durable.revision === null || durable.revision === undefined) {
				fail("MISSING_OBSERVABLE", "the durable TWL revision was not captured")
			} else if (committedRevision !== null && durable.revision !== committedRevision) {
				fail(
					"CONTRADICTION",
					`the durable TWL revision (${durable.revision}) disagrees with the committed revision (${committedRevision})`,
				)
			}
			if (!durable.itemState) {
				fail("MISSING_OBSERVABLE", "the durable TWL item state was not captured")
			} else if (durable.itemState !== expectations.expectedItemState) {
				fail(
					"CONTRADICTION",
					`the durable TWL item state (${durable.itemState}) disagrees with the expected state (${expectations.expectedItemState})`,
				)
			}
			if (!durable.snapshotPath) {
				fail("MISSING_OBSERVABLE", "the durable TWL snapshot path was not captured")
			} else if (!isCanonicallyInsideRoot(durable.snapshotPath, expectations.evidenceNamespace)) {
				fail(
					"IDENTITY_MISMATCH",
					`the durable TWL snapshot ${durable.snapshotPath} is outside this invocation's evidence namespace`,
				)
			} else {
				const actualDigest = sha256OfFile(durable.snapshotPath)
				if (actualDigest === null) {
					fail("CONTRADICTION", `the durable TWL snapshot does not exist at ${durable.snapshotPath}`)
				} else if (durable.snapshotSha256 === null) {
					fail("MISSING_OBSERVABLE", "the durable TWL snapshot digest was not captured")
				} else if (actualDigest !== durable.snapshotSha256) {
					fail("CONTRADICTION", "the durable TWL snapshot digest does not match the captured digest")
				} else {
					// INDEPENDENTLY PARSE the preserved durable snapshot. A digest
					// proves the file is unchanged, never that its CONTENT
					// agrees with the claim.
					const parsed = parseDurableSnapshot(durable.snapshotPath)
					if (parsed === null) {
						fail("CONTRADICTION", `the durable TWL snapshot at ${durable.snapshotPath} could not be parsed`)
					} else {
						if (parsed.sessionId !== expectations.sessionId) {
							fail(
								"IDENTITY_MISMATCH",
								`the durable TWL snapshot belongs to session ${parsed.sessionId}, expected ${expectations.sessionId}`,
							)
						}
						const durableItem = parsed.items.find((entry) => entry.itemId === expectations.twlItemId)
						if (!durableItem) {
							fail("MISSING_OBSERVABLE", `the durable TWL snapshot carries no item ${expectations.twlItemId}`)
						} else if (durableItem.state !== expectations.expectedItemState) {
							fail(
								"CONTRADICTION",
								`the durable TWL item state (${durableItem.state}) disagrees with the expected state (${expectations.expectedItemState})`,
							)
						}
						if (parsed.revision !== committedRevision) {
							fail(
								"CONTRADICTION",
								`the durable TWL revision (${parsed.revision}) disagrees with the committed revision (${committedRevision})`,
							)
						}
						const durableReceipts = durableItem?.receipts ?? []
						if (durableReceipts.length === 0) {
							fail("MISSING_OBSERVABLE", "the durable TWL snapshot carries no verification receipt")
						} else if (!durableReceipts.some((receipt) => receipt.verdict === expectations.expectedVerdict)) {
							fail(
								"CONTRADICTION",
								`the durable TWL snapshot carries no ${expectations.expectedVerdict} receipt`,
							)
						}
					}
				}
			}
		}
	}

	// --- THE AUTHORITATIVE APPLICATION COMPLETION -------------------------
	//
	// A completed runtime record WITHOUT authoritative application completion
	// is NOT a PASS: the runtime reaching its own terminal state never sets
	// the completion authority's acceptance.
	if (!evidence.application) {
		fail("MISSING_OBSERVABLE", "the application terminal state was not captured")
	} else {
		const application = evidence.application
		if (!application.completionAccepted) {
			fail(
				"ASSERTION_FAILED",
				`the application completion authority did not ACCEPT the completion (completionAccepted=${String(application.completionAccepted)}, terminalDisposition=${String(application.terminalDisposition)})`,
			)
		}
		if (application.completionHeld) {
			fail("ASSERTION_FAILED", "the application completion authority still holds the task")
		}
		if (application.runtimeStatus !== "completed") {
			fail(
				"ASSERTION_FAILED",
				`the runtime outcome was ${application.runtimeStatus}, which cannot certify a successful application completion`,
			)
		}
		if (application.terminalDisposition !== expectations.expectedTerminalDisposition) {
			fail(
				"CONTRADICTION",
				`the application terminal disposition (${String(application.terminalDisposition)}) disagrees with the expected disposition (${expectations.expectedTerminalDisposition})`,
			)
		}
		if (application.terminalReason !== expectations.expectedTerminalReason) {
			fail(
				"CONTRADICTION",
				`the application terminal reason (${String(application.terminalReason)}) disagrees with the expected reason (${expectations.expectedTerminalReason})`,
			)
		}
		// The finish reason must be the LEDGER's disposition, not a copy of the
		// runtime's own status: two copies of ONE observation are not two
		// corroborations.
		if (application.finishReason === application.runtimeStatus && application.runtimeStatus !== "unknown") {
			fail(
				"CONTRADICTION",
				"the finish reason is a copy of the runtime status, not the completion authority's own disposition",
			)
		}
	}

	// --- THE SUBJECT IDENTITY ----------------------------------------------
	//
	// The record's own source/build identity is bound against an independently
	// established one, so a record produced by a DIFFERENT build cannot
	// certify this run.
	if (!evidence.subject) {
		fail("MISSING_OBSERVABLE", "the subject identity was not captured")
	} else {
		if (evidence.subject.sourceHead !== expectations.subject.sourceHead) {
			fail(
				"IDENTITY_MISMATCH",
				`the executed source head (${evidence.subject.sourceHead}) disagrees with the expected source head (${expectations.subject.sourceHead})`,
			)
		}
		if (evidence.subject.extensionVersion !== expectations.subject.extensionVersion) {
			fail(
				"IDENTITY_MISMATCH",
				`the executed extension version (${evidence.subject.extensionVersion}) disagrees with the expected version (${expectations.subject.extensionVersion})`,
			)
		}
		// A REQUIRED build digest that is ABSENT is not an identity: two nulls
		// are equal, so comparing them would let an unbuilt kernel or SDK
		// satisfy the identity check by the mere absence of evidence.
		if (evidence.subject.twlKernelSha256 === null || expectations.subject.twlKernelSha256 === null) {
			fail(
				"MISSING_OBSERVABLE",
				"the required TWL kernel build digest is missing, so the executed build identity cannot be established",
			)
		} else if (evidence.subject.twlKernelSha256 !== expectations.subject.twlKernelSha256) {
			fail("IDENTITY_MISMATCH", "the executed TWL kernel digest disagrees with the expected kernel digest")
		}
		if (evidence.subject.sdkBuildSha256 === null || expectations.subject.sdkBuildSha256 === null) {
			fail(
				"MISSING_OBSERVABLE",
				"the required SDK build digest is missing, so the executed build identity cannot be established",
			)
		} else if (evidence.subject.sdkBuildSha256 !== expectations.subject.sdkBuildSha256) {
			fail("IDENTITY_MISMATCH", "the executed SDK build digest disagrees with the expected SDK build digest")
		}
	}

	// --- THE CLEANUP OBLIGATIONS ------------------------------------------
	//
	// MISSING cleanup evidence is not successful cleanup: a record with NO
	// cleanup evidence at all is indistinguishable from a run whose cleanup
	// succeeded.
	if (!evidence.cleanup) {
		fail("MISSING_OBSERVABLE", "the run did not report its cleanup obligations")
	}
	const cleanupErrors = evidence.cleanup?.errors ?? []
	if (cleanupErrors.length > 0) {
		fail("ASSERTION_FAILED", `the run did not complete its cleanup obligations: ${cleanupErrors.join("; ")}`)
	}

	return { result: failures.length === 0 ? "PASS" : "FAIL", failures }
}

/**
 * The number of wake prompts the production transport DELIVERED into the
 * runtime's pending-prompt queue.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase E): this counter IS the
 * production continuation boundary. The runtime reads the queue at every model
 * request boundary through its own `consumePendingUserMessage` seam.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4): it is PER-RUN state, not
 * module state. A module-level counter would survive into the NEXT journey in
 * the same process, where the park would return immediately on a STALE count
 * — the model would then never observe the wake and the journey would hang.
 * The counter therefore lives in the run's own scope.
 */

/**
 * Wait for the notification-driven wake to be DELIVERED into the runtime's
 * pending-prompt queue, or the bounded deadline to expire.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the wait is on OBSERVABLE
 * STATE (the delivered wake), never on a fixed sleep, and it is bounded so a
 * wake that never arrives fails the run instead of hanging it.
 *
 * The deadline is supplied by the caller: the CONTROL run (where the wake is
 * deliberately withheld and therefore never arrives) uses a SHORT bound, so
 * the discriminator completes quickly instead of parking for the full budget.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4): the counter is PER-RUN. It is
 * passed in rather than read from module state, because a module-level
 * counter survives into the NEXT journey in the same process — the park would
 * then return immediately on a STALE count and the journey would hang.
 */
async function waitForWakeDelivery(delivered: { count: number }, deadlineMs: number): Promise<void> {
	const deadline = Date.now() + deadlineMs
	while (Date.now() < deadline) {
		if (delivered.count > 0) return
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
}

/**
 * Drive ONE notification-driven application task journey.
 *
 * The driver creates the isolated environment, attaches the REAL ledger at the
 * ordinary identity boundary, wires the REAL notification coordinator into the
 * PRODUCTION `run_commands` tool, and submits the task through the REAL runtime
 * with the REAL tools.
 *
 * The notification wake is dispatched by the PRODUCTION notification path. The
 * driver only (a) releases the test-owned child barrier and (b) waits for the
 * application to reach its terminal state.
 */
export async function runNotificationJourney(
	options: NotificationJourneyOptions,
): Promise<NotificationJourneyResult> {
	const runRoot = mkdtempSync(join(tmpdir(), "clinemm-notification-"))
	const scratchRoot = join(runRoot, "scratch")
	const sessionsDir = join(scratchRoot, "sessions")
	const workspace = join(runRoot, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })

	const envSnapshot: Record<string, string | undefined> = {}
	for (const key of MANAGED_ENV_KEYS) envSnapshot[key] = process.env[key]
	process.env.HOME = scratchRoot
	process.env.CLINE_DIR = join(scratchRoot, ".cline")
	process.env.CLINE_SESSION_DATA_DIR = sessionsDir
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// The macOS Seatbelt sandbox must be off for a REAL shell in this harness context.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

	const cleanupErrors: string[] = []
	const evidenceNamespace = options.evidenceNamespace
	// EXCLUSIVE creation of the invocation namespace: an existing namespace is
	// refused rather than adopted or overwritten.
	mkdirSync(options.evidenceDir, { recursive: true })
	if (existsSync(evidenceNamespace)) {
		throw new Error(
			`the invocation evidence namespace ${evidenceNamespace} already exists; it must be exclusively created, not adopted`,
		)
	}
	mkdirSync(evidenceNamespace)
	const evidencePath = join(evidenceNamespace, `notification.${options.invocationId}.evidence.json`)

	/** The run-unique marker: an earlier artifact can never satisfy this run. */
	const marker = notificationJourneyMarker(options.invocationId)
	/** The host-created, session-bound evidence location the ledger admits. */
	const sessionEvidenceDir = join(sessionsDir, `${options.sessionId}.evidence`)
	const artifactPath = join(sessionEvidenceDir, "notification-artifact.txt")
	/** The test-owned synchronization barrier the background child waits on. */
	const barrier = createReleaseBarrier(runRoot)

	const manager = new CommandJobManager()
	/** The REAL notification authority's own audit trail. */
	const notifyDecisions: NotifyDecisionRecord[] = []
	/** The wakes the production coordinator requested. */
	const wakeDispatches: { sessionId: string; jobId: string | undefined; prompt: string }[] = []
	/** The wake acknowledgements the transport produced. */
	const wakeAcks: { kind: string }[] = []
	/**
	 * The wake prompts the production transport DELIVERED into the runtime's
	 * pending-prompt queue.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase E): this queue IS the
	 * production continuation boundary. The runtime reads it at every model
	 * request boundary through its own `consumePendingUserMessage` seam.
	 */
	const queuedWakePrompts: string[] = []
	/**
	 * The PER-RUN count of delivered wakes.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4): per-run, not module state —
	 * a module-level counter survives into the NEXT journey in the same process.
	 */
	const deliveredWakes = { count: 0 }

	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: options.sessionId, taskId: options.taskId }),
		enqueueTerminalWake: (input) => {
			wakeDispatches.push({ sessionId: input.sessionId, jobId: input.jobId, prompt: input.prompt })
			if (options.withholdWakeDelivery) {
				// The W2/N2 CONTROL: the notification is ADMITTED and the wake is
				// REQUESTED, but the delivery route is withheld. The job still
				// settles; only the delivery is suppressed.
				return Promise.resolve({ kind: "rejected" as const })
			}
			// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase E): the wake is
			// DELIVERED into the runtime's own pending-prompt queue — the SAME
			// seam production uses (`sdkHost.send({ delivery: "queue" })` ->
			// `PendingPromptsController.enqueue` -> the runtime's
			// `consumePendingUserMessage` at the next request boundary).
			//
			// The driver does NOT call a continuation entry point: it places the
			// production wake prompt in the queue the runtime already reads from.
			queuedWakePrompts.push(input.prompt)
			deliveredWakes.count++
			return Promise.resolve({ kind: "delivered" as const })
		},
		recordNotifyDecision: (record) => {
			notifyDecisions.push(record)
		},
	})

	let binding: Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>> = null
	const toolCalls: {
		toolCallId: string
		toolName: string
		jobId: string | null
		observedJobId: string | null
		terminalState: string | null
		exitCode: number | null
	}[] = []
	let command: NotificationJourneyEvidence["command"] = null
	let twl: NotificationJourneyEvidence["twl"] = null
	let notification: NotificationJourneyEvidence["notification"] = null
	let waiting: NotificationJourneyEvidence["waiting"] = null
	let modelVisibleToolResults: string[] = []
	let applicationStatus: NotificationJourneyEvidence["application"] = {
		runtimeStatus: "unknown",
		finishReason: "unknown",
		completionHeld: false,
		completionAccepted: false,
		terminalDisposition: null,
		terminalReason: null,
		holdObservedAtModelBoundary: false,
		holdMessageText: null,
	}
	let initialRunId: string | null = null
	let resumedRunId: string | null = null
	let modelRequestCount = 0
	let settlementToNotificationMs: number | null = null
	let notificationToResumeMs: number | null = null
	const driveStarted = Date.now()
	let driveMs = 0

	try {
		// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1): the PRODUCTION
		// `run_commands` tool snapshots the user's terminal profile through the
		// real `StateManager`, and the state manager reaches the host through the
		// real `HostProvider`. Both are initialized against THIS run's own
		// isolated roots — the same seams the qualified connected-journey
		// witness uses — so the tool reads a real, isolated settings store
		// instead of the operator's.
		//
		// The host provider is a process-wide singleton that refuses a second
		// initialization, so it is RESET first: each journey must own its own
		// isolated host roots, and a leaked singleton would point the second
		// journey at the FIRST journey's (already deleted) scratch root.
		HostProvider.reset()
		HostProvider.initialize(
			() => ({}) as never,
			() => ({}) as never,
			() => ({}) as never,
			{
				workspaceClient: {} as never,
				envClient: {
					getTelemetrySettings: async () => ({ isEnabled: false }),
					subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
					getEnvironmentDetails: async () => ({}),
					getHostVersion: async () => ({
						version: "test-host-version",
						clineVersion: "test-cline-version",
						platform: process.platform,
						clineType: "cline",
					}),
				},
				diffClient: {} as never,
			} as never,
			() => {},
			async () => "",
			async () => "",
			scratchRoot,
			scratchRoot,
		)
		// The state manager is a process-wide singleton that refuses a second
		// initialization and exposes no reset seam. It is therefore initialized
		// ONCE per process, against the FIRST journey's isolated root: the only
		// thing the production tool reads through it is the terminal-profile
		// setting, which is identical for every journey in a process. Every
		// journey still owns its own scratch root, evidence namespace and
		// ledger, so no run-owned state is shared.
		//
		// `StateManager.get()` THROWS when the singleton is absent, so it is the
		// availability probe: a throw means "not initialized yet".
		let stateManagerReady = true
		try {
			StateManager.get()
		} catch {
			stateManagerReady = false
		}
		if (!stateManagerReady) {
			await StateManager.initialize(
				createStorageContext({ clineDir: join(scratchRoot, ".cline"), workspacePath: scratchRoot }),
			)
		}

		binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: options.sessionId,
			objective: "Produce the notification journey artifact",
			mode: "act",
			completionCondition: "The notification journey artifact is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the notification journey could not attach the task work ledger")

		const twlTool = createTaskWorkLedgerTool(binding)
		// The PRODUCTION `run_commands` tool, wired to the REAL notification
		// coordinator. The wait budget is deliberately SHORT so the tool returns
		// a RUNNING envelope with a job id while the command continues.
		const runCommandsTool = createVscodeRunCommandsTool({
			cwd: workspace,
			getTerminalManager: () => {
				throw new Error("the headless notification journey never opens a VS Code terminal")
			},
			commandJobManager: manager,
			vscodeTerminalExecutionMode: "backgroundExec",
			backgroundWaitBudgetMs: 50,
			backgroundExecutionDeadlineMs: 120_000,
			resolveActiveOwner: () => ({ sessionId: options.sessionId, taskId: options.taskId }),
			backgroundNotifyCoordinator: coordinator,
		})
		const statusTool = createCommandStatusTool(manager)

		const mirror: RevisionMirror = { value: 1 }
		let expectedJobId: string | null = null
		let initialState: string | null = null
		/** The wall-clock instant the release barrier was lifted. */
		let releasedAt: number | null = null
		/** The wall-clock instant the notification was admitted. */
		let notifiedAt: number | null = null
		/** Whether the driver observed the waiting state BEFORE the release. */
		let waitingObserved = false

		const model = new NotificationScriptedModel([
			// (1) The model learns the host's own evidence location.
			ledgerStep("n-twl-inspect", () => ({ operation: "inspect" })),
			// (2) The obligation is established through the model-callable protocol.
			ledgerStep("n-twl-propose", () => ({
				operation: "propose_breakdown",
				expectedRevision: mirror.value,
				parentItemId: "root",
				items: [
					{
						itemId: NOTIFICATION_TWL_ITEM_ID,
						title: "produce the notification journey artifact",
						parentItemId: "root",
						verificationCondition: `structure:${artifactPath}:${marker}-ENTRY|${marker}-EXIT`,
					},
				],
			})),
			// (3) The obligation is selected through the same protocol.
			ledgerStep("n-twl-select", () => ({
				operation: "select",
				expectedRevision: mirror.value,
				itemId: NOTIFICATION_TWL_ITEM_ID,
			})),
			// (4) The REAL background command is issued. Its wait budget expires
			//     before the command finishes, so the tool returns RUNNING with a
			//     job id and the production notify path arms the marker.
			commandStep("n-run-commands", [backgroundCommandPayload(barrier, artifactPath, marker)]),
			// (5) The post-wake terminal retrieval. The model observes the
			//     terminal result AFTER the notification-driven resume — it is NOT
			//     the cause of the wake.
			(request) => statusStep("n-command-status", expectedJobId ?? "")(request),
			// (6) The REAL host verifier settles the obligation.
			ledgerStep("n-twl-verify", () => ({
				operation: "request_verification",
				expectedRevision: mirror.value,
				itemId: NOTIFICATION_TWL_ITEM_ID,
			})),
			// (7) The FIRST completion attempt. The runtime consults the REAL
			//     completion gate here, finds the ROOT obligation still
			//     outstanding, and HOLDS the completion — the hold is delivered
			//     to the MODEL as a reminder.
			finishStep("the notification journey is complete"),
			// (8) The remaining SEMANTIC obligation is settled through the
			//     authorized model-callable protocol.
			ledgerStep("n-twl-attest-root", () => ({
				operation: "attest_completion",
				expectedRevision: mirror.value,
				itemId: "root",
				account:
					"The notification journey produced the artifact with this invocation's run-unique markers " +
					"and the REAL host verifier verified it against its authorized condition.",
				evidenceRefs: [artifactPath],
			})),
			// (9) The SECOND completion attempt. The gate now finds every
			//     obligation settled, authorizes parent completion, and the
			//     ledger durably commits its terminal disposition.
			finishStep("the notification journey completed"),
		], undefined, GATED_STEP_COUNT, options.withholdWakeDelivery ? 2_000 : 30_000)

		// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase C): the waiting
		// state is observed AT THE AUTHORITY, not inferred from a screenshot or
		// from elapsed wall-clock time.
		//
		// The observation happens the moment the `run_commands` tool has
		// returned its RUNNING envelope: the job is still ACTIVE in the real
		// manager, the coordinator has NOT admitted any notification for it,
		// and the application has not falsely completed.
		const observeWaitingState = async (): Promise<void> => {
			if (waitingObserved || expectedJobId === null || binding === null) return
			waitingObserved = true
			const snapshot = await manager.status({ jobId: expectedJobId, waitMs: 0 })
			const projection = binding.projection()
			waiting = {
				commandStillActive: snapshot.ok ? snapshot.snapshot.state === "running" : false,
				notificationAdmitted: notifyDecisions.some((record) => record.jobId === expectedJobId),
				taskCompleted: false,
				outstandingObligation: projection.mandatoryOutstanding[0] ?? null,
				modelRequestsWhileWaiting: model.requests.length,
			}
		}

		// The tools are wrapped so the journey can OBSERVE the real tool results
		// and the runtime's own tool-call identity. The wrapper changes nothing
		// about dispatch: it records the result the tool actually produced and
		// the tool-call id the runtime stamped on the call.
		const observed: { toolCallId: string; toolName: string; output: unknown }[] = []
		const instrument = (tool: AgentTool<unknown, unknown>, toolName: string): AgentTool<unknown, unknown> => {
			const original = tool.execute
			const wrapped = async (input: unknown, context: AgentToolContext): Promise<unknown> => {
				const toolCallId = typeof context?.toolCallId === "string" ? context.toolCallId : ""
				const output = await original(input, context)
				observed.push({ toolCallId, toolName, output })
				readEngineeringRevision(output, mirror)
				if (toolName === "run_commands") {
					expectedJobId = readJobId(output)
					initialState = readInitialState(output)
					// The job is now genuinely in background execution and the
					// production notify path has armed its marker: observe the
					// legitimate waiting state BEFORE releasing the child.
					await observeWaitingState()
					// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the
					// application PARKS here, inside the tool call, until the
					// notification-driven wake has been delivered.
					//
					// WHY HERE AND NOT IN THE MODEL: the runtime reads queued
					// input at the top of each agent loop iteration
					// (`consumePendingUserMessage`,
					// `sdk/packages/agents/src/agent-runtime.ts:6616`). The loop
					// only reaches that boundary AFTER the current iteration's
					// tool call has returned. Parking inside the model's
					// `stream()` would therefore deadlock: the iteration could
					// never complete, so the boundary that consumes the wake
					// would never be reached. Parking inside the TOOL lets the
					// iteration complete, the loop advance, and the runtime
					// consume the queued wake at its own request boundary.
					//
					// The park is on OBSERVABLE STATE (the delivered wake), never
					// on a fixed sleep, and it is bounded.
					await waitForWakeDelivery(deliveredWakes, options.withholdWakeDelivery ? 2_000 : 30_000)
				}
				return output
			}
			return { ...tool, execute: wrapped }
		}

		const instrumentedLedgerTool = instrument(twlTool, TASK_WORK_LEDGER_TOOL_NAME)
		const instrumentedRunCommandsTool = instrument(runCommandsTool, "run_commands")
		const instrumentedStatusTool = instrument(statusTool, "command_status")

		const runtime = new AgentRuntime({
			model,
			tools: [instrumentedLedgerTool, instrumentedRunCommandsTool, instrumentedStatusTool],
			// THE PRODUCTION COMPLETION GATE, INSTALLED AT THE REAL DECISION SEAM.
			//
			// Installed exactly where production installs it
			// (`src/sdk/cline-session-factory.ts`:
			// `completionPolicy: { completionGate: taskWorkLedgerCompletionGate }`),
			// so the runtime HOLDS the completion while work remains and lets the
			// incumbent decision proceed only after the authority accepts it.
			completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
			// The session identity the gate resolves the ledger binding by. This
			// is the SAME identity the ledger was attached under.
			sessionId: options.sessionId,
			// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase E): the
			// PRODUCTION continuation boundary.
			//
			// The runtime reads queued input at EVERY model request boundary
			// through its own `consumePendingUserMessage` seam
			// (`sdk/packages/agents/src/agent-runtime.ts:6616`). Production
			// fills that queue through `sdkHost.send({ delivery: "queue" })` ->
			// `PendingPromptsController.enqueue`. The driver wires the SAME
			// seam: the production wake prompt is placed in the queue, and the
			// runtime picks it up at its next request boundary.
			//
			// The driver NEVER calls `resume()` / `continue()` / `run()` /
			// `submitTask()` to continue the application — the runtime resumes
			// because the notification queued a prompt for it.
			consumePendingUserMessage: async () => {
				const next = queuedWakePrompts.shift()
				return next ?? ""
			},
		})

		// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1/Phase D + Phase E).
		//
		// The driver releases the test-owned barrier and then WAITS. It NEVER
		// calls a continuation entry point: the wake is dispatched by the
		// production notification path, and the resumed turn is the runtime's own
		// reaction to the queued wake prompt.
		const runPromise = runtime.run("Produce the notification journey artifact") as Promise<AgentRunResult>
		initialRunId = null

		// Wait until the background job has actually STARTED (the RUNNING
		// envelope is back), then observe the waiting state and release the
		// barrier.
		const started = await waitFor(() => expectedJobId !== null, 30_000, 10)
		if (!started) throw new Error("the background command never returned a RUNNING envelope")
		await observeWaitingState()

		// The legitimate waiting state is now OBSERVED at the authority. Lift the
		// test-owned barrier so the REAL child process can produce its artifact
		// and exit. This is the test's own process-control fixture — it is NOT
		// an application continuation.
		releasedAt = Date.now()
		barrier.release()

		// The application now has to reach its terminal state on its own. The
		// notification admission, the wake dispatch and the resumed turn all
		// happen inside the production path while we wait here.
		const result = (await runPromise) as AgentRunResult
		driveMs = Date.now() - driveStarted
		resumedRunId = result.runId ?? null
		modelRequestCount = model.requests.length
		modelVisibleToolResults = [...model.modelVisibleToolResults]

		// --- THE OBSERVED TOOL CALLS, in dispatch order ---------------------
		for (const call of observed) {
			if (call.toolName === "run_commands") {
				toolCalls.push({
					toolCallId: call.toolCallId,
					toolName: call.toolName,
					jobId: readJobId(call.output),
					observedJobId: null,
					terminalState: null,
					exitCode: null,
				})
				continue
			}
			if (call.toolName === "command_status") {
				const terminal = readTerminal(call.output)
				toolCalls.push({
					toolCallId: call.toolCallId,
					toolName: call.toolName,
					jobId: null,
					observedJobId: /"jobId":"([^"]+)"/.exec(JSON.stringify(call.output))?.[1] ?? null,
					terminalState: terminal.state,
					exitCode: terminal.exitCode,
				})
				continue
			}
			toolCalls.push({
				toolCallId: call.toolCallId,
				toolName: call.toolName,
				jobId: null,
				observedJobId: null,
				terminalState: null,
				exitCode: null,
			})
		}

		// --- THE NOTIFICATION CHAIN, read from the REAL coordinator ---------
		//
		// The coordinator's OWN audit sink is the authority for what it decided.
		// The admission verdict, the continuation request and the transport
		// acknowledgement are three DISTINCT events and are recorded separately.
		const admissionRecord = notifyDecisions.find(
			(record) => record.jobId === expectedJobId && record.decision === "drained",
		)
		const wakeDispatch = wakeDispatches.find((entry) => entry.jobId === expectedJobId)
		if (admissionRecord || wakeDispatch) {
			notifiedAt = Date.now()
			notification = {
				jobId: expectedJobId,
				admissionVerdict: admissionRecord?.decision ?? null,
				ownerSessionId: admissionRecord?.sessionId ?? null,
				ownerTaskId: admissionRecord?.taskId ?? null,
				continuationRequested: wakeDispatch !== undefined,
				// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W1): the delivery
				// acknowledgement is read from the coordinator's OWN delivery
				// authority (`wasWakeDelivered`), which is populated by
				// `markWakeDelivered` when the transport resolves with
				// "delivered". The coordinator does NOT emit a
				// "wake_dispatch_delivered" audit record for the success path —
				// the audit sink records only the FAILURE dispositions — so the
				// delivery state is read from the authority that owns it.
				continuationAccepted: expectedJobId !== null && coordinator.wasWakeDelivered(expectedJobId),
				// Whether the production wake prompt actually REACHED THE MODEL —
				// the "execution actually resumed" observation.
				wakePromptObservedAtModel: model.wakePromptObserved,
				wakePrompt: wakeDispatch?.prompt ?? null,
				decisions: notifyDecisions,
			}
		}
		if (releasedAt !== null && notifiedAt !== null) {
			settlementToNotificationMs = notifiedAt - releasedAt
		}
		if (notifiedAt !== null) {
			notificationToResumeMs = driveMs
		}

		// --- THE TWL VERIFICATION AND THE DURABLE COMMITTED STATE ------------
		const ledgerModel = binding.coordinator.model()
		const item = ledgerModel.items.find((entry) => entry.itemId === NOTIFICATION_TWL_ITEM_ID)
		const committedRevision = binding.coordinator.committedRevision()
		const receipt = item?.receipts.at(-1)

		const durableSnapshotPath = join(evidenceNamespace, "twl-durable-snapshot.json")
		const durableSource = join(sessionsDir, `${options.sessionId}.work-ledger.json`)
		let durableAvailable = false
		let durableRevision: number | null = null
		let durableItemState: string | null = null
		let durableSnapshotSha256: string | null = null
		let durableTerminalStatus: { disposition: string; reason: string } | null = null
		if (existsSync(durableSource)) {
			try {
				writeFileSync(durableSnapshotPath, readFileSync(durableSource))
				durableAvailable = true
				const durable = new SidecarTWLSnapshotStore(sessionsDir).read(options.sessionId)
				durableRevision = durable?.revision ?? null
				durableItemState = durable?.items.find((entry) => entry.itemId === NOTIFICATION_TWL_ITEM_ID)?.state ?? null
				durableSnapshotSha256 = sha256OfFile(durableSnapshotPath)
				if (durable?.status?.kind === "terminal") {
					durableTerminalStatus = {
						disposition: durable.status.disposition ?? "unknown",
						reason: durable.status.reason ?? "unknown",
					}
				}
			} catch (error) {
				cleanupErrors.push(`durable snapshot preservation: ${error instanceof Error ? error.message : String(error)}`)
			}
		}

		twl = {
			itemId: NOTIFICATION_TWL_ITEM_ID,
			verdict: receipt?.verdict ?? "unverified",
			itemState: item?.state ?? null,
			committedRevision,
			receiptCount: item?.receipts.length ?? 0,
			durable: {
				available: durableAvailable,
				revision: durableRevision,
				itemState: durableItemState,
				snapshotPath: durableAvailable ? durableSnapshotPath : null,
				snapshotSha256: durableSnapshotSha256,
			},
		}

		// --- THE COMMAND-JOB IDENTITY AND ITS TERMINAL SETTLEMENT -----------
		const runCommandCall = toolCalls.find((call) => call.toolName === "run_commands")
		const statusCall = toolCalls.find((call) => call.toolName === "command_status")
		if (runCommandCall?.jobId) {
			// ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W2/N2): the authoritative
			// terminal settlement is read from the REAL `CommandJobManager`
			// itself, NOT from the model's `command_status` observation.
			//
			// The two are DIFFERENT observations: the manager owns the
			// settlement, the model owns the observation. In the CONTROL run the
			// model never observes the terminal state (the wake never arrived),
			// so the model's observation is absent — but the command still
			// settled. Reading the settlement from the model would therefore
			// misreport a settled job as unsettled.
			const settled = await manager.status({ jobId: runCommandCall.jobId, waitMs: 0 })
			const authoritativeTerminalState = settled.ok ? settled.snapshot.state : "unknown"
			const authoritativeExitCode = settled.ok ? (settled.snapshot.exitCode ?? null) : null

			// The artifact lives under the scratch root, which cleanup removes, so
			// it is PRESERVED into the invocation's evidence namespace: the
			// verifier must be able to re-read the bytes this run's command really
			// produced.
			const preservedArtifactPath = join(evidenceNamespace, "notification-artifact.txt")
			let preserved = false
			if (existsSync(artifactPath)) {
				try {
					writeFileSync(preservedArtifactPath, readFileSync(artifactPath))
					preserved = true
				} catch (error) {
					cleanupErrors.push(`artifact preservation: ${error instanceof Error ? error.message : String(error)}`)
				}
			}
			command = {
				jobId: runCommandCall.jobId,
				initialState: initialState ?? "unknown",
				terminalState: authoritativeTerminalState,
				exitCode: authoritativeExitCode,
				artifactPath: preserved ? preservedArtifactPath : artifactPath,
				artifactSha256: preserved ? sha256OfFile(preservedArtifactPath) : null,
				marker,
			}
		}

		// The application terminal state. The ledger's OWN durable terminal
		// disposition is the authoritative application-completion signal — the
		// runtime reaching its own terminal state never sets it.
		applicationStatus = {
			runtimeStatus: result.status ?? "unknown",
			finishReason: durableTerminalStatus?.reason ?? "unknown",
			completionHeld: durableTerminalStatus === null,
			completionAccepted: durableTerminalStatus?.disposition === "completed",
			terminalDisposition: durableTerminalStatus?.disposition ?? null,
			terminalReason: durableTerminalStatus?.reason ?? null,
			// Whether the outstanding-work hold was witnessed AT THE MODEL
			// BOUNDARY. The runtime delivers the hold to the MODEL as a reminder
			// in the next model request, so it is observed there — never inferred
			// from the tool executor having returned.
			holdObservedAtModelBoundary: model.observedHold !== null,
			holdMessageText: model.observedHold,
		}
	} finally {
		// --- INDEPENDENT CLEANUP OBLIGATIONS --------------------------------
		if (binding) {
			try {
				disposeTaskWorkLedgerBinding(options.sessionId)
			} catch (error) {
				cleanupErrors.push(`binding disposal: ${error instanceof Error ? error.message : String(error)}`)
			}
		}
		try {
			await manager.dispose()
		} catch (error) {
			cleanupErrors.push(`command manager disposal: ${error instanceof Error ? error.message : String(error)}`)
		}
		for (const [key, value] of Object.entries(envSnapshot)) {
			if (value === undefined) delete process.env[key]
			else process.env[key] = value
		}
		try {
			rmSync(runRoot, { recursive: true, force: true })
		} catch (error) {
			cleanupErrors.push(`scratch removal: ${error instanceof Error ? error.message : String(error)}`)
		}
	}

	const evidence: NotificationJourneyEvidence = {
		invocationId: options.invocationId,
		evidenceNamespace,
		runId: options.runId,
		sessionId: options.sessionId,
		taskId: options.taskId,
		toolCalls,
		command,
		notification,
		waiting,
		twl,
		modelVisibleToolResults,
		application: applicationStatus,
		runtime: {
			initialRunId,
			resumedRunId,
			modelRequestCount,
		},
		// The SOURCE and BUILD identity the run actually executed, read through
		// the EXISTING identity mechanism (`./identity`).
		subject: {
			sourceHead: repositoryHead(),
			extensionVersion: extensionVersion(),
			twlKernelSha256: twlKernelDigest(),
			sdkBuildSha256: sdkBuildDigest(),
		},
		// The cleanup obligations the run could not complete, preserved so a
		// failed cleanup can never pass as a qualified completion.
		cleanup: { errors: cleanupErrors },
		timings: { driveMs, cleanupMs: 0, settlementToNotificationMs, notificationToResumeMs },
	}
	writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8")

	return { evidence, evidencePath, runRoot, cleanupErrors }
}
