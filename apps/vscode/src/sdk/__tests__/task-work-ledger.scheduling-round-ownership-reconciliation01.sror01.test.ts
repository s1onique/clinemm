/**
 * ACT-CLINEMM-SCHEDULING-ROUND-OWNERSHIP-RECONCILIATION-01 (SROR-01) — W3.
 *
 * THE EXECUTABLE OWNERSHIP/CARDINALITY DISCRIMINATOR.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *                                              (the canonical `turn-started`
 *                                              subscription calls exactly this)
 *   recordTaskWorkLedgerRound()              -> the PRODUCTION direct observation
 *                                              seam (owner/identity validation)
 *   createTaskWorkLedgerTool()               -> the ONE model-facing tool
 *   getTaskWorkLedgerRuntimeObservations()   -> the PRODUCTION runtime-observation
 *                                              projection
 *   projectTerminalTelemetry()               -> the PRODUCTION export projection
 *
 * Nothing here invents a scheduler, and nothing here assigns an owner: every
 * owner asserted below is the owner the Elm kernel committed. The ledger's
 * committed `chargedRoundIds` per item IS the authoritative charge ownership,
 * and the export is derived from exactly that.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE inference).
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
	recordTaskWorkLedgerRound,
} from "../task-work-ledger/session-host"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8
const OBJECTIVE = "Reconcile scheduling-round charge ownership with its authoritative source"

const BREAKDOWN_ITEMS = [
	{ itemId: "a", title: "first obligation", verificationCondition: "Set A recorded" },
	{ itemId: "b", title: "second obligation", verificationCondition: "Set B recorded" },
]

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
	root = mkdtempSync(join(tmpdir(), "twl-sror01-"))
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
	if (!binding) throw new Error("discriminator requires an attached TWL binding")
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

function chargedIdsOf(attached: Attached, itemId: string): readonly string[] {
	return itemOf(attached, itemId).chargedRoundIds
}

/** Every COMMITTED charge identity in the ledger, with its committed owner. */
function committedCharges(attached: Attached): Array<{ roundId: string; owner: string }> {
	const charges: Array<{ roundId: string; owner: string }> = []
	for (const item of attached.binding.coordinator.model().items) {
		for (const roundId of item.chargedRoundIds) charges.push({ roundId, owner: item.itemId })
	}
	return charges
}

/** Charge ONE real runtime round through the production round-feed seam. */
async function chargeRound(sessionId: string, iteration: number, runId?: string) {
	return await feedTaskWorkLedgerRuntimeRound(sessionId, iteration, runId)
}

async function select(attached: Attached, itemId: string) {
	return await attached.call({ operation: "select", itemId, expectedRevision: await modelToken(attached) })
}

async function breakdown(attached: Attached) {
	return await attached.call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await modelToken(attached),
		items: BREAKDOWN_ITEMS,
	})
}

// ---------------------------------------------------------------------------
// ARM-A — stable ownership (POSITIVE CONTROL)
// ---------------------------------------------------------------------------

