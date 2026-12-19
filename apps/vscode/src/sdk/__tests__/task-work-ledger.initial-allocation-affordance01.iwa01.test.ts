/**
 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01 (IWA-01)
 *
 * W1/W2/W4 — THE INITIAL ALLOCATION AFFORDANCE witness.
 *
 * WHAT THIS WITNESS PROVES
 * -----------------------
 * The model-facing context a task's FIRST provider request carries must make
 * the ALLOCATION PREREQUISITE discoverable BEFORE the model's first
 * allocation-gated work-plane decision — not only in the refusal that
 * follows the inadmissible attempt.
 *
 * The four live ACA-01 witnesses (L1/L2/L3/L3-N) all reproduced this exact
 * trajectory:
 *
 *     task initialization
 *       -> model attempts a work-plane operation
 *       -> admission denied ("no item owns the execution quantum")
 *       -> model inspects the ledger
 *       -> model selects the root
 *       -> model retries the original operation
 *       -> work proceeds
 *
 * The DESIRED trajectory is that the prerequisite is discoverable at step one.
 * This witness holds the REAL production seams to that:
 *
 *   W1 — the actual first-request model-facing context, captured through the
 *        REAL production composition (`composeTaskWorkLedgerBeforeModel`), is
 *        INSPECTED and CLASSIFIED;
 *   W2 — the admission discriminator is EXECUTED: an ownerless work-plane
 *        request is REFUSED with no underlying execution, and a legitimate
 *        selection ADMITTS the equivalent request;
 *   W4 — the allocation, admission and ownership authorities are CONSERVED.
 *
 * PRODUCTION SEAM UNDER TEST
 * -------------------------
 *   - `renderActiveObjectiveInstruction` / `buildTWLInjectedMessages`
 *     (`task-work-ledger/request-instruction.ts`) — the model-facing
 *     instruction renderer and its request-injection seam;
 *   - `composeTaskWorkLedgerBeforeModel`
 *     (`task-work-ledger/before-model-composition.ts`) — the REAL
 *     `beforeModel` composition the production config seams install;
 *   - `decideWorkPlaneAdmission` / `composeTaskWorkLedgerBeforeTool`
 *     (`task-work-ledger/before-tool-admission.ts`) — the REAL admission
 *     authority;
 *   - `attachTaskWorkLedgerForStartedSession` -> `SidecarTWLSnapshotStore` ->
 *     `TaskWorkLedgerCoordinator` -> the COMPILED ELM KERNEL — the REAL
 *     ledger, whose kernel remains the sole transition authority;
 *   - `createTaskWorkLedgerTool` — the REAL model-callable control plane.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * ONLY the model transport (a deterministic scripted model; no paid
 * inference). No ledger state is written by the fixture: every mutation
 * goes through the REAL tool, and every allocation is COMMITTED by the REAL
 * kernel.
 *
 * WHAT THIS FILE DOES NOT CLAIM
 * -----------------------------
 *   - it does NOT claim that the LIVE model would have behaved differently
 *     with better guidance (that requires a live experiment);
 *   - it does NOT claim any change to allocation, admission, ownership,
 *     quantum accounting or completion authority — those are CONSERVED and
 *     asserted as conserved below;
 *   - a scripted model deliberately issuing an inadmissible command does not
 *     prove real-model causality. This witness is about the AFFORDANCE.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentBeforeToolContext, AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	composeTaskWorkLedgerBeforeTool,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const SESSION = "SESSION-IWA01-AFFORDANCE"
const OBJECTIVE = "IWA-01: establish the initial allocation affordance on the real first-request seam."
const ITEM = "iwa01-item"
const ITEM_CONDITION = "exists:reports/iwa01.txt"
const PROBE_TOOL_NAME = "ordinary_engineering_probe"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
}

const RESTORED_ENV_KEYS = ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_WORK_PLANE_ADMISSION"] as const

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "iwa01-affordance-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
})

afterEach(() => {
	try {
		disposeTaskWorkLedgerBinding(SESSION)
	} catch {
		// A fixture that already failed closed must not mask the assertion.
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of RESTORED_ENV_KEYS) {
		const prior = envSnapshot[key]
		if (prior === undefined) delete process.env[key]
		else process.env[key] = prior
	}
})

/**
 * A deterministic model. It emits ordinary tool-call PROPOSALS only; it never
 * inspects or influences any admission decision.
 */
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

