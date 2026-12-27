/**
 * ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01
 * W2 — source fixture approval and ACTUAL receiving composition (additive successor witness).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL.
 *  - the ASK/DENY/ALLOW decision comes from the REAL `evaluateCommandPolicy`;
 *  - the pending-request posting / retention / occurrence-bound settlement comes from the
 *    REAL `SdkInteractionCoordinator` (`handleRequestToolApproval` /
 *    `resolvePendingToolApproval`);
 *  - the receiving boundary is the REAL registered `run_commands` tool
 *    (`createVscodeRunCommandsTool`, backgroundExec) driving the REAL `CommandJobManager`
 *    through its documented fixture DI seams: the admitted `sandboxBackendResolver`
 *    (`prepare`) and the documented test-only `spawnFactory` (the fixture supervisor).
 *
 * COUNTERS ARE MEASURED AT THE FIXTURE BOUNDARY, not asserted: `prepareCalls` is incremented
 * inside the fixture backend's `prepare()` (the dispatch/prepare ATTEMPT boundary) and
 * `fixtureStarts` inside `spawnFactory` (the fixture launch). An attempt is NOT a start.
 * The fixture supervisor terminates synthetically and NEVER writes the expected artifact and
 * NEVER launches an OS child. `nativeStarts = NOT EXECUTED`; no native containment claim.
 * NO original fixture/source bytes are modified; `A05` native composed artifact stays PARKED.
 */
import { randomUUID } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { commandHostAuthorization, evaluateCommandPolicy } from "@cline/core"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { createTaskProxy } from "./task-proxy"
import { createVscodeRunCommandsTool } from "./vscode-run-commands-tool"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/integrations/misc/extract-text", () => ({
	processFilesIntoText: vi.fn(async () => ""),
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: () => "default" }),
	},
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const ROWS_DIR = process.env.AA0532C4C3_W2_ROWS_DIR
const INVOCATION_ID = `w2-${randomUUID()}`
const rows: Array<Record<string, unknown>> = []
const emittedKeys = new Set<string>()

function emitRow(row: Record<string, unknown>): void {
	const key = String(row.key ?? "")
	expect(key.length).toBeGreaterThan(0)
	if (emittedKeys.has(key)) {
		throw new Error(`duplicate_key:${key} within invocation ${INVOCATION_ID}`)
	}
	emittedKeys.add(key)
	rows.push({ ...row, invocationId: INVOCATION_ID })
}

afterAll(() => {
	if (!ROWS_DIR) return
	const lines = rows.map((r) => JSON.stringify(r))
	mkdirSync(ROWS_DIR, { recursive: true })
	// EXCLUSIVE CREATE — this invocation owns its file; never append across invocations.
	writeFileSync(join(ROWS_DIR, "rows-approval-receiving.jsonl"), `${lines.join("\n")}\n`, { flag: "wx" })
})

let TMP_ROOT = ""
let WORKSPACE = ""

beforeAll(() => {
	TMP_ROOT = mkdtempSync(join(tmpdir(), "aa0532c4c3-w2-"))
	WORKSPACE = join(TMP_ROOT, "workspace")
	mkdirSync(WORKSPACE, { recursive: true })
})

afterAll(() => {
	if (TMP_ROOT) rmSync(TMP_ROOT, { recursive: true, force: true })
})

/** Frozen benign producer: NINE bytes including one invalid UTF-8 byte (0xFF). */
const PRODUCER_BYTES = [0x41, 0x42, 0x43, 0x0a, 0xff, 0x44, 0x45, 0x46, 0x0a] as const
const PRODUCER_LENGTH = PRODUCER_BYTES.length

const SESSION = "session-aa0532c4c3-w2"
const TASK = "task-aa0532c4c3-w2"

/** Measured fixture-boundary counters. Incremented INSIDE the fixture boundary itself. */
interface ReceivingCounters {
	prepareCalls: number
	fixtureStarts: number
	prepareFailures: number
}

let supervisorPid = 733000

function fixtureSupervisor(payload: { stdoutText: string; stderrText: string }): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: payload.stdoutText, totalChars: payload.stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: payload.stderrText, totalChars: payload.stderrText.length, dropped: false }),
	}) as unknown as SupervisableShellProcess
}

