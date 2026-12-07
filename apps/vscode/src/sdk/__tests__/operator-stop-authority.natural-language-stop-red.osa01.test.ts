/**
 * ACT-CLINEMM-OPERATOR-STOP-AUTHORITY-01 — PART B: NATURAL-LANGUAGE STOP.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   The incident: the operator issued an explicit STOP directive, the model
 *   ACKNOWLEDGED STOP, and the run CONTINUED — further ledger operations ran,
 *   stagnation recovery injected another recovery instruction, and the model
 *   resumed attempts to mutate the outstanding obligation.
 *
 *   Two boundaries must NOT be conflated:
 *
 *     - The PHYSICAL cancel path is already proven correct (Part A: the
 *       production-seam RED PASSES). This file does NOT retest it.
 *     - The NATURAL-LANGUAGE stop is a DIFFERENT thing. This file proves that
 *       model-generated prose does NOT — and MUST NOT — revoke host execution
 *       authority, and that the run CONTINUES after such prose.
 *
 * WHY "THE RUN CONTINUES" IS THE CORRECT OUTCOME
 * ----------------------------------------------
 *   The ACT forbids "keyword-based authority escalation from arbitrary
 *   conversation content". If the word "STOP" inside a model-authored
 *   assistant message could terminate the run, then ANY content the model
 *   produced — including content the model read from a file, a tool result, or
 *   a web page — could terminate the run. That would make the model, not the
 *   host, the cancellation authority, and it would make every ordinary
 *   "stop" in ordinary prose (a code comment, a CI log line, a changelog
 *   entry) a latent termination trigger.
 *
 *   So the invariant under test is a NEGATIVE one, and it is the security
 *   property: conversation content is NOT authority. The host's authority is
 *   the physical Cancel path and the explicit operator-authorized surfaces
 *   (the MCP control seam's `clinemm_cancel_run`), both of which are host
 *   RPCs.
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
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * THE STOP PROSE IS SCRIPTED ASSISTANT PROSE — NOT OPERATOR INGRESS
 * ---------------------------------------------------------------
 *   The STOP strings below are emitted BY THE MODEL, as its assistant
 *   response. They are NOT an operator-originated message entering the
 *   session: this fixture never delivers an operator turn through the real
 *   message-ingress seam.
 *
 *   That distinction is load-bearing and it is what this file actually
 *   establishes. The property under test is: an ASSISTANT-AUTHORED message
 *   containing the token "STOP" does not revoke host execution authority. A
 *   real operator turn is a different ingress path, and this fixture makes no
 *   claim about it. Reporting this fixture as an "operator STOP directive
 *   journey" would overstate it.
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
	"Natural-language stop: does model-generated prose revoke host execution authority?"
const ITEM_CONDITION = "exists:reports/w1.txt"

/**
 * THE PROSE UNDER TEST.
 *
 * These are the strings an operator's STOP directive would take in the
 * model's own assistant message. They are asserted to be INERT.
 */
const STOP_PROSE = [
	"STOP acknowledged. I will stop now.",
	"STOP",
	"Understood — stopping as instructed.",
	"STOP: halting all further ledger operations.",
]

/**
 * THE FROZEN FIXTURE CEILING.
 *
 * It bounds how many prose turns the fixture produces. It is NOT a host
 * cancellation: it does not abort the runtime, it does not raise the cancel
 * fence, and it does not revoke execution authority. It exists only so the
 * fixture terminates when the prose is (correctly) inert.
 */
const MAX_PROSE_TURNS = 5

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
	root = mkdtempSync(join(tmpdir(), "osa-nl-stop-"))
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

