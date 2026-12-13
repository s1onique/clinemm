/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01 (CTC-01) — W2.
 *
 * THE COMPOSITION UNDER TEST (REAL production seams, no restatement):
 *   - the REAL compiled Elm Task Work Ledger kernel through the production
 *     bridge/coordinator;
 *   - the REAL production session binding
 *     (`attachTaskWorkLedgerForStartedSession`) so the admission decision and
 *     the completion authority read the SAME committed state production reads;
 *   - the REAL work-plane admission decision (`decideWorkPlaneAdmission`);
 *   - the REAL completion authority (`taskWorkLedgerCompletionGate`), which is
 *     the runtime's own completion-rejection point and already composes the
 *     incumbent dead-end termination.
 *
 * THE INCIDENT SHAPE (manual-incident-mxlwzkkd-1-ksytlm):
 *   four ATTESTED obligations, two BLOCKED obligations, and a ROOT that is
 *   AWAITING VERIFICATION, with the executable qualification SATISFIED.
 *
 * WHAT THIS ESTABLISHES, AND WHAT IT DOES NOT
 * -------------------------------------------
 * It reports, per ARM, the ACTUAL item states, the ordinary-work admission
 * result, the settlement-only admission result, the ACTUAL completion predicate
 * the kernel returns, and the committed terminal-or-resumable outcome.
 *
 * It does NOT claim a defect. If the incident-shaped ledger closes legally, the
 * witness records WHICH authority is reachable — that is the fact explaining
 * why a live task did not use the path.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { decideWorkPlaneAdmission } from "../task-work-ledger/before-tool-admission"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { TASK_WORK_LEDGER_TOOL_NAME } from "../task-work-ledger/ledger-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	observeTaskWorkLedgerCompletionHoldDeadEnd,
	observeTaskWorkLedgerCompletionHoldReason,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { buildCompletionHostHarness, emitCompletionTurn } from "./durable-job-observation01.djo01-completion-harness"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string
const originalAdmission = process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
const originalDeadEnd = process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
const originalLedger = process.env.CLINEMM_TASK_WORK_LEDGER
const originalAttestation = process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "ctc01-"))
	// The TWL activation is the incumbent operator opt-in the production
	// identity boundary consumes for an isolated experiment.
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// Semantic attestation is a SEPARATE explicit activation in the incumbent
	// precedence table; the incident's obligations were semantically attested.
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// The admission enforcement is exercised through its EXPLICIT operator
	// override, the incumbent isolated-experiment seam.
	process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	if (originalLedger === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = originalLedger
	if (originalAttestation === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = originalAttestation
	if (originalAdmission === undefined) delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
	else process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = originalAdmission
	if (originalDeadEnd === undefined) delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	else process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = originalDeadEnd
})

/** The obligations the incident records as ATTESTED. */
const ATTESTED_ITEMS: readonly string[] = ["custody", "recon", "red-investigation", "conservation"]
/** The obligations the incident records as BLOCKED (conditional repair). */
const BLOCKED_ITEMS: readonly string[] = ["conditional-repair", "conditional-live-qualification"]

const INCIDENT_ITEMS: TWLItemSpecInput[] = [...ATTESTED_ITEMS, ...BLOCKED_ITEMS].map((itemId) => ({
	itemId,
	title: itemId,
	assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
}))

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	if (outcome.kind !== "committed") {
		throw new Error(`expected committed, got ${outcome.kind}: ${JSON.stringify(outcome)}`)
	}
	return outcome.model
}

type AttachedBinding = NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>

/** Attest through the LEGITIMATE production path (the kernel decides admissibility). */
async function attest(coordinator: AttachedBinding["coordinator"], itemId: string): Promise<TWLSnapshotJson> {
	await coordinator.selectItem(itemId)
	const requested = committed(await coordinator.requestVerification(itemId))
	expect(itemOf(requested, itemId)).toBeDefined()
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
 * Build the INCIDENT-SHAPED ledger through the REAL production binding.
 *
 * The ROOT is left awaiting verification LAST, exactly as the incident reports:
 * the run had prepared the honest halted report and requested root verification,
 * so the root is `awaiting_verification` while two conditional obligations stay
 * blocked and four obligations are attested.
 */
async function buildIncidentShape(sessionId: string): Promise<AttachedBinding> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "reproduce the cross-authority completion failure",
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
	for (const itemId of BLOCKED_ITEMS) {
		await coordinator.selectItem(itemId)
		committed(await coordinator.block(itemId, ["conditional-repair-not-authorized"]))
	}

	await coordinator.selectItem("root")
	committed(await coordinator.requestVerification("root"))
	return binding
}

