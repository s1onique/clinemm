/**
 * ACT-CLINEMM-OPD-03-C6 / E21 amended — the PRODUCER -> ADAPTER -> TRANSLATOR
 * link of the applied-stop fact, EXECUTED on the real production components.
 *
 * The amended-E21 condition requires the conservation to be established on the
 * actual producer->adapter->translator->accepted-owner path. This witness
 * closes the first two hops EXECUTABLY (previously established by source
 * inspection only):
 *   - the REAL `RuntimeEventAdapter` translates a finished-run result that
 *     carries the committed `appliedStop` record and must place that record on
 *     the SAME terminal `done` event it emits (and must NOT invent one when
 *     the result has none);
 *   - the REAL message translator consumes that emitted `done` event and must
 *     put the fact in the turn-scoped slot, keyed to the same occurrence.
 */
import { resolve as resolveNodePath } from "node:path"
import type { AgentAppliedStopRecord } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"

const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
interface RuntimeEventAdapterLike {
	translate(event: unknown): unknown[]
}
let adapterCtor: (new () => RuntimeEventAdapterLike) | undefined
async function loadAdapter(): Promise<new () => RuntimeEventAdapterLike> {
	if (adapterCtor === undefined) {
		const module = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
			RuntimeEventAdapter: new () => RuntimeEventAdapterLike
		}
		adapterCtor = module.RuntimeEventAdapter
	}
	return adapterCtor
}

const OCCURRENCE = "run-opd03-c6-adapter-accepted-owner"
const SESSION_ID = "session-opd03-c6-adapter"

function committed(): AgentAppliedStopRecord {
	return {
		schemaVersion: 1,
		runId: OCCURRENCE,
		terminalStatus: "aborted",
		applicationOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	} as AgentAppliedStopRecord
}

function finishedResult(appliedStop?: AgentAppliedStopRecord) {
	return {
		type: "run-finished",
		result: {
			status: "aborted",
			outputText: "partial delivery D2",
			iterations: 3,
			usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
			runId: OCCURRENCE,
			...(appliedStop !== undefined ? { appliedStop } : {}),
		},
	}
}

describe("ACT-CLINEMM-OPD-03-C6 / E21 — real producer result -> real adapter -> real translator", () => {
	it("the adapter places the committed applied-stop record on the SAME terminal done event and the real translator slots it", async () => {
		const Adapter = await loadAdapter()
		const adapter = new Adapter()

		const events = adapter.translate(finishedResult(committed())) as Array<Record<string, unknown>>
		const done = events.find((e) => e.type === "done")
		console.log("E21_ADAPTER_DONE " + JSON.stringify({ done: done !== undefined, hasFact: done?.appliedStop !== undefined }))

		expect(done).toBeDefined()
		// The fact travels on the SAME terminal event (not a later carrier).
		expect(done?.runId).toBe(OCCURRENCE)
		expect(done?.appliedStop).toBeDefined()
		expect((done?.appliedStop as AgentAppliedStopRecord).runId).toBe(OCCURRENCE)
		expect((done?.appliedStop as AgentAppliedStopRecord).applicationOutcome).toBe("applied")
		expect((done?.appliedStop as AgentAppliedStopRecord).stopReason).toBe("completion_hold_dead_end")

		// The REAL translator consumes that emitted event and slots the fact.
		const state = new MessageTranslatorState(new MessageIdMinter())
		translateSessionEvent({ type: "agent_event", payload: { sessionId: SESSION_ID, event: done } } as never, state)
		console.log("E21_TRANSLATOR_SLOT " + JSON.stringify({ fact: state.turnAppliedStopRecord() !== undefined }))
		expect(state.wasTurnInterrupted()).toBe(true)
		expect(state.turnInterruptedOccurrence()).toBe(OCCURRENCE)
		expect(state.turnAppliedStopRecord()).toBeDefined()
		expect(state.turnAppliedStopRecord()?.runId).toBe(OCCURRENCE)
	})

	it("the adapter does NOT invent an applied-stop record when the result carries none", async () => {
		const Adapter = await loadAdapter()
		const adapter = new Adapter()
		const events = adapter.translate(finishedResult()) as Array<Record<string, unknown>>
		const done = events.find((e) => e.type === "done")
		expect(done).toBeDefined()
		expect(done?.appliedStop).toBeUndefined()

		const state = new MessageTranslatorState(new MessageIdMinter())
		translateSessionEvent({ type: "agent_event", payload: { sessionId: SESSION_ID, event: done } } as never, state)
		// No fact in, no fact out - and never a fabricated one (I10/I11).
		expect(state.turnAppliedStopRecord()).toBeUndefined()
	})
})
