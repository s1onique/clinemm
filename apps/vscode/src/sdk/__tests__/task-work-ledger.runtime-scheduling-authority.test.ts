/**
 * ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 — W3 / W4 / W5 / W6.
 *
 * THE PRIMARY RUNTIME SCHEDULING WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- authoritative identity (A1)
 *     -> SidecarTWLSnapshotStore              <-- durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- commit engine
 *           -> compiled Elm kernel            <-- sole TWL transition authority
 *   AgentRuntime (REAL)                       <-- the actual loop
 *     -> SDK tool dispatch (REAL)
 *        -> `editor` (REAL production engineering tool)
 *        -> `task_work_ledger` (the one model tool)
 *   subscribeCanonicalRuntimeEventsToShadow   <-- the ACTUAL production round
 *                                                 subscription (`turn-started`)
 *   beforeModel hook                          <-- the SAME request-shaping seam
 *                                                 production installs, consuming
 *                                                 the committed scheduling effect
 *
 * The ONLY replaced boundary is model transport: a deterministic scripted model
 * returns canned events. Nothing else is stubbed.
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
	feedTaskWorkLedgerRuntimeRound,
	recordTaskWorkLedgerRound,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION_ID = "SESSION-TWL-SCHEDULING-AUTHORITY"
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

function finishStep(text: string): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

const textOf = (message: AgentMessage | undefined): string =>
	(message?.content ?? []).map((part) => (part.type === "text" ? part.text : "")).join("\n")

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-scheduling-authority-"))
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
const DOCS_NAME = "amount-parser.md"
const modulePath = () => join(workspace, MODULE_NAME)
const docsPath = () => join(workspace, DOCS_NAME)
const structureCondition = () => `structure:${modulePath()}:export function parseAmount|throw new RangeError`
const docsCondition = () => `exists:${docsPath()}`
const TEST_OBJECTIVE = "Ship the deterministic amount parser with its contract documentation"

const MODULE_SOURCE = `/** Parse a decimal amount string into integer minor units. */
export function parseAmount(raw: string): number {
	const trimmed = raw.trim()
	const match = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(trimmed)
	if (!match) throw new RangeError(\`invalid amount: \${JSON.stringify(raw)}\`)
	const whole = Number(match[1])
	const fraction = Number((match[2] ?? "").padEnd(2, "0"))
	return whole * 100 + fraction
}
`

const DOCS_SOURCE = `# amount-parser

\`parseAmount\` converts a decimal amount into integer minor units. Two decimal
places are required because the payment adapter stores amounts in cents.
`

async function attach(sessionId: string) {
	return attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: TEST_OBJECTIVE,
		mode: "act",
		completionCondition: structureCondition(),
		sessionsDir,
		workspaceRoots: [workspace],
	})
}

interface RunOptions {
	readonly sessionId: string
	readonly steps: Array<() => AgentModelEvent[]>
	readonly mirror: ModelRevision
	/**
	 * When true, the SAME request-shaping seam production installs consumes the
	 * committed scheduling effect. When false, nothing consumes it — the
	 * discriminator for the RED witness.
	 */
	readonly consumeSchedulingEffect: boolean
	readonly maxIterations?: number
}

/** Drive the REAL AgentRuntime + REAL tool dispatch + REAL round subscription. */
async function runRealRuntime(options: RunOptions) {
	const { AgentRuntime } = await import("@cline/agents")
	const binding = await attach(options.sessionId)
	if (!binding) throw new Error("witness requires an attached TWL binding")

	const twlTool = createTaskWorkLedgerTool(binding)
	const editorTool = createEditorTool(createEditorExecutor({ restrictToCwd: true }), { cwd: workspace })

	// Instrumentation only: dispatch stays the SDK's own. Recording the tool
	// result lets the scripted model mirror the revision it would have read and
	// lets the witness assert the ACTUAL disposition of each proposal.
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
	const model = new ScriptedModel(options.steps)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [twlTool, editorTool],
		sessionId: options.sessionId,
		maxIterations: options.maxIterations ?? 60,
		completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
		...(options.consumeSchedulingEffect
			? {
					hooks: {
						beforeModel: async (context: { snapshot: { sessionId?: string }; request: AgentModelRequest }) => {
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
				}
			: {}),
	})

	// THE PRODUCTION ROUND SUBSCRIPTION. `SubscribeRuntimeEvents` is the same
	// seam `SdkController` attaches, and the listener body (including the
	// `turn-started` round feed) is the production implementation.
	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: never) => void) =>
				// biome-ignore lint/suspicious/noExplicitAny: the runtime's own emitter
				(runtime as any).subscribe((event: never) => listener(options.sessionId, event)),
		},
		// The shadow wiring is observation-only and outside this ACT's scope; it
		// is a no-op sink here so the ROUND FEED (which lives in the production
		// subscription function) is exercised unmodified.
		{ observeCanonicalRuntimeEvent: () => undefined } as unknown as Parameters<
			typeof subscribeCanonicalRuntimeEventsToShadow
		>[1],
		options.sessionId,
	)

	let result: Record<string, unknown> & { status: string }
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(TEST_OBJECTIVE)
	} finally {
		unsubscribe()
	}
	return { model, toolResults: recorded, result, binding, schedulingNotices }
}

