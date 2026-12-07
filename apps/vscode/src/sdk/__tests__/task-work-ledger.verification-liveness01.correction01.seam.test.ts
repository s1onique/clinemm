/**
 * ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 — THE PRODUCTION-SEAM INTEGRITY
 * WITNESS, AFTER THE TERMINAL WITHDRAWAL.
 *
 * DISPOSITION OF THIS ACT
 * -----------------------
 * The review disposition is `HALT_VERIFICATION_RECOVERABILITY_UNPROVEN`. The
 * delivered K3 witness proved that TWO ORDINARY NEGATIVE VERIFICATIONS of a
 * MISSING, AUTHORIZED WORKSPACE ARTIFACT were enough to authorize a
 * termination. That is RECOVERABLE work, not an established permanent refusal,
 * and the fixed receipt-count threshold is not an authoritative recoverability
 * discriminator. The verification-specific dead-end classification introduced
 * by W1 and C1 has therefore been WITHDRAWN and the incumbent BLOCKED-ONLY
 * production semantics restored.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 *   S1 — the dead-end termination travels through the PRODUCTION completion
 *        gate, and the termination assertion is bound to the AUTHORITATIVE
 *        controlled-stop reason — the runtime SNAPSHOT's `lastError`, which is
 *        where `applyStopControl` records it — never a fixture-initialized
 *        variable;
 *   S2 — the `beforeModel` composition in the witness MATCHES the production
 *        wiring: the production `composeTaskWorkLedgerBeforeModel` carries the
 *        CONTROL-PLANE BOUND and the model-visible contributions, and the
 *        dead-end termination is NOT in `beforeModel` at all — it is bound to
 *        the completion gate;
 *   S3 — the INCUMBENT BLOCKED-CLASS witness is preserved and is described
 *        accurately: it is DISTINCT from the original compound-condition
 *        incident (the W1 incident's own shape), because it is driven by a
 *        recorded external prerequisite, not by a compound-shaped condition;
 *   S4 — the ORIGINAL COMPOUND-CONDITION reproduction is ATTEMPTED through the
 *        EXISTING admission and verification operations. If admission refuses
 *        it, that executable finding is reported WITHOUT bypassing admission.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM. The model transport is the
 * only substituted boundary; the runtime, the TWL coordinator, the compiled
 * Elm kernel, the sidecar store and the completion gate are production.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentBeforeModelResult, AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	observeTaskWorkLedgerCompletionHoldDeadEnd,
	openTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const ITEM = "v1"
const OBJECTIVE = "C1 production-seam integrity: is the termination bound to the authoritative reason?"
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
let grant: string[] = []
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-verification-liveness-seam-"))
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

/** The model transport — the ONLY substituted boundary. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function partialCompletion(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface Measurement {
	readonly status: string | null
	/** The AUTHORITATIVE controlled-stop reason: the runtime SNAPSHOT's `lastError`. */
	readonly controlledStopReason: string | null
	readonly modelInvocations: number
	readonly assistantTexts: string[]
	readonly outstandingItemIds: string[]
	readonly itemStates: Record<string, string>
	readonly terminalReason: string | null
	readonly rootDisposition: string | null
	readonly attestedItemIds: string[]
	readonly unexpectedError: string | null
}


/**
 * Drive the production seam: the REAL runtime, the REAL coordinator, the REAL
 * compiled Elm kernel, the REAL completion gate.
 *
 * The INCUMBENT BLOCKED-CLASS shape (S1/S3): the obligation is committed and
 * then BLOCKED on a recorded EXTERNAL PREREQUISITE. The model's tool surface
 * has no `unblock` operation and an attestation can never answer a blocked
 * obligation, so the re-prompt is a genuine loop — the dead end the incumbent
 * production semantics recognise.
 *
 * This is DISTINCT from the ORIGINAL COMPOUND-CONDITION INCIDENT: the W1
 * incident's own shape is a COMPOUND-SHAPED machine condition
 * (`exists:A|exists:B`), which the corrected grammar REFUSES at admission
 * (`malformed_machine_verification_condition`). The witness below is driven by
 * the incumbent BLOCKED class, and it is reported as such — see S4 for the
 * compound-condition attempt.
 */
