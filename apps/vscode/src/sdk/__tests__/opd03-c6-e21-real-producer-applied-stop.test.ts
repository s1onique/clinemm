/**
 * ACT-CLINEMM-OPD-03-C6 / E21 amended — the REAL RUNTIME PRODUCER hop.
 *
 * Amended E21 requires the applied-stop fact to be an ACTUAL runtime-produced
 * fact, not a record supplied by the test. The predecessor witness
 * (`opd03-c6-e21-producer-adapter-translator.test.ts`) closed the
 * adapter -> translator hops but CONSTRUCTED the record as input, and the C5
 * discriminator only checked source strings. This witness closes the missing
 * hop by EXECUTING the real `AgentRuntime`:
 *
 *   1. a real `AgentRuntime` is driven to a committed controlled-stop
 *      terminal, so `result.appliedStop` is assigned by the runtime's own
 *      commit boundary (never handed in by this file);
 *   2. the REAL `RuntimeEventAdapter` translates that very result and must
 *      place the produced record on the SAME terminal `done` event;
 *   3. the REAL message translator consumes that event and slots the fact
 *      keyed to the same occurrence.
 *
 * The runtime is NOT mocked: only the model transport is scripted (a
 * substitution of the LLM, not of any authority under test).
 */
import { resolve as resolveNodePath } from "node:path"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"

const RUNTIME_SOURCE = resolveNodePath(__dirname, "../../../../../sdk/packages/agents/src/agent-runtime.ts")
const ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)

interface RuntimeLike {
	run(input: unknown): Promise<Record<string, unknown>>
	abort(reason?: unknown, origin?: string, stopAuthority?: string): void
}
interface AdapterLike {
	translate(event: unknown): unknown[]
}
interface Mods {
	Runtime: new (config: Record<string, unknown>) => RuntimeLike
	Adapter: new () => AdapterLike
}
let mods: Mods | undefined

async function loadMods(): Promise<Mods> {
	if (mods === undefined) {
		const runtimeModule = (await import(/* @vite-ignore */ RUNTIME_SOURCE)) as {
			AgentRuntime: new (config: Record<string, unknown>) => RuntimeLike
		}
		const adapterModule = (await import(/* @vite-ignore */ ADAPTER_SOURCE)) as {
			RuntimeEventAdapter: new () => AdapterLike
		}
		mods = {
			Runtime: runtimeModule.AgentRuntime,
			Adapter: adapterModule.RuntimeEventAdapter,
		}
	}
	return mods
}

function telemetryMock(): Record<string, unknown> {
	return {
		telemetry: {
			capture: vi.fn(),
			captureRequired: vi.fn(),
			setDistinctId: vi.fn(),
			setMetadata: vi.fn(),
			updateMetadata: vi.fn(),
			setCommonProperties: vi.fn(),
			updateCommonProperties: vi.fn(),
			isEnabled: () => true,
			recordCounter: vi.fn(),
			recordHistogram: vi.fn(),
			recordGauge: vi.fn(),
			flush: vi.fn(async () => undefined),
			dispose: vi.fn(async () => undefined),
		},
	}
}

const SESSION_ID = "session-opd03-c6-real-producer"

describe("ACT-CLINEMM-OPD-03-C6 / E21 — REAL producer -> adapter -> translator", () => {
	it("the runtime itself commits result.appliedStop and that produced fact reaches the translator slot", async () => {
		const { Runtime, Adapter } = await loadMods()

		let runtime: RuntimeLike | undefined
		const model = {
			async stream() {
				return (async function* () {
					// A partial delivery is emitted, then the run is stopped at the
					// runtime's own controlled-stop boundary — the RUNTIME, not this
					// test, commits the terminal disposition.
					yield { type: "text-delta", text: "partial delivery D2" }
					runtime?.abort("completion_hold_dead_end", "runtime_controlled_stop", "completion_gate")
					yield { type: "finish", reason: "stop" }
				})()
			},
		}

		runtime = new Runtime({
			sessionId: SESSION_ID,
			agentId: "agent-opd03-c6-real-producer",
			conversationId: "conv-opd03-c6-real-producer",
			model,
			tools: [],
			...telemetryMock(),
		})

		const result = await runtime.run("reproduce the applied completion dead end")

		const produced = result.appliedStop as Record<string, unknown> | undefined
		// eslint-disable-next-line no-console
		console.log(
			"E21_REAL_PRODUCER " +
				JSON.stringify({
					status: result.status,
					runId: result.runId,
					record: produced,
				}),
		)

		// (1) the RUNTIME committed the applied-stop fact at its own boundary.
		// These are the fields the runtime's commit boundary actually builds:
		// schemaVersion, runId, terminalStatus, applicationOutcome, abortOrigin.
		// `stopReason`/`stopAuthority` are carried ONLY when a runtime-hook stop
		// recorded a `pendingAppliedStop`; the public abort API supplies the
		// ORIGIN, not a hook stop reason, so no reason is fabricated here.
		expect(produced).toBeDefined()
		expect(produced?.schemaVersion).toBe(1)
		expect(produced?.applicationOutcome).toBe("applied")
		expect(produced?.abortOrigin).toBe("runtime_controlled_stop")
		expect(produced?.terminalStatus).toBe("aborted")
		expect(produced?.runId).toBe(result.runId)

		// (2) the REAL adapter carries THAT produced record on the SAME done event.
		const adapter = new Adapter()
		const events = adapter.translate({
			type: "run-finished",
			result,
		}) as Array<Record<string, unknown>>
		const done = events.find((e) => e.type === "done")
		expect(done).toBeDefined()
		const carried = done?.appliedStop as Record<string, unknown> | undefined
		expect(carried).toBeDefined()
		// The fact that travels is the fact the runtime produced — same occurrence,
		// same applied outcome, same origin. Nothing is re-derived on the way.
		expect(carried?.runId).toBe(result.runId)
		expect(carried?.applicationOutcome).toBe("applied")
		expect(carried?.abortOrigin).toBe("runtime_controlled_stop")
		expect(JSON.stringify(carried)).toBe(JSON.stringify(produced))

		// (3) the REAL translator slots that same fact, keyed to the occurrence.
		const state = new MessageTranslatorState(new MessageIdMinter())
		translateSessionEvent(
			{
				type: "agent_event",
				payload: { sessionId: SESSION_ID, event: done },
			} as never,
			state,
		)
		// eslint-disable-next-line no-console
		console.log(
			"E21_REAL_PRODUCER_SLOT " +
				JSON.stringify({
					fact: state.turnAppliedStopRecord() !== undefined,
					runId: state.turnAppliedStopRecord()?.runId,
				}),
		)
		expect(state.turnAppliedStopRecord()).toBeDefined()
		expect(state.turnAppliedStopRecord()?.runId).toBe(result.runId)
		expect(state.turnAppliedStopRecord()?.applicationOutcome).toBe("applied")
	})
})
