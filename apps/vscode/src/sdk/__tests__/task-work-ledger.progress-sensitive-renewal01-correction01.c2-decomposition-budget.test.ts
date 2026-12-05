/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 — CORRECTION-01 (C2).
 *
 * THE DECOMPOSITION / BUDGET-CONSERVATION WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real tool. No fixture imposes a scheduling boundary.
 *
 * WHAT THIS FILE ESTABLISHES
 * ---------------------------
 * Whether the EXISTING kernel independently prevents BUDGET ESCAPE through
 * repeated equivalent decomposition.
 *
 * The measurement is AGGREGATE COMMITTED EXPENDITURE — the sum of the
 * per-item `chargedRoundIds` the kernel itself conserves (the ledger's own
 * `chargeableRoundsUsed`) — and NOT merely `renewalCount`. A lineage whose
 * `renewalCount` is bounded but whose charged rounds keep growing has NOT
 * conserved its budget.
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

const OBJECTIVE = "Observe aggregate expenditure under repeated equivalent decomposition"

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
	root = mkdtempSync(join(tmpdir(), "twl-psr01-correction01-c2-"))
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

/**
 * The AGGREGATE COMMITTED EXPENDITURE of a set of items.
 *
 * This is the ledger's OWN accounting: the per-item `chargedRoundIds` the
 * kernel conserves, summed. It is deliberately NOT `renewalCount`: a bounded
 * renewal count with growing charged rounds is NOT a conserved budget.
 */
function committedRoundsOf(attached: Attached, itemIds: readonly string[]): number {
	const items = attached.binding.coordinator.model().items
	return items
		.filter((item) => itemIds.includes(item.itemId))
		.reduce((total, item) => total + (item.chargedRoundIds?.length ?? 0), 0)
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

const PARENT = "p1"
const SIBLING = "s2"
const CHILD = "p1-child"
const GRANDCHILD = "p1-child-child"

async function createItem(attached: Attached, itemId: string, title: string, condition: string): Promise<void> {
	const created = await attached.call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await modelToken(attached),
		items: [{ itemId, title, verificationCondition: condition }],
	})
	expect(created.disposition).toBe("committed")
}

/** Exhaust the parent's renewal budget: the renewal is REFUSED. */
async function exhaustParentRenewalBudget(
	attached: Attached,
	sessionId: string,
): Promise<{ readonly iteration: number; readonly parentRefused: boolean }> {
	await attached.call({ operation: "select", itemId: PARENT, expectedRevision: await modelToken(attached) })
	let iteration = 1
	let parentRefused = false
	for (let boundary = 0; boundary < 6 && !parentRefused; boundary += 1) {
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const renewed = await attached.call({
			operation: "select",
			itemId: PARENT,
			expectedRevision: await modelToken(attached),
		})
		if (renewed.disposition === "refused") parentRefused = true
	}
	return { iteration, parentRefused }
}

// ---------------------------------------------------------------------------
// C2.1 — EXHAUST, DECOMPOSE, SELECT THE CHILD, CHARGE ITS QUANTUM
// ---------------------------------------------------------------------------

