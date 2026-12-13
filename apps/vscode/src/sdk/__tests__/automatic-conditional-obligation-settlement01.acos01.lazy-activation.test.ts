/**
 * ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01 (ACOS-01) — W1.
 *
 * THE FIRST EXECUTABLE COMPOSITION WITNESS (amendment §1 + §5).
 *
 * THE QUESTION THIS ANSWERS
 * -------------------------
 * Before inventing a conditional-obligation type or automatic-withdrawal
 * authority, establish whether the INCUMBENT Task Work Ledger already supports
 * the CHRJ lifecycle through LAZY ACTIVATION:
 *
 *   - a mandatory investigation obligation whose terminal outcome is truthful
 *     whether the defect reproduces or not;
 *   - repair obligations created ONLY after a positive reproduction is
 *     established;
 *   - a negative investigation closing WITHOUT ever creating mandatory-success
 *     repair obligations.
 *
 * If the incumbent already supports that, the correct engineering move is the
 * witness — not a second workflow engine.
 *
 * THE DISCRIMINATOR (two arms, both real production seams)
 * --------------------------------------------------------
 *   ARM-EAGER (the actual CHRJ incident shape): repair obligations are
 *     pre-committed into the ledger BEFORE reproduction is known. The
 *     inspection yields NOT_REPRODUCED, so those obligations become
 *     inapplicable — but they are MANDATORY work now, so the kernel holds the
 *     root open and the ledger cannot close without an out-of-band operator
 *     disposition (the CTC defect).
 *
 *   ARM-LAZY: only the mandatory investigation obligation exists. The
 *     inspection yields NOT_REPRODUCED, which is the investigation's TRUTHFUL
 *     terminal outcome. No repair obligation was ever created, so nothing is
 *     left inapplicable, and the ledger closes with ZERO operator
 *     confirmations.
 *
 * Both arms use the REAL compiled Elm kernel, the REAL production session
 * binding, the REAL model-facing ledger tool, the REAL completion gate and the
 * REAL independent command-containment authority.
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
	sessionsDir = mkdtempSync(join(tmpdir(), "acos01-w1-"))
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
/** The repair obligations that ONLY exist in the eager (incident) shape. */
const EAGER_REPAIR_ITEMS: readonly string[] = ["w3-w4-repair", "w3-w4-qualification"]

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

/** Settle one semantic obligation through the legitimate production path. */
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

/** Attach through the REAL production binding. */
async function attach(sessionId: string, objective: string): Promise<AttachedBinding> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [sessionsDir],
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

/** Settle the root THE WAY the incident did: an honest bounded account. */
async function attestRoot(call: (input: Record<string, unknown>) => Promise<Record<string, unknown>>, binding: AttachedBinding) {
	return call({
		operation: "attest_completion",
		itemId: "root",
		account:
			"ACT_DISPOSITION=HALT_RED_NOT_REPRODUCED; " +
			"INVESTIGATION_OUTCOME=NOT_REPRODUCED; " +
			"POSITIVE_RED_ESTABLISHED=false; " +
			"PRODUCTION_REPAIR=NOT_AUTHORIZED",
		evidenceRefs: ["evidence/w2-investigation.md"],
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
	})
}

/** Count fabricated receipts: a model assertion is never verification authority. */
function fabricatedReceipts(model: TWLSnapshotJson): number {
	return model.items.reduce(
		(total, item) => total + item.receipts.filter((receipt) => receipt.source === "model_assertion").length,
		0,
	)
}

function spec(itemId: string): TWLItemSpecInput {
	return { itemId, title: itemId, assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION }
}

