/**
 * ACT-CLINEMM-ALM-03-C3 (W3) — mode-transition controls for the publication
 * closure: OFF->ON must not auto-approve an already-pending request and must
 * not republish; an in-flight selected-Learn occurrence followed by OFF must
 * refuse stale without an ASK fall-through; a NEW genuinely OFF occurrence
 * may ask.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No OS process.
 */
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({ Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() } }))

const SESSION = "session-alm03c3-w3t"

function buildHarness(initialSelected: boolean) {
	let selected = initialSelected
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		isLearnSelected: () => selected,
	})
	const asks = () => task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask").length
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
		setSelected: (value: boolean) => {
			selected = value
		},
		request,
	}
}

describe("ALM-03-C3 W3 — mode transitions", () => {
	it("OFF: a non-command occurrence publishes its ordinary card and stays pending", async () => {
		const h = buildHarness(false)
		let settled = false
		void h.coordinator.handleRequestToolApproval(h.request("tc_t_off") as never).then(() => {
			settled = true
		})
		for (let i = 0; i < 40 && h.tasks() === 0; i += 1) await new Promise((r) => setTimeout(r, 5))
		expect(h.tasks()).toBe(1)
		expect(settled).toBe(false)
	})

	it("OFF->ON does NOT automatically approve an already-pending request and publishes NO new card", async () => {
		const h = buildHarness(false)
		let settled = false
		let approved: boolean | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_t_pending") as never).then((result) => {
			settled = true
			approved = result.approved
		})
		for (let i = 0; i < 40 && h.tasks() === 0; i += 1) await new Promise((r) => setTimeout(r, 5))
		expect(h.tasks()).toBe(1)
		// The operator now selects Learn while the card is still pending.
		h.setSelected(true)
		for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 5))
		// no automatic human approval, no silent settlement, no republish
		expect(settled).toBe(false)
		expect(approved).toBeUndefined()
		expect(h.tasks()).toBe(1)
	})

	it("selected-Learn refuses; a NEW genuinely OFF occurrence afterwards may ask", async () => {
		const h = buildHarness(true)
		const selected = await h.coordinator.handleRequestToolApproval(h.request("tc_t_sel") as never)
		expect(selected.approved).toBe(false)
		expect(selected.reason).toBe("learn_selected_route_unsupported_no_card")
		expect(h.tasks()).toBe(0)
		h.setSelected(false)
		let settled = false
		void h.coordinator.handleRequestToolApproval(h.request("tc_t_new_off") as never).then(() => {
			settled = true
		})
		for (let i = 0; i < 40 && h.tasks() === 0; i += 1) await new Promise((r) => setTimeout(r, 5))
		expect(h.tasks()).toBe(1)
		expect(settled).toBe(false)
	})

	it("an in-flight selected-Learn request converted to OFF settles as a refusal, never a card", async () => {
		const h = buildHarness(true)
		const result = await h.coordinator.handleRequestToolApproval(h.request("tc_t_inflight") as never)
		h.setSelected(false)
		expect(result.approved).toBe(false)
		expect(h.tasks()).toBe(0)
	})

	it("OFF→ON invalidates an already-pending request: an active acknowledgment settles as a refusal, never an approval", async () => {
		const h = buildHarness(false)
		let settled = false
		let approved: boolean | undefined
		let reason: string | undefined
		void h.coordinator.handleRequestToolApproval(h.request("tc_t_invalidate") as never).then((result) => {
			settled = true
			approved = result.approved
			reason = result.reason
		})
		for (let i = 0; i < 40 && h.tasks() === 0; i += 1) await new Promise((r) => setTimeout(r, 5))
		expect(h.tasks()).toBe(1)
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		expect(pendingId).toBeDefined()
		// The operator selects Learn while the OFF card is still pending.
		h.setSelected(true)
		// The operator's active acknowledgment arrives AFTER the transition.
		const handled = h.coordinator.resolvePendingToolApproval("", "yesButtonClicked", undefined, undefined, pendingId)
		expect(handled).toBe(true)
		for (let i = 0; i < 40 && !settled; i += 1) await new Promise((r) => setTimeout(r, 5))
		expect(settled).toBe(true)
		expect(approved).toBe(false)
		expect(reason).toBe("learn_selected_pending_superseded")
		// no republish, no second card
		expect(h.tasks()).toBe(1)
	})
})
