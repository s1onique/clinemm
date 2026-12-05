/**
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W1) — the BASELINE
 * STAGNATION WITNESS, at the REAL production allocation seam.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> durable sidecar + coordinator
 *     -> compiled Elm kernel                 -> SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *   SidecarTWLSnapshotStore                  -> the PROVEN durable persistence
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real tool, or deliberately omitted. No fixture imposes a scheduling
 * boundary: every boundary in this file is produced by the kernel.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 * When the quantum of ONE item expires and NOTHING relevant has changed, does
 * the current authority keep renewing that SAME item's execution strategy
 * across repeated allocation boundaries?
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { resolveProgressSensitiveRenewalPolicy } from "../task-work-ledger/renewal-policy"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "../task-work-ledger/session-host"

const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Reproduce the renewal behaviour of the real allocation seam"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
	// policy switch is restored in teardown. Without this it LEAKS into the
	// next test, so a test that intends the DEFAULT-OFF behaviour could run
	// with the policy enabled (or the reverse) depending on test order.
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-progress-sensitive-renewal-"))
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

/**
 * The obligation under test.
 *
 * Its condition is MACHINE-CHECKABLE (`exists:`), so the host has a real
 * observation channel for it: the host's verification authority can establish
 * a verdict about it. That is what makes the interval COVERED — without an
 * observation channel, the absence of an observation would establish nothing.
 */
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

/** Create the machine-checkable obligation under test, through the real tool. */
async function createItem(attached: Attached): Promise<void> {
	const created = await attached.call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await modelToken(attached),
		items: [{ itemId: ITEM_ID, title: "the obligation under test", verificationCondition: ITEM_CONDITION }],
	})
	expect(created.disposition).toBe("committed")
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
 * Drive rounds until the quantum of the CURRENT owner expires.
 *
 * Every charge goes through the production round-feed seam, so the boundary
 * (and the expiry it produces) is the kernel's, not a fixture's.
 */
async function chargeUntilExpiry(attached: Attached, sessionId: string, iteration: number): Promise<number> {
	let current = iteration
	while (attached.binding.coordinator.model().activeItemId !== null) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, current)
		current += 1
	}
	return current
}

// ---------------------------------------------------------------------------
// W1.1 — THE STAGNATION WITNESS: repeated same-item renewal with NO progress
// ---------------------------------------------------------------------------

describe("W1 — the production renewal seam, with unchanged relevant evidence", () => {
	it("renews the SAME item's execution strategy across repeated quantum boundaries", async () => {
		// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
		// BASELINE POLICY MODE IS EXPLICIT. This witness is the DEFAULT-OFF
		// counterexample, so it states the policy mode it runs under rather
		// than inheriting whatever the ambient environment happened to hold.
		delete process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
		expect(resolveProgressSensitiveRenewalPolicy().enabled).toBe(false)
		const sessionId = "SESSION-W1-STAGNATION"
		const attached = await attach(sessionId)
		await createItem(attached)

		// The model selects the item that will own the execution quantum.
		const selected = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")

		// Three consecutive quantum boundaries on the SAME item, with NO
		// progress observation of any kind in between: no evidence-bearing
		// observation, no checkpoint, no receipt, no attestation.
		let iteration = 1
		for (let boundary = 0; boundary < 3; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			expect(attached.binding.coordinator.model().activeItemId).toBeNull()
			const item = itemOf(attached, ITEM_ID)
			expect(item.expiryCount).toBe(boundary + 1)
			expect(item.renewalPending).toBe(true)
			// NOTHING relevant changed: the evidence set is still empty and
			// the item is still unsettled.
			expect(item.evidenceRefs).toEqual([])
			expect(item.receipts).toEqual([])
			expect(item.checkpoint).toBeNull()
			expect(item.state).toBe("in_progress")

			// The model re-selects the SAME item: a legal same-item renewal.
			const renewed = await attached.call({
				operation: "select",
				itemId: ITEM_ID,
				expectedRevision: await modelToken(attached),
			})
			expect(renewed.disposition).toBe("committed")
			expect(itemOf(attached, ITEM_ID).renewalCount).toBe(boundary + 1)
			expect(attached.binding.coordinator.model().activeItemId).toBe(ITEM_ID)
		}

		// THE OBSERVED BEHAVIOUR: three committed same-item renewals, ZERO
		// progress observations, and NO bound, NO escalation and NO refusal
		// anywhere in the seam. The renewal count is unbounded telemetry.
		const item = itemOf(attached, ITEM_ID)
		expect(item.expiryCount).toBe(3)
		expect(item.renewalCount).toBe(3)
		expect(item.renewalPending).toBe(false)
		expect(item.evidenceRefs).toEqual([])
	})
})

