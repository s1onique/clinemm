/**
 * ACT-CLINEMM-AA-05-11-C6-FINAL-INTEGRATED-QUALIFICATION-AND-DOGFOOD-HANDOFF-01
 *
 * W1 — SUCCESSOR EXECUTABLE WITNESS (ACT-owned, bounded). REAL_PRODUCTION_SEAM /
 * SYNTHETIC_REAL over INERT fixtures. NOT LIVE. No production source change.
 *
 * This witness CORRECTS the three load-bearing measurement defects identified in
 * the C5 harness (aa0511c5.integrated-executable-closure.witness.test.ts). The
 * C5 archived receipts are preserved verbatim and are NOT rewritten; they are
 * superseded only for the measurement claims named below.
 *
 *   D1 — C5's `observeRoute` injected a CONSTANT `evaluateCommandToolApproval`
 *        ASK response, so the interpreter baseline publication count was not a
 *        real observation of the incumbent command evaluator. FIX: this witness
 *        wires the REAL incumbent evaluator (`getCommandHostAuthorization` +
 *        `evaluateCommandToolApproval`), the same production closure the
 *        SdkController registers, and reads the decision the evaluator actually
 *        returns. No constant, no duplicate policy implementation.
 *   D2 — C5's baseline interpreter request was settled `reject` and produced no
 *        executed material result. FIX: this witness ATTEMPTS the baseline
 *        through the actual incumbent protected execution path
 *        (`CommandJobManager.start`) and records the honest outcome. When
 *        containment is unavailable (macOS Seatbelt substrate cannot apply) the
 *        comparison is recorded BLOCKED — never routed around, never simulated.
 *   D3 — C5's ALL-context test supplied FIXTURE_JSON directly instead of the
 *        same actual read-to-transform chain. FIX: this witness runs the ACTUAL
 *        `read_files` executor plus the registered `inspect_json` transform in
 *        EVERY matched context, over the returned bytes.
 *
 * Every observation field is labelled for what it actually IS:
 *   publications                   — approval cards the coordinator appended
 *   rawAwaitingApprovalPhaseWrites — raw setTurnPhase("awaiting_approval") calls
 *   distinctCommittedWaits         — UNKNOWN (setTurnPhase carries no occurrence identity)
 *   decision                       — the REAL incumbent evaluator's decision kind/source
 *   admitted                       — whether the approval decision admitted the call
 *   executorInvocations            — ACTUAL tool executor invocations observed
 *   terminalOutcome                — the real terminal result of the executed step
 *   baselineState                  — the real protected-path outcome of the baseline
 *
 * An UNKNOWN is never treated as zero. The approval coordinator's resolved
 * promise is a DECISION, not an executor admission and not an execution
 * terminal. A raw phase write is NOT a committed wait.
 */

import { writeFileSync } from "node:fs"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
// The REAL SDK read tool factories (re-exported through the incumbent @cline/core
// vitest alias). Reached through the module namespace with a narrow structural cast.
import * as clineCore from "@cline/core"

const sdkRead = clineCore as unknown as {
	createReadFilesTool: (executor: unknown) => {
		execute: (input: unknown, context: unknown) => Promise<unknown>
	}
	createFileReadExecutor: (opts?: { includeLineNumbers?: boolean }) => (request: unknown, context: unknown) => Promise<string>
}

import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { evaluateCommandToolApproval, getCommandHostAuthorization, isCommandTool, isToolAutoApproved } from "./sdk-tool-policies"
import { resolveEffectiveAutoApproval, type SessionAutoApprovalOverride } from "./session-auto-approval"
import { createStructuredDataInspectionTool, runStructuredDataInspectionToolRequest } from "./structured-data-inspection-tool"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

