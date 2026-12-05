/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 — CORRECTION-01 (C4).
 *
 * THE RENEWAL-GATE SERIALIZATION WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   coordinator.recordRound() / selectItem()  -> the PRODUCTION operations the
 *     round feed and the model proposal each dispatch
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real tool.
 *
 * WHAT THIS FILE ESTABLISHES
 * ---------------------------
 * The renewal gate is SERIALIZED with the select transition it guards.
 *
 * The predecessor evaluated the gate OUTSIDE the coordinator's serialized
 * operation chain, reading the committed snapshot at CALL time. The
 * transition it guards is applied LATER, against whatever snapshot is
 * committed then. An operation committed in that window changes the state the
 * gate judged — concretely, a quantum expiry sets the item's `renewalPending`
 * marker, so a selection that was NOT a renewal when the gate read the state
 * becomes a SAME-ITEM RENEWAL when the transition applies, consuming renewal
 * budget the gate never checked.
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
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Establish that the renewal gate is serialized with the select transition"

const ITEM = "w1"
const CONDITION = "exists:reports/w1.txt"
/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-psr01-correction01-c4-"))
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
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL"] as const) {
		if (envSnapshot[key] === undefined) delete process.env[key]
		else process.env[key] = envSnapshot[key]
	}
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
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

/** Drive rounds until the quantum of the CURRENT owner expires. */
async function chargeUntilExpiry(attached: Attached, sessionId: string, iteration: number): Promise<number> {
	let current = iteration
	while (attached.binding.coordinator.model().activeItemId !== null) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, current)
		current += 1
	}
	return current
}

/** Charge exactly `count` rounds to the CURRENT owner, without expiring it. */
async function chargeRounds(attached: Attached, sessionId: string, iteration: number, count: number): Promise<number> {
	let current = iteration
	for (let round = 0; round < count; round += 1) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, current)
		current += 1
	}
	return current
}

// ---------------------------------------------------------------------------
// THE INTERLEAVING WITNESS
// ---------------------------------------------------------------------------

describe("C4 — the renewal gate is serialized with the select transition", () => {
	it("refuses the renewal that the interleaved expiry turns into a renewal", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C4-SERIALIZATION"
		const attached = await attach(sessionId)
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: CONDITION }],
		})

		// EXHAUST the renewal budget through the ordinary production path:
		// two committed renewals leave the lineage's committed renewal count at
		// the budget (grace 1 + recovery 1 = 2), so the NEXT renewal would be
		// refused.
		await attached.call({ operation: "select", itemId: ITEM, expectedRevision: await modelToken(attached) })
		let iteration = 1
		for (let boundary = 0; boundary < 2; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			const renewed = await attached.call({
				operation: "select",
				itemId: ITEM,
				expectedRevision: await modelToken(attached),
			})
			expect(renewed.disposition).toBe("committed")
		}
		// Two committed renewals: the budget is now exhausted, and the item is
		// ACTIVE with its `renewalPending` marker CLEAR (the renewal consumed
		// it). At this instant a selection is NOT a renewal.
		expect(itemOf(attached, ITEM).renewalCount ?? 0).toBe(2)
		expect(itemOf(attached, ITEM).renewalPending).not.toBe(true)
		expect(attached.binding.coordinator.model().activeItemId).toBe(ITEM)
		const renewalsBefore = itemOf(attached, ITEM).renewalCount ?? 0

		// THE INTERLEAVING. The item's quantum is charged to ONE round short of
		// its boundary, so the item is ACTIVE and its `renewalPending` marker
		// is CLEAR: at this instant a selection is NOT a renewal.
		await attached.call({ operation: "select", itemId: ITEM, expectedRevision: await modelToken(attached) })
		iteration = await chargeRounds(attached, sessionId, iteration, QUANTUM_ROUNDS - 1)
		expect(itemOf(attached, ITEM).renewalPending).not.toBe(true)

		// Now DISPATCH the expiring round and the selection CONCURRENTLY, in
		// that order, WITHOUT awaiting the round first. The expiring round
		// commits the expiry (setting `renewalPending`) BEFORE the selection
		// transition is applied, so the selection becomes a SAME-ITEM RENEWAL.
		//
		// The gate must judge the state the TRANSITION applies. If it judged
		// the state at call time instead, it would see no renewal, apply no
		// budget, and the renewal would escape the exhausted budget.
		const round = attached.binding.coordinator.recordRound(ITEM, "interleaved-expiry-round")
		const selection = attached.binding.coordinator.selectItem(ITEM)
		const [roundOutcome, selectionOutcome] = await Promise.all([round, selection])

		// The round really did expire the quantum and arm the marker.
		expect(roundOutcome.kind).toBe("committed")
		expect(itemOf(attached, ITEM).renewalPending).toBe(true)
		// And the SELECTION WAS REFUSED: the gate judged the post-expiry
		// snapshot, so the budget was applied and the renewal did not escape.
		expect(selectionOutcome.kind).toBe("refused")
		if (selectionOutcome.kind === "refused") {
			expect(selectionOutcome.violation).toContain("stagnation_budget_exhausted")
		}
		// The escaped renewal is NOT consumed: the renewal count is unchanged.
		expect(itemOf(attached, ITEM).renewalCount ?? 0).toBe(renewalsBefore)
	})
})
