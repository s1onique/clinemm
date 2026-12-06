/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (CPB01-C01) —
 * THE TWO CONSERVATION QUESTIONS, DISCRIMINATED.
 *
 * THE QUESTIONS
 * -------------
 *   Q1 — DISABLED-MODE NULL-TARGET SCHEDULING vs THE ACCEPTED LEGACY
 *        CONTRACT. Does the disabled mode behave EXACTLY as the accepted
 *        legacy contract requires — namely, that the null-target scheduling
 *        episode is NOT consumed as a boundary decision, so the incumbent
 *        escape is preserved byte-for-byte?
 *
 *   Q2 — SAME-ACTIVATION SUCCESSOR ELIGIBILITY AFTER A NO-TARGET EXHAUSTION
 *        LATCH. After the episode has positively established "no admissible
 *        successor", does a successor that becomes eligible LATER — WITHIN THE
 *        SAME ACTIVATION — become reachable again? The activation-baseline
 *        reset alone is NOT sufficient: it only runs on a NEW activation.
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
 *   selectContinuationTarget()                    <-- REAL production selector
 *   coordinator.unblock()                         <-- REAL host-side resolution
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The driver NEVER terminates the run itself; the FROZEN fixture ceiling
 *     is the only driver-side stop.
 *   - The driver NEVER feeds round observations manually.
 *   - The no-target state is produced by REAL kernel transitions.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent, AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	classifyNoContinuationTarget,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	observeTaskWorkLedgerControlPlaneExhaustion,
	selectContinuationTarget,
} from "../task-work-ledger/session-host"

const ITEM = "cpb-conservation-item"
const SIBLING = "cpb-conservation-sibling"
const OBJECTIVE = "CPB conservation: disabled-mode null-target scheduling and same-activation successor eligibility."
const ITEM_CONDITION = "exists:reports/cpb-conservation.txt"
const BLOCKER = "external-prerequisite-not-yet-resolved"

/** The FROZEN fixture ceiling — the ONLY driver-side reason a run stops. */
const MAX_MODEL_INVOCATIONS = 40

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_CONTROL_PLANE_BOUND: process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-cpb-conservation-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The experiment is ISOLATED: only the policy under test is enabled, and
	// each arm sets it explicitly.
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
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_CONTROL_PLANE_BOUND"] as const) {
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

interface Measurement {
	readonly modelInvocations: number
	readonly ownerlessModelInvocations: number
	/** The invocation index at which the no-target exhaustion fact first latched. */
	readonly invocationsAtNoTargetLatch: number
	/** The PRODUCTION observation at the end of the run. */
	readonly noContinuationTarget: boolean | null
	readonly continuationAttempted: boolean | null
	/** Host-owned continuation attempts (must be ZERO for a null-target episode). */
	readonly hostContinuationAttempts: number
	readonly classification: string | null
	readonly continuationTarget: string | null
	readonly outstandingItemIds: readonly string[]
	readonly activeItemIdAtEnd: string | null
}

/**
 * Drive the REAL runtime into the ownerless no-target episode and measure it.
 *
 * The no-target state is produced by REAL kernel transitions: the model
 * decomposes the root, selects an item, and reports a blocker on BOTH the item
 * and the root container — so the root is not admissible either and there is
 * no admissible successor.
 */
