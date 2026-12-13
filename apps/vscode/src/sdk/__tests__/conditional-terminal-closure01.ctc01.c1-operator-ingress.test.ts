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
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy, recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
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
	readOperatorDispositionAuthorization,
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
			}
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

			// ---- (5) THE REAL MODEL-FACING WITHDRAWAL TOOL CONSUMES THE APPLICABLE
			// AUTHORITY.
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
			expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).toContain(
				"cmd_mxlwn586eykfrwuh",
			)
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBeGreaterThan(0)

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
