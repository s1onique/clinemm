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
	taskWorkLedgerCompletionGate,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "@/sdk/task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "@/sdk/task-work-ledger/snapshot-store"
import { isCanonicallyInsideRoot, sha256OfFile } from "./evidence"
import { extensionVersion, repositoryHead, sdkBuildDigest, twlKernelDigest } from "./identity"

/** The ledger item the journey establishes and verifies. */
export const CONNECTED_TWL_ITEM_ID = "av2-connected-artifact"

/**
 * The run-unique marker prefix an invocation's artifact must carry.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): this is derived
 * from the CALLER-ALLOCATED invocation identity ALONE. The caller can therefore
 * FREEZE the expected markers BEFORE the drive, independently of any captured
 * record — which is what makes a substituted or foreign artifact refusable.
 */
export function connectedJourneyMarker(invocationId: string): string {
	return `AV2-${invocationId}`
}

/**
 * The artifact markers an invocation's artifact must contain.
 *
 * Derived from the invocation identity only — never from a captured record.
 */
export function connectedJourneyArtifactMarkers(invocationId: string): readonly string[] {
	const marker = connectedJourneyMarker(invocationId)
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
	/**
	 * The tool-call identities whose results the MODEL actually received.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): a tool
	 * executor returning proves the TOOL ran, not that the APPLICATION consumed
	 * the outcome. Consumption is established here, at the existing
	 * runtime/model-request boundary.
	 */
	readonly modelVisibleToolResults: readonly string[]
	/**
	 * The SOURCE and BUILD identity the run actually executed, read through the
	 * EXISTING identity mechanism (`./identity`), never re-derived here.
	 */
	readonly subject: {
		readonly sourceHead: string
		readonly extensionVersion: string
		readonly twlKernelSha256: string | null
		readonly sdkBuildSha256: string | null
	}
	/**
	 * The cleanup obligations the run could not complete.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): OPTIONAL on
	 * purpose — a record with NO cleanup evidence must be representable, so the
	 * verifier can refuse it instead of reading an absent record as a
	 * successful cleanup.
	 */
	readonly cleanup?: {
		readonly errors: readonly string[]
	}
	/** The application terminal state. */
	readonly application: {
		readonly runtimeStatus: string
		/**
		 * The finish reason the APPLICATION's completion authority produced.
		 *
		 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): this is NOT
		 * the runtime's own status. `runtimeStatus` and `finishReason` used to be
		 * the SAME observation copied twice, so the verifier counted one fact as
		 * two independent corroborations. The finish reason is now the ledger's
		 * own terminal disposition.
		 */
		readonly finishReason: string
		/** Whether the TWL completion authority still holds the task. */
		readonly completionHeld: boolean
		readonly completionHold: string | null
		/**
		 * Whether the application completion authority ACCEPTED the completion.
		 *
		 * This is the authoritative signal: the ledger durably committed its
		 * terminal `authorize_parent_completion` disposition. A runtime that
		 * merely reached its own terminal state does NOT set it.
		 */
		readonly completionAccepted: boolean
		/** The durable terminal disposition the ledger committed, if any. */
		readonly terminalDisposition: string | null
		readonly terminalReason: string | null
		/**
		 * Whether the outstanding-work hold was witnessed AT THE MODEL BOUNDARY.
		 *
		 * The runtime delivers the hold to the MODEL as a reminder in the next
		 * model request. This is observed there — not inferred from the tool
		 * executor returning.
		 */
		readonly holdObservedAtModelBoundary: boolean
		/** The hold text the model actually received, if any. */
		readonly holdMessageText: string | null
		/**
		 * The ledger state AT THE MOMENT the hold was observed.
		 *
		 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W3): this is
		 * what makes "the authority held while root work remained" an
		 * OBSERVATION of the real authority rather than an inference from the
		 * hold text.
		 */
		readonly holdLedgerState: {
			readonly outstanding: readonly string[]
			readonly rootState: string | null
			readonly childState: string | null
		} | null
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
	/**
	 * The completion-hold text the MODEL actually received, if any.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W1/W2): the hold
	 * is delivered by the runtime as a user reminder in the NEXT model request.
	 * Observing it HERE — at the model boundary — is the only way to establish
	 * that the application CONSUMED the hold. Inferring it from the tool
	 * executor returning would claim a model-visible effect nobody observed.
	 */
	observedHold: string | null = null
	/**
	 * Called once, with the request in which the completion hold was FIRST
	 * observed.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W3): the hold must
	 * be witnessed together with the ledger state that CAUSED it, so "the
	 * authority held while root work remained" is an observation rather than an
	 * inference from the hold text.
	 */
	onHoldObserved?: (request: AgentModelRequest) => void
	/**
	 * The tool-result identities the MODEL actually received.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): a tool
	 * executor returning proves the TOOL ran, not that the APPLICATION consumed
	 * the result. Consumption is a MODEL-VISIBLE fact, so it is observed here —
	 * at the existing runtime/model-request boundary — by reading the tool
	 * results the runtime actually put into the conversation.
	 */
	readonly modelVisibleToolResults: string[] = []
	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>,
		onHoldObserved?: (request: AgentModelRequest) => void,
	) {
		this.onHoldObserved = onHoldObserved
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
		const hold = findCompletionHoldInRequest(request)
		if (hold !== null && this.observedHold === null) {
			this.observedHold = hold
			this.onHoldObserved?.(request)
		}
		const step = this.steps.shift()
		if (!step) throw new Error("the connected journey ran out of scripted model steps")
		const events = step(request)
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

/**
 * The completion-hold reminder the runtime delivered to the model, if any.
 *
 * The production gate's hold text is the ordinary runtime reminder channel, so
 * it reaches the model as a USER message. The marker is the production
 * authority's own prefix — read from the delivered text, never assumed.
 */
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
	/**
	 * The artifact markers the command's output must contain.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): these are
	 * FROZEN BEFORE the drive, from the caller-allocated invocation identity
	 * alone (`connectedJourneyArtifactMarkers`). The predecessor derived them
	 * from the CAPTURED record, which made a substituted artifact
	 * indistinguishable from a genuine one.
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
	/**
	 * The caller's declared evidence destination.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): every
	 * accepted evidence path must resolve inside it, so a record cannot point
	 * the verifier at a foreign location.
	 */
	readonly evidenceRoot?: string
	/**
	 * Evidence namespaces allocated to OTHER invocations.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): a namespace
	 * shared with another invocation cannot distinguish this invocation's
	 * evidence, so it is refused.
	 */
	readonly foreignEvidenceNamespaces?: readonly string[]
	/**
	 * The SOURCE and BUILD identity the run was expected to execute.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): bound through
	 * the EXISTING identity mechanism (`./identity`), so the record's own
	 * subject is checked against an independently established identity rather
	 * than against itself.
	 */
	readonly subject: {
		readonly sourceHead: string
		readonly extensionVersion: string
		readonly twlKernelSha256: string | null
		readonly sdkBuildSha256: string | null
	}
	/**
	 * The durable terminal disposition the completion authority was expected to
	 * commit. A full-completion verdict REQUIRES it: the runtime reaching its
	 * own terminal state is not application completion.
	 */
	readonly expectedTerminalDisposition: string
	readonly expectedTerminalReason: string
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

	// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2).
	//
	// DISTINCT, EXCLUSIVELY ALLOCATED INVOCATION EVIDENCE NAMESPACES.
	//
	// Two invocations of the same logical run share a run id, a task id and a
	// session id, so only the per-invocation namespace distinguishes their
	// evidence. A namespace that is SHARED with another invocation cannot
	// distinguish anything, so a captured namespace that names another
	// invocation's namespace is refused outright.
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
			// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2).
			//
			// THE TERMINAL OBSERVATION MUST AGREE WITH THE RECORDED COMMAND
			// OUTCOME.
			//
			// The predecessor checked the terminal state and the exit code of the
			// RECORDED command, and separately required that a status call
			// existed — but never compared the two. A record whose status call
			// reported a DIFFERENT settlement than the recorded command outcome
			// therefore passed. The two observations are independent facts about
			// the same command, so they must agree.
			if (statusCall.terminalState && statusCall.terminalState !== terminalState) {
				fail(
					"CONTRADICTION",
					`the terminal observation settled as ${statusCall.terminalState}, but the recorded command outcome settled as ${terminalState}`,
				)
			}
			if (statusCall.exitCode !== exitCode) {
				fail(
					"CONTRADICTION",
					`the terminal observation reported exit code ${statusCall.exitCode}, but the recorded command outcome reported ${exitCode}`,
				)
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
				// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2).
				//
				// INDEPENDENTLY PARSE THE PRESERVED DURABLE SNAPSHOT.
				//
				// The predecessor compared the record's CLAIMS about the durable
				// state against the expectations, and only compared the file's
				// DIGEST against the record's captured digest. A record whose
				// captured digest MATCHED a contradictory snapshot file therefore
				// passed: the digest proves the file is unchanged, never that its
				// CONTENT agrees with the claim. The file is now parsed here and
				// its CONTENT is checked.
				const parsed = parseDurableSnapshot(durable.snapshotPath)
				if (parsed === null) {
					fail("CONTRADICTION", `the durable TWL snapshot at ${durable.snapshotPath} could not be parsed`)
				} else {
					// The SESSION/TASK association, through the ACTUAL production
					// identity contract.
					//
					// The production identity boundary opens the ledger with
					// `taskId: sessionId` (`src/sdk/task-work-ledger/session-host.ts`),
					// so the durable ledger's TASK identity IS its session identity.
					// The verifier therefore checks the session it belongs to AND
					// that the task identity follows the same contract — it does
					// not compare the durable task id against the caller's own
					// logical task label, which the ledger never adopts.
					if (parsed.sessionId !== expectations.sessionId) {
						fail(
							"IDENTITY_MISMATCH",
							`the durable TWL snapshot belongs to session ${parsed.sessionId}, expected ${expectations.sessionId}`,
						)
					}
					if (parsed.taskId !== parsed.sessionId) {
						fail(
							"IDENTITY_MISMATCH",
							`the durable TWL snapshot's task identity (${parsed.taskId}) does not follow the production identity contract, under which it is the session identity (${parsed.sessionId})`,
						)
					}
					// The relevant ITEM state, read from the durable file itself.
					const durableItem = parsed.items.find((entry) => entry.itemId === expectations.twlItemId)
					if (!durableItem) {
						fail(
							"MISSING_OBSERVABLE",
							`the durable TWL snapshot carries no item ${expectations.twlItemId}`,
						)
					} else if (durableItem.state !== expectations.expectedItemState) {
						fail(
							"CONTRADICTION",
							`the durable TWL item state (${durableItem.state}) disagrees with the expected state (${expectations.expectedItemState})`,
						)
					}
					// The COMMITTED REVISION and the RECEIPT, read from the file.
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
					// The TERMINAL disposition the completion authority committed.
					if (parsed.status?.kind !== "terminal") {
						fail(
							"CONTRADICTION",
							`the durable TWL snapshot status is ${parsed.status?.kind ?? "unknown"}, expected a terminal disposition`,
						)
					} else {
						if (parsed.status.disposition !== expectations.expectedTerminalDisposition) {
							fail(
								"CONTRADICTION",
								`the durable TWL terminal disposition (${parsed.status.disposition}) disagrees with the expected disposition (${expectations.expectedTerminalDisposition})`,
							)
						}
						if (parsed.status.reason !== expectations.expectedTerminalReason) {
							fail(
								"CONTRADICTION",
								`the durable TWL terminal reason (${parsed.status.reason}) disagrees with the expected reason (${expectations.expectedTerminalReason})`,
							)
						}
					}
				}
			}
		}
	}

	// --- THE APPLICATION TERMINAL STATE --------------------------------------
	if (!evidence.application) {
		fail("MISSING_OBSERVABLE", "the application terminal state was not captured")
	} else {
		const application = evidence.application
		if (!application.finishReason || application.finishReason === "unknown") {
			fail("MISSING_OBSERVABLE", "the application did not report a terminal state")
		}
		// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2).
		//
		// AUTHORITATIVE COMPLETION ACCEPTANCE IS REQUIRED FOR A FULL-COMPLETION
		// VERDICT.
		//
		// The predecessor's only requirement was a non-"unknown" finish reason,
		// which the RUNTIME's own status satisfied — so a run whose application
		// completion authority HELD the task was certified as completed. The
		// completion authority's ACCEPTANCE is now required, and it is a
		// DIFFERENT observation from the runtime status: the runtime reaching
		// its own terminal state never sets it.
		if (!application.completionAccepted) {
			fail(
				"ASSERTION_FAILED",
				"the application completion authority did not ACCEPT the completion " +
					`(completionAccepted=${String(application.completionAccepted)}, terminalDisposition=${String(application.terminalDisposition)})`,
			)
		}
		if (application.completionHeld) {
			fail("ASSERTION_FAILED", "the application completion authority still holds the task")
		}
		// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W3/C4): a
		// CANCELLED, errored or otherwise non-completed runtime outcome cannot
		// certify a successful application completion. The runtime's lifecycle
		// status is a NECESSARY condition here — it is never the completion
		// claim itself, which remains the ledger's own disposition.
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
		// The outstanding-work hold must have been witnessed AT THE MODEL
		// BOUNDARY: a completion authority that never held anything was never
		// actually consulted.
		if (!application.holdObservedAtModelBoundary) {
			fail(
				"ASSERTION_FAILED",
				"the outstanding-work hold was never observed at the model boundary, so the completion authority was never exercised",
			)
		}
	}

	// --- THE SUBJECT IDENTITY ------------------------------------------------
	// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): the record's
	// own source/build identity is bound against an independently established
	// one, so a record produced by a DIFFERENT build cannot certify this run.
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
		// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2).
		//
		// A REQUIRED build digest that is ABSENT is not an identity: two nulls
		// are equal, so comparing them would let an unbuilt kernel or SDK
		// satisfy the identity check by the mere absence of evidence. The
		// digests are REQUIRED, so a missing one is refused outright.
		if (evidence.subject.twlKernelSha256 === null || expectations.subject.twlKernelSha256 === null) {
			fail(
				"MISSING_OBSERVABLE",
				"the required TWL kernel build digest is missing, so the executed build identity cannot be established",
			)
		} else if (evidence.subject.twlKernelSha256 !== expectations.subject.twlKernelSha256) {
			fail(
				"IDENTITY_MISMATCH",
				"the executed TWL kernel digest disagrees with the expected kernel digest",
			)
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

	// --- THE CLEANUP OBLIGATIONS --------------------------------------------
	// A run that could not clean up after itself has not discharged its
	// obligations, so it cannot carry a qualified completion receipt.
	//
	// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): MISSING
	// cleanup evidence is not successful cleanup. The predecessor read
	// `evidence.cleanup?.errors ?? []`, so a record with NO cleanup evidence at
	// all was indistinguishable from a run whose cleanup succeeded. The
	// cleanup record is now REQUIRED: its absence is a missing observable, not
	// an empty error list.
	if (!evidence.cleanup) {
		fail("MISSING_OBSERVABLE", "the run did not report its cleanup obligations")
	}
	const cleanupErrors = evidence.cleanup?.errors ?? []
	if (cleanupErrors.length > 0) {
		fail("ASSERTION_FAILED", `the run did not complete its cleanup obligations: ${cleanupErrors.join("; ")}`)
	}

	// --- THE MODEL-VISIBLE CONSUMPTION --------------------------------------
	// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): the claim
	// that the application CONSUMED the command's terminal outcome is
	// established at the runtime/model-request boundary, not inferred from the
	// tool executor having returned.
	const visible = evidence.modelVisibleToolResults ?? []
	const statusCall = evidence.toolCalls.find((call) => call.toolName === "command_status")
	if (statusCall) {
		if (!visible.includes(statusCall.toolCallId)) {
			fail(
				"ASSERTION_FAILED",
				"the terminal observation was never delivered to the model, so the application did not consume it",
			)
		}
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

/**
 * The durable TWL snapshot, PARSED from the preserved file.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2): the verifier
 * reads the durable state from the FILE, not from the record's claims about
 * it. A digest proves a file is unchanged; only its CONTENT can agree or
 * disagree with a claim.
 *
 * ACT-CLINEMM-APPLICATION-VERIFICATION-03 (W4): EXPORTED so the notification
 * verifier can REUSE this qualified primitive instead of copying it.
 */
export interface ParsedDurableSnapshot {
	readonly sessionId: string
	readonly taskId: string
	readonly revision: number
	readonly status: { kind?: string; disposition?: string; reason?: string } | null
	readonly items: readonly {
		readonly itemId: string
		readonly state: string
		readonly receipts: readonly { readonly verdict: string }[]
	}[]
}

/** Parse the preserved durable snapshot, or return null when it is unusable. */
export function parseDurableSnapshot(path: string): ParsedDurableSnapshot | null {
	let raw: string
	try {
		raw = readFileSync(path, "utf8")
	} catch {
		return null
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return null
	}
	if (typeof parsed !== "object" || parsed === null) return null
	const snapshot = parsed as {
		sessionId?: unknown
		taskId?: unknown
		revision?: unknown
		status?: { kind?: unknown; disposition?: unknown; reason?: unknown } | null
		items?: unknown
	}
	if (typeof snapshot.sessionId !== "string" || typeof snapshot.taskId !== "string") return null
	if (typeof snapshot.revision !== "number") return null
	if (!Array.isArray(snapshot.items)) return null
	const items = snapshot.items.flatMap((entry) => {
		if (typeof entry !== "object" || entry === null) return []
		const item = entry as {
			itemId?: unknown
			state?: unknown
			receipts?: unknown
		}
		if (typeof item.itemId !== "string" || typeof item.state !== "string") return []
		const receipts = Array.isArray(item.receipts)
			? item.receipts.flatMap((receipt) => {
					if (typeof receipt !== "object" || receipt === null) return []
					const verdict = (receipt as { verdict?: unknown }).verdict
					return typeof verdict === "string" ? [{ verdict }] : []
				})
			: []
		return [{ itemId: item.itemId, state: item.state, receipts }]
	})
	const status =
		typeof snapshot.status === "object" && snapshot.status !== null
			? {
					kind: typeof snapshot.status.kind === "string" ? snapshot.status.kind : undefined,
					disposition:
						typeof snapshot.status.disposition === "string" ? snapshot.status.disposition : undefined,
					reason: typeof snapshot.status.reason === "string" ? snapshot.status.reason : undefined,
				}
			: null
	return {
		sessionId: snapshot.sessionId,
		taskId: snapshot.taskId,
		revision: snapshot.revision,
		status,
		items,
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
	// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2).
	//
	// EXCLUSIVE CREATION OF THE INVOCATION NAMESPACE.
	//
	// `mkdirSync(..., { recursive: true })` silently ADOPTS an existing
	// directory, so a namespace that already held another invocation's
	// evidence would be reused: the new run's evidence would be written into
	// (and could overwrite) a namespace that was not allocated to it. The
	// namespace is EXCLUSIVELY created here: an existing namespace is refused
	// rather than adopted or overwritten.
	mkdirSync(options.evidenceDir, { recursive: true })
	if (existsSync(evidenceNamespace)) {
		throw new Error(
			`the invocation evidence namespace ${evidenceNamespace} already exists; it must be exclusively created, not adopted`,
		)
	}
	mkdirSync(evidenceNamespace)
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
		completionAccepted: false,
		terminalDisposition: null,
		terminalReason: null,
		holdObservedAtModelBoundary: false,
		holdMessageText: null,
		holdLedgerState: null,
	}
	let runtimeRunId: string | null = null
	let runtimeStatus = "unknown"
	/**
	 * The tool-call identities whose results the MODEL actually received.
	 *
	 * Captured here (outside the drive scope) because it is read back when the
	 * evidence record is assembled, after the model has gone out of scope.
	 */
	let modelVisibleToolResults: string[] = []
	/**
	 * The ledger state at the moment the completion hold was observed.
	 *
	 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W3): captured from
	 * the REAL coordinator at the moment the hold reached the model, so the
	 * claim "the authority held while root work remained" is an observation.
	 */
	let holdLedgerState: {
		outstanding: string[]
		rootState: string | null
		childState: string | null
	} | null = null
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
			// (7) The FIRST completion attempt. The runtime consults the REAL
			//     completion gate here, finds the ROOT obligation still
			//     outstanding, and HOLDS the completion — the hold is delivered
			//     to the MODEL as a reminder, so the model observes it at the
			//     model-request boundary.
			finishStep("the connected journey is complete"),
			// (8) The remaining SEMANTIC obligation is settled through the
			//     authorized model-callable protocol: the model attests the root
			//     with a bounded account and the evidence that supports it.
			ledgerStep("c-twl-attest-root", () => ({
				operation: "attest_completion",
				expectedRevision: mirror.value,
				itemId: "root",
				account:
					"The connected journey produced the artifact with this invocation's run-unique markers " +
					"and the REAL host verifier verified it against its authorized condition.",
				evidenceRefs: [artifactPath],
			})),
			// (9) The SECOND completion attempt. The gate now finds every
			//     obligation settled, authorizes parent completion, and the
			//     ledger durably commits its terminal disposition.
			finishStep("the connected journey completed"),
		])

		// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W3): the ledger
		// state is captured from the REAL coordinator at the exact moment the
		// hold reaches the model, so "the authority held while root work
		// remained" is an observation rather than an inference.
		model.onHoldObserved = () => {
			if (holdLedgerState !== null || binding === null) return
			const projection = binding.projection()
			const snapshot = binding.coordinator.model()
			holdLedgerState = {
				outstanding: [...projection.mandatoryOutstanding],
				rootState: snapshot.items.find((entry) => entry.itemId === "root")?.state ?? null,
				childState: snapshot.items.find((entry) => entry.itemId === CONNECTED_TWL_ITEM_ID)?.state ?? null,
			}
		}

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
			// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W1).
			//
			// THE PRODUCTION COMPLETION GATE, INSTALLED AT THE REAL DECISION SEAM.
			//
			// The predecessor built the runtime WITHOUT a completion policy, so the
			// ledger's completion authority was never consulted by the runtime at
			// all: the driver merely queried it AFTER `run()` returned. The
			// completion authority is now installed exactly where production
			// installs it (`src/sdk/cline-session-factory.ts`:
			// `completionPolicy: { completionGate: taskWorkLedgerCompletionGate }`),
			// so the runtime HOLDS the completion while work remains and lets the
			// incumbent decision proceed only after the authority accepts it.
			//
			// The gate can only HOLD; it can never authorize a completion the
			// runtime would not otherwise perform.
			completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
			// The session identity the gate resolves the ledger binding by. This
			// is the SAME identity the ledger was attached under.
			sessionId: options.sessionId,
		})

		const result = (await runtime.run("Produce the connected journey artifact")) as AgentRunResult
		driveMs = Date.now() - driveStarted
		// The runtime's OWN run identity and terminal status.
		runtimeRunId = result.runId ?? null
		runtimeStatus = result.status ?? "unknown"
		// The tool results the MODEL actually received, read back at the
		// runtime/model-request boundary.
		modelVisibleToolResults = [...model.modelVisibleToolResults]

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
			completionAccepted: false,
			terminalDisposition: null,
			terminalReason: null,
			holdObservedAtModelBoundary: false,
			holdMessageText: null,
			holdLedgerState: null,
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
		/**
		 * The ledger's durable TERMINAL disposition, if it committed one.
		 *
		 * ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W1): this is
		 * the authoritative application-completion signal. The ledger commits
		 * `status.kind = "terminal"` with a disposition only when the kernel's
		 * `authorize_parent_completion` transition is applied — which happens
		 * only inside the production completion gate. A runtime that merely
		 * reached its own terminal state commits NOTHING here.
		 */
		let durableTerminalStatus: { disposition: string; reason: string } | null = null
		if (existsSync(durableSource)) {
			try {
				writeFileSync(durableSnapshotPath, readFileSync(durableSource))
				durableAvailable = true
				const durable = new SidecarTWLSnapshotStore(sessionsDir).read(options.sessionId)
				durableRevision = durable?.revision ?? null
				durableItemState = durable?.items.find((entry) => entry.itemId === CONNECTED_TWL_ITEM_ID)?.state ?? null
				durableSnapshotSha256 = sha256OfFile(durableSnapshotPath)
				if (durable?.status?.kind === "terminal") {
					durableTerminalStatus = {
						disposition: durable.status.disposition ?? "unknown",
						reason: durable.status.reason ?? "unknown",
					}
				}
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

		// The application completion authority: the ledger's OWN terminal
		// disposition, read from the DURABLE committed state.
		//
		// ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W1): the
		// predecessor read the hold with a POST-HOC query after `run()` had
		// already returned, which is not the completion authority at all. The
		// authoritative signal is the durable terminal disposition the ledger
		// committed when the gate ACCEPTED parent completion.
		const durableStatus = durableTerminalStatus
		application = {
			runtimeStatus,
			// The finish reason is the LEDGER's own terminal REASON, not a copy
			// of the runtime's own status (W2: two copies of one observation are
			// not two corroborations).
			finishReason: durableStatus?.reason ?? "unknown",
			completionHeld: durableStatus === null,
			completionHold: model.observedHold,
			completionAccepted: durableStatus?.disposition === "completed",
			terminalDisposition: durableStatus?.disposition ?? null,
			terminalReason: durableStatus?.reason ?? null,
			holdObservedAtModelBoundary: model.observedHold !== null,
			holdMessageText: model.observedHold,
			holdLedgerState,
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
		// The tool-call identities whose results the MODEL actually received,
		// observed at the runtime/model-request boundary.
		modelVisibleToolResults,
		// The SOURCE and BUILD identity the run actually executed, read through
		// the EXISTING identity mechanism (`./identity`) — never re-derived here
		// and never read from the captured record.
		subject: {
			sourceHead: repositoryHead(),
			extensionVersion: extensionVersion(),
			twlKernelSha256: twlKernelDigest(),
			sdkBuildSha256: sdkBuildDigest(),
		},
		// The cleanup obligations the run could not complete, preserved so a
		// failed cleanup can never pass as a qualified completion.
		cleanup: { errors: cleanupErrors },
		timings: { driveMs, cleanupMs: 0 },
	}
	writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8")

	return { evidence, evidencePath, runRoot, cleanupErrors }
}