async function driveNullTargetEpisode(sessionId: string): Promise<Measurement> {
	const binding = await attach(sessionId)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")

	// A real artifact, so an item's machine-checkable condition is admissible.
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		rootBlocked: false,
		invocationsAtNoTargetLatch: -1,
		hostContinuationAttempts: 0,
		mirrorRevision: 1,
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
			if (model.requests.length >= MAX_MODEL_INVOCATIONS) {
				return finish("fixture safety ceiling reached")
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
			if (!phase.rootBlocked) {
				// The root stays schedulable as a container while it is merely
				// decomposed, so the no-target episode requires the CONTAINER to
				// be unable to take the quantum too.
				phase.rootBlocked = true
				return toolCall(`block-root-${index}`, "task_work_ledger", () => ({
					operation: "report_blocker",
					itemId: "root",
					blockers: [BLOCKER],
					expectedRevision: phase.mirrorRevision,
				}))
			}
			// THE OWNERLESS NO-TARGET EPISODE: harmless, ordinary model work that
			// cannot take the quantum because there is nothing admissible.
			return toolCall(`post-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
		},
		() => binding.coordinator.model().activeItemId,
	)

	const { composeTaskWorkLedgerBeforeModel } = await import("../task-work-ledger/before-model-composition")
	const baseHooks: AgentRuntimeHooks = { beforeModel: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeModel(baseHooks)
	const hooks: AgentRuntimeHooks = {
		...productionHooks,
		beforeModel: async (context) => {
			const control = await productionHooks.beforeModel?.(context)
			// READ-ONLY observation of the PRODUCTION exhaustion fact at the actual
			// model-request boundary: this is when the fact becomes consumable.
			const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
			if (observation?.noContinuationTarget === true && phase.invocationsAtNoTargetLatch < 0) {
				phase.invocationsAtNoTargetLatch = model.requests.length
			}
			return control
		},
	}

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({ model, tools: [ledgerTool], hooks, sessionId })

	// The REAL production event path: the canonical runtime-event subscription
	// drives the production round feed (`feedTaskWorkLedgerRuntimeRound`) from
	// the runtime's own `turn-started` events. This is what advances the
	// scheduling grace counter — WITHOUT it the episode never becomes
	// ownerless-and-exhausted, because the boundary is measured in OBSERVED
	// ownerless rounds. The driver NEVER feeds a round observation manually.
	const { subscribeCanonicalRuntimeEventsToShadow } = await import("../canonical-event-subscription")
	const wiring = { observeCanonicalRuntimeEvent: () => undefined } as never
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
	} catch {
		// The fixture measures the STATE, not the run's outcome.
	} finally {
		unsubscribe()
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(coordinator as any).selectItem = originalSelectItem
	}

	await settleCommittedState(binding)

	const committed = binding.coordinator.model()
	const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
	return {
		modelInvocations: model.requests.length,
		ownerlessModelInvocations: model.ownerAtRequest.filter((owner) => owner === null).length,
		invocationsAtNoTargetLatch: phase.invocationsAtNoTargetLatch,
		noContinuationTarget: observation?.noContinuationTarget ?? null,
		continuationAttempted: observation?.continuationAttempted ?? null,
		hostContinuationAttempts: phase.hostContinuationAttempts,
		classification: classifyNoContinuationTarget(committed),
		continuationTarget: selectContinuationTarget(committed),
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		activeItemIdAtEnd: committed.activeItemId,
	}
}

describe("ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 / CPB01-C01 conservation", () => {
	it("Q1 — the DISABLED mode preserves the accepted legacy null-target scheduling contract", async () => {
		// The accepted legacy contract: with the bound DISABLED the host must
		// consume NO boundary decision, so the incumbent escape is preserved.
		// The episode's OBSERVED facts are still established and reported — the
		// observation is deliberately NOT policy-sensitive.
		const m = await driveNullTargetEpisode("SESSION-CPB-CONSERVATION-Q1-DISABLED")

		// The no-target episode was POSITIVELY established by production.
		expect(m.classification).toBe("no_admissible_successor")
		expect(m.noContinuationTarget).toBe(true)
		expect(m.invocationsAtNoTargetLatch).toBeGreaterThanOrEqual(0)
		// NOTHING was attempted: "no target found" is NOT "continuation attempted".
		expect(m.hostContinuationAttempts).toBe(0)
		expect(m.continuationAttempted).toBe(false)
		// The legacy escape is preserved: ownerless model invocations continue
		// past the exhaustion latch.
		expect(m.ownerlessModelInvocations).toBeGreaterThan(0)
		// And the outstanding obligation survives the episode: the boundary was
		// never consumed, so nothing was decided or fabricated.
		expect(m.outstandingItemIds).toContain(ITEM)
	})

	it("Q2 — a successor that becomes eligible in the SAME activation is REACHABLE again", async () => {
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
		const sessionId = "SESSION-CPB-CONSERVATION-Q2-SAME-ACTIVATION"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// Drive the episode to the positively established no-target latch.
		const m = await driveNullTargetEpisode(sessionId)
		expect(m.classification).toBe("no_admissible_successor")
		expect(m.noContinuationTarget).toBe(true)
		expect(m.continuationTarget).toBeNull()

		// Now an EXTERNAL authority resolves the recorded prerequisite — WITHIN
		// THE SAME ACTIVATION. This is the production host-side resolution
		// (`coordinator.unblock`), which is exactly the event that makes a
		// successor eligible again.
		const unblocked = await binding.coordinator.unblock(ITEM, [BLOCKER])
		expect(unblocked.kind).toBe("committed")
		await settleCommittedState(binding)

		// The successor IS admissible now — the production selector agrees.
		const committed = binding.coordinator.model()
		expect(selectContinuationTarget(committed)).not.toBeNull()

		// AND the stale no-target fact must NOT keep denying the boundary.
		// The activation-baseline reset is NOT sufficient on its own: it only
		// runs on a NEW activation, so within this SAME activation the latch
		// must be re-evaluated against the now-admissible successor.
		const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
		expect(
			observation?.noContinuationTarget,
			"the no-target exhaustion fact stayed latched after a successor became admissible in the same activation",
		).toBe(false)
	})
})
