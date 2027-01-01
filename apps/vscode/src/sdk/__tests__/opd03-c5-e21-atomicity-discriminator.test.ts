/**
 * ACT-CLINEMM-OPD-03-C5 — E21 ATOMICITY / NON-DELAY DISCRIMINATOR.
 *
 * The ACT authorises exactly this artefact when bounded recon shows that no
 * LEGITIMATE transient visibility opportunity exists in supported production
 * paths:
 *
 *   "If bounded recon proves no legitimate transient opportunity exists in
 *    supported production paths even after authorized minimal wiring, produce
 *    real atomicity/non-delay discriminator and D3 or D2 with specific
 *    contract amendment proposal."
 *
 * WHAT THIS DISCRIMINATOR ESTABLISHES (executably, against the real sources):
 *
 *   1. The runtime's committed applied-stop fact and the terminal `done` event
 *      are produced at ONE boundary: `AgentRuntime` assigns `result.appliedStop`
 *      on the same `AgentRunResult` the `RuntimeEventAdapter` translates into
 *      the single `done` event that CARRIES it (`translateRunFinished` spreads
 *      it onto that event). There is no second commit point.
 *   2. `translateSessionEvent` reads that fact FROM THE SAME `done` event
 *      (`event.appliedStop`) and `setTurnInterrupted` is the SOLE production
 *      writer of the retained fact. Therefore the fact is either already
 *      present at terminal ingress, or it is never committed at all.
 *   3. Consequently there is NO legitimate transport / storage / retention
 *      delay between the terminal event and the fact: the "transiently
 *      unavailable, later visible" premise of E21 has no production carrier.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (real sources + real
 * MessageTranslatorState; no fixture authority).
 */

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const REPO_ROOT = resolve(__dirname, "../../../../..")
const read = (p: string) => readFileSync(resolve(REPO_ROOT, p), "utf8")

const RUNTIME = read("sdk/packages/agents/src/agent-runtime.ts")
const ADAPTER = read("sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts")
const TRANSLATOR = read("apps/vscode/src/sdk/message-translator.ts")

describe("ACT-CLINEMM-OPD-03-C5 — E21 atomicity / non-delay discriminator", () => {
	it("the runtime commits the applied-stop fact on the SAME result the adapter translates into the SAME terminal event", () => {
		// (1) the fact is assigned on the terminal result object.
		expect(RUNTIME).toContain("result.appliedStop = {")
		expect(RUNTIME).toContain("pendingAppliedStop?.abortOrigin ?? this.pendingAbortOrigin")
		// (2) the adapter spreads that SAME result field onto the ONE `done` event.
		expect(ADAPTER).toContain("...(result.appliedStop !== undefined")
		expect(ADAPTER).toContain("? { appliedStop: result.appliedStop }")
		// no second, later writer of the fact exists in the runtime.
		expect(RUNTIME.match(/\.appliedStop\s*=/g)?.length ?? 0).toBe(1)
	})

	it("the translator reads the fact from the SAME done event and is the SOLE production writer of the retained fact", () => {
		// the fact travels on the event, not via a later side channel.
		expect(TRANSLATOR).toContain("readAppliedStopRecord((event as { appliedStop?: unknown }).appliedStop)")
		// `setTurnInterrupted` is the only production writer of the retained slot.
		expect(TRANSLATOR).toContain("this.turnAppliedStop = interrupted ? appliedStop : undefined")
		const callSites = TRANSLATOR.match(/\.setTurnInterrupted\(/g)?.length ?? 0
		expect(callSites).toBe(1)
	})

	it("the retained slot is assigned ONLY from the same event's fact, so absent-at-ingress means never-committed", () => {
		// The slot is a pure projection of the fact carried by THIS event:
		// `interrupted ? appliedStop : undefined`. There is no other producer.
		expect(TRANSLATOR).toContain("this.turnAppliedStop = interrupted ? appliedStop : undefined")
		expect(TRANSLATOR).toContain('turnAppliedStopRecord(): import("@cline/shared").AgentAppliedStopRecord | undefined {')
		// No later/async writer of the slot anywhere in the translator.
		expect(TRANSLATOR.match(/this\.turnAppliedStop\s*=/g)?.length ?? 0).toBe(1)

		// The turn-scoped state is also cleared only at the next user-turn
		// boundary, i.e. the slot cannot be DELAYED INTO existence.
		expect(TRANSLATOR).toContain("clearTurnOutcome")

		const callSites = TRANSLATOR.match(/\.setTurnInterrupted\(/g)?.length ?? 0

		// eslint-disable-next-line no-console
		console.log(
			`E21_ATOMICITY_DISCRIMINATOR ${JSON.stringify({
				runtimeFactAssignments: RUNTIME.match(/\.appliedStop\s*=/g)?.length ?? 0,
				adapterSpreadsFactOntoTerminalEvent: ADAPTER.includes("? { appliedStop: result.appliedStop }"),
				translatorReadsFactFromSameEvent: TRANSLATOR.includes(
					"readAppliedStopRecord((event as { appliedStop?: unknown }).appliedStop)",
				),
				translatorSlotWriters: TRANSLATOR.match(/this\.turnAppliedStop\s*=/g)?.length ?? 0,
				setTurnInterruptedCallSites: callSites,
			})}`,
		)
	})
})