// ---------------------------------------------------------------------------
// W4 — THE POLICY, DEFAULT OFF: the legacy behaviour is conserved verbatim
// ---------------------------------------------------------------------------

describe("W4 — the policy is DEFAULT OFF", () => {
	it("produces the legacy renewal behaviour when the policy is not enabled", async () => {
		delete process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
		const sessionId = "SESSION-W4-POLICY-OFF"
		const attached = await attach(sessionId)
		await createItem(attached)
		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

		let iteration = 1
		for (let boundary = 0; boundary < 3; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			const renewed = await attached.call({
				operation: "select",
				itemId: ITEM_ID,
				expectedRevision: await modelToken(attached),
			})
			expect(renewed.disposition).toBe("committed")
		}
		// The legacy behaviour: three committed same-item renewals.
		expect(itemOf(attached, ITEM_ID).renewalCount).toBe(3)
	})
})

// ---------------------------------------------------------------------------
// W4 — THE POLICY, ENABLED: the stagnation witness becomes GREEN
// ---------------------------------------------------------------------------

describe("W4 — the bounded progress-sensitive renewal", () => {
	it("refuses the renewal whose budget is exhausted and preserves the obligation", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-W4-BOUNDED"
		const attached = await attach(sessionId)
		await createItem(attached)
		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

		let iteration = 1
		// The FIRST covered no-progress interval earns one grace renewal.
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const grace = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(grace.disposition).toBe("committed")
		expect(itemOf(attached, ITEM_ID).renewalCount).toBe(1)

		// The SECOND covered no-progress interval earns one bounded
		// strategy-recovery opportunity.
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const recovery = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(recovery.disposition).toBe("committed")
		expect(itemOf(attached, ITEM_ID).renewalCount).toBe(2)

		// The recovery opportunity is exhausted without qualifying progress:
		// the NEXT renewal is REFUSED, and the obligation is PRESERVED.
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const exhausted = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(exhausted.disposition).toBe("refused")
		expect(String(exhausted.reason)).toContain("stagnation_budget_exhausted")

		// THE OBLIGATION SURVIVES: nothing was completed, withdrawn or
		// abandoned, and the item is still outstanding.
		const item = itemOf(attached, ITEM_ID)
		expect(item.renewalCount).toBe(2)
		expect(item.state).toBe("in_progress")
		expect(item.renewalPending).toBe(true)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()
	})
})

// ---------------------------------------------------------------------------
// W1.3 — PRODUCTIVE NEGATIVE CONTROL: qualifying progress keeps renewal eligible
// ---------------------------------------------------------------------------