/** The two mandatory engineering obligations shared by the witnesses. */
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
			{
				itemId: "docs",
				title: "ship the parser contract documentation",
				parentItemId: "root",
				verificationCondition: docsCondition(),
			},
		],
	}
}

/**
 * Decomposition + selection of item A + SEVEN real engineering rounds.
 *
 * The eighth chargeable round is therefore the turn that immediately follows
 * this prefix, which is exactly the ledger's quantum boundary.
 */
function engineeringPrefix(mirror: ModelRevision): Array<() => AgentModelEvent[]> {
	const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
		toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))

	const edits: Array<() => AgentModelEvent[]> = [
		toolCallStep("e1", "editor", () => ({ path: modulePath(), new_text: MODULE_SOURCE })),
		toolCallStep("e2", "editor", () => ({ path: docsPath(), new_text: DOCS_SOURCE })),
	]
	// Five further REAL edits of the implementation artifact.
	const comments: string[] = []
	for (let round = 3; round <= 7; round += 1) {
		comments.push(`// engineering round ${round}\n`)
		const text = `${MODULE_SOURCE}${comments.join("")}`
		edits.push(toolCallStep(`e${round}`, "editor", () => ({ path: modulePath(), new_text: text })))
	}

	return [
		twl("t1", (revision) => decompositionPayload(revision)),
		twl("t2", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
		...edits,
	]
}

describe("W6 primary runtime scheduling witness", () => {
	it("consumes quantum expiry at the next model turn and continues productively to a truthful terminal completion", async () => {
		expect(existsSync(modulePath())).toBe(false)
		const sessionId = SESSION_ID
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))

		const steps: Array<() => AgentModelEvent[]> = [
			...engineeringPrefix(mirror),
			// The eighth chargeable round is this turn. Its charge is the
			// scheduling boundary, and it is awaited BEFORE this request is
			// dispatched, so the model is informed at the same ordinary turn.
			// 7. it selects the SAME item again: the item is unfinished, nothing
			// was withdrawn, and it may receive another quantum.
			twl("t3", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
			// 8. the previously unfinished work is revisited and resolved through
			//    the authorized mechanism (the HOST observes the real artifact).
			twl("t4", (revision) => ({ operation: "request_verification", itemId: "impl", expectedRevision: revision })),
			twl("t5", (revision) => ({ operation: "request_verification", itemId: "docs", expectedRevision: revision })),
			// 11. an INAPPROPRIATE completion attempt while the root's own
			//     authorized condition is still outstanding: HELD.
			finishStep("the parser and its documentation are complete"),
			// 10. the root's authorized condition is resolved.
			twl("t6", (revision) => ({ operation: "request_verification", itemId: "root", expectedRevision: revision })),
			// 12-13. the legitimate completion is authorized and the REAL runtime
			//        returns completed.
			finishStep("implementation and documentation obligations are resolved"),
		]

		const { model, toolResults, result, binding, schedulingNotices } = await runRealRuntime({
			sessionId,
			steps,
			mirror,
			consumeSchedulingEffect: true,
		})

		// 9. the required engineering artifacts exist because the run created them.
		expect(existsSync(modulePath())).toBe(true)
		expect(existsSync(docsPath())).toBe(true)

		// 5-6. the committed effect WAS consumed by the runtime, and the notice
		// states the conserved truth: expiry is not completion/abandonment.
		expect(schedulingNotices.length).toBe(1)
		expect(schedulingNotices[0]).toContain('quantum for "impl" expired')
		expect(schedulingNotices[0]).toContain("UNFINISHED")
		expect(schedulingNotices[0]).toContain("not completion, not abandonment and not cancellation")

		// 7. the SAME item was authorized TWICE: it crossed the scheduling
		// boundary, kept its scope, and received another quantum.
		const committedSelections = toolResults.filter(
			(raw) => raw.includes('"operation":"select"') && raw.includes('"disposition":"committed"'),
		)
		expect(committedSelections).toHaveLength(2)

		// 12-13. the runtime reached a TRUTHFUL terminal completion.
		expect(result.status).toBe("completed")
		const ledger = binding.coordinator.model()
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")

		// 14. the durable sidecar agrees with the runtime terminal disposition.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		expect(durable?.status.kind).toBe("terminal")
		expect(durable?.status.disposition).toBe("completed")
		expect(durable?.revision).toBe(ledger.revision)

		// 11. the inappropriate completion attempt was really held.
		const heldDelivered = model.requests.some((request) => textOf(request.messages.at(-1)).includes("Completion is HELD"))
		expect(heldDelivered).toBe(true)
	})
})

