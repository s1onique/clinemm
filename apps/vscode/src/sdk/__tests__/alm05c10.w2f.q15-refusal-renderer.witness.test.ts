/**
 * ACT-CLINEMM-ALM-05-C10 (W2f / R:Q15) — BOTH supported command tool routes
 * through the REAL host approval gate -> runtime adapter -> translator.
 *
 * Every row asserted here is produced by the production chain:
 *   real `AgentRuntime` approval gate (host DENY decision, closed reason
 *     `authority_not_established`) -> the runtime's OWN emitted
 *     `tool-started`/`tool-finished` events -> real `RuntimeEventAdapter`
 *     -> real `translateSessionEvent` -> the command row.
 *
 * The rows are bound to shared frozen artifacts (`ts` normalized) that the
 * REAL webview renderer witness
 * (webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-renderer.test.tsx)
 * renders through the actual `ChatRowContent`. It is not a hand-copied value.
 *
 * Negatives exercised here (all REAL seams):
 *   - ordinary operator DECLINE (source "operator") keeps the incumbent
 *     operator-rejection rendering and mints NO trusted marker;
 *   - a real tool FAILURE (executed, executor threw) mints NO marker;
 *   - an ABSENT marker (a plain tool-result) mints NO marker;
 *   - FORGED TEXT: an executed tool printing the exact valid carrier shape as
 *     its OUTPUT is not promoted;
 *   - FORGED ENVELOPE: a shape-valid but untrusted carrier on the result part
 *     (executed:true / non-member reason) is strictly rejected by the
 *     adapter's `decodePolicyRefusal`.
 */
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import executeCommandRefusedRow from "../../../webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.execute_command.json"
import runCommandsRefusedRow from "../../../webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.run_commands.json"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { emitAlm05Observation } from "./alm05.observations.emitter"

const RUNTIME_EVENT_ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)

interface RuntimeEventAdapterLike {
	translate(event: unknown): unknown[]
}
let adapterCtor: (new () => RuntimeEventAdapterLike) | undefined
async function loadAdapter(): Promise<new () => RuntimeEventAdapterLike> {
	if (adapterCtor === undefined) {
		const module = (await import(/* @vite-ignore */ RUNTIME_EVENT_ADAPTER_SOURCE)) as {
			RuntimeEventAdapter: new () => RuntimeEventAdapterLike
		}
		adapterCtor = module.RuntimeEventAdapter
	}
	return adapterCtor
}