describe("W1 — the productive negative control", () => {
	// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
	// description is narrowed to what is ACTUALLY ASSERTED: a qualifying HOST
	// RECEIPT keeps the renewal eligible. This is a receipt fact, not a claim
	// that engineering progress occurred.
	it("keeps the SAME item eligible for renewal when a qualifying host receipt was recorded", async () => {
		const sessionId = "SESSION-W1-PRODUCTIVE"
		const attached = await attach(sessionId)
		await createItem(attached)
		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

		let iteration = 1
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		expect(itemOf(attached, ITEM_ID).expiryCount).toBe(1)
		expect(itemOf(attached, ITEM_ID).receipts).toEqual([])

		// A QUALIFYING, INDEPENDENT observation through the PRODUCTION
		// verification path: the host evaluates the item's authorized
		// condition and records the verdict. The artifact does not exist yet,
		// so the verdict is `unverified` — an independently established
		// NEGATIVE result, which is a qualifying observation.
		const verified = await attached.call({
			operation: "request_verification",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(verified.disposition).toBe("committed")
		expect(itemOf(attached, ITEM_ID).receipts).toHaveLength(1)
		expect(itemOf(attached, ITEM_ID).receipts[0].verdict).toBe("unverified")
		// The item is still UNSETTLED: an unverified verdict is a result, not
		// a completion.
		expect(itemOf(attached, ITEM_ID).state).toBe("in_progress")

		// The renewal remains eligible: productive work is NOT penalised.
		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")
		expect(itemOf(attached, ITEM_ID).renewalCount).toBe(1)

		// And a REPEATED observation of the SAME unchanged condition earns NO
		// new budget: the observation identity is (conditionId, verdict), so
		// a repeated identical verdict is the SAME observation.
		const repeated = await attached.call({
			operation: "request_verification",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(repeated.disposition).toBe("committed")
		expect(itemOf(attached, ITEM_ID).receipts).toHaveLength(2)
		const identities = new Set(
			itemOf(attached, ITEM_ID).receipts.map((receipt) => `${receipt.conditionId}\u0000${receipt.verdict}`),
		)
		expect(identities.size).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// W1.4 — OWNED-WAIT CONTROL: an owned wait is not an unproductive loop
// ---------------------------------------------------------------------------

describe("W1 — the owned-wait control", () => {
	// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
	// description is narrowed to what is ACTUALLY ASSERTED: the production
	// continuation target is not the item awaiting the host's verdict. It does
	// NOT assert that no schedule ever occurs, nor that a verdict is pending
	// at the moment of the check.
	it("does not choose an item awaiting the host's verification verdict as the continuation target", async () => {
		const sessionId = "SESSION-W1-OWNED-WAIT"
		const attached = await attach(sessionId)
		await createItem(attached)
		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

		// The item asks the HOST for its verdict: the next action is owned by
		// the host, not by the model. The request itself is the production
		// transition; the verdict has not been consumed yet, so the item is
		// genuinely AWAITING the host.
		const requested = await attached.binding.coordinator.requestVerification(ITEM_ID)
		expect(requested.kind).toBe("committed")
		const item = itemOf(attached, ITEM_ID)
		expect(item.state).toBe("awaiting_verification")
		expect(item.pendingRequestRevision).not.toBeNull()

		// The host's own continuation must NOT take an item that is awaiting
		// the host's verdict: the wait is owned, not unproductive. The ROOT is
		// a different, genuinely eligible obligation, so the control asserts
		// about the item under test.
		const { selectContinuationTarget } = await import("../task-work-ledger/session-host")
		const target = selectContinuationTarget(attached.binding.coordinator.model())
		expect(target).not.toBe(ITEM_ID)
	})
})

// ---------------------------------------------------------------------------
// W5 — CONSERVATION AND ADVERSARIAL MATRIX
// ---------------------------------------------------------------------------

describe("W5 — the conservation matrix", () => {
	// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
	// description is narrowed to what is ACTUALLY ASSERTED: a NEW verification
	// result is recorded and the obligation is SETTLED by the ledger's own
	// completion authority. It does not assert that the renewal became
	// "productive", and it does not assert the policy alone settled anything.
	it("P02 — a new verification result settles the obligation UNDER the policy", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-W5-PRODUCTIVE-UNDER-POLICY"
		const attached = await attach(sessionId)
		await createItem(attached)
		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

		let iteration = 1
		for (let boundary = 0; boundary < 2; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })
		}
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const refused = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(refused.disposition).toBe("refused")

		// NOW a genuine NEW observation: the artifact appears, so the host's
		// verdict MOVES (unverified -> verified). The identity changes, the
		// budget grows, and the obligation becomes eligible again.
		mkdirSync(join(workspace, "reports"), { recursive: true })
		writeFileSync(join(workspace, "reports", "w1.txt"), "produced\n")
		const verified = await attached.call({
			operation: "request_verification",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(verified.disposition).toBe("committed")
		// A VERIFIED verdict settles the obligation: the ledger's own
		// completion authority decided, not the policy.
		expect(itemOf(attached, ITEM_ID).state).toBe("verified")
		expect(itemOf(attached, ITEM_ID).receipts.some((receipt) => receipt.verdict === "verified")).toBe(true)
	})

	it("S05/S06 — an independent sibling survives the refusal, and the original is preserved", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-W5-SIBLING"
		const attached = await attach(sessionId)
		await createItem(attached)
		// A genuinely independent sibling obligation.
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "w2", title: "an independent obligation", verificationCondition: "exists:reports/w2.txt" }],
		})
		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

		let iteration = 1
		for (let boundary = 0; boundary < 2; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })
		}
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)
		const refused = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(refused.disposition).toBe("refused")

		// The SIBLING is genuinely independent: it may take the quantum, and
		// doing so does not consume the stagnating item's budget.
		const sibling = await attached.call({
			operation: "select",
			itemId: "w2",
			expectedRevision: await modelToken(attached),
		})
		expect(sibling.disposition).toBe("committed")
		expect(attached.binding.coordinator.model().activeItemId).toBe("w2")

		// C10 — the original obligation REMAINS OUTSTANDING: not completed,
		// not withdrawn, not abandoned.
		const original = itemOf(attached, ITEM_ID)
		expect(original.state).toBe("in_progress")
		expect(original.withdrawalReason).toBeNull()
		expect(attached.binding.coordinator.model().status.kind).not.toBe("terminal")
	})

	// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
	// description is narrowed to what is ACTUALLY ASSERTED. The predecessor
	// claimed the decomposition budget was conserved; CORRECTION-01 C2
	// measured that only the RENEWAL COUNT is conserved — the aggregate
	// committed expenditure of a decomposition lineage is NOT, because a child
	// is a first selection and draws a fresh quantum of its own.
	it("S08 — equivalent child obligations do NOT replenish the lineage's RENEWAL COUNT", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-W5-DECOMPOSITION"
		const attached = await attach(sessionId)
		await createItem(attached)
		await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

		let iteration = 1
		for (let boundary = 0; boundary < 2; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })
		}
		iteration = await chargeUntilExpiry(attached, sessionId, iteration)

		// The model DECOMPOSES the stagnating obligation into an equivalent
		// child. The child's recovery scope INCLUDES its ancestors, so the
		// consumed renewals are charged against it: the decomposition buys NO
		// fresh budget.
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "w1-child", title: "an equivalent child", verificationCondition: "exists:reports/w1-child.txt" }],
		})
		// The child starts with ZERO consumed renewals of its own, but its
		// SCOPE includes the parent, whose two renewals are charged.
		const child = attached.binding.coordinator.model().items.find((item) => item.itemId === "w1-child")
		expect(child).toBeDefined()
		expect(child?.renewalCount).toBe(0)
		// And the parent's refusal still stands: the parent is still pending
		// its renewal, so it is still refused.
		const stillRefused = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(stillRefused.disposition).toBe("refused")
	})

	// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
	// description is narrowed to what is ACTUALLY ASSERTED: the renewal is NOT
	// refused, because the host has no observation channel for the obligation.
	// It does not assert that the item is progressing, nor that the host
	// established anything about its work.
	it("P09 — an item with NO observation channel is never REFUSED a renewal", async () => {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const sessionId = "SESSION-W5-UNKNOWN-COVERAGE"
		const attached = await attach(sessionId)
		// A SEMANTIC obligation: the host has no observation channel for it,
		// so the absence of an observation establishes nothing.
		await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "sem", title: "a semantic obligation", verificationCondition: "the operator accepts it" }],
		})
		await attached.call({ operation: "select", itemId: "sem", expectedRevision: await modelToken(attached) })

		let iteration = 1
		for (let boundary = 0; boundary < 3; boundary += 1) {
			iteration = await chargeUntilExpiry(attached, sessionId, iteration)
			const renewed = await attached.call({
				operation: "select",
				itemId: "sem",
				expectedRevision: await modelToken(attached),
			})
			// UNKNOWN coverage preserves the existing behaviour: no refusal.
			expect(renewed.disposition).toBe("committed")
		}
		expect(itemOf(attached, "sem").renewalCount).toBe(3)
	})
})

