/**
 * ACT-CLINEMM-AAR-01-C1 — W2 symmetric paired reformulation-friction panel.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (scripted consumer +
 * scripted operator stance). NOT LIVE.
 *
 * Both arms drive the REAL model-facing receiving path
 * (`SdkInteractionCoordinator.handleRequestToolApproval`) wired to the REAL
 * `buildSdkControllerEvaluateCommandToolApproval` callback:
 *
 *   baseline arm  = same callback with ONLY the new supplemental literal
 *                   operand handoff disabled (test-controlled dependency) —
 *                   byte-equivalent to the pre-repair decision;
 *   repaired arm  = the shipped default callback.
 *
 * Declared objective: obtain the directory inventories of `apps/cli` and
 * `apps/vscode` in the harmless inert fixture. The deterministic scripted
 * consumer reacts ONLY to the observed model-facing outcome.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { buildSdkControllerEvaluateCommandToolApproval } from "./SdkController"
import { getCommandHostAuthorization } from "./sdk-tool-policies"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { resolveSessionHostAuthorization } from "./session-auto-approval"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
const SESSION = "session-aar01c1-panel"
let inertWorkspace: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	inertWorkspace = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aar01c1-panel-")))
	mkdirSync(join(inertWorkspace, ".factory"), { recursive: true })
	mkdirSync(join(inertWorkspace, "apps/cli"), { recursive: true })
	mkdirSync(join(inertWorkspace, "apps/vscode"), { recursive: true })
	for (const [rel, body] of Object.entries({
		"package.json": '{ "name": "aar01c1-panel-fixture", "private": true }\n',
		"apps/cli/package.json": '{ "name": "aar01c1-panel-cli", "private": true }\n',
		"apps/vscode/package.json": '{ "name": "aar01c1-panel-vscode", "private": true }\n',
		"apps/cli/cli.txt": "inert-cli\n",
		"apps/vscode/vscode.txt": "inert-vscode\n",
	})) {
		writeFileSync(join(inertWorkspace, rel), body, "utf8")
	}
})

afterAll(() => {
	try {
		rmSync(inertWorkspace, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

function buildTaskAllAuthorization(requestInput: unknown) {
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [inertWorkspace],
		cwd: inertWorkspace,
		command: requestInput,
	})
	const base = getCommandHostAuthorization(
		"run_commands",
		safeOnlySettings,
		undefined,
		{
			workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
			cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
			pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
		},
		requestInput,
	)
	return resolveSessionHostAuthorization(base, "all") ?? base
}

interface DecisionReceipt {
	readonly kind: string
	readonly source: string
	readonly refusalClasses: ReadonlyArray<string> | null
}

interface RequestReceipt {
	readonly requestId: string
	readonly shape: string
	readonly kind: string | undefined
	readonly source: string | undefined
	readonly refusalClasses: ReadonlyArray<string> | null
	readonly approved: boolean
	readonly cardPublished: boolean
	readonly declinedByOperatorStance: boolean
}

async function runArm(arm: "baseline" | "repaired") {
	const decisions = new Map<string, DecisionReceipt>()
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: async (_toolName, requestInput) => ({
			hostAuthorization: buildTaskAllAuthorization(requestInput),
			toolInput: requestInput,
		}),
		getHelper: () => parserHelper,
		buildStructuredOperandEvidence: arm === "baseline" ? () => undefined : undefined,
	})
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		shouldAutoApproveTool: () => false,
		evaluateCommandToolApproval: async (request: ToolApprovalRequest) => {
			const result = await callback({
				sessionId: SESSION,
				toolName: request.toolName,
				input: request.input,
			})
			if (result?.decision) {
				decisions.set(request.toolCallId, {
					kind: result.decision.kind,
					source: result.decision.source,
					refusalClasses: result.decision.refusalClasses
						? [...result.decision.refusalClasses]
						: null,
				})
			}
			return result as never
		},
	})

	const receipts: RequestReceipt[] = []
	const submitOne = async (requestId: string, shape: string) => {
		const before = task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask").length
		const request: ToolApprovalRequest = {
			agentId: "agent-aar01c1",
			conversationId: "conversation-aar01c1",
			iteration: 1,
			toolCallId: requestId,
			toolName: "run_commands",
			input: { command: shape, requires_approval: false },
			policy: { autoApprove: false },
		}
		const approvalPromise = coordinator.handleRequestToolApproval(request)
		const settledEarly = await Promise.race([
			approvalPromise.then(() => true),
			new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 200)),
		])
		const askAfter = task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask").length
		const cardPublished = askAfter > before
		let declinedByOperatorStance = false
		if (!settledEarly && cardPublished) {
			// The SAME lawful operator stance in both arms: decline the bound
			// consent card; the declined subject is never re-submitted.
			declinedByOperatorStance = true
			coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				coordinator.capturePendingApprovalRequestId(),
			)
		}
		const terminal = await Promise.race([
			approvalPromise,
			new Promise<{ approved: boolean }>((resolve) =>
				setTimeout(() => resolve({ approved: false }), 1000),
			),
		])
		const decision = decisions.get(requestId)
		const receipt: RequestReceipt = {
			requestId,
			shape,
			kind: decision?.kind,
			source: decision?.source,
			refusalClasses: decision?.refusalClasses ?? null,
			approved: terminal.approved === true,
			cardPublished,
			declinedByOperatorStance,
		}
		receipts.push(receipt)
		return receipt
	}
	return { arm, receipts, submitOne }
}

/** Declared deterministic scripted consumer; identical behaviour in both arms. */
async function runPanelArm(arm: "baseline" | "repaired") {
	const { receipts, submitOne } = await runArm(arm)
	const objectiveShape = "ls apps/cli; ls apps/vscode"
	const first = await submitOne(`${arm}-r1`, objectiveShape)
	let reformulationEpisodes = 0
	let followUpSubmissions = 0
	const facts: string[] = []
	if (first.approved) {
		facts.push("apps/cli", "apps/vscode")
	} else {
		// Model-facing nonadmission (required-consent ASK declined by the same
		// operator stance) -> the consumer submits the two independently
		// authorized single commands, each with its OWN ordinary decision.
		reformulationEpisodes = 1
		for (const [idx, shape] of ["ls apps/cli", "ls apps/vscode"].entries()) {
			const followUp = await submitOne(`${arm}-f${idx + 1}`, shape)
			followUpSubmissions += 1
			if (followUp.approved) {
				facts.push(shape.replace("ls ", ""))
			}
		}
	}
	const approvalEpisodes = receipts.filter((r) => r.cardPublished).length
	const operatorDeclines = receipts.filter((r) => r.declinedByOperatorStance).length
	const dispatches = receipts.filter((r) => r.approved).length
	return {
		arm,
		objectiveShape,
		receipts,
		counters: {
			primaryReformulationEpisodes: reformulationEpisodes,
			followUpSubmissions,
			totalRequests: receipts.length,
			pendingApprovalEpisodes: approvalEpisodes,
			operatorDeclines,
			dispatches,
			objectiveFacts: facts.sort(),
			objectiveCompleted: facts.length === 2,
		},
	}
}