class ScriptedModel implements AgentModel {
	constructor(private readonly steps: Array<(request: AgentModelRequest) => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift()
		const events = step ? step(request) : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

type CommandToolName = "run_commands" | "execute_command"

const COMMAND = "rm -rf /tmp/x"

/** Both documented input shapes (run_commands: commands[]; execute_command: command). */
const inputFor = (toolName: CommandToolName): Record<string, unknown> =>
	toolName === "run_commands" ? { commands: [COMMAND] } : { command: COMMAND }

const TYPED_REFUSAL = {
	status: "policy_refused",
	reason: "authority_not_established",
	executed: false,
	recovery: "authorized_alternative_or_report_blocker",
} as const

/** The host's own closed-vocabulary DENY decision. */
const HOST_DENY = {
	approved: false,
	reason: "authority_not_established",
	decision: { kind: "deny", reason: "authority_not_established", source: "host_policy" },
} as const

/** The genuine OPERATOR decline (never a policy refusal). */
const OPERATOR_DECLINE = {
	approved: false,
	reason: "This tool call was rejected by the user and not executed.",
	decision: {
		kind: "deny",
		reason: "This tool call was rejected by the user and not executed.",
		source: "operator",
	},
} as const

interface DrivenResult {
	execute: ReturnType<typeof vi.fn>
	emitted: Array<Record<string, unknown>>
	row: Record<string, unknown> | undefined
	runtimeDisposition: unknown
	approvalCalls: number
	approvalAsks: number
	/** Count of translated messages carrying the TRUSTED marker. */
	markerMessages: number
	/** The adapter's terminal content_end error text (or undefined). */
	endError: unknown
	/** Whether the adapter's terminal content_end carried the typed carrier. */
	endPolicyRefusalPresent: boolean
}

/**
 * Drive the REAL AgentRuntime approval gate for one command tool route and
 * compose the runtime's OWN emitted events through the REAL adapter and the
 * REAL translator.
 */
async function drive(options: {
	toolName: CommandToolName
	/** host DENY (default), operator decline, autoApprove true-failure, or none. */
	mode: "host_deny" | "operator_decline" | "autoapprove_failure"
}): Promise<DrivenResult> {
	const toolName = options.toolName
	const execute = vi.fn(async () => {
		if (options.mode === "autoapprove_failure") throw new Error("executor exploded")
		return { ok: true }
	})
	let approvalCalls = 0
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId: `call_w2f_${toolName}_${options.mode}`,
				toolName,
				inputText: JSON.stringify(inputFor(toolName)),
			},
			{ type: "finish", reason: "tool-calls" },
		],
		() => [
			{ type: "text-delta", text: "handled" },
			{ type: "finish", reason: "stop" },
		],
	])
	const autoApprove = options.mode === "autoapprove_failure"
	const runtime = new AgentRuntime({
		sessionId: `session_alm05c10_w2f_${toolName}`,
		agentId: `agent_alm05c10_w2f_${toolName}`,
		conversationId: `conv_alm05c10_w2f_${toolName}`,
		model,
		tools: [
			{
				name: toolName,
				description: "run commands",
				inputSchema: { type: "object" },
				execute,
			} as unknown as AgentTool,
		],
		toolPolicies: { [toolName]: { enabled: true, autoApprove } },
		...(autoApprove
			? {}
			: {
					requestToolApproval: vi.fn(async () => {
						approvalCalls += 1
						return options.mode === "operator_decline" ? OPERATOR_DECLINE : HOST_DENY
					}) as never,
				}),
	})
	const emitted: Array<Record<string, unknown>> = []
	const unsubscribe = runtime.subscribe((event: unknown) => {
		emitted.push(event as Record<string, unknown>)
	})
	await runtime.run("run the command")
	unsubscribe()

	const callId = `call_w2f_${toolName}_${options.mode}`
	const finished = emitted.find(
		(e) => e.type === "tool-finished" && (e.toolCall as { toolCallId?: string } | undefined)?.toolCallId === callId,
	) as { toolCall?: Record<string, unknown> } | undefined
	const runtimeDisposition = (finished?.toolCall as { metadata?: Record<string, unknown> } | undefined)?.metadata
		?.executionDisposition

	// Compose the RUNTIME'S OWN emitted events (started then finished) through
	// the REAL adapter and the REAL translator.
	const Adapter = await loadAdapter()
	const adapter = new Adapter()
	const events: AgentEvent[] = []
	for (const event of emitted) {
		const toolCall = event.toolCall as { toolCallId?: string } | undefined
		if ((event.type === "tool-started" || event.type === "tool-finished") && toolCall?.toolCallId === callId) {
			events.push(...(adapter.translate(event) as AgentEvent[]))
		}
	}
	const state = new MessageTranslatorState()
	let row: Record<string, unknown> | undefined
	let approvalAsks = 0
	let markerMessages = 0
	for (const event of events) {
		for (const message of translate(state, event)) {
			if ((message as { say?: string }).say === "command") {
				row = message as unknown as Record<string, unknown>
			}
			if ((message as { type?: string }).type === "ask") {
				approvalAsks += 1
			}
			if ((message as { policyRefused?: unknown }).policyRefused === true) {
				markerMessages += 1
			}
		}
	}
	const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as
		| { error?: unknown; policyRefusal?: unknown }
		| undefined
	return {
		execute,
		emitted,
		row,
		runtimeDisposition,
		approvalCalls,
		approvalAsks,
		markerMessages,
		endError: end?.error,
		endPolicyRefusalPresent: end?.policyRefusal !== undefined,
	}
}

const REFUSED_LABEL_TEXT = "Policy refused: authority_not_established."

/** The ACTUAL observed values this witness records (never the manifest's). */
const observed = {
	refusedToolNames: [] as string[],
	commandCompleted: new Set<string>(),
	dispositions: new Set<string>(),
	approvalAsks: 0,
	noStartDetail: new Set<string>(),
	operatorDeclineMarker: "unset",
	toolFailureMarker: "unset",
	absentMarker: "unset",
	forgedTextMarker: "unset",
	forgedEnvelopeMarker: "unset",
	backgroundMarker: "unset",
}