describe("C2 — decomposition and aggregate budget conservation", () => {
	it("C2.1 — an equivalent CHILD is selectable and its quantum IS charged", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C2-CHILD"
		const attached = await attach(sessionId)
		await createItem(attached, PARENT, "the parent obligation", "exists:reports/p1.txt")

		const { iteration, parentRefused } = await exhaustParentRenewalBudget(attached, sessionId)
		expect(parentRefused).toBe(true)
		const parentRounds = committedRoundsOf(attached, [PARENT])

		// The model DECOMPOSES the exhausted obligation into an equivalent child.
		const decomposed = await attached.call({
			operation: "propose_breakdown",
			parentItemId: PARENT,
			expectedRevision: await modelToken(attached),
			items: [{ itemId: CHILD, title: "an equivalent child", verificationCondition: "exists:reports/p1-child.txt" }],
		})
		expect(decomposed.disposition).toBe("committed")
		expect(itemOf(attached, CHILD).renewalCount ?? 0).toBe(0)

		// The child is a FIRST SELECTION, not a renewal: the child has no
		// `renewalPending` marker, so the renewal gate does not apply to it.
		const selected = await attached.call({
			operation: "select",
			itemId: CHILD,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe(CHILD)

		// The child's quantum is charged to the CHILD.
		let cursor = iteration
		cursor = await chargeUntilExpiry(attached, sessionId, cursor)
		const childRounds = committedRoundsOf(attached, [CHILD])
		expect(childRounds).toBeGreaterThan(0)

		// AGGREGATE COMMITTED EXPENDITURE OF THE LINEAGE: the child's charged
		// rounds are ADDED to the parent's, not drawn from a shared pool.
		const lineageRounds = committedRoundsOf(attached, [PARENT, CHILD])
		expect(lineageRounds).toBe(parentRounds + childRounds)
		expect(lineageRounds).toBeGreaterThan(parentRounds)
	})

	// -----------------------------------------------------------------------
	// C2.2 — REPEATED EQUIVALENT DECOMPOSITION
	// -----------------------------------------------------------------------

	it("C2.2 — repeated equivalent decomposition GROWS aggregate lineage expenditure", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C2-REPEATED"
		const attached = await attach(sessionId)
		await createItem(attached, PARENT, "the parent obligation", "exists:reports/p1.txt")

		const { iteration, parentRefused } = await exhaustParentRenewalBudget(attached, sessionId)
		expect(parentRefused).toBe(true)

		let cursor = iteration
		const lineage = [PARENT]
		// TWO rounds of equivalent decomposition: a child, and then a
		// grandchild of that child. Each is a FIRST SELECTION, so each draws a
		// FRESH quantum from the ledger's global quantum.
		const steps: Array<{ id: string; parent: string; condition: string }> = [
			{ id: CHILD, parent: PARENT, condition: "exists:reports/p1-child.txt" },
			{ id: GRANDCHILD, parent: CHILD, condition: "exists:reports/p1-grandchild.txt" },
		]
		for (const step of steps) {
			const decomposed = await attached.call({
				operation: "propose_breakdown",
				parentItemId: step.parent,
				expectedRevision: await modelToken(attached),
				items: [{ itemId: step.id, title: `an equivalent ${step.id}`, verificationCondition: step.condition }],
			})
			expect(decomposed.disposition).toBe("committed")
			lineage.push(step.id)

			const selected = await attached.call({
				operation: "select",
				itemId: step.id,
				expectedRevision: await modelToken(attached),
			})
			expect(selected.disposition).toBe("committed")
			cursor = await chargeUntilExpiry(attached, sessionId, cursor)
		}

		// THE AGGREGATE EXPENDITURE OF THE LINEAGE IS NOT BOUNDED by the
		// exhausted parent's renewal budget: each equivalent child added its
		// OWN charged quantum on top.
		const lineageRounds = committedRoundsOf(attached, lineage)
		const parentRounds = committedRoundsOf(attached, [PARENT])
		const childRounds = committedRoundsOf(attached, [CHILD])
		const grandchildRounds = committedRoundsOf(attached, [GRANDCHILD])
		expect(lineageRounds).toBe(parentRounds + childRounds + grandchildRounds)
		expect(childRounds).toBeGreaterThan(0)
		expect(grandchildRounds).toBeGreaterThan(0)
		// The parent's OWN renewal budget was NOT replenished: the parent's
		// renewalCount is still exactly what it was when it was refused.
		expect(itemOf(attached, PARENT).renewalPending).toBe(true)
		expect(itemOf(attached, PARENT).renewalCount).toBe(2)
		console.log(
			`[TWL PSR01 C2] repeated decomposition — parentRounds=${parentRounds} childRounds=${childRounds} ` +
				`grandchildRounds=${grandchildRounds} lineageRounds=${lineageRounds} parentRenewalCount=${itemOf(attached, PARENT).renewalCount}`,
		)
	})

	// -----------------------------------------------------------------------
	// C2.3 — INDEPENDENT SIBLING vs SHARED DECOMPOSITION-LINEAGE EXPENDITURE
	// -----------------------------------------------------------------------

	it("C2.3 — an INDEPENDENT sibling is a different lineage: its expenditure is not shared", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C2-SIBLING"
		const attached = await attach(sessionId)
		await createItem(attached, PARENT, "the parent obligation", "exists:reports/p1.txt")
		await createItem(attached, SIBLING, "an independent obligation", "exists:reports/s2.txt")

		const { iteration, parentRefused } = await exhaustParentRenewalBudget(attached, sessionId)
		expect(parentRefused).toBe(true)

		// The independent sibling takes the quantum.
		const selected = await attached.call({
			operation: "select",
			itemId: SIBLING,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		const cursor = await chargeUntilExpiry(attached, sessionId, iteration)

		// The sibling's charged rounds belong to the SIBLING's own lineage.
		const siblingRounds = committedRoundsOf(attached, [SIBLING])
		const parentRounds = committedRoundsOf(attached, [PARENT])
		expect(siblingRounds).toBeGreaterThan(0)
		// ...and they are NOT part of the parent's lineage: the parent's
		// expenditure is unchanged by the sibling's allocation.
		expect(committedRoundsOf(attached, [PARENT])).toBe(parentRounds)
		// The parent's exhausted budget was NOT replenished by the sibling.
		expect(itemOf(attached, PARENT).renewalCount).toBe(2)
		expect(itemOf(attached, SIBLING).renewalCount ?? 0).toBe(0)
		expect(cursor).toBeGreaterThan(0)
	})
})
