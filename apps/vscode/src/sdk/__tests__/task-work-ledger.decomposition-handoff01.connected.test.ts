/**
 * ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 — W4-M connected runtime witness.
 *
 * WHAT IS REAL, AND WHAT IS NOT
 * ----------------------------
 * REAL:
 *   attachTaskWorkLedgerForStartedSession()      <-- production identity boundary
 *     -> SidecarTWLSnapshotStore                 <-- durable sidecar
 *        -> TaskWorkLedgerCoordinator            <-- real commit engine
 *           -> compiled Elm kernel               <-- SOLE transition authority
 *   AgentRuntime (`@cline/agents`)             <-- the real runtime loop, real
 *                                                  turn lifecycle, real event
 *                                                  emission and real tool dispatch
 *     -> `editor`               (REAL production engineering tool, writes the
 *                                 real workspace artifacts asserted below)
 *     -> `task_work_ledger`     (the one model tool)
 *   subscribeCanonicalRuntimeEventsToShadow      <-- the ACTUAL production
 *                                                    `turn-started` round feed
 *
 * NOT REAL — and this witness does not claim otherwise:
 *   - MODEL TRANSPORT is scripted: a deterministic model returns canned events,
 *     so no inference and no provider behaviour is exercised;
 *   - the `beforeModel` hooks are COMPOSED BY THIS HARNESS around the real
 *     `consumeTaskWorkLedgerSchedulingNotice` and
 *     `taskWorkLedgerActiveObjectiveInstruction` seams, which is the same
 *     request-shaping contract production installs, but it is NOT the effective
 *     production session-builder composition: the concrete AgentRuntime is
 *     constructed here rather than by the production session builder, so this
 *     witness cannot stand as evidence about that composition.
 *
 * The witness covers the connected handoff: a real root breakdown, the committed
 * ownership release, child selection through the bounded host continuation,
 * child-attributed rounds, active-objective delivery, incremental settlement,
 * parent completion and durable/runtime agreement.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE inference, and
 * not a production-session-builder composition witness).
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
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
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerActiveObjectiveInstruction,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION = "SESSION-TWL-DECOMPOSITION-HANDOFF-CONNECTED"
const OBJECTIVE = "Ship the handoff demo"

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-handoff-connected-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
	} else {
		process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	}
	rmSync(root, { recursive: true, force: true })
})

const SUMMARY = "root-summary.md"
const IMPL = "impl.ts"
const DOCS = "docs.md"
const pathOf = (name: string) => join(workspace, name)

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

interface ModelRevision {
	value: number
}

/** Drive the REAL AgentRuntime + REAL tool dispatch + REAL round subscription. */
async function runRealRuntime(steps: Array<() => AgentModelEvent[]>, mirror: ModelRevision) {
	const { AgentRuntime } = await import("@cline/agents")
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION,
		objective: OBJECTIVE,
		mode: "act",
		// The root keeps its OWN machine-checkable condition, so parent
		// completion still requires host verification of the original
		// obligation and is never inferred from the children.
		completionCondition: `exists:${pathOf(SUMMARY)}`,
		sessionsDir,
		workspaceRoots: [workspace],
	})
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
		if (reported) mirror.value = Number(reported[1])
		return output
	}

	const schedulingNotices: string[] = []
	const objectiveInstructions: string[] = []
	const model = new ScriptedModel(steps)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [twlTool, editorTool],
		sessionId: SESSION,
		maxIterations: 30,
		completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
		hooks: {
			beforeModel: async (context: { snapshot: { sessionId?: string }; request: AgentModelRequest }) => {
				const appended: AgentMessage[] = []
				const notice = await consumeTaskWorkLedgerSchedulingNotice(context.snapshot.sessionId)
				if (notice) {
					schedulingNotices.push(notice)
					appended.push({
						id: `twl-scheduling-${schedulingNotices.length}`,
						role: "user",
						content: [{ type: "text", text: notice }],
						createdAt: Date.now(),
						metadata: { userRunSpan: 0, taskWorkLedgerScheduling: true },
					})
				}
				const instruction = taskWorkLedgerActiveObjectiveInstruction(context.snapshot.sessionId)
				if (instruction) {
					objectiveInstructions.push(instruction)
					appended.push({
						id: `twl-objective-${objectiveInstructions.length}`,
						role: "user",
						content: [{ type: "text", text: instruction }],
						createdAt: Date.now(),
						metadata: { userRunSpan: 0, taskWorkLedgerActiveObjective: true },
					})
				}
				if (appended.length === 0) return undefined
				return { messages: [...context.request.messages, ...appended] }
			},
		},
	})

	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: never) => void) =>
				// biome-ignore lint/suspicious/noExplicitAny: the runtime's own emitter
				(runtime as any).subscribe((event: never) => listener(SESSION, event)),
		},
		{ observeCanonicalRuntimeEvent: () => undefined } as unknown as Parameters<
			typeof subscribeCanonicalRuntimeEventsToShadow
		>[1],
		SESSION,
	)

	let result: Record<string, unknown> & { status: string }
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(OBJECTIVE)
	} finally {
		unsubscribe()
	}
	return { model, toolResults: recorded, result, binding, schedulingNotices, objectiveInstructions }
}

