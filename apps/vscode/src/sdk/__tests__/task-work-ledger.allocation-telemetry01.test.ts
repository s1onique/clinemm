/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — W2 executable RED.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   consumeTaskWorkLedgerSchedulingNotice()  -> the PRODUCTION notice seam
 *   SidecarTWLSnapshotStore                  -> the PROVEN durable persistence
 *   projectTerminalTelemetry()               -> the PRODUCTION canonical projection
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real `task_work_ledger` tool, or deliberately omitted. No fixture imposes
 * a scheduling boundary: every boundary in this file is produced by the kernel.
 *
 * This file is the ACT's RED. The R-witnesses below demonstrate the CURRENT
 * state of the telemetry surface — the gap the ACT exists to close — through
 * the production seams.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerRuntimeObservations,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Make committed allocation boundaries and renewal behavior observable"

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
	root = mkdtempSync(join(tmpdir(), "twl-allocation-telemetry-"))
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
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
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

async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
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
// R1 — the expiry itself: eight charged rounds, ZERO recorded yields
// ---------------------------------------------------------------------------

describe("R1 — a committed expiry is now observable exactly once", () => {
	it("expires an allocation on the eighth charged round and counts the expiry without touching the yield counter", async () => {
		const sessionId = "SESSION-R1-EXPIRY"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })

		const dispositions = []
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
			dispositions.push(await chargeRound(sessionId, round))
		}
		const boundary = dispositions[QUANTUM_ROUNDS - 1]
		expect(boundary?.charged).toBe(true)
		expect(boundary?.effect?.kind).toBe("yield_to_parent")
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// The EXPLICIT yield counter is untouched: exhaustion is not a yield.
		expect(itemOf(attached, "root").yieldCount).toBe(0)
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.yields).toBe(0)

		// THE EXPIRY IS COUNTED — exactly once, in its own namespace. The
		// quantum is post-reset (0/8) and still cannot reconstruct the
		// boundary; the counter can.
		const snapshot = attached.binding.coordinator.model()
		expect(snapshot.quantum.roundsUsed).toBe(0)
		expect(telemetry.allocation.expiries).toBe(1)
		expect(telemetry.allocation.renewals).toBe(0)
		expect(telemetry.allocation.coverage).toBe("tracked")
		// The EXPLICIT yield counter and the expiry counter are separate
		// namespaces: 0 yields no longer means 0 boundaries.
		expect(telemetry.yields).toBe(0)
		expect(telemetry.allocation.expiries).toBe(1)

		// The DURABLE sidecar carries the counter: the measurement survives
		// the process, because it is committed ledger state.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		expect(durable?.activeItemId).toBeNull()
		expect(durable?.quantum.roundsUsed).toBe(0)
		expect(durable?.allocationTracking).toBe(true)
		expect(durable?.items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)
		expect(durable?.items.find((item) => item.itemId === "root")?.yieldCount).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// R2 — a same-item renewal is indistinguishable from an unrelated allocation
// ---------------------------------------------------------------------------

