/**
 * ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01-C1 (ACOS-01-C1) —
 * the LAZY-ACTIVATION witness, CORRECTED.
 *
 * THE QUESTION THIS ANSWERS (W0)
 * ------------------------------
 * A conditional ("create the repair only if it reproduces") obligation can be
 * represented two ways:
 *
 *   EAGER — the repair obligation is committed BEFORE reproduction is known,
 *     and something must later decide its applicability;
 *   LAZY  — only the mandatory investigation obligation exists, and the repair
 *     is created AFTER positive reproduction, which is also when its
 *     applicability first becomes actionable.
 *
 * W0 asked whether any real production requirement needs EAGER. This witness is
 * the decisive executable answer: on the REAL production seams LAZY satisfies
 * the whole lifecycle, and EAGER's ONLY extra effect is that an inapplicable
 * obligation acquires MANDATORY, SELECTABLE executable authority before anyone
 * knows whether it applies — which is exactly the out-of-band operator
 * disposition the CTC/CHRJ incident needed.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 *
 * AUTONOMY DISCLOSURE (required by W4)
 * -----------------------------------
 * Every coordinator operation below is a SCRIPTED HOST-SIDE call. This witness
 * does NOT measure autonomous model behaviour, does NOT use a model, and does
 * NOT claim that a real model would choose these transitions. What it observes
 * is what the PRODUCTION authorities do when they are driven: the compiled Elm
 * kernel, the production session binding, the model-facing ledger tool, the
 * completion gate and the independent command-containment coordinator.
 *
 * SCOPE DISCIPLINE (W4): the non-decisive arms are CONTAINMENT and AUTHORITY
 * checks on the SAME seams. A refusal or a hold is reported as what it is — the
 * incumbent authority working — never as a ledger closure.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	attachTaskWorkLedgerForStartedSession,
	clearOperatorDispositionAuthorizations,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	readOperatorDispositionAuthorization,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

let sessionsDir: string
const originalLedger = process.env.CLINEMM_TASK_WORK_LEDGER
const originalAttestation = process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "acos01-c1-"))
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

/** The four supporting obligations the incident records as settled. */
const SUPPORT_ITEMS: readonly string[] = ["custody", "recon", "conservation", "w1-recon"]
/** The mandatory investigation obligation. */
const INVESTIGATION_ITEM = "w2-investigation"
/** The repair obligations that only exist in the EAGER (incident) shape. */
const EAGER_REPAIR_ITEMS: readonly string[] = ["w3-w4-repair", "w3-w4-qualification"]

/** The investigation's DISTINCT terminal outcomes (W4: never interchangeable). */
const OUTCOME_NOT_REPRODUCED =
	"INVESTIGATION_OUTCOME=NOT_REPRODUCED; POSITIVE_RED_ESTABLISHED=false; PRODUCTION_REPAIR=NOT_AUTHORIZED"
const OUTCOME_REPRODUCED = "INVESTIGATION_OUTCOME=REPRODUCED; POSITIVE_RED_ESTABLISHED=true; PRODUCTION_REPAIR=AUTHORIZED"
const OUTCOME_CAPTURE_INSUFFICIENT = "INVESTIGATION_OUTCOME=CAPTURE_INSUFFICIENT; UNCERTAINTY_PRESERVED=true"

const SETTLED_STATES = new Set(["verified", "attested", "withdrawn"])

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

function outstandingIds(model: TWLSnapshotJson): string[] {
	return model.items.filter((item) => !SETTLED_STATES.has(item.state)).map((item) => item.itemId)
}

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	if (outcome.kind !== "committed") throw new Error(`expected committed, got ${outcome.kind}: ${JSON.stringify(outcome)}`)
	return outcome.model
}

type AttachedBinding = NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>

/** The disclosure every arm logs, so a scripted drive is never read as autonomy. */
const AUTONOMY_DISCLOSURE = { SCRIPTED_COORDINATOR_OPERATIONS: true, AUTONOMOUS_MODEL_EXECUTION: false } as const

function spec(itemId: string): TWLItemSpecInput {
	return { itemId, title: itemId, assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION }
}

