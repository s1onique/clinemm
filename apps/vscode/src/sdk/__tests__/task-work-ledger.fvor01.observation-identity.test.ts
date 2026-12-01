/**
 * ACT-CLINEMM-TWL-FVOR-01 (Q1) — OBSERVATION IDENTITY CONSERVATION DISCRIMINATOR.
 *
 * THE QUESTION
 * ------------
 * The accepted three-ordering correction scopes the ROUND CHARGE to the
 * runtime's own `runId` (`roundIdentity`), and re-expressed the bounded
 * CONTINUATION GRACE as a COUNT of ordinary turns (`ownerlessTurns`), because
 * the runtime resets `iteration` per run. A count has no run in it — but it also
 * has no OBSERVATION in it: the count is advanced once per DELIVERY of
 * `turn-started`, not once per distinct runtime observation.
 *
 * So the question is: can the SAME `runId`/`iteration` observation reach the
 * ledger more than once, and if so, does the repeat consume additional grace?
 *
 * THE ACTUAL DELIVERY CONTRACT (inspected, not assumed)
 * -----------------------------------------------------
 *   - `AgentRuntime.execute()` increments `state.iteration` and emits exactly
 *     ONE `turn-started` per iteration (`sdk/packages/agents/src/agent-runtime.ts`:
 *     `this.state.iteration += 1` immediately precedes the single emit). The
 *     PRODUCER is exactly-once per `(runId, iteration)`.
 *   - Delivery is NOT exactly-once per observation: `AgentRuntime.emit()` fans
 *     out to every listener in `this.listeners` (a `Set`), and
 *     `LocalRuntimeHost.subscribeRuntimeEvents()` attaches one listener per
 *     ACTIVE SESSION per subscription call. Two live subscriptions for the same
 *     session (two host/controller lifetimes over one local runtime) therefore
 *     deliver the SAME event twice.
 *   - TWL's consumer is one such listener
 *     (`canonical-event-subscription.ts` -> `feedTaskWorkLedgerRuntimeRound`),
 *     and the scheduling bookkeeping it drives (`schedulingStates`) is
 *     module-level and keyed by SESSION, i.e. shared by both deliveries.
 *
 * `subscribeRuntimeEventsThroughProxy` — the exact proxy the production
 * subscription uses — is exercised below to establish that per-listener fan-out
 * is the actual contract, so the duplicate observation is a REAL shape.
 *
 * WHAT THIS WITNESS EXERCISES (REAL, NOT SUBSTITUTED)
 * --------------------------------------------------
 *   attachTaskWorkLedgerForStartedSession()   <-- ordinary session boundary
 *     -> TaskWorkLedgerCoordinator             <-- real commit engine
 *        -> compiled Elm kernel                <-- sole transition authority
 *   createTaskWorkLedgerTool()                <-- the REAL model tool
 *     -> request_verification                 <-- real request transition
 *     -> host verifier                        <-- REAL artifact observation
 *   feedTaskWorkLedgerRuntimeRound()          <-- the REAL production feed
 *   SidecarTWLSnapshotStore                   <-- the durable snapshot store
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeRuntimeEventsThroughProxy } from "../runtime-events-proxy"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerBinding,
	selectContinuationTarget,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION = "SESSION-TWL-OBSERVATION-IDENTITY"
const OBJECTIVE = "Audit the parser contract and produce the phase report"

/** The bounded grace the production policy permits before host continuation. */
const GRACE = 3

const MARKERS = "PHASE0-ENTRY|PHASE0-EXIT"

interface Attached {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-observation-identity-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	rmSync(root, { recursive: true, force: true })
})

async function attach(sessionId: string): Promise<Attached> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: "The phase report is complete and accounted for",
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function itemOf(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	const item = binding.coordinator.model().items.find((entry) => entry.itemId === itemId)
	if (!item) throw new Error(`no item ${itemId}`)
	return item
}

function durableRevision(sessionId: string): number | null {
	const snapshot = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
	return snapshot ? snapshot.revision : null
}

interface TurnObservation {
	readonly iteration: number
	readonly runId: string
	readonly charged: boolean
	readonly activeItemId: string | null
	readonly roundsUsed: number
}

/**
 * One ordinary runtime turn, observed exactly where the production subscription
 * observes it: `turn-started` carries the runtime's own `iteration` and its own
 * `snapshot.runId`.
 */
async function turn(sessionId: string, iteration: number, runId: string): Promise<TurnObservation> {
	const disposition = await feedTaskWorkLedgerRuntimeRound(sessionId, iteration, runId)
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("no binding")
	const model = binding.coordinator.model()
	return {
		iteration,
		runId,
		charged: disposition?.charged ?? false,
		activeItemId: model.activeItemId,
		roundsUsed: model.quantum.roundsUsed,
	}
}

/**
 * The dependency shape the live session recorded: one machine-verifiable child
 * (so a real host verification can genuinely fail), one independent semantic
 * sibling (so an eligible continuation target always exists), and a child that
 * only becomes eligible once the machine-verifiable child is dispositioned.
 */