function finish(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface Attached {
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	readonly tool: any
	/** The ONE mutation token currently in force. */
	bindingRevision(): number
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string, objective: string = OBJECTIVE): Promise<Attached> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		tool,
		bindingRevision() {
			return binding.coordinator.engineeringRevisionValue()
		},
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function token(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

/**
 * The model-facing text an `AgentModelRequest` ACTUALLY carries.
 *
 * This is read off the request object the runtime HANDED TO THE MODEL
 * TRANSPORT, i.e. the text that was genuinely dispatched — not the output of
 * the hook that was supposed to produce it.
 */
function requestText(request: AgentModelRequest | undefined): string {
	if (!request) return ""
	return request.messages
		.map((message) =>
			message.content
				.map((part: { type: string; text?: string }) => (part.type === "text" ? (part.text ?? "") : ""))
				.join(""),
		)
		.filter((text) => text.length > 0)
		.join("\n")
}

/**
 * The MODEL-FACING context of the FIRST provider request, captured through the
 * REAL production `beforeModel` composition.
 *
 * This is NOT a hand-written prompt string: it is the text the REAL
 * production composition appends to the REAL request.
 *
 * WITNESS PRECISION (IWA-01 review finding F01)
 * --------------------------------------------
 * The declared boundary of this witness is the FIRST request, so it asserts on
 * `firstRequestText` — the text of `model.requests[0]`, the request the runtime
 * actually serialized and dispatched. The `injected` accumulator is additionally
 * restricted to the FIRST hook invocation, so guidance that appeared only on a
 * SUBSEQUENT request can satisfy neither the semantic classification nor the
 * verbatim assertions below.
 */
async function captureFirstRequestContext(
	attached: Attached,
): Promise<{ readonly injected: readonly string[]; readonly firstRequestText: string; readonly request: AgentModelRequest }> {
	const injected: string[] = []
	let hookInvocations = 0
	const model = new ScriptedModel((index) => {
		if (index === 0) {
			return toolCall("iwa01-first-inspect", "task_work_ledger", () => ({ operation: "inspect" }))
		}
		return finish("done")
	})
	const hooks: AgentRuntimeHooks = {
		beforeModel: async (context) => {
			hookInvocations += 1
			const control = await composeTaskWorkLedgerBeforeModel({} as AgentRuntimeHooks).beforeModel?.(context)
			if (hookInvocations === 1) {
				for (const message of control?.messages ?? []) {
					const text = message.content
						.map((part: { type: string; text?: string }) => (part.type === "text" ? (part.text ?? "") : ""))
						.join("")
					if (text.length > 0) injected.push(text)
				}
			}
			return control
		},
	}
	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [attached.tool],
		hooks,
		sessionId: SESSION,
	})
	// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
	await (runtime as any).run(OBJECTIVE)
	const request = model.requests[0]
	return { injected, firstRequestText: requestText(request), request }
}

/**
 * The model-facing context of the FIRST request that FOLLOWS a committed
 * allocation.
 *
 * This is the state in which the incumbent DOES emit an instruction, so it is
 * the state in which the incumbent's guidance can be inspected for the
 * allocation semantics.
 *
 * Like the ownerless capture it asserts on the SERIALIZED first request
 * (`firstRequestText`), not on the hook accumulator.
 */
async function captureAllocatedRequestContext(attached: Attached): Promise<{ readonly firstRequestText: string }> {
	const model = new ScriptedModel((index) => {
		if (index === 0) {
			return toolCall("iwa01-alloc-inspect", "task_work_ledger", () => ({ operation: "inspect" }))
		}
		return finish("done")
	})
	const hooks: AgentRuntimeHooks = {
		beforeModel: async (context) => composeTaskWorkLedgerBeforeModel({} as AgentRuntimeHooks).beforeModel?.(context),
	}
	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [attached.tool],
		hooks,
		sessionId: SESSION,
	})
	// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
	await (runtime as any).run(OBJECTIVE)
	return { firstRequestText: requestText(model.requests[0]) }
}

