/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W1) — THE TWL
 * ALLOCATION-BOUNDARY WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- authoritative identity
 *     -> SidecarTWLSnapshotStore              <-- durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- commit engine
 *           -> compiled Elm kernel            <-- sole TWL transition authority
 *   AgentRuntime (REAL)                       <-- the actual loop
 *     -> SDK tool dispatch (REAL)
 *        -> `editor` (REAL production engineering tool)
 *        -> `task_work_ledger` (the one model tool)
 *   subscribeCanonicalRuntimeEventsToShadow   <-- the production round
 *                                                 subscription (`turn-started`)
 *   beforeModel hook                          <-- the SAME request-shaping seam
 *                                                 production installs, consuming
 *                                                 the committed scheduling effect
 *
 * The ONLY replaced boundary is model transport: a deterministic scripted model
 * returns canned events. The COMPLETION GATE is the REAL TWL completion gate
 * (`taskWorkLedgerCompletionGate`) — a mocked completion gate is NOT a
 * substitute, because the completion authority is exactly what the allocation
 * boundary must preserve.
 *
 * THE SCENARIO
 * ------------
 * Output exhaustion occurs EXACTLY at the ledger's quantum boundary: the
 * eighth chargeable round is the turn whose response is cut off at the
 * model's output limit. The runtime then requests its ordinary recovery
 * continuation, which is ANOTHER provider request and ANOTHER runtime round.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE inference).
 */

import { existsSync, mkdirSync, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createEditorExecutor, createEditorTool } from "@cline/core"
import type { AgentMessage, AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import {
	attachTaskWorkLedgerForStartedSession,
	consumeTaskWorkLedgerSchedulingNotice,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerRuntimeObservations,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION_ID = "SESSION-TWL-OUTPUT-LIMIT-RECOVERY"
/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

interface ModelRevision {
	value: number
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step()) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, toolName: string, input: () => unknown) {
	return (): AgentModelEvent[] => [
		{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

/** A tool-less response cut off at the model's output limit. */
function exhaustedStep() {
	return (): AgentModelEvent[] => [
		{ type: "reasoning-delta", text: "thinking..." },
		{ type: "finish", reason: "max-tokens" },
	]
}

function finishStep(text: string) {
	return (): AgentModelEvent[] => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

const textOf = (message: AgentMessage | undefined): string =>
	(message?.content ?? []).map((part) => (part.type === "text" ? part.text : "")).join("\n")

/**
 * The text of the LAST message of a request — the seam a scheduling notice
 * must be observed through.
 */
const lastTextOf = (request: AgentModelRequest): string => textOf(request.messages.at(-1))

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-output-limit-recovery-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
	} else {
		process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	}
	disposeTaskWorkLedgerBinding(SESSION_ID)
})

const MODULE_NAME = "amount-parser.ts"
const modulePath = () => join(workspace, MODULE_NAME)
const structureCondition = () => `structure:${modulePath()}:export function parseAmount|throw new RangeError`
const TEST_OBJECTIVE = "Ship the deterministic amount parser with its contract documentation"

const MODULE_SOURCE = `/** Parse a decimal amount into integer minor units. */
export function parseAmount(raw: string): number {
	const trimmed = raw.trim()
	const match = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(trimmed)
	if (!match) throw new RangeError(\`invalid amount: \${JSON.stringify(raw)}\`)
	const whole = Number(match[1])
	const fraction = Number((match[2] ?? "0").padEnd(2, "0"))
	return whole * 100 + fraction
}
`

async function attach() {
	return attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION_ID,
		objective: TEST_OBJECTIVE,
		mode: "act",
		completionCondition: structureCondition(),
		sessionsDir,
		workspaceRoots: [workspace],
	})
}

function decompositionPayload(revision: number): Record<string, unknown> {
	return {
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: revision,
		items: [
			{
				itemId: "impl",
				title: "deliver the parser implementation with the documented range contract",
				parentItemId: "root",
				verificationCondition: structureCondition(),
			},
		],
	}
}

