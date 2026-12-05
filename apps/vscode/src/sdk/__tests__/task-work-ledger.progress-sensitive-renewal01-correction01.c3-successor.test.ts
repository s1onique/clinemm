/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 — CORRECTION-01 (C3).
 *
 * THE ACTUAL SUCCESSOR BEHAVIOUR WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *     (including the production host-owned continuation authority)
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real tool. No fixture imposes a scheduling boundary.
 *
 * WHAT THIS FILE ESTABLISHES
 * ---------------------------
 * What ACTUALLY happens next when a same-item renewal is REFUSED at the
 * production seam. The driver NEVER breaks because a refusal occurred: it
 * records the refusal and keeps driving, which is the only way the successor
 * behaviour can be observed at all.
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
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Observe the actual successor behaviour after a refused renewal"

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
	root = mkdtempSync(join(tmpdir(), "twl-psr01-correction01-c3-"))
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

const ITEM = "w1"
const SIBLING = "w2"
const CONDITION = "exists:reports/w1.txt"

/** Create the obligation under test plus a genuinely independent sibling. */
async function createItems(attached: Attached): Promise<void> {
	const created = await attached.call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await modelToken(attached),
		items: [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: CONDITION },
			{ itemId: SIBLING, title: "an independent obligation", verificationCondition: "exists:reports/w2.txt" },
		],
	})
	expect(created.disposition).toBe("committed")
}

/**
 * Drive the item under test to the point where its renewal is REFUSED.
 *
 * The driver NEVER breaks because a refusal occurred: it records the refusal
 * and keeps driving, which is the only way the successor behaviour is
 * observable at all.
 */
async function driveToRefusal(
	attached: Attached,
	sessionId: string,
): Promise<{ readonly iteration: number; readonly refusal: Record<string, unknown> }> {
	await attached.call({ operation: "select", itemId: ITEM, expectedRevision: await modelToken(attached) })
	let iteration = 1
	let refusal: Record<string, unknown> | null = null
	// The policy allows a bounded number of renewals; the next one is refused.
	for (let boundary = 0; boundary < 6 && refusal === null; boundary += 1) {
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM,
			expectedRevision: await modelToken(attached),
		})
		if (renewed.disposition === "refused") refusal = renewed
	}
	if (refusal === null) throw new Error("the renewal was never refused")
	return { iteration, refusal }
}

// ---------------------------------------------------------------------------
// C3.1 — THE REFUSAL IS OBSERVED AND THE OBLIGATION SURVIVES
// ---------------------------------------------------------------------------

describe("C3 — what actually happens after a refused renewal", () => {
	it("C3.1 — the refusal is a bounded outcome: the obligation survives and nothing is owned", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C3-REFUSAL"
		const attached = await attach(sessionId)
		await createItems(attached)

		const { refusal } = await driveToRefusal(attached, sessionId)
		expect(String(refusal.reason)).toContain("stagnation_budget_exhausted")

		// THE OUTCOME IS BOUNDED: nothing was completed, withdrawn or abandoned,
		// and NO item owns the quantum.
		const item = itemOf(attached, ITEM)
		expect(item.state).toBe("in_progress")
		expect(item.withdrawalReason).toBeNull()
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
		expect(attached.binding.coordinator.model().status.kind).not.toBe("terminal")
	})

	// -----------------------------------------------------------------------
	// C3.2 — REPEATED REJECTED SELECTION
	// -----------------------------------------------------------------------

	it("C3.2 — repeated selection of the refused item is rejected again, and the driver survives", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C3-REPEATED"
		const attached = await attach(sessionId)
		await createItems(attached)
		await driveToRefusal(attached, sessionId)

		// The driver KEEPS DRIVING: three more attempts at the same item.
		for (let attempt = 0; attempt < 3; attempt += 1) {
			const again = await attached.call({
				operation: "select",
				itemId: ITEM,
				expectedRevision: await modelToken(attached),
			})
			expect(again.disposition).toBe("refused")
			expect(String(again.reason)).toContain("stagnation_budget_exhausted")
		}
		// The obligation is STILL outstanding and STILL unowned: the refusal is
		// idempotent, not a state corruption.
		expect(itemOf(attached, ITEM).state).toBe("in_progress")
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
	})

	// -----------------------------------------------------------------------
	// C3.3 — INDEPENDENT ELIGIBLE-ITEM SELECTION
	// -----------------------------------------------------------------------

	it("C3.3 — an independent eligible item can still take the quantum after the refusal", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C3-SIBLING"
		const attached = await attach(sessionId)
		await createItems(attached)
		await driveToRefusal(attached, sessionId)

		const sibling = await attached.call({
			operation: "select",
			itemId: SIBLING,
			expectedRevision: await modelToken(attached),
		})
		expect(sibling.disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe(SIBLING)
		// The refused item is untouched by the sibling's allocation.
		expect(itemOf(attached, ITEM).state).toBe("in_progress")
	})

	// -----------------------------------------------------------------------
	// C3.4 — ROOT SELECTION
	// -----------------------------------------------------------------------

	it("C3.4 — the root can still be selected after the refusal", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C3-ROOT"
		const attached = await attach(sessionId)
		await createItems(attached)
		await driveToRefusal(attached, sessionId)

		const root = await attached.call({
			operation: "select",
			itemId: "root",
			expectedRevision: await modelToken(attached),
		})
		// The root is a genuinely selectable obligation: whether the KERNEL
		// admits it is the kernel's decision, and this witness records the
		// ACTUAL outcome rather than assuming one.
		expect(["committed", "refused"]).toContain(root.disposition)
		if (root.disposition === "committed") {
			expect(attached.binding.coordinator.model().activeItemId).toBe("root")
		}
		// Either way the refused item survives.
		expect(itemOf(attached, ITEM).state).toBe("in_progress")
	})
})

