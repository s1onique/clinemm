/**
 * ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 (W1) — THE VERIFICATION DEAD END.
 *
 * THE INCIDENT
 * ------------
 * `manual-incident-mxcvt9bj-1-mzv1vk`: the run re-prompted forever. The ledger
 * held completion, the root completion was CORRECTLY WITHHELD, and no model
 * invocation made progress — an unbounded autonomous inference loop.
 *
 * THE CAUSAL SHAPE (reproduced here at the REAL production seam)
 * --------------------------------------------------------------
 *   - a MANDATORY `host_verification` obligation whose condition cannot be
 *     adjudicated by the host;
 *   - the host answers `unavailable` (the kernel keeps the item
 *     `awaiting_verification` — Transition.elm `consumeVerification` maps
 *     `VerdictUnavailable -> AwaitingVerification`);
 *   - the model REPEATS the request, and the host refuses it again — the
 *     refusal is PERMANENT because nothing about the artifact or the authority
 *     changed;
 *   - the root completion is correctly withheld (the ledger still owes work);
 *   - no meaningful progress is made.
 *
 * THE DEFECT
 * ----------
 * The incumbent completion-hold dead end
 * (`completion-hold-dead-end.ts` → `decideCompletionHoldDeadEnd`) is
 * established ONLY when EVERY effective outstanding obligation is `blocked` —
 * an obligation waiting on a recorded EXTERNAL prerequisite that the model
 * cannot discharge.
 *
 * A `host_verification` obligation whose condition the host CANNOT adjudicate
 * is a DIFFERENT kind of un-dischargeable obligation: the model has no
 * operation that can discharge it (the model's tool surface has no
 * "adjudicate a condition" operation; `attest_completion` is refused for a
 * host-verification requirement — `HostVerificationRequired`), and no external
 * authority is waiting on a recorded prerequisite. So it is NEITHER actionable
 * NOR blocked — and the incumbent predicate answers `model_can_continue`,
 * admitting the invocation forever.
 *
 * WHAT THIS FILE PROVES
 * ---------------------
 *   W1.1 (RED) — with the incumbent policy ENABLED, an unchanged permanent
 *          verification refusal does NOT stop the re-prompt loop: the run keeps
 *          invoking the model, and the completion-hold dead end is never
 *          established.
 *   W1.2 (RED) — the same state under the INCUMBENT CONFIGURATION (the policy
 *          absent → DEFAULT OFF) is likewise never recognised.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM. The model transport is the
 * only substituted boundary; the runtime, the TWL coordinator, the compiled Elm
 * kernel, the sidecar store and the completion gate are production.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentBeforeModelContext, AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

/** The MANDATORY obligation whose condition the host CANNOT adjudicate. */
const ITEM = "v1"
const OBJECTIVE = "Verification liveness qualification: does a permanent verification refusal stop the loop?"
/**
 * A machine-checkable condition whose artifact the host OBSERVED AT COMMIT TIME
 * and can NEVER observe afterwards.
 *
 * The admission scan admits a condition whose artifact is (or would be)
 * observable under the authority in force. The CONSERVATION path then removes
 * that authority, and the already-committed obligation becomes permanently
 * un-adjudicable: every verification attempt is refused again, with the SAME
 * verdict, forever.
 *
 * This is the incident's shape exactly: the obligation is committed, mandatory
 * and host-verified; the host CANNOT decide it; and the model has no operation
 * that can discharge it (`attest_completion` is refused for a host-verification
 * requirement — `HostVerificationRequired`).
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
/** The bounded observation grant that is in force at COMMIT time only. */
let grant: string[] = []
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-verification-liveness-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	grant = []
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

const PARTIAL_REPORT =
	"PARTIAL-REPORT: the verification condition cannot be adjudicated, so the obligation cannot be discharged."

