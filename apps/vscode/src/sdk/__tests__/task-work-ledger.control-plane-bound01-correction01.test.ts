/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W1) —
 * THE NULL-TARGET EXECUTION ESCAPE.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   When the ownerless scheduling episode has NO ADMISSIBLE SUCCESSOR (nothing
 *   the kernel would accept as a continuation), does the exhausted grace stop
 *   the NEXT ACTUAL AgentRuntime model invocation?
 *
 * THE DEFECT IT CORRECTS
 * ----------------------
 * `ensureInitialSchedulingOwner` reset the allowance to zero whenever
 * `selectContinuationTarget` returned `null`, and never latched any exhaustion
 * fact. Because `continuationAttempted` therefore stayed false forever, the
 * control-plane bound could never deny on that branch and the runtime kept
 * issuing ordinary model invocations with no owner indefinitely.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()       <-- production identity boundary
 *     -> SidecarTWLSnapshotStore                  <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator             <-- real commit engine
 *           -> compiled Elm kernel                <-- sole transition authority
 *   AgentRuntime (REAL)                           <-- the actual execution loop
 *   subscribeCanonicalRuntimeEventsToShadow()     <-- REAL production event path
 *   createTaskWorkLedgerTool()                    <-- the real model-callable tool
 *   composeTaskWorkLedgerBeforeModel()            <-- REAL production before-model
 *   observeTaskWorkLedgerControlPlaneExhaustion() <-- REAL production observation
 *   classifyNoContinuationTarget()                <-- REAL production classifier
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The driver NEVER terminates because a grace was exhausted, a selection was
 *     refused or a stop was observed. The only driver-side stops are the FROZEN
 *     fixture ceilings.
 *   - The driver NEVER feeds round observations manually.
 *   - The no-target state is produced by REAL kernel transitions (`select` then
 *     `report_blocker`), never by writing a snapshot.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent, AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	attachTaskWorkLedgerForStartedSession,
	classifyNoContinuationTarget,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	observeTaskWorkLedgerControlPlaneExhaustion,
	selectContinuationTarget,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"

const ITEM = "w1"
const OBJECTIVE = "Null-target scheduling episode: does the exhausted grace stop the next model invocation?"
const ITEM_CONDITION = "exists:reports/w1.txt"

/**
 * FROZEN FIXTURE SAFETY CEILING.
 *
 * It MUST permit execution well beyond the three-observation grace, otherwise
 * the fixture could not observe whether an escape exists at all.
 */
const MAX_MODEL_INVOCATIONS = 40

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
	CLINEMM_TWL_CONTROL_PLANE_BOUND: process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND,
}

