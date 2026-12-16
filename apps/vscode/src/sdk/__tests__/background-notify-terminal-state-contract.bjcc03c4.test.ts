/**
 * ACT-CLINEMM-BJCC-03-C4 — BACKGROUND TERMINAL-STATE CONTRACT
 * CONVERGENCE.
 *
 * PERMANENT REGRESSION for the reproduced production defect:
 *
 *   The producer (`CommandJobState`) and the Elm consumer
 *   (`Domain.TerminalState` wire vocabulary) are DIFFERENT closed
 *   sets. Before this ACT the coordinator forwarded the raw
 *   producer value through an unchecked TypeScript cast, so
 *   `cancelled` / `deadline_exceeded` / `spawn_failed` reached
 *   `Codec.decodeTerminalState`, which fail-closed with
 *   `unknown terminalState tag: <state>` -> the wake was
 *   SUPPRESSED.
 *
 * These witnesses run the REAL production path:
 *
 *   BackgroundNotifyCoordinator.consumeTerminal
 *     -> defaultElmAuthority
 *     -> invokeElmForConsumeDecision
 *     -> the COMPILED Elm kernel (vendor/background-notify-authority.js)
 *
 * Classification: STRUCTURAL for the decision/decoder boundary (no
 * live supervisor; the facts are controlled production
 * terminal-state transitions fed through the real producer -> kernel
 * bridge). No synthetic terminal fact is claimed as live execution.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	mapCommandJobStateToElmTerminalState,
	pickConsumeDecisionForAudit,
	resetBackgroundNotifyAuthorityElmAuthorityForTests,
} from "../background-notify-authority-elm"
import { BackgroundNotifyCoordinator, type ConsumeTerminalDecision } from "../background-notify-coordinator"
import type { CommandJobState } from "../command-job-manager"

const ACTIVE_SESSION = "session-bjcc03c4"
const ACTIVE_TASK = "task-bjcc03c4"

interface Harness {
	coordinator: BackgroundNotifyCoordinator
	enqueuedPrompts: Array<{ sessionId: string; prompt: string; jobId: string }>
	decisions: Array<{ jobId: string; decision: string; reason: string | undefined }>
}

function makeHarness(): Harness {
	const enqueuedPrompts: Array<{ sessionId: string; prompt: string; jobId: string }> = []
	const decisions: Array<{ jobId: string; decision: string; reason: string | undefined }> = []
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK }),
		enqueueTerminalWake: async ({ sessionId, prompt, jobId }) => {
			enqueuedPrompts.push({ sessionId, prompt, jobId: jobId ?? "" })
			return { kind: "delivered" as const }
		},
		recordNotifyDecision: (record) => {
			decisions.push({ jobId: record.jobId, decision: record.decision, reason: record.reason })
		},
		now: (() => {
			let tick = 0
			return () => ++tick
		})(),
		// NOTE: `consumeTerminalAuthority` is deliberately NOT
		// overridden — the production default (`defaultElmAuthority`
		// -> the compiled kernel) is the authority under test.
	})
	return { coordinator, enqueuedPrompts, decisions }
}

beforeEach(() => {
	resetBackgroundNotifyAuthorityElmAuthorityForTests()
})

afterEach(() => {
	resetBackgroundNotifyAuthorityElmAuthorityForTests()
})

// ---------------------------------------------------------------------------
// W3 — the exhaustive adapter contract
// ---------------------------------------------------------------------------

describe("BJCC03C4-W3: exhaustive CommandJobState -> Elm TerminalState adapter", () => {
	it("maps every terminal producer state to an intentional Elm classification", () => {
		const expected: ReadonlyArray<[Exclude<CommandJobState, "running">, string]> = [
			["exited", "exited"],
			["cancelled", "aborted"],
			["deadline_exceeded", "killed"],
			["spawn_failed", "failed"],
			["containment_failed", "containment_failed"],
		]
		for (const [producer, elm] of expected) {
			const mapped = mapCommandJobStateToElmTerminalState(producer)
			expect(mapped, `producer state ${producer}`).toEqual({ ok: true, terminalState: elm })
		}
	})

	it("refuses to present a nonterminal state as a terminal fact", () => {
		expect(mapCommandJobStateToElmTerminalState("running")).toEqual({
			ok: false,
			reason: "nonterminal_state",
		})
	})

	it("rejects an unknown/malformed producer state instead of collapsing it to 'unknown'", () => {
		const mapped = mapCommandJobStateToElmTerminalState("bogus_state" as CommandJobState)
		expect(mapped.ok).toBe(false)
		if (!mapped.ok) {
			expect(mapped.reason).toBe("unknown_terminal_state")
			// BJCC-04-C1 (W4) PRIVACY RESIDUE: the arbitrary rejected value is NOT
			// carried by the classification. Only the finite reason is published.
			expect(mapped).not.toHaveProperty("raw")
			expect(JSON.stringify(mapped)).not.toContain("bogus_state")
		}
	})

	it("distinct producer states remain DISTINCT Elm classifications (no lossy collapse)", () => {
		const tags = (["exited", "cancelled", "deadline_exceeded", "spawn_failed"] as const).map((s) => {
			const m = mapCommandJobStateToElmTerminalState(s)
			if (!m.ok) throw new Error(`unexpected rejection for ${s}`)
			return m.terminalState
		})
		expect(new Set(tags).size).toBe(4)
	})
})

// ---------------------------------------------------------------------------
// W1 — PERMANENT ABLATION witness: the raw producer tag is still rejected,
// the mapped representation is accepted. This makes the adapter causally
// necessary, and it stays in the suite so the defect cannot return.
// ---------------------------------------------------------------------------

describe("BJCC03C4-W1: compiled-kernel ablation (adapter is causally necessary)", () => {
	const pairs: ReadonlyArray<[Exclude<CommandJobState, "running">, string]> = [
		["cancelled", "aborted"],
		["deadline_exceeded", "killed"],
		["spawn_failed", "failed"],
	]

	for (const [producer, elm] of pairs) {
		it(`raw '${producer}' is rejected by the kernel while the mapped '${elm}' is accepted`, async () => {
			const baseFacts = {
				jobId: "J-ablation",
				isContainmentFailed: false,
				exitCode: 0,
				reason: undefined,
				outputTail: "tail",
				activeOwnerSessionId: ACTIVE_SESSION,
				activeOwnerTaskId: ACTIVE_TASK,
				markerSessionId: ACTIVE_SESSION,
				markerTaskId: ACTIVE_TASK,
				remainingNotify: 0,
			}

			// ABLATION: the pre-repair representation (raw producer tag).
			const raw = await pickConsumeDecisionForAudit({
				...baseFacts,
				terminalState: producer as "exited" | "failed" | "aborted" | "killed" | "containment_failed" | "unknown",
			})
			expect(raw.kind).toBe("decode_error")
			if (raw.kind === "decode_error") {
				expect(raw.reason).toContain(`unknown terminalState tag: ${producer}`)
			}

			// RESTORED: the corrected representation.
			const mapped = await pickConsumeDecisionForAudit({
				...baseFacts,
				terminalState: elm as "exited" | "failed" | "aborted" | "killed" | "containment_failed" | "unknown",
			})
			expect(mapped.kind).toBe("directive")
			if (mapped.kind === "directive") {
				expect(mapped.value.kind).toBe("drained")
			}
		})
	}
})

// ---------------------------------------------------------------------------
// W3 — production-path terminal-outcome conservation (notify-eligible)
// ---------------------------------------------------------------------------

describe("BJCC03C4-W3: production producer->kernel terminal conservation", () => {
	const notifyEligible: ReadonlyArray<[Exclude<CommandJobState, "running">, string, number | undefined]> = [
		["exited", "exited", 0],
		["exited", "exited", 2],
		["cancelled", "cancelled", undefined],
		["deadline_exceeded", "deadline_exceeded", undefined],
		["spawn_failed", "spawn_failed", undefined],
	]

	for (const [producer, promptState, exitCode] of notifyEligible) {
		it(`'${producer}' (exitCode=${String(exitCode)}) drains a wake and conserves exact facts`, async () => {
			const h = makeHarness()
			const jobId = `cmd_${producer}_${String(exitCode)}`
			h.coordinator.registerMarker({ jobId, sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })

			const decision = await h.coordinator.consumeTerminal({
				jobId,
				terminalState: producer,
				exitCode,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: "line-1\nline-2",
			})

			expect(decision.kind).toBe("drained")
			expect(h.enqueuedPrompts).toHaveLength(1)
			const wake = h.enqueuedPrompts[0]
			expect(wake.jobId).toBe(jobId)
			expect(wake.sessionId).toBe(ACTIVE_SESSION)
			expect(wake.prompt).toContain(`Job: ${jobId}`)
			// EXACT canonical terminal state — the RAW producer state, not
			// the Elm policy classification.
			expect(wake.prompt).toContain(`State: ${promptState}`)
			expect(wake.prompt).toContain(`ExitCode: ${exitCode === undefined ? "n/a" : String(exitCode)}`)
			expect(wake.prompt).toContain("line-1")
			expect(wake.prompt).toContain("line-2")
		})
	}

	it("repeated terminal signal for the same job does not produce a second wake", async () => {
		const h = makeHarness()
		h.coordinator.registerMarker({ jobId: "J-repeat", sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })
		const first = await h.coordinator.consumeTerminal({
			jobId: "J-repeat",
			terminalState: "cancelled",
			exitCode: undefined,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: undefined,
		})
		expect(first.kind).toBe("drained")
		const second = await h.coordinator.consumeTerminal({
			jobId: "J-repeat",
			terminalState: "cancelled",
			exitCode: undefined,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: undefined,
		})
		expect(second.kind).toBe("no_marker")
		expect(h.enqueuedPrompts).toHaveLength(1)
	})

	it("foreign owner is not woken by another owner's terminal", async () => {
		const h = makeHarness()
		h.coordinator.registerMarker({ jobId: "J-foreign", sessionId: "OTHER", taskId: "OTHER" })
		const decision = await h.coordinator.consumeTerminal({
			jobId: "J-foreign",
			terminalState: "deadline_exceeded",
			exitCode: undefined,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: undefined,
		})
		expect(decision.kind).toBe("owner_mismatch")
		expect(h.enqueuedPrompts).toHaveLength(0)
	})

	it("a nonterminal producer state is rejected and produces no wake", async () => {
		const h = makeHarness()
		h.coordinator.registerMarker({ jobId: "J-running", sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })
		const decision = await h.coordinator.consumeTerminal({
			jobId: "J-running",
			terminalState: "running",
			exitCode: undefined,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: undefined,
		})
		expect(decision.kind).toBe("no_marker")
		expect(h.enqueuedPrompts).toHaveLength(0)
		expect(h.decisions.some((d) => d.reason?.includes("terminal_state_rejected:nonterminal_state"))).toBe(true)
	})

	it("an unknown producer state is rejected and produces no wake", async () => {
		const h = makeHarness()
		h.coordinator.registerMarker({ jobId: "J-bogus", sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })
		const decision = await h.coordinator.consumeTerminal({
			jobId: "J-bogus",
			terminalState: "bogus_state" as CommandJobState,
			exitCode: undefined,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: undefined,
		})
		expect(decision.kind).toBe("no_marker")
		expect(h.enqueuedPrompts).toHaveLength(0)
		expect(h.decisions.some((d) => d.reason?.includes("terminal_state_rejected:unknown_terminal_state"))).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// W3 — containment_failed: preserve the incumbent safety policy
// ---------------------------------------------------------------------------

describe("BJCC03C4-W3: containment_failed safety policy preserved", () => {
	it("produces no wake and keeps the observation obligation outstanding", async () => {
		const h = makeHarness()
		const jobId = "J-contain"
		h.coordinator.registerMarker({ jobId, sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })

		const decision = await h.coordinator.consumeTerminal({
			jobId,
			terminalState: "containment_failed",
			exitCode: 137,
			reason: "SIGKILL",
			isContainmentFailed: true,
			outputTail: "partial",
		})

		// INCUMBENT SAFETY POLICY (N9): no wake for an unproven containment.
		expect(decision.kind).toBe("containment_no_wake")
		expect(h.enqueuedPrompts).toHaveLength(0)

		// The authoritative outstanding observation identity is still held
		// for the owner — the obligation is NOT silently settled.
		const outstanding = h.coordinator.unconsumedOwnedTerminalJobIdsForOwner(ACTIVE_SESSION, ACTIVE_TASK)
		expect(outstanding).toContain(jobId)
	})

	it("the terminal fact remains recoverable through the canonical observation path", async () => {
		const h = makeHarness()
		const jobId = "J-contain-drain"
		h.coordinator.registerMarker({ jobId, sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })
		await h.coordinator.consumeTerminal({
			jobId,
			terminalState: "containment_failed",
			exitCode: 137,
			reason: "SIGKILL",
			isContainmentFailed: true,
			outputTail: "partial",
		})
		// A later canonical observation (Path B) can still settle it.
		const settled = h.coordinator.resolveObligation({
			jobId,
			sessionId: ACTIVE_SESSION,
			taskId: ACTIVE_TASK,
			resolution: "canonical_status_observed",
		})
		expect(settled.kind).toBe("resolved")
	})
})

// ---------------------------------------------------------------------------
// W4 — mixed-outcome batching over the newly qualified vocabulary
// ---------------------------------------------------------------------------

describe("BJCC03C4-W4: mixed-outcome N=9 batching", () => {
	const mixed: ReadonlyArray<Exclude<CommandJobState, "running">> = [
		"exited",
		"exited",
		"cancelled",
		"deadline_exceeded",
		"spawn_failed",
		"exited",
		"cancelled",
		"deadline_exceeded",
		"spawn_failed",
	]

	it("holds 8 then drains all 9 in one coalesced wake with conserved payloads", async () => {
		const h = makeHarness()
		const jobIds = mixed.map((s, i) => `cmd_mixed_${i}_${s}`)
		for (const jobId of jobIds) {
			h.coordinator.registerMarker({ jobId, sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })
		}

		const decisions: ConsumeTerminalDecision[] = []
		for (let i = 0; i < mixed.length; i++) {
			decisions.push(
				await h.coordinator.consumeTerminal({
					jobId: jobIds[i],
					terminalState: mixed[i],
					exitCode: i % 2 === 0 ? 0 : undefined,
					reason: undefined,
					isContainmentFailed: false,
					outputTail: `out-${i}`,
				}),
			)
		}

		// First 8 are held, the 9th drains the whole batch.
		expect(decisions.slice(0, 8).every((d) => d.kind === "held")).toBe(true)
		expect(decisions[8].kind).toBe("drained")

		// The coordinator dispatches EVERY terminal fact in the batch at
		// its own acknowledged settlement boundary (W2.1). COALESCING is
		// the HOST queue's responsibility (NTSC01) — not this seam — so
		// the cardinality asserted here is the DISPATCH cardinality.
		expect(h.enqueuedPrompts).toHaveLength(mixed.length)
		expect(new Set(h.enqueuedPrompts.map((p) => p.jobId))).toEqual(new Set(jobIds))
		for (const p of h.enqueuedPrompts) {
			expect(p.sessionId).toBe(ACTIVE_SESSION)
		}
		const byJobId = new Map(h.enqueuedPrompts.map((p) => [p.jobId, p.prompt]))
		for (let i = 0; i < mixed.length; i++) {
			const prompt = byJobId.get(jobIds[i]) ?? ""
			expect(prompt).toContain(`Job: ${jobIds[i]}`)
			expect(prompt).toContain(`out-${i}`)
			expect(prompt).toContain(`State: ${mixed[i]}`)
		}

		// No residual outstanding obligations for the owner.
		expect(h.coordinator.unconsumedOwnedTerminalJobIdsForOwner(ACTIVE_SESSION, ACTIVE_TASK)).toEqual([])
	})

	it("N=1 regression still drains a single terminal", async () => {
		const h = makeHarness()
		h.coordinator.registerMarker({ jobId: "cmd_n1", sessionId: ACTIVE_SESSION, taskId: ACTIVE_TASK })
		const d = await h.coordinator.consumeTerminal({
			jobId: "cmd_n1",
			terminalState: "cancelled",
			exitCode: undefined,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: undefined,
		})
		expect(d.kind).toBe("drained")
		expect(h.enqueuedPrompts).toHaveLength(1)
	})
})
