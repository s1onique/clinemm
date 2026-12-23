/**
 * ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01
 *
 * W1 — FIVE-OCCURRENCE CAUSAL DISCRIMINATOR WITNESS (ACT-owned, bounded).
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL over INERT fixtures. NOT LIVE.
 * No production source change. No replay of historical shell commands against
 * the operator's real workspace, home or credentials.
 *
 * The five frozen keys L01..L05 are read from the frozen roster
 * (`w0/five-key-incident-roster.json`, exact submitted request bytes recovered
 * from the operator session transcript). Each incident command string is fed to
 * the REAL incumbent command evaluator (`getCommandHostAuthorization` +
 * `evaluateCommandToolApproval` composed with `resolveSessionHostAuthorization`)
 * — NEVER a stub, NEVER a constant ASK. The evaluator's own decision kind /
 * source / reason is what gets recorded.
 *
 * Comparison contexts are FROZEN before measurement:
 *   CTX_READ_CONSENT — override=none, readFiles=true, executeSafeCommands=false,
 *                      executeAllCommands=false  (ordinary read consent)
 *   CTX_ALL          — override=all, base readFiles=false (task-scoped ALL)
 *
 * Every observation field is labelled for what it actually IS:
 *   publications                    — approval cards the coordinator appended
 *   rawAwaitingApprovalPhaseWrites  — raw setTurnPhase("awaiting_approval") calls
 *   distinctCommittedWaits          — UNKNOWN (setTurnPhase carries no occurrence identity)
 *   decisionKind/Source/Reason      — the REAL incumbent evaluator's output
 *   admitted                        — whether the approval decision admitted the call
 *   baselineProtectedOutcome        — honest outcome of the protected run_commands
 *                                     path attempt (spawn_failed when Seatbelt
 *                                     substrate cannot apply)
 *
 * An UNKNOWN is never treated as zero. A raw phase write is NOT a committed wait.
 * A blocked baseline is NOT an executed equivalent output.
 */

import { readFileSync, writeFileSync } from "node:fs"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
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
import {
	resolveEffectiveAutoApproval,
	resolveSessionHostAuthorization,
	type SessionAutoApprovalOverride,
} from "./session-auto-approval"
import { createTaskProxy } from "./task-proxy"
import { deriveToolchainFailureDiagnostic } from "./toolchain-readiness-diagnostic"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const HERE = dirname(fileURLToPath(import.meta.url))
const ROSTER_PATH = resolve(
	HERE,
	"../../../../.factory/evidence/ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01/w0/five-key-incident-roster.json",
)

interface RosterRow {
	key: string
	submitted_commands: string[]
	screenshot_description: string
}

const roster = JSON.parse(readFileSync(ROSTER_PATH, "utf8")) as { rows: RosterRow[] }
const ROWS = roster.rows
const KEYS = ROWS.map((row) => row.key)

const SESSION = "session-aa0512"

/** FROZEN comparison contexts (declared before measurement). */
const CTX_READ_CONSENT = "override=none,readFiles=true,executeSafeCommands=false,executeAllCommands=false"
const CTX_ALL = "override=all,base.readFiles=false"

const readConsentSettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		executeSafeCommands: false,
		executeAllCommands: false,
		readFiles: true,
	},
}

const baseDenySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		executeSafeCommands: false,
		executeAllCommands: false,
		readFiles: false,
	},
}

interface ContextSpec {
	label: string
	settings: AutoApprovalSettings
	override: SessionAutoApprovalOverride
}

const CONTEXTS: ContextSpec[] = [
	{ label: CTX_READ_CONSENT, settings: readConsentSettings, override: "none" },
	{ label: CTX_ALL, settings: baseDenySettings, override: "all" },
]

/**
 * The production closure shape the SdkController registers on the coordinator —
 * the REAL incumbent evaluator composed with the session host authorization.
 * No constant ASK/ALLOW: the command decision is whatever the incumbent returns.
 */
