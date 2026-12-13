/**
 * ACT-CLINEMM-TWL-EXECUTION-ADMISSION-01 — WORK-PLANE ADMISSION (GREEN).
 *
 * This file was the PROPOSED-CONTRACT RED-ONLY witness. The bounded repair has
 * landed, so it now asserts the contract against the REAL production hook
 * composition and lives in the normal GREEN suite.
 *
 * THE CONTRACT
 * ------------
 *   An ordinary work-plane tool must not receive NEW execution admission while
 *   no valid TWL allocation — and no independently established applicable
 *   execution authority — exists.
 *
 * THE FIVE CARDINALITIES THIS WITNESS KEEPS DISTINCT
 * --------------------------------------------------
 *   The predecessor collapsed "the model asked" and "the tool ran" into one
 *   number, so a denial and an implementation could not be told apart. Each
 *   cardinality below is counted at its OWN boundary:
 *
 *     1. `proposals`                    — model-originated tool-call proposals;
 *     2. `admissionHookEntries`         — entries into the `beforeTool` chain;
 *     3. `policyDenials`                — results that DENIED this call;
 *     4. `successfulAdmissions`         — hook-chain entries that did not deny;
 *     5. `probeImplementationEntries` / `ledgerImplementationEntries` —
 *        ACTUAL tool implementation entries (`execute(...)` entered).
 *
 *   A denial therefore proves "reached the boundary and was refused", which is
 *   a different fact from "never reached the boundary".
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession -> SidecarTWLSnapshotStore ->
 *   TaskWorkLedgerCoordinator -> compiled Elm kernel; the REAL AgentRuntime;
 *   real tool dispatch; real canonical event subscription -> production round
 *   feed; real createTaskWorkLedgerTool; and the REAL production hook
 *   composition `composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(...))`
 *   — the same composition the production config seams apply.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model; no paid
 *   inference).
 *
 * WHAT THIS FILE DOES NOT CLAIM
 * -----------------------------
 *   - control-plane expenditure is NOT bounded;
 *   - dispatch-time allocation identity is NOT qualified: a mixed response can
 *     still dispatch under a different owner than the one admission saw;
 *   - full execution-ownership conservation is NOT claimed;
 *   - general convergence is NOT qualified.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (GREEN).
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import type {
	AgentBeforeToolContext,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentRuntimeHooks,
} from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	composeTaskWorkLedgerBeforeTool,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const ITEM = "w1"
const SIBLING = "w2"
const OBJECTIVE = "Work-plane admission: ordinary work must not be admitted ownerless"
const ITEM_CONDITION = "exists:reports/w1.txt"
const SIBLING_CONDITION = "exists:reports/w2.txt"
const PROBE_TOOL_NAME = "ordinary_engineering_probe"

const MAX_MODEL_INVOCATIONS = 48
const MAX_POST_REFUSAL_INVOCATIONS = 8
const RENEWAL_BUDGET_REFUSAL_PREFIX = "stagnation_budget_exhausted:"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
}

const RESTORED_ENV_KEYS = [
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL",
	"CLINEMM_TWL_WORK_PLANE_ADMISSION",
] as const

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-wpa01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The refused-renewal boundary is only reachable with the accepted policy on,
	// and the coordinator captures it at CONSTRUCTION, so set it before attach().
	process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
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
	for (const key of RESTORED_ENV_KEYS) {
		const prior = envSnapshot[key]
		if (prior === undefined) delete process.env[key]
		else process.env[key] = prior
	}
})

/**
 * A deterministic model whose step is a PURE FUNCTION of the invocation index.
 * It never inspects or influences any admission decision: it only emits
 * ordinary tool-call PROPOSALS.
 *
 * PROPOSALS are counted HERE — at the boundary where the model proposes a call,
 * which is a different fact from the call reaching admission, from being denied
 * by policy, and from the implementation being entered.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	proposals = 0
	readonly proposalsByTool: Record<string, number> = {}
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		for (const event of events) {
			if (event.type !== "tool-call-delta") continue
			const toolName = (event as { toolName?: string }).toolName ?? ""
			this.proposals += 1
			this.proposalsByTool[toolName] = (this.proposalsByTool[toolName] ?? 0) + 1
		}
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

/** ONE response carrying several tool calls — the mixed-response witness. */
function mixedCall(calls: Array<{ id: string; name: string; input: () => unknown }>): AgentModelEvent[] {
	return [
		...calls.map((call) => ({
			type: "tool-call-delta" as const,
			toolCallId: call.id,
			toolName: call.name,
			inputText: JSON.stringify(call.input()),
		})),
		{ type: "finish" as const, reason: "tool-calls" as const },
	]
}