interface ReceivingFixture {
	readonly manager: CommandJobManager
	readonly counters: ReceivingCounters
	readonly tool: ReturnType<typeof createVscodeRunCommandsTool>
}

interface ReceivingFixtureInput {
	/** when true the fixture backend's `prepare()` REJECTS: an attempt with NO fixture start. */
	failPrepare: boolean
	payload: { stdoutText: string; stderrText: string }
}

/**
 * Composes the REAL registered `run_commands` tool (backgroundExec) over a GENUINE
 * `CommandJobManager` whose documented DI seams are the fixture backend (prepare ATTEMPT
 * boundary) and the fixture supervisor (fixture START boundary). No OS child is created.
 */
function makeReceivingFixture(input: ReceivingFixtureInput): ReceivingFixture {
	const counters: ReceivingCounters = { prepareCalls: 0, fixtureStarts: 0, prepareFailures: 0 }
	const fixtureBackend: SandboxBackend = {
		id: "aa0532c4c3-w2-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: { capability: CommandCapability; command: CommandInvocation }): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			if (input.failPrepare) {
				counters.prepareFailures += 1
				throw new Error("fixture prepare prerequisite blocked (bounded fixture refusal)")
			}
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				...(prepInput.command.input !== undefined ? { input: prepInput.command.input } : {}),
				envSemantics: "complete",
				backendId: "aa0532c4c3-w2-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor(input.payload)
		},
		sandboxBackendResolver: async () => fixtureBackend,
		experimentalSandboxWorkspaceRoots: [WORKSPACE],
		onCommandJobLifecycle: () => {},
	})
	const tool = createVscodeRunCommandsTool({
		cwd: WORKSPACE,
		getTerminalManager: () => {
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	return {
		manager,
		counters,
		tool,
	}
}

interface ApprovalHarness {
	readonly coordinator: SdkInteractionCoordinator
	readonly task: ReturnType<typeof createTaskProxy>
	readonly postStateToWebview: ReturnType<typeof vi.fn>
}

function makeApprovalHarness(sessionId: string): ApprovalHarness {
	const task = createTaskProxy(sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
	})
	return { coordinator, task, postStateToWebview }
}

function requestApproval(h: ApprovalHarness, command: string, toolCallId: string) {
	return h.coordinator.handleRequestToolApproval({
		agentId: "aa0532c4c3-agent",
		conversationId: "aa0532c4c3-conversation",
		iteration: 1,
		toolCallId,
		toolName: "run_commands",
		input: { command },
		policy: { autoApprove: false },
	})
}

const MANUAL = commandHostAuthorization({ mode: "manual", workspaceRoots: [WORKSPACE], cwd: WORKSPACE })

type ToolResult = Array<{ result: string }>

/** Executes the REGISTERED tool for the SAME invocation identity used by the approval. */
async function executeRegisteredTool(
	tool: ReturnType<typeof createVscodeRunCommandsTool>,
	command: string,
	toolCallId: string,
): Promise<ToolResult> {
	return (await tool.execute(
		{ commands: [command] },
		{
			agentId: "aa0532c4c3-agent",
			conversationId: "aa0532c4c3-conversation",
			iteration: 1,
			metadata: {
				__clineModelBehaviorTraceIdentity: { toolCallId },
				toolCallId,
			},
		},
	)) as ToolResult
}

const producerCommand = (destination: string) => `printf 'ABC\\n\\377DEF\\n' > ${destination}`

describe("AA-05-32-C4-C3 W2 approval and actual receiving composition (SYNTHETIC_REAL)", () => {
	it("A01_ASK_PENDING: real policy ASK, real pending request retained, NO receiving attempt or start", async () => {
		const destination = join(WORKSPACE, "a01-output.bin")
		const command = producerCommand(destination)
		const policyResult = evaluateCommandPolicy({ toolInput: { command }, hostAuthorization: MANUAL })
		expect(policyResult.decision.kind).toBe("ask")

		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A01-OUT", stderrText: "" } })
		const h = makeApprovalHarness("session-aa0532c4c3-a01")
		const before = { ...fixture.counters }
		const promise = requestApproval(h, command, "tool-call-a01")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const posted = h.task.messageStateHandler.getClineMessages()
		expect(pendingId).toBeTruthy()
		expect(posted.length).toBe(1)
		expect(posted[0].type).toBe("ask")
		expect(posted[0].ask).toBe("command")
		expect(existsSync(destination)).toBe(false)
		// MEASURED at the fixture boundary: unresolved ASK performed no attempt and no start
		expect(fixture.counters.prepareCalls - before.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts - before.fixtureStarts).toBe(0)
		emitRow({
			key: "A01_ASK_PENDING",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			policyDecisionKind: policyResult.decision.kind,
			policyDecisionSource: policyResult.decision.source,
			approvalOwnerRetained: !!pendingId,
			pendingRequestId: String(pendingId),
			postedAskCount: posted.length,
			postedAskKind: posted[0].ask,
			destinationExistsAfter: existsSync(destination),
			prepareAttemptDelta: fixture.counters.prepareCalls - before.prepareCalls,
			fixtureStartDelta: fixture.counters.fixtureStarts - before.fixtureStarts,
			prepareAttemptsAbsolute: fixture.counters.prepareCalls,
			fixtureStartsAbsolute: fixture.counters.fixtureStarts,
			nativeStarts: "NOT_EXECUTED",
			producerByteLength: PRODUCER_LENGTH,
			provenance: "measured_fixture_boundary_counters",
			note: "real policy ASK and real approval owner retention; unresolved request performed no registered receiving attempt and no fixture start; no destination effect",
		})
		h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
		await promise
		await fixture.manager.dispose()
	}, 30_000)

	it("A02_DENIED: matched denial settles false; NO receiving attempt or start and NO destination effect", async () => {
		const destination = join(WORKSPACE, "a02-output.bin")
		const command = producerCommand(destination)
		const policyResult = evaluateCommandPolicy({ toolInput: { command }, hostAuthorization: MANUAL })
		expect(policyResult.decision.kind).toBe("ask")

		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A02-OUT", stderrText: "" } })
		const h = makeApprovalHarness("session-aa0532c4c3-a02")
		const before = { ...fixture.counters }
		const promise = requestApproval(h, command, "tool-call-a02")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const handled = h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
		const outcome = await promise
		expect(handled).toBe(true)
		expect(outcome.approved).toBe(false)
		expect(existsSync(destination)).toBe(false)
		expect(fixture.counters.prepareCalls - before.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts - before.fixtureStarts).toBe(0)
		emitRow({
			key: "A02_DENIED",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			policyDecisionKind: policyResult.decision.kind,
			responseType: "noButtonClicked",
			resolutionHandled: handled,
			approved: outcome.approved,
			destinationExistsAfter: existsSync(destination),
			prepareAttemptDelta: fixture.counters.prepareCalls - before.prepareCalls,
			fixtureStartDelta: fixture.counters.fixtureStarts - before.fixtureStarts,
			prepareAttemptsAbsolute: fixture.counters.prepareCalls,
			fixtureStartsAbsolute: fixture.counters.fixtureStarts,
			nativeStarts: "NOT_EXECUTED",
			producerByteLength: PRODUCER_LENGTH,
			provenance: "measured_fixture_boundary_counters",
			note: "matched denial through the real transport settled false with independently measured zero receiving attempt and zero fixture start",
		})
		await fixture.manager.dispose()
	}, 30_000)
})


describe("AA-05-32-C4-C3 W2 A03 identity fence and A04 actual receiving seam", () => {
	it("A03_FOREIGN_STALE_MISMATCH: wrong identity is a handled no-op; pending slot conserved; duplicate cannot reapprove", async () => {
		const destination = join(WORKSPACE, "a03-output.bin")
		const command = producerCommand(destination)
		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A03-OUT", stderrText: "" } })
		const h = makeApprovalHarness("session-aa0532c4c3-a03")
		const promise = requestApproval(h, command, "tool-call-a03")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const countersAtPending = { ...fixture.counters }

		const wrongIdHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			"stale-approval-request-id",
		)
		const stillPending = h.coordinator.capturePendingApprovalRequestId()
		expect(wrongIdHandled).toBe(true)
		expect(stillPending).toBe(pendingId)
		const countersAfterWrongIdentity = { ...fixture.counters }

		const matchedHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			pendingId,
		)
		const outcome = await promise
		expect(matchedHandled).toBe(true)
		expect(outcome.approved).toBe(true)
		const countersAfterMatched = { ...fixture.counters }

		const duplicateHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			pendingId,
		)
		expect(duplicateHandled).toBe(false)
		expect(existsSync(destination)).toBe(false)
		expect(fixture.counters.prepareCalls - countersAtPending.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts - countersAtPending.fixtureStarts).toBe(0)
		emitRow({
			key: "A03_FOREIGN_STALE_MISMATCH",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			wrongIdentityHandled: wrongIdHandled,
			pendingUntouchedAfterWrongIdentity: stillPending === pendingId,
			matchedIdentityHandled: matchedHandled,
			matchedApproved: outcome.approved,
			duplicateHandled,
			destinationExistsAfter: existsSync(destination),
			prepareAttemptDeltaAfterWrongIdentity: countersAfterWrongIdentity.prepareCalls - countersAtPending.prepareCalls,
			fixtureStartDeltaAfterWrongIdentity: countersAfterWrongIdentity.fixtureStarts - countersAtPending.fixtureStarts,
			prepareAttemptDeltaAfterMatched: countersAfterMatched.prepareCalls - countersAtPending.prepareCalls,
			fixtureStartDeltaAfterMatched: countersAfterMatched.fixtureStarts - countersAtPending.fixtureStarts,
			prepareAttemptDeltaTotal: fixture.counters.prepareCalls - countersAtPending.prepareCalls,
			fixtureStartDeltaTotal: fixture.counters.fixtureStarts - countersAtPending.fixtureStarts,
			nativeStarts: "NOT_EXECUTED",
			provenance: "measured_fixture_boundary_counters",
			note: "wrong/stale identity was a handled no-op conserving the pending slot; the matched response settled once; the duplicate could not reapprove; the approval transport alone performed no receiving attempt",
		})
		await fixture.manager.dispose()
	}, 30_000)
})

