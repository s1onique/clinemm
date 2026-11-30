/**
 * ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 — W2 / W3 / W5.
 *
 * THE PRIMARY END-TO-END COMPLETION WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- authoritative identity (A1)
 *     -> SidecarTWLSnapshotStore              <-- durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- commit engine
 *           -> compiled Elm kernel            <-- sole transition authority
 *   AgentRuntime (REAL)                       <-- the actual loop
 *     -> SDK tool dispatch (REAL)
 *        -> `editor` (REAL production engineering tool, definitions.ts)
 *        -> `task_work_ledger` (the one model tool)
 *   completionPolicy.completionGate           <-- THE DECISION SEAM
 *     -> taskWorkLedgerCompletionGate         <-- consumes evaluateCompletion()
 *
 * The ONLY replaced boundary is model transport: a deterministic scripted model
 * returns canned events. Nothing else is stubbed, and the completion decision is
 * observed in the REAL runtime (the loop either continues or really returns).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE inference).
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createEditorExecutor, createEditorTool } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION_ID = "SESSION-TWL-COMPLETION-AUTHORITY"

/** The engineering revision the model last saw in a tool result. */
interface ModelRevision {
	value: number
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<() => AgentModelEvent[]>,
		/**
		 * Host-side orchestration between turns. The witness uses it for an
		 * EXPLICIT, operator-authorized scope withdrawal AFTER the premature
		 * completion was held — the model surface cannot withdraw work.
		 */
		private readonly beforeTurn?: (turn: number) => Promise<void>,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		await this.beforeTurn?.(this.requests.length)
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

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-completion-authority-"))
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
	rmSync(root, { recursive: true, force: true })
})

const MODULE_NAME = "amount-parser.ts"
/** Resolved per test: `workspace` is a fresh temp dir per case. */
const modulePath = () => join(workspace, MODULE_NAME)
const structureCondition = () => `structure:${modulePath()}:export function parseAmount|throw new RangeError`
const TEST_OBJECTIVE = "Implement the deterministic amount parser used by the payment adapter"

/** A REAL engineering artifact, written by the REAL `editor` tool. */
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

async function attach(sessionId: string, completionCondition: string | null, objective: string) {
	return attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
	})
}

interface RunOptions {
	readonly sessionId: string
	readonly steps: Array<() => AgentModelEvent[]>
	readonly mirror: ModelRevision
	/** Install the TWL completion gate at the REAL decision seam (or not). */
	readonly withCompletionGate: boolean
	readonly beforeTurn?: (turn: number, binding: TaskWorkLedgerSessionBinding) => Promise<void>
}

/** Drive the REAL AgentRuntime + REAL tool dispatch. */
async function runRealRuntime(options: RunOptions) {
	const { AgentRuntime } = await import("@cline/agents")
	const binding = await attach(options.sessionId, structureCondition(), TEST_OBJECTIVE)
	if (!binding) throw new Error("witness requires an attached TWL binding")

	const twlTool = createTaskWorkLedgerTool(binding)
	const editorTool = createEditorTool(createEditorExecutor({ restrictToCwd: true }), { cwd: workspace })

	// Instrumentation only: dispatch stays the SDK's own. Recording the tool
	// result lets the scripted model mirror the revision it would have read, and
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

	const model = new ScriptedModel(options.steps, (turn) =>
		options.beforeTurn ? options.beforeTurn(turn, binding) : Promise.resolve(),
	)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [twlTool, editorTool],
		sessionId: options.sessionId,
		...(options.withCompletionGate ? { completionPolicy: { completionGate: taskWorkLedgerCompletionGate } } : {}),
	})

	// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
	const result = await (runtime as any).run(TEST_OBJECTIVE)
	return { model, toolResults: recorded, result, binding }
}

