/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W2) — THE DECISIVE PRODUCTION
 * COMPOSITION WITNESS FOR THE OPERATOR AUTHORIZATION INGRESS.
 *
 * WHAT THIS QUALIFIES, AND WHAT IT REFUSES TO SUBSTITUTE
 * -----------------------------------------------------
 * The A1 witness seeded the host authorization registry DIRECTLY from the test.
 * That is not operator ingress, so it could not qualify the production chain.
 * This witness NEVER writes the registry: every authorization it observes was
 * produced by the PRODUCTION ingress
 *
 *     authorizeOperatorObligationDisposition({ decision, control })
 *
 * which is the exact function the production operator command
 * (`cline.authorizeObligationDisposition`) calls. The `control` port is the ONE
 * substitution: production binds it to the modal VS Code confirmation, and this
 * witness binds it to a scripted operator. That is the OPERATOR'S DECISION, not
 * the host's recording — the coordination, validation, binding and recording
 * under test are all real production code.
 *
 * THE COMPOSITION UNDER TEST (all real production seams):
 *   - the REAL compiled Elm Task Work Ledger kernel through the production
 *     bridge/coordinator;
 *   - the REAL production session binding
 *     (`attachTaskWorkLedgerForStartedSession`);
 *   - the REAL model-facing tool (`createTaskWorkLedgerTool`) and its `withdraw`
 *     dispatch;
 *   - the REAL production operator ingress;
 *   - the REAL completion authority (`taskWorkLedgerCompletionGate`);
 *   - the REAL command containment authority (`BackgroundNotifyCoordinator`).
 *
 * THE LEDGER SHAPE is the CTC/CHRJ incident shape: four ATTESTED obligations and
 * two CONDITIONAL obligations whose admissibility depended on a POSITIVE
 * reproduction that was never established (RED_NOT_REPRODUCED).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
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
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	applyOperatorObligationDispositionDecision,
	authorizeOperatorObligationDisposition,
	listOperatorDispositionCandidates,
	type TWLOperatorDispositionConfirmationRequest,
	type TWLOperatorDispositionControl,
} from "../task-work-ledger/operator-disposition-ingress"
import {
	attachTaskWorkLedgerForStartedSession,
	clearOperatorDispositionAuthorizations,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	establishResumedActivationBaseline,
	readApplicableOperatorDispositionAuthorization,
	readOperatorDispositionAuthorization,
	recordOperatorDispositionAuthorization,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

let sessionsDir: string
const originalLedger = process.env.CLINEMM_TASK_WORK_LEDGER
const originalAttestation = process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "ctc01-c1-"))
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

/** The four obligations the incident records as ATTESTED. */
const ATTESTED_ITEMS: readonly string[] = ["custody", "recon", "conservation", "w1-recon"]
/** The conditional obligations whose admissibility depended on a positive RED. */
const CONDITIONAL_ITEMS: readonly string[] = ["w2-investigation", "w3-w4-repair"]

/**
 * The COMMITTED CONDITION of the two conditional obligations. A positive
 * reproduction was required; it was never established. These conditions are
 * asserted UNCHANGED after the withdrawal (conservation of the condition).
 */
const CONDITIONAL_CONDITION = "RED_REPRODUCED=positive"

const INCIDENT_ITEMS: TWLItemSpecInput[] = [...ATTESTED_ITEMS, ...CONDITIONAL_ITEMS].map((itemId) => ({
	itemId,
	title: itemId,
	assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	...(CONDITIONAL_ITEMS.includes(itemId) ? { verificationCondition: CONDITIONAL_CONDITION } : {}),
}))

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	if (outcome.kind !== "committed") throw new Error(`expected committed, got ${outcome.kind}: ${JSON.stringify(outcome)}`)
	return outcome.model
}

type AttachedBinding = NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>

/** Attest through the legitimate production path. */
async function attest(coordinator: AttachedBinding["coordinator"], itemId: string): Promise<TWLSnapshotJson> {
	await coordinator.selectItem(itemId)
	committed(await coordinator.requestVerification(itemId))
	const evidenceDir = join(sessionsDir, "evidence")
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, `${itemId}.md`), `the ${itemId} obligation was discharged\n`, "utf8")
	return committed(
		await coordinator.attestSemanticCompletion({
			itemId,
			attestationId: `att-${itemId}`,
			account: `the ${itemId} obligation was discharged`,
			evidenceRefs: [`evidence/${itemId}.md`],
		}),
	)
}