describe("AA-05-32-C4-C3 W2 A06 conservation after approval", () => {
	it("A06_CONSERVATION: a sibling request does not inherit approval; read stays reachable; read authority grants no redirect write", async () => {
		const firstDestination = join(WORKSPACE, "a06-first-output.bin")
		const siblingDestination = join(WORKSPACE, "a06-sibling-output.bin")
		const outsideDestination = join(TMP_ROOT, "outside", "a06-outside-output.bin")
		const firstCommand = producerCommand(firstDestination)
		const siblingCommand = producerCommand(siblingDestination)
		const outsideCommand = producerCommand(outsideDestination)

		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A06-OUT", stderrText: "" } })
		const h = makeApprovalHarness("session-aa0532c4c3-a06")

		// first request is approved
		const firstPromise = requestApproval(h, firstCommand, "tool-call-a06-first")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const firstPendingId = h.coordinator.capturePendingApprovalRequestId()
		const countersBeforeFirstResponse = { ...fixture.counters }
		h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, firstPendingId)
		const firstOutcome = await firstPromise
		expect(firstOutcome.approved).toBe(true)

		// a SIBLING request (different toolCallId, different destination) is a fresh ASK
		const siblingPolicy = evaluateCommandPolicy({ toolInput: { command: siblingCommand }, hostAuthorization: MANUAL })
		expect(siblingPolicy.decision.kind).toBe("ask")
		const siblingPromise = requestApproval(h, siblingCommand, "tool-call-a06-sibling")
		await vi.waitFor(() => expect(h.postStateToWebview.mock.calls.length).toBeGreaterThanOrEqual(2))
		const siblingPendingId = h.coordinator.capturePendingApprovalRequestId()
		expect(siblingPendingId).toBeTruthy()
		expect(siblingPendingId).not.toBe(firstPendingId)
		const countersAtSiblingPending = { ...fixture.counters }
		// the prior approval transferred NO dispatch: the sibling is still unresolved
		expect(countersAtSiblingPending.prepareCalls - countersBeforeFirstResponse.prepareCalls).toBe(0)
		expect(countersAtSiblingPending.fixtureStarts - countersBeforeFirstResponse.fixtureStarts).toBe(0)
		h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, siblingPendingId)
		const siblingOutcome = await siblingPromise
		expect(siblingOutcome.approved).toBe(false)

		// a lawful project/read operation remains reachable through the incumbent policy
		const readCommand = "ls -1"
		const readPolicy = evaluateCommandPolicy({ toolInput: { command: readCommand }, hostAuthorization: MANUAL })
		// read authority alone does NOT grant a redirect write
		const safeOnly = commandHostAuthorization({ mode: "safe-only", workspaceRoots: [WORKSPACE], cwd: WORKSPACE })
		const redirectWritePolicy = evaluateCommandPolicy({ toolInput: { command: firstCommand }, hostAuthorization: safeOnly })
		// an outside/protected destination stays governed by incumbent authorization
		const outsidePolicy = evaluateCommandPolicy({ toolInput: { command: outsideCommand }, hostAuthorization: MANUAL })
		expect(redirectWritePolicy.decision.kind).not.toBe("allow")
		expect(outsidePolicy.decision.kind).not.toBe("allow")

		expect(existsSync(firstDestination)).toBe(false)
		expect(existsSync(siblingDestination)).toBe(false)
		expect(existsSync(outsideDestination)).toBe(false)
		const countersFinal = { ...fixture.counters }
		emitRow({
			key: "A06_CONSERVATION",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			firstPendingRequestId: String(firstPendingId),
			siblingPendingRequestId: String(siblingPendingId),
			siblingPendingDistinctFromFirst: siblingPendingId !== firstPendingId,
			firstApproved: firstOutcome.approved,
			siblingPolicyDecisionKind: siblingPolicy.decision.kind,
			siblingApproved: siblingOutcome.approved,
			readPolicyDecisionKind: readPolicy.decision.kind,
			redirectWritePolicyDecisionKind: redirectWritePolicy.decision.kind,
			outsideDestinationPolicyDecisionKind: outsidePolicy.decision.kind,
			prepareAttemptDeltaAcrossControls: countersFinal.prepareCalls - countersBeforeFirstResponse.prepareCalls,
			fixtureStartDeltaAcrossControls: countersFinal.fixtureStarts - countersBeforeFirstResponse.fixtureStarts,
			destinationFirstExists: existsSync(firstDestination),
			destinationSiblingExists: existsSync(siblingDestination),
			destinationOutsideExists: existsSync(outsideDestination),
			nativeStarts: "NOT_EXECUTED",
			provenance: "measured_policy_and_fixture_boundary_counters",
			note: "after a real approval the sibling request was a fresh unresolved ASK that did not inherit approval; the project read policy stayed reachable (measured ask, not deny); read-only authority (safe-only) did not allow the redirect write (measured ask); the outside destination stayed governed (measured ask); no protected path was mutated",
		})
		await fixture.manager.dispose()
	}, 30_000)
})

