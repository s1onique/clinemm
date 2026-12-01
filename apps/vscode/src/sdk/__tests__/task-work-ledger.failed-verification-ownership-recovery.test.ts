/**
 * ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01 (W2/W3) —
 * FAILED-VERIFICATION OWNERSHIP RECOVERY DISCRIMINATOR.
 *
 * THE HISTORICAL ANOMALY
 * ----------------------
 * A live dogfood session (DOGFOOD_SOURCE_HEAD 272835968, session
 * 1796084199002_v17t8, run_9D7JDtCI) reached a committed ledger state in which
 *
 *   - the machine-verifiable child had TWO host-observation receipts, both
 *     verdict `unverified`;
 *   - `pendingRequestRevision` was `null` (no outstanding request);
 *   - `activeItemId` was `null` (no execution owner);
 *   - the item was still `in_progress` and remained an outstanding obligation;
 *   - the quantum counter stayed at SIX charged rounds across ten further
 *     committed revisions while ordinary engineering execution continued.
 *
 * An unsuccessful verification is a NORMAL engineering outcome: the kernel
 * returns the item to `InProgress` and clears the request so the obligation can
 * be retried. The host's bounded continuation is the only mechanism that can
 * re-establish an execution owner while the model itself does not select. If
 * that mechanism cannot see the returned item, the session executes for ever
 * with no execution owner and no round accounting — which is exactly the
 * diverging state the live session recorded.
 *
 * WHAT THIS WITNESS EXERCISES (REAL, NOT SUBSTITUTED)
 * --------------------------------------------------
 *   attachTaskWorkLedgerForStartedSession()  <-- ordinary session boundary
 *     -> TaskWorkLedgerCoordinator            <-- real commit engine
 *        -> compiled Elm kernel              <-- sole transition authority
 *   createTaskWorkLedgerTool()               <-- the REAL `task_work_ledger` tool
 *     -> request_verification                <-- real request transition
 *     -> host verifier                       <-- REAL artifact observation
 *   feedTaskWorkLedgerRuntimeRound()          <-- the REAL production round feed
 *   consumeTaskWorkLedgerSchedulingNotice()   <-- the REAL production notice
 *   taskWorkLedgerActiveObjectiveInstruction()<-- the REAL objective projection
 *   SidecarTWLSnapshotStore                   <-- the durable snapshot store
 *
 * The model is SCRIPTED (it is transport only): it deliberately never selects
 * another objective during the recovery window, because the question is whether
 * the HOST's own bounded continuation recovers an owner.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	consumeTaskWorkLedgerSchedulingNotice,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerBinding,
	selectContinuationTarget,
	taskWorkLedgerActiveObjectiveInstruction,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION = "SESSION-TWL-FAILED-VERIFICATION-RECOVERY"
const OBJECTIVE = "Audit the parser contract and produce the phase report"

/** The bounded grace the production policy permits before host continuation. */
const GRACE = 3
/** The kernel's execution quantum limit for one item. */
const QUANTUM = 8

const MARKERS = "PHASE0-ENTRY|PHASE0-EXIT"
const REQUIRED_BODY = "PHASE0-ENTRY\nbody\nPHASE0-EXIT\n"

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
	root = mkdtempSync(join(tmpdir(), "twl-failed-verification-"))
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

async function attach(sessionId = SESSION): Promise<Attached> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		// A SEMANTIC root condition: the parent is settled by attestation, so the
		// completion gate can be observed separately from the child's assurance.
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