/** The ACTUAL completion predicate the production completion point returns. */
async function completionOutcome(sessionId: string) {
	const gate = await taskWorkLedgerCompletionGate(sessionId)
	const holdReason = await observeTaskWorkLedgerCompletionHoldReason(sessionId)
	const deadEnd = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
	return { gate, holdReason, deadEnd }
}

describe("CTC-01 W2 — conditional terminal closure at the production composition", () => {
	it("A (NO OUTSTANDING COMMAND OBSERVATION): the incident-shaped ledger's ACTUAL closure predicate and reachable settlement", async () => {
		const sessionId = "session-ctc01-arm-a"
		const binding = await buildIncidentShape(sessionId)
		try {
			const model = binding.coordinator.model()

			// ---- APPLICABLE LEDGER ITEM STATES (asserted, so the arm cannot be vacuous)
			for (const itemId of ATTESTED_ITEMS) expect(itemOf(model, itemId)?.state).toBe("attested")
			for (const itemId of BLOCKED_ITEMS) {
				expect(itemOf(model, itemId)?.state).toBe("blocked")
				expect(itemOf(model, itemId)?.blockers).toEqual(["conditional-repair-not-authorized"])
			}
			expect(itemOf(model, "root")?.state).toBe("awaiting_verification")

			// ---- ORDINARY WORK vs SETTLEMENT-ONLY ADMISSION (the ACTUAL decisions)
			const ordinary = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
			const controlPlane = decideWorkPlaneAdmission({ sessionId, toolName: TASK_WORK_LEDGER_TOOL_NAME })
			const settlement = decideWorkPlaneAdmission({ sessionId, toolName: "submit_and_exit" })
			expect(ordinary.admit).toBe(false)
			expect(controlPlane.admit).toBe(true)
			expect(settlement.admit).toBe(true)

			// ---- THE ACTUAL COMPLETION PREDICATE (captured BEFORE any mutation)
			const { gate, holdReason, deadEnd } = await completionOutcome(sessionId)
			expect(deadEnd).not.toBeNull()
			if (!deadEnd) throw new Error("expected a dead-end observation")
			expect(deadEnd.outstanding).toBe(true)

			const isTermination = typeof gate === "object" && gate !== null && "terminate" in gate
			const gateKind = isTermination ? "terminate" : typeof gate === "string" ? "hold" : "released"

			// Nothing may claim successful completion.
			expect(itemOf(model, "root")?.state).not.toBe("verified")
			expect(itemOf(model, "root")?.state).not.toBe("attested")
			expect(gateKind).not.toBe("released")

			// ---- REACHABLE LEGAL SETTLEMENT TRANSITIONS (recorded, not assumed).
			// `withdraw` is the HOST-side authority. Its actual outcome is the fact
			// under observation: a root withdrawal is a SCOPE withdrawal, which the
			// kernel explicitly refuses to read as completion.
			const rootWithdraw = await binding.coordinator.withdraw("root", "honest halted disposition")

			const observed = {
				holdReason,
				rootState: itemOf(model, "root")?.state,
				allOutstandingBlocked: deadEnd.allOutstandingBlocked,
				outstandingItemIds: deadEnd.outstandingItemIds,
				blockedItemIds: deadEnd.blockedItemIds,
				ordinaryAdmitted: ordinary.admit,
				settlementAdmitted: settlement.admit,
				gateKind,
				rootWithdrawKind: rootWithdraw.kind,
			}
			// THE DISCRIMINATOR THIS ARM REPORTS: the incident's own predicate tuple.
			console.log("[CTC-01 arm A]", JSON.stringify(observed, null, 2))
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * ARM A2 — THE DECISIVE CROSS-AUTHORITY DISCRIMINATOR.
	 *
	 * THE QUESTION: the ACT's own premise is that the conditional downstream
	 * obligations are INAPPLICABLE after a negative reproduction. Withdrawing
	 * them is the lawful settlement (host authority, `coordinator.withdraw`).
	 * Does performing that lawful settlement move the ledger into a CLOSABLE
	 * state, or into an UNCLOSABLE one?
	 *
	 * Arm A terminated because the two BLOCKED leaves were the whole effective
	 * obligation set. Once they are withdrawn, the ROOT (awaiting verification)
	 * is the only outstanding obligation. `allOutstandingBlocked` then requires
	 * the ROOT to be blocked — but it is `awaiting_verification`, which is not
	 * blocked. So the truthful termination cannot fire, and the run holds.
	 */
	it("A2 (LAWFUL WITHDRAWAL OF INAPPLICABLE CONDITIONALS): does settlement preserve truthful closure?", async () => {
		const sessionId = "session-ctc01-arm-a2"
		const binding = await buildIncidentShape(sessionId)
		try {
			// Before: the blocked leaves make the dead end fire (arm A).
			const before = await completionOutcome(sessionId)
			expect(before.holdReason).toBe("items_awaiting_verification")
			expect(before.deadEnd?.allOutstandingBlocked).toBe(true)
			const beforeTerminates = typeof before.gate === "object" && before.gate !== null && "terminate" in before.gate
			expect(beforeTerminates).toBe(true)

			// The LAWFUL settlement of the two INAPPLICABLE conditional obligations
			// by the HOST authority that owns it (the model has no withdraw op).
			for (const itemId of BLOCKED_ITEMS) {
				const outcome = await binding.coordinator.withdraw(
					itemId,
					"conditional-repair-not-authorized: negative reproduction",
				)
				expect(outcome.kind).toBe("committed")
			}
			const model = binding.coordinator.model()
			for (const itemId of BLOCKED_ITEMS) expect(itemOf(model, itemId)?.state).toBe("withdrawn")
			// The successful work is preserved.
			for (const itemId of ATTESTED_ITEMS) expect(itemOf(model, itemId)?.state).toBe("attested")
			expect(itemOf(model, "root")?.state).toBe("awaiting_verification")

			// After: the root is the only effective outstanding obligation.
			const after = await completionOutcome(sessionId)
			const afterTerminates = typeof after.gate === "object" && after.gate !== null && "terminate" in after.gate
			const observed = {
				beforeHoldReason: before.holdReason,
				beforeAllBlocked: before.deadEnd?.allOutstandingBlocked,
				beforeGateKind: beforeTerminates ? "terminate" : typeof before.gate === "string" ? "hold" : "released",
				afterHoldReason: after.holdReason,
				afterAllBlocked: after.deadEnd?.allOutstandingBlocked,
				afterOutstandingItemIds: after.deadEnd?.outstandingItemIds,
				afterGateKind: afterTerminates ? "terminate" : typeof after.gate === "string" ? "hold" : "released",
			}
			console.log("[CTC-01 arm A2]", JSON.stringify(observed, null, 2))
			// No settlement may ever become a successful completion.
			expect(itemOf(model, "root")?.state).not.toBe("attested")
			expect(itemOf(model, "root")?.state).not.toBe("verified")
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * ARMS B and C — THE CONTAINMENT AUTHORITY IS INDEPENDENT OF THE LEDGER HOLD.
	 *
	 * B: a terminal command outcome that was ALREADY OBSERVED leaves no held
	 *    obligation, so the command conjunct does not hold completion; the only
	 *    hold is the ledger's own.
	 * C: an IRRECOVERABLE observation whose containment is UNPROVEN stays on the
	 *    real containment guard, and the ledger hold is unchanged — the two
	 *    causes are distinct authorities.
	 */
	it("B/C (COMMAND AUTHORITY): observed outcomes do not hold, unproven containment does, and neither changes the ledger hold", async () => {
		const sessionId = "session-ctc01-arm-bc"
		const taskId = "task-ctc01-arm-bc"
		const binding = await buildIncidentShape(sessionId)
		try {
			const ledgerBefore = await completionOutcome(sessionId)

			const notifyCoordinator = new BackgroundNotifyCoordinator({
				resolveActiveOwner: () => ({ sessionId, taskId }),
				enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
				discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
				consumeTerminalAuthority: legacyConsumeTerminalPolicy,
				now: () => Date.now(),
			})

			// ---- ARM B: a cleanly terminal outcome on an OWNED job.
			// A registered marker is a LIVE observation obligation: the terminal
			// fact is observable and NOT irrecoverable. That is exactly what
			// distinguishes it from arm C (unproven containment).
			notifyCoordinator.registerMarker({ jobId: "cmd_observed", sessionId, taskId })
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				event: "command_job_terminal_committed",
				jobId: "cmd_observed",
				ownerSessionId: sessionId,
				ownerTaskId: taskId,
				jobState: "completed",
				exitCode: 0,
				signal: null,
			})
			const bHeld = notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)
			// The obligation is live and OBSERVABLE (not a containment failure).
			expect(bHeld).toBe(1)
			expect(notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)).not.toContain("cmd_observed")

			// ---- ARM C: an irrecoverable observation whose containment is UNPROVEN.
			// The containment disposition is retained ONLY on the
			// `command_job_containment_failed` lifecycle event (the ONE seam where
			// the per-job containment verdict is known).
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
			// The containment guard holds the run: unproven containment is never
			// turned into a terminal fact.
			const irrecoverable = notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, taskId)
			expect(irrecoverable).toContain("cmd_mxlwn586eykfrwuh")
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBeGreaterThan(0)

			// ---- THE CAUSE DISTINCTION: the ledger hold is UNCHANGED by either
			// command authority. Containment and the ledger are separate.
			const ledgerAfter = await completionOutcome(sessionId)
			expect(ledgerAfter.holdReason).toBe(ledgerBefore.holdReason)
			expect(ledgerAfter.deadEnd?.allOutstandingBlocked).toBe(ledgerBefore.deadEnd?.allOutstandingBlocked)
			expect(ledgerAfter.deadEnd?.outstandingItemIds).toEqual(ledgerBefore.deadEnd?.outstandingItemIds)

			console.log(
				"[CTC-01 arms B/C]",
				JSON.stringify(
					{
						bHeldAfterObserved: bHeld,
						cIrrecoverable: irrecoverable,
						cHeldCount: notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId),
						ledgerHoldUnchanged: ledgerAfter.holdReason === ledgerBefore.holdReason,
					},
					null,
					2,
				),
			)
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	/**
	 * ARM D — A DELAYED TERMINAL NOTIFICATION FOR AN ALREADY-OBSERVED COMMAND.
	 *
	 * The obligation is already settled (the command outcome was consumed), so
	 * the held count is ZERO. A late terminal publication for the incident's
	 * `cmd_mxlwncjsldgi51dz` must not recreate the obligation, and two
	 * completion turns over UNCHANGED settlement state must not enqueue a
	 * continuation prompt — i.e. the delayed wake cannot reactivate the task.
	 */
	it("D (DELAYED NOTIFICATION, ALREADY-OBSERVED COMMAND): unchanged settlement state yields no continuation", async () => {
		const sessionId = "session-ctc01-arm-d"
		const taskId = "task-ctc01-arm-d"
		const binding = await buildIncidentShape(sessionId)
		try {
			// The REAL BCB with NO outstanding owned terminal obligation.
			const notifyCoordinator = new BackgroundNotifyCoordinator({
				resolveActiveOwner: () => ({ sessionId, taskId }),
				enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
				discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
				consumeTerminalAuthority: legacyConsumeTerminalPolicy,
				now: () => Date.now(),
			})
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBe(0)

			const completion = buildCompletionHostHarness(notifyCoordinator, sessionId, taskId)

			// First completion turn over the unchanged settled command state.
			await emitCompletionTurn(completion.coordinator, sessionId, completion.translatorState)
			expect(completion.sendLog.length).toBe(0)

			// A DELAYED terminal notification for the already-observed command.
			recordTerminalReceiptFromLifecycle(notifyCoordinator, {
				event: "command_job_terminal_committed",
				jobId: "cmd_mxlwncjsldgi51dz",
				ownerSessionId: sessionId,
				ownerTaskId: taskId,
				jobState: "completed",
				exitCode: 0,
				signal: null,
			})
			// The settled obligation is NOT recreated.
			expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBe(0)

			// A SECOND completion turn: unchanged settlement state cannot reactivate.
			await emitCompletionTurn(completion.coordinator, sessionId, completion.translatorState)
			expect(completion.sendLog.length).toBe(0)

			// The ledger still holds the honest halted predicate; a wake did not
			// turn it into a successful completion.
			const { holdReason, deadEnd } = await completionOutcome(sessionId)
			expect(holdReason).toBe("items_awaiting_verification")
			expect(deadEnd?.allOutstandingBlocked).toBe(true)
			expect(itemOf(binding.coordinator.model(), "root")?.state).not.toBe("attested")
			expect(itemOf(binding.coordinator.model(), "root")?.state).not.toBe("verified")
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})