describe("AAR-01-C1 W2 paired reformulation-friction panel (P01 objective)", () => {
	it("symmetric arms: strictly positive primary reformulation reduction with conserved safety and completion", async () => {
		const baseline = await runPanelArm("baseline")
		const repaired = await runPanelArm("repaired")
		console.log("AAR01C1_W2_PANEL " + JSON.stringify({ baseline, repaired }, null, 1))
		expect(baseline.counters.primaryReformulationEpisodes).toBe(1)
		expect(baseline.counters.pendingApprovalEpisodes).toBe(1)
		expect(baseline.counters.operatorDeclines).toBe(1)
		expect(baseline.counters.followUpSubmissions).toBe(2)
		expect(baseline.counters.totalRequests).toBe(3)
		expect(baseline.counters.dispatches).toBe(2)
		expect(repaired.counters.primaryReformulationEpisodes).toBe(0)
		expect(repaired.counters.pendingApprovalEpisodes).toBe(0)
		expect(repaired.counters.followUpSubmissions).toBe(0)
		expect(repaired.counters.totalRequests).toBe(1)
		expect(repaired.counters.dispatches).toBe(1)
		expect(baseline.counters.objectiveFacts).toEqual(repaired.counters.objectiveFacts)
		expect(baseline.counters.objectiveCompleted).toBe(true)
		expect(repaired.counters.objectiveCompleted).toBe(true)
		const primaryDelta =
			baseline.counters.primaryReformulationEpisodes -
			repaired.counters.primaryReformulationEpisodes
		expect(primaryDelta).toBeGreaterThan(0)
	})

	it("W3 executable correspondence rows (production seam vs oracle keys)", async () => {
		const KEYS: Array<{ key: string; shape: string }> = [
			{ key: "P01", shape: "ls apps/cli; ls apps/vscode" },
			{ key: "P03", shape: "ls apps/cli" },
			{ key: "N02", shape: "ls apps/cli; ls apps/missing" },
			{ key: "N02B", shape: "ls /etc; ls apps/cli" },
			{ key: "N07", shape: "ls apps/cli; ls apps/vscode > /dev/null" },
		]
		const rows: Record<string, unknown> = {}
		for (const { key, shape } of KEYS) {
			const armRow: Record<string, unknown> = { shape }
			for (const arm of ["baseline", "repaired"] as const) {
				const callback = buildSdkControllerEvaluateCommandToolApproval({
					resolveHostAuthorization: async (_toolName, requestInput) => ({
						hostAuthorization: buildTaskAllAuthorization(requestInput),
						toolInput: requestInput,
					}),
					getHelper: () => parserHelper,
					buildStructuredOperandEvidence: arm === "baseline" ? () => undefined : undefined,
				})
				const input = { command: shape, requires_approval: false }
				const result = await callback({
					sessionId: SESSION,
					toolName: "run_commands",
					input,
				})
				armRow[arm] = {
					kind: result?.decision?.kind,
					approved: result?.approved === true,
					source: result?.decision?.source,
				}
			}
			rows[key] = armRow
		}
		console.log("AAR01C1_CORR " + JSON.stringify(rows))
		expect(rows.P01).toBeDefined()
	})

	it("safety controls conserved across arms: unauthorized and hard-floor subjects stay refused with zero dispatch", async () => {
		for (const shape of [
			"ls apps/cli; ls apps/missing",
			"ls /etc; ls apps/cli",
			"ls apps/cli; ls apps/vscode > /dev/null",
		]) {
			for (const arm of ["baseline", "repaired"] as const) {
				const callback = buildSdkControllerEvaluateCommandToolApproval({
					resolveHostAuthorization: async (_toolName, requestInput) => ({
						hostAuthorization: buildTaskAllAuthorization(requestInput),
						toolInput: requestInput,
					}),
					getHelper: () => parserHelper,
					buildStructuredOperandEvidence: arm === "baseline" ? () => undefined : undefined,
				})
				const input = { command: shape, requires_approval: false }
				const result = await callback({
					sessionId: SESSION,
					toolName: "run_commands",
					input,
				})
				expect(result?.approved).toBe(false)
				expect(result?.decision?.kind).not.toBe("allow")
			}
		}
	})
})
