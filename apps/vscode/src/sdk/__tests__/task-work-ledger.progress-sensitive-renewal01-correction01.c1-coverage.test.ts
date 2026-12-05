/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 — CORRECTION-01 (C1).
 *
 * THE PROGRESS-COVERAGE INTEGRITY WITNESS.
 *
 * WHAT THIS FILE ESTABLISHES
 * ---------------------------
 * The predecessor computed the renewal coverage over the whole LINEAGE and
 * treated the mere PRESENCE of a machine-checkable condition as an
 * observation channel. It therefore read "no receipt on this obligation" as
 * "no engineering progress on this obligation".
 *
 * The required invariant is:
 *
 *     ABSENCE of a new receipt is NOT independently sufficient to establish
 *     ABSENCE of engineering progress.
 *
 * This file discriminates the four cases the mandate names, each at the
 * PRODUCTION seam (real compiled Elm kernel, real coordinator, real host
 * verification) wherever the seam can express the case, and at the exact
 * production coverage function otherwise.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { renewalCoverageForItem } from "../task-work-ledger/renewal-policy"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Discriminate the renewal progress-coverage classification"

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
	root = mkdtempSync(join(tmpdir(), "twl-psr01-correction01-c1-"))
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

/** Drive rounds until the quantum of the CURRENT owner expires. */
async function chargeUntilExpiry(attached: Attached, sessionId: string, iteration: number): Promise<number> {
	let current = iteration
	while (attached.binding.coordinator.model().activeItemId !== null) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, current)
		current += 1
	}
	return current
}

/** A minimal durable receipt shape for the coverage function. */
function receipt(verdict: "verified" | "unverified" | "unavailable") {
	return {
		receiptId: `host:w1:artifact_exists:abc:1:${verdict}`,
		itemId: "w1",
		source: "host_observation",
		verdict,
		revision: 1,
		conditionId: "cond-w1",
		requestRevision: 1,
	}
}

// ---------------------------------------------------------------------------
// C1.1 — PRODUCTIVE MULTI-QUANTUM WORK WHOSE FINAL CONDITION IS UNCHANGED
// ---------------------------------------------------------------------------

describe("C1.1 — productive multi-quantum work with an unchanged final condition", () => {
	it("is NOT declared stagnant on the basis of receipt absence alone", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C1-PRODUCTIVE-UNCHANGED"
		const attached = await attach(sessionId)
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "w1", title: "productive work", verificationCondition: "exists:reports/w1.txt" }],
		})
		await attached.call({ operation: "select", itemId: "w1", expectedRevision: await modelToken(attached) })

		let iteration = 1
		// TWO quantum boundaries. At each one the work PRODUCES an artifact
		// that is NOT the final condition's artifact, and records an
		// evidence-bearing observation: real engineering work happened.
		for (let boundary = 0; boundary < 2; boundary += 1) {
			mkdirSync(join(workspace, "reports"), { recursive: true })
			writeFileSync(join(workspace, "reports", `interim-${boundary}.txt`), "productive\n")
			const observed = await attached.call({
				operation: "checkpoint",
				itemId: "w1",
				expectedRevision: await modelToken(attached),
				checkpointId: `cp-${boundary}`,
				summary: `productive work in boundary ${boundary}`,
				evidenceRefs: [`reports/interim-${boundary}.txt`],
			})
			expect(observed.disposition).toBe("committed")
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			// The FINAL condition is still unmet: no receipt exists for it.
			expect(itemOf(attached, "w1").receipts).toEqual([])
			// ...but the productive work IS durably recorded.
			expect(itemOf(attached, "w1").evidenceRefs.length).toBeGreaterThan(0)
		}

		// The renewal decision is made. The item is still COVERED (it has a
		// machine-checkable condition), so the policy may bound renewals — but
		// the DECISION MUST NOT be a claim that engineering progress stopped.
		const renewed = await attached.call({
			operation: "select",
			itemId: "w1",
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")

		const decision = attached.binding.coordinator.lastRenewalDecisionFor("w1")
		expect(decision).not.toBeNull()
		// The classification names the RECEIPT FACT, never a progress verdict.
		expect(["observation_recorded", "no_observation_recorded", "observation_unknown"]).toContain(decision?.classification)
		expect(decision?.classification).not.toContain("progress_observed")
		expect(decision?.classification).not.toContain("no_new_progress_observed")
		// The productive work is NOT discarded by the decision.
		expect(itemOf(attached, "w1").evidenceRefs.length).toBeGreaterThan(0)
	})
})