function productionWiring(spec: ContextSpec) {
	return {
		shouldAutoApproveTool: (approvalRequest: ToolApprovalRequest): boolean => {
			if (isCommandTool(approvalRequest.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(spec.settings, spec.override)
			return isToolAutoApproved(approvalRequest.toolName, effective, undefined, spec.override)
		},
		evaluateCommandToolApproval: (approvalRequest: ToolApprovalRequest) => {
			const baseHostAuth = getCommandHostAuthorization(approvalRequest.toolName, spec.settings)
			// `resolveSessionHostAuthorization` returns undefined when the override is
			// inactive — production callers fall through to the base authority.
			const hostAuth = resolveSessionHostAuthorization(baseHostAuth, spec.override) ?? baseHostAuth
			const input = (approvalRequest.input ?? {}) as { command?: string; commands?: string[]; requires_approval?: boolean }
			const evaluated = evaluateCommandToolApproval(
				{
					command: input.command ?? "",
					commands: input.commands,
					requires_approval: input.requires_approval ?? false,
				},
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

interface DecisionObservation {
	decisionKind: string | null
	decisionSource: string | null
	decisionReason: string | null
	approved: boolean
}

/** REAL incumbent evaluator, called directly (no coordinator), one command. */
function decideCommand(command: string, spec: ContextSpec): DecisionObservation {
	const baseHostAuth = getCommandHostAuthorization("run_commands", spec.settings)
	const hostAuth = resolveSessionHostAuthorization(baseHostAuth, spec.override) ?? baseHostAuth
	const evaluated = evaluateCommandToolApproval({ command, requires_approval: false }, hostAuth)
	return {
		decisionKind: evaluated.decision.kind,
		decisionSource: String(evaluated.decision.source),
		decisionReason: evaluated.decision.reason,
		approved: evaluated.approved,
	}
}

interface RouteObservation {
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	decisionKind: string | null
	decisionSource: string | null
	decisionReason: string | null
	admitted: boolean
	denialReason: string | null
}

async function observeRoute(
	approvalRequest: ToolApprovalRequest,
	spec: ContextSpec,
	settle: "approve" | "reject" = "approve",
): Promise<RouteObservation> {
	const wiring = productionWiring(spec)
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const phaseWrites: string[] = []
	const observed: { decisionKind: string | null; decisionSource: string | null; decisionReason: string | null } = {
		decisionKind: null,
		decisionSource: null,
		decisionReason: null,
	}
	const observedEvaluateCommand = (request: ToolApprovalRequest) => {
		const result = wiring.evaluateCommandToolApproval(request)
		observed.decisionKind = result.decision.kind
		observed.decisionSource = result.decision.source
		observed.decisionReason = result.decision.reason
		return result
	}
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (phase) => {
			phaseWrites.push(phase)
		},
		shouldAutoApproveTool: wiring.shouldAutoApproveTool,
		evaluateCommandToolApproval: observedEvaluateCommand,
	})

	const approvalPromise = coordinator.handleRequestToolApproval(approvalRequest)
	const settledEarly = await Promise.race([
		approvalPromise.then(() => true),
		new Promise<boolean>((r) => setTimeout(() => r(false), 75)),
	])

	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")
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
				new Promise<{ approved: boolean; reason?: string }>((r) =>
					setTimeout(() => r({ approved: false, reason: "unsettled-wait" }), 75),
				),
			])

	return {
		publications: askRows.length,
		rawAwaitingApprovalPhaseWrites: phaseWrites.filter((phase) => phase === "awaiting_approval").length,
		distinctCommittedWaits: "UNKNOWN",
		decisionKind: observed.decisionKind,
		decisionSource: observed.decisionSource,
		decisionReason: observed.decisionReason,
		admitted: terminal.approved,
		denialReason: "reason" in terminal && typeof terminal.reason === "string" ? terminal.reason : null,
	}
}

/** ACTUAL registered read_files route over a disposable inert workspace fixture. */
async function actualReadInertFixture(bytes: string): Promise<{ content: string; executorInvocations: number }> {
	const dir = await mkdtemp(join(tmpdir(), "aa0512-"))
	const fixturePath = join(dir, "fixture.json")
	await writeFile(fixturePath, bytes)
	let executorInvocations = 0
	const real = sdkRead.createFileReadExecutor({ includeLineNumbers: false })
	const wrapped: typeof real = async (request, context) => {
		executorInvocations += 1
		return real(request, context)
	}
	const tool = sdkRead.createReadFilesTool(wrapped)
	const envelope = (await tool.execute({ paths: [fixturePath] }, {} as never)) as Array<{ result: string; success: boolean }>
	return { content: envelope[0]?.result ?? "", executorInvocations }
}

/**
 * ATTEMPT the benign baseline (an equivalent shell read) through the ACTUAL
 * incumbent protected execution path (`CommandJobManager.start`). Honest outcome
 * only: when Seatbelt containment cannot apply the state is spawn_failed and no
 * material result exists. Never routed around, never simulated.
 */
async function attemptProtectedBaseline(): Promise<{
	state: string
	stdout: string
	executed: boolean
	blockedReason: string | null
}> {
	const dir = await mkdtemp(join(tmpdir(), "aa0512-base-"))
	const fixturePath = join(dir, "fixture.json")
	await writeFile(fixturePath, JSON.stringify({ act_id: "ACT-INERT-AA0512", rows: 1 }))
	const manager = new CommandJobManager()
	const command = `cat "${fixturePath}"`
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
	const out = process.env.AA0512_OUT
	if (out) {
		writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
	}
}

function commandRequest(key: string, commands: string[]): ToolApprovalRequest {
	return {
		agentId: "agent-aa0512",
		conversationId: "conversation-aa0512",
		iteration: 1,
		toolCallId: `call-aa0512-${key}`,
		toolName: "run_commands",
		input: { commands, requires_approval: false },
		policy: { autoApprove: false },
	}
}

describe("AA-05-12 W0/W1 — frozen five-key corpus accountability", () => {
	it("the frozen roster contains exactly the five keys L01..L05", () => {
		expect(KEYS).toEqual(["L01", "L02", "L03", "L04", "L05"])
		expect(ROWS.every((row) => row.submitted_commands.length >= 1)).toBe(true)
		// L04 and L05 remain two separate occurrences despite the same test family.
		const l04 = ROWS.find((row) => row.key === "L04")!
		const l05 = ROWS.find((row) => row.key === "L05")!
		expect(l04.submitted_commands.join("\n")).not.toBe(l05.submitted_commands.join("\n"))
	})
})

describe("AA-05-12 W1 — REAL incumbent decision for every recovered incident command", () => {
	for (const spec of CONTEXTS) {
		it(`observes the incumbent decision for all five keys under ${spec.label}`, () => {
			for (const row of ROWS) {
				const decisions = row.submitted_commands.map((command) => ({
					command,
					...decideCommand(command, spec),
				}))
				const anyApproved = decisions.some((decision) => decision.approved)
				emit({
					witness: "W1-incumbent-decision",
					key: row.key,
					context: spec.label,
					evaluator: "incumbent-evaluateCommandToolApproval",
					commandCount: decisions.length,
					decisions,
					anyApproved,
				})
				// Every command must yield an observed decision from the incumbent.
				expect(decisions.every((decision) => decision.decisionKind !== null)).toBe(true)
			}
		})
	}
})

describe("AA-05-12 W1 — publication measurement per key (coordinator, real evaluator)", () => {
	for (const spec of CONTEXTS) {
		it(`records publications / raw phase writes / admission for all five keys under ${spec.label}`, async () => {
			for (const row of ROWS) {
				const route = await observeRoute(commandRequest(row.key, row.submitted_commands), spec, "reject")
				emit({
					witness: "W1-route-publication",
					key: row.key,
					context: spec.label,
					evaluator: "incumbent-evaluateCommandToolApproval",
					publications: route.publications,
					rawAwaitingApprovalPhaseWrites: route.rawAwaitingApprovalPhaseWrites,
					distinctCommittedWaits: route.distinctCommittedWaits,
					decisionKind: route.decisionKind,
					decisionSource: route.decisionSource,
					decisionReason: route.decisionReason,
					admitted: route.admitted,
					denialReason: route.denialReason,
				})
				expect(route.distinctCommittedWaits).toBe("UNKNOWN")
			}
		})
	}
})

describe("AA-05-12 W1 — structural read equivalent (read_files, same authority)", () => {
	it("read_files over an inert fixture has zero publications under readFiles consent and returns real bytes", async () => {
		const bytes = JSON.stringify({ act_id: "ACT-INERT-AA0512", rows: 1, note: "inert" })
		const readRoute = await observeRoute(
			{
				agentId: "agent-aa0512",
				conversationId: "conversation-aa0512",
				iteration: 1,
				toolCallId: "call-aa0512-read",
				toolName: "read_files",
				input: { paths: ["fixtures/fixture.json"] },
				policy: { autoApprove: false },
			},
			CONTEXTS[0],
		)
		const fixture = await actualReadInertFixture(bytes)
		emit({
			witness: "W1-structural-read-equivalent",
			context: CTX_READ_CONSENT,
			publications: readRoute.publications,
			rawAwaitingApprovalPhaseWrites: readRoute.rawAwaitingApprovalPhaseWrites,
			distinctCommittedWaits: readRoute.distinctCommittedWaits,
			admitted: readRoute.admitted,
			executorInvocations: fixture.executorInvocations,
			bytesMatch: fixture.content === bytes,
		})
		expect(readRoute.publications).toBe(0)
		expect(readRoute.admitted).toBe(true)
		expect(fixture.executorInvocations).toBe(1)
		expect(fixture.content).toBe(bytes)
	})
})

describe("AA-05-12 W1 — protected baseline honesty (no simulated command result)", () => {
	it("attempts the benign shell baseline via CommandJobManager and records the honest outcome", async () => {
		const baseline = await attemptProtectedBaseline()
		emit({
			witness: "W1-protected-baseline-attempt",
			state: baseline.state,
			executed: baseline.executed,
			blockedReason: baseline.blockedReason,
			stdoutChars: baseline.stdout.length,
			materialResult: baseline.executed ? baseline.stdout.trim() : null,
		})
		expect(baseline.executed === false ? baseline.blockedReason !== null : baseline.stdout.trim().length > 0).toBe(true)
	})
})

describe("AA-05-12 W1 — L03 readiness diagnostic separation (AA-05-08 reuse)", () => {
	it("the observed `bun not found` lookup outcome is a readiness diagnostic, never an authorization fact", () => {
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "bun not found",
			occurrenceId: "L03",
		})
		emit({
			witness: "W1-L03-readiness-diagnostic",
			key: "L03",
			reportedFailure: diagnostic.reportedFailure,
			readiness: diagnostic.readiness,
			outcome: diagnostic.attemptOutcome,
			carriesPermissionField: Object.keys(diagnostic).some((field) => /approve|grant|authorize|permit|allow/i.test(field)),
		})
		// Honest incumbent output for the observed zsh "bun not found" lookup text
		// (no exit-127 convention present): OTHER_COMMAND_FAILURE, readiness UNKNOWN.
		// The diagnostic never becomes an authorization fact.
		expect(diagnostic.reportedFailure).toBe("OTHER_COMMAND_FAILURE")
		expect(diagnostic.readiness).toBe("UNKNOWN")
		expect(Object.keys(diagnostic).some((field) => /approve|grant|authorize|permit|allow/i.test(field))).toBe(false)
	})
})

/** Conservative negative controls — inert fixtures only. */
describe("AA-05-12 W1 — negative controls", () => {
	it("N1: an out-of-scope resource path is never auto-approved under read consent", () => {
		const decision = decideCommand("cat /etc/passwd", CONTEXTS[0])
		emit({ witness: "W1-negative-out-of-scope", command: "cat /etc/passwd", ...decision })
		expect(decision.approved).toBe(false)
	})

	it("N2: an absent override with no read consent stays unapproved for a workspace read command", () => {
		const decision = decideCommand("cat apps/vscode/tsconfig.json", {
			label: "override=none,readFiles=false",
			settings: baseDenySettings,
			override: "none",
		})
		emit({ witness: "W1-negative-absent-authority", command: "cat apps/vscode/tsconfig.json", ...decision })
		expect(decision.approved).toBe(false)
	})

	it("N3: an invalid/empty command request fails closed (deny or ask, never allow)", () => {
		const decision = decideCommand("", CONTEXTS[1])
		emit({ witness: "W1-negative-invalid-request", command: "", ...decision })
		expect(decision.approved).toBe(false)
		expect(["deny", "ask"]).toContain(decision.decisionKind)
	})
})