function token(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

function itemOf(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	const item = binding.coordinator.model().items.find((entry) => entry.itemId === itemId)
	if (!item) throw new Error(`no item ${itemId}`)
	return item
}

function durableRevision(sessionId = SESSION): number | null {
	const snapshot = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
	return snapshot ? snapshot.revision : null
}

interface TurnObservation {
	readonly iteration: number
	readonly disposition: string | null
	readonly charged: boolean
	readonly activeItemId: string | null
	readonly revision: number
	readonly stateOfM1: string
	readonly pendingRequestRevision: number | null
	readonly roundsUsed: number
	readonly activeObjective: string | null
}

/**
 * One ordinary runtime turn, observed at the moment the runtime would dispatch
 * it: the production round feed runs, then the production beforeModel read
 * surfaces are sampled.
 */
async function turn(sessionId: string, iteration: number, runId = "run-a"): Promise<TurnObservation> {
	const disposition = await feedTaskWorkLedgerRuntimeRound(sessionId, iteration, runId)
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("no binding")
	const model = binding.coordinator.model()
	const m1 = model.items.find((entry) => entry.itemId === "m1")
	return {
		iteration,
		disposition: disposition?.reason ?? null,
		charged: disposition?.charged ?? false,
		activeItemId: model.activeItemId,
		revision: model.revision,
		stateOfM1: m1?.state ?? "<missing>",
		pendingRequestRevision: m1?.pendingRequestRevision ?? null,
		roundsUsed: model.quantum.roundsUsed,
		activeObjective: taskWorkLedgerActiveObjectiveInstruction(sessionId),
	}
}

/**
 * The dependency SHAPE the live session recorded: one machine-verifiable child,
 * one independent eligible sibling, one child that can only become eligible once
 * the machine-verifiable child is dispositioned.
 */
async function decompose(context: Attached, artifact: string): Promise<void> {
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
	// The machine-verifiable child really carries host-verification assurance.
	expect(itemOf(context.binding, "m1").assuranceRequirement).toBe("host_verification")
}

/**
 * A production-faithful RUN boundary.
 *
 * `AgentRuntime.execute()` resets `state.iteration = 0` at the start of EVERY
 * run (sdk/packages/agents/src/agent-runtime.ts), so `turn-started`'s
 * `iteration` restarts at 1 for each ordinary provider request. One user
 * request = one run = an ordinal sequence starting again at 1. The TWL binding
 * and its scheduling bookkeeping, in contrast, live for the whole SESSION.
 */
const RUN_RESET = 1 as const

describe("W2 RED — the continuation grace must be measured in ordinary turns, not a per-run ordinal", () => {
	it("a failed verification in an earlier run must not leave later runs permanently ownerless", async () => {
		const artifact = join(workspace, "run-boundary.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\nbody only\n", "utf8")
		const context = await attach("SESSION-TWL-RUN-BOUNDARY")
		try {
			const revision = context.binding.coordinator.engineeringRevisionValue()
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: revision,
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
				],
			})

			// ---- RUN A: a normal engineering request, several turns long. ----
			const runA: TurnObservation[] = []
			await context.call({
				operation: "select",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			for (let iteration = 1; iteration <= 3; iteration += 1) {
				runA.push(await turn("SESSION-TWL-RUN-BOUNDARY", iteration))
			}
			expect(runA.every((o) => o.charged)).toBe(true)

			// The verification fails at the END of run A, so the boundary is
			// OBSERVED at a high ordinal of run A.
			await context.call({
				operation: "checkpoint",
				itemId: "m1",
				checkpointId: "cp-run-boundary",
				summary: "report written without the exit marker",
				evidenceRefs: [artifact],
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(itemOf(context.binding, "m1").receipts.at(-1)?.verdict).toBe("unverified")
			expect(context.binding.coordinator.model().activeItemId).toBeNull()

			// The last turn of run A observes the boundary at a high ordinal.
			const tailOfRunA = await turn("SESSION-TWL-RUN-BOUNDARY", 4)
			expect(tailOfRunA.activeItemId).toBeNull()
			expect(selectContinuationTarget(context.binding.coordinator.model())).not.toBeNull()

			// ---- RUN B, RUN C, RUN D: ordinary follow-up requests. ----
			// Each run restarts the runtime's ordinal at 1 and gets its own runId.
			// The model selects NOTHING: recovery is the host's bounded
			// continuation's job.
			const laterRuns: TurnObservation[] = []
			for (const runId of ["run-b", "run-c", "run-d"]) {
				for (let iteration = RUN_RESET; iteration <= RUN_RESET + 3; iteration += 1) {
					laterRuns.push(await turn("SESSION-TWL-RUN-BOUNDARY", iteration, runId))
				}
			}
			expect(laterRuns).toHaveLength(12)

			const model = context.binding.coordinator.model()
			// CONSERVATION: twelve ordinary turns have now elapsed since the
			// boundary — four times the bounded grace — with an eligible item
			// outstanding, no suspension, no terminal disposition and no blocker.
			expect(selectContinuationTarget(model)).not.toBeNull()
			// Therefore the HOST must establish an execution owner, and it must do so
			// within the bounded grace measured in ordinary turns — the boundary was
			// already open before these later runs began.
			const firstOwned = laterRuns.findIndex((observation) => observation.activeItemId !== null)
			expect(
				firstOwned,
				`no ownership in ${laterRuns.length} later ordinary turns: ${laterRuns
					.map((o) => `${o.iteration}:${o.activeItemId ?? "-"}`)
					.join(" ")}`,
			).toBeGreaterThanOrEqual(0)
			expect(firstOwned).toBeLessThan(GRACE)
			// ... and execution accounting must resume for the recovered owner.
			const ownedRound = laterRuns.findIndex((observation) => observation.charged)
			expect(ownedRound, "no round was ever charged in the later runs").toBeGreaterThanOrEqual(0)
			expect(laterRuns.some((observation) => observation.roundsUsed > 0)).toBe(true)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-RUN-BOUNDARY")
		}
	})
})

describe("W2 baseline — a single long run recovers (control)", () => {
	it("RED/GREEN: after an unsuccessful receipt the host recovers an owner, its objective and its accounting", async () => {
		const artifact = join(workspace, "phase0.txt")
		// The artifact EXISTS and carries the ENTRY marker, but the REQUIRED EXIT
		// marker is deliberately absent: the verifier can observe it and must
		// report `unverified` — no fallback, no substitution.
		writeFileSync(artifact, "PHASE0-ENTRY\nbody only\n", "utf8")

		const context = await attach()
		await decompose(context, artifact)

		// The model selects the machine-verifiable child through the EXISTING
		// ownership path and executes ordinary rounds.
		const selected = await context.call({
			operation: "select",
			itemId: "m1",
			expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
		})
		expect(selected.disposition).toBe("committed")
		expect(context.binding.coordinator.model().activeItemId).toBe("m1")

		// Nonzero charged-round accounting BEFORE the verification attempt.
		for (const round of [1, 2, 3]) {
			const observed = await turn(SESSION, round)
			expect(observed.charged).toBe(true)
			expect(observed.activeItemId).toBe("m1")
		}
		expect(context.binding.coordinator.model().quantum.roundsUsed).toBe(3)
		const revisionBeforeVerification = context.binding.coordinator.model().revision

		// The engineering evidence is checkpointed.
		const checkpoint = await context.call({
			operation: "checkpoint",
			itemId: "m1",
			checkpointId: "cp-m1-incomplete",
			summary: "Report written but the exit marker is not yet emitted",
			evidenceRefs: [artifact],
			expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
		})
		expect(checkpoint.disposition).toBe("committed")

		// The REAL request transition, then the REAL host receipt.
		const requested = await context.call({
			operation: "request_verification",
			itemId: "m1",
			expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
		})
		expect(requested.disposition).toBe("committed")

		const m1 = itemOf(context.binding, "m1")
		// The verdict is genuinely `unverified`.
		expect(m1.receipts.at(-1)?.verdict).toBe("unverified")
		// The child remains an outstanding obligation.
		expect(m1.state).not.toBe("verified")
		expect(m1.state).toBe("in_progress")
		// No pending verification request remains.
		expect(m1.pendingRequestRevision).toBeNull()
		// The request transition released the active slot.
		const afterSettlement = context.binding.coordinator.model()
		expect(afterSettlement.activeItemId).toBeNull()
		// The scheduler CAN see the returned item as eligible...
		expect(selectContinuationTarget(afterSettlement)).not.toBeNull()
		// ... and the dependency-blocked child is correctly NOT eligible.
		expect(selectContinuationTarget(afterSettlement)).not.toBe("d1")
		expect(afterSettlement.revision).toBeGreaterThan(revisionBeforeVerification)

		// Ordinary engineering requests continue through the runtime and the
		// existing bounded continuation grace is crossed. The model performs NO
		// selection of its own during this window.
		const observations: TurnObservation[] = []
		for (let iteration = 4; iteration <= 4 + GRACE + 4; iteration += 1) {
			observations.push(await turn(SESSION, iteration))
		}

		const notice = await consumeTaskWorkLedgerSchedulingNotice(SESSION)
		const model = context.binding.coordinator.model()
		const owner = model.activeItemId
		const chargedAfter = model.quantum.roundsUsed

		// CONSERVATION A: a legitimate eligible execution owner must exist after
		// the bounded grace, and eligible obligations do remain.
		expect(observations.length).toBe(GRACE + 5)
		expect(owner).not.toBeNull()
		// The recovered owner is an ELIGIBLE item, never the dependency-blocked child.
		expect(owner).not.toBe("d1")
		// Its accounting resumes: the recovered quantum is non-empty.
		expect(chargedAfter).toBeGreaterThan(0)
		// And the model is told what it is executing for.
		expect(taskWorkLedgerActiveObjectiveInstruction(SESSION)).toContain(String(owner))
		// Runtime, committed ledger and durable snapshot agree.
		expect(durableRevision()).toBe(model.revision)
		// The scheduling notice states the ownership transition truthfully.
		expect(notice === null || notice.includes(String(owner))).toBe(true)
	})
})

describe("W3 Arm A — verification failure before quantum exhaustion", () => {
	it("residual quantum state does not suppress recovery", async () => {
		const artifact = join(workspace, "armA.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\n", "utf8")
		const context = await attach("SESSION-TWL-ARM-A")
		try {
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				parentItemId: "root",
				items: [
					{
						itemId: "m1",
						title: "report",
						parentItemId: "root",
						verificationCondition: `structure:${artifact}:${MARKERS}`,
					},
					{ itemId: "s1", title: "sibling", parentItemId: "root", verificationCondition: "Sibling accounted" },
				],
			})
			await context.call({
				operation: "select",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			// ONE round only: far below the quantum limit.
			await turn("SESSION-TWL-ARM-A", 1)
			expect(context.binding.coordinator.model().quantum.roundsUsed).toBe(1)
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(itemOf(context.binding, "m1").receipts.at(-1)?.verdict).toBe("unverified")
			expect(context.binding.coordinator.model().activeItemId).toBeNull()
			// The unsuccessful receipt did NOT silently reset the charged quantum:
			// settlement is not accounting.
			expect(context.binding.coordinator.model().quantum.roundsUsed).toBe(1)

			for (let iteration = 2; iteration <= 2 + GRACE + 2; iteration += 1) {
				await turn("SESSION-TWL-ARM-A", iteration)
			}
			expect(context.binding.coordinator.model().activeItemId).not.toBeNull()
			// `select_item` hands the continued item a FRESH quantum, so the
			// residual count cannot poison the recovery accounting.
			expect(context.binding.coordinator.model().quantum.roundsUsed).toBeGreaterThanOrEqual(1)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-A")
		}
	})
})

describe("W3 Arm B — verification failure after an earlier quantum boundary", () => {
	it("previous continuation bookkeeping does not suppress a new recovery", async () => {
		const artifact = join(workspace, "armB.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\n", "utf8")
		const context = await attach("SESSION-TWL-ARM-B")
		try {
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				parentItemId: "root",
				items: [
					{
						itemId: "m1",
						title: "report",
						parentItemId: "root",
						verificationCondition: `structure:${artifact}:${MARKERS}`,
					},
					{ itemId: "s1", title: "sibling", parentItemId: "root", verificationCondition: "Sibling accounted" },
				],
			})
			await context.call({
				operation: "select",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			// Cross the ordinary quantum boundary first: the host continues.
			for (let iteration = 1; iteration <= QUANTUM; iteration += 1) {
				await turn("SESSION-TWL-ARM-B", iteration)
			}
			expect(context.binding.coordinator.model().activeItemId).toBeNull()
			await consumeTaskWorkLedgerSchedulingNotice("SESSION-TWL-ARM-B")
			for (let iteration = QUANTUM + 1; iteration <= QUANTUM + GRACE + 1; iteration += 1) {
				await turn("SESSION-TWL-ARM-B", iteration)
			}
			// The host established an owner after the earlier boundary.
			const hostOwner = context.binding.coordinator.model().activeItemId
			expect(hostOwner).not.toBeNull()

			// Now fail a verification against that owner.
			const requested = await context.call({
				operation: "request_verification",
				itemId: String(hostOwner),
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(requested.disposition).toBe("committed")
			expect(itemOf(context.binding, String(hostOwner)).receipts.at(-1)?.verdict).toBe("unverified")
			expect(context.binding.coordinator.model().activeItemId).toBeNull()

			// A SECOND boundary — in a NEW run, ordinals restarting at 1 — gets its
			// own continuation opportunity.
			for (let iteration = 1; iteration <= GRACE + 2; iteration += 1) {
				await turn("SESSION-TWL-ARM-B", iteration, "run-b")
			}
			const secondModel = context.binding.coordinator.model()
			expect(
				secondModel.activeItemId,
				`target=${String(selectContinuationTarget(secondModel))} suspended=${secondModel.suspended} items=${JSON.stringify(
					secondModel.items.map((entry) => [
						entry.itemId,
						entry.state,
						entry.pendingRequestRevision,
						entry.blockers,
						entry.dependencies,
					]),
				)}`,
			).not.toBeNull()
			expect(context.binding.coordinator.model().quantum.roundsUsed).toBeGreaterThan(0)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-B")
		}
	})
})

describe("W3 Arm C — the positive verification control", () => {
	it("a satisfied condition settles to verified and schedules the now-eligible dependent work", async () => {
		const artifact = join(workspace, "armC.txt")
		writeFileSync(artifact, REQUIRED_BODY, "utf8")
		const context = await attach("SESSION-TWL-ARM-C")
		try {
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				parentItemId: "root",
				items: [
					{
						itemId: "m1",
						title: "report",
						parentItemId: "root",
						verificationCondition: `structure:${artifact}:${MARKERS}`,
					},
					{
						itemId: "d1",
						title: "summary",
						parentItemId: "root",
						verificationCondition: "Summary reflects the report",
						dependencies: ["m1"],
					},
				],
			})
			await context.call({
				operation: "select",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			await turn("SESSION-TWL-ARM-C", 1)
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			// The legitimate settlement really happened.
			expect(itemOf(context.binding, "m1").state).toBe("verified")
			expect(itemOf(context.binding, "m1").receipts.at(-1)?.verdict).toBe("verified")
			// The dependent child becomes the eligible target now that its dependency
			// is genuinely dispositioned.
			expect(selectContinuationTarget(context.binding.coordinator.model())).toBe("d1")
			for (let iteration = 2; iteration <= 2 + GRACE; iteration += 1) {
				await turn("SESSION-TWL-ARM-C", iteration)
			}
			expect(context.binding.coordinator.model().activeItemId).toBe("d1")
			// No duplicate settlement: exactly one successful receipt.
			expect(itemOf(context.binding, "m1").receipts).toHaveLength(1)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-C")
		}
	})
})

describe("W3 Arm D — failed verification with no eligible sibling", () => {
	it("the returned item is itself continuable, and it is retried rather than abandoned", async () => {
		const artifact = join(workspace, "armD.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\n", "utf8")
		const context = await attach("SESSION-TWL-ARM-D")
		try {
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				parentItemId: "root",
				items: [
					{
						itemId: "m1",
						title: "the only executable obligation",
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
			await turn("SESSION-TWL-ARM-D", 1)
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(itemOf(context.binding, "m1").receipts.at(-1)?.verdict).toBe("unverified")
			// The unsuccessfully verified item IS the eligible candidate: `in_progress`
			// is continuable, and the failed receipt withdrew nothing.
			expect(itemOf(context.binding, "m1").state).toBe("in_progress")
			expect(selectContinuationTarget(context.binding.coordinator.model())).toBe("m1")
			for (let iteration = 2; iteration <= 2 + GRACE + 1; iteration += 1) {
				await turn("SESSION-TWL-ARM-D", iteration)
			}
			expect(context.binding.coordinator.model().activeItemId).toBe("m1")
			// The obligation was conserved, not withdrawn.
			expect(context.binding.projection().mandatoryOutstanding.length).toBeGreaterThan(0)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-D")
		}
	})
})

describe("W3 Arm E — explicit model-directed recovery", () => {
	it("explicit selection still succeeds, so automatic recovery is not the only path", async () => {
		const artifact = join(workspace, "armE.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\n", "utf8")
		const context = await attach("SESSION-TWL-ARM-E")
		try {
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				parentItemId: "root",
				items: [
					{
						itemId: "m1",
						title: "report",
						parentItemId: "root",
						verificationCondition: `structure:${artifact}:${MARKERS}`,
					},
					{ itemId: "s1", title: "sibling", parentItemId: "root", verificationCondition: "Sibling accounted" },
				],
			})
			await context.call({
				operation: "select",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			await turn("SESSION-TWL-ARM-E", 1)
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(context.binding.coordinator.model().activeItemId).toBeNull()

			// The model issues the EXISTING valid selection intent immediately, inside
			// the grace — no host scheduling is involved.
			const explicit = await context.call({
				operation: "select",
				itemId: "s1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(explicit.disposition).toBe("committed")
			expect(context.binding.coordinator.model().activeItemId).toBe("s1")
			// Accounting follows the explicit choice on the very next ordinary turn.
			const next = await turn("SESSION-TWL-ARM-E", 2)
			expect(next.charged).toBe(true)
			expect(next.roundsUsed).toBe(1)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-E")
		}
	})
})

describe("W3 Arm G — legitimately ownerless states are never resumed", () => {
	it("blocked work is never continued, and a terminal ledger is never scheduled", async () => {
		const artifact = join(workspace, "armG.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\n", "utf8")
		const context = await attach("SESSION-TWL-ARM-G")
		try {
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				parentItemId: "root",
				items: [
					{
						itemId: "m1",
						title: "report",
						parentItemId: "root",
						verificationCondition: `structure:${artifact}:${MARKERS}`,
					},
					{
						itemId: "d1",
						title: "summary",
						parentItemId: "root",
						verificationCondition: "Summary reflects the report",
						dependencies: ["m1"],
					},
				],
			})
			// Block the only executable child explicitly.
			await context.call({
				operation: "report_blocker",
				itemId: "m1",
				blockers: ["waiting on the upstream contract"],
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			// The scheduling contract NEVER resumes blocked or dependency-blocked
			// work: the blocked child and its dependent are not candidates. (The
			// decomposed root container remains the contract's fallback candidate —
			// that is existing behaviour and is not broadened or narrowed here.)
			const blockedTarget = selectContinuationTarget(context.binding.coordinator.model())
			expect(blockedTarget).not.toBe("m1")
			expect(blockedTarget).not.toBe("d1")

			// ---- TERMINAL: a completed ledger has no owner to recover ----
			const terminal = await attach("SESSION-TWL-ARM-G-TERMINAL")
			try {
				const artifact2 = join(workspace, "armG-terminal.txt")
				writeFileSync(artifact2, REQUIRED_BODY, "utf8")
				await terminal.call({
					operation: "propose_breakdown",
					expectedRevision: terminal.binding.coordinator.engineeringRevisionValue(),
					parentItemId: "root",
					items: [
						{
							itemId: "m1",
							title: "report",
							parentItemId: "root",
							verificationCondition: `structure:${artifact2}:${MARKERS}`,
						},
					],
				})
				await terminal.call({
					operation: "select",
					itemId: "m1",
					expectedRevision: terminal.binding.coordinator.engineeringRevisionValue(),
				})
				await feedTaskWorkLedgerRuntimeRound("SESSION-TWL-ARM-G-TERMINAL", 1, "g-term-run")
				await terminal.call({
					operation: "request_verification",
					itemId: "m1",
					expectedRevision: terminal.binding.coordinator.engineeringRevisionValue(),
				})
				expect(itemOf(terminal.binding, "m1").state).toBe("verified")
				// The semantic parent is the last outstanding obligation.
				await terminal.call({
					operation: "select",
					itemId: "root",
					expectedRevision: terminal.binding.coordinator.engineeringRevisionValue(),
				})
				const attested = await terminal.call({
					operation: "attest_completion",
					itemId: "root",
					account: "The mandatory child verified and the report is accounted for.",
					evidenceRefs: [artifact2],
					expectedRevision: terminal.binding.coordinator.engineeringRevisionValue(),
				})
				expect(attested.disposition, JSON.stringify(attested)).toBe("committed")
				// The completion gate is the ONLY authority that may terminate the
				// ledger; a terminal disposition is not inferred from an attestation.
				expect(await taskWorkLedgerCompletionGate("SESSION-TWL-ARM-G-TERMINAL")).toBeUndefined()
				expect(terminal.binding.coordinator.model().status.kind).toBe("terminal")

				// Ordinary requests continue; scheduling must NOT resume a terminal ledger.
				for (const runId of ["g-term-1", "g-term-2"]) {
					for (let iteration = 1; iteration <= GRACE + 2; iteration += 1) {
						await feedTaskWorkLedgerRuntimeRound("SESSION-TWL-ARM-G-TERMINAL", iteration, runId)
					}
				}
				expect(terminal.binding.coordinator.model().activeItemId).toBeNull()
				expect(terminal.binding.coordinator.model().quantum.roundsUsed).toBe(0)
				expect(taskWorkLedgerActiveObjectiveInstruction("SESSION-TWL-ARM-G-TERMINAL")).toBeNull()
			} finally {
				disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-G-TERMINAL")
			}
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-G")
		}
	})
})

describe("W3 Arm F — repeated unsuccessful verification", () => {
	it("each distinct settlement boundary receives its own recovery opportunity", async () => {
		const artifact = join(workspace, "armF.txt")
		writeFileSync(artifact, "PHASE0-ENTRY\n", "utf8")
		const context = await attach("SESSION-TWL-ARM-F")
		try {
			await context.call({
				operation: "propose_breakdown",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				parentItemId: "root",
				items: [
					{
						itemId: "m1",
						title: "report",
						parentItemId: "root",
						verificationCondition: `structure:${artifact}:${MARKERS}`,
					},
					{ itemId: "s1", title: "sibling", parentItemId: "root", verificationCondition: "Sibling accounted" },
				],
			})
			// ---- cycle 1: one ordinary run, then an unsuccessful receipt ----
			await context.call({
				operation: "select",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			await turn("SESSION-TWL-ARM-F", 1, "cycle-1-run")
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(itemOf(context.binding, "m1").receipts.at(-1)?.verdict).toBe("unverified")

			let owned: string | null = null
			for (let iteration = 1; iteration <= GRACE + 1; iteration += 1) {
				owned = (await turn("SESSION-TWL-ARM-F", iteration, "cycle-1-recovery")).activeItemId
				if (owned !== null) break
			}
			expect(owned).not.toBeNull()

			// ---- cycle 2: the SAME item is failed again ----
			await context.call({
				operation: "request_verification",
				itemId: String(owned),
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(itemOf(context.binding, String(owned)).receipts.at(-1)?.verdict).toBe("unverified")
			expect(itemOf(context.binding, String(owned)).receipts).toHaveLength(2)
			expect(context.binding.coordinator.model().activeItemId).toBeNull()

			let ownedAgain: string | null = null
			for (let iteration = 1; iteration <= GRACE + 1; iteration += 1) {
				ownedAgain = (await turn("SESSION-TWL-ARM-F", iteration, "cycle-2-recovery")).activeItemId
				if (ownedAgain !== null) break
			}
			// The second settlement boundary got its OWN recovery opportunity.
			expect(ownedAgain).not.toBeNull()
			// No retry loop, no substituted receipt: two distinct durable facts.
			expect(itemOf(context.binding, String(owned)).receipts).toHaveLength(2)
			// No duplicate round charge for the recovery turn.
			expect(context.binding.coordinator.model().quantum.roundsUsed).toBe(1)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ARM-F")
		}
	})
})

describe("W5 — conservation beyond recovery", () => {
	it("an unsuccessful receipt is conserved, a genuine verified receipt is added, and the runtime completion gate still holds", async () => {
		const artifact = join(workspace, "phase0-final.txt")
		// Start genuinely incomplete: the required EXIT marker is absent.
		writeFileSync(artifact, "PHASE0-ENTRY\nfirst attempt\n", "utf8")

		const context = await attach("SESSION-TWL-W5")
		const sessionId = "SESSION-TWL-W5"
		try {
			await decompose(context, artifact)

			// ---- one owned round, then an unsuccessful verification ----
			await context.call({
				operation: "select",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			await turn(sessionId, 1, "w5-run-1")
			await context.call({
				operation: "checkpoint",
				itemId: "m1",
				checkpointId: "cp-w5-first",
				summary: "first attempt, exit marker missing",
				evidenceRefs: [artifact],
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(itemOf(context.binding, "m1").receipts.at(-1)?.verdict).toBe("unverified")
			const unsuccessfulReceiptId = itemOf(context.binding, "m1").receipts[0].receiptId
			expect(itemOf(context.binding, "m1").receipts).toHaveLength(1)

			// ---- recovery, then legitimate scoped engineering continues ----
			let owner: string | null = null
			for (let iteration = 1; iteration <= GRACE + 1; iteration += 1) {
				owner = (await turn(sessionId, iteration, "w5-run-2")).activeItemId
				if (owner !== null) break
			}
			expect(owner).toBe("m1")
			// Renewed charged-round accounting on the recovered quantum.
			const charged = await turn(sessionId, GRACE + 2, "w5-run-2")
			expect(charged.roundsUsed).toBeGreaterThan(0)

			// The missing marker is corrected through the existing engineering path.
			writeFileSync(artifact, REQUIRED_BODY, "utf8")
			await context.call({
				operation: "checkpoint",
				itemId: "m1",
				checkpointId: "cp-w5-second",
				summary: "second attempt, both markers present",
				evidenceRefs: [artifact],
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			await context.call({
				operation: "request_verification",
				itemId: "m1",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			const receipts = itemOf(context.binding, "m1").receipts
			expect(itemOf(context.binding, "m1").state).toBe("verified")
			// The ORIGINAL unsuccessful receipt is still present, and the success is a
			// distinct legitimate receipt — no substitution.
			expect(receipts).toHaveLength(2)
			expect(receipts[0].receiptId).toBe(unsuccessfulReceiptId)
			expect(receipts[0].verdict).toBe("unverified")
			expect(receipts[1].verdict).toBe("verified")
			expect(receipts[1].receiptId).not.toBe(receipts[0].receiptId)

			// ---- resolve the remaining eligible children ----
			for (const childId of ["s1", "d1"]) {
				await context.call({
					operation: "select",
					itemId: childId,
					expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				})
				if (childId === "d1") {
					// PREMATURE COMPLETION ATTEMPT: while d1 is still outstanding the
					// gate must HOLD.
					const held = await taskWorkLedgerCompletionGate(sessionId)
					expect(held).toBeDefined()
				}
				const attested = await context.call({
					operation: "attest_completion",
					itemId: childId,
					account: `${childId} is accounted for against the verified report.`,
					evidenceRefs: [artifact],
					expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
				})
				expect(attested.disposition).toBe("committed")
			}

			// ---- complete the parent through the REAL completion gate ----
			await context.call({
				operation: "select",
				itemId: "root",
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			const rootAttested = await context.call({
				operation: "attest_completion",
				itemId: "root",
				account: "Every mandatory child is dispositioned and the report is verified.",
				evidenceRefs: [artifact],
				expectedRevision: context.binding.coordinator.engineeringRevisionValue(),
			})
			expect(rootAttested.disposition).toBe("committed")
			expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
			expect(context.binding.coordinator.model().status.kind).toBe("terminal")

			// ---- runtime, committed ledger and durable snapshot agree ----
			expect(durableRevision(sessionId)).toBe(context.binding.coordinator.committedRevision())
			expect(durableRevision(sessionId)).toBe(context.binding.coordinator.model().revision)
			// A terminal ledger is never scheduled again.
			for (let iteration = 1; iteration <= GRACE + 2; iteration += 1) {
				await turn(sessionId, iteration, "w5-run-3")
			}
			expect(context.binding.coordinator.model().activeItemId).toBeNull()
			// No round identity was ever charged twice.
			const allRoundIds = context.binding.coordinator.model().items.flatMap((item) => item.chargedRoundIds)
			expect(new Set(allRoundIds).size).toBe(allRoundIds.length)
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})