async function driveBlockedPrerequisite(sessionId: string): Promise<Measurement> {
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
		blocked: false,
		mirrorRevision: 1,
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
				items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: null }],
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
			// THE INCUMBENT DEAD-END CLASS: the obligation waits on a recorded
			// EXTERNAL PREREQUISITE. The model's tool surface has no `unblock`
			// operation, so the re-prompt is a genuine loop.
			return toolCall(`block-${index}`, "task_work_ledger", () => ({
				operation: "report_blocker",
				itemId: ITEM,
				blockers: ["external-prerequisite"],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		return partialCompletion("PARTIAL-REPORT: the obligation waits on an external prerequisite.")
	})

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		maxIterations: MAX_MODEL_INVOCATIONS + 1,
		completionPolicy: {
			// The PRODUCTION completion gate: the dead-end termination is
			// bound to THIS seam, not to `beforeModel`.
			completionGate: async (sid: string | undefined) => taskWorkLedgerCompletionGate(sid),
		},
		hooks: composeTaskWorkLedgerBeforeModel({
			beforeModel: async (context) => {
				// The PRODUCTION incumbent contribution: the completion hold as a
				// runtime reminder. It NEVER carries the dead-end termination.
				const gate = await taskWorkLedgerCompletionGate(context.snapshot.sessionId)
				// The gate answers a HOLD (a string) or a TERMINATING decision.
				// The production `beforeModel` contribution is the HOLD: the
				// terminating decision is raised by the runtime at the
				// completion-gate seam, never here.
				if (typeof gate !== "string") return undefined
				return {
					messages: [
						{
							id: "twl-hold",
							role: "system",
							content: [{ type: "text", text: gate }],
							createdAt: Date.now(),
						},
					],
				}
			},
		}),
		sessionId,
	})
	let runtimeResult: {
		status?: string
		error?: { message?: string }
		outputText?: string
		messages?: Array<{ role?: string; content?: Array<{ type?: string; text?: string }> }>
	} | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		runtimeResult = await (runtime as any).run(OBJECTIVE)
	} catch (error) {
		phase.unexpectedError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	}

	// THE AUTHORITATIVE TERMINATION OBSERVATION. The runtime deliberately
	// keeps `result.error === undefined` on an `aborted` run, and
	// `applyStopControl` records the controlled-stop reason in
	// `state.lastError`, which the snapshot publishes. This is the incumbent
	// controlled-stop reason surface — NOT a fixture-initialized variable.
	// biome-ignore lint/suspicious/noExplicitAny: the runtime is structurally typed
	const snapshot = runtime.snapshot() as { lastError?: string; status?: string }
	const controlledStopReason =
		typeof snapshot.lastError === "string" && snapshot.lastError.length > 0
			? snapshot.lastError
			: typeof runtimeResult?.error?.message === "string"
				? runtimeResult.error.message
				: null

	const committed = binding.coordinator.model()
	const rootItem = committed.items.find((entry) => entry.itemId === "root")
	const assistantTexts = (runtimeResult?.messages ?? [])
		.filter((message) => message.role === "assistant")
		.flatMap((message) => (message.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? ""))

	return {
		status: typeof runtimeResult?.status === "string" ? runtimeResult.status : (snapshot.status ?? null),
		controlledStopReason,
		modelInvocations: model.requests.length,
		assistantTexts,
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		itemStates: Object.fromEntries(committed.items.map((entry) => [entry.itemId, entry.state])),
		terminalReason: committed.terminalReason,
		rootDisposition: rootItem?.state ?? null,
		attestedItemIds: committed.items.filter((entry) => entry.state === "attested").map((entry) => entry.itemId),
		unexpectedError: phase.unexpectedError,
	}
}