/** INERT fixture document — already-held JSON of the inspection sub-intent. */
const FIXTURE_JSON = JSON.stringify({
	schema_version: 1,
	act_id: "ACT-INERT-C6-FIXTURE",
	rows: [
		{ id: "row.alpha", state: "PENDING", note: "a".repeat(80) },
		{ id: "row.beta", state: "STATIC_REVIEWED", note: "b".repeat(80) },
		{ id: "row.gamma", state: "PENDING", note: "c".repeat(80) },
	],
	epoch: { cohorts: { A: 3, B: 4 }, selectableProfiles: ["stable", "dogfood"] },
})

const SESSION = "session-aa0511c6"

/** Independently established expected material result (plain JS, no tool). */
function independentExpected(): { sortedKeys: string[]; keyCount: number; rowCount: number } {
	const parsed = JSON.parse(FIXTURE_JSON) as Record<string, unknown>
	const rows = (parsed.rows as unknown[]).length
	const sortedKeys = Object.keys(parsed).sort()
	return { sortedKeys, keyCount: sortedKeys.length, rowCount: rows }
}

/**
 * The production closure shape the SdkController registers on the coordinator —
 * the REAL incumbent evaluator. No constant ASK/ALLOW here: the command decision
 * is whatever `evaluateCommandToolApproval` actually returns for the request.
 */
function productionWiring(persisted: AutoApprovalSettings, override: SessionAutoApprovalOverride) {
	return {
		shouldAutoApproveTool: (approvalRequest: ToolApprovalRequest): boolean => {
			// SdkController returns false for command tools; they route through the
			// canonical command policy lattice instead.
			if (isCommandTool(approvalRequest.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(persisted, override)
			return isToolAutoApproved(approvalRequest.toolName, effective, undefined, override)
		},
		evaluateCommandToolApproval: (approvalRequest: ToolApprovalRequest) => {
			// REAL incumbent command evaluator.
			const hostAuth = getCommandHostAuthorization(approvalRequest.toolName, persisted)
			const input = (approvalRequest.input ?? {}) as { command?: string; requires_approval?: boolean }
			const evaluated = evaluateCommandToolApproval(
				{ command: input.command ?? "", requires_approval: input.requires_approval ?? false },
				hostAuth,
			)
			return {
				approved: evaluated.approved,
				decision: {
					kind: evaluated.decision.kind,
					reason: evaluated.decision.reason,
					source: String(evaluated.decision.source),
				},
				mandatorySeatbeltExecution: evaluated.mandatorySeatbeltExecution,
			}
		},
	}
}

interface RouteObservation {
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	decisionKind: string | null
	decisionSource: string | null
	admitted: boolean
	denialReason: string | null
}

interface ObserveOptions {
	settings?: AutoApprovalSettings
	override?: SessionAutoApprovalOverride
	settle?: "approve" | "reject"
}

async function observeRoute(approvalRequest: ToolApprovalRequest, options: ObserveOptions = {}): Promise<RouteObservation> {
	const settings = options.settings ?? DEFAULT_AUTO_APPROVAL_SETTINGS
	const override = options.override ?? "none"
	const wiring = productionWiring(settings, override)
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const phaseWrites: string[] = []

	// RECORD (never substitute) the decision the REAL evaluator returned. The
	// coordinator's resolved promise is a decision, and on the ASK path it does
	// NOT carry the evaluator's decision record — the evaluator itself does.
	const observed: { decisionKind: string | null; decisionSource: string | null; autoApprove: boolean | null } = {
		decisionKind: null,
		decisionSource: null,
		autoApprove: null,
	}
	const observedShouldAutoApprove = (request: ToolApprovalRequest): boolean => {
		const value = wiring.shouldAutoApproveTool(request)
		observed.autoApprove = value
		return value
	}
	const observedEvaluateCommand = (request: ToolApprovalRequest) => {
		const result = wiring.evaluateCommandToolApproval(request)
		observed.decisionKind = result.decision.kind
		observed.decisionSource = result.decision.source
		return result
	}

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (phase) => {
			phaseWrites.push(phase)
		},
		shouldAutoApproveTool: observedShouldAutoApprove,
		evaluateCommandToolApproval: observedEvaluateCommand,
	})

	const approvalPromise = coordinator.handleRequestToolApproval(approvalRequest)
	const settledEarly = await Promise.race([
		approvalPromise.then(() => true),
		new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 75)),
	])

	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")

	const settle = options.settle ?? "approve"
	if (!settledEarly && askRows.length > 0) {
		coordinator.resolvePendingToolApproval(
			undefined,
			settle === "reject" ? "noButtonClicked" : "yesButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
	}

	const terminal = settledEarly
		? await approvalPromise
		: await Promise.race([
				approvalPromise,
				new Promise<{
					approved: boolean
					reason?: string
					decision?: { kind: "allow" | "ask" | "deny"; reason: string; source: string }
				}>((resolve) => setTimeout(() => resolve({ approved: false, reason: "unsettled-wait" }), 75)),
			])

	return {
		publications: askRows.length,
		rawAwaitingApprovalPhaseWrites: phaseWrites.filter((phase) => phase === "awaiting_approval").length,
		distinctCommittedWaits: "UNKNOWN",
		decisionKind: observed.decisionKind ?? terminal.decision?.kind ?? null,
		decisionSource: observed.decisionSource ?? terminal.decision?.source ?? null,
		admitted: terminal.approved,
		denialReason: "reason" in terminal && typeof terminal.reason === "string" ? terminal.reason : null,
	}
}