describe("R2 — a legal same-item renewal is now distinguishable from an unrelated allocation", () => {
	it("counts the renewal only for the renewed item", async () => {
		// Both sessions are built IDENTICALLY (root + two obligations) so the
		// only difference is WHICH obligation is taken after the expiry.
		const breakdownItems = [
			{ itemId: "a", title: "first obligation", verificationCondition: "Set A recorded" },
			{ itemId: "b", title: "second obligation", verificationCondition: "Set B recorded" },
		]

		const renewedId = "SESSION-R2-RENEWED"
		const renewed = await attach(renewedId)
		const renewedBreakdown = await renewed.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(renewed),
			items: breakdownItems,
		})
		expect(renewedBreakdown.disposition).toBe("committed")
		await renewed.call({ operation: "select", itemId: "a", expectedRevision: await modelToken(renewed) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(renewedId, round)
		// The MODEL re-selects the SAME obligation: a legal renewal.
		const reselect = await renewed.call({
			operation: "select",
			itemId: "a",
			expectedRevision: await modelToken(renewed),
		})
		expect(reselect.disposition).toBe("committed")

		const unrelatedId = "SESSION-R2-UNRELATED"
		const unrelated = await attach(unrelatedId)
		const unrelatedBreakdown = await unrelated.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(unrelated),
			items: breakdownItems,
		})
		expect(unrelatedBreakdown.disposition).toBe("committed")
		await unrelated.call({ operation: "select", itemId: "a", expectedRevision: await modelToken(unrelated) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(unrelatedId, round)
		// A DIFFERENT obligation is selected: an ordinary allocation.
		const switchTo = await unrelated.call({
			operation: "select",
			itemId: "b",
			expectedRevision: await modelToken(unrelated),
		})
		expect(switchTo.disposition).toBe("committed")

		// THE RENEWAL IS NOW DISTINGUISHABLE. Every field that existed
		// before is IDENTICAL between the two sessions — the sessions are
		// built identically and only the post-expiry allocation differs —
		// so the renewal counter is the ONLY thing that separates them.
		const renewedTelemetry = projectTerminalTelemetry(renewed.binding.coordinator.model())
		const unrelatedTelemetry = projectTerminalTelemetry(unrelated.binding.coordinator.model())
		expect(renewedTelemetry.yields).toBe(unrelatedTelemetry.yields)
		expect(renewedTelemetry.chargedRounds.total).toBe(unrelatedTelemetry.chargedRounds.total)
		expect(renewedTelemetry.obligations.total).toBe(unrelatedTelemetry.obligations.total)
		expect(renewedTelemetry.roundDistribution).toEqual(unrelatedTelemetry.roundDistribution)
		// The renewed item carries the renewal; the unrelated allocation does
		// not, even though it is structurally the same kind of event.
		expect(renewedTelemetry.allocation.expiries).toBe(1)
		expect(renewedTelemetry.allocation.renewals).toBe(1)
		expect(unrelatedTelemetry.allocation.expiries).toBe(1)
		expect(unrelatedTelemetry.allocation.renewals).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// R3 — ownerless runtime rounds are observed but not reported
// ---------------------------------------------------------------------------

describe("R3 — an ownerless runtime round is observed at the round-feed boundary", () => {
	it("refuses the charge with no_active_item and reports the ownerless round as a runtime observation", async () => {
		const sessionId = "SESSION-R3-OWNERLESS"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// The round that follows the boundary is executed but charged to
		// nobody: an OWNERLESS runtime round.
		const ownerless = await chargeRound(sessionId, QUANTUM_ROUNDS + 1)
		expect(ownerless?.charged).toBe(false)
		expect(ownerless?.reason).toBe("no_active_item")

		// THE OWNERLESS ROUND IS NOW SURFACED — as a RUNTIME observation, in
		// its own namespace. It is deliberately NOT canonical ledger state:
		// nothing is committed for an ownerless round, so it must never
		// appear as a counter on the committed snapshot, nor inside the
		// canonical `counts`.
		const snapshot = attached.binding.coordinator.model() as unknown as Record<string, unknown>
		expect(snapshot.ownerlessRounds).toBeUndefined()
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.allocation.expiries).toBe(1)
		// The runtime observation lives with the HOST, not with the ledger.
		const observations = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(observations?.ownerlessRounds).toBe(1)
		// ...and it is published in its own field of the terminal telemetry
		// report, never folded into the canonical counts.
		const report = resolveTerminalTelemetryReportForSession(sessionId)
		expect(report?.runtimeObservations?.ownerlessRounds).toBe(1)
		expect(report?.counts).not.toHaveProperty("ownerlessRounds")
		expect(report?.allocation?.expiries).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// G — the smallest sufficient telemetry contract (RED: these FAIL today)
// ---------------------------------------------------------------------------

describe("G — the required telemetry contract", () => {
	it("exposes the committed expiry count, the same-item renewal count, and honest historical coverage", async () => {
		const sessionId = "SESSION-G-CONTRACT"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)

		// G1: the committed expiry is counted exactly once.
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model()) as unknown as Record<string, unknown>
		const allocation = telemetry.allocation as { expiries: number; renewals: number; coverage: string } | undefined
		expect(allocation).toBeDefined()
		expect(allocation?.expiries).toBe(1)
		expect(allocation?.renewals).toBe(0)
		expect(allocation?.coverage).toBe("tracked")

		// G2: a same-item renewal is counted, and is DISTINGUISHABLE from an
		// unrelated allocation.
		const reselect = await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: await modelToken(attached),
		})
		expect(reselect.disposition).toBe("committed")
		const afterRenewal = projectTerminalTelemetry(attached.binding.coordinator.model()) as unknown as Record<string, unknown>
		const renewedAllocation = afterRenewal.allocation as { expiries: number; renewals: number; coverage: string } | undefined
		expect(renewedAllocation?.renewals).toBe(1)
		expect(renewedAllocation?.expiries).toBe(1)
	})
})
