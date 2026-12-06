/**
 * ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 (ERL-01) — P0 CAUSAL
 * DISCRIMINATOR: THE REAL TWL EXHAUSTION <-> RESUME BASELINE TRANSITION.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The committed bridge witness
 * (`execution-resume-liveness01.erl01.c24-c-bridge.test.ts`) CANNOT
 * discriminate the cause of the interrupted-execution Resume failure:
 *
 *   - it never attaches or exhausts a real TWL ledger;
 *   - it injects a stop policy that remains PERMANENTLY ARMED during
 *     Resume, so the resumed turn is stopped by the very same injected
 *     authority that stopped the first turn;
 *   - it bypasses the production baseline-reset call sites entirely; and
 *   - it accepts `undefined` or aborted results as an explicit refusal.
 *
 * Its GREEN therefore PERMITS the original failure: an interrupted run that
 * resumes into an immediate refusal would satisfy it.
 *
 * THIS FILE IS THE REPLACEMENT DISCRIMINATOR. It reuses the EXISTING
 * task-work-ledger control-plane-bound witness pattern
 * (`task-work-ledger.control-plane-bound01-correction01.cpb-conservation02.test.ts`)
 * — real ledger attachment, real compiled Elm kernel, real commit engine,
 * real `AgentRuntime`, real canonical event subscription driving the
 * production round feed — and establishes the smallest executable comparison:
 *
 *   1. Attach a REAL nonterminal ledger with outstanding admissible work.
 *   2. Exhaust the ACTUAL incumbent scheduling episode (real kernel
 *      transitions, real round feed — never an injected stop policy).
 *   3. Demonstrate the PRODUCTION control-plane bound REFUSES another model
 *      request.
 *   4. Exercise the EXPLICITLY AUTHORIZED Resume baseline transition
 *      (`establishResumedActivationBaseline`).
 *   5. Demonstrate that the SAME production bound now ADMITS the new
 *      activation.
 *   6. Assert UNCHANGED committed ledger revision, settled obligations and
 *      work-plane admission.
 *
 * ABLATION
 * --------
 * The comparison is run in two arms with IDENTICAL experimental conditions:
 *
 *   - ARM A (RESET): the authorized Resume baseline transition runs.
 *   - ARM B (NO RESET / ABLATED): the transition does NOT run.
 *
 * ARM B must be RED (the bound still refuses) and ARM A must be GREEN (the
 * bound admits). ARM B is produced by ABLATING THE PRODUCTION CALL — the
 * authorized Resume transition is simply not performed — NOT by substituting
 * an injected stop policy for TWL exhaustion.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()        <-- production identity boundary
 *     -> SidecarTWLSnapshotStore                   <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator               <-- real commit engine
 *           -> compiled Elm kernel                  <-- sole transition authority
 *   AgentRuntime (REAL)                             <-- the actual execution loop
 *   subscribeCanonicalRuntimeEventsToShadow()       <-- REAL production event path
 *     -> feedTaskWorkLedgerRuntimeRound             <-- the production round feed
 *   createTaskWorkLedgerTool()                      <-- the real model-callable tool
 *   composeTaskWorkLedgerBeforeModel()              <-- REAL production before-model
 *   observeTaskWorkLedgerControlPlaneExhaustion()   <-- REAL production observation
 *   decideControlPlaneBound()                       <-- REAL production bound decision
 *   establishResumedActivationBaseline()            <-- the authorized Resume transition
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The driver NEVER terminates the run itself; the FROZEN fixture ceiling
 *     is the only driver-side stop.
 *   - The driver NEVER feeds a round observation manually.
 *   - The driver NEVER injects a stop policy in place of TWL exhaustion.
 *   - No `undefined`/aborted result is accepted as an explicit refusal: a
 *     recoverable positive witness REQUIRES CONTINUATION — the provider must
 *     actually receive the resumed request.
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
import { decideControlPlaneBound, observeControlPlaneBoundExhaustion } from "../task-work-ledger/control-plane-bound"
import {
	attachTaskWorkLedgerForStartedSession,
	classifyNoContinuationTarget,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	establishResumedActivationBaseline,
	getTaskWorkLedgerBinding,
	observeTaskWorkLedgerControlPlaneExhaustion,
	selectContinuationTarget,
} from "../task-work-ledger/session-host"

const ITEM = "erl01-p0-item"
const OBJECTIVE = "ERL-01 P0: does the authorized Resume baseline transition lift the real TWL exhaustion?"
const ITEM_CONDITION = "exists:reports/erl01-p0.txt"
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
	root = mkdtempSync(join(tmpdir(), "twl-erl01-p0-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The control-plane bound under test is ENABLED: without it there is no
	// production bound to refuse the resumed run.
	process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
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

function requireBinding(sessionId: string): NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no attached TWL binding for session ${sessionId}`)
	return binding
}

// ---------------------------------------------------------------------------
// The REAL episode driver.
//
// The episode is produced by REAL kernel transitions: the model decomposes the
// root, selects an item, and reports a blocker on BOTH the item and the root
// container — so the root is not admissible either and there is no admissible
// successor. The scheduling grace then elapses on REAL ownerless round
// observations, and the production `ensureInitialSchedulingOwner` POSITIVELY
// establishes the "no admissible successor" exhaustion.
//
// No stop policy is injected. No round observation is fed manually.
// ---------------------------------------------------------------------------

interface Episode {
	readonly modelInvocations: number
	readonly committedRevision: number
	readonly engineeringRevision: number
	readonly settledItemIds: readonly string[]
	readonly outstandingItemIds: readonly string[]
	readonly activeItemIdAtEnd: string | null
	readonly classification: string | null
}

async function driveRealExhaustionEpisode(sessionId: string): Promise<Episode> {
	const binding = await attach(sessionId)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")

	// A real artifact, so an item's machine-checkable condition is admissible.
	writeFileSync(join(workspace, "erl01-p0-target.txt"), "deterministic probe target\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		rootBlocked: false,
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

	const model = new ScriptedModel((index) => {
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
			phase.rootBlocked = true
			return toolCall(`block-root-${index}`, "task_work_ledger", () => ({
				operation: "report_blocker",
				itemId: "root",
				blockers: [BLOCKER],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		// THE OWNERLESS EPISODE: harmless, ordinary model work that cannot take
		// the quantum because there is nothing admissible.
		return toolCall(`post-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
	})

	const baseHooks: AgentRuntimeHooks = { beforeModel: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeModel(baseHooks)
	const hooks: AgentRuntimeHooks = { ...productionHooks }

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({ model, tools: [ledgerTool], hooks, sessionId })

	// The REAL production event path: the canonical runtime-event subscription
	// drives the production round feed (`feedTaskWorkLedgerRuntimeRound`) from
	// the runtime's own `turn-started` events. This is what advances the
	// scheduling grace counter — WITHOUT it the episode never becomes
	// ownerless-and-exhausted, because the boundary is measured in OBSERVED
	// ownerless rounds. The driver NEVER feeds a round observation manually.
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
	}

	await settleCommittedState(binding)

	const committed = binding.coordinator.model()
	return {
		modelInvocations: model.requests.length,
		committedRevision: committed.revision,
		engineeringRevision: binding.coordinator.engineeringRevisionValue(),
		settledItemIds: committed.items
			.filter((entry) => ["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		activeItemIdAtEnd: committed.activeItemId,
		classification: classifyNoContinuationTarget(committed),
	}
}

// ---------------------------------------------------------------------------
// The PRODUCTION bound decision, observed at the PRODUCTION seam.
// ---------------------------------------------------------------------------

function productionBoundDecision(sessionId: string) {
	return decideControlPlaneBound({
		sessionId,
		exhaustion: observeControlPlaneBoundExhaustion(sessionId),
	})
}

/**
 * Run ONE resumed model request against the PRODUCTION bound, and report
 * whether the provider ACTUALLY received it.
 *
 * The bound is evaluated through the REAL production `beforeModel`
 * composition, so the decision that refuses the request is the same decision
 * production makes. `providerInvoked` is measured by the model's own
 * invocation count: a refused request never reaches the provider.
 */
