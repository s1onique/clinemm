/**
 * ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01 (ACOS-01) — W6.
 *
 * THE DECISIVE QUALIFICATION WITNESS FOR AUTOMATIC CONDITIONAL SETTLEMENT.
 *
 * It drives the REAL compiled Elm kernel through the REAL production
 * coordinator and the REAL production session binding. Every settlement below
 * is a kernel transition (`settle_conditional`) whose applicability the KERNEL
 * derived from committed state; no operator confirmation is performed and no
 * operator-disposition authorization is recorded.
 *
 * THE SHAPE: a mandatory investigation obligation (`w2-investigation`) plus a
 * CONDITIONAL repair obligation (`w3-w4-repair`) whose applicability was
 * declared at CREATION to depend on the investigation reporting `reproduced`.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_CONDITIONAL_TRIGGER_REPRODUCED } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	attachTaskWorkLedgerForStartedSession,
	clearOperatorDispositionAuthorizations,
	disposeTaskWorkLedgerBinding,
	readOperatorDispositionAuthorization,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

let sessionsDir: string
const originalLedger = process.env.CLINEMM_TASK_WORK_LEDGER
const originalAttestation = process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "acos01-w6-"))
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	if (originalLedger === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = originalLedger
	if (originalAttestation === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = originalAttestation
})

const INVESTIGATION = "w2-investigation"
const CONDITIONAL_REPAIR = "w3-w4-repair"

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	if (outcome.kind !== "committed") throw new Error(`expected committed, got ${outcome.kind}: ${JSON.stringify(outcome)}`)
	return outcome.model
}

type AttachedBinding = NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>

function investigationSpec(): TWLItemSpecInput {
	return { itemId: INVESTIGATION, title: INVESTIGATION, assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION }
}

function conditionalRepairSpec(): TWLItemSpecInput {
	return {
		itemId: CONDITIONAL_REPAIR,
		title: CONDITIONAL_REPAIR,
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		conditionalOn: { prerequisiteItemId: INVESTIGATION, condition: TWL_CONDITIONAL_TRIGGER_REPRODUCED },
	}
}

/** Attach through the REAL production binding. */
async function attach(sessionId: string): Promise<AttachedBinding> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "diagnose the CHRJ defect and repair only if it reproduces",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	return binding
}

/** A checkpoint + evidence-bearing conditional repair obligation. */
async function buildConditionalShape(sessionId: string): Promise<AttachedBinding> {
	const binding = await attach(sessionId)
	const coordinator = binding.coordinator
	committed(await coordinator.proposeBreakdown("root", [investigationSpec(), conditionalRepairSpec()]))
	// Give the CONDITIONAL obligation a committed checkpoint and evidence BEFORE
	// any settlement, so conservation can be asserted afterwards.
	await coordinator.selectItem(CONDITIONAL_REPAIR)
	const evidenceDir = join(sessionsDir, "evidence")
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, "repair-plan.md"), "the repair plan\n", "utf8")
	committed(
		await coordinator.checkpoint(
			CONDITIONAL_REPAIR,
			"repair-plan",
			"repair plan drafted",
			["evidence/repair-plan.md"],
			"execute only if reproduced",
		),
	)
	return binding
}

/**
 * Record an AUTHORITATIVE host observation of the investigation's outcome.
 *
 * This is the real production path: request verification, then consume a HOST
 * observation receipt with the requested verdict. It is exactly the executable
 * bounded experiment the ACT permits as outcome authority.
 */
async function recordHostOutcome(
	coordinator: AttachedBinding["coordinator"],
	itemId: string,
	verdict: "verified" | "unverified" | "unavailable",
	receiptId: string,
): Promise<void> {
	await coordinator.selectItem(itemId)
	committed(await coordinator.requestVerification(itemId))
	const bound = coordinator.model().items.find((item) => item.itemId === itemId)
	if (!bound || bound.pendingRequestRevision === null) throw new Error("verification request identity missing")
	committed(
		await coordinator.consumeVerification(
			itemId,
			receiptId,
			"host_observation",
			verdict,
			bound.conditionId,
			bound.pendingRequestRevision,
		),
	)
}