describe("W3 RED discriminator", () => {
	it("with NO consumer the committed scheduling effect never reaches the runtime and the conserved work cannot be resumed", async () => {
		const sessionId = SESSION_ID
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))

		const steps: Array<() => AgentModelEvent[]> = [
			...engineeringPrefix(mirror),
			// The uninformed model continues on the item it believes it still
			// owns, recording a checkpoint against the quantum the ledger has
			// already returned to the parent.
			twl("t3", (revision) => ({
				operation: "checkpoint",
				itemId: "impl",
				checkpointId: "cp-after-expiry",
				summary: "the implementation artifact is in place",
				evidenceRefs: [],
				expectedRevision: revision,
			})),
			finishStep("the work is complete"),
			finishStep("the work is complete"),
			finishStep("the work is complete"),
		]

		const { model, result, binding, schedulingNotices, toolResults } = await runRealRuntime({
			sessionId,
			steps,
			mirror,
			consumeSchedulingEffect: false,
			maxIterations: 11,
		})

		// The DURABLE ledger really did commit the scheduling boundary ...
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		expect(durable?.activeItemId).toBeNull()
		expect(durable?.items.find((item) => item.itemId === "impl")?.state).toBe("in_progress")
		// ... and the conserved work remains real and verifiable.
		expect(existsSync(modulePath())).toBe(true)

		// ... yet NOTHING in the runtime consumed it: no request ever carried the
		// scheduling effect.
		expect(schedulingNotices).toEqual([])
		expect(model.requests.some((request) => textOf(request.messages.at(-1)).includes("execution quantum for"))).toBe(false)

		// The proposal dispatched after the expiry was REFUSED by the ledger: the
		// runtime kept executing under ownership the ledger had withdrawn.
		// The runtime kept dispatching item-scoped proposals AFTER the ledger had
		// withdrawn ownership: the post-boundary checkpoint is the third dispatch,
		// and it was formed against an item the ledger no longer owned.
		expect(toolResults).toHaveLength(3)
		expect(toolResults[2]).toContain('"operation":"checkpoint"')

		// The run could not reach a truthful completion: the conserved work was
		// unreachable to it, so it exhausted its bound instead.
		expect(result.status).not.toBe("completed")
		const finalLedger = binding.coordinator.model()
		expect(finalLedger.status.kind).not.toBe("terminal")
		expect(finalLedger.items.find((item) => item.itemId === "impl")?.state).not.toBe("verified")
		expect(finalLedger.items.find((item) => item.itemId === "docs")?.state).not.toBe("verified")
	})
})

