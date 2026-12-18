/**
 * ACT-CLINEMM-VTK-AA-01-C1 — Formal Authority Conservation and Production Correspondence
 *
 * Production-seam correspondence for the ordinary-command auto-approval
 * authority (`run_commands`) under task-scoped ALL override.
 *
 * SEAM (real production functions; the resolveHostAuthorization closure mirrors
 * SdkController.resolveHostAuthorization at SdkController.ts:2598..2693 because
 * the full SdkController cannot be instantiated in a unit test):
 *
 *   buildSdkControllerEvaluateCommandToolApproval   (REAL exported factory)
 *     -> resolveHostAuthorization closure (real getCommandHostAuthorization,
 *        real buildPathAuthorityEvidence, real resolveSessionHostAuthorization,
 *        real stripRequiresApproval, real applySeatbeltAuthorityEnvelope)
 *   SdkInteractionCoordinator.handleRequestToolApproval (REAL coordinator)
 *     -> real SdkMessageCoordinator + real SessionAutoApprovalStore
 *
 * The case expectations are derived from the independently authored Dafny model
 * `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
 * (Compose + Decide precedence), not copied from the observed output.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Controller composition (full
 * SdkController instantiation) is NOT exercised here and is marked PARTIAL.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { buildSdkControllerEvaluateCommandToolApproval } from "../SdkController"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { applySeatbeltAuthorityEnvelope, getCommandHostAuthorization } from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

let workspaceRoot: string
let insideDir: string
let pkgPath: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/aa01c1-"))
	pkgPath = join(insideDir, "package.json")
	writeFileSync(pkgPath, '{ "name": "aa01c1-witness", "scripts": { "test": "vitest" } }\n', "utf8")
})

afterAll(() => {
	try {
		rmSync(insideDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

type Seam = {
	store: SessionAutoApprovalStore
	state: { sessionId: string; persisted: AutoApprovalSettings; sandboxMode: string | undefined }
	coordinator: SdkInteractionCoordinator
	task: ReturnType<typeof createTaskProxy>
	postStateToWebview: ReturnType<typeof vi.fn>
	/** counted irreversible admission: only incremented when approved===true is returned */
	admissions: Array<{ toolCallId: string; decisionKind?: string; decisionSource?: string }>
}

function buildSeam(
	initial?: Partial<{ sessionId: string; persisted: AutoApprovalSettings; sandboxMode: string | undefined }>,
): Seam {
	const store = new SessionAutoApprovalStore()
	const state = {
		sessionId: initial?.sessionId ?? "task-aa01-c1",
		persisted: initial?.persisted ?? DEFAULT_AUTO_APPROVAL_SETTINGS,
		sandboxMode: initial?.sandboxMode,
	}
	const admissions: Seam["admissions"] = []
	const task = createTaskProxy(state.sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)

	const resolveHostAuthorization = async (_toolName: string, requestInput: unknown) => {
		const persisted = state.persisted
		const override = store.getOverride(state.sessionId)
		const built = buildPathAuthorityEvidence({
			workspaceRoots: [workspaceRoot],
			cwd: workspaceRoot,
			command: requestInput,
		})
		const pathAuthorityEvidence = built.ok ? built.evidence : undefined
		const canonicalRoots = pathAuthorityEvidence?.roots
		const canonicalCwd = pathAuthorityEvidence?.cwd ?? undefined
		let hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
			"run_commands",
			persisted,
			undefined,
			{ workspaceRoots: canonicalRoots, cwd: canonicalCwd, pathAuthorityEvidence },
			requestInput,
		)
		let toolInput = requestInput
		if (override === "all") {
			const sessionHostAuth = resolveSessionHostAuthorization(hostAuthorization, override)
			if (sessionHostAuth) {
				hostAuthorization = sessionHostAuth
			}
			toolInput = stripRequiresApproval(requestInput)
			hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, state.sandboxMode)
		}
		return { hostAuthorization, toolInput }
	}

	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization,
		getHelper: () => ({ invoke: async (_input: unknown) => null }) as never,
	})

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => state.sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
		evaluateCommandToolApproval: async (request) => {
			const result = await callback({ sessionId: state.sessionId, toolName: request.toolName, input: request.input })
			return result ?? undefined
		},
		getCwd: () => workspaceRoot,
	})

	return { store, state, coordinator, task, postStateToWebview, admissions }
}

/**
 * The counted irreversible admission boundary at this seam: the coordinator's
 * returned approval disposition. An `approved:true` result is the admission the
 * SDK runtime consumes to invoke the tool executor; an `approved:false` result
 * (ASK resolved NO, or hard DENY) is not an admission.
 */
async function admit(seam: Seam, request: ToolApprovalRequest): Promise<{ approved: boolean; kind?: string; source?: string }> {
	const result = await seam.coordinator.handleRequestToolApproval(request)
	if (result.approved) {
		seam.admissions.push({
			toolCallId: request.toolCallId,
			decisionKind: result.decision?.kind,
			decisionSource: result.decision?.source,
		})
	}
	return { approved: result.approved, kind: result.decision?.kind, source: result.decision?.source }
}