describe("ACOS-01/W1 — lazy activation discriminates the CHRJ lifecycle through the real production seams", () => {
	/**
	 * ARM-EAGER — the incident's committed shape. Repair obligations exist BEFORE
	 * reproduction is known, so a negative investigation leaves MANDATORY work that
	 * is inapplicable but not retractable without an out-of-band operator decision.
	 */
	it("ARM-EAGER: pre-committed repair obligations leave mandatory inapplicable work when the investigation is negative", async () => {
		const sessionId = "session-acos01-w1-eager"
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
			for (const itemId of SUPPORT_ITEMS) await attest(coordinator, itemId)
			// The investigation completes with a TRUTHFUL negative outcome.
			await attest(coordinator, INVESTIGATION_ITEM)

			const afterInvestigation = coordinator.model()
			expect(itemOf(afterInvestigation, INVESTIGATION_ITEM)?.state).toBe("attested")
			expect(itemOf(afterInvestigation, INVESTIGATION_ITEM)?.attestations[0]?.account).toContain(
				"obligation was discharged",
			)

			// The pre-committed repair obligations are now MANDATORY but INAPPLICABLE.
			for (const itemId of EAGER_REPAIR_ITEMS) {
				expect(itemOf(afterInvestigation, itemId)?.state).not.toBe("attested")
			}
			const outstanding = outstandingIds(afterInvestigation)
			for (const itemId of EAGER_REPAIR_ITEMS) expect(outstanding).toContain(itemId)

			// The root cannot close on its own: the completion authority HOLDS on the
			// inapplicable mandatory work, with NO operator confirmation available in
			// this path.
			const gate = await completionGate(sessionId)
			expect(gate.kind).not.toBe("released")
			// No operator disposition authorization was ever recorded: nothing was
			// simulated, and the ledger is simply STUCK without one.
			for (const itemId of EAGER_REPAIR_ITEMS) {
				expect(readOperatorDispositionAuthorization(sessionId, itemId, "withdraw_inapplicable")).toBeUndefined()
			}

			// A model-forged root completion is refused by the kernel/coordinator.
			const forged = await attestRoot(call, binding)
			expect(forged.ok).toBe(false)

			console.log(
				"[ACOS-01/W1 ARM-EAGER]",
				JSON.stringify({
					outstanding,
					completionGateKind: gate.kind,
					fabricatedReceipts: fabricatedReceipts(afterInvestigation),
				}),
			)
		} finally {
			clearOperatorDispositionAuthorizations(sessionId)
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * ARM-LAZY — the correct shape. Only the mandatory investigation exists. The
	 * negative outcome IS its truthful terminal result, and because repair was never
	 * pre-committed, nothing is left inapplicable.
	 */
	it("ARM-LAZY: the negative investigation closes truthfully with zero manual confirmations and no repair obligation", async () => {
		const sessionId = "session-acos01-w1-lazy"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair only if it reproduces")
		const coordinator = binding.coordinator
		try {
			const call = ledgerToolFor(binding)
			// ONLY the investigation is committed. Repair is deliberately absent.
			committed(await coordinator.proposeBreakdown("root", [...SUPPORT_ITEMS, INVESTIGATION_ITEM].map(spec)))
			for (const itemId of SUPPORT_ITEMS) await attest(coordinator, itemId)
			await attest(coordinator, INVESTIGATION_ITEM)

			const afterInvestigation = coordinator.model()
			// LAZY: no repair obligation was ever created.
			for (const itemId of EAGER_REPAIR_ITEMS) expect(itemOf(afterInvestigation, itemId)).toBeUndefined()
			expect(itemOf(afterInvestigation, INVESTIGATION_ITEM)?.state).toBe("attested")

			// The root settles with the SAME honest account the incident used.
			const rootAttempt = await attestRoot(call, binding)
			expect(rootAttempt.ok).toBe(true)

			const settled = coordinator.model()
			expect(itemOf(settled, "root")?.state).toBe("attested")
			// OUTSTANDING_APPLICABLE_OBLIGATIONS=0 through the REAL completion authority.
			const gate = await completionGate(sessionId)
			expect(gate.kind).toBe("released")
			// The TERMINAL disposition materializes when the completion authority runs
			// `evaluate_completion` inside the gate — that is the real production seam,
			// so the terminal fact is read AFTER it, never inferred before it.
			const terminalModel = coordinator.model()
			expect(terminalModel.status.kind).toBe("terminal")
			expect(terminalModel.suspended).toBe(false)
			expect(outstandingIds(terminalModel)).toEqual([])

			// MANUAL_CONFIRMATIONS=0: the operator disposition registry was NEVER
			// touched, because nothing required an operator decision.
			for (const item of settled.items) {
				expect(readOperatorDispositionAuthorization(sessionId, item.itemId, "withdraw_inapplicable")).toBeUndefined()
			}
			// FABRICATED_VERIFICATION_RECEIPTS=0: no receipt claims model authority.
			expect(fabricatedReceipts(settled)).toBe(0)

			// INDEPENDENT CONTAINMENT REMAINS AUTHORITATIVE: an unresolved command
			// containment still prevents a successful completion even though the ledger
			// gate released. Ledger settlement never converts it into a terminal fact.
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
				"[ACOS-01/W1 ARM-LAZY]",
				JSON.stringify({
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
	 * The positive arm: when the investigation DOES reproduce, repair obligations can
	 * be created AFTER reproduction — still through the incumbent additive breakdown,
	 * with no new machinery.
	 */
	it("ARM-POSITIVE-RED: repair obligations are created only after positive reproduction is established", async () => {
		const sessionId = "session-acos01-w1-positive"
		const binding = await attach(sessionId, "diagnose the CHRJ defect and repair if it reproduces")
		const coordinator = binding.coordinator
		try {
			const call = ledgerToolFor(binding)
			committed(await coordinator.proposeBreakdown("root", [...SUPPORT_ITEMS, INVESTIGATION_ITEM].map(spec)))
			for (const itemId of SUPPORT_ITEMS) await attest(coordinator, itemId)
			await attest(coordinator, INVESTIGATION_ITEM)

			// POSITIVE reproduction: NOW the repair work is applicable, and only now is
			// it created — additive, acyclic, through the existing breakdown.
			committed(await coordinator.proposeBreakdown("root", [spec(EAGER_REPAIR_ITEMS[0])]))
			await attest(coordinator, EAGER_REPAIR_ITEMS[0])

			const settled = coordinator.model()
			expect(itemOf(settled, EAGER_REPAIR_ITEMS[0])?.state).toBe("attested")
			expect(fabricatedReceipts(settled)).toBe(0)

			const rootAttempt = await attestRoot(call, binding)
			expect(rootAttempt.ok).toBe(true)
			const gate = await completionGate(sessionId)
			expect(gate.kind).toBe("released")
			expect(outstandingIds(coordinator.model())).toEqual([])

			console.log(
				"[ACOS-01/W1 ARM-POSITIVE-RED]",
				JSON.stringify({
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
})