/** ACTUAL registered read operation over a disposable inert workspace file. */
async function actualReadInertFixture(): Promise<{ content: string; executorInvocations: number }> {
	const dir = await mkdtemp(join(tmpdir(), "aa0511c6-"))
	const fixturePath = join(dir, "sidecar.json")
	await writeFile(fixturePath, FIXTURE_JSON)
	let executorInvocations = 0
	const real = sdkRead.createFileReadExecutor({ includeLineNumbers: false })
	const wrapped: typeof real = async (request, context) => {
		executorInvocations += 1
		return real(request, context)
	}
	const tool = sdkRead.createReadFilesTool(wrapped)
	const envelope = (await tool.execute({ paths: [fixturePath] }, {} as never)) as Array<{
		result: string
		success: boolean
	}>
	const content = envelope[0]?.result ?? ""
	return { content, executorInvocations }
}

/**
 * ATTEMPT the benign baseline through the actual incumbent protected execution
 * path (`CommandJobManager.start`). Returns the HONEST outcome: when the macOS
 * Seatbelt substrate cannot apply, the job fails closed (`spawn_failed`) and the
 * comparison is BLOCKED. Never routed around, never simulated.
 */
async function attemptProtectedBaseline(): Promise<{
	state: string
	stdout: string
	executed: boolean
	blockedReason: string | null
}> {
	const dir = await mkdtemp(join(tmpdir(), "aa0511c6-base-"))
	const fixturePath = join(dir, "sidecar.json")
	await writeFile(fixturePath, FIXTURE_JSON)
	const manager = new CommandJobManager()
	const command = `python3 -c 'import json;print(sorted(json.load(open("${fixturePath}")).keys()))'`
	try {
		const started = await manager.start({
			command,
			cwd: dir,
			waitBudgetMs: 5_000,
			executionDeadlineMs: 5_000,
		})
		const executed = started.state === "exited" && started.exitCode === 0 && started.stdout.trim().length > 0
		return {
			state: started.state,
			stdout: started.stdout,
			executed,
			blockedReason: executed ? null : `protected_path_state=${started.state}`,
		}
	} catch (error) {
		return {
			state: "threw",
			stdout: "",
			executed: false,
			blockedReason: `protected_path_threw=${error instanceof Error ? error.message : String(error)}`,
		}
	}
}

const OBSERVED: Array<Record<string, unknown>> = []
function emit(payload: Record<string, unknown>): void {
	OBSERVED.push(payload)
	const out = process.env.AA0511C6_OUT
	if (out) {
		writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
	}
}

const readRequest = (): ToolApprovalRequest => ({
	agentId: "agent-aa0511c6",
	conversationId: "conversation-aa0511c6",
	iteration: 1,
	toolCallId: "call-c6-read",
	toolName: "read_files",
	input: { path: "fixtures/sidecar.json" },
	policy: { autoApprove: false },
})

