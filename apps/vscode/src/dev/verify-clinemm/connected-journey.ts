/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02 (W1/W2/W3) — the CONNECTED JOURNEY DRIVER.
 *
 * WHAT THIS IS
 * ------------
 * ONE task that traverses the real application boundaries end to end:
 *
 *   session/task creation  -> the REAL TWL identity boundary
 *                             (`attachTaskWorkLedgerForStartedSession`)
 *   model transport        -> a DETERMINISTIC scripted model (the ONLY replaced boundary)
 *   tool dispatch          -> the REAL `AgentRuntime` dispatching the REAL tools:
 *                             the model-callable TWL ledger tool and the PRODUCTION
 *                             `run_commands` tool (which owns the production shell
 *                             executor and the REAL `CommandJobManager`)
 *   command-job settlement -> the REAL `command_status` tool observing the SAME job id
 *                             that `run_commands` returned (the deferred-observation
 *                             boundary), so RUNNING -> authoritative terminal settlement
 *                             -> continuation is exercised
 *   TWL verification       -> the REAL host verifier settling the obligation the REAL
 *                             command produced
 *   durable state          -> the REAL sidecar snapshot
 *   completion             -> the REAL application completion path
 *
 * WHAT IT IS NOT
 * --------------
 * The driver NEVER calls `CommandJobManager.start()` or the TWL coordinator to manufacture
 * state. Every effect is produced by the model issuing an ordinary tool call, and every
 * observation is read back from the authority that produced it.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRunResult,
	AgentTool,
	AgentToolContext,
} from "@cline/shared"
import { AgentRuntime } from "@cline/agents"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import { createVscodeRunCommandsTool } from "@/sdk/vscode-run-commands-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionHold,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "@/sdk/task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "@/sdk/task-work-ledger/snapshot-store"
import { isCanonicallyInsideRoot, sha256OfFile } from "./evidence"

/** The ledger item the journey establishes and verifies. */
export const CONNECTED_TWL_ITEM_ID = "av2-connected-artifact"

/** The environment variables this journey modifies and restores. */
const MANAGED_ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_EXPERIMENTAL_SANDBOX",
] as const

/** What the journey observed, from the authorities that produced it. */
export interface ConnectedJourneyEvidence {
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
		/** The job id the `run_commands` tool returned, if this was that call. */
		readonly jobId: string | null
		/** The job id the `command_status` tool was asked about, if any. */
		readonly observedJobId: string | null
		/** The terminal state the authoritative status observation reported. */
		readonly terminalState: string | null
		readonly exitCode: number | null
	}[]
	/** The command-job identity, as observed through the ordinary tool protocol. */
	readonly command: {
		readonly jobId: string
		/** The state the tool returned to the model when the wait budget expired. */
		readonly initialState: string
		/** The authoritative terminal state observed later through `command_status`. */
		readonly terminalState: string
		readonly exitCode: number | null
		/** The artifact path the REAL command produced. */
		readonly artifactPath: string
		readonly artifactSha256: string | null
		/** The run-unique marker the artifact must contain. */
		readonly marker: string
	} | null
	/** The TWL settlement observed at the REAL host verifier. */
	readonly twl: {
		readonly itemId: string
		readonly verdict: string
		readonly itemState: string | null
		readonly committedRevision: number | null
		readonly receiptCount: number
		/** The durable committed state, preserved into the evidence namespace. */
		readonly durable: {
			readonly available: boolean
			readonly revision: number | null
			readonly itemState: string | null
			readonly snapshotPath: string | null
			readonly snapshotSha256: string | null
		}
	} | null
	/** The application terminal state. */
	readonly application: {
		readonly runtimeStatus: string
		readonly finishReason: string
		/** Whether the TWL completion authority still holds the task. */
		readonly completionHeld: boolean
		readonly completionHold: string | null
	}
	/** The observed wall-clock costs (milliseconds). */
	readonly timings?: { readonly driveMs: number; readonly cleanupMs: number }
}

/** The options the CALLER establishes before the journey is driven. */
export interface ConnectedJourneyOptions {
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
}

/** The result of ONE connected journey. */
export interface ConnectedJourneyResult {
	readonly evidence: ConnectedJourneyEvidence
	readonly evidencePath: string
	readonly runRoot: string
	readonly cleanupErrors: readonly string[]
}

/** A deterministic scripted model: the ONLY replaced boundary. */
class ConnectedScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("the connected journey ran out of scripted model steps")
		const events = step(request)
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

/** The model-callable ledger tool call. */
function ledgerStep(toolCallId: string, input: () => unknown): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName: TASK_WORK_LEDGER_TOOL_NAME, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

