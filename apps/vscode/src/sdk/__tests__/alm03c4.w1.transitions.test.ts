/**
 * ACT-CLINEMM-ALM-03-C4 (W1.A) — transition discriminators A1–A5.
 *
 * Deterministic, bounded witnesses at the REAL activation / publication /
 * receiving seams (SdkInteractionCoordinator.handleRequestToolApproval and
 * resolvePendingToolApproval), using controlled promises/barriers (no
 * sleep-based chronology). No operator click in A1–A4.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture; NO OS
 * process, NO live model call).
 */
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({ Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() } }))

const SESSION = "session-alm03c4-w1"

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
	const asks = () => task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask").length
	const pendingId = () => coordinator.capturePendingApprovalRequestId()
	const request = (toolCallId: string) => ({
		agentId: "agent",
		conversationId: "conv",
		iteration: 1,
		toolCallId,
		toolName: "read_files",
		input: { files: [{ path: "README.md" }] },
		policy: { autoApprove: false },
	})
	return {
		coordinator,
		tasks: asks,
		pendingId,
		setSelected: (value: boolean) => {
			selected = value
		},
		// Simulates the production Learn-activation route (SdkController calls
		// the same public method on activation).
		activateLearn: () => {
			selected = true
			coordinator.settlePendingToolApprovalForLearnActivation()
		},
		request,
	}
}

async function waitFor(pred: () => boolean, tries = 60) {
	for (let i = 0; i < tries && !pred(); i += 1) await new Promise((r) => setTimeout(r, 5))
}

describe("ALM-03-C4 W1.A — transition discriminators A1–A5", () => {
	it("A1: OFF pending + activate Learn (no click) settles stale occurrence as typed refusal, no active pending", async () => {
		const h = buildHarness(false)
		let settled = false
		let approved: boolean | undefined
		let reason: string | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_a1") as never).then((result) => {
			settled = true
			approved = result.approved
			reason = result.reason
		})
		await waitFor(() => h.tasks() === 1)
		expect(h.tasks()).toBe(1)
		expect(h.pendingId()).toBeDefined()
		// Replace the pending refusal without any click.
		h.activateLearn()
		await waitFor(() => settled)
		expect(settled).toBe(true)
		expect(approved).toBe(false)
		expect(reason).toBe("learn_selected_pending_superseded")
		expect(h.pendingId()).toBeUndefined()
		expect(h.tasks()).toBe(1)
	})

	it("A2: OFF manual preview held at await; activate Learn; release => no new card, stale refusal", async () => {
		const gate = deferred<void>()
		const h = buildHarness(false, { previewGate: gate.promise })
		let settled = false
		let approved: boolean | undefined
		let reason: string | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_a2") as never).then((result) => {
			settled = true
			approved = result.approved
			reason = result.reason
		})
		// Let the request reach the await on the preview gate.
		for (let i = 0; i < 20; i += 1) await Promise.resolve()
		expect(h.tasks()).toBe(0)
		h.setSelected(true)
		gate.resolve()
		await waitFor(() => settled)
		expect(settled).toBe(true)
		expect(approved).toBe(false)
		expect(reason).toBe("learn_selected_route_unsupported_no_card")
		expect(h.tasks()).toBe(0)
		expect(h.pendingId()).toBeUndefined()
	})

	it("A3: selected Learn held at real await; turn OFF before release => stale refusal, never ordinary ASK; new OFF may ask", async () => {
		const gate = deferred<void>()
		const h = buildHarness(true, { previewGate: gate.promise })
		let settled = false
		let approved: boolean | undefined
		let reason: string | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_a3") as never).then((result) => {
			settled = true
			approved = result.approved
			reason = result.reason
		})
		for (let i = 0; i < 20; i += 1) await Promise.resolve()
		h.setSelected(false)
		gate.resolve()
		await waitFor(() => settled)
		expect(settled).toBe(true)
		expect(approved).toBe(false)
		expect(reason).toBe("learn_selected_route_unsupported_no_card")
		expect(h.tasks()).toBe(0)
		// a NEW genuine OFF occurrence may ask
		let settled2 = false
		void h.coordinator.handleRequestToolApproval(h.request("tc_a3_new") as never).then(() => {
			settled2 = true
		})
		await waitFor(() => h.tasks() === 1)
		expect(h.tasks()).toBe(1)
		expect(settled2).toBe(false)
	})

	it("A4: stale acknowledgment with wrong identity refused as no-op; pending untouched", async () => {
		const h = buildHarness(false)
		let settled = false
		let approved: boolean | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_a4") as never).then((result) => {
			settled = true
			approved = result.approved
		})
		await waitFor(() => h.tasks() === 1)
		const pendingId = h.pendingId()
		expect(pendingId).toBeDefined()
		h.setSelected(true)
		h.setSelected(false)
		const handled = h.coordinator.resolvePendingToolApproval("", "yesButtonClicked", undefined, undefined, "stale-id")
		expect(handled).toBe(true)
		expect(h.pendingId()).toBe(pendingId)
		expect(settled).toBe(false)
		expect(approved).toBeUndefined()
	})

	it("A5: stable OFF approve/decline intact; selected/unknown refusal zero cards", async () => {
		const h = buildHarness(false)
		const p = h.coordinator.handleRequestToolApproval(h.request("tc_a5_ok") as never)
		await waitFor(() => h.tasks() === 1)
		const id = h.pendingId()
		h.coordinator.resolvePendingToolApproval("", "yesButtonClicked", undefined, undefined, id)
		expect((await p).approved).toBe(true)

		const h2 = buildHarness(false)
		const p2 = h2.coordinator.handleRequestToolApproval(h2.request("tc_a5_no") as never)
		await waitFor(() => h2.tasks() === 1)
		const id2 = h2.pendingId()
		h2.coordinator.resolvePendingToolApproval("", "noButtonClicked", undefined, undefined, id2)
		expect((await p2).approved).toBe(false)

		const h3 = buildHarness(true)
		const res3 = await h3.coordinator.handleRequestToolApproval(h3.request("tc_a5_sel") as never)
		expect(res3.approved).toBe(false)
		expect(res3.reason).toBe("learn_selected_route_unsupported_no_card")
		expect(h3.tasks()).toBe(0)
	})
})