const RESTORED_ENV_KEYS = [
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL",
	"CLINEMM_TWL_WORK_PLANE_ADMISSION",
	"CLINEMM_TWL_CONTROL_PLANE_BOUND",
] as const

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-cpb01-c01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The experiment is ISOLATED: only the policy under test is enabled, and
	// each arm sets it explicitly.
	delete process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
	delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
	delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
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

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	/** Whether the quantum had NO committed owner AT THE MOMENT of the request. */
	readonly ownerAtRequest: Array<string | null> = []
	private index = 0
	constructor(
		private readonly plan: (index: number) => AgentModelEvent[],
		private readonly ownerReader: () => string | null,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		this.ownerAtRequest.push(this.ownerReader())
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

type TerminationAuthority = "runtime_authority" | "fixture_ceiling" | "unexpected_error" | "still_executing"

interface Measurement {
	/** ACTUAL provider invocations (ScriptedModel.stream entries). */
	modelInvocations: number
	/** `beforeModel` hook entries — the model-REQUEST preparation boundary. */
	beforeModelEntries: number
	runtimeStatus: string | null
	runtimeError: string | null
	ownerlessModelInvocations: number
	/** Ownerless invocations issued AFTER the no-target exhaustion fact latched. */
	postLatchOwnerlessModelInvocations: number
	/** The invocation index at which `noContinuationTarget` first became true. */
	invocationsAtNoTargetLatch: number
	/** The PRODUCTION observation at the end of the run. */
	noContinuationTarget: boolean | null
	continuationAttempted: boolean | null
	/** Host-owned continuation attempts (must be ZERO for a null-target episode). */
	hostContinuationAttempts: number
	/** The classification the production classifier reports at the end. */
	classification: string | null
	/** Whether a continuation target existed at the end. */
	continuationTarget: string | null
	runStartedEvents: number
	turnStartedEvents: number
	/**
	 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W3.2) — the ACTUAL
	 * terminal runtime event observed on the production subscription, and the
	 * set of event types it carried. A false successful completion or a
	 * failure-mode termination would show up here.
	 */
	terminalEventType: string | null
	eventTypes: string[]
	/**
	 * The ACTUAL events the production subscription delivered.
	 *
	 * Needed because the TERMINAL event's own `result.status` is the fact a
	 * downstream projection must consult to tell a controlled stop from a
	 * completion — see the shadow-adapter finding recorded for this ACT.
	 */
	observedEvents: AgentRuntimeEvent[]
	committedSelectionItemIds: string[]
	blockerReports: number
	inspectAttempts: number
	activeItemIdAtEnd: string | null
	outstandingItemIds: string[]
	terminalReason: string | null
	suspended: boolean
	terminationAuthority: TerminationAuthority
	unexpectedError: string | null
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

/** Poll the committed ledger until it stops changing (the feed is fire-and-forget BY DESIGN). */
async function settleCommittedState(binding: NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>): Promise<void> {
	let previous = ""
	let quiet = 0
	for (let poll = 1; poll <= 60; poll += 1) {
		await new Promise((resolve) => setTimeout(resolve, 5))
		const committed = binding.coordinator.model()
		const signature = JSON.stringify({
			revision: committed.revision,
			active: committed.activeItemId,
			states: committed.items.map((entry) => entry.state),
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

async function drive(
	sessionId: string,
	opts: {
		/**
		 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W2.1) — the
		 * existing base hook's OWN stop, made observable at the SAME admission
		 * boundary as the control-plane exhaustion fact.
		 */
		readonly baseStopReason?: string
	} = {},
): Promise<Measurement> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")

	// A real artifact, so an item's machine-checkable condition is admissible.
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		rootBlocked: false,
		stoppedBy: "still_executing" as TerminationAuthority,
		unexpectedError: null as string | null,
		mirrorRevision: 1,
		committedSelectionItemIds: [] as string[],
		blockerReports: 0,
		inspectAttempts: 0,
		hostContinuationAttempts: 0,
		invocationsAtNoTargetLatch: -1,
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
		if (first?.operation === "select" && first.disposition === "committed") {
			const requested = (input as { itemId?: unknown } | null)?.itemId
			phase.committedSelectionItemIds.push(typeof requested === "string" ? requested : "")
		}
		if (first?.operation === "report_blocker") phase.blockerReports += 1
		if (first?.operation === "inspect") phase.inspectAttempts += 1
		return output
	}

	// OBSERVATION wrapper on the production `selectItem`: the HOST's own
	// continuation is the only consumer of an exhausted grace that HAS a target,
	// so this counter must stay at ZERO for the null-target episode.
	const coordinator = binding.coordinator
	const originalSelectItem = coordinator.selectItem.bind(coordinator)
	// biome-ignore lint/suspicious/noExplicitAny: observation wrapper on the production method
	;(coordinator as any).selectItem = (itemId: string, options?: { runtimeOwnedScheduling?: boolean }) => {
		if (options?.runtimeOwnedScheduling === true) phase.hostContinuationAttempts += 1
		return originalSelectItem(itemId, options)
	}

	const model = new ScriptedModel(
		(index) => {
			// The FROZEN ceiling is the ONLY driver-side reason this run stops.
			if (model.requests.length >= MAX_MODEL_INVOCATIONS) {
				phase.stoppedBy = "fixture_ceiling"
				return finish("fixture safety ceiling reached")
			}

			// SETUP — through the REAL tool, so the durable obligations are
			// established by kernel transitions.
			if (index === 0) {
				return toolCall(`setup-inspect-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
			}
			if (!phase.decomposed) {
				phase.decomposed = true
				return toolCall(`setup-breakdown-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION }],
				}))
			}
			if (!phase.selected) {
				phase.selected = true
				return toolCall(`select-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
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
				return toolCall(`block-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "report_blocker",
					itemId: ITEM,
					blockers: ["external-prerequisite-not-yet-resolved"],
					expectedRevision: phase.mirrorRevision,
				}))
			}

			if (!phase.rootBlocked) {
				// The root stays schedulable as a container while it is merely
				// decomposed, so the no-target episode requires the CONTAINER to be
				// unable to take the quantum too. This is again a REAL transition,
				// not a written snapshot.
				phase.rootBlocked = true
				return toolCall(`block-root-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "report_blocker",
					itemId: "root",
					blockers: ["external-prerequisite-not-yet-resolved"],
					expectedRevision: phase.mirrorRevision,
				}))
			}

			// THE OWNERLESS NO-TARGET EPISODE: harmless, ordinary model work that
			// cannot take the quantum because there is nothing admissible.
			return toolCall(`post-inspect-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
		},
		() => binding.coordinator.model().activeItemId,
	)

	const counts = { beforeModelEntries: 0 }
	const baseHooks: AgentRuntimeHooks =
		opts.baseStopReason === undefined
			? {}
			: {
					// The base authority stops ONLY when the control-plane exhaustion
					// fact is simultaneously observable, so the two stops really do
					// compete at ONE admission boundary.
					beforeModel: async () => {
						const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
						return observation?.noContinuationTarget === true
							? { stop: true, reason: opts.baseStopReason as string }
							: undefined
					},
				}
	const productionHooks = composeTaskWorkLedgerBeforeModel(baseHooks)
	const beforeModelWrapper = async (context: Parameters<NonNullable<typeof productionHooks.beforeModel>>[0]) => {
		counts.beforeModelEntries += 1
		const control = await productionHooks.beforeModel?.(context)
		// READ-ONLY observation of the PRODUCTION exhaustion fact at the actual
		// model-request boundary: this is when the fact becomes consumable.
		const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
		if (observation?.noContinuationTarget === true && phase.invocationsAtNoTargetLatch < 0) {
			phase.invocationsAtNoTargetLatch = model.requests.length
		}
		return control
	}
	const hooks = { ...productionHooks, beforeModel: beforeModelWrapper }

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		hooks,
		sessionId,
	})

	const observed: AgentRuntimeEvent[] = []
	const wiring = {
		observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
			observed.push(envelope.event)
		},
	} as never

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

	let runtimeResult: { status?: string; error?: unknown } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		runtimeResult = await (runtime as any).run(OBJECTIVE)
		if (phase.stoppedBy === "still_executing") phase.stoppedBy = "runtime_authority"
	} catch (error) {
		phase.stoppedBy = "unexpected_error"
		phase.unexpectedError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	} finally {
		unsubscribe()
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(coordinator as any).selectItem = originalSelectItem
	}

	await settleCommittedState(binding)

	const committed = binding.coordinator.model()
	const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
	const postLatch =
		phase.invocationsAtNoTargetLatch < 0
			? 0
			: model.ownerAtRequest.slice(phase.invocationsAtNoTargetLatch).filter((owner) => owner === null).length
	// biome-ignore lint/suspicious/noExplicitAny: the runtime's own snapshot accessor is not in the public type
	const runtimeSnapshot = (runtime as any).snapshot?.()
	const runtimeError =
		typeof runtimeSnapshot?.lastError === "string"
			? runtimeSnapshot.lastError
			: runtimeResult?.error instanceof Error
				? runtimeResult.error.message
				: runtimeResult?.error == null
					? null
					: String(runtimeResult.error)

	return {
		modelInvocations: model.requests.length,
		beforeModelEntries: counts.beforeModelEntries,
		runtimeStatus: typeof runtimeResult?.status === "string" ? runtimeResult.status : null,
		runtimeError,
		ownerlessModelInvocations: model.ownerAtRequest.filter((owner) => owner === null).length,
		postLatchOwnerlessModelInvocations: postLatch,
		invocationsAtNoTargetLatch: phase.invocationsAtNoTargetLatch,
		noContinuationTarget: observation?.noContinuationTarget ?? null,
		continuationAttempted: observation?.continuationAttempted ?? null,
		hostContinuationAttempts: phase.hostContinuationAttempts,
		classification: classifyNoContinuationTarget(committed),
		continuationTarget: selectContinuationTarget(committed),
		runStartedEvents: observed.filter((event) => event.type === "run-started").length,
		turnStartedEvents: observed.filter((event) => event.type === "turn-started").length,
		terminalEventType:
			observed
				.filter((event) => event.type === "run-finished" || event.type === "run-failed")
				.map((event) => event.type)
				.pop() ?? null,
		eventTypes: [...new Set(observed.map((event) => event.type))].sort(),
		observedEvents: observed,
		committedSelectionItemIds: phase.committedSelectionItemIds,
		blockerReports: phase.blockerReports,
		inspectAttempts: phase.inspectAttempts,
		activeItemIdAtEnd: committed.activeItemId,
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		terminationAuthority: phase.stoppedBy,
		unexpectedError: phase.unexpectedError,
	}
}