describe("W4-M connected decomposition handoff", () => {
	it("releases the root's quantum on a real breakdown, then charges the scoped children to a truthful terminal completion", async () => {
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))
		const write = (action: string, name: string, text: string) =>
			toolCallStep(action, "editor", () => ({ path: pathOf(name), new_text: text }))

		const steps: Array<() => AgentModelEvent[]> = [
			// 1. the model takes the root itself (the frozen dogfood 07 shape: the
			//    root owns the quantum BEFORE it is decomposed).
			twl("t1", (revision) => ({ operation: "select", itemId: "root", expectedRevision: revision })),
			// 2. a real engineering round charged to the root.
			write("e1", SUMMARY, "# handoff demo\n\nthe root summary artifact\n"),
			// 3. decomposition of the ACTIVE root: the transition under test. It
			//    must commit the children AND release the root.
			twl("t2", (revision) => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: revision,
				items: [
					{
						itemId: "impl",
						title: "write the implementation",
						parentItemId: "root",
						verificationCondition: `exists:${pathOf(IMPL)}`,
					},
					{
						itemId: "docs",
						title: "write the documentation",
						parentItemId: "root",
						verificationCondition: `exists:${pathOf(DOCS)}`,
					},
				],
			})),
			// 4-6. ordinary turns inside the scheduling grace: the ledger is
			//      ownerless, so no round is charged to ANY item, and the real
			//      engineering tools still work.
			write("e2", IMPL, "export const handoff = true\n"),
			write("e3", DOCS, "# docs\n\nthe handoff demo documentation\n"),
			write("e4", IMPL, "export const handoff = true\nexport const version = 2\n"),
			// 7. after the grace the bounded host continuation takes the scoped
			//    child; this turn's round is charged to it.
			twl("t3", (revision) => ({ operation: "request_verification", itemId: "impl", expectedRevision: revision })),
			// 8-9. incremental settlement: the next child is selected and resolved.
			twl("t4", (revision) => ({ operation: "select", itemId: "docs", expectedRevision: revision })),
			twl("t5", (revision) => ({ operation: "request_verification", itemId: "docs", expectedRevision: revision })),
			// 10. the parent's OWN original condition is resolved last.
			twl("t6", (revision) => ({ operation: "request_verification", itemId: "root", expectedRevision: revision })),
			finishStep("the scoped obligations and the root condition are all resolved"),
		]

		const { toolResults, result, binding, schedulingNotices, objectiveInstructions } = await runRealRuntime(steps, mirror)

		// The real artifacts exist because the REAL editor tool wrote them.
		expect(existsSync(pathOf(SUMMARY))).toBe(true)
		expect(existsSync(pathOf(IMPL))).toBe(true)
		expect(existsSync(pathOf(DOCS))).toBe(true)

		const ledger = binding.coordinator.model()
		const itemOf = (itemId: string) => {
			const item = ledger.items.find((candidate) => candidate.itemId === itemId)
			if (!item) throw new Error(`no item ${itemId}`)
			return item
		}

		// REAL BREAKDOWN + COMMITTED RELEASE.
		expect(itemOf("root").childItemIds).toEqual(["impl", "docs"])
		expect(itemOf("impl").parentItemId).toBe("root")

		// CHILD-ATTRIBUTED ROUNDS: the scoped work took the quantum, and the root
		// got no round after its breakdown. A turn's charge happens BEFORE its
		// tool call, so the root's two charges are exactly the pre-handoff turns
		// 2 and 3 (turn 3 is the breakdown turn itself); turns 4+ never touch it.
		expect(itemOf("impl").chargedRoundIds.length).toBeGreaterThan(0)
		expect(itemOf("root").chargedRoundIds).toHaveLength(2)
		// No round identity was reassigned between items.
		const allRounds = ledger.items.flatMap((item) => item.chargedRoundIds)
		expect(new Set(allRounds).size).toBe(allRounds.length)

		// ACTIVE-OBJECTIVE DELIVERY: once a child owned the quantum the request
		// guidance named that child, never the released root.
		expect(objectiveInstructions.length).toBeGreaterThan(0)
		expect(objectiveInstructions.some((text) => text.includes("Active item: impl"))).toBe(true)

		// The committed breakdown result stated the handoff truthfully.
		const breakdownResult = toolResults.find((raw) => raw.includes('"operation":"propose_breakdown"'))
		expect(breakdownResult).toBeDefined()
		expect(breakdownResult).toContain('"currentItem":null')
		expect(breakdownResult).toContain("released the execution quantum")

		// The bounded host continuation is what established scoped ownership.
		expect(schedulingNotices.length).toBeGreaterThan(0)

		// PARENT COMPLETION: every child dispositioned AND the root's own
		// condition host-verified is what authorized the terminal disposition.
		expect(itemOf("impl").state).toBe("verified")
		expect(itemOf("docs").state).toBe("verified")
		expect(itemOf("root").state).toBe("verified")
		expect(result.status).toBe("completed")
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")

		// DURABLE / RUNTIME AGREEMENT.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION)
		expect(durable?.revision).toBe(ledger.revision)
		expect(durable?.status.kind).toBe("terminal")
		expect(durable?.status.disposition).toBe("completed")
		expect(durable?.items.find((item) => item.itemId === "root")?.childItemIds).toEqual(["impl", "docs"])
		expect(durable?.items.find((item) => item.itemId === "root")?.chargedRoundIds).toEqual(itemOf("root").chargedRoundIds)
		// The unchanged global scheduling grace is still OBSERVABLE behaviour, not
		// a re-declared constant: turns 4-6 above stayed ownerless (the root kept
		// exactly its two pre-handoff charges and no item took a turn of its own)
		// and the bounded continuation fired on turn 7. A constant compared
		// against itself would prove nothing about the kernel.
	})
})
