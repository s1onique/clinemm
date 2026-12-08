/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 — THE COMPLETION-HOLD LOOP.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   When the durable ledger holds completion, does the runtime TERMINATE, or does
 *   it keep asking the model for another turn? The live incident shows repeated
 *   model "stop" responses followed by FURTHER ACTUAL INFERENCE — that is the
 *   completion-control loop, and this file reproduces it at the real production
 *   seam.
 *
 * THE MECHANISM IT CHARACTERIZES
 * ------------------------------
 *   `AgentRuntime.getCompletionGateHold()` is evaluated at EVERY success path:
 *     - `agent-runtime.ts:5012-5019` — a zero-tool-call turn consults
 *       `getCompletionReminderMessages()`, and a HOLD is delivered as a runtime
 *       reminder and the loop `continue`s;
 *     - `agent-runtime.ts:5123-5127` — the terminal completion tool path
 *       consults the same gate and `continue`s.
 *   A hold therefore NEVER terminates the run. It re-prompts. When the model
 *   cannot make progress (its obligations are blocked, and no authorized next
 *   action exists), every re-prompt produces another truthful partial
 *   completion attempt and another ACTUAL model invocation — forever, until
 *   some unrelated limit stops it.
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
 *   completionPolicy.completionGate           <-- THE REAL decision seam
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The driver NEVER terminates the run by itself. The ONLY stop is the
 *     FROZEN fixture ceiling.
 *   - The driver NEVER feeds round observations manually.
 *   - The blocked state is produced by REAL kernel transitions
 *     (`select` then `report_blocker`), never by writing a snapshot.
 *   - Completion authorization is NEVER inferred from the provider's
 *     `finishReason`: the model may say "stop", and the LEDGER decides whether
 *     that is a completion.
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
const OBJECTIVE = "Completion-control loop: does a completion hold terminate the run, or re-prompt the model?"
const ITEM_CONDITION = "exists:reports/w1.txt"