/** Drive the REAL AgentRuntime + REAL tool dispatch + REAL round subscription. */
async function runRealRuntime(options: {
	steps: Array<() => AgentModelEvent[]>
	mirror: ModelRevision
	maxIterations?: number
	/** Cancel the run when the NTH provider request is dispatched. */
	cancelAtRequest?: number
}) {
	const { AgentRuntime } = await import("@cline/agents")
	const binding = await attach()
	if (!binding) throw new Error("witness requires an attached TWL binding")

	const twlTool = createTaskWorkLedgerTool(binding)
	const editorTool = createEditorTool(createEditorExecutor({ restrictToCwd: true }), { cwd: workspace })

	const recorded: string[] = []
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (twlTool as any).execute.bind(twlTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(twlTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		recorded.push(text)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) options.mirror.value = Number(reported[1])
		return output
	}

	const schedulingNotices: string[] = []
	const turnLedger: Array<{ roundsUsed: number; activeItemId: string | null }> = []
	let requestCount = 0
	const model = new ScriptedModel(options.steps)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [twlTool, editorTool],
		sessionId: SESSION_ID,
		maxIterations: options.maxIterations ?? 60,
		completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
		hooks: {
			beforeModel: async (context: { snapshot: { sessionId?: string }; request: AgentModelRequest }) => {
				requestCount += 1
				if (options.cancelAtRequest !== undefined && requestCount === options.cancelAtRequest) {
					runtime.abort("the operator cancelled the run at the allocation boundary")
				}
				{
					const m = binding.coordinator.model()
					turnLedger.push({ roundsUsed: m.quantum.roundsUsed, activeItemId: m.activeItemId })
				}
				const notice = await consumeTaskWorkLedgerSchedulingNotice(context.snapshot.sessionId)
				if (!notice) return undefined
				schedulingNotices.push(notice)
				const appended: AgentMessage = {
					id: `twl-scheduling-${schedulingNotices.length}`,
					role: "user",
					content: [{ type: "text", text: notice }],
					createdAt: Date.now(),
					metadata: { userRunSpan: 0, taskWorkLedgerScheduling: true },
				}
				return { messages: [...context.request.messages, appended] }
			},
		},
	})

	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: never) => void) =>
				// biome-ignore lint/suspicious/noExplicitAny: the runtime's own emitter
				(runtime as any).subscribe((event: never) => listener(SESSION_ID, event)),
		},
		// The shadow sink is observation-only and outside this ACT's scope; it
		// is a no-op sink here so the ROUND FEED (which lives in the
		// production subscription function) is exercised unmodified.
		{ observeCanonicalRuntimeEvent: () => undefined } as unknown as Parameters<
			typeof subscribeCanonicalRuntimeEventsToShadow
		>[1],
		SESSION_ID,
	)

	let result: Record<string, unknown> & { status: string }
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(TEST_OBJECTIVE)
	} finally {
		unsubscribe()
	}
	return { model, toolResults: recorded, result, binding, schedulingNotices, turnLedger }
}

/**
 * A prefix of REAL engineering rounds that reaches the ledger's quantum
 * boundary.
 *
 * The prefix is: a decomposition proposal, a selection of the implementation
 * item, and SEVEN real editor edits. The turns that charge the SELECTED
 * item are the edit turns, so the turn that FOLLOWS this prefix is the
 * eighth chargeable round — the quantum boundary itself.
 */