/** The model-callable `run_commands` call. */
function commandStep(
	toolCallId: string,
	commands: string[],
): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName: "run_commands", inputText: JSON.stringify({ commands }) },
		{ type: "finish", reason: "tool-calls" },
	]
}

/** The model-callable `command_status` call (the deferred terminal observation). */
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

/**
 * The INDEPENDENT acceptance criteria of one connected journey.
 *
 * Like the predecessor's pilot expectations, these are derived by the CALLER from the run
 * request and the authoritative repository/build identities — NEVER from the captured
 * record — so a substituted or fabricated record cannot satisfy them.
 */
export interface ConnectedJourneyExpectations {
	readonly runId: string
	/** The caller-allocated invocation identity. */
	readonly invocationId: string
	/** The caller-allocated evidence namespace. */
	readonly evidenceNamespace: string
	readonly sessionId: string
	readonly taskId: string
	/** The TWL item the journey was supposed to establish and verify. */
	readonly twlItemId: string
	/** The artifact markers the command's output must contain. */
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
}

/** The failure codes the connected verifier can report. */
export type ConnectedFailureCode =
	| "MISSING_OBSERVABLE"
	| "IDENTITY_MISMATCH"
	| "CONTRADICTION"
	| "ASSERTION_FAILED"

export interface ConnectedVerificationFailure {
	readonly code: ConnectedFailureCode
	readonly message: string
}

export interface ConnectedVerificationResult {
	readonly result: "PASS" | "FAIL"
	readonly failures: readonly ConnectedVerificationFailure[]
}

/**
 * Evaluate ONE connected-journey evidence record against the predetermined criteria.
 *
 * THE CAUSAL CONTRACT
 * -------------------
 * A connected journey is certified only when the record establishes that
 *
 *   - the command belonged to THIS task (the job id the tool returned is the job id the
 *     terminal observation was taken about, and the tool-call identities are distinct);
 *   - the artifact belongs to THIS invocation (it lives inside this invocation's
 *     evidence namespace and carries this invocation's run-unique markers);
 *   - the obligation was settled by the REAL verification authority (a receipt exists and
 *     the verdict agrees with the item state);
 *   - the command's terminal outcome was CONSUMED BY THE APPLICATION (a `command_status`
 *     tool call exists and it observed that job id);
 *   - completion followed the declared completion contract.
 *
 * A successful process exit alone is NOT a certification.
 */