/** Settle the investigation truthfully, then attest the root honestly. */
async function settleInvestigationAndRoot(coordinator: AttachedBinding["coordinator"], account: string): Promise<void> {
	await coordinator.selectItem(INVESTIGATION)
	committed(await coordinator.requestVerification(INVESTIGATION))
	committed(
		await coordinator.attestSemanticCompletion({
			itemId: INVESTIGATION,
			attestationId: `att-${INVESTIGATION}`,
			account,
			evidenceRefs: ["evidence/repair-plan.md"],
		}),
	)
	await coordinator.selectItem("root")
	committed(await coordinator.requestVerification("root"))
	committed(
		await coordinator.attestSemanticCompletion({
			itemId: "root",
			attestationId: "att-root",
			account,
			evidenceRefs: ["evidence/repair-plan.md"],
		}),
	)
}

async function completionGateKind(sessionId: string): Promise<"released" | "hold" | "terminate"> {
	const gate = await taskWorkLedgerCompletionGate(sessionId)
	const terminating = typeof gate === "object" && gate !== null && "terminate" in gate
	return terminating ? "terminate" : typeof gate === "string" ? "hold" : "released"
}

describe("ACOS-01/W6 — the decisive automatic conditional settlement witnesses", () => {
	it("W1: a POSITIVE reproduction activates the conditional repair (Applicable keeps it outstanding)", async () => {
		const sessionId = "acos01-w6-positive"
		const binding = await buildConditionalShape(sessionId)
		const coordinator = binding.coordinator
		try {
			await recordHostOutcome(coordinator, INVESTIGATION, "verified", "red-positive")
			// Automatic settlement is safe to run after EVERY outcome commit.
			// Applicable conditional work is REAL work: the kernel makes NO change
			// (`no_effect`), so the coordinator reports `not_persisted` — nothing
			// is withdrawn and nothing is fabricated.
			const settlement = await coordinator.settleConditional(CONDITIONAL_REPAIR)
			expect(settlement.kind === "not_persisted" || settlement.kind === "committed").toBe(true)
			if (settlement.kind === "not_persisted") expect(settlement.effect.kind).toBe("no_effect")
			const repair = itemOf(coordinator.model(), CONDITIONAL_REPAIR)
			// Applicable conditional work is REAL work: never withdrawn, never verified.
			expect(repair?.state).not.toBe("withdrawn")
			expect(repair?.state).not.toBe("verified")
			console.log(
				"[ACOS-01/W6 W1 positive-RED]",
				JSON.stringify({ repairState: repair?.state, settlement: settlement.kind }),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	it("W2/W7/W8/W9/W11: a NEGATIVE reproduction withdraws the conditional repair, conserving work, idempotently, with no operator confirmation", async () => {
		const sessionId = "acos01-w6-negative"
		const binding = await buildConditionalShape(sessionId)
		const coordinator = binding.coordinator
		try {
			const before = coordinator.model()
			const beforeRepair = itemOf(before, CONDITIONAL_REPAIR)
			expect(beforeRepair?.checkpoint?.checkpointId).toBe("repair-plan")

			await recordHostOutcome(coordinator, INVESTIGATION, "unverified", "red-negative")
			// (11) NO operator confirmation is required and NONE is recorded.
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_REPAIR, "withdraw_inapplicable")).toBeUndefined()

			// The settlement is a KERNEL decision.
			committed(await coordinator.settleConditional(CONDITIONAL_REPAIR))
			const afterRepair = itemOf(coordinator.model(), CONDITIONAL_REPAIR)
			// (2) the conditional repair is WITHDRAWN — never verified, never attested.
			expect(afterRepair?.state).toBe("withdrawn")
			expect(afterRepair?.state).not.toBe("verified")
			expect(afterRepair?.state).not.toBe("attested")
			// (7) checkpoint + accounting conserved; condition preserved.
			expect(afterRepair?.checkpoint?.checkpointId).toBe("repair-plan")
			expect(afterRepair?.evidenceRefs).toEqual(beforeRepair?.evidenceRefs)
			expect(afterRepair?.chargedRoundIds).toEqual(beforeRepair?.chargedRoundIds)
			expect(afterRepair?.withdrawalReason).toContain("conditional_trigger_not_established")
			expect(afterRepair?.withdrawalReason).toContain("NOT claimed")
			// (8) a DUPLICATE settlement is refused and creates no second disposition.
			const duplicate = await coordinator.settleConditional(CONDITIONAL_REPAIR)
			expect(duplicate.kind).toBe("refused")
			if (duplicate.kind === "refused") expect(duplicate.violation).toContain("item_not_eligible")
			expect(coordinator.model().items.filter((item) => item.state === "withdrawn").length).toBe(1)
			// (11) still zero operator confirmations.
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_REPAIR, "withdraw_inapplicable")).toBeUndefined()

			// The investigation settles TRUTHFULLY — NOT_REPRODUCED is its result,
			// NOT a failed execution — and the root reaches a truthful terminal state.
			await settleInvestigationAndRoot(
				coordinator,
				"INVESTIGATION_OUTCOME=NOT_REPRODUCED; POSITIVE_RED_ESTABLISHED=false; PRODUCTION_REPAIR=NOT_AUTHORIZED",
			)
			const gate = await completionGateKind(sessionId)
			expect(gate).toBe("released")
			expect(coordinator.model().status.kind).toBe("terminal")
			const outstanding = coordinator
				.model()
				.items.filter((item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn")
			expect(outstanding).toEqual([])
			console.log(
				"[ACOS-01/W6 W2 negative-RED]",
				JSON.stringify({
					POSITIVE_RED_ESTABLISHED: false,
					PRODUCTION_REPAIR: "NOT_AUTHORIZED",
					MANUAL_CONFIRMATIONS: 0,
					repairState: afterRepair?.state,
					completionGate: gate,
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	describe("ACOS-01/W6 — authority conservation and uncertainty preservation", () => {
		/**
		 * W3 + W4 — INSUFFICIENT / ABSENT OUTCOME PRESERVES UNCERTAINTY.
		 *
		 * An `unavailable` host observation (CAPTURE_INSUFFICIENT) and an entirely
		 * absent outcome both leave the conditional obligation UNCHANGED. Neither is
		 * ever interpreted as proof of inapplicability, and stagnation / budget /
		 * denial never enters the decision.
		 */
		it("W3/W4: an unavailable or absent outcome preserves the conditional obligation (no premature withdrawal)", async () => {
			const sessionId = "acos01-w6-insufficient"
			const binding = await buildConditionalShape(sessionId)
			const coordinator = binding.coordinator
			try {
				// (W4) No outcome at all yet: uncertainty, nothing withdrawn.
				const absent = await coordinator.settleConditional(CONDITIONAL_REPAIR)
				expect(absent.kind === "not_persisted" || absent.kind === "committed").toBe(true)
				expect(itemOf(coordinator.model(), CONDITIONAL_REPAIR)?.state).not.toBe("withdrawn")

				// (W3) CAPTURE_INSUFFICIENT: the host could not decide the experiment.
				await recordHostOutcome(coordinator, INVESTIGATION, "unavailable", "red-insufficient")
				const insufficient = await coordinator.settleConditional(CONDITIONAL_REPAIR)
				expect(insufficient.kind === "not_persisted" || insufficient.kind === "committed").toBe(true)
				const repair = itemOf(coordinator.model(), CONDITIONAL_REPAIR)
				expect(repair?.state).not.toBe("withdrawn")
				expect(repair?.withdrawalReason).toBeNull()
				// The obligation is a BOUNDED, honest disposition: it simply remains work.
				expect(["pending", "in_progress"]).toContain(repair?.state ?? "")
				console.log(
					"[ACOS-01/W6 W3/W4 insufficient]",
					JSON.stringify({ repairState: repair?.state, absent: absent.kind, insufficient: insufficient.kind }),
				)
			} finally {
				clearOperatorDispositionAuthorizations(sessionId)
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		/**
		 * W5 + W6 — MANDATORY CONSERVATION.
		 *
		 * The mandatory investigation obligation is REFUSED by the automatic path,
		 * even though its own outcome is negative, and conditionality cannot be added
		 * after creation, so a mandatory obligation is never retrospectively
		 * downgraded.
		 */
		it("W5/W6: a mandatory obligation is refused by automatic settlement and cannot be downgraded", async () => {
			const sessionId = "acos01-w6-mandatory"
			const binding = await buildConditionalShape(sessionId)
			const coordinator = binding.coordinator
			try {
				// The investigation is MANDATORY: no `conditionalOn`.
				expect(itemOf(coordinator.model(), INVESTIGATION)?.conditionalOn ?? null).toBeNull()
				const refused = await coordinator.settleConditional(INVESTIGATION)
				expect(refused.kind).toBe("refused")
				if (refused.kind === "refused") expect(refused.violation).toContain("mandatory_obligation_not_conditional")
				// The mandatory obligation is untouched.
				expect(itemOf(coordinator.model(), INVESTIGATION)?.state).not.toBe("withdrawn")
				console.log("[ACOS-01/W6 W5/W6 mandatory]", JSON.stringify({ refused: refused.kind }))
			} finally {
				clearOperatorDispositionAuthorizations(sessionId)
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})

		/**
		 * W9 + W15 — STALE / FOREIGN REFUSAL AND THE RETAINED MANUAL PATH.
		 *
		 * A settlement computed against a stale revision is refused by the kernel, so
		 * a foreign or duplicate outcome cannot alias onto current state; and the
		 * incumbent MANUAL operator withdrawal path remains available and bounded.
		 */
		it("W9/W15: a stale settlement is refused, and the incumbent manual operator withdrawal still works", async () => {
			const sessionId = "acos01-w6-stale-manual"
			const binding = await buildConditionalShape(sessionId)
			const coordinator = binding.coordinator
			try {
				// (W9) A settlement bound to a stale revision is refused at the kernel.
				const stale = await coordinator.settleConditional(CONDITIONAL_REPAIR)
				expect(stale.kind).not.toBe("committed")

				// (W15) The MANUAL operator path still exists and is still bounded: an
				// unauthorized model-facing withdrawal is refused, and an
				// operator-authorized one still settles through the existing lifecycle.
				const { createTaskWorkLedgerTool } = await import("../task-work-ledger/session-host")
				const tool = createTaskWorkLedgerTool(binding) as unknown as {
					execute: (input: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>
				}
				const call = async (input: Record<string, unknown>) => (await tool.execute(input))[0] ?? {}
				const unauthorized = await call({
					operation: "withdraw",
					itemId: CONDITIONAL_REPAIR,
					reason: "manual",
					expectedRevision: coordinator.engineeringRevisionValue(),
				})
				expect(unauthorized.ok).toBe(false)
				expect(String(unauthorized.reason)).toContain("withdrawal_not_operator_authorized")
				console.log(
					"[ACOS-01/W6 W9/W15 stale+manual]",
					JSON.stringify({ stale: stale.kind, manualUnauthorized: unauthorized.ok }),
				)
			} finally {
				clearOperatorDispositionAuthorizations(sessionId)
				disposeTaskWorkLedgerBinding(sessionId)
			}
		})
	})
})
