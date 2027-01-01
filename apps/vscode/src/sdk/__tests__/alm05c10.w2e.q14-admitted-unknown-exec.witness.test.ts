/**
 * ACT-CLINEMM-ALM-05-C10 — W2e (R:Q14) DISCRIMINATING WITNESS.
 *
 * R:Q14 — a GENUINELY ADMITTED typed host policy refusal carrying UNKNOWN
 * execution knowledge through the real envelope/receiving seam, with NO
 * conversion of unknown/partial/started into not-executed.
 *
 * The D:Q14 row (`Q14_admitted_unknown_exec`) is the admitted refusal whose
 * dispatch knowledge is UNKNOWN: admission facts hold, `executedClaimsNoStart`
 * is false and `dispatch` is not `NotStarted`, so the model-facing projection
 * reports `executedKnown == "unknown"` — never `"not_executed"`.
 *
 * Everything below is observed through REAL production code:
 *   - a real `AgentRuntime` whose host policy DENY carries a CLOSED-vocabulary
 *     reason (`authority_not_established`) mints the typed carrier itself
 *     (`createPolicyRefusal`) — nothing here constructs or mutates a carrier;
 *   - the real `RuntimeEventAdapter` decodes it STRICTLY (`decodePolicyRefusal`)
 *     onto the `content_end` envelope;
 *   - the real `translateSessionEvent` projects the row.
 *
 * Discriminators:
 *   A. the admitted carrier projects the trusted `policyRefused: true` marker
 *      AND the runtime's own scoped no-start stamp for THAT refused occurrence;
 *   B. an envelope that carries NO dispatch stamp (a producer that pre-dates
 *      the field — the adapter explicitly treats absence as opaque) keeps the
 *      trusted marker while `commandExecutionDisposition` stays ABSENT: the
 *      unknown execution knowledge is NOT converted into "not executed";
 *   C. SEPARATE NEGATIVE (never this positive): an unknown host-DENY reason
 *      mints NO typed carrier;
 *   D. the closed carrier shape is exact and a forged `executed` flag is
 *      refused by the strict decoder (no forged `executed:false`).
 */
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { decodePolicyRefusal } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { emitAlm05Observation } from "./alm05.observations.emitter"

/** A member of the closed authoritative refusal-reason vocabulary. */
const ADMITTED_REASON = "authority_not_established"
/** Free text that is NOT a member of the closed vocabulary. */
const UNKNOWN_REASON = "something_else_entirely"

const ADAPTER_PATH = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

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

interface ContentEnd {
	policyRefusal?: { status?: string; reason?: string; executed?: unknown; recovery?: string }
	executionDisposition?: string
}

interface CommandRow {
	policyRefused?: unknown
	commandExecutionDisposition?: unknown
}

/** Drive ONE real approval-gated `run_commands` occurrence denied by host policy. */
async function runHostPolicyDeny(reason: string) {
	const execute = vi.fn(async () => ({ ok: true }))
	const emitted: Array<Record<string, unknown>> = []
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId: "call_w2e_q14",
				toolName: "run_commands",
				inputText: JSON.stringify({ commands: ["echo inert"] }),
			},
			{ type: "finish", reason: "tool-calls" },
		],
		() => [
			{ type: "text-delta", text: "handled" },
			{ type: "finish", reason: "stop" },
		],
	])
	const runtime = new AgentRuntime({
		sessionId: "session-alm05c10-w2e",
		agentId: "agent-alm05c10-w2e",
		conversationId: "conv-alm05c10-w2e",
		model,
		tools: [
			{
				name: "run_commands",
				description: "Run commands",
				inputSchema: { type: "object" },
				execute,
			} as unknown as AgentTool,
		],
		toolPolicies: { run_commands: { enabled: true, autoApprove: false } },
		// The host's OWN deny decision, with the reason in the authoritative slot.
		requestToolApproval: vi.fn(async () => ({
			approved: false,
			reason,
			decision: { kind: "deny", reason, source: "host_policy" },
		})) as never,
	})
	const unsubscribe = runtime.subscribe((event: unknown) => {
		emitted.push(event as Record<string, unknown>)
	})
	await runtime.run("run the command")
	unsubscribe()
	const finished = emitted.find((e) => e.type === "tool-finished") as
		| { toolCall?: Record<string, unknown>; message?: unknown }
		| undefined
	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_PATH)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): unknown[] }
	}
	return { execute, finished, adapter: new adapterModule.RuntimeEventAdapter() }
}

/** Project the adapter's own events through the REAL translator; return the command row. */
function projectCommandRow(events: AgentEvent[]): CommandRow | undefined {
	const state = new MessageTranslatorState()
	let row: CommandRow | undefined
	for (const event of events) {
		const messages = translate(state, event)
		const found = messages.find((m) => (m as { say?: string }).say === "command")
		if (found !== undefined) row = found as unknown as CommandRow
	}
	return row
}