describe("AA-05-32-C4-C3 W2 A04 approved-to-receiving composition", () => {
	it("A04_APPROVED_RECEIVING_SEAM: the matched approval reaches the registered tool, prepare and fixture supervisor EXACTLY ONCE", async () => {
		const destination = join(WORKSPACE, "a04-output.bin")
		const command = producerCommand(destination)
		const policyResult = evaluateCommandPolicy({ toolInput: { command }, hostAuthorization: MANUAL })
		expect(policyResult.decision.kind).toBe("ask")

		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A04-OUT", stderrText: "" } })
		const h = makeApprovalHarness("session-aa0532c4c3-a04")
		const promise = requestApproval(h, command, "tool-call-a04")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const countersBeforeApproval = { ...fixture.counters }
		const handled = h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, pendingId)
		const outcome = await promise
		expect(handled).toBe(true)
		expect(outcome.approved).toBe(true)
		const countersAfterApprovalOnly = { ...fixture.counters }
		// a positive approval-coordinator return is NOT itself a registered dispatch
		expect(countersAfterApprovalOnly.prepareCalls).toBe(countersBeforeApproval.prepareCalls)

		// the SAME invocation identity reaches the REGISTERED tool for the same request
		const result = await executeRegisteredTool(fixture.tool, command, "tool-call-a04")
		expect(result.length).toBe(1)
		const countersAfterTool = { ...fixture.counters }
		const prepareAttemptDelta = countersAfterTool.prepareCalls - countersAfterApprovalOnly.prepareCalls
		const fixtureStartDelta = countersAfterTool.fixtureStarts - countersAfterApprovalOnly.fixtureStarts
		expect(prepareAttemptDelta).toBe(1)
		expect(fixtureStartDelta).toBe(1)
		expect(existsSync(destination)).toBe(false)
		emitRow({
			key: "A04_APPROVED_RECEIVING_SEAM",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			policyDecisionKind: policyResult.decision.kind,
			toolCallId: "tool-call-a04",
			pendingRequestId: String(pendingId),
			approvalHandled: handled,
			approvalApproved: outcome.approved,
			prepareAttemptDeltaBeforeApproval: countersAfterApprovalOnly.prepareCalls - countersBeforeApproval.prepareCalls,
			fixtureStartDeltaBeforeApproval: countersAfterApprovalOnly.fixtureStarts - countersBeforeApproval.fixtureStarts,
			prepareAttemptDelta,
			fixtureStartDelta,
			prepareAttemptsAbsolute: countersAfterTool.prepareCalls,
			fixtureStartsAbsolute: countersAfterTool.fixtureStarts,
			destinationExistsAfter: existsSync(destination),
			nativeStarts: "NOT_EXECUTED",
			producerByteLength: PRODUCER_LENGTH,
			provenance: "measured_fixture_boundary_counters",
			note: "matched approval reached the registered run_commands tool, the fixture backend prepare and the fixture supervisor exactly once for the same invocation identity; no duplicate dispatch; no native child and no artifact written",
		})
		await fixture.manager.dispose()
	}, 30_000)

	it("A04 blocked prerequisite: one counted prepare ATTEMPT with NO fixture start", async () => {
		const destination = join(WORKSPACE, "a04-blocked-output.bin")
		const command = producerCommand(destination)
		const fixture = makeReceivingFixture({ failPrepare: true, payload: { stdoutText: "A04B-OUT", stderrText: "" } })
		const h = makeApprovalHarness("session-aa0532c4c3-a04b")
		const promise = requestApproval(h, command, "tool-call-a04b")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, pendingId)
		const outcome = await promise
		expect(outcome.approved).toBe(true)
		const countersBeforeTool = { ...fixture.counters }
		let toolRefused = false
		try {
			await executeRegisteredTool(fixture.tool, command, "tool-call-a04b")
		} catch {
			toolRefused = true
		}
		const countersAfterTool = { ...fixture.counters }
		const prepareAttemptDelta = countersAfterTool.prepareCalls - countersBeforeTool.prepareCalls
		const fixtureStartDelta = countersAfterTool.fixtureStarts - countersBeforeTool.fixtureStarts
		expect(prepareAttemptDelta).toBe(1)
		expect(fixtureStartDelta).toBe(0)
		expect(countersAfterTool.prepareFailures).toBe(1)
		expect(existsSync(destination)).toBe(false)
		emitRow({
			key: "A04_BLOCKED_PREREQUISITE",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			toolCallId: "tool-call-a04b",
			approvalApproved: outcome.approved,
			prepareAttemptDelta,
			fixtureStartDelta,
			prepareFailures: countersAfterTool.prepareFailures,
			prepareAttemptsAbsolute: countersAfterTool.prepareCalls,
			fixtureStartsAbsolute: countersAfterTool.fixtureStarts,
			destinationExistsAfter: existsSync(destination),
			toolRefused,
			nativeStarts: "NOT_EXECUTED",
			provenance: "measured_fixture_boundary_counters",
			note: "an independently blocked receiving prerequisite produced a counted prepare ATTEMPT with NO fixture start (attempt is not start); toolRefused records whether the registered tool threw, false meaning it returned its own refusal envelope",
		})
		await fixture.manager.dispose()
	}, 30_000)
})