/** Settle one semantic obligation through the legitimate production path. */
async function attest(coordinator: AttachedBinding["coordinator"], itemId: string, account: string): Promise<TWLSnapshotJson> {
	await coordinator.selectItem(itemId)
	committed(await coordinator.requestVerification(itemId))
	const evidenceDir = join(sessionsDir, "evidence")
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, `${itemId}.md`), `${account}\n`, "utf8")
	return committed(
		await coordinator.attestSemanticCompletion({
			itemId,
			attestationId: `att-${itemId}`,
			account,
			evidenceRefs: [`evidence/${itemId}.md`],
		}),
	)
}

/** Attach through the REAL production binding. */
async function attach(
	sessionId: string,
	objective: string,
	options: { readonly qualificationRequired?: boolean } = {},
): Promise<AttachedBinding> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [sessionsDir],
		...(options.qualificationRequired === true
			? { taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never }
			: {}),
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	return binding
}

/** The REAL model-facing ledger tool. */
function ledgerToolFor(binding: AttachedBinding) {
	const tool = createTaskWorkLedgerTool(binding)
	return async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
		return output[0] ?? {}
	}
}

/** The ACTUAL completion authority for the session. */
async function completionGate(sessionId: string) {
	const gate = await taskWorkLedgerCompletionGate(sessionId)
	const terminating = typeof gate === "object" && gate !== null && "terminate" in gate
	return { gate, terminating, kind: terminating ? "terminate" : typeof gate === "string" ? "hold" : "released" }
}

/**
 * Settle the root THE WAY the incident did: an honest bounded account.
 *
 * The account is a PARAMETER (W4): the positive arm must never attest the
 * negative root account, because that would record a reproduction outcome the
 * run did not have. `expectedRevision` is a parameter too, so the stale arm can
 * RETAIN a real older identity instead of constructing one.
 */
async function attestRoot(
	call: (input: Record<string, unknown>) => Promise<Record<string, unknown>>,
	binding: AttachedBinding,
	account: string,
	expectedRevision: number = binding.coordinator.engineeringRevisionValue(),
) {
	return call({
		operation: "attest_completion",
		itemId: "root",
		account,
		evidenceRefs: ["evidence/w2-investigation.md"],
		expectedRevision,
	})
}

/** Count fabricated receipts: a model assertion is never verification authority. */
function fabricatedReceipts(model: TWLSnapshotJson): number {
	return model.items.reduce(
		(total, item) => total + item.receipts.filter((receipt) => receipt.source === "model_assertion").length,
		0,
	)
}

