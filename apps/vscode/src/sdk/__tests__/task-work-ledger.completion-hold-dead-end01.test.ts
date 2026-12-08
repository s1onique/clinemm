/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 (W2) — THE TRUTHFUL TERMINATION.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   Can a run that the durable ledger holds at completion — with EVERY
 *   outstanding obligation BLOCKED — be TERMINATED TRUTHFULLY, without any
 *   false completion, false "Your turn", fabricated verification, automatic
 *   resume or unsafe successor execution?
 *
 * THE REPAIR UNDER TEST
 * ---------------------
 *   `composeTaskWorkLedgerBeforeModel` (before-model-composition.ts) evaluates
 *   the EXISTING runtime control authority — `AgentBeforeModelResult.stop` —
 *   when the ledger holds completion AND every outstanding obligation is
 *   blocked. The runtime turns that into a `ControlledStopError`, which is a
 *   truthful TERMINATION (`status: "aborted"`), NOT a completion.
 *
 *   The policy is DEFAULT OFF: `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END`.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- production identity boundary
 *     -> SidecarTWLSnapshotStore              <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- real commit engine
 *           -> compiled Elm kernel            <-- sole transition authority
 *   AgentRuntime (REAL)                       <-- the actual execution loop
 *   createTaskWorkLedgerTool()                <-- the real model-callable tool
 *   taskWorkLedgerCompletionGate()            <-- THE REAL production policy
 *   composeTaskWorkLedgerBeforeModel()        <-- THE REAL composition authority
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The driver NEVER terminates the run by itself.
 *   - NO real unresolved prerequisite is withdrawn.
 *   - NO blocked obligation is attested to silence the completion hold.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const ITEM = "w1"
const OBJECTIVE = "Truthful termination: can a held, fully blocked run terminate without a false completion?"
const ITEM_CONDITION = "exists:reports/w1.txt"
const BLOCKER = "external-prerequisite-not-yet-resolved"

/** The FROZEN fixture ceiling — the ONLY driver-side reason a run may stop. */
const MAX_MODEL_INVOCATIONS = 12

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-dead-end-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END === undefined) delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	else process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
})

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly finishReasons: string[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		const finishReasons = this.finishReasons
		return (async function* () {
			for (const event of events) {
				if (event.type === "finish") finishReasons.push(event.reason)
				yield event
			}
		})()
	}
}

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