describe("ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 / W1", () => {
	it("W1.1 RED — a no-target episode lets actual model invocations continue past the grace boundary", async () => {
		// The DEFAULT: the control-plane bound is ABSENT.
		delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
		const sessionId = "SESSION-CPB01C01-RED"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId)

		// The no-target episode was really reached through REAL transitions.
		expect(m.blockerReports).toBeGreaterThan(0)
		expect(m.committedSelectionItemIds).toContain(ITEM)
		expect(m.continuationTarget).toBeNull()
		expect(m.classification).toBe("no_admissible_successor")
		// The production fact was latched truthfully — and NO continuation was
		// attempted, because there was nothing to attempt.
		expect(m.noContinuationTarget).toBe(true)
		expect(m.continuationAttempted).toBe(false)
		expect(m.hostContinuationAttempts).toBe(0)

		// THE ESCAPE: actual ownerless model invocations continued after the
		// exhaustion fact was established.
		expect(m.invocationsAtNoTargetLatch).toBeGreaterThanOrEqual(0)
		expect(m.postLatchOwnerlessModelInvocations).toBeGreaterThan(0)
		expect(m.ownerlessModelInvocations).toBeGreaterThan(3)
		// The fixture — not production — is what stopped the run.
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.unexpectedError).toBeNull()
		// No false completion, no false handoff, obligations conserved.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.outstandingItemIds).toContain(ITEM)

		// eslint-disable-next-line no-console
		console.log("[CPB01-C01/RED]", JSON.stringify(m, null, 2))
	})

	it("W1.4 GREEN — with the bound ENABLED no ordinary scheduling invocation is admitted after the exhausted no-target boundary", async () => {
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
		const sessionId = "SESSION-CPB01C01-GREEN"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId)

		// The SAME production boundary was reached.
		expect(m.blockerReports).toBeGreaterThan(0)
		expect(m.classification).toBe("no_admissible_successor")
		expect(m.continuationTarget).toBeNull()
		expect(m.noContinuationTarget).toBe(true)
		expect(m.continuationAttempted).toBe(false)

		// NO additional ordinary scheduling invocation after the exhaustion fact
		// was consumed.
		expect(m.invocationsAtNoTargetLatch).toBeGreaterThanOrEqual(0)
		expect(m.postLatchOwnerlessModelInvocations).toBe(0)

		// The RUNTIME, not the fixture, determined the outcome.
		expect(m.terminationAuthority).toBe("runtime_authority")
		expect(m.unexpectedError).toBeNull()
		expect(m.runtimeStatus).toBe("aborted")
		expect(m.runtimeError).toContain("twl_control_plane_bound_exhausted")
		// W3.2 — the retained reason names THE CAUSE actually observed: this path
		// had no admissible successor, and no continuation was attempted at all.
		expect(m.runtimeError).toContain("no_admissible_successor")

		// W3.2 / DOWNSTREAM PROJECTION BOUNDARY — the terminal event a controlled
		// stop produces carries `result.status === "aborted"` in its OWN payload.
		// That is the fact any projection must consult before calling the run a
		// completion: `adaptRuntimeEvent` in @cline/agents maps `run-finished`
		// to `task_completed` unconditionally, so a projection that ignores this
		// field cannot tell a bounded stop from a completed task. This assertion
		// pins the discriminator that IS available at the event boundary.
		const terminalEvent = m.observedEvents.find((event) => event.type === "run-finished") as
			| { type: "run-finished"; result?: { status?: string } }
			| undefined
		expect(terminalEvent).toBeDefined()
		expect(terminalEvent?.result?.status).toBe("aborted")

		// CONSERVATION: the stop is truthful — outstanding work stays
		// outstanding, nothing was completed, suspended, withdrawn or resumed.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.outstandingItemIds).toContain(ITEM)
		// No successor run was dispatched.
		expect(m.runStartedEvents).toBe(1)

		// W3.2 — the ACTUAL terminal runtime event on the production
		// subscription: a controlled stop FINISHES the run, it does not FAIL it,
		// and no completion is fabricated.
		expect(m.terminalEventType).toBe("run-finished")
		expect(m.eventTypes).not.toContain("run-failed")

		// eslint-disable-next-line no-console
		console.log("[CPB01-C01/GREEN]", JSON.stringify(m, null, 2))
	})

	it("W1.4 ABLATION — disabling the switch restores the predecessor escape on the SAME fixture", async () => {
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
		const enabledSession = "SESSION-CPB01C01-ABLATION-ON"
		const enabledBinding = await attach(enabledSession)
		expect(enabledBinding).not.toBeNull()
		if (!enabledBinding) return
		const enabled = await drive(enabledSession)

		delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
		const disabledSession = "SESSION-CPB01C01-ABLATION-OFF"
		const disabledBinding = await attach(disabledSession)
		expect(disabledBinding).not.toBeNull()
		if (!disabledBinding) return
		const disabled = await drive(disabledSession)

		// BOTH arms reached the same positively established no-target boundary.
		expect(enabled.classification).toBe("no_admissible_successor")
		expect(disabled.classification).toBe("no_admissible_successor")
		expect(enabled.noContinuationTarget).toBe(true)
		expect(disabled.noContinuationTarget).toBe(true)

		// Ablated: the escape returns.
		expect(disabled.postLatchOwnerlessModelInvocations).toBeGreaterThan(0)
		expect(disabled.terminationAuthority).toBe("fixture_ceiling")
		// Enabled: it does not.
		expect(enabled.postLatchOwnerlessModelInvocations).toBe(0)
		expect(enabled.modelInvocations).toBeLessThan(disabled.modelInvocations)

		// eslint-disable-next-line no-console
		console.log(
			"[CPB01-C01/ABLATION]",
			JSON.stringify(
				{
					enabled: {
						modelInvocations: enabled.modelInvocations,
						postLatchOwnerless: enabled.postLatchOwnerlessModelInvocations,
						terminationAuthority: enabled.terminationAuthority,
					},
					disabled: {
						modelInvocations: disabled.modelInvocations,
						postLatchOwnerless: disabled.postLatchOwnerlessModelInvocations,
						terminationAuthority: disabled.terminationAuthority,
					},
				},
				null,
				2,
			),
		)
	})

	it("W2.1 — an earlier authoritative stop and its reason are PRESERVED when the bound also denies", async () => {
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
		const sessionId = "SESSION-CPB01C01-W2-PRECEDENCE"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const baseReason = "base_authority_stop_at_the_same_boundary"
		const m = await drive(sessionId, { baseStopReason: baseReason })

		// The same ownerless no-target boundary was reached, and BOTH stops were
		// observable at the same admission boundary.
		expect(m.classification).toBe("no_admissible_successor")
		expect(m.noContinuationTarget).toBe(true)
		expect(m.terminationAuthority).toBe("runtime_authority")
		expect(m.runtimeStatus).toBe("aborted")

		// The EXISTING control result won and its reason was NOT overwritten by
		// the control-plane bound.
		expect(m.runtimeError).toContain(baseReason)
		expect(m.runtimeError).not.toContain("twl_control_plane_bound_exhausted")

		// Conservation is unchanged: the stop is not a completion and the
		// outstanding obligation survives it.
		expect(m.terminalReason).toBeNull()
		expect(m.outstandingItemIds).toContain(ITEM)

		// eslint-disable-next-line no-console
		console.log("[CPB01-C01/W2-PRECEDENCE]", JSON.stringify(m, null, 2))
	})

	it("W1.2 — the classifier never infers exhaustion from an absence another authority explains", async () => {
		const sessionId = "SESSION-CPB01C01-CLASSIFY"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// An unstarted ledger still offers a legitimate scheduling opportunity.
		const fresh = binding.coordinator.model()
		expect(selectContinuationTarget(fresh)).not.toBeNull()
		expect(classifyNoContinuationTarget(fresh)).toBe("continuation_available")

		// A decomposed ledger with an admissible child is NOT exhaustion either.
		writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")
		const ledgerTool = createTaskWorkLedgerTool(binding)
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const execute = (ledgerTool as any).execute.bind(ledgerTool) as (input: unknown) => Promise<unknown>
		const inspect = (await execute({ operation: "inspect" })) as Record<string, unknown>
		const revision = Number(inspect.engineeringRevision ?? 1)
		await execute({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: revision,
			items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION }],
		})
		expect(classifyNoContinuationTarget(binding.coordinator.model())).toBe("continuation_available")
	})
})