// ---------------------------------------------------------------------------
// C1.2 — MACHINE-CHECKABLE CONDITION WITH UNAVAILABLE VERIFICATION RECEIPTS
// ---------------------------------------------------------------------------

describe("C1.2 — a machine-checkable condition whose receipts are unavailable", () => {
	it("has UNKNOWN coverage: the host could not observe it", () => {
		// The host has answered `unavailable` for a machine-checkable
		// condition: there is NO observation channel, so the absence of a
		// further receipt establishes NOTHING.
		const coverage = renewalCoverageForItem(
			{ verificationCondition: "exists:reports/w1.txt", receipts: [receipt("unavailable")] },
			true,
		)
		expect(coverage).toBe("unknown")

		// A MIXED history (one usable verdict, one unavailable) keeps the
		// channel usable: the host CAN observe this obligation.
		const mixed = renewalCoverageForItem(
			{
				verificationCondition: "exists:reports/w1.txt",
				receipts: [receipt("unavailable"), receipt("unverified")],
			},
			true,
		)
		expect(mixed).toBe("covered")
	})
})

// ---------------------------------------------------------------------------
// C1.3 — SEMANTIC OBLIGATION WITH A MACHINE-CHECKABLE RELATIVE
// ---------------------------------------------------------------------------

describe("C1.3 — a semantic obligation whose relative is machine-checkable", () => {
	it("has UNKNOWN coverage of its OWN obligation", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C1-SEMANTIC-RELATIVE"
		const attached = await attach(sessionId)
		// The PARENT is machine-checkable; the CHILD is semantic.
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "parent", title: "the parent", verificationCondition: "exists:reports/parent.txt" }],
		})
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "parent",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "child", title: "the semantic child", verificationCondition: "the operator accepts it" }],
		})

		// The semantic child's OWN coverage is UNKNOWN: the parent's
		// machine-checkable condition observes the PARENT, never the child.
		const child = itemOf(attached, "child")
		expect(
			renewalCoverageForItem({ verificationCondition: child.verificationCondition, receipts: child.receipts }, true),
		).toBe("unknown")

		// And at the PRODUCTION seam the semantic child is never refused:
		// UNKNOWN coverage preserves the existing behaviour.
		await attached.call({ operation: "select", itemId: "child", expectedRevision: await modelToken(attached) })
		let iteration = 1
		for (let boundary = 0; boundary < 3; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			const renewed = await attached.call({
				operation: "select",
				itemId: "child",
				expectedRevision: await modelToken(attached),
			})
			expect(renewed.disposition).toBe("committed")
		}
		expect(itemOf(attached, "child").renewalCount).toBe(3)
	})
})

// ---------------------------------------------------------------------------
// C1.4 — A HISTORICAL RECEIPT WITH NO NEW OBSERVATION IN THE CURRENT ALLOCATION
// ---------------------------------------------------------------------------

describe("C1.4 — a historical receipt with no new observation in the current allocation", () => {
	it("is a CUMULATIVE credit, not interval-specific progress", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-C1-HISTORICAL-RECEIPT"
		const attached = await attach(sessionId)
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "w1", title: "the obligation", verificationCondition: "exists:reports/w1.txt" }],
		})
		await attached.call({ operation: "select", itemId: "w1", expectedRevision: await modelToken(attached) })

		let iteration = 1
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		// A QUALIFYING receipt in THIS interval: the artifact is missing, so
		// the verdict is `unverified` — an independently established negative.
		const verified = await attached.call({
			operation: "request_verification",
			itemId: "w1",
			expectedRevision: await modelToken(attached),
		})
		expect(verified.disposition).toBe("committed")
		expect(itemOf(attached, "w1").receipts).toHaveLength(1)
		expect(itemOf(attached, "w1").receipts[0].verdict).toBe("unverified")

		// The NEXT allocation produces NO new observation: the receipt above is
		// HISTORICAL from then on. The renewal is still eligible — the credit
		// is cumulative — but the decision must not claim that progress
		// occurred DURING this interval.
		const renewed = await attached.call({
			operation: "select",
			itemId: "w1",
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")
		const decision = attached.binding.coordinator.lastRenewalDecisionFor("w1")
		expect(decision?.classification).toBe("observation_recorded")
		// The classification names a RECEIPT fact only.
		expect(decision?.reason).not.toContain("progress")
	})
})