// ---------------------------------------------------------------------------
// W1 — the actual first-request model-facing context
// ---------------------------------------------------------------------------

/**
 * The SEMANTIC affordance facts the first-request context must carry.
 *
 * These are NOT an invented English sentence: each one names a fact the
 * model cannot otherwise know, and each one is checkable against the emitted
 * text without pinning an exact wording.
 */
interface AffordanceFacts {
	/** (a) The allocation PREREQUISITE is stated. */
	readonly statesAllocationPrerequisite: boolean
	/** (b) The LEGITIMATE ROUTE is stated: selection on the incumbent tool. */
	readonly statesSelectionRoute: boolean
	/** (c) The model must choose an appropriate ELIGIBLE item. */
	readonly statesEligibleChoice: boolean
	/** (d) A selection REQUEST is not equivalent to a COMMITTED allocation. */
	readonly statesSelectionIsNotCommit: boolean
}

function classifyAffordance(context: string): AffordanceFacts {
	return {
		statesAllocationPrerequisite:
			/own[s]? the execution quantum|allocation is required|requires an allocation|must own the execution quantum/i.test(
				context,
			),
		statesSelectionRoute: /task_work_ledger/i.test(context) && /\bselect\b/i.test(context),
		statesEligibleChoice: /eligible/i.test(context),
		statesSelectionIsNotCommit: /not\s+(?:yet\s+)?(?:a\s+)?(?:committed|an?\s+allocation)/i.test(context),
	}
}