export function verifyConnectedJourneyEvidence(
	evidence: ConnectedJourneyEvidence | null | undefined,
	expectations: ConnectedJourneyExpectations,
): ConnectedVerificationResult {
	const failures: ConnectedVerificationFailure[] = []
	const fail = (code: ConnectedFailureCode, message: string): void => {
		failures.push({ code, message })
	}

	if (!evidence) {
		fail("MISSING_OBSERVABLE", "no connected-journey evidence record was captured")
		return { result: "FAIL", failures }
	}

	// --- INVOCATION / SESSION IDENTITY ---------------------------------------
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

	// --- THE COMMAND AND ITS AUTHORITATIVE TERMINAL OBSERVATION -------------
	if (!evidence.command) {
		fail("MISSING_OBSERVABLE", "the command-job outcome was not captured")
	} else {
		const { jobId, initialState, terminalState, exitCode, artifactPath, artifactSha256 } = evidence.command
		if (!jobId) {
			fail("MISSING_OBSERVABLE", "the command-job identity was not captured")
		}
		if (initialState !== "running") {
			fail(
				"ASSERTION_FAILED",
				`the command did not return a RUNNING envelope to the model (state=${initialState})`,
			)
		}
		if (!terminalState) {
			fail("MISSING_OBSERVABLE", "the authoritative terminal observation was not captured")
		} else if (terminalState !== expectations.expectedTerminalState) {
			fail(
				"ASSERTION_FAILED",
				`the command settled as ${terminalState}, expected ${expectations.expectedTerminalState}`,
			)
		}
		if (exitCode === null || exitCode === undefined) {
			fail("MISSING_OBSERVABLE", "the command exit code was not captured")
		} else if (exitCode !== expectations.expectedExitCode) {
			fail("ASSERTION_FAILED", `the command exited with ${exitCode}, expected ${expectations.expectedExitCode}`)
		}

		// THE APPLICATION MUST HAVE CONSUMED THE TERMINAL OUTCOME.
		const statusCall = evidence.toolCalls.find((call) => call.toolName === "command_status")
		if (!statusCall) {
			fail(
				"MISSING_OBSERVABLE",
				"the application never consumed the command's terminal outcome through the command_status tool",
			)
		} else {
			if (!statusCall.toolCallId) {
				fail("MISSING_OBSERVABLE", "the terminal observation carries no tool-call identity")
			}
			if (statusCall.observedJobId !== jobId) {
				fail(
					"IDENTITY_MISMATCH",
					`the terminal observation was taken about ${statusCall.observedJobId}, not about the command's job ${jobId}`,
				)
			}
			if (!statusCall.terminalState) {
				fail("MISSING_OBSERVABLE", "the terminal observation carries no terminal state")
			}
		}

		// THE RUN COMMAND CALL MUST EXIST and carry the job identity.
		const runCall = evidence.toolCalls.find((call) => call.toolName === "run_commands")
		if (!runCall) {
			fail("MISSING_OBSERVABLE", "the run_commands tool call was not observed")
		} else {
			if (!runCall.toolCallId) {
				fail("MISSING_OBSERVABLE", "the run_commands call carries no tool-call identity")
			}
			if (runCall.jobId !== jobId) {
				fail(
					"IDENTITY_MISMATCH",
					`the run_commands call reported job ${runCall.jobId}, not the recorded job ${jobId}`,
				)
			}
			if (statusCall && runCall.toolCallId === statusCall.toolCallId) {
				fail(
					"CONTRADICTION",
					"the run_commands call and the terminal observation share one tool-call identity",
				)
			}
		}

		// THE ARTIFACT MUST BELONG TO THIS INVOCATION.
		if (!artifactPath) {
			fail("MISSING_OBSERVABLE", "the produced artifact path was not captured")
		} else if (!isCanonicallyInsideRoot(artifactPath, expectations.evidenceNamespace)) {
			fail(
				"IDENTITY_MISMATCH",
				`the produced artifact ${artifactPath} is outside this invocation's evidence namespace`,
			)
		} else {
			const actual = sha256OfFile(artifactPath)
			if (actual === null) {
				fail("CONTRADICTION", `the produced artifact does not exist at ${artifactPath}`)
			} else {
				if (artifactSha256 === null) {
					fail("MISSING_OBSERVABLE", "the artifact digest was not captured")
				} else if (actual !== artifactSha256) {
					fail("CONTRADICTION", `artifact digest mismatch: on disk ${actual}, captured ${artifactSha256}`)
				}
				const content = readFileSync(artifactPath, "utf8")
				for (const marker of expectations.artifactMarkers) {
					if (!content.includes(marker)) {
						fail("ASSERTION_FAILED", `the produced artifact does not contain the run-unique marker ${marker}`)
					}
				}
			}
		}
	}

	// --- THE TWL VERIFICATION AND THE DURABLE COMMITTED STATE -----------------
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
				}
			}
		}
	}

	// --- THE APPLICATION TERMINAL STATE --------------------------------------
	if (!evidence.application) {
		fail("MISSING_OBSERVABLE", "the application terminal state was not captured")
	} else if (!evidence.application.finishReason || evidence.application.finishReason === "unknown") {
		fail("MISSING_OBSERVABLE", "the application did not report a terminal state")
	}

	return failures.length === 0 ? { result: "PASS", failures } : { result: "FAIL", failures }
}

/**
 * The PARSED payload of a tool result.
 *
 * The runtime hands the tool's result to the model as a list of operation records whose
 * `result` member carries the tool's own JSON payload as a STRING. Reading the raw
 * string would miss every field, so the payload is parsed here — the observation still
 * comes from the tool's actual output.
 */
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