// ---------------------------------------------------------------------------
// W7 — THE CONTROLLED DETERMINISTIC COMPARISON (Arm A vs Arm B)
// ---------------------------------------------------------------------------

interface ArmResult {
	readonly chargedRounds: number
	readonly renewals: number
	readonly refusals: number
	readonly itemState: string
}

/**
 * Run ONE arm of the comparison.
 *
 * The workload is the SAME in both arms: an unchanged, nonproductive
 * execution strategy on a covered obligation, driven through the real
 * production seam for a FIXED number of charged rounds.
 *
 * The ONLY thing that differs is the renewal policy, which is exactly the
 * comparison the ACT freezes.
 */
/**
 * The AUTHORITATIVE cumulative charged-round accounting.
 *
 * ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4): the
 * predecessor measured expenditure by diffing `quantum.roundsUsed`, which the
 * kernel RESETS to zero on every quantum expiry — so the expiring round was
 * never counted and the measure was not cumulative. The ledger's own
 * conserved accounting is the per-item `chargedRoundIds`; this sums them,
 * exactly as the ledger's `chargeableRoundsUsed` does.
 */
function authoritativeChargedRounds(attached: Attached): number {
	return attached.binding.coordinator.model().items.reduce((total, item) => total + (item.chargedRoundIds?.length ?? 0), 0)
}

