/**
 * ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01 — W3 executable discrimination.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   consumeTaskWorkLedgerSchedulingNotice()  -> the PRODUCTION notice seam
 *   SidecarTWLSnapshotStore                  -> the PROVEN durable persistence
 *   projectTerminalTelemetry() / deriveTwlProgress() -> the PRODUCTION projections
 *
 * The ONLY substituted boundary is the MODEL: the model's decisions are issued
 * through the real `task_work_ledger` tool (or omitted, deliberately), never
 * through a stubbed scheduler. No fixture imposes a scheduling boundary: every
 * boundary in this file is produced by the kernel.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 *
 * Each `it` is one witness of the ACT's T1..T8 and states the actual
 * assertion, so the observed contract — not an expectation — is what this
 * suite pins.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { deriveTwlProgress } from "../task-work-ledger/progress-projection"
import {
	attachTaskWorkLedgerForStartedSession,
	consumeTaskWorkLedgerSchedulingNotice,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	openTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Determine whether the TWL quantum governs runtime execution at quantum boundaries"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-quantum-recon-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	/** Issue a REAL model proposal through the production model surface. */
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string, completionCondition: string | null = null): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		tool,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function modelToken(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

function itemOf(attached: Attached, itemId: string) {
	const item = attached.binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
	if (!item) throw new Error(`no item ${itemId}`)
	return item
}

/** Charge ONE real runtime round through the production round-feed seam. */
async function chargeRound(sessionId: string, iteration: number) {
	return await feedTaskWorkLedgerRuntimeRound(sessionId, iteration)
}

// ---------------------------------------------------------------------------
// T1 — explicit voluntary yield
// ---------------------------------------------------------------------------

describe("T1 — explicit voluntary yield", () => {
	it("increments exactly item.yieldCount, clears ownership and resets the quantum; it is NOT reachable as a model operation", async () => {
		const sessionId = "SESSION-T1-EXPLICIT-YIELD"
		const attached = await attach(sessionId)

		const selected = await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		expect(selected.disposition).toBe("committed")
		await chargeRound(sessionId, 1)
		await chargeRound(sessionId, 2)

		// The MODEL surface exposes NO explicit yield operation: the operations
		// are inspect / propose_breakdown / select / checkpoint / report_blocker /
		// request_verification / attest_completion. A voluntary yield is
		// therefore reachable only through the composed item HANDOFF, which the
		// tool performs internally as `yield_quantum` + `select`.
		const rejected = await attached.call({
			operation: "yield_quantum",
			itemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		expect(rejected.ok).not.toBe(true)

		// The production handoff IS the model-reachable voluntary yield.
		const breakdown = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
			items: [
				{ itemId: "a", title: "first obligation", verificationCondition: "Set A recorded" },
				{ itemId: "b", title: "second obligation", verificationCondition: "Set B recorded" },
			],
		})
		expect(breakdown.disposition).toBe("committed")
		await attached.call({ operation: "select", itemId: "a", expectedRevision: modelToken(breakdown) })
		const before = itemOf(attached, "a")
		expect(before.yieldCount).toBe(0)
		expect(before.state).toBe("in_progress")

		const handoff = await attached.call({
			operation: "select",
			itemId: "b",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		expect(handoff.disposition).toBe("committed")
		const steps = handoff.steps as Array<{ operation: string; itemId: string }>
		expect(steps.map((step) => step.operation)).toEqual(["yield_quantum", "select"])

		// THE COUNTER: `yieldCount` on the yielded item, and nothing else.
		const after = itemOf(attached, "a")
		expect(after.yieldCount).toBe(1)
		expect(itemOf(attached, "b").yieldCount).toBe(0)
		expect(attached.binding.coordinator.model().activeItemId).toBe("b")
		// The quantum is reset by the yield, and the item returns as UNFINISHED.
		expect(attached.binding.coordinator.model().quantum.roundsUsed).toBe(0)
		expect(after.state).toBe("in_progress")
		expect(after.chargedRoundIds.length).toBe(0)
		// The durable sidecar agrees.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		expect(durable?.items.find((item) => item.itemId === "a")?.yieldCount).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// T2 — quantum exhaustion
// ---------------------------------------------------------------------------

describe("T2 — quantum exhaustion", () => {
	it("the eighth charged round commits the boundary; the next round is NOT charged and requires a scheduling decision", () => {
		const sessionId = "SESSION-T2-EXHAUSTION"
		return (async () => {
			const attached = await attach(sessionId)
			await attached.call({
				operation: "select",
				itemId: "root",
				expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
			})

			const dispositions = []
			for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
				dispositions.push(await chargeRound(sessionId, round))
			}
			expect(dispositions.slice(0, QUANTUM_ROUNDS - 1).every((entry) => entry?.charged)).toBe(true)

			// The FINAL AUTHORIZED ROUND is the eighth: it is charged AND it is
			// the boundary (the kernel resets the quantum in the same transition).
			const boundary = dispositions[QUANTUM_ROUNDS - 1]
			expect(boundary?.charged).toBe(true)
			expect(boundary?.effect?.kind).toBe("yield_to_parent")
			const model = attached.binding.coordinator.model()
			expect(model.activeItemId).toBeNull()
			expect(model.quantum.roundsUsed).toBe(0)
			expect(model.quantum.roundLimit).toBe(QUANTUM_ROUNDS)
			expect(itemOf(attached, "root").state).toBe("in_progress")
			// EXHAUSTION IS NOT A YIELD: the recorded-yield counter is untouched.
			expect(itemOf(attached, "root").yieldCount).toBe(0)

			// THE FIRST SUBSEQUENT EXECUTION ATTEMPT: not charged, because no
			// item owns the quantum. The runtime is not stopped, but the round is
			// not accounted to anybody.
			const after = await chargeRound(sessionId, QUANTUM_ROUNDS + 1)
			expect(after?.charged).toBe(false)
			expect(after?.reason).toBe("no_active_item")
			expect(attached.binding.coordinator.model().activeItemId).toBeNull()
			// The scheduler's decision is REQUIRED, not manufactured by the fixture.
			const notice = await consumeTaskWorkLedgerSchedulingNotice(sessionId)
			expect(notice).toContain("expired")
			expect(notice).toContain("UNFINISHED")
		})()
	})
})

// ---------------------------------------------------------------------------
// T3 — non-cooperative model
// ---------------------------------------------------------------------------

describe("T3 — non-cooperative model keeps requesting executable work", () => {
	it("twenty-four runtime rounds: the quantum bounds each allocation, and the production continuation gate re-authorizes the next allocation", async () => {
		const sessionId = "SESSION-T3-NON-COOPERATIVE"
		const attached = await attach(sessionId)
		await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})

		const charged: number[] = []
		const uncharged: number[] = []
		for (let round = 1; round <= 24; round += 1) {
			const disposition = await chargeRound(sessionId, round)
			if (disposition?.charged) charged.push(round)
			else uncharged.push(round)
		}

		// The production continuation gate (bounded grace, then host-owned
		// `select_item`) re-establishes ownership, so a non-cooperative model
		// still gets a fresh, legally authorized allocation — and the quantum
		// bounds EVERY allocation.
		expect(charged.length).toBeGreaterThanOrEqual(16)
		expect(charged.length).toBeLessThanOrEqual(QUANTUM_ROUNDS * 3)
		// The FIRST allocation was bounded exactly at the limit.
		expect(charged.filter((round) => round <= QUANTUM_ROUNDS)).toHaveLength(QUANTUM_ROUNDS)
		// Between allocations the rounds are NOT charged to anybody: the
		// boundary is real.
		expect(uncharged.length).toBeGreaterThan(0)
		// No round identity is charged twice.
		const ids = itemOf(attached, "root").chargedRoundIds
		expect(new Set(ids).size).toBe(ids.length)
		// The item is still OUTSTANDING and was never settled by expiry.
		expect(itemOf(attached, "root").state).toBe("in_progress")
		expect(itemOf(attached, "root").yieldCount).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// T4 — same-item reselection
// ---------------------------------------------------------------------------

describe("T4 — same-item reselection after exhaustion", () => {
	it("is a legal renewal that is causally distinguishable from unauthorized continuation", async () => {
		const sessionId = "SESSION-T4-SAME-ITEM"
		const attached = await attach(sessionId)
		await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
		const revisionAtBoundary = attached.binding.coordinator.model().revision
		const roundsAtBoundary = itemOf(attached, "root").chargedRoundIds.length

		// The MODEL re-selects the SAME obligation: legal, and it commits.
		const reselected = await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		expect(reselected.disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe("root")

		// CAUSAL DISTINGUISHABILITY: the previous allocation's round identities
		// stay exactly where they were, the revision advanced, and the quantum
		// restarted from zero.
		const item = itemOf(attached, "root")
		expect(item.chargedRoundIds.length).toBe(roundsAtBoundary)
		expect(attached.binding.coordinator.model().revision).toBeGreaterThan(revisionAtBoundary)
		expect(attached.binding.coordinator.model().quantum.roundsUsed).toBe(0)

		// The renewed allocation charges NEW identities and is bounded again.
		const charged = await chargeRound(sessionId, QUANTUM_ROUNDS + 1)
		expect(charged?.charged).toBe(true)
		expect(itemOf(attached, "root").chargedRoundIds.length).toBe(roundsAtBoundary + 1)
	})
})

// ---------------------------------------------------------------------------
// T5 — alternative runnable obligation
// ---------------------------------------------------------------------------

describe("T5 — an alternative runnable obligation is available", () => {
	it("the scheduling policy PERMITS switching and does not require round-robin fairness", async () => {
		const sessionId = "SESSION-T5-ALTERNATIVE"
		const attached = await attach(sessionId)
		const breakdown = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
			items: [
				{ itemId: "a", title: "first obligation", verificationCondition: "Set A recorded" },
				{ itemId: "b", title: "second obligation", verificationCondition: "Set B recorded" },
			],
		})
		expect(breakdown.disposition).toBe("committed")
		await attached.call({ operation: "select", itemId: "a", expectedRevision: modelToken(breakdown) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// The model may take the OTHER obligation directly: an ordinary
		// selection, not a forced handoff, because nobody owns the quantum.
		const switched = await attached.call({
			operation: "select",
			itemId: "b",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		expect(switched.disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe("b")
		// No fairness rule: the model may also take "a" again.
		const back = await attached.call({
			operation: "select",
			itemId: "a",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		expect(back.disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe("a")
	})
})

// ---------------------------------------------------------------------------
// T6 — early settlement
// ---------------------------------------------------------------------------

describe("T6 — the obligation is settled before exhaustion", () => {
	it("the settlement is legal, and yield accounting reflects its actual semantics (no yield is recorded)", async () => {
		const sessionId = "SESSION-T6-EARLY-SETTLEMENT"
		// The obligation is discharged by a REAL host observation of a real
		// artifact, so the settlement travels the host-verification path.
		const artifact = join(workspace, "settlement.md")
		writeFileSync(artifact, "# Settlement\n\nThe obligation was discharged.\n", "utf8")
		const attached = await attach(sessionId, `exists:${artifact}`)
		await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		for (let round = 1; round <= 3; round += 1) await chargeRound(sessionId, round)

		// The model settles the obligation through the authorized mechanism.
		const settled = await attached.call({
			operation: "request_verification",
			itemId: "root",
			expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
		})
		expect(settled.ok).toBe(true)
		expect(itemOf(attached, "root").state).toBe("verified")
		// NO yield was recorded: a settlement is not a yield.
		expect(itemOf(attached, "root").yieldCount).toBe(0)
		// The quantum was NOT reset by the settlement.
		expect(attached.binding.coordinator.model().quantum.roundsUsed).toBe(3)
	})

	// ---------------------------------------------------------------------------
	// T7 — persistence and restoration
	// ---------------------------------------------------------------------------

	describe("T7 — persistence and restoration across a quantum boundary", () => {
		it("preserves round identities and accounting, and cannot silently grant an unauthorized allocation", async () => {
			const sessionId = "SESSION-T7-RESTORE"
			const attached = await attach(sessionId)
			await attached.call({
				operation: "select",
				itemId: "root",
				expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
			})
			for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
			expect(attached.binding.coordinator.model().activeItemId).toBeNull()
			const durableBefore = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
			expect(durableBefore?.activeItemId).toBeNull()
			expect(durableBefore?.quantum.roundsUsed).toBe(0)

			// Reopen the SAME durable sidecar through the production open seam.
			disposeTaskWorkLedgerBinding(sessionId)
			const reopened = await openTaskWorkLedgerBinding({
				sessionId,
				taskId: sessionId,
				objective: OBJECTIVE,
				completionCondition: null,
				sessionsDir,
				workspaceRoots: [workspace],
			})
			expect(reopened).not.toBeNull()
			expect(reopened?.restored).toBe(true)
			const restored = reopened?.coordinator.model()
			expect(restored?.activeItemId).toBeNull()
			expect(restored?.quantum.roundsUsed).toBe(0)
			expect(restored?.quantum.roundLimit).toBe(QUANTUM_ROUNDS)
			// The round identities survived the boundary.
			expect(restored?.items.find((item) => item.itemId === "root")?.chargedRoundIds.length).toBe(QUANTUM_ROUNDS)

			// RESTORATION CANNOT GRANT AN UNAUTHORIZED ALLOCATION: the first round
			// after the restore is still refused for want of an owner.
			const afterRestore = await feedTaskWorkLedgerRuntimeRound(sessionId, 1)
			expect(afterRestore?.charged).toBe(false)
			expect(afterRestore?.reason).toBe("no_active_item")
		})
	})

	// ---------------------------------------------------------------------------
	// T8 — projection parity
	// ---------------------------------------------------------------------------

	describe("T8 — canonical accounting reconciles with the exported projections", () => {
		it("the exported yield counter equals the canonical sum, and the quantum projection is the post-reset value", async () => {
			const sessionId = "SESSION-T8-PROJECTION"
			const attached = await attach(sessionId)
			const breakdown = await attached.call({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: modelToken(await attached.call({ operation: "inspect" })),
				items: [
					{ itemId: "a", title: "first obligation", verificationCondition: "Set A recorded" },
					{ itemId: "b", title: "second obligation", verificationCondition: "Set B recorded" },
				],
			})
			await attached.call({ operation: "select", itemId: "a", expectedRevision: modelToken(breakdown) })
			for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)

			const snapshot = attached.binding.coordinator.model()
			const canonicalYields = snapshot.items.reduce((total, item) => total + item.yieldCount, 0)
			const telemetry = projectTerminalTelemetry(snapshot)
			// COUNTER CONSERVATION: the exported counter is the canonical sum.
			expect(telemetry.yields).toBe(canonicalYields)
			// The exported ROUND counter is the canonical charged-round total.
			expect(telemetry.chargedRounds.total).toBe(
				snapshot.items.reduce((total, item) => total + item.chargedRoundIds.length, 0),
			)
			// The exhaustion happened and is NOT represented in the yield counter.
			expect(telemetry.yields).toBe(0)
			expect(snapshot.quantum.roundsUsed).toBe(0)

			// The task-header progress projection carries the same quantum.
			const progress = deriveTwlProgress(attached.binding.projection())
			expect(progress.quantum.roundsUsed).toEqual({ status: "known", value: 0 })
			expect(progress.quantum.roundLimit).toEqual({ status: "known", value: QUANTUM_ROUNDS })
		})
	})
})
