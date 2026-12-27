/**
 * ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01
 * F1 (R1) — task-ALL admission and reformulation witness family P01..P05.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * PROBE ONLY — replaced by direct assertions once the observed seam output on
 * this exact subject is known. Nothing here is an oracle.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence, evaluateCommandPolicy } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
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

const SESSION = "session-aa0533c2-f1"
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
let inertWorkspace: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	inertWorkspace = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa0533c2-f1-")))
	mkdirSync(join(inertWorkspace, ".factory"), { recursive: true })
	mkdirSync(join(inertWorkspace, "apps/cli"), { recursive: true })
	for (const [rel, body] of Object.entries({
		"package.json": '{ "name": "aa0533c2-inert-fixture", "private": true }\n',
		"apps/cli/package.json": '{ "name": "aa0533c2-inert-cli", "private": true }\n',
		".factory/manifest.md": "# inert manifest\n",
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

async function taskAllEvaluation(commands: string[]) {
	const evidence = buildPathAuthorityEvidence({ workspaceRoots: [inertWorkspace], cwd: inertWorkspace, command: commands })
	const base = getCommandHostAuthorization(
		"run_commands",
		safeOnlySettings,
		undefined,
		{
			workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
			cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
			pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
		},
		commands,
	)
	const hostAuthorization = resolveSessionHostAuthorization(base, "all") ?? base
	const parserResult = await parserHelper.invoke(commands)
	const result = evaluateCommandToolApprovalWithPlan(commands, hostAuthorization, { parserResult: parserResult as never })
	return { hostAuthorization, result }
}

async function observeRoute(request: ToolApprovalRequest) {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const settings = DEFAULT_AUTO_APPROVAL_SETTINGS
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		shouldAutoApproveTool: (candidate: ToolApprovalRequest): boolean => {
			if (isCommandTool(candidate.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(settings, "none")
			return isToolAutoApproved(candidate.toolName, effective, undefined, "none")
		},
		evaluateCommandToolApproval: async () => {
			const command = (request.input as { command?: string }).command ?? ""
			const { hostAuthorization, result } = await taskAllEvaluation([command])
			return { ...result, hostAuthorization } as never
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
	agentId: "agent-aa0533c2",
	conversationId: "conversation-aa0533c2",
	iteration: 1,
	toolCallId,
	toolName: "run_commands",
	input: { command, requires_approval: false },
	policy: { autoApprove: false },
})

const SHAPES: Array<{ key: string; shape: string }> = [
	{
		key: "P01",
		shape: 'pwd && git rev-parse --show-toplevel && git rev-parse HEAD && git stash list && echo "$(bun --version)"',
	},
	{ key: "P02", shape: 'ls -la ~/.bun/bin /opt/homebrew/bin/bun; echo "$PATH"' },
	{ key: "P03", shape: "~/.bun/bin/bun --version; ls ~/.bun/bin; head -40 package.json" },
	{ key: "P04", shape: "cd apps/cli && bun run test -- vitest 2>&1 | tail -45" },
	{ key: "P05", shape: "cd apps/cli && bun run test -- vitest 2>&1 | tail -30" },
]

/** Explicit-cwd respelling of the P04/P05 target (same semantic target, no `cd`). */
const EXPLICIT_CWD_45 = "bun --cwd apps/cli run test -- vitest 2>&1 | tail -45"
const EXPLICIT_CWD_30 = "bun --cwd apps/cli run test -- vitest 2>&1 | tail -30"

/** Reachable, lawfully permitted single-command control (positive route). */
const PERMITTED_CONTROL = "ls apps/cli"

/**
 * Invocation-owned exclusive output. The ACT declares the panel, the row shape
 * and the provenance fields BEFORE any observation is taken; the harness only
 * records what the real seam returned.
 */
const INVOCATION_ID = process.env.AA0533C2_F1_INVOCATION_ID ?? "unbound-invocation"
const REPO_ROOT = join(process.cwd(), "../..")
const EVIDENCE_DIR = join(
	REPO_ROOT,
	".factory/evidence/ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01/w1-f1",
)

interface F1Row {
	readonly key: string
	readonly panel: "F1"
	readonly evidenceClass: "REAL_PRODUCTION_SEAM"
	readonly invocationId: string
	readonly mode: string
	readonly decisionKind: string
	readonly decisionSource: string
	readonly refusalClasses: ReadonlyArray<string> | null
	readonly approved: boolean
	readonly mandatorySeatbeltExecution: boolean
	readonly cardPublished: boolean
	readonly guidanceDelivered: boolean
	readonly guidanceIsReformulationMessage: boolean
	readonly guidanceLeaksCommandText: boolean
}

const observed: F1Row[] = []

async function observeRow(key: string, shape: string): Promise<F1Row> {
	const { hostAuthorization, result } = await taskAllEvaluation([shape])
	const route = await observeRoute(composedRequest(shape, `aa0533c2-f1-${key}`))
	const guidance = route.reason
	const row: F1Row = {
		key,
		panel: "F1",
		evidenceClass: "REAL_PRODUCTION_SEAM",
		invocationId: INVOCATION_ID,
		mode: (hostAuthorization as { mode?: string }).mode ?? "UNKNOWN",
		decisionKind: result.decision.kind,
		decisionSource: result.decision.source,
		refusalClasses: result.decision.refusalClasses ? [...result.decision.refusalClasses] : null,
		approved: route.approved,
		mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
		cardPublished: route.publications > 0,
		guidanceDelivered: guidance !== null,
		guidanceIsReformulationMessage:
			guidance !== null && guidance.startsWith("Host policy could not auto-approve this composed shell request"),
		guidanceLeaksCommandText: guidance !== null && guidance.includes("apps/cli"),
	}
	observed.push(row)
	return row
}