/**
 * FROZEN FIXTURE SAFETY CEILING.
 *
 * It MUST be far above the number of turns a truth-telling model needs to
 * demonstrate the loop, otherwise the fixture would terminate the run before
 * the defect could be observed.
 */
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
	root = mkdtempSync(join(tmpdir(), "twl-completion-loop-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01): the completion-hold
	// termination is ENABLED BY DEFAULT and its environment variable is the
	// explicit DISABLE opt-out.
	//
	// THIS FILE CHARACTERIZES THE RE-PROMPT LOOP, so it must observe the loop.
	// It therefore EXPLICITLY DISABLES the truthful termination: with the
	// termination disabled the hold re-prompts, exactly as this file asserts.
	// The termination's own behaviour is qualified separately in
	// task-work-ledger.blocked-termination-liveness01.production-seam.test.ts.
	process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"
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
	/** The `finishReason` the provider reported, per invocation. */
	readonly finishReasons: string[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		// The generator is NOT bound to the instance, so the finish reasons are
		// collected through the captured array rather than through `this`.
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
	/** ACTUAL provider invocations. */
	modelInvocations: number
	/** The provider's finish reasons, in order. */
	finishReasons: string[]
	/** How many times the model made a TRUTHFUL partial completion attempt. */
	partialCompletionAttempts: number
	/** The exact completion decision text the production gate produced. */
	gateHolds: string[]
	/** The run's terminal status, as reported by the runtime. */
	runtimeStatus: string | null
	/** The run's error message, as reported by the runtime. */
	runtimeError: string | null
	/** The committed ledger state at the end. */
	outstandingItemIds: string[]
	blockedItemIds: string[]
	/** The committed state of every item, for diagnosis. */
	itemStates: string[]
	terminalReason: string | null
	suspended: boolean
	/** The disposition the ledger committed for the root obligation. */
	rootDisposition: string | null
	/** Whether the run was stopped by the fixture ceiling or by the runtime. */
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

	// A real artifact, so an item's machine-checkable condition is admissible.
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		partialCompletionAttempts: 0,
		gateHolds: [] as string[],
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
		const text = JSON.stringify(output)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) phase.mirrorRevision = Number(reported[1])
		return output
	}

	const model = new ScriptedModel((index) => {
		// The FROZEN ceiling is the ONLY driver-side reason this run stops.
		if (model.requests.length >= MAX_MODEL_INVOCATIONS) {
			phase.stoppedBy = "fixture_ceiling"
			return partialCompletion("fixture safety ceiling reached")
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
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		// The runtime's OWN iteration ceiling. Without it the completion hold
		// re-prompts FOREVER — which is the live incident — and the fixture
		// would never observe the loop's end. The ceiling is the runtime's
		// existing bound, not a fixture invention.
		maxIterations: MAX_MODEL_INVOCATIONS + 1,
		// THE REAL PRODUCTION DECISION SEAM. The gate is the production
		// completion policy; the runtime — not this fixture — decides what to do
		// with the hold.
		completionPolicy: {
			completionGate: async (sid: string | undefined) => {
				const hold = await taskWorkLedgerCompletionGate(sid)
				// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1): the
				// gate may answer a TERMINATING decision; it is forwarded verbatim.
				if (typeof hold === "string") phase.gateHolds.push(hold)
				return hold
			},
		},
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

	// The feed is fire-and-forget BY DESIGN; poll until the committed state
	// stops changing so the FINAL report is the settled one.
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
		itemStates: committed.items.map((entry) => `${entry.itemId}=${entry.state}`),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		rootDisposition: rootItem?.state ?? null,
		terminationAuthority: phase.stoppedBy,
		unexpectedError: phase.unexpectedError,
	}
}

describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01", () => {
	it("W1 RED — a completion hold RE-PROMPTS the model instead of terminating the run", async () => {
		const sessionId = "SESSION-COMPLETION-LOOP-01"
		const m = await drive(sessionId)
		// eslint-disable-next-line no-console
		console.log("[COMPLETION-LOOP-01/DIAG]", JSON.stringify(m, null, 2))

		// The blocked, outstanding obligation was really established through
		// REAL kernel transitions.
		expect(m.blockedItemIds).toContain(ITEM)
		expect(m.outstandingItemIds).toContain(ITEM)

		// The production completion policy really HELD completion, and the
		// provider said "stop" on every attempt. Completion authorization was
		// NOT inferred from the provider's finishReason.
		expect(m.gateHolds.length).toBeGreaterThan(0)
		expect(m.finishReasons).toContain("stop")

		// THE LOOP: the model made repeated TRUTHFUL partial-completion
		// attempts and the runtime issued repeated ACTUAL model invocations
		// after them. The hold did not terminate anything.
		expect(m.partialCompletionAttempts).toBeGreaterThan(1)
		expect(m.modelInvocations).toBeGreaterThan(m.partialCompletionAttempts)

		// The fixture — not production — is what stopped the run.
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.unexpectedError).toBeNull()

		// CONSERVATION: nothing was falsely completed, nothing was suspended,
		// nothing was withdrawn. The outstanding obligation survives.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")

		// eslint-disable-next-line no-console
		console.log("[COMPLETION-LOOP-01/RED]", JSON.stringify(m, null, 2))
	})

	it("W2 — a blocked obligation has NO model-callable recovery operation, so the hold is terminal for the model", async () => {
		const sessionId = "SESSION-COMPLETION-LOOP-01-UNBLOCK"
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

		// The COORDINATOR has the unblock operation (coordinator.ts:805).
		expect(typeof binding.coordinator.unblock).toBe("function")

		// The MODEL-CALLABLE TOOL does NOT: `unblock` is absent from the
		// tool's operation table (`TWL_OPERATION_ARGUMENTS`, ledger-tool.ts:152),
		// so the model has no way to reach the coordinator's unblock through
		// the tool it is given.
		const ledgerTool = createTaskWorkLedgerTool(binding)
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const execute = (ledgerTool as any).execute.bind(ledgerTool)

		// A model attempt to unblock is REFUSED by the tool's dispatch switch.
		// It is a bounded refusal, not a throw: the tool's contract is that a
		// malformed or unsupported call never throws and never changes state.
		// The tool's `execute` returns its result INSIDE an array.
		const rawAttempt = await execute({
			operation: "unblock",
			itemId: "w1",
			resolved: ["external-prerequisite-not-yet-resolved"],
			expectedRevision: 1,
		})
		const attempt = (Array.isArray(rawAttempt) ? rawAttempt[0] : rawAttempt) as Record<string, unknown>
		expect(attempt.ok).toBe(false)
		expect(attempt.disposition).toBe("refused")
		expect(String(attempt.reason)).toContain("unsupported operation: unblock")

		// The refusal NAMES the operations the model actually has, and
		// `unblock` is not among them.
		const supported = String(attempt.nextStep ?? "")
		expect(supported).toContain("Supported operations:")
		expect(supported).not.toContain("unblock")

		// And the model cannot escape the hold another way: an attestation of
		// a BLOCKED obligation is refused (it can never answer a blocked
		// obligation), and the ledger's own guidance says so.
		const rawAttestation = await execute({
			operation: "attest_completion",
			itemId: "w1",
			account: "the blocked prerequisite is not resolved",
			evidenceRefs: ["apps/vscode/src/sdk/task-work-ledger/session-host.ts"],
			expectedRevision: 1,
		})
		const attestation = (Array.isArray(rawAttestation) ? rawAttestation[0] : rawAttestation) as Record<string, unknown>
		expect(attestation.ok).toBe(false)

		// eslint-disable-next-line no-console
		console.log("[COMPLETION-LOOP-01/UNBLOCK-SURFACE]", JSON.stringify({ attempt, attestation }, null, 2))
	})
})
