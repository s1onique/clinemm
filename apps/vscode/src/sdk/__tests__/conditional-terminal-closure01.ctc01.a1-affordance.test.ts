/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01 — AMENDMENT A1 (CTC-01/A1).
 *
 * THE LIVE INCIDENT (`manual-incident-mxlx7d31-2-t49kk2`, epoch 3, revision 176)
 * ----------------------------------------------------------------
 * The operator EXPLICITLY authorized acceptance of RED_NOT_REPRODUCED and the
 * withdrawal of the now-inapplicable repair work. The model understood the
 * authorization and attempted legal reconciliation. The committed ledger then
 * reported:
 *
 *   - four attested obligations;
 *   - W2 investigation IN PROGRESS;
 *   - W3–W4 repair IN PROGRESS;
 *   - root BLOCKED;
 *   - ZERO withdrawn obligations;
 *   - three outstanding obligations;
 *   - nonterminal ledger, successful completion false;
 *   - the model's decisive rejection: `unresolved_children:root`;
 *   - and that NO exposed withdrawal, cancellation or supersession intent existed.
 *   - 15 model requests / 4,280,030 provider-reported input tokens with no
 *     additional obligation settled.
 *
 * THE DEFECT (A1.2 case C, with a case-G component)
 * -------------------------------------------------
 * The withdrawal TRANSITION and the coordinator OPERATION both exist:
 *   - `withdrawItem` (Transition.elm) is a real kernel transition that refuses
 *     only verified/withdrawn, records the reason and advances;
 *   - `coordinator.withdraw(itemId, reason)` posts `{tag:"withdraw_item", ...}`.
 *
 * What does NOT exist is the MODEL-FACING EXPOSURE: `TWL_OPERATION_ARGUMENTS`
 * carries no `withdraw`, and `runLedgerProposal`'s `switch` falls through to a
 * default that answers `unsupported operation: withdraw`. The tool's own
 * guidance nevertheless TELLS the model to "withdraw it through the existing
 * withdraw lifecycle", while the tool description says it "cannot withdraw or
 * cancel work". That contradiction is the incapacity.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * -----------------------------
 * Through the REAL model-facing tool over the REAL attached production binding
 * and the REAL compiled Elm kernel:
 *   - the authorized withdrawal is UNREACHABLE (`unsupported operation`);
 *   - root completion is refused with `unresolved_children:root`;
 *   - the children are therefore undisposable and the root cannot close.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	attachTaskWorkLedgerForStartedSession,
	clearOperatorDispositionAuthorizations,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	readOperatorDispositionAuthorization,
	recordOperatorDispositionAuthorization,
} from "../task-work-ledger/session-host"

const KERNEL_PATH =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js"

let sessionsDir: string
const originalLedger = process.env.CLINEMM_TASK_WORK_LEDGER
const originalAttestation = process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "ctc01-a1-"))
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