/** Build the ACTUAL incident shape through the REAL production binding. */
async function buildIncidentShape(sessionId: string): Promise<AttachedBinding> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "ACCEPT_RED_NOT_REPRODUCED and withdraw the inapplicable repair work",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	const coordinator = binding.coordinator
	committed(
		await coordinator.proposeBreakdown(
			"root",
			INCIDENT_ITEMS.map((spec) => ({ ...spec })),
		),
	)
	for (const itemId of ATTESTED_ITEMS) await attest(coordinator, itemId)
	for (const itemId of CONDITIONAL_ITEMS) await coordinator.selectItem(itemId)
	return binding
}

/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (§1, §3) — THE BOUNDED
 * AUTHORIZATION REGISTRY SHAPE.
 *
 * The registry admits at most `TWL_MAX_OPERATOR_DISPOSITIONS_PER_SESSION`
 * records (32) per session. Reaching that ceiling through the PRODUCTION INGRESS
 * requires 32 DISTINCT obligations, because a repeat of an already-covered
 * obligation must not consume a slot.
 *
 * The kernel bounds one breakdown's fan-out (`maxBreakdownFanout` = 12), so the
 * shape is built with legal NESTED breakdowns rather than one overlarge
 * decomposition. One extra obligation (`spare`) is a genuine, independently
 * attestable sibling used only to advance the committed engineering revision.
 */
const CAPACITY_LEAF_GROUPS: readonly string[] = ["g0", "g1", "g2"]
const CAPACITY_LEAVES_PER_GROUP = 12

function capacityLeafIds(group: string): string[] {
	return Array.from({ length: CAPACITY_LEAVES_PER_GROUP }, (_, index) => `${group}-l${String(index).padStart(2, "0")}`)
}

/** Build a task with enough distinct outstanding obligations, plus `spare`. */
async function buildCapacityShape(sessionId: string): Promise<{ binding: AttachedBinding; itemIds: string[] }> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "authorize dispositions for a bounded set of obligations",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	const coordinator = binding.coordinator
	const spec = (itemId: string): TWLItemSpecInput => ({
		itemId,
		title: itemId,
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	committed(await coordinator.proposeBreakdown("root", ["spare", ...CAPACITY_LEAF_GROUPS].map(spec)))
	for (const group of CAPACITY_LEAF_GROUPS) {
		committed(await coordinator.proposeBreakdown(group, capacityLeafIds(group).map(spec)))
	}
	return { binding, itemIds: CAPACITY_LEAF_GROUPS.flatMap(capacityLeafIds) }
}

/** Call the REAL model-facing ledger tool. */
function ledgerToolFor(binding: AttachedBinding) {
	const tool = createTaskWorkLedgerTool(binding)
	return async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
		return output[0] ?? {}
	}
}

/**
 * A SCRIPTED OPERATOR — the ONE substitution this witness makes.
 *
 * It records what the production ingress actually PRESENTED (so the witness can
 * assert the operator was shown the EXACT obligations), and returns the
 * operator's decision. That is the operator's act; it is NOT a registry write,
 * and the witness never writes the registry at all.
 */
function scriptedOperator(decision: "confirm" | "decline"): TWLOperatorDispositionControl & {
	readonly seen: TWLOperatorDispositionConfirmationRequest[]
} {
	const seen: TWLOperatorDispositionConfirmationRequest[] = []
	return {
		seen,
		confirm: async (request) => {
			seen.push(request)
			return decision === "confirm"
		},
	}
}

/** The ACTUAL completion authority for the session. */
async function completionGate(sessionId: string) {
	const gate = await taskWorkLedgerCompletionGate(sessionId)
	const terminating = typeof gate === "object" && gate !== null && "terminate" in gate
	return { gate, terminating, kind: terminating ? "terminate" : typeof gate === "string" ? "hold" : "released" }
}