async function runArm(sessionId: string, policyEnabled: boolean, targetRounds: number): Promise<ArmResult> {
	if (policyEnabled) process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
	else delete process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
	const attached = await attach(sessionId)
	await createItem(attached)
	await attached.call({ operation: "select", itemId: ITEM_ID, expectedRevision: await modelToken(attached) })

	let chargedRounds = 0
	let refusals = 0
	let iteration = 1
	while (chargedRounds < targetRounds) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, iteration)
		iteration += 1
		chargedRounds = authoritativeChargedRounds(attached)
		if (attached.binding.coordinator.model().activeItemId === null) {
			// The quantum expired: the model tries to renew.
			const renewed = await attached.call({
				operation: "select",
				itemId: ITEM_ID,
				expectedRevision: await modelToken(attached),
			})
			if (renewed.disposition === "refused") refusals += 1
			if (renewed.disposition === "refused") {
				// The strategy is bounded: stop spending on it.
				break
			}
		}
	}
	const item = itemOf(attached, ITEM_ID)
	return { chargedRounds, renewals: item.renewalCount ?? 0, refusals, itemState: item.state }
}

describe("W7 — the controlled deterministic comparison", () => {
	it("bounds the expenditure on a stagnant strategy while conserving the obligation", async () => {
		const TARGET_ROUNDS = 40

		// ARM A — the existing renewal policy.
		const armA = await runArm("SESSION-W7-ARM-A", false, TARGET_ROUNDS)
		// ARM B — the progress-sensitive renewal policy.
		const armB = await runArm("SESSION-W7-ARM-B", true, TARGET_ROUNDS)

		// EVIDENCE CLASS: SYNTHETIC_REAL. It exercises the REAL production
		// components (durable sidecar, compiled Elm kernel, production
		// round-feed seam, the real model tool), with a scripted workload.
		//
		// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 CORRECTION-01 (C4):
		// WHAT THIS COMPARISON IS NOT. The measured difference is the
		// EXPENDITURE UNTIL THE FIRST REFUSAL on one scripted obligation. It
		// is NOT end-to-end agent convergence: no agent is driven to a
		// terminal disposition, no successor strategy is dispatched after the
		// refusal (CORRECTION-01 C3 established that the host-owned
		// continuation re-targets the SAME item and is refused again), and the
		// obligation is still outstanding in both arms.
		expect(armA.chargedRounds).toBeGreaterThan(armB.chargedRounds)
		expect(armB.refusals).toBe(1)
		expect(armA.refusals).toBe(0)
		// The obligation SURVIVES in both arms: bounded expenditure is not
		// abandonment and not completion.
		expect(armA.itemState).toBe("in_progress")
		expect(armB.itemState).toBe("in_progress")
		// The round saving is real and reported, not asserted to a target.
		const saving = (armA.chargedRounds - armB.chargedRounds) / armA.chargedRounds
		expect(saving).toBeGreaterThan(0)

		// The MEASURED comparison is reported, so the numbers are observable
		// rather than only asserted.
		console.log(
			`[TWL PSR01] W7 comparison — Arm A (legacy): chargedRounds=${armA.chargedRounds} renewals=${armA.renewals} refusals=${armA.refusals} state=${armA.itemState} | ` +
				`Arm B (policy): chargedRounds=${armB.chargedRounds} renewals=${armB.renewals} refusals=${armB.refusals} state=${armB.itemState} | ` +
				`round_saving=${(saving * 100).toFixed(1)}% | ` +
				`scope=expenditure-until-first-refusal (NOT end-to-end agent convergence)`,
		)
	})
})
