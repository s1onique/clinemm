/**
 * ACT-CLINEMM-ALM-05-C6 (W2b / Q13) — the HELD-AWAIT stale refusal at the REAL
 * interaction/receiving seam, plus the conserved fresh OFF occurrence (Q11).
 *
 * Seam: `SdkInteractionCoordinator.handleRequestToolApproval` — the same
 * production receiving seam the incumbent ALM-03-C4 A2/A3 discriminators use
 * (alm03c4.w1.transitions.test.ts), with a controlled `onToolApprovalAsk`
 * barrier. No sleep-based chronology; the barrier is released explicitly so
 * the Learn -> OFF transition is CAUSALLY ordered before the guard re-reads
 * the authority owner.
 *
 * Observed counters (each the REAL one, not a surrogate):
 *  - executor starts: this seam never reaches an executor; the refusal is
 *    `approved:false` with the typed non-interactive reason;
 *  - approval CARDS: `type === "ask"` rows actually appended to the task's
 *    message list (0 for every stale/selected-Learn refusal);
 *  - pending approval identity: `capturePendingApprovalRequestId()` (undefined
 *    after a non-interactive refusal).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (no OS process, no
 * live model call).
 */
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({ Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() } }))

const SESSION = "session-alm05c6-q13"

function deferred<T = void>() {
	let resolve!: (v: T) => void
	const promise = new Promise<T>((r) => {
		resolve = r
	})
	return { promise, resolve }
}

function buildHarness(initialSelected: boolean, opts?: { previewGate?: Promise<void> }) {
	let selected = initialSelected
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		isLearnSelected: () => selected,
		onToolApprovalAsk: opts?.previewGate
			? async () => {
					await opts.previewGate
				}
			: undefined,
	})
	const cards = () => task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask").length
	const pendingId = () => coordinator.capturePendingApprovalRequestId()
	const request = (toolCallId: string) => ({
		agentId: "agent-alm05c6-q13",
		conversationId: "conv-alm05c6-q13",
		iteration: 1,
		toolCallId,
		toolName: "read_files",
		input: { files: [{ path: "README.md" }] },
		policy: { autoApprove: false },
	})
	return {
		coordinator,
		cards,
		pendingId,
		setSelected: (value: boolean) => {
			selected = value
		},
		request,
	}
}

async function waitFor(pred: () => boolean, tries = 80) {
	for (let i = 0; i < tries && !pred(); i += 1) await new Promise((r) => setTimeout(r, 5))
}

describe("ACT-CLINEMM-ALM-05-C6 (W2b) / Q13 held-await stale refusal", () => {
	it("selected Learn NON-COMMAND occurrence refuses NON-INTERACTIVELY at the entry closure: zero cards, zero pending", async () => {
		const h = buildHarness(true)
		const result = await h.coordinator.handleRequestToolApproval(h.request("tc_q13_noncommand") as never)
		expect(result.approved).toBe(false)
		expect(result.reason).toBe("learn_selected_route_unsupported_no_card")
		expect(h.cards()).toBe(0)
		expect(h.pendingId()).toBeUndefined()
	})

	it("OFF entry held at the real preview await, then selection becomes Learn: stale refusal, NO card, NO pending; a fresh OFF occurrence is conserved (Q11)", async () => {
		const gate = deferred<void>()
		const h = buildHarness(false, { previewGate: gate.promise })
		let settled = false
		let approved: boolean | undefined
		let reason: string | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_q13_held") as never).then((result) => {
			settled = true
			approved = result.approved
			reason = result.reason
		})
		// The request reaches the REAL awaited preview gate (causal barrier).
		for (let i = 0; i < 40; i += 1) await Promise.resolve()
		expect(settled).toBe(false)
		expect(h.cards()).toBe(0)

		// The Learn selection changes WHILE the decision is held.
		h.setSelected(true)
		gate.resolve()
		await waitFor(() => settled)

		// The post-await revalidation refuses: no card, no pending approval.
		expect(settled).toBe(true)
		expect(approved).toBe(false)
		expect(reason).toBe("learn_selected_route_unsupported_no_card")
		expect(h.cards()).toBe(0)
		expect(h.pendingId()).toBeUndefined()

		// Q11: a GENUINE NEW occurrence under the fresh OFF state is conserved —
		// an ordinary discretionary ASK publishes a real card.
		h.setSelected(false)
		let settledFresh = false
		void h.coordinator.handleRequestToolApproval(h.request("tc_q13_fresh") as never).then(() => {
			settledFresh = true
		})
		await waitFor(() => h.cards() === 1)
		expect(h.cards()).toBe(1)
		expect(settledFresh).toBe(false)
	})

	it("a FOREIGN / stale pending identity cannot settle or grant a current pending approval", async () => {
		const h = buildHarness(false)
		let settled = false
		let approved: boolean | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_foreign") as never).then((result) => {
			settled = true
			approved = result.approved
		})
		await waitFor(() => h.cards() === 1)
		const pendingId = h.pendingId()
		expect(pendingId).toBeDefined()

		// A settlement carrying a STALE/FOREIGN identity must be a no-op: the
		// live pending occurrence stays pending and nothing is granted.
		const handled = h.coordinator.resolvePendingToolApproval("", "yesButtonClicked", undefined, undefined, "stale-id")
		expect(handled).toBe(true)
		expect(h.pendingId()).toBe(pendingId)
		expect(settled).toBe(false)
		expect(approved).toBeUndefined()
	})
})