async function decomposeAndFailVerification(sessionId: string, context: Attached, artifact: string): Promise<void> {
	const proposal = await context.call({
		operation: "propose_breakdown",
		expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
		parentItemId: "root",
		items: [
			{
				itemId: "m1",
				title: "produce the phase report",
				parentItemId: "root",
				verificationCondition: `structure:${artifact}:${MARKERS}`,
			},
			{
				itemId: "s1",
				title: "independently account for the audit findings",
				parentItemId: "root",
				verificationCondition: "The audit findings are accounted for",
			},
			{
				itemId: "d1",
				title: "summarise the phase report",
				parentItemId: "root",
				verificationCondition: "The summary reflects the report",
				dependencies: ["m1"],
			},
		],
	})
	expect(proposal.disposition).toBe("committed")

	await context.call({
		operation: "select",
		itemId: "m1",
		expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
	})
	// One owned ordinary round, then a REAL unsuccessful host verification.
	const owned = await turn(sessionId, 1, `${sessionId}-run-a`)
	expect(owned.charged).toBe(true)
	expect(owned.roundsUsed).toBe(1)
	await context.call({
		operation: "request_verification",
		itemId: "m1",
		expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
	})
	// The verdict is genuinely `unverified`, the obligation is conserved, the
	// active slot is released and an eligible continuation target exists.
	expect(itemOf(context.binding, "m1").receipts.at(-1)?.verdict).toBe("unverified")
	expect(context.binding.coordinator.model().activeItemId).toBeNull()
	expect(selectContinuationTarget(context.binding.coordinator.model())).not.toBeNull()
}

describe("Q1 delivery contract — the same observation can reach the ledger twice", () => {
	it("per-LISTENER fan-out is the actual contract, so one turn-started is delivered once per subscription", () => {
		// A faithful stand-in for `AgentRuntime` + `LocalRuntimeHost`: `emit` fans
		// out to every listener registered for the session.
		const listeners = new Set<(sessionId: string, event: AgentRuntimeEvent) => void>()
		const inner = {
			subscribeRuntimeEvents(listener: (sessionId: string, event: AgentRuntimeEvent) => void) {
				listeners.add(listener)
				return () => {
					listeners.delete(listener)
				}
			},
		}
		const delivered: string[] = []
		// Each subscription owns its OWN listener closure: `AgentRuntime.listeners`
		// is a `Set`, so two distinct closures are two distinct subscribers.
		const makeSink = () => (sessionId: string, event: AgentRuntimeEvent) => {
			if (event.type === "turn-started") delivered.push(`${sessionId}#${event.snapshot?.runId}#${event.iteration}`)
		}
		// TWO live subscriptions for ONE session — the production shape of two
		// consumers over one local runtime.
		const unsubscribeA = subscribeRuntimeEventsThroughProxy(inner, makeSink())
		const unsubscribeB = subscribeRuntimeEventsThroughProxy(inner, makeSink())

		const event = {
			type: "turn-started",
			iteration: 1,
			snapshot: { runId: "run_shared" },
		} as AgentRuntimeEvent
		for (const listener of listeners) listener(SESSION, event)

		// The PRODUCER emitted once; the OBSERVATION arrives twice.
		expect(delivered).toHaveLength(2)
		expect(new Set(delivered).size).toBe(1)

		unsubscribeA()
		unsubscribeB()
		expect(listeners.size).toBe(0)
	})
})