interface Measurement {
	modelInvocations: number
	partialCompletionAttempts: number
	gateHolds: number
	runtimeStatus: string | null
	outputText: string | null
	assistantTexts: string[]
	outstandingItemIds: string[]
	itemStates: Record<string, string>
	attestedItemIds: string[]
	terminalReason: string | null
	suspended: boolean
	rootDisposition: string | null
	terminationAuthority: "fixture_ceiling" | "runtime_authority" | "unexpected_error"
	unexpectedError: string | null
}

async function drive(sessionId: string): Promise<Measurement> {
	// The COMMIT-time observation authority: a bounded grant that names the
	// directory the artifact lives in. It is revoked before the model runs, so
	// the already-committed obligation becomes permanently un-adjudicable.
	const evidenceDir = join(root, "evidence")
	mkdirSync(evidenceDir, { recursive: true })
	const artifact = join(evidenceDir, "v1.txt")
	writeFileSync(artifact, "EVIDENCE-V1\n")
	grant = [evidenceDir]

	const binding = await openTaskWorkLedgerBinding({
		sessionId,
		taskId: sessionId,
		objective: OBJECTIVE,
		completionCondition: null,
		items: [],
		enabled: true,
		sessionsDir,
		workspaceRoots: [workspace],
		observationRoots: () => grant,
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)

	const phase = {
		decomposed: false,
		selected: false,
		verificationRequests: 0,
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
				items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` }],
			}))
		}
		if (!phase.selected) {
			phase.selected = true
			// The obligation is now COMMITTED. The observation authority is
			// revoked, so from here on the host CANNOT adjudicate the committed
			// condition — every verification attempt is refused again, with the
			// SAME verdict, forever.
			grant = []
			return toolCall(`select-${index}`, "task_work_ledger", () => ({
				operation: "select",
				itemId: ITEM,
				expectedRevision: phase.mirrorRevision,
			}))
		}
		if (phase.verificationRequests < 3) {
			// The model REPEATS the verification request. The host refuses it
			// again every time — the refusal is PERMANENT because nothing about
			// the condition or the authority changed.
			phase.verificationRequests += 1
			return toolCall(`verify-${index}`, "task_work_ledger", () => ({
				operation: "request_verification",
				itemId: ITEM,
				expectedRevision: phase.mirrorRevision,
			}))
		}
		// The TRUTHFUL partial completion attempt — the model tries to finish.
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
		itemStates: Object.fromEntries(committed.items.map((entry) => [entry.itemId, entry.state])),
		attestedItemIds: committed.items.filter((entry) => entry.state === "attested").map((entry) => entry.itemId),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		rootDisposition: rootItem?.state ?? null,
		terminationAuthority: phase.stoppedBy,
		unexpectedError: phase.unexpectedError,
	}
}

describe("ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 / W1 — the verification dead end", () => {
	it("W1.1 GREEN — an unchanged permanent verification refusal CANNOT sustain indefinite inference (policy ENABLED)", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-01"
		const m = await drive(sessionId)

		// The ledger really HOLDS completion: the obligation is still
		// outstanding and the root completion is CORRECTLY WITHHELD.
		expect(m.gateHolds).toBeGreaterThan(0)
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")
		expect(m.rootDisposition).not.toBe("withdrawn")

		// The obligation is in the state the host refusal leaves it in:
		// `in_progress` — outstanding, with a NEGATIVE receipt and NO pending
		// request. It is not `blocked` (no external prerequisite is recorded),
		// so the INCUMBENT dead-end condition alone cannot recognise it.
		expect(m.itemStates[ITEM]).toBe("in_progress")

		// THE GREEN: the loop is STOPPED through the runtime's own controlled
		// stop authority — not the fixture ceiling, not an unexpected error.
		expect(m.terminationAuthority).toBe("runtime_authority")
		expect(m.unexpectedError).toBeNull()
		expect(m.runtimeStatus).toBe("aborted")

		// And the loop was BOUNDED: the model was not re-invoked indefinitely.
		expect(m.modelInvocations).toBeLessThan(MAX_MODEL_INVOCATIONS)
	})

	it("W1.2 — the INCUMBENT CONFIGURATION (policy absent → DEFAULT OFF) is preserved", async () => {
		// The incumbent configuration: the switch is ABSENT.
		delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
		const sessionId = "SESSION-TWL-VL-02"
		const m = await drive(sessionId)

		expect(m.gateHolds).toBeGreaterThan(0)
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.itemStates[ITEM]).toBe("in_progress")

		// The incumbent DEFAULT is unchanged: the policy stays OFF, so the
		// termination is NOT taken and the loop continues to the fixture
		// ceiling. The repair does not silently enable the mechanism.
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.modelInvocations).toBeGreaterThanOrEqual(MAX_MODEL_INVOCATIONS)
	})

	it("W1.3 GREEN — an UNSUCCESSFUL termination preserves the outstanding obligations", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-03"
		const m = await drive(sessionId)

		expect(m.terminationAuthority).toBe("runtime_authority")

		// CONSERVATION: the un-adjudicable obligation is STILL outstanding and
		// STILL mandatory. Nothing was verified, attested or withdrawn, and no
		// terminal disposition was invented.
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.attestedItemIds).not.toContain(ITEM)
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")
		expect(m.rootDisposition).not.toBe("withdrawn")
	})

	it("W1.4 GREEN — a VALID, ADJUDICABLE verification remains unaffected", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-04"

		// The artifact is INSIDE the workspace authority and is never removed, so
		// the host CAN adjudicate the condition: the obligation is genuinely
		// dischargeable and must NOT be classified as a dead end.
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)
		writeFileSync(join(workspace, "v1.txt"), "EVIDENCE-V1\n")

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: "exists:v1.txt" },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")

		// The host adjudicates the condition and the item is VERIFIED.
		const verified = await binding.coordinator.verifyItem(ITEM)
		expect(verified.kind).toBe("committed")
		expect(binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)?.state).toBe("verified")

		// The observation reports NOTHING outstanding, so no dead end exists.
		const { observeTaskWorkLedgerCompletionHoldDeadEnd } = await import("../task-work-ledger/session-host")
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingUndischargeable).toBe(false)
	})

	it("W1.5 GREEN — a PENDING host verdict (the host's answer is still owed) is NOT a dead end", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-05"
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: "exists:v1.txt" },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")
		// The host's verdict is REQUESTED and still owed: the run must WAIT.
		expect((await binding.coordinator.requestVerification(ITEM)).kind).toBe("committed")

		const { observeTaskWorkLedgerCompletionHoldDeadEnd } = await import("../task-work-ledger/session-host")
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingUndischargeable).toBe(false)
		expect(observation?.unadjudicableItemIds).not.toContain(ITEM)
	})

	it("W1.6 GREEN — an ACTIONABLE obligation remains unaffected", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-06"
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)

		// A PENDING obligation is actionable: the model can still discharge it,
		// so no dead end is established.
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: null },
				])
			).kind,
		).toBe("committed")

		const { observeTaskWorkLedgerCompletionHoldDeadEnd } = await import("../task-work-ledger/session-host")
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingUndischargeable).toBe(false)
		expect(observation?.unadjudicableItemIds).not.toContain(ITEM)
	})

	it("W1.7 GREEN — the INCUMBENT blocked class still establishes the dead end", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-07"
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.block(ITEM, ["external-prerequisite"])).kind).toBe("committed")

		const { observeTaskWorkLedgerCompletionHoldDeadEnd } = await import("../task-work-ledger/session-host")
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		// The INCUMBENT class is preserved: allOutstandingBlocked is unchanged.
		expect(observation?.allOutstandingBlocked).toBe(true)
		expect(observation?.allOutstandingUndischargeable).toBe(true)
		expect(observation?.blockedItemIds).toContain(ITEM)
	})
})
