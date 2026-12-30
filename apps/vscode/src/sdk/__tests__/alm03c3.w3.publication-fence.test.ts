/**
 * ACT-CLINEMM-ALM-03-C3 (W3) — publication closure under SELECTED Learn.
 *
 * Drives the REAL SdkInteractionCoordinator across every reachable
 * card-producing route (command, non-command read/editor/browser/MCP/legacy)
 * and measures whether an approval card is published. A selected-Learn
 * occurrence must never reach the card publisher, the pending resolver or the
 * approval-wait scheduler: it either EXECUTES within independently established
 * enforceable authority (command route) or refuses NON-INTERACTIVELY (typed).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No OS process.
 */
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION = "session-alm03c3-w3"

interface RouteObservation {
	readonly approved: boolean | undefined
	readonly reason: string | undefined
	readonly askMessages: number
	readonly totalMessages: number
}

function buildCoordinator(options: { learnSelected?: boolean | undefined; customAccessor?: () => unknown }): {
	run: (toolName: string, input: unknown, toolCallId: string) => Promise<RouteObservation>
} {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		...(options.customAccessor === undefined
			? options.learnSelected === undefined
				? {}
				: { isLearnSelected: () => options.learnSelected }
			: { isLearnSelected: options.customAccessor as unknown as () => boolean }),
	})
	return {
		run: async (toolName, input, toolCallId) => {
			const pending = coordinator.handleRequestToolApproval({
				agentId: "agent",
				conversationId: "conv",
				iteration: 1,
				toolCallId,
				toolName,
				input,
				policy: { autoApprove: false },
			} as never)
			let settled = false
			const tracked = pending.then((r) => {
				settled = true
				return r
			})
			// Give the coordinator the chance to publish a card, then ANSWER it so
			// the approval promise settles (a published card is the observable).
			for (let i = 0; i < 40 && !settled; i += 1) {
				await new Promise((resolve) => setTimeout(resolve, 5))
			}
			if (!settled) {
				coordinator.resolvePendingToolApproval(
					undefined,
					"yesButtonClicked",
					undefined,
					undefined,
					coordinator.capturePendingApprovalRequestId(),
				)
			}
			const result = await Promise.race([
				tracked,
				new Promise<never>((_, reject) => setTimeout(() => reject(new Error("approval_timeout")), 3000)),
			])
			const published = task.messageStateHandler.getClineMessages()
			return {
				approved: result?.approved,
				reason: result?.reason,
				askMessages: published.filter((m) => m.type === "ask").length,
				totalMessages: published.length,
			}
		},
	}
}

const NON_COMMAND_ROUTES: ReadonlyArray<readonly [string, unknown]> = [
	["read_files", { files: [{ path: "README.md" }] }],
	["apply_patch", { input: "*** Begin Patch\n*** End Patch" }],
	["fetch_web_content", { url: "https://example.invalid" }],
	["inspect_json", { operationId: "op", content: "{}", mode: "shape" }],
	["filesystem__read_file", { path: "README.md" }],
]

describe("ALM-03-C3 W3 — selected Learn NEVER publishes an approval card", () => {
	for (const [toolName, input] of NON_COMMAND_ROUTES) {
		it(`selected Learn: ${toolName} publishes ZERO cards and refuses non-interactively`, async () => {
			const seam = buildCoordinator({ learnSelected: true })
			const obs = await seam.run(toolName, input, `tc_w3_${toolName}`)
			expect(obs.askMessages).toBe(0)
			expect(obs.approved).toBe(false)
			expect(obs.reason).toBeTruthy()
		})

		it(`OFF control: ${toolName} keeps its ordinary route (no Learn fence)`, async () => {
			const seam = buildCoordinator({ learnSelected: false })
			const obs = await seam.run(toolName, input, `tc_w3_off_${toolName}`)
			// The Learn publication fence must NOT be the reason under conclusive OFF.
			expect(obs.reason).not.toBe("learn_selected_route_unsupported_no_card")
			expect(obs.reason).not.toBe("learn_selection_unknown")
		})
	}

	it("unknown selection refuses non-interactively with zero cards", async () => {
		const tri = buildCoordinator({ customAccessor: () => "yes" })
		const obs = await tri.run("read_files", { files: [{ path: "README.md" }] }, "tc_w3_unknown")
		expect(obs.askMessages).toBe(0)
		expect(obs.approved).toBe(false)
		expect(obs.reason).toBe("learn_selection_unknown")
	})

	it("a THROWING selection accessor is unknown, not OFF", async () => {
		const tri = buildCoordinator({
			customAccessor: () => {
				throw new Error("selection probe failed")
			},
		})
		const obs = await tri.run("read_files", { files: [{ path: "README.md" }] }, "tc_w3_throw")
		expect(obs.askMessages).toBe(0)
		expect(obs.reason).toBe("learn_selection_unknown")
	})
})