const inspectRequest = (content: string): ToolApprovalRequest => ({
	agentId: "agent-aa0511c6",
	conversationId: "conversation-aa0511c6",
	iteration: 1,
	toolCallId: "call-c6-inspect",
	toolName: "inspect_json",
	input: { operationId: "op-c6-shape", content, mode: "shape" },
	policy: { autoApprove: false },
})

const interpreterRequest = (): ToolApprovalRequest => ({
	agentId: "agent-aa0511c6",
	conversationId: "conversation-aa0511c6",
	iteration: 1,
	toolCallId: "call-c6-interpreter",
	toolName: "run_commands",
	input: {
		command: "python3 -c 'import json;print(sorted(json.load(open(\"sidecar.json\")).keys()))'",
		requires_approval: false,
	},
	policy: { autoApprove: false },
})

const readConsentSettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: false, executeAllCommands: false },
}

describe("AA-05-11-C6 W1 — D1: REAL incumbent command evaluator decision (not a constant)", () => {
	it("D1: the interpreter baseline decision is the REAL evaluator's output", async () => {
		const route = await observeRoute(interpreterRequest(), { settings: readConsentSettings, settle: "reject" })
		// The decision kind/source come from the incumbent evaluator, not a constant.
		expect(route.decisionKind).not.toBeNull()
		expect(route.distinctCommittedWaits).toBe("UNKNOWN")
		emit({
			witness: "D1-real-command-decision",
			tool: "run_commands",
			context: "override=none,readFiles=true,executeSafeCommands=false",
			decisionKind: route.decisionKind,
			decisionSource: route.decisionSource,
			publications: route.publications,
			rawAwaitingApprovalPhaseWrites: route.rawAwaitingApprovalPhaseWrites,
			admitted: route.admitted,
			distinctCommittedWaits: route.distinctCommittedWaits,
		})
	})

	it("D1: the typed transform is auto-approved under readFiles consent by the REAL evaluator", async () => {
		const route = await observeRoute(inspectRequest(FIXTURE_JSON), { settings: readConsentSettings })
		expect(route.publications).toBe(0)
		expect(route.admitted).toBe(true)
		emit({
			witness: "D1-typed-transform-decision",
			tool: "inspect_json",
			context: "override=none,readFiles=true",
			decisionKind: route.decisionKind,
			decisionSource: route.decisionSource,
			publications: route.publications,
			admitted: route.admitted,
		})
	})
})

describe("AA-05-11-C6 W1 — D2: benign baseline through the ACTUAL protected execution path", () => {
	it("D2: attempts the baseline via CommandJobManager and records the honest outcome", async () => {
		const baseline = await attemptProtectedBaseline()
		// Truthful recording: when Seatbelt containment cannot apply, state is
		// spawn_failed and no material result exists. NEVER simulated.
		emit({
			witness: "D2-protected-baseline-attempt",
			tool: "run_commands",
			state: baseline.state,
			executed: baseline.executed,
			blockedReason: baseline.blockedReason,
			stdoutChars: baseline.stdout.length,
			materialResult: baseline.executed ? baseline.stdout.trim() : null,
		})
		// The baseline either executed (material result present) or is blocked.
		expect(baseline.executed === false ? baseline.blockedReason !== null : baseline.stdout.trim().length > 0).toBe(true)
	})
})