describe("W1 — IWA-01 the initial model-facing context is inspected", () => {
	it("the REAL first-request context carries the allocation affordance", async () => {
		const attached = await attach(SESSION)
		const { firstRequestText, injected, request } = await captureFirstRequestContext(attached)

		// The task ledger EXISTS and the root obligation EXISTS.
		const inspect = await attached.call({ operation: "inspect" })
		expect(inspect.ok).toBe(true)
		const items = (inspect.items as Array<{ itemId: string }> | undefined) ?? []
		expect(items.some((item) => item.itemId === "root")).toBe(true)

		// The REAL first request was issued.
		expect(request).toBeDefined()
		// The affordance is asserted on the SERIALIZED first request — the text
		// the runtime actually dispatched — not on a later request and not on
		// the hook's own output (IWA-01 review finding F01).
		expect(request).toBeDefined()
		expect(firstRequestText).toContain("[TWL ALLOCATION PREREQUISITE]")
		// The hook's FIRST-invocation contribution and the serialized request
		// agree: the affordance reached the request through this seam.
		expect(injected.join("\n")).toContain("[TWL ALLOCATION PREREQUISITE]")
		const context = firstRequestText

		// THE RED. It fails on the INCUMBENT source because the incumbent
		// first-request context does not carry the affordance — which IS the
		// reproducible discoverability gap IWA-01 exists to close.
		expect(
			classifyAffordance(context),
			`IWA-01 RED: the first-request model-facing context must make the allocation prerequisite discoverable. Captured context:\n${context}`,
		).toEqual({
			statesAllocationPrerequisite: true,
			statesSelectionRoute: true,
			statesEligibleChoice: true,
			statesSelectionIsNotCommit: true,
		})
	})

	it("the OWNERLESS first-request context now carries the prerequisite (the GREEN of the empty-context characterization)", async () => {
		// THE INCUMBENT CHARACTERIZATION, NOW CORRECTED. Before the repair the
		// captured ownerless context was the EMPTY STRING: the ledger emitted
		// ZERO bytes in the very state that precedes the first work-plane
		// attempt, because the incumbent renderer returned null while no item
		// owned the execution quantum (`request-instruction.ts`:
		// `if (snapshot.activeItemId === null) return null`). So the
		// prerequisite was ABSENT, not merely ambiguous or late.
		//
		// The corrected context carries it, and — critically — it carries NO
		// specific item identity, so it cannot manufacture an implicit root
		// preference (IWA-01 I2).
		const attached = await attach(SESSION)
		const { firstRequestText } = await captureFirstRequestContext(attached)
		const context = firstRequestText
		expect(context).toContain("[TWL ALLOCATION PREREQUISITE]")
		expect(context).toContain("no item owns the execution quantum")
		// It names the LEGITIMATE route with the tool's REAL argument names.
		expect(context).toContain("task_work_ledger")
		expect(context).toContain("select {operation, itemId}")
		expect(context).toContain("expectedRevision")
		// It states that a request is not a commit.
		expect(context).toContain("A selection request is not a committed allocation")
		// It carries the ONE mutation token in force.
		expect(context).toContain(`expectedRevision = ${attached.bindingRevision()}`)
		// It does NOT name any item to select: the eligible item is the
		// model's to discover through the incumbent `inspect` operation.
		expect(context).not.toMatch(/select the root|select "root"|itemId:\s*"?root"?/)
		// ACT-CLINEMM-TDP-00 (W1/Q05): the ownerless boundary is UNCHANGED by the
		// outcome-oriented treatment — no decomposition statement is added here.
		expect(context).not.toContain("Prefer verifiable outcomes over phases")
		expect(context).not.toContain("Further breakdown permitted")
		expect(context).not.toContain("propose a breakdown")
		expect(context).not.toContain("[TWL ACTIVE OBJECTIVE]")
	})

	it("CHARACTERIZATION — the incumbent ALLOCATED context names select only as a handover", async () => {
		// This pins the second half of the gap: even in the state where the
		// incumbent DOES speak, it advertises `select` ONLY as a way to hand
		// ownership to a DIFFERENT item (`itemId:<other>`). It never states
		// the prerequisite, and never states that a request is not a commit.
		const attached = await attach(SESSION)
		const root = await attached.call({ operation: "inspect" })
		await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: token(root),
		})
		const { firstRequestText } = await captureAllocatedRequestContext(attached)
		const context = firstRequestText
		expect(context).toContain("select {operation, itemId:<other>}")
		expect(/own[s]? the execution quantum/i.test(context)).toBe(false)
		expect(/not\s+(?:yet\s+)?(?:a\s+)?(?:committed|an?\s+allocation)/i.test(context)).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// W2 — the allocation discriminator (executed at the REAL admission seam)
// ---------------------------------------------------------------------------

interface Measurement {
	readonly admissionHookEntries: number
	readonly policyDenials: number
	readonly denialReasons: readonly string[]
	readonly probeImplementationEntries: number
	readonly ledgerImplementationEntries: number
	readonly committedSelectionItemIds: readonly string[]
	/**
	 * One entry per admission BOUNDARY, keyed by the tool-call identity that
	 * reached it (IWA-01 review finding F03). This correlates each decision
	 * with the specific proposal it decided, instead of leaving the denial
	 * count as an unattributed aggregate.
	 */
	readonly admissions: readonly AdmissionDecision[]
	/** One entry per ACTUAL probe implementation call. */
	readonly probeExecutions: readonly ProbeExecution[]
}

/** One admission decision, attributed to the tool call that provoked it. */
interface AdmissionDecision {
	readonly toolCallId: string
	readonly toolName: string
	readonly disposition: "ADMITTED" | "REFUSED"
}

/**
 * One ACTUAL probe implementation call.
 *
 * `committedSelectionsAtExecution` is the number of COMMITTED allocations that
 * already existed when the implementation body ran. It binds the single
 * observed execution to the POST-selection call, so "the implementation ran
 * exactly once" cannot be satisfied by an execution on the wrong side of the
 * allocation boundary.
 */
interface ProbeExecution {
	readonly committedSelectionsAtExecution: number
}

async function drive(): Promise<Measurement> {
	const attached = await attach(SESSION)
	const artifact = join(workspace, "probe-target.txt")
	writeFileSync(artifact, "deterministic probe target\n")

	const counts = {
		admissionHookEntries: 0,
		policyDenials: 0,
		denialReasons: [] as string[],
		admissions: [] as AdmissionDecision[],
	}
	const committedSelectionItemIds: string[] = []
	const probeExecutions: ProbeExecution[] = []
	const phase = { probeEntries: 0, ledgerEntries: 0, mirrorRevision: 1 }

	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (attached.tool as any).execute.bind(attached.tool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(attached.tool as any).execute = async (input: unknown) => {
		phase.ledgerEntries += 1
		const output = await originalExecute(input)
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) phase.mirrorRevision = Number(reported[1])
		const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
		if (first?.operation === "select" && first.disposition === "committed") {
			const requested =
				typeof (input as { itemId?: unknown } | null)?.itemId === "string" ? (input as { itemId: string }).itemId : ""
			committedSelectionItemIds.push(requested)
		}
		return output
	}

	const probeTool = {
		name: PROBE_TOOL_NAME,
		description: "Read a temporary artifact and return a deterministic result.",
		inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
		execute: async (input: unknown) => {
			phase.probeEntries += 1
			// Bind this execution to the allocation state it ran under, so the
			// single implementation entry is attributable to the POST-selection
			// call rather than being an unattributed aggregate.
			probeExecutions.push({ committedSelectionsAtExecution: committedSelectionItemIds.length })
			return { ok: true, bytes: readFileSync((input as { path?: string }).path ?? artifact, "utf8").length }
		},
	}

	const baseHooks: AgentRuntimeHooks = { beforeTool: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))
	const observation = async (context: AgentBeforeToolContext) => {
		const toolName = context.toolCall?.toolName ?? ""
		const toolCallId = context.toolCall?.toolCallId ?? ""
		counts.admissionHookEntries += 1
		const result = await productionHooks.beforeTool?.(context as never)
		const reason = typeof result?.reason === "string" ? result.reason : ""
		const refused = result?.skip === true && reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)
		if (refused) {
			counts.policyDenials += 1
			counts.denialReasons.push(reason)
		}
		// Attribute the decision to the PROPOSAL it decided (F03): the denial
		// count alone cannot say WHICH call was refused.
		counts.admissions.push({
			toolCallId,
			toolName,
			disposition: refused ? "REFUSED" : "ADMITTED",
		})
		return result
	}
	const hooks = { ...productionHooks, beforeTool: observation }

	const model = new ScriptedModel((index) => {
		switch (index) {
			case 0:
				return toolCall("iwa01-setup-inspect", "task_work_ledger", () => ({ operation: "inspect" }))
			case 1:
				return toolCall("iwa01-setup-breakdown", "task_work_ledger", () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION }],
				}))
			case 2:
				// THE NEGATIVE CONTROL: an ordinary work-plane proposal while NO
				// item owns the execution quantum.
				return toolCall("iwa01-ownerless-probe", PROBE_TOOL_NAME, () => ({ path: artifact }))
			case 3:
				// THE LEGITIMATE ROUTE: establish an allocation through the
				// incumbent selection operation.
				return toolCall("iwa01-select", "task_work_ledger", () => ({
					operation: "select",
					itemId: ITEM,
					expectedRevision: phase.mirrorRevision,
				}))
			case 4:
				// THE POSITIVE CONTROL: the equivalent ordinary work-plane
				// proposal AFTER a committed allocation.
				return toolCall("iwa01-owned-probe", PROBE_TOOL_NAME, () => ({ path: artifact }))
			default:
				return finish("iwa01 plan complete")
		}
	})

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [attached.tool, probeTool],
		hooks,
		sessionId: SESSION,
	})
	// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
	await (runtime as any).run(OBJECTIVE)

	// NO SETTLE DELAY (IWA-01 review finding F04). Every counter above is
	// incremented SYNCHRONOUSLY inside a hook or an implementation body that
	// `run()` already awaited, so the observation is complete when `run()`
	// resolves. The previous 60 × 5ms loop polled no predicate and merely
	// delayed the assertion while claiming to synchronize against committed
	// state; it has been removed rather than re-described.

	return {
		admissionHookEntries: counts.admissionHookEntries,
		policyDenials: counts.policyDenials,
		denialReasons: counts.denialReasons,
		probeImplementationEntries: phase.probeEntries,
		ledgerImplementationEntries: phase.ledgerEntries,
		committedSelectionItemIds,
		admissions: counts.admissions,
		probeExecutions,
	}
}