describe("ARM-A — a chargeable round commits to the committed allocation owner", () => {
	it("charges the owning item exactly once, marks no other item, and exports that ownership", async () => {
		const sessionId = "SESSION-SROR01-ARM-A"
		const attached = await attach(sessionId)
		expect((await select(attached, "root")).disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe("root")

		const disposition = await chargeRound(sessionId, 1)

		// 1. The charge COMMITTED and advanced the quantum.
		expect(disposition?.charged).toBe(true)
		expect(disposition?.quantumAdvanced).toBe(true)
		// 2. The allocation owner is established and unchanged.
		expect(attached.binding.coordinator.model().activeItemId).toBe("root")
		// 3. The committed charge carries the owning item's identity. The
		//    identity is the runtime's OWN round identity, scoped to this
		//    session and this turn — not a host counter.
		const rootCharges = chargedIdsOf(attached, "root")
		expect(rootCharges).toHaveLength(1)
		expect(rootCharges[0]?.startsWith(`${sessionId}:`)).toBe(true)
		expect(rootCharges[0]?.endsWith(":turn:1")).toBe(true)
		// 4. No OTHER item was marked: ownership did not leak.
		expect(committedCharges(attached)).toEqual([{ roundId: rootCharges[0], owner: "root" }])
		// 5. The committed counter delta is exactly one charged round.
		expect(attached.binding.coordinator.model().quantum.roundsUsed).toBe(1)

		// 6. The EXPORT describes those facts truthfully.
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.chargedRounds.total).toBe(1)
		expect(telemetry.chargedRounds.root).toBe(1)
		expect(telemetry.chargedRounds.nonRoot).toBe(0)
		const rootEntry = telemetry.allocationBreakdown.items.find((entry) => entry.itemId === "root")
		expect(rootEntry?.chargedRounds).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// ARM-B — ownership change while chargeable work is outstanding
// ---------------------------------------------------------------------------

describe("ARM-B — a legal ownership handoff cannot migrate an outstanding charge", () => {
	it("yields the incumbent, selects the successor, and keeps each charge with its own allocation", async () => {
		const sessionId = "SESSION-SROR01-ARM-B"
		const attached = await attach(sessionId)
		expect((await breakdown(attached)).disposition).toBe("committed")
		expect((await select(attached, "a")).disposition).toBe("committed")

		// A is the allocation owner and has ALREADY been charged a round.
		expect((await chargeRound(sessionId, 1))?.charged).toBe(true)
		const chargeUnderA = chargedIdsOf(attached, "a")
		expect(chargeUnderA).toHaveLength(1)

		// THE LEGAL OWNERSHIP CHANGE. The production `select` is a HANDOFF: it
		// is expressed with the EXISTING transitions (`yield_quantum` on the
		// incumbent, then `select_item` on the successor), so single active
		// ownership is preserved throughout — no second active item ever
		// exists and no charge is rewritten.
		const handoff = await select(attached, "b")
		expect(handoff.disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe("b")

		// The HANDOFF is an explicit YIELD, not an expiry: the incumbent was
		// returned to its parent as unfinished work.
		expect(itemOf(attached, "a").yieldCount).toBe(1)
		expect(itemOf(attached, "a").expiryCount).toBe(0)

		// The already-committed charge STAYS with the allocation that executed
		// it, and the successor carries nothing.
		expect(chargedIdsOf(attached, "a")).toEqual(chargeUnderA)
		expect(chargedIdsOf(attached, "b")).toHaveLength(0)

		// THE DISCRIMINATOR: a charge request captured under allocation A and
		// delivered AFTER ownership moved to B is REFUSED — it is never
		// attributed to B merely because B is the current active item.
		const lateForA = await recordTaskWorkLedgerRound(sessionId, { roundId: "sror01-orphan-a", itemId: "a" })
		expect(lateForA?.charged).toBe(false)
		expect(String(lateForA?.reason)).toContain("quantum_owner_mismatch")
		expect(chargedIdsOf(attached, "a")).toEqual(chargeUnderA)
		expect(chargedIdsOf(attached, "b")).toHaveLength(0)
		expect(attached.binding.coordinator.model().activeItemId).toBe("b")

		// A subsequent ordinary round charges the CURRENT allocation owner.
		expect((await chargeRound(sessionId, 2))?.charged).toBe(true)
		expect(chargedIdsOf(attached, "a")).toHaveLength(1)
		expect(chargedIdsOf(attached, "b")).toHaveLength(1)

		// Exact conservation over the two obligations.
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.chargedRounds.total).toBe(2)
		expect(telemetry.allocationBreakdown.items.find((entry) => entry.itemId === "a")?.chargedRounds).toBe(1)
		expect(telemetry.allocationBreakdown.items.find((entry) => entry.itemId === "b")?.chargedRounds).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// ARM-C — quantum expiry and SAME-ITEM renewal
// ---------------------------------------------------------------------------

describe("ARM-C — an allocation boundary adds no duplicate and loses no charge", () => {
	it("expires, renews the SAME item, and conserves charge cardinality across the boundary", async () => {
		const sessionId = "SESSION-SROR01-ARM-C"
		const attached = await attach(sessionId)
		expect((await breakdown(attached)).disposition).toBe("committed")
		expect((await select(attached, "a")).disposition).toBe("committed")

		const dispositions = []
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
			dispositions.push(await chargeRound(sessionId, round, "run-1"))
		}

		// The allocation boundary is the EIGHTH charge — and it is a boundary,
		// not a verdict.
		const boundary = dispositions[QUANTUM_ROUNDS - 1]
		expect(boundary?.charged).toBe(true)
		expect(boundary?.effect?.kind).toBe("yield_to_parent")
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// PRIOR allocation identity: all eight charges are A's, uniquely.
		const chargedBeforeRenewal = chargedIdsOf(attached, "a")
		expect(chargedBeforeRenewal).toHaveLength(QUANTUM_ROUNDS)
		expect(new Set(chargedBeforeRenewal).size).toBe(QUANTUM_ROUNDS)
		expect(itemOf(attached, "a").expiryCount).toBe(1)
		expect(itemOf(attached, "a").yieldCount).toBe(0)

		// The renewal transition: the SAME item takes the quantum again.
		expect((await select(attached, "a")).disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe("a")
		expect(itemOf(attached, "a").renewalCount).toBe(1)
		// The renewal itself charged NOTHING and lost NOTHING.
		expect(chargedIdsOf(attached, "a")).toEqual(chargedBeforeRenewal)

		// The first round of the renewed allocation charges A once more.
		expect((await chargeRound(sessionId, QUANTUM_ROUNDS + 1, "run-2"))?.charged).toBe(true)
		const chargedAfterRenewal = chargedIdsOf(attached, "a")
		expect(chargedAfterRenewal).toHaveLength(QUANTUM_ROUNDS + 1)
		expect(new Set(chargedAfterRenewal).size).toBe(QUANTUM_ROUNDS + 1)

		// EXACT conservation: allocation-boundary cardinality (1 expiry,
		// 1 renewal) is NOT charge cardinality (9 rounds).
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.chargedRounds.total).toBe(QUANTUM_ROUNDS + 1)
		expect(telemetry.allocation.expiries).toBe(1)
		expect(telemetry.allocation.renewals).toBe(1)
		// No other obligation was ever charged.
		expect(committedCharges(attached).every((charge) => charge.owner === "a")).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// ARM-E — a NON-CHARGEABLE observation (no allocation owner)
// ---------------------------------------------------------------------------

describe("ARM-E — an ownerless round is observed, not charged, and commits nothing", () => {
	it("refuses the charge with no_active_item and records only a host runtime observation", async () => {
		const sessionId = "SESSION-SROR01-ARM-E"
		const attached = await attach(sessionId)
		expect((await select(attached, "root")).disposition).toBe("committed")
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round, "run-1")
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		const committedBefore = committedCharges(attached)
		const ownerless = await chargeRound(sessionId, QUANTUM_ROUNDS + 1, "run-1")

		// The round executed with NO allocation owner, so it is NOT chargeable.
		expect(ownerless?.charged).toBe(false)
		expect(ownerless?.reason).toBe("no_active_item")
		// Nothing was committed: no item gained an identity, no counter moved.
		expect(committedCharges(attached)).toEqual(committedBefore)
		expect(attached.binding.coordinator.model().quantum.roundsUsed).toBe(0)

		// The observation is REPORTED — but in its OWN host-local namespace,
		// explicitly scoped to the binding lifetime and never as ledger state.
		const runtime = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(runtime?.ownerlessRounds).toBe(1)
		expect(runtime?.ownerlessRoundObservations).toBe(1)
		expect(runtime?.window).toBe("binding_lifetime")
		// The committed snapshot carries no ownerless-round counter at all.
		expect(Object.keys(attached.binding.coordinator.model())).not.toContain("ownerlessRounds")

		// The export therefore reports the CANONICAL total only.
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.chargedRounds.total).toBe(QUANTUM_ROUNDS)
	})
})

// ---------------------------------------------------------------------------
// ARM-F — duplicate / stale / foreign accounting input
// ---------------------------------------------------------------------------

describe("ARM-F — duplicated, foreign and stale charge inputs are refused or idempotent", () => {
	it("replays one identity without double-charging and refuses a foreign or stale owner", async () => {
		const sessionId = "SESSION-SROR01-ARM-F"
		const attached = await attach(sessionId)
		expect((await breakdown(attached)).disposition).toBe("committed")
		expect((await select(attached, "a")).disposition).toBe("committed")
		expect((await chargeRound(sessionId, 1, "run-1"))?.charged).toBe(true)
		const afterFirstCharge = chargedIdsOf(attached, "a")
		expect(afterFirstCharge).toHaveLength(1)

		// (1) REPLAY of the SAME identity: accepted, idempotent, NOT new quantum.
		const replay = await chargeRound(sessionId, 1, "run-1")
		expect(replay?.charged).toBe(true)
		expect(replay?.quantumAdvanced).toBe(false)
		expect(chargedIdsOf(attached, "a")).toEqual(afterFirstCharge)

		// (2) A FOREIGN owner identity delivered directly: refused, and no
		//     item is charged under it.
		const foreign = await recordTaskWorkLedgerRound(sessionId, { roundId: "sror01-foreign", itemId: "b" })
		expect(foreign?.charged).toBe(false)
		expect(String(foreign?.reason)).toContain("quantum_owner_mismatch")
		expect(chargedIdsOf(attached, "b")).toHaveLength(0)
		expect(chargedIdsOf(attached, "a")).toEqual(afterFirstCharge)

		// (3) A STALE allocation identity: A's allocation expires, B takes the
		//     quantum, and a late charge for A is refused — never migrated to B.
		for (let round = 2; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round, "run-1")
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
		expect((await select(attached, "b")).disposition).toBe("committed")
		const lateForA = await recordTaskWorkLedgerRound(sessionId, { roundId: "sror01-late-a", itemId: "a" })
		expect(lateForA?.charged).toBe(false)
		expect(String(lateForA?.reason)).toContain("quantum_owner_mismatch")
		expect(chargedIdsOf(attached, "a")).toHaveLength(QUANTUM_ROUNDS)
		expect(chargedIdsOf(attached, "b")).toHaveLength(0)
		expect(attached.binding.coordinator.model().activeItemId).toBe("b")

		// EXACT cardinality over the whole session: 8 committed charges, all A.
		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.chargedRounds.total).toBe(QUANTUM_ROUNDS)
		expect(committedCharges(attached).every((charge) => charge.owner === "a")).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// ARM-G — export reconciliation against the authoritative committed source
// ---------------------------------------------------------------------------

describe("ARM-G — the export describes committed ownership, never a reconstruction", () => {
	it("reports exactly the committed per-item charge counts with one owner per identity", async () => {
		const sessionId = "SESSION-SROR01-ARM-G"
		const attached = await attach(sessionId)
		expect((await breakdown(attached)).disposition).toBe("committed")
		expect((await select(attached, "a")).disposition).toBe("committed")
		for (let round = 1; round <= 3; round += 1) await chargeRound(sessionId, round, "run-1")

		// THE AUTHORITATIVE SOURCE: the ledger's committed per-item
		// `chargedRoundIds`, with one owner per identity.
		const charges = committedCharges(attached)
		const authoritativeByItem = new Map<string, number>()
		for (const charge of charges) {
			authoritativeByItem.set(charge.owner, (authoritativeByItem.get(charge.owner) ?? 0) + 1)
		}
		// No identity is claimed by two items.
		expect(new Set(charges.map((charge) => charge.roundId)).size).toBe(charges.length)

		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())

		// The exported total IS the authoritative total, not a re-aggregation
		// from a different accounting domain.
		expect(telemetry.chargedRounds.total).toBe(charges.length)
		// The exported root/non-root split reconciles exactly.
		expect((telemetry.chargedRounds.root ?? 0) + (telemetry.chargedRounds.nonRoot ?? 0)).toBe(charges.length)

		// The exported PER-ITEM attribution equals the committed attribution.
		for (const entry of telemetry.allocationBreakdown.items) {
			expect(entry.chargedRounds).toBe(authoritativeByItem.get(entry.itemId) ?? 0)
		}
		// Every committed owner appears in the export with its committed charge.
		for (const owner of authoritativeByItem.keys()) {
			const entry = telemetry.allocationBreakdown.items.find((candidate) => candidate.itemId === owner)
			expect(entry?.chargedRounds).toBe(authoritativeByItem.get(owner))
		}
	})
})