/** A TRUTHFUL partial completion: text, and the provider says "stop". */
function partialCompletion(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface Measurement {
	modelInvocations: number
	finishReasons: string[]
	partialCompletionAttempts: number
	gateHolds: number
	runtimeStatus: string | null
	runtimeError: string | null
	outstandingItemIds: string[]
	blockedItemIds: string[]
	terminalReason: string | null
	suspended: boolean
	rootDisposition: string | null
	terminationAuthority: "fixture_ceiling" | "runtime_authority" | "unexpected_error"
	unexpectedError: string | null
}

async function drive(sessionId: string): Promise<Measurement> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		partialCompletionAttempts: 0,
		gateHolds: 0,
		mirrorRevision: 1,
		stoppedBy: "runtime_authority" as Measurement["terminationAuthority"],
		unexpectedError: null as string | null,
	}

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) phase.mirrorRevision = Number(reported[1])
		return output
	}

	const model = new ScriptedModel((index) => {
		if (model.requests.length >= MAX_MODEL_INVOCATIONS) {
			phase.stoppedBy = "fixture_ceiling"
			return partialCompletion("fixture safety ceiling reached")
		}
		if (index === 0) {
			return toolCall(`setup-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
		}
		if (!phase.decomposed) {
			phase.decomposed = true
			return toolCall(`setup-breakdown-${index}`, "task_work_ledger", () => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: phase.mirrorRevision,
				items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION }],
			}))
		}
		if (!phase.selected) {
			phase.selected = true
			return toolCall(`select-${index}`, "task_work_ledger", () => ({
				operation: "select",
				itemId: ITEM,
				expectedRevision: phase.mirrorRevision,
			}))
		}
		if (!phase.blocked) {
			phase.blocked = true
			return toolCall(`block-${index}`, "task_work_ledger", () => ({
				operation: "report_blocker",
				itemId: ITEM,
				blockers: [BLOCKER],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		// The TRUTHFUL partial completion attempt.
		phase.partialCompletionAttempts += 1
		return partialCompletion(
			"I have made partial progress; the remaining prerequisite is not resolved, so the work is not complete.",
		)
	})

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		maxIterations: MAX_MODEL_INVOCATIONS + 1,
		// THE REAL PRODUCTION DECISION SEAM.
		completionPolicy: {
			completionGate: async (sid: string | undefined) => {
				const hold = await taskWorkLedgerCompletionGate(sid)
				if (hold) phase.gateHolds += 1
				return hold
			},
		},
		// THE REAL COMPOSITION AUTHORITY under test. The composition is applied
		// to the bag the runtime actually invokes — the same seam production uses.
		hooks: composeTaskWorkLedgerBeforeModel({
			// A READ-ONLY observation of the PRODUCTION completion policy at the
			// SAME authority the repair consults. It proves the ledger really
			// holds completion, independently of WHICH consumer asked.
			beforeModel: async (context) => {
				const hold = await taskWorkLedgerCompletionGate(context.snapshot.sessionId)
				if (hold) phase.gateHolds += 1
				return undefined
			},
		}),
		sessionId,
	})
	let runtimeResult: { status?: string; error?: unknown } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		runtimeResult = await (runtime as any).run(OBJECTIVE)
	} catch (error) {
		phase.stoppedBy = "unexpected_error"
		phase.unexpectedError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	}

	for (let poll = 1; poll <= 60; poll += 1) {
		await new Promise((resolve) => setTimeout(resolve, 5))
	}

	const committed = binding.coordinator.model()
	const rootItem = committed.items.find((entry) => entry.itemId === "root")

	return {
		modelInvocations: model.requests.length,
		finishReasons: model.finishReasons,
		partialCompletionAttempts: phase.partialCompletionAttempts,
		gateHolds: phase.gateHolds,
		runtimeStatus: typeof runtimeResult?.status === "string" ? runtimeResult.status : null,
		runtimeError:
			runtimeResult?.error instanceof Error
				? runtimeResult.error.message
				: runtimeResult?.error == null
					? null
					: String(runtimeResult.error),

		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		blockedItemIds: committed.items.filter((entry) => entry.state === "blocked").map((entry) => entry.itemId),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		rootDisposition: rootItem?.state ?? null,
		terminationAuthority: phase.stoppedBy,
		unexpectedError: phase.unexpectedError,
	}
}

describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 / W2 — truthful termination", () => {
	it("W2.1 GREEN — with the dead-end policy ENABLED the held, fully blocked run TERMINATES truthfully", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-DEAD-END-GREEN"
		const m = await drive(sessionId)

		// The SAME production boundary was reached: a blocked, outstanding
		// obligation and a genuine production completion hold.
		expect(m.blockedItemIds).toContain(ITEM)
		expect(m.outstandingItemIds).toContain(ITEM)
		// The production completion policy really holds completion for this
		// ledger. The dead-end check consults the SAME production policy
		// (`taskWorkLedgerCompletionHold`), so the hold is established even
		// though the runtime's own success path is never reached.
		expect(m.gateHolds).toBeGreaterThan(0)

		// THE REPAIR: the run TERMINATED, and it terminated because of the
		// runtime's own controlled-stop authority — not because the fixture
		// ceiling was reached and not because of an unexpected error.
		expect(m.terminationAuthority).toBe("runtime_authority")
		expect(m.unexpectedError).toBeNull()
		expect(m.runtimeStatus).toBe("aborted")

		// The termination is BOUNDED: it did NOT re-prompt forever. The model
		// made at most ONE truthful partial-completion attempt before the run
		// was terminated, instead of the unbounded loop.
		expect(m.partialCompletionAttempts).toBeLessThanOrEqual(1)
		expect(m.modelInvocations).toBeLessThan(6)

		// CONSERVATION — the obligations REMAIN OUTSTANDING. Nothing was
		// completed, verified, attested or withdrawn.
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.blockedItemIds).toContain(ITEM)
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")
		expect(m.rootDisposition).not.toBe("withdrawn")
	})

	it("W2.2 ABLATION — with the policy DISABLED the loop returns on the SAME fixture", async () => {
		// ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01): the policy is
		// ENABLED BY DEFAULT, and the environment variable is the explicit
		// DISABLE opt-out. So the ablation disables it EXPLICITLY. The ablated
		// behaviour is unchanged: the loop still returns, the obligations are
		// still conserved, and the termination authority is still the fixture
		// ceiling.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"
		const sessionId = "SESSION-DEAD-END-ABLATION"
		const m = await drive(sessionId)

		// The SAME production boundary was reached.
		expect(m.blockedItemIds).toContain(ITEM)
		expect(m.gateHolds).toBeGreaterThan(0)

		// Ablated: the loop returns — repeated truthful partial completions and
		// repeated ACTUAL model invocations.
		expect(m.partialCompletionAttempts).toBeGreaterThan(1)
		expect(m.modelInvocations).toBeGreaterThan(m.partialCompletionAttempts)
		expect(m.terminationAuthority).toBe("fixture_ceiling")

		// And the obligations are still conserved: the ablation changes
		// liveness, never the truth.
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.terminalReason).toBeNull()
	})
})