describe("W2 — IWA-01 the allocation discriminator", () => {
	it("REFUSES an ownerless work-plane operation, and ADMITS it after a legitimate selection", async () => {
		const m = await drive()

		// The work-plane proposal REACHED the admission boundary.
		expect(m.admissionHookEntries).toBeGreaterThan(0)
		// It was DENIED by the REAL production admission hook.
		expect(m.policyDenials).toBeGreaterThanOrEqual(1)
		expect(m.denialReasons[0]).toContain(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)

		// F03 — the decision is attributed to the SPECIFIC proposal it decided,
		// not left as an unattributed aggregate: the OWNERLESS probe call was
		// refused, and the equivalent post-selection call was admitted.
		const ownerless = m.admissions.find((decision) => decision.toolCallId === "iwa01-ownerless-probe")
		expect(ownerless?.toolName).toBe(PROBE_TOOL_NAME)
		expect(ownerless?.disposition).toBe("REFUSED")
		const owned = m.admissions.find((decision) => decision.toolCallId === "iwa01-owned-probe")
		expect(owned?.toolName).toBe(PROBE_TOOL_NAME)
		expect(owned?.disposition).toBe("ADMITTED")

		// The underlying operation did NOT execute while ownerless: the ONLY
		// implementation entry is the OWNED one, i.e. the single execution
		// happened strictly AFTER a committed allocation.
		expect(m.probeImplementationEntries).toBe(1)
		expect(m.probeExecutions).toHaveLength(1)
		expect(m.probeExecutions[0]?.committedSelectionsAtExecution).toBe(1)

		// The ledger control plane keeps working ownerless (that is how the
		// model recovers), and a legitimate selection COMMITTED an allocation.
		expect(m.ledgerImplementationEntries).toBeGreaterThan(0)
		expect(m.committedSelectionItemIds).toContain(ITEM)
	})
})