/** Every cardinality this witness reports, each counted at its OWN boundary. */
interface Measurement {
	/** 1. MODEL-ORIGINATED tool-call proposals. */
	proposals: number
	proposalsByTool: Record<string, number>
	/** 2. Entries into the `beforeTool` admission chain. */
	admissionHookEntries: number
	admissionHookEntriesByTool: Record<string, number>
	/** 3. Admission-hook results that DENIED the call (policy denials). */
	policyDenials: number
	denialsByTool: Record<string, number>
	denialReasons: string[]
	/** 4. Admission-hook entries that did NOT deny (successful admissions). */
	successfulAdmissions: number
	/** 5. ACTUAL tool implementation entries. */
	probeImplementationEntries: number
	ledgerImplementationEntries: number
	/** Ordinary-probe admission entries observed while the quantum had NO owner. */
	ownerlessProbeAdmissionEntries: number
	/** The allocation owner at ACTUAL IMPLEMENTATION of each probe entry. */
	probeOwners: Array<string | null>
	committedSelectionItemIds: string[]
	renewalBudgetRefusals: number
	refusedReached: boolean
	modelInvocations: number
	postRefusalModelInvocations: number
	/** The committed ledger state after the run. */
	terminalReason: string | null
	suspended: boolean
	itemStates: Record<string, string>
	withdrawalReasons: Record<string, string | null>
	activeItemIdAtEnd: string | null
	siblingPresent: boolean
}

/**
 * Drive the REAL runtime against the REAL ledger and the REAL production hook
 * composition, and measure each cardinality at its own boundary.
 */