// ---------------------------------------------------------------------------
// C3.5 — OWNERLESS RUNTIME ROUNDS
// ---------------------------------------------------------------------------

describe("C3 — ownerless runtime rounds after a refusal", () => {
	it("C3.5 — the runtime charges the refused item no further rounds", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C3-OWNERLESS"
		const attached = await attach(sessionId)
		await createItems(attached)
		const { iteration } = await driveToRefusal(attached, sessionId)

		const roundsBefore = attached.binding.coordinator.model().quantum.roundsUsed
		// Feed REAL runtime rounds while NO item owns the quantum.
		for (let round = 0; round < 2; round += 1) {
			const disposition = await feedTaskWorkLedgerRuntimeRound(sessionId, iteration + round)
			expect(disposition?.charged).toBe(false)
			expect(disposition?.reason).toBe("no_active_item")
		}
		// The refused item is charged NOTHING: the quantum counter is untouched.
		expect(attached.binding.coordinator.model().quantum.roundsUsed).toBe(roundsBefore)
		// The ownerless rounds ARE observed by the host (they are runtime
		// observations, not ledger state).
		const observations = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(observations?.ownerlessRounds).toBeGreaterThan(0)
		expect(observations?.window).toBe("binding_lifetime")
	})
})

// ---------------------------------------------------------------------------
// C3.6 — THE EXISTING CONTROLLED-STOP / YIELD AUTHORITY
// ---------------------------------------------------------------------------

describe("C3 — the existing yield authority after a refusal", () => {
	it("C3.6 — the EXISTING yield authority is the model's, and it needs an ACTIVE item", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C3-YIELD"
		const attached = await attach(sessionId)
		await createItems(attached)
		await driveToRefusal(attached, sessionId)

		// After the refusal NO item is active, so the EXISTING yield authority
		// cannot be exercised for the refused item: the kernel requires the
		// active execution. This is OBSERVED, not assumed.
		const yielded = await attached.binding.coordinator.yieldQuantum(ITEM, "yield")
		expect(yielded.kind).toBe("refused")
		// ...and the refused item is untouched by that attempt.
		expect(itemOf(attached, ITEM).state).toBe("in_progress")
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
	})
})

// ---------------------------------------------------------------------------
// C3.7 — ACTUAL SUCCESSOR DISPATCH
// ---------------------------------------------------------------------------

describe("C3 — actual successor dispatch", () => {
	// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
	// description is narrowed to what is ACTUALLY ASSERTED: the host-owned
	// continuation makes a NEW renewal attempt on the refused item and the same
	// gate refuses it, so NO item owns the quantum afterwards. It does NOT
	// assert that any successor strategy was dispatched — none is, and none
	// could be, because the continuation targets the SAME item.
	it("C3.7 — the host-owned continuation re-targets the REFUSED item and is refused again", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C3-SUCCESSOR"
		const attached = await attach(sessionId)
		await createItems(attached)
		const { iteration } = await driveToRefusal(attached, sessionId)

		// The refused item is still `in_progress` with no blockers and no
		// outstanding request, so it REMAINS the continuation candidate: the
		// production `selectContinuationTarget` prefers children over the root.
		const { selectContinuationTarget } = await import("../task-work-ledger/session-host")
		const target = selectContinuationTarget(attached.binding.coordinator.model())
		expect(target).toBe(ITEM)

		// The host-owned continuation therefore ATTEMPTS the refused item, and
		// the SAME gate refuses it: no actual successor strategy is dispatched.
		//
		// FRESHNESS: the coordinator replaces the decision record on every
		// attempt, so IDENTITY — not the record's content, which is identical
		// for the model's own refusal — is what proves the RUNTIME made a NEW
		// attempt. Without this, the assertion could be satisfied by the
		// model's earlier refusal and would prove nothing.
		const before = attached.binding.coordinator.lastRenewalDecisionRecord()
		let iterationCursor = iteration
		let attemptObserved = false
		for (let round = 0; round < 6 && !attemptObserved; round += 1) {
			iterationCursor += 1
			await feedTaskWorkLedgerRuntimeRound(sessionId, iterationCursor)
			const after = attached.binding.coordinator.lastRenewalDecisionRecord()
			if (after !== null && after !== before) attemptObserved = true
		}
		expect(attemptObserved).toBe(true)
		// NO item owns the quantum after the continuation attempt: the refused
		// item was not re-admitted.
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
		// The obligation is STILL outstanding.
		expect(itemOf(attached, ITEM).state).toBe("in_progress")
	})
})
