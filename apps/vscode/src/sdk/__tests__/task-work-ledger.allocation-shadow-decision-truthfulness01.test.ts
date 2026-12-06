/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1) — THE DECISION-TRUTHFULNESS
 * WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *   the REAL PSR01 renewal gate              -> the PRODUCTION refusal seam
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real tool. No fixture imposes a scheduling boundary: every boundary in
 * this file is produced by the kernel.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 * Does the receipt report the ACTUAL authoritative disposition of a renewal
 * proposal — including a proposal PSR01 REFUSES — instead of reporting an
 * unconditional "RENEW"?
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { HepTwlAllocationShadowObservation } from "../hep-twl-allocation-shadow"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Report the authoritative disposition of a renewal proposal truthfully"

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
	root = mkdtempSync(join(tmpdir(), "twl-allocation-truthfulness-"))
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
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

const ITEM_ID = "w1"
const ITEM_CONDITION = "exists:reports/w1.txt"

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

/** Create the obligation under test through the REAL tool. */
async function createItem(attached: Attached): Promise<void> {
	const created = await attached.call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await modelToken(attached),
		items: [{ itemId: ITEM_ID, title: `the obligation ${ITEM_ID}`, verificationCondition: ITEM_CONDITION }],
	})
	expect(created.disposition).toBe("committed")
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

/**
 * Record EVERY observation the REAL allocation boundary produces.
 *
 * The observer is attached through the coordinator's OWN production seam, so
 * the observation happens at the REAL committed allocation boundary — the
 * same boundary the PSR01 gate uses.
 */
interface RecordedContext {
	readonly sessionId: string | undefined
	readonly itemId: string | undefined
	readonly revision: number | undefined
	readonly authoritativeDisposition: string | undefined
}

function recordObservations(attached: Attached): {
	observations: HepTwlAllocationShadowObservation[]
	contexts: RecordedContext[]
} {
	const observations: HepTwlAllocationShadowObservation[] = []
	const contexts: RecordedContext[] = []
	const observer = (
		observation: HepTwlAllocationShadowObservation,
		context: {
			sessionId: string | undefined
			itemId: string | undefined
			revision: number | undefined
			authoritativeDisposition?: string
		},
	) => {
		observations.push(observation)
		contexts.push({
			sessionId: context.sessionId,
			itemId: context.itemId,
			revision: context.revision,
			authoritativeDisposition: context.authoritativeDisposition,
		})
	}
	attached.binding.coordinator.setAllocationShadowObserver(observer)
	return { observations, contexts }
}

// ---------------------------------------------------------------------------
// W1 — THE AUTHORITATIVE DISPOSITION IS REPORTED TRUTHFULLY
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W1) — the authoritative disposition", () => {
	it("reports COMMITTED for an ACCEPTED renewal: the effective decision IS the renewal", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-W1-ACCEPTED"
		const attached = await attach(sessionId)
		await createItem(attached)
		const recorder = recordObservations(attached)

		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })
		await chargeUntilExpiry(attached, sessionId, 1)
		// The FIRST covered no-progress interval earns one grace renewal, and
		// the REAL gate COMMITS it.
		const grace = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(grace.disposition).toBe("committed")
		expect(itemOf(attached, ITEM_ID).renewalCount).toBe(1)

		// EXACTLY ONE observation: for the renewal.
		expect(recorder.observations).toHaveLength(1)
		expect(recorder.observations[0].isSameItemRenewal).toBe(true)

		// The coordinator's OWN record carries the real gate + commit outcome.
		const decision = attached.binding.coordinator.lastRenewalDecisionFor(ITEM_ID)
		expect(decision?.committed).toBe(true)
		// The OBSERVATION's own context carries the SAME proposal's
		// authoritative disposition. At the observation boundary the
		// transition has not been applied yet, so the gate-approved proposal
		// is bound to "not_committed" — the observation NEVER claims a
		// commitment it cannot see.
		expect(recorder.contexts[0].authoritativeDisposition).toBe("not_committed")
		expect(recorder.contexts[0].authoritativeDisposition).not.toBe("refused")
	})

	it("RED — reports REFUSED, NOT RENEW, for a renewal PSR01 refuses", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-W1-REFUSED"
		const attached = await attach(sessionId)
		await createItem(attached)
		const recorder = recordObservations(attached)

		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })
		let iteration = await chargeUntilExpiry(attached, sessionId, 1)
		// The grace renewal COMMITS.
		const grace = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(grace.disposition).toBe("committed")

		// The bounded recovery renewal COMMITS.
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const recovery = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(recovery.disposition).toBe("committed")
		expect(itemOf(attached, ITEM_ID).renewalCount).toBe(2)

		// THE RED CASE: the budget is exhausted, so the REAL PSR01 gate
		// REFUSES this renewal proposal.
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const exhausted = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(exhausted.disposition).toBe("refused")
		expect(String(exhausted.reason)).toContain("stagnation_budget_exhausted")

		// The refusal is reported by the coordinator's OWN record, and it is
		// NOT a commitment.
		const decision = attached.binding.coordinator.lastRenewalDecisionFor(ITEM_ID)
		expect(decision?.committed).toBe(false)
		expect(decision?.decision).toBe("stagnation_exhausted")

		// THE OBSERVATION was still made at the REAL boundary — three
		// renewals were proposed (grace, recovery, refused).
		expect(recorder.observations).toHaveLength(3)
		expect(recorder.observations[2].isSameItemRenewal).toBe(true)

		// THE TRUTHFULNESS PROPERTY: the REFUSED renewal is NEVER reported
		// as an effective RENEW. A refused renewal renews nothing.
		const refusedContext = recorder.contexts[2]
		expect(refusedContext.authoritativeDisposition).toBe("refused")
		expect(refusedContext.authoritativeDisposition).not.toBe("committed")
	})
})