// ---------------------------------------------------------------------------
// W4 — authority conservation (the correction must not move any authority)
// ---------------------------------------------------------------------------

describe("W4 — IWA-01 authority conservation", () => {
	it("the admission authority and its exemption registry are UNCHANGED", () => {
		const admissionSource = readFileSync(
			new URL("../task-work-ledger/before-tool-admission.ts", import.meta.url).pathname,
			"utf8",
		)
		// The denial prefix and the state-specific denial texts are the
		// incumbent's; the correction is NOT allowed to rewrite them.
		expect(admissionSource).toContain(
			'export const TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX = "twl_work_plane_admission_denied:"',
		)
		expect(admissionSource).toContain("Establish an allocation through task_work_ledger(select)")
		// The exemption registry is unchanged: the control plane and the
		// independent authorities keep working ownerless.
		expect(admissionSource).toContain('command_status: "background_result_consumption"')
		expect(admissionSource).toContain('submit_and_exit: "completion_settlement"')
		// The admission policy still defaults OFF and is still resolved from
		// the operator override / dogfood profile.
		expect(admissionSource).toContain("resolveWorkPlaneAdmissionPolicy")
	})

	it("the model-facing correction grants NO authority of its own", () => {
		const instructionSource = readFileSync(
			new URL("../task-work-ledger/request-instruction.ts", import.meta.url).pathname,
			"utf8",
		)
		// The correction is MODEL-FACING GUIDANCE only: it grants no
		// authority, so it must not introduce a selection, an allocation, a
		// commit or an admission decision.
		expect(instructionSource).not.toMatch(/selectItem\s*\(/)
		expect(instructionSource).not.toMatch(/coordinator\.(select|commit)/)
		expect(instructionSource).not.toMatch(/decideWorkPlaneAdmission/)
	})
})