describe("ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 / W5 primary witness", () => {
	it("holds a premature completion, continues, authorizes the real one, and conserves the terminal disposition", async () => {
		// At entry the required deliverable does NOT exist.
		expect(existsSync(modulePath())).toBe(false)

		const sessionId = SESSION_ID
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))

		const steps: Array<() => AgentModelEvent[]> = [
			// 4. the model runs an ACTUAL engineering tool.
			toolCallStep("e1", "editor", () => ({ path: modulePath(), new_text: MODULE_SOURCE })),
			// 2. the model proposes a decomposition: one machine-verifiable
			//    implementation item and one SEMANTIC documentation item.
			twl("t1", (revision) => ({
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
						title: "explain the parser's rounding contract in the module documentation",
						parentItemId: "root",
						verificationCondition: "the module documentation explains why two decimal places are required",
					},
				],
			})),
			// 3. the model selects work.
			twl("t2", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
			// 6. PREMATURE completion attempt: no tool calls, `finish: stop`.
			finishStep("the parser is done"),
			// 9. the host's explicit withdrawal of the semantic documentation
			//    obligation commits BEFORE this turn and advances the engineering
			//    revision, so the model re-reads the ledger (a stale proposal is
			//    refused, never silently rebased).
			twl("t3", () => ({ operation: "inspect" })),
			//    the host observes the REAL artifact for the machine-checkable item,
			twl("t4", (revision) => ({ operation: "request_verification", itemId: "impl", expectedRevision: revision })),
			//    then for the root's own authorized condition.
			twl("t5", (revision) => ({ operation: "request_verification", itemId: "root", expectedRevision: revision })),
			// 10. the model proposes completion again.
			finishStep("implementation and documentation obligations resolved"),
		]

		// The ScriptedModel consumes `steps`, so the planned turn count is
		// captured before the run.
		const plannedTurns = steps.length
		const { model, toolResults, result, binding } = await runRealRuntime({
			sessionId,
			steps,
			mirror,
			withCompletionGate: true,
			// Turn 5 is the first turn AFTER the held premature completion.
			beforeTurn: async (turn, current) => {
				if (turn !== 5) return
				const withdrawn = await current.coordinator.withdraw(
					"docs",
					"scope reduced by the operator: documentation is out of this change",
				)
				expect(withdrawn.kind).toBe("committed")
			},
		})

		// 5. the artifact was created DURING the run by the real editor tool.
		expect(existsSync(modulePath())).toBe(true)
		expect(readFileSync(modulePath(), "utf8")).toContain("throw new RangeError")

		// The decomposition and selection committed through the compiled kernel.
		const proposals = toolResults.map((raw) => (JSON.parse(raw) as Array<Record<string, unknown>>)[0])
		expect(proposals[0].disposition).toBe("committed")
		expect(proposals[1].disposition).toBe("committed")

		// 7-8. THE LOAD-BEARING ASSERTION: the premature completion did NOT
		// terminate the run. The runtime CONSUMED the ledger's hold and continued
		// — which is why the model received further requests after that `finish`.
		const prematureHoldDelivered = model.requests.some((request) => JSON.stringify(request).includes("Completion is HELD"))
		expect(prematureHoldDelivered).toBe(true)
		expect(model.requests).toHaveLength(plannedTurns)

		// 11-12. the REAL runtime terminated successfully.
		expect(result.status).toBe("completed")

		// 13. the terminal engineering disposition is durably conserved.
		const ledger = binding.coordinator.model()
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")
		expect(ledger.items.find((item) => item.itemId === "root")?.state).toBe("verified")
		expect(ledger.items.find((item) => item.itemId === "docs")?.state).toBe("withdrawn")
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		expect(durable?.status.kind).toBe("terminal")
		expect(durable?.status.disposition).toBe("completed")
		expect(durable?.revision).toBe(ledger.revision)
	})
})

describe("ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 / focused controls", () => {
	it("W2 RED discriminator: WITHOUT the gate the incumbent authority terminates despite outstanding mandatory work", async () => {
		const sessionId = SESSION_ID
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))

		const steps: Array<() => AgentModelEvent[]> = [
			twl("t1", (revision) => ({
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
			})),
			twl("t2", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
			finishStep("done"),
		]

		const { result, binding } = await runRealRuntime({ sessionId, steps, mirror, withCompletionGate: false })

		// The defect: the runtime really terminated successfully even though an
		// independent TWL evaluation holds completion. This control is what makes
		// the gate load-bearing rather than decorative.
		expect(result.status).toBe("completed")
		expect(await taskWorkLedgerCompletionHold(sessionId)).toContain("Completion is HELD")
		expect(binding.coordinator.model().status.kind).not.toBe("terminal")
	})

	it("a session with no ledger keeps the incumbent completion semantics (TWL disabled)", async () => {
		expect(await taskWorkLedgerCompletionGate("SESSION-NOT-A-TWL-TASK")).toBeUndefined()
	})

	it("an active ledger with outstanding work holds completion", async () => {
		await attach(SESSION_ID, structureCondition(), TEST_OBJECTIVE)
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toContain("Completion is HELD")
	})

	it("an explicit scope withdrawal is NOT completion (no privileged withdrawal masquerading as success)", async () => {
		const binding = await attach(SESSION_ID, `exists:${modulePath()}`, TEST_OBJECTIVE)
		expect(binding).not.toBeNull()
		const withdrawn = await binding!.coordinator.withdraw("root", "scope reduced by the operator")
		expect(withdrawn.kind).toBe("committed")
		expect(binding!.coordinator.model().items.find((item) => item.itemId === "root")?.state).toBe("withdrawn")
		// A withdrawal is a scope disposition, never evidence that the task's own
		// authorized condition was met.
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toContain("Completion is HELD")
	})

	it("cancellation is a truthful terminal disposition and never authorizes successful completion", async () => {
		const binding = await attach(SESSION_ID, structureCondition(), TEST_OBJECTIVE)
		expect(binding).not.toBeNull()
		const cancelled = await binding!.coordinator.cancel("operator cancelled the task")
		expect(cancelled.kind).toBe("committed")
		const ledger = binding!.coordinator.model()
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("cancelled")
		// A cancelled ledger cannot be re-read as success: the gate holds.
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(hold).toContain("Completion is HELD")
	})

	it("an AMBIGUOUS durable state cannot authorize successful completion", async () => {
		const binding = await attach(SESSION_ID, structureCondition(), TEST_OBJECTIVE)
		expect(binding).not.toBeNull()
		// Force a real ambiguous commit through the binding's OWN store instance
		// (the coordinator owns it), then ask the authority.
		const store = (binding!.coordinator as unknown as { store: SidecarTWLSnapshotStore }).store
		const originalWrite = store.write.bind(store)
		store.write = () => {
			throw new Error("disk full")
		}
		const failed = await binding!.coordinator.selectItem("root")
		expect(failed.kind).toBe("commit_failed")
		expect(binding!.coordinator.needsReconciliation()).toBe(true)
		store.write = originalWrite

		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(hold).toContain("Completion is HELD")
		expect(hold).toContain("ambiguous")
	})
})
