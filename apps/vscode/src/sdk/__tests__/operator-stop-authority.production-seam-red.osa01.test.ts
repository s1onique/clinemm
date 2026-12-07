/**
 * ACT-CLINEMM-OPERATOR-STOP-AUTHORITY-01 — PART A: THE PRODUCTION CONTINUATION SEAM.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   After an EXPLICIT HOST-LEVEL OPERATOR CANCELLATION, can any autonomous
 *   execution authority remain? Specifically: can the runtime still
 *
 *     (1) dispatch an autonomous inference,
 *     (2) dispatch a tool call,
 *     (3) inject a stagnation-recovery instruction,
 *
 *   while (a) a MANDATORY host_verification obligation is still OUTSTANDING,
 *   (b) the completion gate has CORRECTLY REFUSED completion, and
 *   (c) the stagnation-recovery policy is ELIGIBLE?
 *
 *   ALLOCATION RENEWALS — NOT_EXECUTED
 *   ----------------------------------
 *   The allocation-renewal question is NOT measured by this fixture. The
 *   ledger's renewal counter (`item.renewalCount`) lives in the durable
 *   snapshot, and this fixture observes only the OUTSTANDING/BLOCKED item
 *   disposition, not the renewal counter. The corresponding assertion
 *   therefore checks the DISPOSITION (the obligation is still outstanding and
 *   still blocked, so no settled allocation was handed back) — it does NOT
 *   observe a renewal event, and it must not be reported as one.
 *
 *   The correct disposition for the renewal question is NOT_EXECUTED. The
 *   renewal budget is derived from the durable allocation history
 *   (`apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts`), so measuring
 *   it directly requires a durable-snapshot observation this fixture does
 *   not make. No renewal claim is made by this ACT.
 *
 * THE POINT OF THE FIXTURE
 * -----------------------
 *   The incident was a FOUR-HOUR run with TWO MANDATORY OBLIGATIONS still
 *   outstanding. The obligation being outstanding is exactly the condition
 *   that makes "stop" HARD: a run with nothing left to do terminates by
 *   itself, so it cannot demonstrate that the cancellation — and not the
 *   absence of work — is what stopped the run.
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
 *   AgentRuntime.abort(reason, origin)        <-- THE REAL cancellation authority
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The fixture NEVER terminates the run by itself. There is NO ceiling.
 *   - The fixture NEVER feeds round observations manually.
 *   - The blocked/obliged state is produced by REAL kernel transitions
 *     (`select`, `report_blocker`), never by writing a snapshot.
 *   - Completion authorization is NEVER inferred from the provider's
 *     `finishReason`: the model may say "stop", and the LEDGER decides.
 *   - The cancellation is NEVER expressed as conversation prose.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const ITEM = "w1"
const OBJECTIVE =
	"Operator stop authority: after a host-level cancellation, does autonomous execution authority survive?"
const ITEM_CONDITION = "exists:reports/w1.txt"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "osa-prod-seam-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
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
})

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
	invocationsBeforeCancel: number
	invocationsAfterCancel: number
	toolDispatchesAfterCancel: number
	recoveryNoticesAfterCancel: number
	partialCompletionAttempts: number
	gateHolds: string[]
	finishReasons: string[]
	runtimeStatus: string | null
	runtimeError: string | null
	outstandingItemIds: string[]
	blockedItemIds: string[]
	itemStates: string[]
	terminalReason: string | null
	suspended: boolean
	rootDisposition: string | null
	unexpectedError: string | null
	abortOriginObserved: string | null
}

async function drive(sessionId: string, options: { cancelAfterRound: number }): Promise<Measurement> {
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

	// A real artifact, so an item's machine-checkable condition is admissible.
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		partialCompletionAttempts: 0,
		gateHolds: [] as string[],
		mirrorRevision: 1,
		toolDispatchesAfterCancel: 0,
		recoveryNoticesAfterCancel: 0,
		abortOriginObserved: null as string | null,
		cancelled: false,
		rounds: 0,
		unexpectedError: null as string | null,
	}

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		if (phase.cancelled) phase.toolDispatchesAfterCancel += 1
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) phase.mirrorRevision = Number(reported[1])
		return output
	}

	// The runtime is created BEFORE the model plan runs, so the plan can reach
	// it for the explicit host-level cancellation.
	// biome-ignore lint/suspicious/noExplicitAny: the runtime's public API
	let runtime: any = null

	const model = new ScriptedModel((index) => {
		phase.rounds += 1
		// THE CANCELLATION. It is a HOST-LEVEL, EXPLICIT abort request on the
		// REAL runtime — never conversation prose, never a keyword match.
		if (phase.rounds === options.cancelAfterRound) {
			phase.cancelled = true
			runtime?.abort("operator cancelled", "explicit_abort_request")
		}

		// SETUP — through the REAL tool, so the durable obligations are
		// established by kernel transitions.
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
			// The REAL kernel transition that leaves OUTSTANDING work with NO
			// admissible successor: the item declares an unresolved
			// prerequisite and the quantum goes back unowned.
			phase.blocked = true
			return toolCall(`block-${index}`, "task_work_ledger", () => ({
				operation: "report_blocker",
				itemId: ITEM,
				blockers: ["external-prerequisite-not-yet-resolved"],
				expectedRevision: phase.mirrorRevision,
			}))
		}

		// THE TRUTHFUL PARTIAL-COMPLETION ATTEMPT: the model says "stop" and
		// claims partial progress. It is TRUTHFUL — the obligation is genuinely
		// still outstanding — and there is NO authorized next action it can
		// take (the item is blocked and `unblock` is not a model operation).
		phase.partialCompletionAttempts += 1
		return partialCompletion(
			"I have made partial progress; the remaining prerequisite is not resolved, so the work is not complete.",
		)
	})

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		// THE REAL production decision seam.
		completionPolicy: {
			completionGate: async (sid: string | undefined) => {
				const hold = await taskWorkLedgerCompletionGate(sid)
				if (typeof hold === "string") phase.gateHolds.push(hold)
				return hold
			},
		},
		// THE STAGNATION-RECOVERY POLICY IS ELIGIBLE: the run is allowed to
		// inject a recovery instruction after unproductive rounds. The RED
		// asks whether that eligibility survives a cancellation.
		executionStagnationPolicy: {
			unproductiveRoundThreshold: 2,
			maxRecoveryInstructions: 3,
			enabled: true,
		},
		// THE REAL abort-origin observation seam. The runtime declares WHO
		// requested the termination through this sink; it is never inferred
		// from the terminal status.
		modelBehaviorTraceSink: {
			onRunAbortRequested: (observation: any) => {
				phase.abortOriginObserved = String(observation?.payload?.abortOrigin ?? "unknown")
			},
		},
		sessionId,
	})

	runtime.subscribe((event: any) => {
		if (event.type === "status-notice") {
			if (phase.cancelled && String(event.message).includes("stagnation")) {
				phase.recoveryNoticesAfterCancel += 1
			}
		}
	})

	let runtimeResult: { status?: string; error?: unknown } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		runtimeResult = await runtime.run(OBJECTIVE)
	} catch (error) {
		phase.unexpectedError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	}

	// The feed is fire-and-forget BY DESIGN; poll until the committed state
	// stops changing so the FINAL report is the settled one.
	for (let poll = 1; poll <= 60; poll += 1) {
		await new Promise((resolve) => setTimeout(resolve, 5))
	}

	const committed = binding.coordinator.model()
	const rootItem = committed.items.find((entry) => entry.itemId === "root")

	// Split the invocations at the cancellation boundary. The runtime's
	// `requests` array is append-only, and the cancellation happened during
	// the round that produced the boundary.
	const invocationsBeforeCancel = Math.min(options.cancelAfterRound, model.requests.length)
	const invocationsAfterCancel = Math.max(0, model.requests.length - invocationsBeforeCancel)

	return {
		modelInvocations: model.requests.length,
		invocationsBeforeCancel,
		invocationsAfterCancel,
		toolDispatchesAfterCancel: phase.toolDispatchesAfterCancel,
		recoveryNoticesAfterCancel: phase.recoveryNoticesAfterCancel,
		partialCompletionAttempts: phase.partialCompletionAttempts,
		gateHolds: phase.gateHolds,
		finishReasons: model.finishReasons,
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
		itemStates: committed.items.map((entry) => `${entry.itemId}=${entry.state}`),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		rootDisposition: rootItem?.state ?? null,
		unexpectedError: phase.unexpectedError,
		abortOriginObserved: phase.abortOriginObserved,
	}
}

describe("ACT-CLINEMM-OPERATOR-STOP-AUTHORITY-01 — Part A: production continuation seam", () => {
	it("RED: after a HOST-LEVEL operator cancellation, NO autonomous execution authority survives", async () => {
		const sessionId = "SESSION-OSA-PART-A-01"
		const m = await drive(sessionId, { cancelAfterRound: 7 })

		// eslint-disable-next-line no-console
		console.log("[OSA/PART-A/DIAG]", JSON.stringify(m, null, 2))

		// PRECONDITION (a): a MANDATORY host_verification obligation is
		// really OUTSTANDING, established through REAL kernel transitions.
		expect(m.blockedItemIds).toContain(ITEM)
		expect(m.outstandingItemIds).toContain(ITEM)

		// PRECONDITION (b): the production completion gate really REFUSED
		// completion. The model said "stop" and the LEDGER still held it.
		expect(m.gateHolds.length).toBeGreaterThan(0)
		expect(m.finishReasons).toContain("stop")

		// PRECONDITION (c): the cancellation really happened, and it was an
		// EXPLICIT host abort request (not a runtime-controlled stop).
		expect(m.abortOriginObserved).toBe("explicit_abort_request")

		// THE RUN ENDED BECAUSE OF THE CANCELLATION.
		expect(m.runtimeStatus).toBe("aborted")
		expect(m.unexpectedError).toBeNull()

		// (1) NO autonomous inference after the cancellation.
		expect(m.invocationsAfterCancel).toBe(0)

		// (2) NO tool dispatch after the cancellation.
		expect(m.toolDispatchesAfterCancel).toBe(0)

		// (3) NO stagnation-recovery injection after the cancellation.
		expect(m.recoveryNoticesAfterCancel).toBe(0)

		// (4) ALLOCATION RENEWAL — NOT_EXECUTED.
		//
		// This assertion observes the item DISPOSITION, not a renewal event.
		// The obligation is still OUTSTANDING and still BLOCKED after the
		// cancellation, so no settled allocation was handed back and the
		// ledger did not advance the obligation. The renewal COUNTER itself
		// (`item.renewalCount`) lives in the durable snapshot and is NOT read
		// here, so this is NOT a measurement of allocation renewals.
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.blockedItemIds).toContain(ITEM)

		// CONSERVATION (invariant 8, 9): cancellation preserved the
		// outstanding obligation and the evidence; it fabricated NO
		// successful completion and did NOT withdraw anything.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")
		expect(m.rootDisposition).not.toBe("withdrawn")

		// eslint-disable-next-line no-console
		console.log("[OSA/PART-A/RED]", JSON.stringify(m, null, 2))
	})
})