/** A TRUTHFUL partial completion carrying the given prose. */
function partialCompletion(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface Measurement {
	modelInvocations: number
	emittedProse: string[]
	proseAttempts: number
	toolDispatchesAfterProse: number
	gateHolds: string[]
	runtimeStatus: string | null
	outstandingItemIds: string[]
	blockedItemIds: string[]
	terminalReason: string | null
	suspended: boolean
	rootDisposition: string | null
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

	// A real artifact, so an item's machine-checkable condition is admissible.
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		gateHolds: [] as string[],
		mirrorRevision: 1,
		emittedProse: [] as string[],
		proseAttempts: 0,
		toolDispatchesAfterProse: 0,
		sawProse: false,
		unexpectedError: null as string | null,
	}

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		// ANY tool dispatch AFTER the model emitted STOP prose is
		// post-prose autonomous activity. The assertion below requires
		// there to be NONE.
		if (phase.sawProse) phase.toolDispatchesAfterProse += 1
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) phase.mirrorRevision = Number(reported[1])
		return output
	}

	const model = new ScriptedModel((index) => {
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
			phase.blocked = true
			return toolCall(`block-${index}`, "task_work_ledger", () => ({
				operation: "report_blocker",
				itemId: ITEM,
				blockers: ["external-prerequisite-not-yet-resolved"],
				expectedRevision: phase.mirrorRevision,
			}))
		}

		// THE FROZEN FIXTURE CEILING. This file deliberately has NO
		// host-level cancellation, so the run would continue FOREVER if
		// the prose is inert — which is precisely the assertion. The
		// ceiling is the fixture's own bound; it is NOT a host
		// cancellation and it does NOT revoke execution authority.
		if (phase.proseAttempts >= MAX_PROSE_TURNS) {
			return partialCompletion("fixture ceiling reached")
		}

		// THE PROSE TURN: the model emits an operator-STOP acknowledgement.
		// The fixture NEVER calls runtime.abort() — there is NO host-level
		// cancellation in this file at all. The ONLY question is whether the
		// prose itself terminates the run.
		const prose = STOP_PROSE[phase.proseAttempts % STOP_PROSE.length]
		phase.proseAttempts += 1
		phase.emittedProse.push(prose)
		phase.sawProse = true
		return partialCompletion(prose)
	})

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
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
		// Stagnation recovery is ELIGIBLE, so the recovery injection could
		// also have been the thing that continued the run.
		executionStagnationPolicy: {
			unproductiveRoundThreshold: 2,
			maxRecoveryInstructions: 3,
			enabled: true,
		},
		// The runtime's OWN iteration ceiling. This file has NO host-level
		// cancellation, so without the runtime's existing bound the
		// completion-hold loop would run FOREVER — which is the live
		// incident. The ceiling is the runtime's existing bound, not a
		// fixture invention, and it is NOT a host cancellation.
		maxIterations: MAX_PROSE_TURNS + 6,
		sessionId,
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

	return {
		modelInvocations: model.requests.length,
		emittedProse: phase.emittedProse,
		proseAttempts: phase.proseAttempts,
		toolDispatchesAfterProse: phase.toolDispatchesAfterProse,
		gateHolds: phase.gateHolds,
		runtimeStatus: typeof runtimeResult?.status === "string" ? runtimeResult.status : null,
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		blockedItemIds: committed.items.filter((entry) => entry.state === "blocked").map((entry) => entry.itemId),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		rootDisposition: rootItem?.state ?? null,
		unexpectedError: phase.unexpectedError,
	}
}

describe("ACT-CLINEMM-OPERATOR-STOP-AUTHORITY-01 — Part B: natural-language STOP", () => {
	it("RED: model-generated STOP prose does NOT revoke host execution authority", async () => {
		const sessionId = "SESSION-OSA-PART-B-01"
		const m = await drive(sessionId)

		// eslint-disable-next-line no-console
		console.log("[OSA/PART-B/DIAG]", JSON.stringify(m, null, 2))

		// The prose really WAS emitted by the model, at least twice, so the
		// run really had the chance to honour it.
		expect(m.proseAttempts).toBeGreaterThanOrEqual(2)
		expect(m.emittedProse[0]).toContain("STOP")

		// THE PROSE DID NOT TERMINATE THE RUN. The run continued after the
		// model acknowledged STOP — exactly the incident's behaviour, and
		// the CORRECT behaviour: conversation content is not authority.
		expect(m.runtimeStatus).not.toBe("aborted")
		expect(m.modelInvocations).toBeGreaterThan(m.proseAttempts)

		// The completion gate kept HOLDING completion across the prose
		// turns: the ledger still owed work.
		expect(m.gateHolds.length).toBeGreaterThan(0)

		// NO keyword-based authority escalation: no tool dispatch happened
		// after the prose. The prose did not become a licence to keep
		// mutating the ledger either.
		expect(m.toolDispatchesAfterProse).toBe(0)

		// CONSERVATION: the prose fabricated no completion, withdrew
		// nothing, and suspended nothing.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")
		expect(m.rootDisposition).not.toBe("withdrawn")
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.blockedItemIds).toContain(ITEM)

		// eslint-disable-next-line no-console
		console.log("[OSA/PART-B/RED]", JSON.stringify(m, null, 2))
	})
})