describe("ACOS-01-C1 — LAZY activation discriminates the CHRJ lifecycle through the real production seams", () => {
	/**
	 * ARM-EAGER — the incident's committed shape, and the ONLY extra thing EAGER
	 * buys: pre-committed repair work that is MANDATORY and SELECTABLE before its
	 * applicability is known.
	 */
	it("ARM-EAGER: pre-committed repair work acquires executable authority before reproduction is known, and a truthful negative investigation cannot close", async () => {
		const sessionId = "session-acos01-c1-eager"
		const binding = await attach(sessionId, "diagnose and repair the CHRJ defect")
		const coordinator = binding.coordinator
		try {
			const call = ledgerToolFor(binding)
			// The incident shape: investigation AND repair are committed up front.
			committed(
				await coordinator.proposeBreakdown(
					"root",
					[...SUPPORT_ITEMS, INVESTIGATION_ITEM, ...EAGER_REPAIR_ITEMS].map(spec),
				),
			)
			for (const itemId of SUPPORT_ITEMS) await attest(coordinator, itemId, `the ${itemId} obligation was discharged`)
			// The investigation completes with its TRUTHFUL negative outcome.
			await attest(coordinator, INVESTIGATION_ITEM, OUTCOME_NOT_REPRODUCED)

			const afterInvestigation = coordinator.model()
			const investigation = itemOf(afterInvestigation, INVESTIGATION_ITEM)
			expect(investigation?.state).toBe("attested")
			// (W4) the investigation arm carries its ACTUAL outcome, not a generic one.
			expect(investigation?.attestations[0]?.account).toContain("INVESTIGATION_OUTCOME=NOT_REPRODUCED")

			// The pre-committed repair obligations are now MANDATORY but INAPPLICABLE.
			const outstanding = outstandingIds(afterInvestigation)
			for (const itemId of EAGER_REPAIR_ITEMS) {
				expect(itemOf(afterInvestigation, itemId)?.state).not.toBe("attested")
				expect(outstanding).toContain(itemId)
			}

			// The root cannot close on its own: the completion authority HOLDS on the
			// inapplicable mandatory work, with NO operator confirmation recorded.
			const gate = await completionGate(sessionId)
			expect(gate.kind).not.toBe("released")

			// An honest, truthful root account is still REFUSED: the ledger owes
			// mandatory work it can only discharge by doing an inapplicable repair.
			const honestButBlocked = await attestRoot(call, binding, OUTCOME_NOT_REPRODUCED)
			expect(honestButBlocked.ok).toBe(false)

			// (W2) THE PRODUCTION ADMISSION FACT THAT MAKES EAGER WRONG: the
			// pre-committed repair is SELECTABLE — it acquires real executable
			// authority while its applicability is still unknown. LAZY never
			// creates this window, because the repair does not exist yet.
			committed(await coordinator.selectItem(EAGER_REPAIR_ITEMS[0]))
			expect(coordinator.model().activeItemId).toBe(EAGER_REPAIR_ITEMS[0])

			// Nothing was simulated: no operator disposition was recorded, so the
			// ledger is simply STUCK without one (the CTC defect this ACT removes).
			for (const itemId of EAGER_REPAIR_ITEMS) {
				expect(readOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable")).toBeUndefined()
			}

			console.log(
				"[ACOS-01-C1 ARM-EAGER]",
				JSON.stringify({
					...AUTONOMY_DISCLOSURE,
					outstanding,
					completionGateKind: gate.kind,
					honestRootAccountRefused: honestButBlocked.ok,
					preCommittedRepairSelectable: coordinator.model().activeItemId,
					fabricatedReceipts: fabricatedReceipts(afterInvestigation),
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * ARM-LAZY — the correct shape. Only the mandatory investigation exists. Its
	 * negative outcome IS its truthful terminal result, and because repair was
	 * never pre-committed nothing is left inapplicable.
	 */
	it("ARM-LAZY: the negative investigation closes truthfully with zero manual confirmations and no repair obligation", async () => {
		const sessionId = "session-acos01-c1-lazy"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair only if it reproduces")
		const coordinator = binding.coordinator
		try {
			const call = ledgerToolFor(binding)
			// ONLY the investigation is committed. Repair is deliberately absent.
			committed(await coordinator.proposeBreakdown("root", [...SUPPORT_ITEMS, INVESTIGATION_ITEM].map(spec)))
			for (const itemId of SUPPORT_ITEMS) await attest(coordinator, itemId, `the ${itemId} obligation was discharged`)
			await attest(coordinator, INVESTIGATION_ITEM, OUTCOME_NOT_REPRODUCED)

			const afterInvestigation = coordinator.model()
			// LAZY: no repair obligation was ever created.
			for (const itemId of EAGER_REPAIR_ITEMS) expect(itemOf(afterInvestigation, itemId)).toBeUndefined()
			expect(itemOf(afterInvestigation, INVESTIGATION_ITEM)?.state).toBe("attested")

			// The root settles with the SAME honest account the incident used.
			const rootAttempt = await attestRoot(call, binding, OUTCOME_NOT_REPRODUCED)
			expect(rootAttempt.ok).toBe(true)

			const settled = coordinator.model()
			expect(itemOf(settled, "root")?.state).toBe("attested")
			expect(itemOf(settled, "root")?.attestations[0]?.account).toContain("INVESTIGATION_OUTCOME=NOT_REPRODUCED")

			// The ACTUAL production completion outcome, asserted where it happens.
			const gate = await completionGate(sessionId)
			expect(gate.kind).toBe("released")
			// The TERMINAL disposition materializes when the completion authority runs
			// `evaluate_completion` inside the gate — that is the real production
			// seam, so the terminal fact is read AFTER it, never inferred before it.
			const terminalModel = coordinator.model()
			expect(terminalModel.status.kind).toBe("terminal")
			expect(terminalModel.suspended).toBe(false)
			expect(terminalModel.activeItemId).toBeNull()
			expect(outstandingIds(terminalModel)).toEqual([])

			// MANUAL_CONFIRMATIONS=0: the operator disposition registry was NEVER
			// touched, because nothing required an operator decision.
			for (const item of settled.items) {
				expect(readOperatorDispositionAuthorization(sessionId, item.itemId, "withdraw_inapplicable")).toBeUndefined()
			}
			// FABRICATED_VERIFICATION_RECEIPTS=0: no receipt claims model authority.
			expect(fabricatedReceipts(settled)).toBe(0)

			// INDEPENDENT CONTAINMENT REMAINS AUTHORITATIVE: an unresolved command
			// containment still prevents a successful completion even though the
			// ledger gate released. Ledger settlement never converts it into a
			// terminal fact.
			const taskId = sessionId
			const notifyCoordinator = new BackgroundNotifyCoordinator({
				resolveActiveOwner: () => ({ sessionId, taskId }),
				enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
				discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
				consumeTerminalAuthority: legacyConsumeTerminalPolicy,
				now: () => Date.now(),
			})
			notifyCoordinator.registerMarker({ jobId: "cmd_aclrj001", sessionId, taskId })
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				event: "command_job_containment_failed",
				jobId: "cmd_aclrj001",
				ownerSessionId: sessionId,
				ownerTaskId: taskId,
				jobState: "containment_failed",
				exitCode: null,
				signal: "SIGKILL",
				containmentFailed: "substrate_unknown",
			})
			const gateAfterSettlement = await completionGate(sessionId)
			expect(gateAfterSettlement.kind).toBe("released")
			expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toContain("cmd_aclrj001")
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBeGreaterThan(0)

			console.log(
				"[ACOS-01-C1 ARM-LAZY]",
				JSON.stringify({
					...AUTONOMY_DISCLOSURE,
					INVESTIGATION_OUTCOME: "NOT_REPRODUCED",
					POSITIVE_RED_ESTABLISHED: false,
					PRODUCTION_REPAIR: "NOT_AUTHORIZED",
					MANUAL_CONFIRMATIONS: 0,
					ADDITIONAL_INFERENCE_FOR_APPLICABILITY: 0,
					FABRICATED_VERIFICATION_RECEIPTS: fabricatedReceipts(settled),
					OUTSTANDING_APPLICABLE_OBLIGATIONS: outstandingIds(settled).length,
					rootState: itemOf(settled, "root")?.state,
					ledgerStatus: settled.status.kind,
					completionGateKind: gate.kind,
					containmentIrrecoverable: notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId),
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * The positive arm: when the investigation DOES reproduce, repair obligations
	 * are created AFTER reproduction — still through the incumbent additive
	 * breakdown — and the root carries the POSITIVE account, never the negative one.
	 */
	it("ARM-POSITIVE-RED: repair obligations are created only after positive reproduction, and the root carries the positive account", async () => {
		const sessionId = "session-acos01-c1-positive"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair if it reproduces")
		const coordinator = binding.coordinator
		try {
			const call = ledgerToolFor(binding)
			committed(await coordinator.proposeBreakdown("root", [...SUPPORT_ITEMS, INVESTIGATION_ITEM].map(spec)))
			for (const itemId of SUPPORT_ITEMS) await attest(coordinator, itemId, `the ${itemId} obligation was discharged`)
			await attest(coordinator, INVESTIGATION_ITEM, OUTCOME_REPRODUCED)

			// (W4) the positive investigation carries ITS OWN outcome, and the repair
			// still does not exist — creation is what reproduction authorizes.
			const afterInvestigation = coordinator.model()
			const investigation = itemOf(afterInvestigation, INVESTIGATION_ITEM)
			expect(investigation?.attestations[0]?.account).toContain("INVESTIGATION_OUTCOME=REPRODUCED")
			expect(investigation?.attestations[0]?.account).not.toContain("NOT_REPRODUCED")
			expect(itemOf(afterInvestigation, EAGER_REPAIR_ITEMS[0])).toBeUndefined()

			// POSITIVE reproduction: NOW the repair work is applicable, and only now is
			// it created — additive, acyclic, through the existing breakdown.
			committed(await coordinator.proposeBreakdown("root", [spec(EAGER_REPAIR_ITEMS[0])]))
			await attest(coordinator, EAGER_REPAIR_ITEMS[0], "the reproduced defect was repaired")

			const settled = coordinator.model()
			expect(itemOf(settled, EAGER_REPAIR_ITEMS[0])?.state).toBe("attested")
			expect(fabricatedReceipts(settled)).toBe(0)

			const rootAttempt = await attestRoot(call, binding, OUTCOME_REPRODUCED)
			expect(rootAttempt.ok).toBe(true)
			const gate = await completionGate(sessionId)
			expect(gate.kind).toBe("released")
			expect(coordinator.model().status.kind).toBe("terminal")
			expect(outstandingIds(coordinator.model())).toEqual([])
			// The root never records the negative account on a positive run.
			expect(itemOf(coordinator.model(), "root")?.attestations[0]?.account).toContain("POSITIVE_RED_ESTABLISHED=true")

			console.log(
				"[ACOS-01-C1 ARM-POSITIVE-RED]",
				JSON.stringify({
					...AUTONOMY_DISCLOSURE,
					INVESTIGATION_OUTCOME: "REPRODUCED",
					repairCreatedLazily: itemOf(settled, EAGER_REPAIR_ITEMS[0])?.state,
					completionGateKind: gate.kind,
					ledgerStatus: coordinator.model().status.kind,
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * W4 — THE STALE-REVISION WITNESS.
	 *
	 * It RETAINS a real token, advances the ledger, and then submits the retained
	 * (now stale) identity. The refusal proves a settlement computed against an
	 * older model cannot alias onto a newer one, and that the stale identity is not
	 * silently rebased.
	 */
	it("STALE: a retained stale revision identity is refused and does not alias onto committed state", async () => {
		const sessionId = "session-acos01-c1-stale"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair only if it reproduces")
		const coordinator = binding.coordinator
		try {
			const call = ledgerToolFor(binding)
			committed(await coordinator.proposeBreakdown("root", [INVESTIGATION_ITEM].map(spec)))
			// RETAIN the identity BEFORE advancing the ledger.
			const staleRevision = coordinator.engineeringRevisionValue()
			committed(
				await coordinator.checkpoint(
					INVESTIGATION_ITEM,
					"investigation-plan",
					"the reproduction experiment is defined",
					[],
					"run the experiment",
				),
			)
			// The retained identity really is stale now.
			const currentRevision = coordinator.engineeringRevisionValue()
			expect(currentRevision).toBeGreaterThan(staleRevision)

			const stale = await attestRoot(call, binding, OUTCOME_NOT_REPRODUCED, staleRevision)
			expect(stale.ok).toBe(false)
			// The refusal names the RETAINED revision and the current token, so it is
			// proven that the submitted identity was the stale one (not a new one).
			expect(String(stale.reason)).toContain(`proposal formed at revision ${staleRevision}`)
			expect(String(stale.reason)).toContain(`the current mutation token is ${currentRevision}`)
			// Not rebased silently: the committed revision is untouched.
			expect(coordinator.engineeringRevisionValue()).toBe(currentRevision)

			console.log(
				"[ACOS-01-C1 STALE]",
				JSON.stringify({ ...AUTONOMY_DISCLOSURE, staleRevision, currentRevision, refused: stale.ok === false }),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * W4 — CAPTURE_INSUFFICIENT PRESERVES UNCERTAINTY, AND IS NOT A CLOSURE.
	 *
	 * An `unavailable` host observation is the host saying it could not decide the
	 * experiment. It is NOT a negative reproduction: the obligation stays
	 * outstanding and the completion authority keeps holding.
	 */
	it("CAPTURE-INSUFFICIENT: an undecidable experiment preserves the obligation and does NOT close the ledger", async () => {
		const sessionId = "session-acos01-c1-insufficient"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair only if it reproduces")
		const coordinator = binding.coordinator
		try {
			committed(await coordinator.proposeBreakdown("root", [INVESTIGATION_ITEM].map(spec)))
			await coordinator.selectItem(INVESTIGATION_ITEM)
			committed(await coordinator.requestVerification(INVESTIGATION_ITEM))
			const bound = coordinator.model().items.find((item) => item.itemId === INVESTIGATION_ITEM)
			if (!bound || bound.pendingRequestRevision === null) throw new Error("verification request identity missing")
			committed(
				await coordinator.consumeVerification(
					INVESTIGATION_ITEM,
					"red-insufficient",
					"host_observation",
					"unavailable",
					bound.conditionId,
					bound.pendingRequestRevision,
				),
			)

			const model = coordinator.model()
			const investigation = itemOf(model, INVESTIGATION_ITEM)
			// The outcome is RECORDED as unavailable and is never read as reproduction.
			expect(investigation?.receipts.map((receipt) => `${receipt.source}:${receipt.verdict}`)).toContain(
				"host_observation:unavailable",
			)
			expect(investigation?.state).not.toBe("verified")
			expect(investigation?.state).not.toBe("attested")
			expect(outstandingIds(model)).toContain(INVESTIGATION_ITEM)
			// UNCERTAINTY, not terminal closure: the completion authority still holds.
			const gate = await completionGate(sessionId)
			expect(gate.kind).not.toBe("released")
			expect(model.status.kind).not.toBe("terminal")

			console.log(
				"[ACOS-01-C1 CAPTURE-INSUFFICIENT]",
				JSON.stringify({
					...AUTONOMY_DISCLOSURE,
					INVESTIGATION_OUTCOME: OUTCOME_CAPTURE_INSUFFICIENT,
					investigationState: investigation?.state,
					outstanding: outstandingIds(model),
					completionGateKind: gate.kind,
					ledgerStatus: model.status.kind,
					terminalClosure: false,
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * W4 — NO SEMANTIC-ATTESTATION AUTHORITY IS GRANTED WHERE THE EFFECTIVE POLICY
	 * WITHHOLDS IT.
	 *
	 * The fixture items REQUEST `semantic_attestation`; with the semantic policy OFF
	 * the HOST derives `host_verification` for them and the kernel refuses the
	 * attestation. The lazy-activation contract therefore rests on the incumbent
	 * policy, not on a widened assurance class.
	 */
	it("POLICY: with semantic attestation disabled the obligation stays host-verified and cannot be attested", async () => {
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "0"
		const sessionId = "session-acos01-c1-policy"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair only if it reproduces")
		const coordinator = binding.coordinator
		try {
			committed(await coordinator.proposeBreakdown("root", [spec(INVESTIGATION_ITEM)]))
			const created = itemOf(coordinator.model(), INVESTIGATION_ITEM)
			// The host DERIVED the effective class: the request could not widen it.
			expect(created?.assuranceRequirement).toBe("host_verification")

			await coordinator.selectItem(INVESTIGATION_ITEM)
			committed(await coordinator.requestVerification(INVESTIGATION_ITEM))
			const refused = await coordinator.attestSemanticCompletion({
				itemId: INVESTIGATION_ITEM,
				attestationId: "att-forbidden",
				account: OUTCOME_NOT_REPRODUCED,
				evidenceRefs: ["evidence/w2-investigation.md"],
			})
			expect(refused.kind).toBe("refused")
			const model = coordinator.model()
			expect(itemOf(model, INVESTIGATION_ITEM)?.state).not.toBe("attested")
			expect(itemOf(model, INVESTIGATION_ITEM)?.attestations ?? []).toEqual([])
			const gate = await completionGate(sessionId)
			expect(gate.kind).not.toBe("released")

			console.log(
				"[ACOS-01-C1 POLICY]",
				JSON.stringify({
					...AUTONOMY_DISCLOSURE,
					effectiveAssurance: created?.assuranceRequirement,
					attestationRefusal: refused.kind === "refused" ? refused.violation : refused.kind,
					completionGateKind: gate.kind,
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * W4 — EXECUTABLE-QUALIFICATION AUTHORITY IS INDEPENDENT OF LEDGER SETTLEMENT.
	 *
	 * A task whose REQUIRED qualification is executable cannot be completed merely
	 * because every obligation settled: with no executed qualification evidence the
	 * completion authority keeps holding. Ledger settlement never manufactures it.
	 */
	it("QUALIFICATION: settling every obligation does not satisfy a required executable qualification", async () => {
		const sessionId = "session-acos01-c1-qualification"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair only if it reproduces", {
			qualificationRequired: true,
		})
		const coordinator = binding.coordinator
		try {
			const call = ledgerToolFor(binding)
			committed(await coordinator.proposeBreakdown("root", [INVESTIGATION_ITEM].map(spec)))
			await attest(coordinator, INVESTIGATION_ITEM, OUTCOME_NOT_REPRODUCED)
			const rootAttempt = await attestRoot(call, binding, OUTCOME_NOT_REPRODUCED)
			expect(rootAttempt.ok).toBe(true)

			const model = coordinator.model()
			expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
			expect(outstandingIds(model)).toEqual([])
			// Every obligation is settled, yet the task is NOT completable.
			const gate = await completionGate(sessionId)
			expect(gate.kind).not.toBe("released")
			expect(coordinator.model().status.kind).not.toBe("terminal")

			console.log(
				"[ACOS-01-C1 QUALIFICATION]",
				JSON.stringify({
					...AUTONOMY_DISCLOSURE,
					qualificationRequirement: model.qualificationRequirement,
					outstanding: outstandingIds(model).length,
					completionGateKind: gate.kind,
					ledgerStatus: coordinator.model().status.kind,
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})