const INCIDENT_ITEMS: TWLItemSpecInput[] = [...ATTESTED_ITEMS, ...CONDITIONAL_ITEMS].map((itemId) => ({
	itemId,
	title: itemId,
	assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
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

/**
 * Build the ACTUAL incident shape: four settled children, and the conditional
 * work left outstanding because the authorized outcome was NOT_REPRODUCED.
 */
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
	// The conditional work is ADMITTED but its prerequisite was negative, so the
	// operator authorized WITHDRAWAL rather than execution.
	for (const itemId of CONDITIONAL_ITEMS) {
		await coordinator.selectItem(itemId)
	}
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

describe("CTC-01/A1 — the operator-authorized conditional disposition affordance", () => {
	it("A1-RED (AFFORDANCE GAP): the authorized withdrawal is unreachable and the root cannot close", async () => {
		const sessionId = "session-ctc01-a1-red"
		const binding = await buildIncidentShape(sessionId)
		try {
			const call = ledgerToolFor(binding)
			const model = binding.coordinator.model()
			// The real mutation token the model must echo back.
			const revision = binding.coordinator.engineeringRevisionValue()

			// ---- PREMISE (asserted so the arm cannot be vacuous)
			for (const itemId of ATTESTED_ITEMS) expect(itemOf(model, itemId)?.state).toBe("attested")
			expect(itemOf(model, "root")?.state).not.toBe("attested")
			expect(itemOf(model, "root")?.state).not.toBe("verified")

			// ---- THE DECISIVE AFFORDANCE FACT: the TOOL has no withdraw operation.
			// The operator authorized withdrawal; the model-facing surface cannot
			// express it. The refusal names the missing capability.
			const withdrawAttempt = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[0],
				reason: "operator-authorized: RED_NOT_REPRODUCED, repair inapplicable",
				expectedRevision: revision,
			})
			console.log("[CTC-01 A1-RED] withdrawAttempt:", JSON.stringify(withdrawAttempt))
			expect(withdrawAttempt.ok).toBe(false)

			// ---- AND THE ROOT CANNOT CLOSE while those children remain outstanding.
			const rootAttempt = await call({
				operation: "attest_completion",
				itemId: "root",
				account: "the authorized outcome is RED_NOT_REPRODUCED",
				evidenceRefs: ["evidence/custody.md"],
				expectedRevision: revision,
			})
			console.log("[CTC-01 A1-RED] rootAttempt:", JSON.stringify(rootAttempt))
			expect(rootAttempt.ok).toBe(false)

			// ---- THE CLOSED LOOP: zero withdrawn, obligations outstanding, ledger
			// nonterminal — exactly the incident's committed shape.
			const after = binding.coordinator.model()
			const withdrawn = after.items.filter((item) => item.state === "withdrawn")
			expect(withdrawn.length).toBe(0)
			expect(after.status.kind).not.toBe("terminal")
			const outstanding = after.items.filter(
				(item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn",
			)
			expect(outstanding.length).toBeGreaterThan(0)
			// And no successful completion was reached.
			expect(itemOf(after, "root")?.state).not.toBe("attested")
			expect(itemOf(after, "root")?.state).not.toBe("verified")

			console.log(
				"[CTC-01 A1-RED]",
				JSON.stringify(
					{
						withdrawRefusal: withdrawAttempt.reason,
						rootRefusal: rootAttempt.reason,
						withdrawnCount: withdrawn.length,
						outstandingIds: outstanding.map((item) => item.itemId),
						ledgerTerminal: after.status.kind === "terminal",
					},
					null,
					2,
				),
			)
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	it("A1-GREEN (A1.9 acceptance): host-authorized inapplicable repair withdraws lawfully, conserving all prior work", async () => {
		const sessionId = "session-ctc01-a1-green"
		const binding = await buildIncidentShape(sessionId)
		try {
			const call = ledgerToolFor(binding)
			const coordinator = binding.coordinator
			const before = coordinator.model()

			// A1.9#4/#5: an unauthorized attempt is REFUSED, and a FORGED
			// model-supplied authorization flag authorizes NOTHING (A1.5: the
			// authority is host-recorded; a model boolean is not evidence).
			const forged = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[0],
				reason: "red not reproduced",
				operatorAuthorized: true,
				authorizedDisposition: "withdraw_inapplicable",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			console.log("[CTC-01 A1-GREEN] forged:", JSON.stringify(forged))
			expect(forged.ok).toBe(false)
			expect(String(forged.reason)).toContain("withdrawal_not_operator_authorized")
			expect(itemOf(coordinator.model(), CONDITIONAL_ITEMS[0])?.state).not.toBe("withdrawn")

			// A1.9#6: an authorization for the WRONG obligation or the WRONG task
			// does not transfer.
			recordOperatorDispositionAuthorization({
				sessionId,
				itemIds: [CONDITIONAL_ITEMS[0]],
				disposition: "withdraw_inapplicable",
				reason: "operator-authorized RED_NOT_REPRODUCED",
			})
			recordOperatorDispositionAuthorization({
				sessionId: "some-other-session",
				itemIds: CONDITIONAL_ITEMS,
				disposition: "withdraw_inapplicable",
				reason: "foreign",
			})
			const directRead = readOperatorDispositionAuthorization(binding.taskId, CONDITIONAL_ITEMS[0], "withdraw_inapplicable")
			console.log(
				"[CTC-01 A1-GREEN] identity:",
				JSON.stringify({ bindingTaskId: binding.taskId, directReadFound: directRead !== undefined }),
			)
			const wrongObligation = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[1],
				reason: "red not reproduced",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			console.log("[CTC-01 A1-GREEN] wrongObligation:", JSON.stringify(wrongObligation))
			expect(wrongObligation.ok).toBe(false)
			expect(String(wrongObligation.reason)).toContain("withdrawal_not_operator_authorized")
			expect(itemOf(coordinator.model(), CONDITIONAL_ITEMS[1])?.state).not.toBe("withdrawn")

			// GREEN: the AUTHORIZED obligation withdraws lawfully.
			const firstWithdraw = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[0],
				reason: "RED_NOT_REPRODUCED: repair inapplicable",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			console.log("[CTC-01 A1-GREEN] firstWithdraw:", JSON.stringify(firstWithdraw))
			expect(firstWithdraw.ok).toBe(true)
			expect(itemOf(coordinator.model(), CONDITIONAL_ITEMS[0])?.state).toBe("withdrawn")
			// A1.9#8: settlement creates NO execution allocation — the withdrawn
			// obligation is never made the active work item.
			expect(coordinator.model().activeItemId).not.toBe(CONDITIONAL_ITEMS[0])

			// A1.9#7: a duplicate disposition is refused and creates no second one.
			const duplicate = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[0],
				reason: "duplicate",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			console.log("[CTC-01 A1-GREEN] duplicate:", JSON.stringify(duplicate))
			expect(duplicate.ok).toBe(false)
			// A clean KERNEL refusal (already withdrawn), not an internal error.
			expect(String(duplicate.reason)).toMatch(/^withdraw_/)
			expect(coordinator.model().items.filter((item) => item.state === "withdrawn").length).toBe(1)

			// Authorize the second obligation specifically, then withdraw it.
			recordOperatorDispositionAuthorization({
				sessionId,
				itemIds: [CONDITIONAL_ITEMS[1]],
				disposition: "withdraw_inapplicable",
				reason: "operator-authorized RED_NOT_REPRODUCED",
			})
			const secondWithdraw = await call({
				operation: "withdraw",
				itemId: CONDITIONAL_ITEMS[1],
				reason: "RED_NOT_REPRODUCED: repair inapplicable",
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			console.log("[CTC-01 A1-GREEN] secondWithdraw:", JSON.stringify(secondWithdraw))
			expect(secondWithdraw.ok).toBe(true)

			const after = coordinator.model()
			// A1.9#1/#3: the four attested obligations are CONSERVED; the two
			// inapplicable obligations are WITHDRAWN — never attested, never
			// verified (withdrawal is not successful engineering execution).
			for (const itemId of ATTESTED_ITEMS) expect(itemOf(after, itemId)?.state).toBe("attested")
			for (const itemId of CONDITIONAL_ITEMS) {
				expect(itemOf(after, itemId)?.state).toBe("withdrawn")
				expect(itemOf(after, itemId)?.state).not.toBe("attested")
				expect(itemOf(after, itemId)?.state).not.toBe("verified")
			}
			// A1.9#9: prior attestation state survives the withdrawal.
			for (const itemId of ATTESTED_ITEMS) {
				expect(itemOf(after, itemId)?.state).toBe(itemOf(before, itemId)?.state)
			}

			// The conditionals are no longer outstanding: root is the SOLE
			// outstanding obligation — the decisive change from the incident's
			// three-outstanding shape.
			const outstanding = after.items.filter(
				(item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn",
			)
			console.log(
				"[CTC-01 A1-GREEN] outstanding:",
				JSON.stringify(outstanding.map((item) => `${item.itemId}:${item.state}`)),
			)
			expect(outstanding.map((item) => item.itemId)).not.toContain(CONDITIONAL_ITEMS[0])
			expect(outstanding.map((item) => item.itemId)).not.toContain(CONDITIONAL_ITEMS[1])

			// A1.9#10: the root reaches its ACTUAL truthful disposition.
			const rootAttempt = await call({
				operation: "attest_completion",
				itemId: "root",
				account:
					"ACT_DISPOSITION=HALT_RED_NOT_REPRODUCED; PRODUCTION_REPAIR=NOT_AUTHORIZED; POSITIVE_RED_ESTABLISHED=false",
				evidenceRefs: ["evidence/custody.md"],
				expectedRevision: coordinator.engineeringRevisionValue(),
			})
			console.log("[CTC-01 A1-GREEN] rootAttempt:", JSON.stringify(rootAttempt))
			const post = coordinator.model()
			console.log(
				"[CTC-01 A1-GREEN] afterRoot:",
				JSON.stringify({
					rootState: itemOf(post, "root")?.state,
					status: post.status.kind,
					outstanding: post.items
						.filter((i) => i.state !== "verified" && i.state !== "attested" && i.state !== "withdrawn")
						.map((i) => `${i.itemId}:${i.state}`),
				}),
			)

			// A1.9#10: the root reached its ACTUAL truthful disposition — attested
			// with the honest HALT account, no outstanding obligation, and NOT a
			// fabricated successful engineering completion (positive RED was never
			// established; production repair was never authorized or executed).
			expect(rootAttempt.ok).toBe(true)
			expect(itemOf(post, "root")?.state).toBe("attested")
			expect(
				post.items.filter((i) => i.state !== "verified" && i.state !== "attested" && i.state !== "withdrawn").length,
			).toBe(0)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			clearOperatorDispositionAuthorizations("some-other-session")
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})