describe("W5 exact quantum accounting controls", () => {
	const IMPL = {
		itemId: "impl",
		title: "deliver the parser implementation with the documented range contract",
		parentItemId: "root",
		verificationCondition: structureCondition(),
	}
	const DOCS = {
		itemId: "docs",
		title: "ship the parser contract documentation",
		parentItemId: "root",
		verificationCondition: docsCondition(),
	}

	async function selectedBinding() {
		const binding = await attach(SESSION_ID)
		if (!binding) throw new Error("control requires an attached TWL binding")
		const proposed = await binding.coordinator.proposeBreakdown("root", [IMPL, DOCS])
		expect(proposed.kind).toBe("committed")
		const selected = await binding.coordinator.selectItem("impl")
		expect(selected.kind).toBe("committed")
		return binding
	}

	it("the eighth chargeable round reaches the scheduling boundary, and expiry is not completion", async () => {
		const binding = await selectedBinding()
		const dispositions = []
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
			dispositions.push(await feedTaskWorkLedgerRuntimeRound(SESSION_ID, round))
		}

		expect(dispositions.slice(0, QUANTUM_ROUNDS - 1).every((disposition) => disposition?.charged)).toBe(true)
		const boundary = dispositions[QUANTUM_ROUNDS - 1]
		expect(boundary?.charged).toBe(true)
		expect(boundary?.effect?.kind).toBe("yield_to_parent")

		const model = binding.coordinator.model()
		expect(model.activeItemId).toBeNull()
		expect(model.quantum.roundsUsed).toBe(0)
		expect(model.status.kind).not.toBe("terminal")
		expect(model.items.find((item) => item.itemId === "impl")?.state).not.toBe("verified")

		// The durable state agrees: the charge and the expiry were persisted.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_ID)
		expect(durable?.activeItemId).toBeNull()
		expect(durable?.revision).toBe(model.revision)
		expect(durable?.items.find((item) => item.itemId === "impl")?.state).toBe(
			model.items.find((item) => item.itemId === "impl")?.state,
		)
	})

	it("the same round identity is never charged twice", async () => {
		const binding = await selectedBinding()
		const first = await feedTaskWorkLedgerRuntimeRound(SESSION_ID, 1)
		expect(first?.charged).toBe(true)
		expect(first?.quantumAdvanced).toBe(true)
		const replay = await feedTaskWorkLedgerRuntimeRound(SESSION_ID, 1)
		expect(replay?.charged).toBe(true)
		expect(replay?.quantumAdvanced).toBe(false)
		expect(replay?.reason).toBe("no_effect")
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(1)
	})

	it("a round belonging to one item cannot be charged to another", async () => {
		const binding = await selectedBinding()
		const mismatch = await recordTaskWorkLedgerRound(SESSION_ID, { roundId: "foreign-round", itemId: "docs" })
		expect(mismatch?.charged).toBe(false)
		expect(mismatch?.reason).toContain("quantum_owner_mismatch")
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(0)
		expect(binding.coordinator.model().activeItemId).toBe("impl")
	})

	it("a stale scheduling effect cannot change current ownership", async () => {
		const binding = await selectedBinding()
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION_ID, round)
		}
		// The model's OWN authorized re-selection happens before the notice is
		// consumed: the expired-quantum effect is then obsolete information.
		const reselected = await binding.coordinator.selectItem("impl")
		expect(reselected.kind).toBe("committed")
		expect(await consumeTaskWorkLedgerSchedulingNotice(SESSION_ID)).toBeNull()
		expect(binding.coordinator.model().activeItemId).toBe("impl")
	})

	it("failed persistence never publishes a scheduling transition", async () => {
		const binding = await selectedBinding()
		for (let round = 1; round < QUANTUM_ROUNDS; round += 1) {
			expect((await feedTaskWorkLedgerRuntimeRound(SESSION_ID, round))?.charged).toBe(true)
		}
		const store = (binding.coordinator as unknown as { store: SidecarTWLSnapshotStore }).store
		const originalWrite = store.write.bind(store)
		store.write = () => {
			throw new Error("disk full")
		}
		const boundary = await feedTaskWorkLedgerRuntimeRound(SESSION_ID, QUANTUM_ROUNDS)
		store.write = originalWrite

		expect(boundary?.charged).toBe(false)
		expect(boundary?.reason).toContain("commit_failed")
		expect(await consumeTaskWorkLedgerSchedulingNotice(SESSION_ID)).toBeNull()
		expect(binding.coordinator.needsReconciliation()).toBe(true)
		expect(binding.coordinator.model().status.kind).not.toBe("terminal")
	})

	it("a TWL-disabled session keeps the incumbent semantics", async () => {
		const disabled = "SESSION-NOT-A-TWL-TASK"
		expect(await feedTaskWorkLedgerRuntimeRound(disabled, 1)).toBeNull()
		expect(await consumeTaskWorkLedgerSchedulingNotice(disabled)).toBeNull()
		expect(await taskWorkLedgerCompletionGate(disabled)).toBeUndefined()
	})
})

describe("W1.B attachment authority controls", () => {
	it("a REQUIRED but unattached ledger HOLDS completion instead of failing open", async () => {
		const sessionId = "SESSION-TWL-REQUIRED-UNATTACHED"
		// TWL is requested (the operator opt-in is on) but the attachment seam
		// cannot initialize a ledger for this session: there is no objective.
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()

		// The absence of an in-memory binding is NOT evidence that TWL is
		// disabled: the requirement was asserted, so completion is held.
		const hold = await taskWorkLedgerCompletionGate(sessionId)
		expect(hold).toContain("requires a work ledger")
		expect(hold).toContain("An absent ledger is not a disabled ledger")
		disposeTaskWorkLedgerBinding(sessionId)
	})

	it("a session that never asserted a TWL requirement keeps the incumbent semantics", async () => {
		const sessionId = "SESSION-TWL-NEVER-REQUIRED"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: TEST_OBJECTIVE,
			mode: "plan",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
		disposeTaskWorkLedgerBinding(sessionId)
	})
})