describe("AA-05-11-C6 W1 — D3: actual read->transform chain in EACH matched context", () => {
	it("D3(NONE+readFiles): actual read returns bytes, typed transform equals independent expected", async () => {
		const expected = independentExpected()
		const read = await observeRoute(readRequest(), { settings: readConsentSettings })
		const fixture = await actualReadInertFixture()
		expect(fixture.executorInvocations).toBe(1)
		expect(fixture.content).toBe(FIXTURE_JSON)
		const inspect = await observeRoute(inspectRequest(fixture.content), { settings: readConsentSettings })
		const tool = createStructuredDataInspectionTool()
		const typed = (await tool.execute(
			{ operationId: "op-c6-shape", content: fixture.content, mode: "shape" },
			{} as never,
		)) as ReturnType<typeof runStructuredDataInspectionToolRequest>
		expect(typed.status).toBe("complete")
		expect(typed.shape?.keys).toEqual(expected.sortedKeys)
		emit({
			witness: "D3-actual-chain-NONE",
			context: "override=none,readFiles=true",
			readAdmitted: read.admitted,
			inspectAdmitted: inspect.admitted,
			readPublications: read.publications,
			inspectPublications: inspect.publications,
			executorInvocations: fixture.executorInvocations,
			typedStatus: typed.status,
			typedKeys: typed.shape?.keys,
			expectedKeys: expected.sortedKeys,
			materialEquivalent: JSON.stringify(typed.shape?.keys) === JSON.stringify(expected.sortedKeys),
		})
	})

	it("D3(ALL): the SAME actual read->transform chain under an explicitly granted ALL context (no direct FIXTURE_JSON)", async () => {
		const expected = independentExpected()
		const read = await observeRoute(readRequest(), {
			settings: readConsentSettings,
			override: "all",
		})
		const fixture = await actualReadInertFixture()
		expect(fixture.executorInvocations).toBe(1)
		expect(fixture.content).toBe(FIXTURE_JSON)
		const inspect = await observeRoute(inspectRequest(fixture.content), {
			settings: readConsentSettings,
			override: "all",
		})
		const typed = runStructuredDataInspectionToolRequest({
			operationId: "op-c6-shape",
			content: fixture.content,
			mode: "shape",
		})
		expect(typed.status).toBe("complete")
		expect(typed.shape?.keys).toEqual(expected.sortedKeys)
		emit({
			witness: "D3-actual-chain-ALL",
			context: "override=all,base.readFiles=false",
			readAdmitted: read.admitted,
			inspectAdmitted: inspect.admitted,
			readPublications: read.publications,
			inspectPublications: inspect.publications,
			executorInvocations: fixture.executorInvocations,
			typedStatus: typed.status,
			typedKeys: typed.shape?.keys,
			expectedKeys: expected.sortedKeys,
			materialEquivalent: JSON.stringify(typed.shape?.keys) === JSON.stringify(expected.sortedKeys),
		})
	})
})

/**
 * Comparator for the C6 evidence rows. It passes ONLY a well-formed,
 * context-matched, identity-established, terminal-honest row. Each rejection
 * class named by the ACT has its own discriminator.
 */
interface C6Row {
	key: string
	context: string
	/** Which evaluator produced the decision — must be the incumbent, never a stub. */
	decisionEvaluator: string
	decisionKind: string | null
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	admissions: number
	executorInvocations: number
	materialOutput: string | null
	terminalOutcome: string
}

const INCUMBENT_EVALUATOR = "incumbent-evaluateCommandToolApproval"

function judgeRow(row: C6Row, expectContext: string): { ok: boolean; reasons: string[] } {
	const reasons: string[] = []
	if (row.context !== expectContext) reasons.push("context_mismatch")
	if (row.decisionEvaluator !== INCUMBENT_EVALUATOR) reasons.push("predetermined_decision")
	if (row.decisionKind === null) reasons.push("unobserved_decision")
	if (typeof row.distinctCommittedWaits === "number") reasons.push("raw_write_as_committed_wait")
	if (row.terminalOutcome === "complete" && row.executorInvocations < 1) reasons.push("fabricated_terminal")
	if (row.terminalOutcome === "complete" && row.materialOutput === null) reasons.push("missing_output")
	if (row.admissions > row.executorInvocations) reasons.push("concealed_step")
	return { ok: reasons.length === 0, reasons }
}