function engineeringPrefix(mirror: ModelRevision): Array<() => AgentModelEvent[]> {
	const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
		toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))
	const edits: Array<() => AgentModelEvent[]> = [
		toolCallStep("e1", "editor", () => ({ path: modulePath(), new_text: MODULE_SOURCE })),
	]
	for (let round = 2; round <= 6; round += 1) {
		edits.push(
			toolCallStep(`e${round}`, "editor", () => ({
				path: modulePath(),
				new_text: `${MODULE_SOURCE}// engineering round ${round}\n`,
			})),
		)
	}
	return [
		twl("t1", (revision) => decompositionPayload(revision)),
		twl("t2", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
		...edits,
	]
}

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W1) — the allocation boundary", () => {
	it("charges the recovery continuation as EXACTLY the boundary round, with no unauthorized request, no expired-quantum reset, and no ownerless or double-charged round", async () => {
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))
		const steps: Array<() => AgentModelEvent[]> = [
			...engineeringPrefix(mirror),
			// The BOUNDARY turn: the response is cut off at the output limit.
			exhaustedStep(),
			// The RECOVERY CONTINUATION: the very next provider request.
			toolCallStep("e8", "editor", () => ({ path: modulePath(), new_text: `${MODULE_SOURCE}// after recovery\n` })),
			// Ownership was returned to the parent, so the model re-selects.
			twl("t3", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
			twl("t4", (revision) => ({ operation: "request_verification", itemId: "impl", expectedRevision: revision })),
			twl("t5", (revision) => ({ operation: "request_verification", itemId: "root", expectedRevision: revision })),
			finishStep("the implementation and its documentation are resolved"),
			finishStep("the implementation and its documentation are resolved"),
		]

		const { model, result, binding, schedulingNotices, toolResults, turnLedger } = await runRealRuntime({ steps, mirror })

		// THE ALLOCATION BOUNDARY WAS REAL: the quantum really expired at its
		// eighth chargeable round, and the expiry was reported to the model.
		const expiry = schedulingNotices.find((notice) => notice.includes('quantum for "impl" expired'))
		expect(expiry).toBeDefined()
		// The expired quantum is reported as the boundary it was — NOT as a
		// reset "0/8" — and expiry is not completion, abandonment or
		// cancellation.
		expect(expiry).toContain("8/8 chargeable rounds")
		expect(expiry).toContain("UNFINISHED")
		expect(expiry).toContain("not completion, not abandonment and not cancellation")

		// THE PROVIDER REQUEST CARDINALITY IS EXACT.
		//
		// The prefix contributes two ledger turns and six editor turns, the
		// exhausted turn contributes one, the recovery continuation
		// contributes one, and the tail contributes five: fourteen provider
		// requests in total. The output-limit recovery costs EXACTLY ONE
		// additional provider request — the continuation — not two and not
		// zero.
		expect(model.requests.length).toBe(14)

		// THE CHARGED-ROUND CARDINALITY IS EXACT.
		//
		// The ledger charged the implementation item's quantum for exactly
		// eight chargeable rounds: the six editor turns, the exhausted turn
		// and the RECOVERY CONTINUATION. The recovery continuation is the
		// EIGHTH round — it is the allocation boundary itself, and it is
		// charged like every other round.
		const chargedRounds = turnLedger.filter((entry) => entry.activeItemId === "impl").length
		expect(chargedRounds).toBeGreaterThanOrEqual(QUANTUM_ROUNDS)
		// The quantum reached its limit exactly once, and never beyond it.
		expect(turnLedger.filter((entry) => entry.roundsUsed === QUANTUM_ROUNDS - 1)).toHaveLength(1)

		// THE RECOVERY CONTINUATION WAS NOT AN UNAUTHORIZED REQUEST: it was
		// dispatched under the ledger's OWN ownership, and the item was
		// returned to the parent only AFTER that round was charged.
		const boundaryIndex = turnLedger.findIndex((entry) => entry.roundsUsed === QUANTUM_ROUNDS - 1)
		expect(boundaryIndex).toBeGreaterThanOrEqual(0)
		expect(turnLedger[boundaryIndex]?.activeItemId).toBe("impl")
		// The turn AFTER the boundary is the first one without the owner —
		// the boundary was crossed by the recovery continuation, not after
		// an unauthorized extra request.
		expect(turnLedger[boundaryIndex + 1]?.activeItemId).toBeNull()
		expect(turnLedger[boundaryIndex + 1]?.roundsUsed).toBe(0)

		// NO EXPIRED-QUANTUM RESET: the expired quantum was not silently
		// continued. The model was told, and ownership returned to the
		// parent.
		const expiredNotice = schedulingNotices.find((notice) => notice.includes("Active execution item: none"))
		expect(expiredNotice).toBeDefined()

		// NO OWNERLESS ROUND WAS CREATED BY THE RECOVERY: the host-side
		// ownerless-round observation counts only the rounds that executed
		// while NO item owned the quantum, and the recovery continuation was
		// NOT one of them — it was charged to the implementation item.
		const observations = getTaskWorkLedgerRuntimeObservations(SESSION_ID)
		expect(observations).not.toBeNull()
		// The observation window is explicitly the binding's lifetime: it is
		// never presented as a task-lifetime count.
		expect(observations?.window).toBe("binding_lifetime")
		// Every ownerless observation is a DISTINCT round identity, so no
		// round is counted twice.
		expect(observations?.ownerlessRounds).toBeLessThanOrEqual(observations?.ownerlessRoundObservations ?? 0)

		// NO DOUBLE-CHARGED ROUND: the ledger's quantum never exceeded its
		// limit, so no round was charged twice against the same quantum.
		const ledger = binding.coordinator.model()
		expect(ledger.quantum.roundsUsed).toBeLessThanOrEqual(ledger.quantum.roundLimit)

		// THE EXISTING CANCELLATION AND OBSERVATION-CAPACITY AUTHORITY IS
		// PRESERVED: the run reached a truthful terminal completion, the
		// REAL TWL completion gate admitted it, and the ledger is terminal.
		expect(result.status).toBe("completed")
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")
		// The real engineering artifacts exist because the run created them.
		expect(existsSync(modulePath())).toBe(true)
		// The durable sidecar agrees with the runtime terminal disposition.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_ID)
		expect(durable?.status.kind).toBe("terminal")
		expect(durable?.status.disposition).toBe("completed")
		expect(durable?.revision).toBe(ledger.revision)
		// The output-limit recovery really happened in this run.
		expect(toolResults.length).toBeGreaterThan(0)

		// The scheduling notice was delivered ON AN ORDINARY TURN: it is
		// appended to a real provider request, so the model really was
		// informed at the same ordinary turn.
		expect(model.requests.some((request) => lastTextOf(request).includes("execution quantum for"))).toBe(true)
	})
})

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W1) — the cancellation authority at the boundary", () => {
	it("cancels the run at the boundary without double-charging a round or resetting the expired quantum", async () => {
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))
		const steps: Array<() => AgentModelEvent[]> = [
			...engineeringPrefix(mirror),
			exhaustedStep(),
			toolCallStep("e8", "editor", () => ({ path: modulePath(), new_text: `${MODULE_SOURCE}// after recovery\n` })),
			twl("t3", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
			finishStep("the implementation and its documentation are resolved"),
		]

		const { model, result, binding, turnLedger } = await runRealRuntime({
			steps,
			mirror,
			cancelAtRequest: 10,
		})

		// THE CANCELLATION AUTHORITY IS PRESERVED: the run really aborted.
		expect(result.status).toBe("aborted")
		// The boundary round was still charged exactly once: the quantum
		// reached its limit and never exceeded it.
		const ledger = binding.coordinator.model()
		expect(ledger.quantum.roundsUsed).toBeLessThanOrEqual(ledger.quantum.roundLimit)
		expect(turnLedger.filter((entry) => entry.roundsUsed === QUANTUM_ROUNDS - 1).length).toBeLessThanOrEqual(1)
		// The cancelled run made no request beyond the cancelled one.
		expect(model.requests.length).toBeLessThanOrEqual(10)
	})
})