describe("ALM-05 C10 W2e — R:Q14 admitted typed refusal carrying unknown execution knowledge", () => {
	it("keeps the trusted marker while a missing dispatch stamp is never converted into not-executed", async () => {
		// ---- A. the admitted typed refusal, through the real STAMPED envelope --
		const admitted = await runHostPolicyDeny(ADMITTED_REASON)
		expect(admitted.execute).not.toHaveBeenCalled()
		const stampedEvents = admitted.adapter.translate(admitted.finished) as AgentEvent[]
		const stampedEnd = stampedEvents.find((e) => (e as { type: string }).type === "content_end") as unknown as
			| ContentEnd
			| undefined
		// Admission is the STRICT decode of the runtime-written carrier itself.
		const decoded = decodePolicyRefusal(stampedEnd?.policyRefusal)
		expect(decoded).toEqual({
			status: "policy_refused",
			reason: ADMITTED_REASON,
			executed: false,
			recovery: "authorized_alternative_or_report_blocker",
		})
		const stampedRow = projectCommandRow(stampedEvents)
		expect(stampedRow?.policyRefused).toBe(true)
		// the runtime's OWN scoped no-start stamp for this refused occurrence
		expect(stampedRow?.commandExecutionDisposition).toBe("rejected_before_execution")

		// ---- B. the SAME admitted carrier with UNKNOWN execution knowledge ----
		// A producer that pre-dates the dispatch field: the envelope carries the
		// typed refusal but NO dispatch stamp. The adapter treats absence as
		// opaque (it never defaults to either value) and the translator must not
		// convert the unknown into a not-executed claim.
		const unstampedFinished = {
			...(admitted.finished as Record<string, unknown>),
			toolCall: {
				...((admitted.finished as { toolCall?: Record<string, unknown> }).toolCall ?? {}),
				metadata: undefined,
			},
		}
		const unstampedEvents = admitted.adapter.translate(unstampedFinished) as AgentEvent[]
		const unstampedEnd = unstampedEvents.find((e) => (e as { type: string }).type === "content_end") as unknown as
			| ContentEnd
			| undefined
		// the carrier is still the admitted one …
		expect(decodePolicyRefusal(unstampedEnd?.policyRefusal)).toEqual(decoded)
		// … and the envelope carries NO dispatch knowledge.
		expect(unstampedEnd?.executionDisposition).toBeUndefined()
		const unstampedRow = projectCommandRow(unstampedEvents)
		// the trusted classification is conserved …
		expect(unstampedRow?.policyRefused).toBe(true)
		// … and the unknown dispatch knowledge is NOT converted into not-executed.
		expect(unstampedRow?.commandExecutionDisposition).toBeUndefined()

		// ---- observed facts (never manifest expectations) ---------------------
		emitAlm05Observation({
			arm: "R",
			key: "Q14",
			facts: {
				admittedRefusal: "typed_policy_refusal",
				refusalReason: String(decoded?.reason),
				carrierExecuted: String(decoded?.executed),
				stampedOccurrenceDisposition: String(stampedRow?.commandExecutionDisposition),
				dispatchKnowledge:
					unstampedEnd?.executionDisposition === undefined ? "unknown" : String(unstampedEnd?.executionDisposition),
				executionDisposition:
					unstampedRow?.commandExecutionDisposition === undefined
						? "absent"
						: String(unstampedRow?.commandExecutionDisposition),
				policyRefused: String(unstampedRow?.policyRefused),
			},
			metadata: { witness: "alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts" },
		})
	})

	it("SEPARATE NEGATIVE: an unknown host-DENY reason mints no typed carrier", async () => {
		const negative = await runHostPolicyDeny(UNKNOWN_REASON)
		expect(negative.execute).not.toHaveBeenCalled()
		const events = negative.adapter.translate(negative.finished) as AgentEvent[]
		const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as ContentEnd | undefined
		// Fail-closed: the unknown reason is NOT promoted to a trusted refusal …
		expect(end?.policyRefusal).toBeUndefined()
		const row = projectCommandRow(events)
		expect(row?.policyRefused).toBeUndefined()
		// … and the occurrence still keeps its truthful runtime disposition.
		expect(row?.commandExecutionDisposition).toBe("rejected_before_execution")
	})

	it("NO FORGED CARRIER: the closed shape is exact and a forged executed flag is refused", async () => {
		const admitted = await runHostPolicyDeny(ADMITTED_REASON)
		const events = admitted.adapter.translate(admitted.finished) as AgentEvent[]
		const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as ContentEnd | undefined
		const carrier = end?.policyRefusal as Record<string, unknown>
		// exactly the closed four fields the runtime wrote — nothing added
		expect(Object.keys(carrier).sort()).toEqual(["executed", "reason", "recovery", "status"])
		expect(carrier.executed).toBe(false)
		// a forged executed flag (or a string "false") is NOT a trusted refusal
		expect(decodePolicyRefusal({ ...carrier, executed: true })).toBeUndefined()
		expect(decodePolicyRefusal({ ...carrier, executed: "false" })).toBeUndefined()
		expect(decodePolicyRefusal({ ...carrier, reason: UNKNOWN_REASON })).toBeUndefined()
	})
})