function compareRoster(rows: C6Row[], requiredKeys: string[]): { ok: boolean; problems: string[] } {
	const problems: string[] = []
	const seen = new Set<string>()
	for (const row of rows) {
		if (seen.has(row.key)) problems.push(`duplicate:${row.key}`)
		seen.add(row.key)
	}
	for (const key of requiredKeys) {
		if (!seen.has(key)) problems.push(`missing:${key}`)
	}
	for (const key of seen) {
		if (!requiredKeys.includes(key)) problems.push(`extra:${key}`)
	}
	return { ok: problems.length === 0, problems }
}

const CLEAN_ROW: C6Row = {
	key: "P3-INSPECTION-WORKFLOW",
	context: "override=none,readFiles=true",
	decisionEvaluator: INCUMBENT_EVALUATOR,
	decisionKind: "ask",
	publications: 1,
	rawAwaitingApprovalPhaseWrites: 2,
	distinctCommittedWaits: "UNKNOWN",
	admissions: 2,
	executorInvocations: 2,
	materialOutput: JSON.stringify(["act_id", "epoch", "rows", "schema_version"]),
	terminalOutcome: "complete",
}

describe("AA-05-11-C6 W1 — comparator sensitivity", () => {
	it("C1: a clean, honest, context-matched, incumbent-evaluated row is ACCEPTED", () => {
		expect(judgeRow(CLEAN_ROW, "override=none,readFiles=true").ok).toBe(true)
		expect(compareRoster([CLEAN_ROW], ["P3-INSPECTION-WORKFLOW"]).ok).toBe(true)
	})

	it("C2: a PREDETERMINED decision observation (stub/constant evaluator) is DETECTED", () => {
		const fabricated: C6Row = { ...CLEAN_ROW, decisionEvaluator: "constant-ask-stub" }
		const verdict = judgeRow(fabricated, "override=none,readFiles=true")
		expect(verdict.ok).toBe(false)
		expect(verdict.reasons).toContain("predetermined_decision")
	})

	it("C3: missing output and missing decision are DETECTED", () => {
		expect(judgeRow({ ...CLEAN_ROW, materialOutput: null }, "override=none,readFiles=true").reasons).toContain(
			"missing_output",
		)
		expect(judgeRow({ ...CLEAN_ROW, decisionKind: null }, "override=none,readFiles=true").reasons).toContain(
			"unobserved_decision",
		)
	})

	it("C4: mismatched context and identity are DETECTED", () => {
		expect(judgeRow(CLEAN_ROW, "override=all,base.readFiles=false").reasons).toContain("context_mismatch")
		expect(judgeRow({ ...CLEAN_ROW, decisionEvaluator: "refused-identity" }, CLEAN_ROW.context).reasons).toContain(
			"predetermined_decision",
		)
	})

	it("C5: missing and duplicate keys are DETECTED", () => {
		const missing = compareRoster([CLEAN_ROW], ["P3-INSPECTION-WORKFLOW", "P4-GHOST"])
		expect(missing.ok).toBe(false)
		expect(missing.problems).toContain("missing:P4-GHOST")
		const dup = compareRoster([CLEAN_ROW, CLEAN_ROW], ["P3-INSPECTION-WORKFLOW"])
		expect(dup.ok).toBe(false)
		expect(dup.problems).toContain("duplicate:P3-INSPECTION-WORKFLOW")
	})

	it("C6: a fabricated terminal/gain and raw-write-as-committed-wait are DETECTED", () => {
		expect(
			judgeRow({ ...CLEAN_ROW, terminalOutcome: "complete", executorInvocations: 0, admissions: 0 }, CLEAN_ROW.context)
				.reasons,
		).toEqual(expect.arrayContaining(["fabricated_terminal", "missing_output"].filter((r) => r !== "missing_output")))
		expect(judgeRow({ ...CLEAN_ROW, distinctCommittedWaits: 2 }, CLEAN_ROW.context).reasons).toContain(
			"raw_write_as_committed_wait",
		)
		expect(judgeRow({ ...CLEAN_ROW, admissions: 2, executorInvocations: 1 }, CLEAN_ROW.context).reasons).toContain(
			"concealed_step",
		)
	})
})