describe("Q1 Arm A — repeated observation of the same ownerless turn does not consume additional grace", () => {
	it("re-delivering one turn-started cannot elapse the bounded grace", async () => {
		const sessionId = "SESSION-TWL-OBS-ARM-A"
		const artifact = join(workspace, "arm-a.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\nbody only\n", "utf8")
		const context = await attach(sessionId)
		try {
			await decomposeAndFailVerification(sessionId, context, artifact)
			// Settlement is not accounting: the unsuccessful receipt leaves the
			// item's charged-round residue exactly where it was.
			const roundsAfterVerification = context.binding.coordinator.model().quantum.roundsUsed

			// The SAME ordinary turn, delivered more often than the whole grace.
			const replays: TurnObservation[] = []
			for (let delivery = 0; delivery < GRACE + 1; delivery += 1) {
				replays.push(await turn(sessionId, 1, "run_replayed"))
			}

			// ONE distinct ordinary observation has elapsed, so the bounded grace
			// (three ordinary turns) has NOT elapsed.
			expect(replays.map((observation) => observation.activeItemId)).toEqual([null, null, null, null])
			// No replay added a durable charge either.
			expect(replays.every((observation) => observation.roundsUsed === roundsAfterVerification)).toBe(true)
			expect(context.binding.coordinator.model().activeItemId).toBeNull()
			// The obligation is conserved: nothing was withdrawn, blocked or verified.
			expect(itemOf(context.binding, "m1").state).toBe("in_progress")

			// ... and the grace still elapses on DISTINCT ordinary turns: the replayed
			// turn is the first, so the SECOND and THIRD distinct observations are
			// still inside the grace and the FOURTH is beyond it.
			const distinct: TurnObservation[] = []
			for (const runId of ["run_distinct_a", "run_distinct_b", "run_distinct_c"]) {
				distinct.push(await turn(sessionId, 1, runId))
			}
			expect(distinct.map((observation) => observation.activeItemId)).toEqual([null, null, expect.anything()])
			const beyond = distinct[2]
			expect(beyond.activeItemId).not.toBeNull()
			// The recovered owner is an eligible item, never the blocked child.
			expect(beyond.activeItemId).not.toBe("d1")
			expect(context.binding.coordinator.model().activeItemId).toBe(beyond.activeItemId)
			expect(durableRevision(sessionId)).toBe(context.binding.coordinator.model().revision)
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})

/** One machine-verifiable child and an owned quantum — the charging shape. */
async function selectMachineVerifiableChild(context: Attached, artifact: string): Promise<void> {
	await context.call({
		operation: "propose_breakdown",
		expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
		parentItemId: "root",
		items: [
			{
				itemId: "m1",
				title: "produce the phase report",
				parentItemId: "root",
				verificationCondition: `structure:${artifact}:${MARKERS}`,
			},
		],
	})
	await context.call({
		operation: "select",
		itemId: "m1",
		expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
	})
}

describe("Q1 Arm B — distinct turns across different runs consume grace normally", () => {
	it("three distinct ordinary turns stay inside the grace and the fourth continues", async () => {
		const sessionId = "SESSION-TWL-OBS-ARM-B"
		const artifact = join(workspace, "arm-b.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\nbody only\n", "utf8")
		const context = await attach(sessionId)
		try {
			await decomposeAndFailVerification(sessionId, context, artifact)

			const within: TurnObservation[] = []
			for (const runId of ["run-1", "run-2", "run-3"]) {
				within.push(await turn(sessionId, 1, runId))
			}
			expect(within.map((observation) => observation.activeItemId)).toEqual([null, null, null])

			const fourth = await turn(sessionId, 1, "run-4")
			expect(fourth.activeItemId).not.toBeNull()
			// The host continued a genuinely eligible item, never the blocked child.
			expect(fourth.activeItemId).not.toBe("d1")
			expect(durableRevision(sessionId)).toBe(context.binding.coordinator.model().revision)
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})

describe("Q1 Arm C — same-run replay does not add a durable charge", () => {
	it("a re-delivered turn-started is accepted as a replay and advances no quantum", async () => {
		const sessionId = "SESSION-TWL-OBS-ARM-C"
		const artifact = join(workspace, "arm-c.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\nbody only\n", "utf8")
		const context = await attach(sessionId)
		try {
			await selectMachineVerifiableChild(context, artifact)

			const first = await turn(sessionId, 1, "run_same")
			expect(first.charged).toBe(true)
			expect(first.roundsUsed).toBe(1)
			const revisionAfterFirst = context.binding.coordinator.committedRevision()

			const replay = await turn(sessionId, 1, "run_same")
			expect(replay.charged).toBe(true)
			expect(replay.roundsUsed).toBe(1)
			// The durable state did not move: a replay is not new quantum.
			expect(context.binding.coordinator.committedRevision()).toBe(revisionAfterFirst)
			const chargedRoundIds = itemOf(context.binding, "m1").chargedRoundIds
			expect(chargedRoundIds).toHaveLength(1)
			expect(new Set(chargedRoundIds).size).toBe(chargedRoundIds.length)
			expect(durableRevision(sessionId)).toBe(context.binding.coordinator.model().revision)
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})

describe("Q1 Arm D — the same iteration in two different runs is independently chargeable", () => {
	it("run_alpha turn 1 and run_beta turn 1 are two distinct rounds", async () => {
		const sessionId = "SESSION-TWL-OBS-ARM-D"
		const artifact = join(workspace, "arm-d.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\nbody only\n", "utf8")
		const context = await attach(sessionId)
		try {
			await selectMachineVerifiableChild(context, artifact)

			const alpha = await turn(sessionId, 1, "run_alpha")
			expect(alpha.charged).toBe(true)
			expect(alpha.roundsUsed).toBe(1)

			const beta = await turn(sessionId, 1, "run_beta")
			expect(beta.charged).toBe(true)
			// A NEW run's first turn is a NEW round, not a replay of the previous
			// run's first turn: the run identity is the only discriminator that can
			// express that, because the runtime restarts `iteration` at 1 per run.
			expect(beta.roundsUsed).toBe(2)

			const chargedRoundIds = itemOf(context.binding, "m1").chargedRoundIds
			expect(chargedRoundIds).toHaveLength(2)
			expect(new Set(chargedRoundIds).size).toBe(2)
			expect(chargedRoundIds[0]).not.toBe(chargedRoundIds[1])
			expect(durableRevision(sessionId)).toBe(context.binding.coordinator.model().revision)
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})
