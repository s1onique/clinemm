/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * -CORRECTION-01 (W3) — THE TRUTHFUL NON-QUALIFIED TERMINATION.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL production completion gate:
 *
 *   taskWorkLedgerCompletionGate()      (the runtime's completion-rejection seam)
 *     -> decideCompletionHoldDeadEndTermination()
 *     -> taskWorkLedgerCompletionHold()  (the real hold, from the real kernel)
 *     -> decideCompletionHoldDeadEnd()   (the real decision)
 *
 * driving the REAL compiled Elm kernel through the REAL coordinator, with the
 * REAL durable sidecar. Nothing is re-implemented and no decision is stubbed.
 *
 * THE DEFECT THIS DISCRIMINATES (F04)
 * -----------------------------------
 * The predecessor's R16 witness claimed "the task TERMINATES" but asserted
 * only that the completion was NOT committed and that the qualification was
 * unproven. It never invoked the dead-end decision consumer and never observed
 * an applied runtime terminal outcome, so it established a COMPLETION HOLD,
 * not a truthful TERMINATION.
 *
 * These witnesses therefore assert the APPLIED outcome: the gate returns a
 * TERMINATING decision with a truthful reason, the reason is a
 * qualification dead end (NOT a qualified success), and the qualification
 * remains UNPROVEN in the committed state.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { TWL_QUALIFICATION_DEAD_END_PREFIX, TWL_QUALIFICATION_HOLD_MARKER } from "../task-work-ledger/completion-hold-dead-end"
import { TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED, TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerBinding, taskWorkLedgerCompletionGate } from "../task-work-ledger/session-host"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eqi02c1-w3-${label}-`))
	tempRoots.push(dir)
	return dir
}

const SWITCHES = ["CLINEMM_TWL_COMPLETION_HOLD_DEAD_END"] as const
const saved: Record<string, string | undefined> = {}

beforeEach(() => {
	for (const key of SWITCHES) {
		saved[key] = process.env[key]
		delete process.env[key]
	}
})

afterEach(() => {
	for (const key of SWITCHES) {
		const value = saved[key]
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

const SEMANTIC = "semantic"

async function openQualificationLedger(label: string, workspace: string, sessionsDir?: string) {
	// The PRODUCTION binding seam: `openTaskWorkLedgerBinding` REGISTERS the
	// binding in the session registry the completion gate reads. The lower
	// `openTaskWorkLedgerForSession` seam opens a ledger but does NOT register
	// it, so the gate would observe no binding at all — which is why the
	// predecessor's witness could not observe an applied outcome.
	const binding = await openTaskWorkLedgerBinding({
		sessionId: `session-${label}`,
		taskId: `session-${label}`,
		objective: "Execute the qualification suite and report the observed result.",
		completionCondition: "The qualification has been executed and the result is reported",
		items: [],
		enabled: true,
		sessionsDir: sessionsDir ?? tempRoot(`${label}-sessions`),
		workspaceRoots: [workspace],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: "semantic_attestation" as never,
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	})
	expect(binding).not.toBeNull()
	return binding as NonNullable<typeof binding>
}

function token(binding: Awaited<ReturnType<typeof openQualificationLedger>>): number {
	return binding.coordinator.engineeringRevisionValue()
}

/**
 * Settle an obligation by attestation.
 *
 * The ROOT obligation must be settled as well: the kernel's qualification
 * branch is only reached once EVERY obligation is settled, so a witness that
 * settles only a child never observes the qualification hold at all.
 */
async function settleByAttestation(
	binding: Awaited<ReturnType<typeof openQualificationLedger>>,
	workspace: string,
	itemId: string,
): Promise<void> {
	const artifact = path.join(workspace, `${itemId}-evidence.txt`)
	fs.writeFileSync(artifact, "observed evidence\n", "utf8")
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	await tool.execute(
		{
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId,
			account: `${itemId} is complete and the observed evidence supports it.`,
			evidenceRefs: [artifact],
		},
		{} as never,
	)
}

describe("W3 — THE TRUTHFUL NON-QUALIFIED TERMINATION (F04)", () => {
	test("the REAL completion gate applies a TERMINATING decision when the qualification is unproven", async () => {
		const workspace = tempRoot("gate")
		const binding = await openQualificationLedger("gate", workspace)

		const tool = buildTaskWorkLedgerTool(binding, () => true)
		await tool.execute(
			{
				operation: "propose_breakdown",
				expectedRevision: token(binding),
				parentItemId: "root",
				items: [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }],
			},
			{} as never,
		)
		await settleByAttestation(binding, workspace, "w")
		await settleByAttestation(binding, workspace, "root")

		// THE APPLIED RUNTIME OUTCOME: the real gate returns a TERMINATING
		// decision — this is the observation the predecessor witness never made.
		const gate = await taskWorkLedgerCompletionGate("session-gate")
		expect(gate).toBeDefined()
		expect(typeof gate).toBe("object")
		const decision = gate as { readonly terminate: true; readonly reason: string }
		expect(decision.terminate).toBe(true)
		// The reason is the TRUTHFUL qualification dead end.
		expect(decision.reason.startsWith(TWL_QUALIFICATION_DEAD_END_PREFIX)).toBe(true)
		expect(decision.reason).toContain(TWL_QUALIFICATION_HOLD_MARKER)

		// AND the qualification remains UNPROVEN: a settled ledger is not a
		// QUALIFIED ledger, and the termination is an ABORT, never a success.
		const model = binding.coordinator.model()
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(model.status.kind).not.toBe("terminal")

		binding.dispose()
	})

	test("the dead-end decision CONSUMES the qualification hold even when no obligation is blocked", async () => {
		// The qualification dead end is reachable with NO blocked obligation:
		// every obligation is settled, so there is nothing the model could
		// still discharge, and nothing it ever could — only trusted
		// executable evidence can establish the requirement.
		const workspace = tempRoot("noblocked")
		const binding = await openQualificationLedger("noblocked", workspace)

		const tool = buildTaskWorkLedgerTool(binding, () => true)
		await tool.execute(
			{
				operation: "propose_breakdown",
				expectedRevision: token(binding),
				parentItemId: "root",
				items: [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }],
			},
			{} as never,
		)
		await settleByAttestation(binding, workspace, "w")
		await settleByAttestation(binding, workspace, "root")

		const gate = await taskWorkLedgerCompletionGate("session-noblocked")
		expect(gate).toBeDefined()
		const decision = gate as { readonly terminate: true; readonly reason: string }
		expect(decision.terminate).toBe(true)
		expect(decision.reason.startsWith(TWL_QUALIFICATION_DEAD_END_PREFIX)).toBe(true)

		binding.dispose()
	})

	test("the qualification termination survives the DEAD-END POLICY being disabled", async () => {
		// The qualification dead end is INDEPENDENT of the incumbent
		// blocked-obligation dead-end policy.
		//
		// The incumbent policy governs a DIFFERENT condition — every
		// outstanding obligation BLOCKED — which cannot even hold for a
		// qualification-required task whose obligations are all SETTLED. So
		// gating the qualification route on that policy left a
		// qualification-required task with NO termination route at all, and
		// (EQI-02 providing no positive evidence producer) it would hold
		// forever.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"

		const workspace = tempRoot("policyoff")
		const binding = await openQualificationLedger("policyoff", workspace)

		const tool = buildTaskWorkLedgerTool(binding, () => true)
		await tool.execute(
			{
				operation: "propose_breakdown",
				expectedRevision: token(binding),
				parentItemId: "root",
				items: [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }],
			},
			{} as never,
		)
		await settleByAttestation(binding, workspace, "w")
		await settleByAttestation(binding, workspace, "root")

		// The qualification route still applies: the task ends truthfully with
		// the requirement unproven, instead of holding forever.
		const gate = await taskWorkLedgerCompletionGate("session-policyoff")
		expect(gate).toBeDefined()
		const decision = gate as { readonly terminate: true; readonly reason: string }
		expect(decision.terminate).toBe(true)
		expect(decision.reason.startsWith(TWL_QUALIFICATION_DEAD_END_PREFIX)).toBe(true)

		binding.dispose()
	})

	test("the MODEL cannot downgrade the qualification authority", async () => {
		// The requirement is HOST-OWNED and TASK-BOUND. The model-facing tool
		// surface must expose no operation that mutates it, and no model turn
		// may weaken it.
		const workspace = tempRoot("downgrade")
		const binding = await openQualificationLedger("downgrade", workspace)

		const tool = buildTaskWorkLedgerTool(binding, () => true)
		// The tool's ENTIRE model-facing surface carries no qualification
		// argument: the requirement is not something the model can address.
		const schemaText = JSON.stringify(tool)
		expect(schemaText).not.toContain("qualificationRequirement")
		expect(schemaText).not.toContain("qualification_requirement")

		// A model turn that settles obligations cannot weaken the requirement:
		// the committed requirement is unchanged.
		await tool.execute(
			{
				operation: "propose_breakdown",
				expectedRevision: token(binding),
				parentItemId: "root",
				items: [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }],
			},
			{} as never,
		)
		await settleByAttestation(binding, workspace, "w")
		await settleByAttestation(binding, workspace, "root")
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		binding.dispose()
	})

	test("an unrelated hold text containing the marker does NOT authorize an unauthorized termination", async () => {
		// The marker is checked against the RUNTIME'S OWN RENDERING of the
		// kernel's hold reason, so the decision must not be able to be
		// triggered by text that merely CONTAINS the marker.
		const { decideCompletionHoldDeadEnd } = await import("../task-work-ledger/completion-hold-dead-end")

		// A hold whose text merely CONTAINS the marker, but is NOT the
		// qualification hold, must not terminate on that basis.
		const unrelated = decideCompletionHoldDeadEnd({
			hold: `[TASK WORK LEDGER] Completion is HELD: the ledger could not be evaluated. (${TWL_QUALIFICATION_HOLD_MARKER})`,
			deadEnd: null,
		})
		expect(unrelated.terminate).toBe(false)
		expect(unrelated.reason).not.toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)
	})
})