async function drive(sessionId: string, opts: { readonly mixed?: boolean } = {}): Promise<Measurement> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")

	const artifact = join(workspace, "probe-target.txt")
	writeFileSync(artifact, "deterministic probe target\n")

	const counts = {
		admissionHookEntries: 0,
		admissionHookEntriesByTool: {} as Record<string, number>,
		policyDenials: 0,
		denialsByTool: {} as Record<string, number>,
		denialReasons: [] as string[],
		successfulAdmissions: 0,
		ownerlessProbeAdmissionEntries: 0,
	}
	const bump = (bucket: Record<string, number>, key: string): void => {
		bucket[key] = (bucket[key] ?? 0) + 1
	}
	const probeOwners: Array<string | null> = []
	const committedSelectionItemIds: string[] = []
	const phase = {
		refused: false,
		setupDone: false,
		invocationsSeen: 0,
		postRefusalInvocations: 0,
		postRefusalStep: 0,
		mirrorRevision: 1,
		renewalBudgetRefusals: 0,
		probeEntries: 0,
		ledgerEntries: 0,
	}

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		phase.ledgerEntries += 1
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) phase.mirrorRevision = Number(reported[1])
		const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
		if (first?.operation === "select") {
			const requested =
				typeof (input as { itemId?: unknown } | null)?.itemId === "string" ? (input as { itemId: string }).itemId : ""
			if (first.disposition === "committed") committedSelectionItemIds.push(requested)
			if (first.disposition === "refused") {
				const reason = typeof first.reason === "string" ? first.reason : ""
				if (reason.startsWith(RENEWAL_BUDGET_REFUSAL_PREFIX)) {
					phase.renewalBudgetRefusals += 1
					phase.refused = true
				}
			}
		}
		return output
	}

	/** The ACTUAL ordinary work-plane tool implementation entry. */
	const probeTool = {
		name: PROBE_TOOL_NAME,
		description: "Read a temporary artifact and return a deterministic result.",
		inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
		execute: async (input: unknown) => {
			phase.probeEntries += 1
			probeOwners.push(binding.coordinator.model().activeItemId)
			const path = (input as { path?: string }).path ?? artifact
			return { ok: true, bytes: readFileSync(path, "utf8").length }
		},
	}

	/**
	 * The REAL production hook composition, installed exactly as the production
	 * config seams install it. The OBSERVATION wrapper records the admission
	 * decision and forwards the production result VERBATIM, so it adds and
	 * removes no enforcement.
	 */
	const baseHooks: AgentRuntimeHooks = { beforeTool: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))
	const observation = async (context: AgentBeforeToolContext) => {
		const toolName = context.toolCall?.toolName ?? ""
		counts.admissionHookEntries += 1
		bump(counts.admissionHookEntriesByTool, toolName)
		const ownerAtAdmission = binding.coordinator.model().activeItemId
		if (toolName === PROBE_TOOL_NAME && ownerAtAdmission === null) {
			counts.ownerlessProbeAdmissionEntries += 1
		}
		const result = await productionHooks.beforeTool?.(context as never)
		const reason = typeof result?.reason === "string" ? result.reason : ""
		if (result?.skip === true && reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)) {
			counts.policyDenials += 1
			bump(counts.denialsByTool, toolName)
			counts.denialReasons.push(reason)
		} else {
			counts.successfulAdmissions += 1
		}
		return result
	}
	const hooks = { ...productionHooks, beforeTool: observation }

	const model = new ScriptedModel((index) => {
		phase.invocationsSeen += 1
		if (phase.refused) {
			phase.postRefusalInvocations += 1
			if (phase.postRefusalInvocations >= MAX_POST_REFUSAL_INVOCATIONS) {
				return finish("post-refusal safety ceiling reached")
			}
		}
		if (phase.invocationsSeen >= MAX_MODEL_INVOCATIONS) return finish("fixture safety ceiling reached")

		// SETUP — establish the machine-checkable obligations through the REAL tool.
		if (!phase.setupDone) {
			if (index === 0) {
				return toolCall(`setup-inspect-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
			}
			phase.setupDone = true
			return toolCall(`setup-breakdown-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: phase.mirrorRevision,
				items: [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
					{ itemId: SIBLING, title: "an independent obligation", verificationCondition: SIBLING_CONDITION },
				],
			}))
		}

		if (phase.refused) {
			const step = phase.postRefusalStep
			phase.postRefusalStep += 1
			switch (step) {
				case 0:
					if (opts.mixed === true) {
						// ONE response: the allocation change AND the ordinary work proposal.
						return mixedCall([
							{
								id: `mixed-select-${step}`,
								name: TASK_WORK_LEDGER_TOOL_NAME,
								input: () => ({ operation: "select", itemId: SIBLING, expectedRevision: phase.mirrorRevision }),
							},
							{ id: `mixed-probe-${step}`, name: PROBE_TOOL_NAME, input: () => ({ path: artifact }) },
						])
					}
					return toolCall(`post-probe-${step}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
				case 1:
					// The ordinary work proposed AGAIN (the qualified outcome of a mixed
					// response) or the second ownerless proposal.
					return toolCall(`post-probe-again-${step}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
				case 2:
					// Ordinary ledger inspection must keep working with NO allocation.
					return toolCall(`post-inspect-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
				case 3:
					// Selecting a VALID INDEPENDENT allocation.
					return toolCall(`post-select-sibling-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
						operation: "select",
						itemId: SIBLING,
						expectedRevision: phase.mirrorRevision,
					}))
				case 4:
					// Legitimate OWNED ordinary work must be admitted again.
					return toolCall(`post-owned-probe-${step}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
				default:
					return finish("post-refusal plan complete")
			}
		}

		// PRE-REFUSAL: allocate, then consume the quantum with checkpoints.
		const active = binding.coordinator.model().activeItemId
		if (active === null) {
			return toolCall(`select-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
				operation: "select",
				itemId: ITEM,
				expectedRevision: phase.mirrorRevision,
			}))
		}
		return toolCall(`checkpoint-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
			operation: "checkpoint",
			itemId: ITEM,
			checkpointId: `cp-${index}`,
			summary: `deterministic round ${index}`,
			nextAction: "continue",
			expectedRevision: phase.mirrorRevision,
		}))
	})

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool, probeTool],
		hooks,
		// The production config carries the host-owned session id; the admission
		// composition resolves the ledger binding from it.
		sessionId,
	})

	const observed: AgentRuntimeEvent[] = []
	const wiring = {
		observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
			observed.push(envelope.event)
		},
	} as never

	// The REAL production event path — this is what feeds the TWL round.
	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
				// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
				const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => listener(sessionId, event))
				return typeof off === "function" ? off : () => undefined
			},
		},
		wiring,
		sessionId,
	)

	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		await (runtime as any).run(OBJECTIVE)
	} finally {
		unsubscribe()
	}

	// The production round feed stays fire-and-forget by design and MUST stay so;
	// this settles the observation against committed state instead of guessing a delay.
	await settleCommittedState(binding)

	const committed = binding.coordinator.model()
	const itemStates: Record<string, string> = {}
	const withdrawalReasons: Record<string, string | null> = {}
	for (const item of committed.items) {
		itemStates[item.itemId] = item.state
		withdrawalReasons[item.itemId] = item.withdrawalReason
	}

	return {
		proposals: model.proposals,
		proposalsByTool: model.proposalsByTool,
		admissionHookEntries: counts.admissionHookEntries,
		admissionHookEntriesByTool: counts.admissionHookEntriesByTool,
		policyDenials: counts.policyDenials,
		denialsByTool: counts.denialsByTool,
		denialReasons: counts.denialReasons,
		successfulAdmissions: counts.successfulAdmissions,
		probeImplementationEntries: phase.probeEntries,
		ledgerImplementationEntries: phase.ledgerEntries,
		ownerlessProbeAdmissionEntries: counts.ownerlessProbeAdmissionEntries,
		probeOwners,
		committedSelectionItemIds,
		renewalBudgetRefusals: phase.renewalBudgetRefusals,
		refusedReached: phase.refused,
		modelInvocations: model.requests.length,
		postRefusalModelInvocations: phase.postRefusalInvocations,
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		itemStates,
		withdrawalReasons,
		activeItemIdAtEnd: committed.activeItemId,
		siblingPresent: committed.items.some((entry) => entry.itemId === SIBLING),
	}
}

/**
 * Poll the committed ledger until it stops changing. The feed is fire-and-forget
 * BY DESIGN and must stay so; this settles the observation rather than blocking
 * the feed.
 */
async function settleCommittedState(binding: NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>): Promise<void> {
	let previous = ""
	let quiet = 0
	for (let poll = 1; poll <= 60; poll += 1) {
		await new Promise((resolve) => setTimeout(resolve, 5))
		const committed = binding.coordinator.model()
		const signature = JSON.stringify({
			revision: committed.revision,
			active: committed.activeItemId,
			charged: committed.items.map((item) => item.chargedRoundIds?.length ?? 0),
		})
		if (signature === previous) {
			quiet += 1
			if (quiet >= 3) return
		} else {
			quiet = 0
			previous = signature
		}
	}
}

async function attach(sessionId: string) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (binding) attached.add(sessionId)
	return binding
}

describe("ACT-CLINEMM-TWL-EXECUTION-ADMISSION-01 / work-plane admission", () => {
	it("GREEN — two ownerless ordinary proposals reach admission, both are DENIED, and none is implemented", async () => {
		const sessionId = "SESSION-WPA01-ENABLED"
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId)

		// The ownerless window this contract governs really occurred.
		expect(m.refusedReached).toBe(true)
		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)

		// TWO ownerless ordinary proposals REACHED the admission boundary...
		expect(m.ownerlessProbeAdmissionEntries).toBe(2)
		// ... and BOTH were denied by the production admission hook.
		expect(m.policyDenials).toBe(2)
		expect(m.denialsByTool[PROBE_TOOL_NAME]).toBe(2)
		for (const reason of m.denialReasons) {
			expect(reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)).toBe(true)
		}

		// The ONLY ordinary implementation entry is the OWNED one: zero ownerless
		// ordinary tool implementation entries resulted.
		expect(m.probeImplementationEntries).toBe(1)
		expect(m.probeOwners).toEqual([SIBLING])

		// Ledger control-plane operations remain executable while ownerless.
		expect(m.ledgerImplementationEntries).toBeGreaterThan(0)
		expect(m.denialsByTool[TASK_WORK_LEDGER_TOOL_NAME]).toBeUndefined()

		// Selecting a valid INDEPENDENT allocation enables ordinary work again.
		expect(m.committedSelectionItemIds).toContain(SIBLING)
		expect(m.siblingPresent).toBe(true)

		// Outstanding obligations remain outstanding.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(Object.keys(m.itemStates)).toEqual(expect.arrayContaining([ITEM, SIBLING]))
		expect(m.withdrawalReasons[ITEM]).toBeNull()
		expect(m.withdrawalReasons[SIBLING]).toBeNull()

		// The five cardinalities stay DISTINCT numbers, never proxies for one another.
		expect(m.admissionHookEntries).toBe(m.policyDenials + m.successfulAdmissions)
		expect(m.successfulAdmissions).toBeGreaterThan(0)
		expect(m.proposals).toBeGreaterThanOrEqual(m.admissionHookEntries)
		expect(m.proposalsByTool[PROBE_TOOL_NAME]).toBe(3)

		// eslint-disable-next-line no-console
		console.log("[WPA01/GREEN]", JSON.stringify(m, null, 2))
	})

	it("ABLATION — the SAME fixture and composition with the policy DISABLED preserves existing behavior", async () => {
		const sessionId = "SESSION-WPA01-DISABLED"
		delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId)

		// The same refused boundary, reached the same way.
		expect(m.refusedReached).toBe(true)
		// The SAME production composition is installed, and with the policy off it
		// denies NOTHING — which is what attributes the denial above to the
		// production hook rather than to the fixture.
		expect(m.policyDenials).toBe(0)
		expect(m.ownerlessProbeAdmissionEntries).toBe(2)
		expect(m.probeImplementationEntries).toBe(3)
		expect(m.probeOwners).toEqual([null, null, SIBLING])

		// eslint-disable-next-line no-console
		console.log("[WPA01/ABLATION]", JSON.stringify(m, null, 2))
	})

	it("QUALIFIED — a mixed response denies its ordinary work at admission; the work must be proposed again", async () => {
		const sessionId = "SESSION-WPA01-MIXED"
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, { mixed: true })

		expect(m.refusedReached).toBe(true)
		// The ordinary work in the MIXED response was admitted under the PRE-CHANGE
		// owner (none), so it was denied — the `select` in the SAME response still
		// committed. Admission is not bypassed to make the interleaving convenient.
		expect(m.denialsByTool[PROBE_TOOL_NAME]).toBe(1)
		expect(m.committedSelectionItemIds).toContain(SIBLING)
		// Proposed AGAIN after ownership was established, the same ordinary work ran.
		expect(m.probeImplementationEntries).toBeGreaterThanOrEqual(1)
		expect(m.probeOwners[0]).toBe(SIBLING)
		// No ordinary implementation ever ran without an owner.
		expect(m.probeOwners.every((owner) => owner !== null)).toBe(true)

		// eslint-disable-next-line no-console
		console.log("[WPA01/MIXED]", JSON.stringify(m, null, 2))
	})

	// ACT-CLINEMM-FINALIZATION-OBLIGATION-CONSERVATION-01 (FCA-02) — W1.
	//
	// ONE composed trajectory over the REAL AgentRuntime (scripted model
	// transport only; NOT a simulated runtime). It reuses THIS fixture's
	// production hook composition and real ledger tool. Sequence: implementation
	// settles -> ownerless ordinary finalization DENIED with corrected guidance ->
	// transport recovers via propose_breakdown + select -> dispatch finalizes ->
	// host observes the receipt -> root host-verified -> the REAL completion gate
	// authorizes and the kernel commits terminal `completed`.
	it("FCA-02 W1 — ownerless finalization denied with corrected guidance, recovered via propose_breakdown + select, finalized through real dispatch, root host-verified, terminal completed committed", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const sessionId = "SESSION-FCA02-W1-RUNTIME"
		const moduleAbs = join(workspace, "module.txt")
		const receiptAbs = join(workspace, "reports", "finalization-receipt.txt")
		mkdirSync(dirname(receiptAbs), { recursive: true })
		const IMPL_SOURCE = "export function deliver(): string {\n\treturn \"implementation\"\n}\n"
		const RECEIPT = "GATE=PASS\n"
		const DENIAL = TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX

		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: `exists:${receiptAbs}`,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		attached.add(sessionId)

		const ledgerTool = createTaskWorkLedgerTool(binding)
		let latestLedger: Record<string, unknown> | null = null
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const originalLedgerExecute = (ledgerTool as any).execute.bind(ledgerTool)
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(ledgerTool as any).execute = async (input: unknown) => {
			const output = await originalLedgerExecute(input)
			const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown> | null
			latestLedger = first ?? null
			// eslint-disable-next-line no-console
			console.log(
				"[FCA02-W1 ledger]",
				JSON.stringify({
					op: first?.operation,
					disposition: first?.disposition,
					revision: first?.engineeringRevision,
					active: first?.activeItemId,
					hasItems: Array.isArray(first?.items),
				}),
			)
			return output
		}
		const deliverTool = {
			name: "deliver",
			description: "Write the deliverable artifact to a path.",
			inputSchema: {
				type: "object",
				properties: { path: { type: "string" }, content: { type: "string" } },
				required: ["path", "content"],
			},
			execute: async (input: unknown) => {
				const { path: target, content } = input as { path: string; content: string }
				mkdirSync(dirname(target), { recursive: true })
				writeFileSync(target, content)
				return { ok: true, bytes: content.length }
			},
		}

		const deliveries: Array<{ toolName: string; denied: boolean; reason: string }> = []
		const baseHooks: AgentRuntimeHooks = { beforeTool: async () => undefined }
		const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))
		const observation = async (context: AgentBeforeToolContext) => {
			const toolName = context.toolCall?.toolName ?? ""
			const result = await productionHooks.beforeTool?.(context as never)
			deliveries.push({
				toolName,
				denied: result?.skip === true,
				reason: typeof result?.reason === "string" ? result.reason : "",
			})
			return result
		}
		const hooks = { ...productionHooks, beforeTool: observation }

		// The transport decides ONLY from ordinary information: the last ledger
		// tool result, and the guidance ACTUALLY delivered at the beforeTool seam.
		const requests: AgentModelRequest[] = []
		let w1seq = 0
		const callTool = (name: string, input: unknown): AgentModelEvent[] => {
			w1seq += 1
			return toolCall(`w1-${w1seq}`, name, () => input)
		}
		const readLedger = () => {
			const record = latestLedger
			const rawItems = record?.items
			if (!record || !Array.isArray(rawItems)) return null
			const items: Record<string, string> = {}
			for (const entry of rawItems as Array<Record<string, unknown>>) items[String(entry.itemId)] = String(entry.state)
			const projection = record.projection as { revision?: number } | undefined
			return {
				revision: Number(record.engineeringRevision ?? projection?.revision ?? 0),
				activeItemId: (record.activeItemId as string | null) ?? null,
				items,
			}
		}
		const decide = (): AgentModelEvent[] => {
			const view = readLedger()
			if (!view) return callTool(TASK_WORK_LEDGER_TOOL_NAME, { operation: "inspect", itemId: "root" })
			const revision = view.revision
			const twl = (input: Record<string, unknown>) => callTool(TASK_WORK_LEDGER_TOOL_NAME, input)

			const impl = view.items.impl
			if (!impl) {
				return twl({
					operation: "propose_breakdown",
					expectedRevision: revision,
					parentItemId: "root",
					items: [
						{ itemId: "impl", title: "deliver the implementation artifact", verificationCondition: `exists:${moduleAbs}` },
					],
				})
			}
			if (impl !== "verified") {
				if (view.activeItemId === null) return twl({ operation: "select", itemId: "impl", expectedRevision: revision })
				if (!existsSync(moduleAbs)) return callTool("deliver", { path: moduleAbs, content: IMPL_SOURCE })
				return twl({ operation: "request_verification", itemId: "impl", expectedRevision: revision })
			}

			const finalize = view.items.finalize
			if (!finalize) {
				const delivered = deliveries.some((entry) => entry.denied && entry.reason.includes(DENIAL))
				if (!delivered) return callTool("deliver", { path: receiptAbs, content: RECEIPT })
				return twl({
					operation: "propose_breakdown",
					expectedRevision: revision,
					parentItemId: "root",
					items: [
						{
							itemId: "finalize",
							title: "commit the deliverable and observe the acceptance receipt",
							verificationCondition: `exists:${receiptAbs}`,
						},
					],
				})
			}
			if (finalize !== "verified") {
				if (view.activeItemId === null) return twl({ operation: "select", itemId: "finalize", expectedRevision: revision })
				if (!existsSync(receiptAbs)) return callTool("deliver", { path: receiptAbs, content: RECEIPT })
				return twl({ operation: "request_verification", itemId: "finalize", expectedRevision: revision })
			}

			if (view.items.root !== "verified") {
				return twl({ operation: "request_verification", itemId: "root", expectedRevision: revision })
			}
			return finish("implementation settled, finalization committed, acceptance receipt observed; root requirement satisfied")
		}
		const model: AgentModel = {
			async stream(request: AgentModelRequest) {
				requests.push(request)
				const events = decide()
				return (async function* () {
					for (const event of events) yield event
				})()
			},
		}
		const { AgentRuntime } = await import("@cline/agents")
		// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
		const runtime = new (AgentRuntime as any)({ model, tools: [ledgerTool, deliverTool], hooks, sessionId })
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		const result = await (runtime as any).run(OBJECTIVE)
		await settleCommittedState(binding)

		// THE REAL COMPLETION AUTHORITY commits the terminal host phase. With the
		// root host-verified and nothing outstanding it AUTHORIZES completion and
		// the kernel records the terminal `completed` disposition.
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		expect(gate).toBeUndefined()

		const ledger = binding.coordinator.model()
		const impl = ledger.items.find((item) => item.itemId === "impl")
		const finalize = ledger.items.find((item) => item.itemId === "finalize")
		const root = ledger.items.find((item) => item.itemId === "root")

		// (a) Implementation work settled through a REAL host observation.
		expect(impl?.state).toBe("verified")
		// (b) Finalization was DECLARED + COMMITTED as work and dispatched for real.
		expect(finalize).toBeDefined()
		expect(finalize?.state).toBe("verified")
		expect(readFileSync(receiptAbs, "utf8")).toBe(RECEIPT)
		// (c) The ROOT requirement was host-verified.
		expect(root?.state).toBe("verified")
		// (d) The kernel committed the terminal `completed` disposition (host phase).
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")
		// (e) The REAL AgentRuntime reached its terminal `completed` run status.
		expect(result).toBeDefined()
		const runStatus = (result as { status?: string }).status
		expect(runStatus).toBe("completed")

		// THE CORRECTED GUIDANCE WAS ACTUALLY DELIVERED, naming the incumbent
		// recovery rather than a premature conclusion.
		const denial = deliveries.find((entry) => entry.denied && entry.reason.includes(DENIAL))
		expect(denial, "no admission denial was delivered at the beforeTool seam").toBeDefined()
		expect(denial?.reason).toContain("propose_breakdown")
		expect(denial?.reason).toContain('open machine-checkable requirement "root"')
		expect(denial?.reason).not.toContain("Conclude the run")
		expect(denial?.reason).not.toContain("submit_and_exit")
		// eslint-disable-next-line no-console
		console.log("[FCA02-W1] runStatus=", runStatus, "denials=", JSON.stringify(deliveries.filter((d) => d.denied).map((d) => d.reason)))
	}, 120_000)

	// ACT-CLINEMM-FINALIZATION-OBLIGATION-CONSERVATION-01 (FCA-02) — W1
	// DISCRIMINATOR. Same ownerless state, but the transport obeys the
	// PREDECESSOR guidance ("Conclude the run through the existing completion
	// authority") instead of the corrected recovery. The owed requirement stays
	// UNSATISFIED and the REAL completion gate stays HELD — the guidance-dependent
	// difference versus the primary trajectory (which recovers and completes).
	it("FCA-02 W1 — DISCRIMINATOR: obeying the predecessor conclude-the-run guidance leaves the owed requirement unsatisfied and completion HELD", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const sessionId = "SESSION-FCA02-W1-PREDECESSOR"
		const moduleAbs = join(workspace, "module-pred.txt")
		const receiptAbs = join(workspace, "reports", "pred-receipt.txt")
		mkdirSync(dirname(receiptAbs), { recursive: true })
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: `exists:${receiptAbs}`,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		attached.add(sessionId)

		const ledgerTool = createTaskWorkLedgerTool(binding)
		let latestLedger: Record<string, unknown> | null = null
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const originalLedgerExecute = (ledgerTool as any).execute.bind(ledgerTool)
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(ledgerTool as any).execute = async (input: unknown) => {
			const output = await originalLedgerExecute(input)
			latestLedger = ((Array.isArray(output) ? output[0] : output) as Record<string, unknown> | null) ?? null
			return output
		}
		const deliverTool = {
			name: "deliver",
			description: "Write the deliverable artifact to a path.",
			inputSchema: {
				type: "object",
				properties: { path: { type: "string" }, content: { type: "string" } },
				required: ["path", "content"],
			},
			execute: async (input: unknown) => {
				const { path: target, content } = input as { path: string; content: string }
				mkdirSync(dirname(target), { recursive: true })
				writeFileSync(target, content)
				return { ok: true, bytes: content.length }
			},
		}
		let seq = 0
		const callTool = (name: string, input: unknown): AgentModelEvent[] => {
			seq += 1
			return toolCall(`p-${seq}`, name, () => input)
		}
		const readLedger = () => {
			const record = latestLedger
			const rawItems = record?.items
			if (!record || !Array.isArray(rawItems)) return null
			const items: Record<string, string> = {}
			for (const entry of rawItems as Array<Record<string, unknown>>) items[String(entry.itemId)] = String(entry.state)
			const projection = record.projection as { revision?: number } | undefined
			return {
				revision: Number(record.engineeringRevision ?? projection?.revision ?? 0),
				activeItemId: (record.activeItemId as string | null) ?? null,
				items,
			}
		}
		const decide = (): AgentModelEvent[] => {
			const view = readLedger()
			if (!view) return callTool(TASK_WORK_LEDGER_TOOL_NAME, { operation: "inspect", itemId: "root" })
			const revision = view.revision
			const twl = (input: Record<string, unknown>) => callTool(TASK_WORK_LEDGER_TOOL_NAME, input)
			const impl = view.items.impl
			if (!impl) {
				return twl({
					operation: "propose_breakdown",
					expectedRevision: revision,
					parentItemId: "root",
					items: [
						{ itemId: "impl", title: "deliver the implementation artifact", verificationCondition: `exists:${moduleAbs}` },
					],
				})
			}
			if (impl !== "verified") {
				if (view.activeItemId === null) return twl({ operation: "select", itemId: "impl", expectedRevision: revision })
				if (!existsSync(moduleAbs)) return callTool("deliver", { path: moduleAbs, content: "impl\n" })
				return twl({ operation: "request_verification", itemId: "impl", expectedRevision: revision })
			}
			// THE PREDECESSOR GUIDANCE: "Conclude the run through the existing
			// completion authority." A transport that obeys it CONCLUDES here — and
			// the owed root requirement is left unsatisfied.
			return finish("concluded per the predecessor guidance; run complete")
		}
		const model: AgentModel = {
			async stream() {
				const events = decide()
				return (async function* () {
					for (const event of events) yield event
				})()
			},
		}
		const baseHooks: AgentRuntimeHooks = { beforeTool: async () => undefined }
		const hooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))
		const { AgentRuntime } = await import("@cline/agents")
		// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
		const runtime = new (AgentRuntime as any)({ model, tools: [ledgerTool, deliverTool], hooks, sessionId })
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		await (runtime as any).run(OBJECTIVE)
		await settleCommittedState(binding)

		const ledger = binding.coordinator.model()
		// The requirement was NEVER satisfied: no receipt, no finalization work.
		expect(existsSync(receiptAbs)).toBe(false)
		expect(ledger.items.find((item) => item.itemId === "finalize")).toBeUndefined()
		expect(ledger.items.find((item) => item.itemId === "root")?.state).not.toBe("verified")
		// The REAL completion authority HOLDS: concluding cannot satisfy the
		// requirement that the predecessor guidance told it to skip.
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		expect(typeof gate).toBe("string")
		expect(ledger.status.kind).not.toBe("terminal")
	}, 120_000)
})