describe("ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 / C1 — the production-seam integrity witness", () => {
	it("S1 — the termination is bound to the AUTHORITATIVE controlled-stop reason, and the seam matches production", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-SEAM-01"
		const m = await driveBlockedPrerequisite(sessionId)

		// The run was terminated by the RUNTIME's own controlled-stop authority.
		expect(m.status).toBe("aborted")
		expect(m.unexpectedError).toBeNull()

		// THE AUTHORITATIVE REASON: the runtime SNAPSHOT's `lastError`, which is
		// where `applyStopControl` records the controlled-stop reason. The
		// reason names the dead-end decision — NOT a fixture-initialized value.
		expect(m.controlledStopReason).not.toBeNull()
		expect(m.controlledStopReason?.startsWith("twl_completion_hold_dead_end:")).toBe(true)

		// The reason carries the CAUSAL ITEM IDENTITY: the retained reason names
		// the obligation that established the dead end, so the termination
		// evidence identifies WHICH item could not be discharged.
		expect(m.controlledStopReason).toContain(ITEM)

		// And the loop was BOUNDED: the model was not re-invoked indefinitely.
		expect(m.modelInvocations).toBeLessThan(MAX_MODEL_INVOCATIONS)
	})

	it("S2 — the production `beforeModel` composition carries NO dead-end termination", async () => {
		// The PRODUCTION composition is the SAME function the production
		// wiring uses (`sdk-session-config-builder.ts` and
		// `cline-session-factory.ts` both call
		// `composeTaskWorkLedgerBeforeModel`). The dead-end termination is
		// bound to the COMPLETION GATE, not to `beforeModel` — the W1
		// correction moved it off `beforeModel` precisely so the model's final
		// partial report survives.
		//
		// This is asserted as a property of the PRODUCTION composition: with
		// the dead-end policy ENABLED and an established dead end, the
		// `beforeModel` hook does NOT stop the request — the completion gate
		// does.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-SEAM-02"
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

		// A BLOCKED obligation: the incumbent dead-end class, established by a
		// recorded external prerequisite.
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.block(ITEM, ["external-prerequisite"])).kind).toBe("committed")

		// The dead end IS established.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(true)

		// The PRODUCTION composition, applied to a hook bag, does NOT stop the
		// request even though the dead end is established.
		const seen: Array<{ stop: boolean | undefined; reason: string | undefined }> = []
		const inner = composeTaskWorkLedgerBeforeModel({
			beforeModel: async (_context) => ({ messages: [] }) as AgentBeforeModelResult,
		})
		const composed = composeTaskWorkLedgerBeforeModel({
			beforeModel: async (context) => {
				const result = await inner.beforeModel?.(context)
				seen.push({ stop: result?.stop, reason: result?.reason })
				return result
			},
		})
		const result = (await composed.beforeModel?.({
			snapshot: { sessionId },
			request: { messages: [] },
		} as never)) as AgentBeforeModelResult | undefined
		expect(result?.stop).not.toBe(true)
		expect(seen.at(-1)?.stop).not.toBe(true)
	})

	it("S3 — the INCUMBENT BLOCKED-CLASS witness is preserved, and is DISTINCT from the compound-condition incident", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-SEAM-03"
		const m = await driveBlockedPrerequisite(sessionId)

		// The termination happened through the runtime's controlled stop.
		expect(m.status).toBe("aborted")
		expect(m.controlledStopReason?.startsWith("twl_completion_hold_dead_end:")).toBe(true)

		// CONSERVATION: the obligation is STILL outstanding and STILL
		// mandatory. Nothing was verified, attested, completed or withdrawn.
		expect(m.outstandingItemIds).toContain(ITEM)
		expect(m.attestedItemIds).not.toContain(ITEM)
		expect(m.terminalReason).toBeNull()
		expect(m.rootDisposition).not.toBe("verified")
		expect(m.rootDisposition).not.toBe("attested")
		expect(m.rootDisposition).not.toBe("withdrawn")

		// This witness's shape is an obligation waiting on a recorded EXTERNAL
		// PREREQUISITE — the incumbent dead-end class. The ORIGINAL
		// compound-condition incident is a DIFFERENT shape — see S4.
		expect(m.itemStates[ITEM]).toBe("blocked")
	})

	it("S4 — the ORIGINAL compound-condition reproduction is ATTEMPTED through the EXISTING admission operations", async () => {
		// The W1 incident's own shape is a COMPOUND-SHAPED machine condition.
		// This attempts to REPRODUCE it through the EXISTING admission and
		// verification operations — no bypass, no synthetic state.
		const sessionId = "SESSION-TWL-VL-C1-SEAM-04"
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

		const a = join(workspace, "a.txt")
		const b = join(workspace, "b.txt")
		writeFileSync(a, "A\n")
		writeFileSync(b, "B\n")

		// THE COMPOUND CONDITION, verbatim: `exists:A|exists:B`.
		const compound = `exists:${a}|exists:${b}`
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the compound obligation", verificationCondition: compound },
		])

		// EXECUTABLE FINDING. The corrected grammar is ATOMIC — ONE machine
		// predicate per condition — so the compound shape is MALFORMED
		// reserved syntax and the EXISTING admission scan REFUSES it. The
		// refusal is reported here as the executable finding; admission is NOT
		// bypassed and no synthetic state is written to force the incident.
		expect(proposed.kind).toBe("refused")
		const refusal = proposed as {
			kind: "refused"
			violation?: string
			malformedConditions?: Array<{ itemId: string; condition: string; reservedPrefix: string }>
		}
		expect(refusal.violation).toContain("malformed_machine_verification_condition")
		expect(refusal.malformedConditions?.map((entry) => entry.itemId)).toContain(ITEM)
		expect(refusal.malformedConditions?.[0]?.condition).toBe(compound)
		expect(refusal.malformedConditions?.[0]?.reservedPrefix).toBe("exists:")

		// NOTHING committed: the compound condition never became an
		// obligation, so it never became an outstanding obligation and could
		// never establish a dead end.
		const committed = binding.coordinator.model()
		expect(committed.items.find((entry) => entry.itemId === ITEM)).toBeUndefined()

		// And no dead end is established by the refused proposal.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(false)
		expect(observation?.blockedItemIds).toEqual([])
	})
})
