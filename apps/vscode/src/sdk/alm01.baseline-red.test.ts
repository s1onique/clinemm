/**
 * ACT-CLINEMM-ALM-01 (W1) — REAL EXECUTABLE BASELINE RED.
 *
 * This is the friction baseline the consent mode must eventually be measured
 * against. It asserts the INCUMBENT behavior only (nothing about learning is
 * asserted here, and no learning path exists yet), through the REAL governing
 * seam:
 *
 *   buildPathAuthorityEvidence -> getCommandHostAuthorization
 *     -> resolveSessionHostAuthorization(..., "all")   [Enforce on ALL]
 *     -> trusted parser helper -> evaluateCommandToolApprovalWithPlan
 *     -> SdkInteractionCoordinator.handleRequestToolApproval
 *
 * SYNTHETIC_INERT: no command is spawned; the fixture workspace is a temp dir
 * holding only inert text files. No forged approval event, no widened policy
 * input, no historical command string reproduced.
 */

import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import {
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
	isCommandTool,
	isToolAutoApproved,
} from "./sdk-tool-policies"
import { resolveEffectiveAutoApproval, resolveSessionHostAuthorization } from "./session-auto-approval"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const SESSION = "session-alm01-red"
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
let inertWorkspace: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	inertWorkspace = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/alm01-red-")))
	writeFileSync(join(inertWorkspace, "alpha.txt"), "alpha\n", "utf8")
	writeFileSync(join(inertWorkspace, "beta.txt"), "beta\n", "utf8")
})

afterAll(() => {
	try {
		rmSync(inertWorkspace, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

/** The REAL governing seam under the ordinary Enforce task-ALL authority. */
async function taskAllEvaluation(commands: string[]) {
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [inertWorkspace],
		cwd: inertWorkspace,
		command: commands,
	})
	const base = getCommandHostAuthorization("run_commands", DEFAULT_AUTO_APPROVAL_SETTINGS, undefined, {
		workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
		cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
		pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
	})
	const hostAuthorization = resolveSessionHostAuthorization(base, "all") ?? base
	const parserResult = await parserHelper.invoke(commands)
	const result = evaluateCommandToolApprovalWithPlan(commands, hostAuthorization, {
		parserResult: parserResult as never,
	})
	return { hostAuthorization, result }
}

interface RedObservation {
	publications: number
	approved: boolean
	reason: string | null
}

async function observeRoute(request: ToolApprovalRequest): Promise<RedObservation> {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: vi.fn(),
		shouldAutoApproveTool: (candidate: ToolApprovalRequest): boolean => {
			if (isCommandTool(candidate.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(DEFAULT_AUTO_APPROVAL_SETTINGS, "all")
			return isToolAutoApproved(candidate.toolName, effective, undefined, "all")
		},
		evaluateCommandToolApproval: async () => {
			const command = (request.input as { command?: string }).command ?? ""
			const { hostAuthorization, result } = await taskAllEvaluation([command])
			return { ...result, hostAuthorization }
		},
	})

	const approvalPromise = coordinator.handleRequestToolApproval(request)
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
	}
}

const composedRequest = (command: string, toolCallId: string): ToolApprovalRequest => ({
	agentId: "agent-alm01",
	conversationId: "conversation-alm01",
	iteration: 1,
	toolCallId,
	toolName: "run_commands",
	input: { command, requires_approval: false },
	policy: { autoApprove: false },
})

describe("ALM-01 W1 — REAL baseline RED: discretionary ASK friction under ordinary Enforce task-ALL", () => {
	it("an inert in-workspace opaque composition is a genuine DISCRETIONARY ASK, never auto-approved", async () => {
		// An INERT, in-workspace, prerequisite-shaped compound: `cd` into the
		// operator-granted workspace, then a composed read/verify pipeline. No
		// new access, no external resource, no credential, nothing destructive.
		//
		// NOTE (recorded finding): the plainer `cat A && cat B` form does NOT
		// produce an ASK — each member matches a step-2 safe rule, so the
		// aggregate is ALLOW and the mode-ALL opaque gate is never reached. The
		// `cd ... && ... | ...` shape has no whole-command safe-rule match, so
		// it falls through step 2 into the conservative mode-ALL opaque gate.
		const command = `cd ${inertWorkspace} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

		const { result } = await taskAllEvaluation([command])

		// The canonical verdict under mode ALL is the conservative AA-02-C2 ASK:
		// the composition is not auto-approved and the operator is interrupted.
		expect(result.decision?.kind).toBe("ask")
		expect(result.decision?.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(result.approved).toBe(false)

		// Through the REAL coordinator the command is never dispatched, and the
		// operator IS interrupted: at least one approval card is published for
		// this inert, in-workspace, independently authorized compound. That
		// published card is the friction this ACT exists to measure.
		const observation = await observeRoute(composedRequest(command, "tc_alm01_red_1"))
		expect(observation.approved).toBe(false)
		expect(observation.publications).toBeGreaterThanOrEqual(1)
	})
})