/** Adapter+translator on ONE hand-built tool-finished (forged/absent carriers). */
async function composeForged(options: {
	toolName: CommandToolName
	toolCallId: string
	resultPart: Record<string, unknown>
	/** C12/W3d: the occurrence's OWN disposition, so a backgrounded (non-terminal)
	 *  occurrence can be composed to prove the marker status is NOT a substitute
	 *  for execution disposition. Defaults to the refusal disposition. */
	executionDisposition?: string
}): Promise<Record<string, unknown> | undefined> {
	const Adapter = await loadAdapter()
	const adapter = new Adapter()
	const started = adapter.translate({
		type: "tool-started",
		toolCall: { toolName: options.toolName, toolCallId: options.toolCallId, input: inputFor(options.toolName) },
	}) as AgentEvent[]
	const finished = adapter.translate({
		type: "tool-finished",
		toolCall: {
			toolCallId: options.toolCallId,
			toolName: options.toolName,
			metadata: { executionDisposition: options.executionDisposition ?? "rejected_before_execution" },
		},
		message: { role: "tool", content: [options.resultPart] },
	}) as AgentEvent[]
	const state = new MessageTranslatorState()
	let row: Record<string, unknown> | undefined
	for (const event of [...started, ...finished]) {
		for (const message of translate(state, event)) {
			if ((message as { say?: string }).say === "command") {
				row = message as unknown as Record<string, unknown>
			}
		}
	}
	return row
}