async function attemptResumedModelRequest(
	sessionId: string,
	prompt: string,
): Promise<{ providerInvoked: boolean; invocationsBefore: number; invocationsAfter: number }> {
	const { AgentRuntime } = await import("@cline/agents")
	const model = new ScriptedModel((index) => {
		if (index === 0) {
			return toolCall(`resumed-probe-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
		}
		return finish("resumed work acknowledged")
	})

	const baseHooks: AgentRuntimeHooks = { beforeModel: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeModel(baseHooks)

	// The REAL production event path, so the resumed run's rounds are charged
	// by the production round feed exactly as an ordinary resumed run's are.
	const runtime = new (AgentRuntime as any)({ model, tools: [], hooks: productionHooks, sessionId })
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

	const invocationsBefore = model.requests.length
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		await (runtime as any).run(prompt)
	} catch {
		// A refused request aborts the run. The measurement is the provider's
		// invocation count, not the run's outcome.
	} finally {
		unsubscribe()
	}
	await settleCommittedState(requireBinding(sessionId))
	return {
		providerInvoked: model.requests.length > invocationsBefore,
		invocationsBefore,
		invocationsAfter: model.requests.length,
	}
}

// ---------------------------------------------------------------------------
// THE DISCRIMINATOR
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01 P0 causal discriminator", () => {
	it("P0-ARM-B (ABLATED): without the authorized Resume baseline transition, the PRODUCTION bound still refuses the resumed model request", async () => {
		const sessionId = "SESSION-ERL01-P0-ARM-B-ABLATED"

		// 1. Attach a REAL nonterminal ledger with outstanding admissible work.
		// 2. Exhaust the ACTUAL incumbent scheduling episode.
		const episode = await driveRealExhaustionEpisode(sessionId)

		// The episode was POSITIVELY established by production.
		expect(episode.classification).toBe("no_admissible_successor")
		const exhausted = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
		expect(exhausted?.noContinuationTarget).toBe(true)
		expect(exhausted?.activeItemId).toBeNull()

		// 3. The PRODUCTION control-plane bound refuses another model request.
		const beforeReset = productionBoundDecision(sessionId)
		expect(beforeReset.admit).toBe(false)
		expect(beforeReset.reason).toContain("twl_control_plane_bound_exhausted:")

		// The refusal is REAL: the provider is never reached.
		const refused = await attemptResumedModelRequest(sessionId, "TASK RESUMPTION: continue where you left off")
		expect(
			refused.providerInvoked,
			"the ablated arm must NOT admit the resumed model request — the provider must never receive it",
		).toBe(false)

		// ABLATION: the authorized Resume baseline transition does NOT run.
		// This is the PRE-REPAIR production behaviour: the episode's facts
		// survive the run boundary because neither `observeCommittedOwnership`
		// nor an activation baseline ran.
		const afterNoReset = productionBoundDecision(sessionId)
		expect(afterNoReset.admit).toBe(false)
		expect(afterNoReset.reason).toContain("twl_control_plane_bound_exhausted:")
	})

	it("P0-ARM-A (GREEN): the authorized Resume baseline transition makes the SAME PRODUCTION bound admit the new activation, and the provider ACTUALLY receives the resumed request", async () => {
		const sessionId = "SESSION-ERL01-P0-ARM-A-RESET"

		// 1 + 2. Real ledger, real exhausted incumbent episode.
		const episode = await driveRealExhaustionEpisode(sessionId)
		expect(episode.classification).toBe("no_admissible_successor")
		expect(observeTaskWorkLedgerControlPlaneExhaustion(sessionId)?.noContinuationTarget).toBe(true)

		// 3. The PRODUCTION bound refuses another model request.
		const beforeReset = productionBoundDecision(sessionId)
		expect(beforeReset.admit).toBe(false)

		// 4. Exercise the EXPLICITLY AUTHORIZED Resume baseline transition.
		establishResumedActivationBaseline(sessionId)

		// 5. The SAME PRODUCTION bound now ADMITS the new activation.
		const afterReset = productionBoundDecision(sessionId)
		expect(
			afterReset.admit,
			`the authorized Resume baseline transition did not lift the real exhaustion: reason=${afterReset.reason}`,
		).toBe(true)

		// A RECOVERABLE POSITIVE WITNESS MUST REQUIRE CONTINUATION: the provider
		// must ACTUALLY receive the resumed request. An undefined or aborted
		// result is NOT an acceptable substitute.
		const resumed = await attemptResumedModelRequest(sessionId, "TASK RESUMPTION: continue where you left off")
		expect(
			resumed.providerInvoked,
			"the resumed model request never reached the provider — the continuation did not actually happen",
		).toBe(true)
		expect(resumed.invocationsAfter).toBeGreaterThan(resumed.invocationsBefore)

		// 6. UNCHANGED committed ledger revision, settled obligations and
		// work-plane admission: the reset fabricates no progress.
		const committed = requireBinding(sessionId).coordinator.model()
		expect(committed.revision).toBe(episode.committedRevision)
		expect(requireBinding(sessionId).coordinator.engineeringRevisionValue()).toBe(episode.engineeringRevision)
		const settledNow = committed.items
			.filter((entry) => ["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId)
		expect(settledNow).toEqual(episode.settledItemIds)
		const outstandingNow = committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId)
		expect(outstandingNow).toEqual(episode.outstandingItemIds)
		expect(outstandingNow).toContain(ITEM)
		expect(outstandingNow).toContain("root")

		// The reset does NOT fabricate a successor: the live selector still
		// finds nothing admissible, and the work-plane admission decision is
		// still the ordinary one.
		expect(selectContinuationTarget(committed)).toBeNull()
	})
})
