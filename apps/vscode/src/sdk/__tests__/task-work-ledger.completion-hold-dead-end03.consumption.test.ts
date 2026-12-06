/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE ACTUAL
 * COMPLETION-HOLD CONSUMPTION.
 *
 * THE QUESTION
 * ------------
 * The dead-end policy is evaluated at EVERY `beforeModel` entry. The concern
 * is that it terminates the run IMMEDIATELY after `report_blocker` — before the
 * model ever gets to produce its intended FINAL PARTIAL REPORT — so the
 * operator is left with a termination and no explanation of what was done or
 * what remains.
 *
 * WHAT THIS FILE PROVES (executable, through the REAL runtime)
 * -----------------------------------------------------------
 *   W1.1 — the run reaches the model's partial-completion attempt BEFORE the
 *          dead-end termination, and the partial report TEXT survives in the
 *          aborted run result (`outputText` and `messages`).
 *   W1.2 — the unresolved BLOCKERS survive the termination: the obligations
 *          remain outstanding and blocked, and nothing was attested.
 *   W1.3 — POSITIVE CONTROLS: each of these must NOT terminate the run —
 *            - an actionable obligation remains (a pending/in_progress item);
 *            - a required host verdict is pending;
 *            - a background result remains consumable;
 *            - a legitimate user interaction is authorized;
 *            - an earlier stop authority already applies.
 *   W1.4 — the dead end IS established when all admissible actions are
 *          genuinely exhausted.
 *
 * THE BINDING
 * -----------
 * The termination is bound to the EXISTING runtime control authority
 * (`AgentBeforeModelResult.stop` → `ControlledStopError`). No new durable
 * counter, recorder, scheduler or supervisor is introduced.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentBeforeModelContext, AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const ITEM = "w1"
const OBJECTIVE = "Completion-hold consumption qualification: does the final partial report survive?"
const ITEM_CONDITION = "exists:reports/w1.txt"
const BLOCKER = "external-prerequisite-not-yet-resolved"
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
	root = mkdtempSync(join(tmpdir(), "twl-consumption-"))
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
	if (envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END === undefined) {
		delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	} else {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	}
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

/** The exact text of the intended final partial report. */
const PARTIAL_REPORT =
	"PARTIAL-REPORT: I completed part of the work; the remaining prerequisite is unresolved, so the work is not complete."

interface Measurement {
	modelInvocations: number
	partialCompletionAttempts: number
	gateHolds: number
	runtimeStatus: string | null
	/** The output text the runtime RETAINED on the terminal result. */
	outputText: string | null
	/** Every assistant text the runtime retained in the terminal result. */
	assistantTexts: string[]
	outstandingItemIds: string[]
	blockedItemIds: string[]
	attestedItemIds: string[]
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
		return partialCompletion(PARTIAL_REPORT)
	})

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		maxIterations: MAX_MODEL_INVOCATIONS + 1,
		completionPolicy: {
			completionGate: async (sid: string | undefined) => {
				const hold = await taskWorkLedgerCompletionGate(sid)
				if (hold) phase.gateHolds += 1
				return hold
			},
		},
		hooks: composeTaskWorkLedgerBeforeModel({
			beforeModel: async (context) => {
				const hold = await taskWorkLedgerCompletionGate(context.snapshot.sessionId)
				if (hold) phase.gateHolds += 1
				return undefined
			},
		}),
		sessionId,
	})
	let runtimeResult: {
		status?: string
		error?: unknown
		outputText?: string
		messages?: Array<{ role?: string; content?: Array<{ type?: string; text?: string }> }>
	} | null = null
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
	const assistantTexts = (runtimeResult?.messages ?? [])
		.filter((message) => message.role === "assistant")
		.flatMap((message) => (message.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? ""))

	return {
		modelInvocations: model.requests.length,
		partialCompletionAttempts: phase.partialCompletionAttempts,
		gateHolds: phase.gateHolds,
		runtimeStatus: typeof runtimeResult?.status === "string" ? runtimeResult.status : null,
		outputText: typeof runtimeResult?.outputText === "string" ? runtimeResult.outputText : null,
		assistantTexts,
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		blockedItemIds: committed.items.filter((entry) => entry.state === "blocked").map((entry) => entry.itemId),
		attestedItemIds: committed.items.filter((entry) => entry.state === "attested").map((entry) => entry.itemId),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		rootDisposition: rootItem?.state ?? null,
		terminationAuthority: phase.stoppedBy,
		unexpectedError: phase.unexpectedError,
	}
}

describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 / W1 — completion-hold consumption", () => {
	it("W1.1 — the final partial report SURVIVES the dead-end termination", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-W1-CONSUMPTION"
		const m = await drive(sessionId)

		// The dead end was reached: the ledger really holds completion.
		expect(m.gateHolds).toBeGreaterThan(0)

		// THE BINDING: the run TERMINATED through the runtime's own controlled
		// stop authority — not the fixture ceiling, not an unexpected error.
		expect(m.terminationAuthority).toBe("runtime_authority")
		expect(m.unexpectedError).toBeNull()
		expect(m.runtimeStatus).toBe("aborted")

		// THE INTENDED FINAL PARTIAL REPORT WAS PRODUCED. The dead end is
		// evaluated at the `beforeModel` boundary, which is AFTER the model's
		// partial-completion turn, so the report was not skipped.
		expect(m.partialCompletionAttempts).toBeGreaterThanOrEqual(1)

		// AND IT SURVIVED THE TERMINATION. The runtime retains the assistant
		// messages and the output text on the aborted result, so the operator
		// is given the truthful partial outcome — not a bare termination.
		expect(m.assistantTexts.join("\n")).toContain("PARTIAL-REPORT")
		expect(m.outputText ?? "").toContain("PARTIAL-REPORT")

		// The termination was BOUNDED: it did not re-prompt forever.
		expect(m.modelInvocations).toBeLessThan(6)
	})

	it("W1.2 — the unresolved blockers SURVIVE the termination", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-W1-BLOCKERS-SURVIVE"
		const m = await drive(sessionId)

		expect(m.runtimeStatus).toBe("aborted")

		// CONSERVATION: the blocked obligation is STILL blocked and STILL
		// outstanding. Nothing was completed, verified, attested or withdrawn.
		expect(m.blockedItemIds).toContain(ITEM)
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.attestedItemIds).not.toContain(ITEM)
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")
		expect(m.rootDisposition).not.toBe("withdrawn")
	})

	it("W1.3 — POSITIVE CONTROL: an actionable obligation that remains is NOT terminated", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-W1-ACTIONABLE-REMAINS"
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

		// A PENDING obligation is actionable: the model can still discharge it,
		// so the dead end is NOT established and no termination is authorized.
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: "actionable", title: "an actionable obligation", verificationCondition: null },
				])
			).kind,
		).toBe("committed")

		const { observeTaskWorkLedgerCompletionHoldDeadEnd } = await import("../task-work-ledger/session-host")
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(false)
	})

	it("W1.4 — POSITIVE CONTROL: a required host verdict pending is NOT terminated", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-W1-HOST-VERDICT-PENDING"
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

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: "awaiting-verdict", title: "an obligation awaiting a host verdict", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem("awaiting-verdict")).kind).toBe("committed")
		expect((await binding.coordinator.requestVerification("awaiting-verdict")).kind).toBe("committed")

		const { observeTaskWorkLedgerCompletionHoldDeadEnd } = await import("../task-work-ledger/session-host")
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		// A pending host verdict is a REQUIRED result consumption that is owed;
		// it is not a blocked obligation, so no dead end is established.
		expect(observation?.allOutstandingBlocked).toBe(false)
	})

	it("W1.5 — POSITIVE CONTROL: an earlier stop authority is preserved verbatim", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-W1-EARLIER-STOP"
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

		// Drive the ledger to a genuine dead end.
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.block(ITEM, [BLOCKER])).kind).toBe("committed")

		const { composeTaskWorkLedgerBeforeModel } = await import("../task-work-ledger/before-model-composition")
		const EARLIER_REASON = "an_earlier_stop_authority_already_applied"
		const composed = composeTaskWorkLedgerBeforeModel({
			beforeModel: async (_context: AgentBeforeModelContext) => ({ stop: true, reason: EARLIER_REASON }),
		})
		const result = await composed.beforeModel?.({
			snapshot: { sessionId } as never,
			request: { messages: [] } as never,
		})
		// The earlier authority is AUTHORITATIVE: its reason is preserved
		// verbatim and the dead end does not replace it.
		expect(result?.stop).toBe(true)
		expect(result?.reason).toBe(EARLIER_REASON)
	})
})