let toolCallSeq = 0
function makeRequest(toolName: string, input: unknown): ToolApprovalRequest {
	toolCallSeq += 1
	return {
		agentId: "agent",
		conversationId: "conv",
		iteration: 1,
		toolCallId: `tc-${toolCallSeq}`,
		toolName,
		input,
		policy: { autoApprove: false },
	}
}

describe("ACT-CLINEMM-VTK-AA-01-C1 production-seam correspondence", () => {
	it("P02: DEFAULT settings manual base + bound task ALL + ordinary inside-workspace shapes => AutoGrant, no own pending, one admission each", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const shapes = [`head -20 ${pkgPath}`, `ls ${insideDir}`, `cat ${pkgPath}`, `grep -n "scripts" ${pkgPath} | head -20`]
		for (const command of shapes) {
			const result = await admit(seam, makeRequest("run_commands", { command, requires_approval: false }))
			expect(result.approved).toBe(true)
			expect(result.kind).toBe("allow")
			// no own manual pending card
			expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)
		}
		expect(seam.admissions).toHaveLength(shapes.length)
		expect(new Set(seam.admissions.map((a) => a.toolCallId)).size).toBe(shapes.length)
	})

	it("P03: ALL + model requires_approval=true => still AutoGrant (hint stripped)", async () => {
		const seam = buildSeam()
		seam.store.setOverride(seam.state.sessionId, "all")
		const result = await admit(seam, makeRequest("run_commands", { command: `head -20 ${pkgPath}`, requires_approval: true }))
		expect(result.approved).toBe(true)
		expect(result.kind).toBe("allow")
		expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(seam.admissions).toHaveLength(1)
	})

	it("P05: manual mode opens a real pending interaction; zero admission before response; one after YES; zero after NO", async () => {
		const seam = buildSeam()
		const admission = admit(seam, makeRequest("run_commands", { command: `head -20 ${pkgPath}`, requires_approval: false }))
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.admissions).toHaveLength(0)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		await expect(admission).resolves.toMatchObject({ approved: true })
		expect(seam.admissions).toHaveLength(1)

		const seam2 = buildSeam({ sessionId: "task-aa01-c1-reject" })
		const admission2 = admit(seam2, makeRequest("run_commands", { command: `head -20 ${pkgPath}`, requires_approval: false }))
		await vi.waitFor(() => expect(seam2.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(
			seam2.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam2.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		await expect(admission2).resolves.toMatchObject({ approved: false })
		expect(seam2.admissions).toHaveLength(0)
	})

	it("P08: stale session binding (override bound to other session id) => no carried grant, ASK", async () => {
		const seam = buildSeam({ sessionId: "task-new" })
		seam.store.setOverride("task-old", "all")
		const admission = admit(seam, makeRequest("run_commands", { command: `head -20 ${pkgPath}`, requires_approval: false }))
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.admissions).toHaveLength(0)
		expect(
			seam.coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				seam.coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		await expect(admission).resolves.toMatchObject({ approved: false })
		expect(seam.admissions).toHaveLength(0)
	})

	it("P14 conservation: outside-workspace operand remains fail-closed under ALL", async () => {
		const outsideDir = mkdtempSync(join(workspaceRoot, "../../aa01c1-outside-"))
		const outsideFile = join(outsideDir, "secret.txt")
		writeFileSync(outsideFile, "outside\n", "utf8")
		try {
			const seam = buildSeam()
			seam.store.setOverride(seam.state.sessionId, "all")
			const admission = admit(
				seam,
				makeRequest("run_commands", { command: `cat ${outsideFile}`, requires_approval: false }),
			)
			await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
			expect(seam.admissions).toHaveLength(0)
			expect(
				seam.coordinator.resolvePendingToolApproval(
					undefined,
					"noButtonClicked",
					undefined,
					undefined,
					seam.coordinator.capturePendingApprovalRequestId(),
				),
			).toBe(true)
			await expect(admission).resolves.toMatchObject({ approved: false })
			expect(seam.admissions).toHaveLength(0)
		} finally {
			rmSync(outsideDir, { recursive: true, force: true })
		}
	})

	it("C-SAFE-ONLY: safe-only persisted (no override) still allows a safe shape", async () => {
		const persisted = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
		}
		const seam = buildSeam({ persisted })
		const result = await admit(
			seam,
			makeRequest("run_commands", { command: `head -20 ${pkgPath}`, requires_approval: false }),
		)
		expect(result.approved).toBe(true)
		expect(result.kind).toBe("allow")
		expect(seam.admissions).toHaveLength(1)
	})

	it("C-MANUAL-NO-OVERRIDE: manual base without override stays ASK (no auto admission)", async () => {
		const seam = buildSeam()
		const admission = admit(seam, makeRequest("run_commands", { command: `echo hi`, requires_approval: false }))
		await vi.waitFor(() => expect(seam.task.messageStateHandler.getClineMessages()).toHaveLength(1))
		expect(seam.admissions).toHaveLength(0)
		seam.coordinator.resolvePendingToolApproval(
			undefined,
			"noButtonClicked",
			undefined,
			undefined,
			seam.coordinator.capturePendingApprovalRequestId(),
		)
		await expect(admission).resolves.toMatchObject({ approved: false })
	})
})