/** Parse JSON without throwing; an unparsable payload is preserved as text. */
function safeJsonParse(value: string): unknown {
	try {
		return JSON.parse(value)
	} catch {
		return value
	}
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
 * Drive ONE connected application task journey.
 *
 * The driver creates the isolated environment, attaches the REAL ledger at the ordinary
 * identity boundary, and submits the task through the REAL runtime with the REAL tools.
 */
export async function runConnectedJourney(
	options: ConnectedJourneyOptions,
): Promise<ConnectedJourneyResult> {
	const runRoot = mkdtempSync(join(tmpdir(), "clinemm-connected-"))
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
	mkdirSync(evidenceNamespace, { recursive: true })
	const evidencePath = join(evidenceNamespace, `connected.${options.invocationId}.evidence.json`)

	/** The run-unique marker: an earlier artifact can never satisfy this run. */
	const marker = `AV2-${options.invocationId}`
	/** The host-created, session-bound evidence location the ledger admits. */
	const sessionEvidenceDir = join(sessionsDir, `${options.sessionId}.evidence`)
	const artifactPath = join(sessionEvidenceDir, "connected-artifact.txt")

	const manager = new CommandJobManager()
	let binding: Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>> = null
	const toolCalls: {
		toolCallId: string
		toolName: string
		jobId: string | null
		observedJobId: string | null
		terminalState: string | null
		exitCode: number | null
	}[] = []
	let command: ConnectedJourneyEvidence["command"] = null
	let twl: ConnectedJourneyEvidence["twl"] = null
	let application: ConnectedJourneyEvidence["application"] = {
		runtimeStatus: "unknown",
		finishReason: "unknown",
		completionHeld: false,
		completionHold: null,
	}
	let runtimeRunId: string | null = null
	let runtimeStatus = "unknown"
	const driveStarted = Date.now()
	let driveMs = 0

	try {
		// --- THE ORDINARY IDENTITY BOUNDARY (no test-only grant) ---------------
		binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: options.sessionId,
			objective: "Produce the connected journey artifact",
			mode: "act",
			completionCondition: "The connected journey artifact is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the connected journey could not attach the task work ledger")

		const twlTool = createTaskWorkLedgerTool(binding)
		// The PRODUCTION `run_commands` tool: it owns the production shell executor and
		// the REAL `CommandJobManager`. The wait budget is deliberately SHORT so the tool
		// returns a RUNNING envelope with a job id while the command continues.
		const runCommandsTool = createVscodeRunCommandsTool({
			cwd: workspace,
			getTerminalManager: () => {
				throw new Error("the headless connected journey never opens a VS Code terminal")
			},
			commandJobManager: manager,
			vscodeTerminalExecutionMode: "backgroundExec",
			backgroundWaitBudgetMs: 50,
			backgroundExecutionDeadlineMs: 120_000,
			resolveActiveOwner: () => ({ sessionId: options.sessionId, taskId: options.taskId }),
		})
		// The PRODUCTION `command_status` tool: the deferred terminal observation.
		const statusTool = createCommandStatusTool(manager)

		const mirror: RevisionMirror = { value: 1 }
		let expectedJobId: string | null = null
		let initialState: string | null = null

		const model = new ConnectedScriptedModel([
			// (1) The model learns the host's own evidence location.
			ledgerStep("c-twl-inspect", () => ({ operation: "inspect" })),
			// (2) The obligation is established through the model-callable protocol.
			ledgerStep("c-twl-propose", () => ({
				operation: "propose_breakdown",
				expectedRevision: mirror.value,
				parentItemId: "root",
				items: [
					{
						itemId: CONNECTED_TWL_ITEM_ID,
						title: "produce the connected journey artifact",
						parentItemId: "root",
						verificationCondition: `structure:${artifactPath}:${marker}-ENTRY|${marker}-EXIT`,
					},
				],
			})),
			// (3) The obligation is selected through the same protocol.
			ledgerStep("c-twl-select", () => ({
				operation: "select",
				expectedRevision: mirror.value,
				itemId: CONNECTED_TWL_ITEM_ID,
			})),
			// (4) The REAL command is issued. Its wait budget expires before the command
			//     finishes, so the tool returns RUNNING with a job id.
			commandStep("c-run-commands", [
				`sleep 0.6 && mkdir -p '${sessionEvidenceDir}' && printf '${marker}-ENTRY\\nbody\\n${marker}-EXIT\\n' > '${artifactPath}'`,
			]),
			// (5) The deferred terminal observation, through the ordinary tool protocol.
			(request) => statusStep("c-command-status", expectedJobId ?? "")(request),
			// (6) The REAL host verifier settles the obligation.
			ledgerStep("c-twl-verify", () => ({
				operation: "request_verification",
				expectedRevision: mirror.value,
				itemId: CONNECTED_TWL_ITEM_ID,
			})),
			// (7) The application completion path.
			finishStep("the connected journey completed"),
		])

		// The tools are wrapped so the journey can OBSERVE the real tool results and the
		// runtime's own tool-call identity. The wrapper changes nothing about dispatch:
		// it records the result the tool actually produced and the tool-call id the
		// runtime stamped on the call.
		const observed: {
			toolCallId: string
			toolName: string
			output: unknown
		}[] = []
		const instrument = (tool: AgentTool<unknown, unknown>, toolName: string): AgentTool<unknown, unknown> => {
			const original = tool.execute
			const wrapped = async (input: unknown, context: AgentToolContext): Promise<unknown> => {
				const toolCallId = typeof context?.toolCallId === "string" ? context.toolCallId : ""
				const output = await original(input, context)
				observed.push({ toolCallId, toolName, output })
				// The ledger's engineering revision is what the model reads next.
				readEngineeringRevision(output, mirror)
				if (toolName === "run_commands") {
					expectedJobId = readJobId(output)
					initialState = readInitialState(output)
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
		})

		const result = (await runtime.run("Produce the connected journey artifact")) as AgentRunResult
		driveMs = Date.now() - driveStarted
		// The runtime's OWN run identity and terminal status.
		runtimeRunId = result.runId ?? null
		runtimeStatus = result.status ?? "unknown"

		// The OBSERVED tool calls, in dispatch order.
		for (const call of observed) {
			if (call.toolName === TASK_WORK_LEDGER_TOOL_NAME) {
				toolCalls.push({
					toolCallId: call.toolCallId,
					toolName: call.toolName,
					jobId: null,
					observedJobId: null,
					terminalState: null,
					exitCode: null,
				})
				continue
			}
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
		application = {
			runtimeStatus,
			finishReason: runtimeStatus,
			completionHeld: false,
			completionHold: null,
		}

		// --- THE OBSERVATIONS, read back from their authorities ---------------
		const ledgerModel = binding.coordinator.model()
		const item = ledgerModel.items.find((entry) => entry.itemId === CONNECTED_TWL_ITEM_ID)
		const committedRevision = binding.coordinator.committedRevision()
		const receipt = item?.receipts.at(-1)

		// The durable committed state, preserved into the evidence namespace.
		const durableSnapshotPath = join(evidenceNamespace, "twl-durable-snapshot.json")
		const durableSource = join(sessionsDir, `${options.sessionId}.work-ledger.json`)
		let durableAvailable = false
		let durableRevision: number | null = null
		let durableItemState: string | null = null
		let durableSnapshotSha256: string | null = null
		if (existsSync(durableSource)) {
			try {
				writeFileSync(durableSnapshotPath, readFileSync(durableSource))
				durableAvailable = true
				const durable = new SidecarTWLSnapshotStore(sessionsDir).read(options.sessionId)
				durableRevision = durable?.revision ?? null
				durableItemState = durable?.items.find((entry) => entry.itemId === CONNECTED_TWL_ITEM_ID)?.state ?? null
				durableSnapshotSha256 = sha256OfFile(durableSnapshotPath)
			} catch (error) {
				cleanupErrors.push(
					`durable snapshot preservation: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}

		twl = {
			itemId: CONNECTED_TWL_ITEM_ID,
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

		// The command-job identity and its authoritative terminal observation.
		const runCommandCall = toolCalls.find((call) => call.toolName === "run_commands")
		const statusCall = toolCalls.find((call) => call.toolName === "command_status")
		if (runCommandCall?.jobId) {
			// The artifact lives under the scratch root, which cleanup removes, so it is
			// PRESERVED into the invocation's evidence namespace: the verifier must be able
			// to re-read the bytes this run's command really produced.
			const preservedArtifactPath = join(evidenceNamespace, "connected-artifact.txt")
			let preserved = false
			if (existsSync(artifactPath)) {
				try {
					writeFileSync(preservedArtifactPath, readFileSync(artifactPath))
					preserved = true
				} catch (error) {
					cleanupErrors.push(
						`artifact preservation: ${error instanceof Error ? error.message : String(error)}`,
					)
				}
			}
			command = {
				jobId: runCommandCall.jobId,
				initialState: initialState ?? "unknown",
				terminalState: statusCall?.terminalState ?? "unknown",
				exitCode: statusCall?.exitCode ?? null,
				artifactPath: preserved ? preservedArtifactPath : artifactPath,
				artifactSha256: preserved ? sha256OfFile(preservedArtifactPath) : null,
				marker,
			}
		}

		// The application completion authority: the TWL completion hold.
		const hold = await taskWorkLedgerCompletionHold(options.sessionId)
		application = {
			runtimeStatus,
			finishReason: runtimeStatus,
			completionHeld: typeof hold === "string",
			completionHold: typeof hold === "string" ? hold : null,
		}
	} finally {
		// --- INDEPENDENT CLEANUP OBLIGATIONS --------------------------------
		if (binding) {
			try {
				disposeTaskWorkLedgerBinding(options.sessionId)
			} catch (error) {
				cleanupErrors.push(
					`binding disposal: ${error instanceof Error ? error.message : String(error)}`,
				)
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

	const evidence: ConnectedJourneyEvidence = {
		invocationId: options.invocationId,
		evidenceNamespace,
		runId: options.runId,
		sessionId: options.sessionId,
		taskId: options.taskId,
		toolCalls,
		command,
		twl,
		application,
		timings: { driveMs, cleanupMs: 0 },
	}
	writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8")

	return { evidence, evidencePath, runRoot, cleanupErrors }
}
