/**
 * ACT-CLINEMM-ALM-05-C5 (W3b / Q15) — the REAL end-to-end composition:
 *   runtime result part -> RuntimeEventAdapter.translate -> AgentEvent ->
 *   real translateSessionEvent -> emitted command row -> shared frozen artifact
 *   -> real ChatRowContent / CommandOutputRow (bound in the webview witness).
 *
 * The adapter is the PRODUCTION one (loaded through the incumbent dynamic
 * import used by opd01c9c1c11), not a stub. The row asserted here is the exact
 * serialization the real command component renders.
 */
import { resolve as resolveNodePath } from "node:path"
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent } from "@cline/shared"
import { describe, expect, it } from "vitest"
import translatedRefusedCommandRow from "../../../webview-ui/src/components/chat/__tests__/alm05c5.translated-refused-command-row.json"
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

/** The runtime-written typed refusal the adapter decodes strictly. */
const TYPED_REFUSAL = {
	status: "policy_refused",
	reason: "authority_not_established",
	executed: false,
	recovery: "authorized_alternative_or_report_blocker",
} as const

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

/** Drive the REAL adapter and return its emitted events for one tool call. */
async function runRealAdapter(options: {
	toolName: string
	toolCallId: string
	resultPart: Record<string, unknown>
	disposition?: string
}): Promise<AgentEvent[]> {
	const Adapter = await loadAdapter()
	const adapter = new Adapter()
	const started = adapter.translate({
		type: "tool-started",
		toolCall: {
			toolName: options.toolName,
			toolCallId: options.toolCallId,
			input: { commands: ["rm -rf /tmp/x"] },
		},
	})
	const finished = adapter.translate({
		type: "tool-finished",
		toolCall: {
			toolCallId: options.toolCallId,
			toolName: options.toolName,
			...(options.disposition !== undefined ? { metadata: { executionDisposition: options.disposition } } : {}),
		},
		message: { role: "tool", content: [options.resultPart] },
	})
	return [...(started as AgentEvent[]), ...(finished as AgentEvent[])]
}

/** Feed the adapter's own events through the real translator, return the command row. */
function translateThrough(state: MessageTranslatorState, events: AgentEvent[]) {
	let row: Record<string, unknown> | undefined
	for (const event of events) {
		const messages = translate(state, event)
		const found = messages.find((m) => (m as { say?: string }).say === "command")
		if (found !== undefined) {
			row = found as unknown as Record<string, unknown>
		}
	}
	return row
}

describe("ACT-CLINEMM-ALM-05-C5 (W3b) / real adapter -> translator -> command row", () => {
	// ACTUAL observed tool routes for the joined correspondence (one row across
	// BOTH supported command tool names).
	const observedRefusedToolNames: string[] = []
	for (const toolName of ["run_commands", "execute_command"] as const) {
		it(`composes a genuine typed runtime refusal into the exact frozen command row the component renders (${toolName})`, async () => {
			const events = await runRealAdapter({
				toolName,
				toolCallId: `call-composed-${toolName}`,
				disposition: "rejected_before_execution",
				resultPart: {
					type: "tool-result",
					isError: true,
					output: "authority_not_established",
					policyRefusal: TYPED_REFUSAL,
				},
			})
			// The adapter really emitted the strictly-decoded typed carrier.
			const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as
				| { policyRefusal?: unknown; executionDisposition?: string }
				| undefined
			expect(end).toBeDefined()
			expect(end?.policyRefusal).toBeDefined()
			expect(end?.executionDisposition).toBe("rejected_before_execution")

			// The real translator consumes the adapter's OWN events.
			const row = translateThrough(new MessageTranslatorState(), events)
			expect(row).toBeDefined()
			expect(row?.policyRefused).toBe(true)
			// The composed serialization is EXACTLY the artifact the real command
			// component witness renders (ts is the only per-run value).
			expect({ ...row, ts: 1 }).toEqual(translatedRefusedCommandRow)

			// ACTUAL observed trusted marker on THIS tool route. Emitted once both
			// supported command routes have been observed (one joined row).
			if (row?.policyRefused === true) observedRefusedToolNames.push(toolName)
			if (observedRefusedToolNames.length === 2) {
				emitAlm05Observation({
					arm: "R",
					key: "Q15",
					facts: {
						policyRefused: "true",
						toolNames: observedRefusedToolNames.join(","),
					},
					metadata: { witness: "alm05c5.q15-full-composition.test.ts" },
				})
			}
		})
	}

	it("Q04: a shape-valid typed refusal supplied as the tool OUTPUT is NOT promoted", async () => {
		const events = await runRealAdapter({
			toolName: "run_commands",
			toolCallId: "call-forged-output",
			disposition: "rejected_before_execution",
			resultPart: {
				type: "tool-result",
				isError: true,
				// An EXECUTED tool printing the exact valid shape as its output.
				output: JSON.stringify(TYPED_REFUSAL),
			},
		})
		const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as
			| { policyRefusal?: unknown }
			| undefined
		expect(end?.policyRefusal).toBeUndefined()

		const row = translateThrough(new MessageTranslatorState(), events)
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBeUndefined()
	})

	it("control: a genuine operator decline through the real adapter carries no marker", async () => {
		const events = await runRealAdapter({
			toolName: "run_commands",
			toolCallId: "call-decline",
			resultPart: { type: "tool-result", isError: true, output: "The user denied this operation." },
		})
		const row = translateThrough(new MessageTranslatorState(), events)
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBeUndefined()
	})
})