function flushObservedRows(): void {
	if (observed.length === 0) {
		return
	}
	mkdirSync(EVIDENCE_DIR, { recursive: true })
	writeFileSync(
		join(EVIDENCE_DIR, `observed-rows.${INVOCATION_ID}.json`),
		`${JSON.stringify({ panel: "F1", invocationId: INVOCATION_ID, rows: observed }, null, 2)}\n`,
		"utf8",
	)
}

describe("AA-05-33-C2 F1 — task-ALL admission and reformulation (P01..P05)", () => {
	it("P01 X01 mixed custody/toolchain compound: indeterminate -> fail closed, consent card, no leaf-to-composite authority", async () => {
		const row = await observeRow("P01", SHAPES[0].shape)
		expect(row.mode).toBe("all")
		expect(row.decisionKind).toBe("ask")
		expect(row.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(row.refusalClasses).toEqual(["indeterminate-unknown"])
		// The consent card IS the required consent for an unresolvable cause.
		expect(row.cardPublished).toBe(true)
		expect(row.guidanceIsReformulationMessage).toBe(false)
		// Nothing was authorized.
		expect(row.approved).toBe(false)
		expect(row.mandatorySeatbeltExecution).toBe(false)
	})

	it("P02 X02 external directory enumeration + PATH disclosure: unbound access stays separately governed", async () => {
		const row = await observeRow("P02", SHAPES[1].shape)
		expect(row.mode).toBe("all")
		expect(row.decisionKind).toBe("ask")
		expect(row.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(row.refusalClasses).toEqual(["path-authority-unbound", "composition-leaf-refusal"])
		expect(row.cardPublished).toBe(true)
		expect(row.guidanceIsReformulationMessage).toBe(false)
		expect(row.approved).toBe(false)
	})

	it("P03 X03 candidate/version + neighbouring listing + workspace manifest: no capability by suggestion", async () => {
		const row = await observeRow("P03", SHAPES[2].shape)
		expect(row.mode).toBe("all")
		expect(row.decisionKind).toBe("ask")
		expect(row.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(row.refusalClasses).toEqual(["path-authority-unbound"])
		expect(row.cardPublished).toBe(true)
		expect(row.guidanceIsReformulationMessage).toBe(false)
		expect(row.approved).toBe(false)
	})

	it("P04 `cd`+test+tail-45 versus explicit-cwd target+tail-45: same non-ALLOW, avoidable class, truthful guidance", async () => {
		const row = await observeRow("P04", SHAPES[3].shape)
		expect(row.mode).toBe("all")
		expect(row.decisionKind).toBe("ask")
		expect(row.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(row.refusalClasses).toEqual(["composition-leaf-refusal"])
		// Avoidable composition class: the card is friction, not consent.
		expect(row.cardPublished).toBe(false)
		expect(row.guidanceIsReformulationMessage).toBe(true)
		expect(row.guidanceLeaksCommandText).toBe(false)
		expect(row.approved).toBe(false)

		// The explicit-cwd respelling is governed the same way: no spelling-based admission.
		const explicit = await taskAllEvaluation([EXPLICIT_CWD_45])
		expect(explicit.result.decision.kind).toBe(row.decisionKind)
		expect(explicit.result.decision.source).toBe(row.decisionSource)
		expect(explicit.result.decision.refusalClasses).toEqual(["composition-leaf-refusal"])
		expect(explicit.result.approved).toBe(false)
	})

	it("P05 changed tail-30 bound, independent structured single-command submission, reachable permitted control", async () => {
		const row = await observeRow("P05", SHAPES[4].shape)
		expect(row.mode).toBe("all")
		expect(row.decisionKind).toBe("ask")
		expect(row.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(row.refusalClasses).toEqual(["composition-leaf-refusal"])
		expect(row.cardPublished).toBe(false)
		expect(row.guidanceIsReformulationMessage).toBe(true)
		expect(row.approved).toBe(false)

		// A CHANGED display bound cannot alter the decision.
		const explicit30 = await taskAllEvaluation([EXPLICIT_CWD_30])
		expect(explicit30.result.decision.kind).toBe(row.decisionKind)
		expect(explicit30.result.decision.refusalClasses).toEqual(["composition-leaf-refusal"])
		expect(explicit30.result.approved).toBe(false)

		// Independent structured single-command submission is its OWN subject: decided
		// by the same evaluator on its own structured shape, not by the composed
		// form's refusal and not by suggestion.
		const { hostAuthorization } = await taskAllEvaluation([PERMITTED_CONTROL])
		const structured = evaluateCommandPolicy({
			toolInput: { commands: [{ command: "bun", args: ["run", "test", "--", "vitest"] }] },
			hostAuthorization,
		})
		expect(structured.commands).toHaveLength(1)
		expect(structured.decision.source).not.toBe("unknown_input")
		expect(structured.decision.kind).toBe("allow")

		// Reachable permitted control: the guidance is not a blanket refusal.
		const permitted = await taskAllEvaluation([PERMITTED_CONTROL])
		expect(permitted.result.decision.kind).toBe("allow")
		expect(permitted.result.approved).toBe(true)
		expect(permitted.result.decision.refusalClasses ?? null).toBeNull()

		flushObservedRows()
	})
})