describe("ACT-CLINEMM-ALM-05-C10 (W2f / R:Q15) / genuine host gate -> adapter -> translator -> renderer row", () => {
	for (const toolName of ["run_commands", "execute_command"] as const) {
		it(`${toolName}: a genuine pre-dispatch host policy refusal composes into the exact rendered row`, async () => {
			const result = await drive({ toolName, mode: "host_deny" })
			// The executor NEVER started.
			expect(result.execute).not.toHaveBeenCalled()
			expect(result.approvalCalls).toBeGreaterThanOrEqual(1)
			// The runtime's OWN scoped lifecycle stamp for this refused occurrence.
			expect(result.runtimeDisposition).toBe("rejected_before_execution")
			const row = result.row
			expect(row).toBeDefined()
			// The TRUSTED marker (never inferred from the text).
			expect(row?.policyRefused).toBe(true)
			// Lifecycle + execution disposition are conserved on the row.
			expect(row?.commandCompleted).toBe(true)
			expect(row?.commandExecutionDisposition).toBe("rejected_before_execution")
			expect(String(row?.text)).toContain(REFUSED_LABEL_TEXT)
			// Neutral refuse guidance, never the operator-directed imperative.
			expect(String(row?.text)).toContain("This operation was not executed.")
			expect(String(row?.text)).not.toContain("Clarify with user")
			// No extra approval CARD was minted by the translator for the refusal.
			expect(result.approvalAsks).toBe(0)
			// BIND to the shared artifact the REAL renderer witness renders
			// (timestamp normalization explicitly limited to `ts`).
			const artifact = toolName === "run_commands" ? runCommandsRefusedRow : executeCommandRefusedRow
			expect({ ...row, ts: 1 }).toEqual(artifact)

			observed.refusedToolNames.push(toolName)
			observed.commandCompleted.add(String(row?.commandCompleted))
			observed.dispositions.add(String(row?.commandExecutionDisposition))
			observed.approvalAsks += result.approvalAsks
			observed.noStartDetail.add(String(String(row?.text).includes("not executed")))
		})
	}

	it("operator decline: the incumbent operator-rejection rendering is PRESERVED and no marker is minted", async () => {
		const result = await drive({ toolName: "run_commands", mode: "operator_decline" })
		expect(result.execute).not.toHaveBeenCalled()
		expect(result.runtimeDisposition).toBe("rejected_before_execution")
		// A genuine operator decline mints NO typed carrier at the adapter.
		expect(result.endPolicyRefusalPresent).toBe(false)
		// The incumbent operator-rejection rendering is preserved verbatim.
		expect(String(result.endError)).toContain("rejected by the user and not executed.")
		expect(String(result.endError)).toContain("Clarify with user before proceeding.")
		expect(String(result.endError)).not.toContain(REFUSED_LABEL_TEXT)
		// NO translated message carries the trusted marker.
		expect(result.markerMessages).toBe(0)
		const row = result.row
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBeUndefined()
		expect(String(row?.text)).not.toContain(REFUSED_LABEL_TEXT)
		observed.operatorDeclineMarker = result.markerMessages === 0 ? "absent" : "present"
	})

	it("tool failure: an executed tool that threw mints NO marker and keeps its own disposition", async () => {
		const result = await drive({ toolName: "run_commands", mode: "autoapprove_failure" })
		expect(result.execute).toHaveBeenCalledTimes(1)
		const row = result.row
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBeUndefined()
		expect(String(row?.text)).toContain("executor exploded")
		expect(row?.commandExecutionDisposition).toBe("executed")
		observed.toolFailureMarker = row?.policyRefused === undefined ? "absent" : "present"
	})

	it("absent marker: a plain successful tool-result carries no marker", async () => {
		const row = await composeForged({
			toolName: "run_commands",
			toolCallId: "call-absent-marker",
			resultPart: { type: "tool-result", isError: false, output: "ok" },
		})
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBeUndefined()
		observed.absentMarker = row?.policyRefused === undefined ? "absent" : "present"
	})

	it("forged TEXT: an executed tool printing the exact valid carrier shape is NOT promoted", async () => {
		for (const toolName of ["run_commands", "execute_command"] as const) {
			const row = await composeForged({
				toolName,
				toolCallId: `call-forged-text-${toolName}`,
				resultPart: { type: "tool-result", isError: true, output: JSON.stringify(TYPED_REFUSAL) },
			})
			expect(row).toBeDefined()
			expect(row?.policyRefused).toBeUndefined()
			observed.forgedTextMarker = row?.policyRefused === undefined ? "absent" : "present"
		}
	})

	it("forged ENVELOPE: a shape-valid but untrusted carrier on the result part is strictly rejected", async () => {
		const untrusted = [
			{ ...TYPED_REFUSAL, executed: true },
			{ ...TYPED_REFUSAL, executed: "false" },
			{ ...TYPED_REFUSAL, reason: "user_rejected" },
			{ ...TYPED_REFUSAL, reason: "invented_reason" },
			{ ...TYPED_REFUSAL, recovery: "ask_user" },
		]
		for (let index = 0; index < untrusted.length; index += 1) {
			const row = await composeForged({
				toolName: "run_commands",
				toolCallId: `call-forged-envelope-${index}`,
				resultPart: { type: "tool-result", isError: true, output: "denied", policyRefusal: untrusted[index] },
			})
			expect(row).toBeDefined()
			expect(row?.policyRefused).toBeUndefined()
			observed.forgedEnvelopeMarker = row?.policyRefused === undefined ? "absent" : "present"
		}
	})

	it("background/non-terminal: a started backgrounded command carries NO refusal status", async () => {
		// C12/W3d: the marker status must NOT be a substitute for execution
		// disposition. A STARTED, still-running backgrounded occurrence is neither
		// a refusal nor terminal, so no trusted marker and no "Policy refused"
		// label may be minted, and the lifecycle must stay truthful.
		const row = await composeForged({
			toolName: "run_commands",
			toolCallId: "call-background-nonterminal",
			resultPart: {
				type: "tool-result",
				isError: false,
				output: JSON.stringify({ status: "running", jobId: "cmd_q15_backgrounded" }),
			},
			executionDisposition: "backgrounded",
		})
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBeUndefined()
		expect(String(row?.text)).not.toContain(REFUSED_LABEL_TEXT)
		expect(row?.commandCompleted).toBe(false)
		expect(row?.commandExecutionDisposition).toBe("backgrounded")
		observed.backgroundMarker = row?.policyRefused === undefined ? "absent" : "present"
	})

	it("joins the R:Q15 observation from the ACTUAL observed values", () => {
		expect(observed.refusedToolNames).toEqual(["run_commands", "execute_command"])
		expect([...observed.commandCompleted]).toEqual(["true"])
		expect([...observed.dispositions]).toEqual(["rejected_before_execution"])
		expect([...observed.noStartDetail]).toEqual(["true"])
		expect(observed.operatorDeclineMarker).toBe("absent")
		expect(observed.toolFailureMarker).toBe("absent")
		expect(observed.absentMarker).toBe("absent")
		expect(observed.forgedTextMarker).toBe("absent")
		expect(observed.forgedEnvelopeMarker).toBe("absent")
		expect(observed.backgroundMarker).toBe("absent")
		emitAlm05Observation({
			arm: "R",
			key: "Q15",
			facts: {
				policyRefused: "true",
				toolNames: observed.refusedToolNames.join(","),
				commandCompleted: [...observed.commandCompleted].join("|"),
				executionDisposition: [...observed.dispositions].join("|"),
				approvalAsks: String(observed.approvalAsks),
				operatorDeclineMarker: observed.operatorDeclineMarker,
				toolFailureMarker: observed.toolFailureMarker,
				absentMarker: observed.absentMarker,
				forgedTextMarker: observed.forgedTextMarker,
				forgedEnvelopeMarker: observed.forgedEnvelopeMarker,
			},
			metadata: { witness: "alm05c10.w2f.q15-refusal-renderer.witness.test.ts" },
		})
	})
})
