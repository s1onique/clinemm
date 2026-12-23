/**
 * ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01
 *
 * W2 — INDEPENDENT PRODUCTION OBSERVATION PROBE for the delivery-transition
 * correspondence. REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. NOT LIVE: no command
 * is spawned, no approval event is forged, no policy input widened.
 *
 * It drives the REAL `SdkInteractionCoordinator.handleRequestToolApproval`
 * route on the structured decision shapes (the same seam the parent AA-05-15
 * witness used) and emits one observed row per correspondence key to
 * `process.env.AA0515C1_OUT`. The oracle rows come from the compiled Dafny
 * model (`aa0515c1.correspondence-harness.dfy`); the independent comparator
 * (`w2/correspondence-compare.ts`) compares the two.
 */
import { writeFileSync } from "node:fs"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const SESSION = "session-aa0515c1"
const ANY_COMMAND = "cd /nonexistent-inert && printf inert"
const DENY_REASON = "hard deny"
const OPAQUE = "host_mode_all_opaque_authority_indeterminate"

interface CaseSpec {
	key: string
	approved: boolean
	kind: "allow" | "ask" | "deny"
	reason: string
	source: string
	mode: "all" | "manual" | "safe-only"
	refusalClasses?: ReadonlyArray<string>
}

function ask(key: string, mode: "all" | "manual" | "safe-only", classes?: ReadonlyArray<string>): CaseSpec {
	return {
		key,
		approved: false,
		kind: "ask",
		reason: "opaque composition indeterminate",
		source: OPAQUE,
		mode,
		...(classes === undefined ? {} : { refusalClasses: classes }),
	}
}

const CASES: CaseSpec[] = [
	ask("avoidable-leaf", "all", ["composition-leaf-refusal"]),
	ask("avoidable-cwd", "all", ["cwd-composition-ineligible"]),
	ask("avoidable-both", "all", ["composition-leaf-refusal", "cwd-composition-ineligible"]),
	ask("unbound-path", "all", ["path-authority-unbound"]),
	ask("indeterminate", "all", ["indeterminate-unknown"]),
	ask("mixed", "all", ["composition-leaf-refusal", "path-authority-unbound"]),
	ask("absent-class", "all"),
	ask("mode-manual", "manual", ["composition-leaf-refusal"]),
	ask("mode-safe-only", "safe-only", ["composition-leaf-refusal"]),
	{
		key: "source-manual",
		approved: false,
		kind: "ask",
		reason: "ordinary ask",
		source: "host_mode_manual",
		mode: "all",
		refusalClasses: ["composition-leaf-refusal"],
	},
	{
		key: "source-safe-only",
		approved: false,
		kind: "ask",
		reason: "ordinary ask",
		source: "host_mode_safe_only_fallthrough",
		mode: "all",
		refusalClasses: ["composition-leaf-refusal"],
	},
	{
		key: "allow-all",
		approved: true,
		kind: "allow",
		reason: "host_mode_all",
		source: "host_mode_all",
		mode: "all",
		refusalClasses: ["composition-leaf-refusal"],
	},
	{
		key: "deny-hard",
		approved: false,
		kind: "deny",
		reason: DENY_REASON,
		source: "execution_plan_invalid",
		mode: "all",
		refusalClasses: ["composition-leaf-refusal"],
	},
]

const OBSERVED: Array<Record<string, unknown>> = []
function emit(payload: Record<string, unknown>): void {
	OBSERVED.push(payload)
	const out = process.env.AA0515C1_OUT
	if (out) writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
}

const settings: AutoApprovalSettings = DEFAULT_AUTO_APPROVAL_SETTINGS

function composedRequest(key: string): ToolApprovalRequest {
	return {
		agentId: "agent-aa0515c1",
		conversationId: "conversation-aa0515c1",
		iteration: 1,
		toolCallId: `call-aa0515c1-${key}`,
		toolName: "run_commands",
		input: { command: ANY_COMMAND, requires_approval: false },
		policy: { autoApprove: false },
	}
}

/** Drive the REAL coordinator route and observe publications / terminal. */
async function observeRoute(spec: CaseSpec): Promise<{
	publications: number
	approved: boolean
	reason: string | null
	settledWithoutOperator: boolean
}> {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		shouldAutoApproveTool: () => false,
		evaluateCommandToolApproval: () => ({
			approved: spec.approved,
			decision: {
				kind: spec.kind,
				reason: spec.reason,
				source: spec.source,
				...(spec.refusalClasses === undefined ? {} : { refusalClasses: spec.refusalClasses }),
			},
			hostAuthorization: { mode: spec.mode } as never,
			mandatorySeatbeltExecution: false,
		}),
	})

	const approvalPromise = coordinator.handleRequestToolApproval(composedRequest(spec.key))
	const settledEarly = await Promise.race([
		approvalPromise.then(() => true),
		new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 80)),
	])
	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")
	if (!settledEarly && askRows.length > 0) {
		coordinator.resolvePendingToolApproval(
			undefined,
			"noButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
	}
	const terminal = settledEarly
		? await approvalPromise
		: await Promise.race([
				approvalPromise,
				new Promise<{ approved: boolean; reason?: string }>((resolve) =>
					setTimeout(() => resolve({ approved: false, reason: "unsettled-wait" }), 80),
				),
			])
	return {
		publications: askRows.length,
		approved: terminal.approved,
		reason: "reason" in terminal && typeof terminal.reason === "string" ? terminal.reason : null,
		settledWithoutOperator: settledEarly,
	}
}

describe("AA-05-15-C1 W2 — delivery-transition correspondence observations", () => {
	it("observes the real coordinator route for every correspondence key", async () => {
		for (const spec of CASES) {
			const route = await observeRoute(spec)
			const delivery = route.approved
				? "Allowed"
				: route.publications > 0
					? "CardPublished"
					: route.reason === DENY_REASON
						? "Denied"
						: "GuidanceOnly"
			emit({
				witness: "AA0515C1-delivery-observation",
				key: spec.key,
				delivery,
				publications: route.publications,
				approved: route.approved,
				settledWithoutOperator: route.settledWithoutOperator,
				settingsReadFiles: settings.actions.readFiles,
			})
			if (!spec.approved) expect(route.approved).toBe(false)
		}
		const rows = OBSERVED.filter((row) => row.witness === "AA0515C1-delivery-observation")
		expect(rows).toHaveLength(CASES.length)
	})
})