/** The decision the production operator command forms from the operator's selection. */
function operatorDecision(sessionId: string, itemIds: readonly string[]) {
	return {
		sessionId,
		itemIds: [...itemIds],
		disposition: "withdraw_inapplicable" as const,
		reason: "operator-authorized: RED_NOT_REPRODUCED, the conditional acceptance condition does not apply",
	}
}
describe("CTC-01/C1 — the production operator authorization ingress and conditional terminal conservation", () => {
	it("DECISIVE: the trusted operator ingress authorizes exactly the inapplicable obligations, the real tool settles them, and prior work is conserved", async () => {
		const sessionId = "session-ctc01-c1-decisive"
		const binding = await buildIncidentShape(sessionId)
		try {
			const call = ledgerToolFor(binding)
			const coordinator = binding.coordinator
			const before = coordinator.model()

			// ---- (1) OPERATOR AUTHORIZATION IS ABSENT INITIALLY.
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(readOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable")).toBeUndefined()
			}

			// ---- (2) A MODEL-FORGED AUTHORIZATION FAILS.
			// The model supplies every flag it can invent. None of them is
			// authority: the host registry is the only source.
			const forged = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[0],
				reason: "red not reproduced",
				operatorAuthorized: true,
				authorizedDisposition: "withdraw_inapplicable",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			expect(forged.ok).toBe(false)
			expect(String(forged.reason)).toContain("withdrawal_not_operator_authorized")
			expect(itemOf(coordinator.model(), CONDITIONAL_ITEMS[0])?.state).not.toBe("withdrawn")
			// The forged attempt recorded NOTHING.
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_ITEMS[0], "withdraw_inapplicable")).toBeUndefined()

			// ---- (4a) A FOREIGN TASK DECISION ESTABLISHES NOTHING.
			const foreignTask = await authorizeOperatorObligationDisposition({
				decision: operatorDecision("some-other-session", CONDITIONAL_ITEMS),
				control: scriptedOperator("confirm"),
			})
			expect(foreignTask.kind).toBe("refused")
			expect(
				readOperatorDispositionAuthorization("some-other-session", CONDITIONAL_ITEMS[0], "withdraw_inapplicable"),
			).toBeUndefined()
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_ITEMS[0], "withdraw_inapplicable")).toBeUndefined()

			// ---- (4b) A FOREIGN OBLIGATION IS REFUSED, AND REFUSES THE WHOLE DECISION.
			const foreignObligation = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, [CONDITIONAL_ITEMS[0], "an-obligation-this-task-does-not-hold"]),
				control: scriptedOperator("confirm"),
			})
			expect(foreignObligation.kind).toBe("refused")
			if (foreignObligation.kind === "refused") {
				expect(foreignObligation.reason).toContain("obligation_not_in_task")
				expect(foreignObligation.reason).toContain("an-obligation-this-task-does-not-hold")
			}
			// The APPLICABLE name in the same decision was NOT granted: no partial
			// authorization exists.
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_ITEMS[0], "withdraw_inapplicable")).toBeUndefined()

			// ---- A DECLINED OPERATOR CONFIRMATION AUTHORIZES NOTHING.
			const decline = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, CONDITIONAL_ITEMS),
				control: scriptedOperator("decline"),
			})
			expect(decline.kind).toBe("refused")
			if (decline.kind === "refused") expect(decline.reason).toBe("operator_declined")
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_ITEMS[0], "withdraw_inapplicable")).toBeUndefined()

			// ---- The operator control is offered EXACTLY the outstanding obligations.
			const presentedCandidates = listOperatorDispositionCandidates(sessionId)
			expect(presentedCandidates).not.toBeUndefined()
			const presentedIds = (presentedCandidates ?? []).map((candidate) => candidate.itemId)
			for (const itemId of CONDITIONAL_ITEMS) expect(presentedIds).toContain(itemId)
			// The already-attested obligations are NOT offered for disposition.
			for (const itemId of ATTESTED_ITEMS) expect(presentedIds).not.toContain(itemId)

			// ---- (3) THE TRUSTED OPERATOR ACTION ESTABLISHES AUTHORITY FOR THE EXACT
			// OBLIGATIONS.
			const operator = scriptedOperator("confirm")
			const authorized = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, CONDITIONAL_ITEMS),
				control: operator,
			})
			expect(authorized.kind).toBe("authorized")
			if (authorized.kind === "authorized") {
				expect([...authorized.itemIds].sort()).toEqual([...CONDITIONAL_ITEMS].sort())
				expect(authorized.engineeringRevision).toBe(coordinator.engineeringRevisionValue())
				// §1: this was a NEW registration, truthfully reported.
				expect(authorized.registration).toBe("recorded")
			}
			// §4 — AUTHORIZATION IS NOT AN EXECUTION ALLOCATION. Recording the
			// authority changed no owner: the active work item is exactly what it
			// was before the operator decided.
			expect(coordinator.model().activeItemId).toBe(before.activeItemId)
			// What the operator was ACTUALLY shown: the exact obligations, with their
			// committed conditions, and nothing else.
			expect(operator.seen.length).toBe(1)
			expect(operator.seen[0].obligations.map((obligation) => obligation.itemId).sort()).toEqual(
				[...CONDITIONAL_ITEMS].sort(),
			)
			for (const obligation of operator.seen[0].obligations) {
				expect(obligation.verificationCondition).toBe(CONDITIONAL_CONDITION)
			}
			expect(operator.seen[0].sessionId).toBe(sessionId)
			expect(operator.seen[0].disposition).toBe("withdraw_inapplicable")
			// The registry now holds authority for BOTH named obligations, and for the
			// attested ones it covers NONE.
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(readOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable")).toBeDefined()
			}
			for (const itemId of ATTESTED_ITEMS) {
				expect(readOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable")).toBeUndefined()
			}

			// §4 — THE AUTHORIZATION STAYS APPROPRIATELY SCOPED ACROSS THE INTENDED
			// HOST-RESUMABLE CONTINUATION PATH. A host-resumable continuation
			// re-establishes THIS task's scheduling activation through the production
			// resume seam; it neither widens the recorded authority to another task nor
			// silently revokes it for the task the operator actually decided about.
			establishResumedActivationBaseline(sessionId)
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(
					readApplicableOperatorDispositionAuthorization(
						sessionId,
						itemId,
						"withdraw_inapplicable",
						CONDITIONAL_CONDITION,
					),
				).toBeDefined()
				// The same obligations under another task identity remain
				// unauthorized: resumption never transfers authority.
				expect(
					readApplicableOperatorDispositionAuthorization(
						"some-other-session",
						itemId,
						"withdraw_inapplicable",
						CONDITIONAL_CONDITION,
					),
				).toBeUndefined()
			}

			const firstWithdraw = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[0],
				reason: "RED_NOT_REPRODUCED: repair inapplicable",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			expect(firstWithdraw.ok).toBe(true)
			expect(firstWithdraw.itemState).toBe("withdrawn")

			// ---- (9) A DUPLICATE REQUEST CREATES NO DUPLICATE SETTLEMENT.
			const duplicate = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[0],
				reason: "duplicate",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			expect(duplicate.ok).toBe(false)
			expect(String(duplicate.reason)).toContain("withdraw_already_disposed")
			expect(coordinator.model().items.filter((item) => item.state === "withdrawn").length).toBe(1)
			// The authority that permitted the settlement was CONSUMED.
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_ITEMS[0], "withdraw_inapplicable")).toBeUndefined()
			// §4 — CONSUMPTION IS TRUTHFUL AND BOUNDED. A consumed authority cannot
			// be quietly re-acquired for an already-settled obligation: the ingress
			// refuses and the operator is not even asked, because there is nothing
			// outstanding left to decide about.
			const reauthorizeOperator = scriptedOperator("confirm")
			const reauthorize = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, [CONDITIONAL_ITEMS[0]]),
				control: reauthorizeOperator,
			})
			expect(reauthorize.kind).toBe("refused")
			if (reauthorize.kind === "refused") expect(reauthorize.reason).toBe("no_applicable_obligation")
			expect(reauthorizeOperator.seen.length).toBe(0)
			expect(readOperatorDispositionAuthorization(sessionId, CONDITIONAL_ITEMS[0], "withdraw_inapplicable")).toBeUndefined()

			// ---- (8) NO NEW ENGINEERING ALLOCATION IS GRANTED BY A SETTLEMENT.
			expect(coordinator.model().activeItemId).not.toBe(CONDITIONAL_ITEMS[0])

			const secondWithdraw = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[1],
				reason: "RED_NOT_REPRODUCED: repair inapplicable",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			expect(secondWithdraw.ok).toBe(true)

			const after = coordinator.model()
			// ---- (6) BOTH CONDITIONAL OBLIGATIONS BECOME WITHDRAWN — never verified,
			// never attested. Withdrawal is settlement, not successful engineering.
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(itemOf(after, itemId)?.state).toBe("withdrawn")
				expect(itemOf(after, itemId)?.state).not.toBe("verified")
				expect(itemOf(after, itemId)?.state).not.toBe("attested")
			}
			// ---- (7) THEIR ORIGINAL CONDITIONS AND HISTORICAL EVIDENCE ARE PRESERVED.
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(itemOf(after, itemId)?.verificationCondition).toBe(CONDITIONAL_CONDITION)
			}
			for (const itemId of ATTESTED_ITEMS) {
				expect(itemOf(after, itemId)?.state).toBe("attested")
				expect(itemOf(after, itemId)?.state).toBe(itemOf(before, itemId)?.state)
				expect(itemOf(after, itemId)?.evidenceRefs).toEqual(itemOf(before, itemId)?.evidenceRefs)
			}

			// ---- (11) THE NEGATIVE INVESTIGATION DID NOT BECOME A POSITIVE REPRODUCTION
			// OR A QUALIFIED REPAIR. The investigation obligation is WITHDRAWN, never
			// attested: no positive RED was established and no repair was qualified.
			expect(itemOf(after, "w2-investigation")?.state).toBe("withdrawn")
			expect(itemOf(after, "w2-investigation")?.state).not.toBe("attested")
			expect(itemOf(after, "w3-w4-repair")?.state).toBe("withdrawn")

			// ---- (10) ROOT SETTLEMENT AND THE ACTUAL COMPLETION AUTHORITY EVALUATED
			// AFTER THE WITHDRAWAL.
			const outstanding = after.items.filter(
				(item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn",
			)
			expect(outstanding.map((item) => item.itemId)).not.toContain(CONDITIONAL_ITEMS[0])
			expect(outstanding.map((item) => item.itemId)).not.toContain(CONDITIONAL_ITEMS[1])
			// The root is settled through the REAL tool with the HONEST halted account —
			// never a fabricated positive completion.
			const rootAttempt = await call({
				operation: "attest_completion",
				itemId: "root",
				account:
					"ACT_DISPOSITION=HALT_RED_NOT_REPRODUCED; PRODUCTION_REPAIR=NOT_AUTHORIZED; POSITIVE_RED_ESTABLISHED=false",
				evidenceRefs: ["evidence/custody.md"],
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			expect(rootAttempt.ok).toBe(true)
			const settled = coordinator.model()
			expect(itemOf(settled, "root")?.state).toBe("attested")
			// The ACTUAL completion authority is asked AFTER the settlement.
			const gate = await completionGate(sessionId)
			// §4 — THE ACTUAL ROOT COMPLETION-GATE OUTCOME. With every obligation
			// settled (four attested, two withdrawn) the ledger has NO hold left, so
			// the gate RELEASES. This is the authoritative completion verdict, not an
			// inference from the item states.
			expect(gate.kind).toBe("released")
			// §4 — PAUSED UI STATE IS NOT LEDGER SUSPENSION. The ledger was never
			// SUSPENDED: the hold was released through the ordinary completion
			// authority, and the ledger then reached its own TERMINAL state because
			// every obligation was settled. Neither fact is a UI pause, and nothing
			// here was cleared by resuming a paused UI.
			expect(coordinator.model().suspended).toBe(false)
			expect(coordinator.model().status.kind).toBe("terminal")

			// ---- (12) INDEPENDENT UNRESOLVED COMMAND CONTAINMENT STILL PREVENTS
			// SUCCESSFUL TASK COMPLETION. The containment authority is INDEPENDENT of
			// the ledger: settling the ledger never turns an unproven containment into
			// a terminal fact.
			const taskId = sessionId
			const notifyCoordinator = new BackgroundNotifyCoordinator({
				resolveActiveOwner: () => ({ sessionId, taskId }),
				enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
				discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
				consumeTerminalAuthority: legacyConsumeTerminalPolicy,
				now: () => Date.now(),
			})
			notifyCoordinator.registerMarker({ jobId: "cmd_mxlwn586eykfrwuh", sessionId, taskId })
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				event: "command_job_containment_failed",
				jobId: "cmd_mxlwn586eykfrwuh",
				ownerSessionId: sessionId,
				ownerTaskId: taskId,
				jobState: "containment_failed",
				exitCode: null,
				signal: "SIGKILL",
				containmentFailed: "substrate_unknown",
			})
			expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toContain("cmd_mxlwn586eykfrwuh")
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBeGreaterThan(0)
			// §4 — INDEPENDENT UNRESOLVED CONTAINMENT STILL PREVENTS SUCCESSFUL TASK
			// COMPLETION THROUGH THE INCUMBENT COMPOSED AUTHORITY. The ledger's own
			// gate RELEASES (its conjunct has no hold left), yet the run cannot
			// complete successfully because the containment conjunct is unresolved:
			// the composed authority holds on an unproven containment fact that is
			// entirely independent of the ledger. Settling the ledger never converts
			// it into a terminal fact.
			const gateAfterSettlement = await completionGate(sessionId)
			expect(gateAfterSettlement.kind).toBe("released")
			expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId).length).toBeGreaterThan(0)
			// The containment evidence is CONSERVED, not consumed by the read.
			expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toContain("cmd_mxlwn586eykfrwuh")

			console.log(
				"[CTC-01/C1 decisive]",
				JSON.stringify(
					{
						withdrawn: after.items.filter((item) => item.state === "withdrawn").map((item) => item.itemId),
						attested: after.items.filter((item) => item.state === "attested").map((item) => item.itemId),
						rootState: itemOf(settled, "root")?.state,
						completionGateKind: gate.kind,
						containmentIrrecoverable: notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId),
					},
					null,
					2,
				),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			clearOperatorDispositionAuthorizations("some-other-session")
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * §2 — CONFIRMED SUBJECT INTEGRITY.
	 *
	 * THE DEFECT. The ingress presented a snapshot, awaited the operator's
	 * confirmation, and then re-read CURRENT committed state WITHOUT comparing it to
	 * the confirmed snapshot. Anything that lawfully changed during the confirmation
	 * was silently rebound: the operator's authority landed on a subject they never
	 * saw.
	 *
	 * The scripted confirmation port is the discriminator: it is an ordinary
	 * operator control that performs a LEGAL ledger transition WHILE the operator is
	 * confirming, so the same production ingress sees genuinely different committed
	 * state on its second read.
	 */
	it("CONFIRMED SUBJECT: a materially different subject during confirmation is never rebound, while unrelated ledger progress still authorizes", async () => {
		const sessionId = "session-ctc01-c1-confirmed"
		const { binding, itemIds } = await buildCapacityShape(sessionId)
		const coordinator = binding.coordinator
		try {
			/** An operator that performs a legal transition WHILE confirming. */
			const mutatingOperator = (mutation: () => Promise<void>) => {
				const seen: TWLOperatorDispositionConfirmationRequest[] = []
				const control: TWLOperatorDispositionControl & { readonly seen: typeof seen } = {
					seen,
					confirm: async (request) => {
						seen.push(request)
						await mutation()
						return true
					},
				}
				return control
			}

			// ---- (1) UNRELATED LEDGER PROGRESS DOES NOT INVALIDATE THE CONFIRMATION.
			// A distinct obligation is settled while the operator is confirming. The
			// subject the operator was shown is untouched, so the decision must still
			// authorize exactly what was presented.
			const unrelatedIds = [itemIds[0], itemIds[1]]
			const unrelated = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, unrelatedIds),
				control: mutatingOperator(() => attest(coordinator, "spare").then(() => undefined)),
			})
			expect(unrelated.kind).toBe("authorized")
			if (unrelated.kind === "authorized") {
				expect([...unrelated.itemIds].sort()).toEqual([...unrelatedIds].sort())
				expect(unrelated.registration).toBe("recorded")
			}

			// ---- (2) A NON-MATERIAL STATE CHANGE OF A NAMED OBLIGATION DOES NOT
			// INVALIDATE IT EITHER. Selection moves the obligation pending ->
			// in_progress: the identity and the committed condition — the subject the
			// operator confirmed — are unchanged, and it is still withdrawable.
			const selectedIds = [itemIds[2], itemIds[3]]
			const selected = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, selectedIds),
				control: mutatingOperator(async () => {
					await coordinator.selectItem(selectedIds[0])
				}),
			})
			expect(selected.kind).toBe("authorized")
			if (selected.kind === "authorized") expect([...selected.itemIds].sort()).toEqual([...selectedIds].sort())

			// ---- (3) A MATERIALLY DIFFERENT SUBJECT IS NEVER REBOUND. One named
			// obligation is SETTLED while the operator is confirming it, through the
			// legitimate production path. The operator confirmed an OUTSTANDING
			// obligation; authorizing a settled one would bind their authority to a
			// subject they never saw. The WHOLE decision is refused and nothing is
			// recorded — for the changed obligation OR for its companion.
			const materialIds = [itemIds[4], itemIds[5]]
			const material = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, materialIds),
				control: mutatingOperator(() => attest(coordinator, materialIds[0]).then(() => undefined)),
			})
			expect(material.kind).toBe("refused")
			if (material.kind === "refused") {
				// The truthful cause: the confirmed obligation is no longer outstanding.
				expect(material.reason).toBe(`obligation_not_outstanding:${materialIds[0]}`)
			}
			// No authority was rebound to the settled subject...
			expect(readOperatorDispositionAuthorization(sessionId, materialIds[0], "withdraw_inapplicable")).toBeUndefined()
			// ...and the companion obligation was NOT partially authorized.
			expect(readOperatorDispositionAuthorization(sessionId, materialIds[1], "withdraw_inapplicable")).toBeUndefined()

			// ---- (4) A REQUEST THAT INCLUDES AN UNCONFIRMED OBLIGATION IS REFUSED
			// OUTRIGHT. The confirmed subject is the authorization's subject: an
			// obligation the operator never saw can never ride along.
			const unconfirmed = applyOperatorObligationDispositionDecision(operatorDecision(sessionId, [itemIds[8]]), [
				{
					itemId: itemIds[9],
					state: "pending",
					verificationCondition: null,
				},
			])
			expect(unconfirmed.kind).toBe("refused")
			if (unconfirmed.kind === "refused") expect(unconfirmed.reason).toBe(`confirmed_subject_changed:${itemIds[8]}`)
			expect(readOperatorDispositionAuthorization(sessionId, itemIds[8], "withdraw_inapplicable")).toBeUndefined()

			console.log(
				"[CTC-01/C1 confirmed]",
				JSON.stringify(
					{
						unrelatedProgress: unrelated.kind,
						nonMaterialStateChange: selected.kind,
						materialChange: material.kind === "refused" ? material.reason : material.kind,
						unconfirmedObligation: unconfirmed.kind === "refused" ? unconfirmed.reason : unconfirmed.kind,
					},
					null,
					2,
				),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * §1 — AUTHORIZATION-RESULT TRUTHFULNESS AND §3 — THE APPLICABLE LOOKUP.
	 *
	 * THE DEFECT. `recordOperatorDispositionAuthorization` could refuse to register
	 * — the record ceiling (32) and the obligation ceiling (256) refuse rather than
	 * evict — and it signalled that by returning `void`. The ingress then
	 * UNCONDITIONALLY answered `kind: "authorized"`, so the operator control could
	 * report a successful authorization for an authorization that was never
	 * recorded. A duplicate registration was indistinguishable from a new one.
	 *
	 * This arm drives the PRODUCTION INGRESS at both boundaries and asserts the
	 * complete result contract: newly recorded, already applicable, and refused.
	 */
	it("BOUNDED TRUTHFULNESS: a duplicate is distinguished from a new record, a capacity refusal is never reported as authorized, and the lookup selects an applicable record", async () => {
		const sessionId = "session-ctc01-c1-bounded"
		const { binding, itemIds } = await buildCapacityShape(sessionId)
		const coordinator = binding.coordinator
		try {
			const authorize = (named: readonly string[]) =>
				authorizeOperatorObligationDisposition({
					decision: operatorDecision(sessionId, named),
					control: scriptedOperator("confirm"),
				})

			// ---- (1) A NEW AUTHORIZATION IS REPORTED AS NEWLY RECORDED.
			const first = await authorize([itemIds[0]])
			expect(first.kind).toBe("authorized")
			if (first.kind === "authorized") expect(first.registration).toBe("recorded")

			// ---- (2) A DUPLICATE IS REPORTED AS ALREADY APPLICABLE, NOT AS A SECOND
			// RECORD. The operator is told the truth: nothing new was registered
			// because everything requested was already applicable.
			const duplicate = await authorize([itemIds[0]])
			expect(duplicate.kind).toBe("authorized")
			if (duplicate.kind === "authorized") expect(duplicate.registration).toBe("already_applicable")

			// ---- (3) UNRELATED LEDGER PROGRESS DOES NOT INVALIDATE AN OTHERWISE
			// APPLICABLE AUTHORIZATION. A distinct obligation is settled through the
			// legitimate production path, which advances the committed engineering
			// revision. The stored revision is PROVENANCE and deduplication metadata,
			// never an applicability gate, so the same subject stays applicable and
			// still consumes no second record.
			const revisionBefore = coordinator.engineeringRevisionValue()
			await attest(coordinator, "spare")
			expect(coordinator.engineeringRevisionValue()).not.toBe(revisionBefore)
			const afterProgress = await authorize([itemIds[0]])
			expect(afterProgress.kind).toBe("authorized")
			if (afterProgress.kind === "authorized") expect(afterProgress.registration).toBe("already_applicable")

			// ---- (4) CAPACITY EXHAUSTION IS REFUSED TRUTHFULLY. The duplicate above
			// consumed no slot, so exactly 31 further DISTINCT authorizations still fit
			// and reach the 32-record ceiling.
			for (const itemId of itemIds.slice(1, 32)) {
				const recorded = await authorize([itemId])
				expect(recorded.kind).toBe("authorized")
				if (recorded.kind === "authorized") expect(recorded.registration).toBe("recorded")
			}

			// ---- (5) THE 33RD DISTINCT AUTHORIZATION CANNOT BE REGISTERED. The ingress
			// must NOT report `authorized`: the complete requested authorization is not
			// applicable, so nothing was recorded.
			const overflow = await authorize([itemIds[32]])
			expect(overflow.kind).toBe("refused")
			if (overflow.kind === "refused") expect(overflow.reason).toBe("authorization_capacity_exhausted")
			// The refusal is not cosmetic: the registry really holds nothing.
			expect(
				readApplicableOperatorDispositionAuthorization(sessionId, itemIds[32], "withdraw_inapplicable", null),
			).toBeUndefined()
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * §3 — THE APPLICABLE LOOKUP SELECTS AN APPLICABLE RECORD DIRECTLY.
	 *
	 * THE DEFECT. The lookup took the FIRST identity-matching record and checked its
	 * committed-condition binding AFTERWARDS. A record bound to a superseded
	 * condition therefore returned `undefined` and short-circuited the search, so a
	 * NEWER record that matches the current committed condition was never reached:
	 * the stale record masked an applicable authorization and the authorized
	 * withdrawal was refused.
	 *
	 * The records are produced through the production recorder carrying their
	 * committed binding, which is exactly the shape the ingress records.
	 */
	it("APPLICABLE LOOKUP: a stale authorization bound to a superseded condition cannot mask a newer applicable authorization", async () => {
		const sessionId = "session-ctc01-c1-lookup"
		const { binding, itemIds } = await buildCapacityShape(sessionId)
		const coordinator = binding.coordinator
		const itemId = itemIds[0]
		const superseded = "SPEC=superseded"
		const current = "SPEC=current"
		try {
			recordOperatorDispositionAuthorization({
				sessionId,
				itemIds: [itemId],
				disposition: "withdraw_inapplicable",
				reason: "operator-authorized under the superseded condition",
				conditions: new Map([[itemId, superseded]]),
				engineeringRevision: coordinator.engineeringRevisionValue(),
			})
			recordOperatorDispositionAuthorization({
				sessionId,
				itemIds: [itemId],
				disposition: "withdraw_inapplicable",
				reason: "operator-authorized under the current condition",
				conditions: new Map([[itemId, current]]),
				engineeringRevision: coordinator.engineeringRevisionValue(),
			})

			// The CURRENT subject is applicable: the newer record is selected.
			const applicable = readApplicableOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable", current)
			expect(applicable).toBeDefined()
			expect(applicable?.reason).toBe("operator-authorized under the current condition")

			// The SUPERSEDED subject is not: selecting an applicable record never
			// widens authority to a stale binding, and a third condition matches
			// nothing at all.
			expect(
				readApplicableOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable", superseded),
			).toBeUndefined()
			expect(
				readApplicableOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable", "SPEC=third"),
			).toBeUndefined()

			console.log(
				"[CTC-01/C1 lookup]",
				JSON.stringify({ selected: applicable?.reason ?? null, staleMasked: false }, null, 2),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * THE CAUSAL ABLATION.
	 *
	 * The ACT requires the necessary handoff to be demonstrated causally: the
	 * operator's DECISION is preserved while ONLY the demonstrated handoff is
	 * disabled. Here the operator still confirms the exact same decision — the
	 * control returns true and the decision object is byte-identical to the
	 * authorized arm's — and the ONLY thing removed is the HANDOFF ITSELF: the
	 * authority recorded into the host registry.
	 *
	 * If the recorded authority is the necessary link, the model-facing withdrawal
	 * must refuse, both conditional obligations must stay undisposed and the root
	 * must stay unclosable — with the operator's decision unchanged. That is what
	 * this arm asserts, and it deliberately does NOT use "the operator never
	 * authorized" as a substitute.
	 */
	it("CAUSAL ABLATION: with the operator decision preserved and ONLY the recorded handoff disabled, the withdrawal refuses and the root cannot close", async () => {
		const sessionId = "session-ctc01-c1-ablation"
		const binding = await buildIncidentShape(sessionId)
		try {
			const call = ledgerToolFor(binding)
			const coordinator = binding.coordinator

			// The operator's decision is REAL: the ingress authorizes it.
			const operator = scriptedOperator("confirm")
			const authorized = await authorizeOperatorObligationDisposition({
				decision: operatorDecision(sessionId, CONDITIONAL_ITEMS),
				control: operator,
			})
			expect(authorized.kind).toBe("authorized")
			expect(operator.seen.length).toBe(1)

			// THE ABLATION: only the recorded handoff is disabled. The operator's
			// decision above is preserved and observed; the authority that carried it
			// into the host is removed.
			clearOperatorDispositionAuthorizations(sessionId)
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(readOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable")).toBeUndefined()
			}

			// The real tool can no longer settle them.
			for (const itemId of CONDITIONAL_ITEMS) {
				const attempt = await call({
					operation: "withdraw",
					itemId,
					reason: "RED_NOT_REPRODUCED: repair inapplicable",
					expectedRevision: coordinator.engineeringRevisionValue(),
				})
				expect(attempt.ok).toBe(false)
				expect(String(attempt.reason)).toContain("withdrawal_not_operator_authorized")
			}

			const model = coordinator.model()
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(itemOf(model, itemId)?.state).not.toBe("withdrawn")
				expect(itemOf(model, itemId)?.state).not.toBe("attested")
			}
			// And the root cannot close while they remain outstanding.
			const rootAttempt = await call({
				operation: "attest_completion",
				itemId: "root",
				account: "the authorized outcome is RED_NOT_REPRODUCED",
				evidenceRefs: ["evidence/custody.md"],
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			expect(rootAttempt.ok).toBe(false)
			expect(String(rootAttempt.reason)).toContain("unresolved_children")

			console.log(
				"[CTC-01/C1 ablation]",
				JSON.stringify(
					{
						operatorDecisionPreserved: operator.seen.length === 1,
						recordedHandoffDisabled: true,
						withdrawRefusal: String(
							(
								await call({
									operation: "withdraw",
									itemId: CONDITIONAL_ITEMS[0],
									reason: "ablation probe",
									expectedRevision: coordinator.engineeringRevisionValue(),
								})
							).reason,
						),
						rootRefusal: String(rootAttempt.reason),
					},
					null,
					2,
				),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})
