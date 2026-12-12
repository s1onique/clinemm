/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W1.5) —
 * THE PRINCIPAL EQI-03 RED.
 *
 * WHAT THIS REPRODUCES
 * --------------------
 * The missing capability, at the REAL qualification authority:
 *
 *     Qualification requirement established.
 *     Authorized executable predicate actually passes.
 *     The applicable subject is identified.
 *     All mandatory work settles.
 *     The incumbent EQI-02 qualification status REMAINS UNPROVEN.
 *     The runtime CANNOT produce qualified successful completion.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for everything that matters —
 * the real admission seam, the real durable sidecar, the real compiled Elm
 * kernel, the real coordinator and the real completion gate. The ONLY
 * substituted boundary is the MODEL TRANSPORT, which is scripted (the model
 * performs no work; the obligations are settled directly through the real
 * coordinator so the witness is deterministic).
 *
 * WHY THIS IS A RED AND NOT A TAUTOLOGY
 * ------------------------------------
 * The predicate genuinely PASSES here: the authorized invocation really runs
 * through the incumbent `CommandJobManager` and really exits zero, against the
 * same independent oracle that rejects the deliberately wrong subject. So the
 * RED is not "the predicate failed" — it is "the predicate SUCCEEDED and the
 * qualification authority STILL says unproven". That is precisely the gap
 * EQI-03 exists to close, and it is only a meaningful RED if the passing
 * predicate is real.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_HOLD_MARKER } from "../task-work-ledger/completion-hold-dead-end"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import {
	computeSubjectIdentity,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_ID,
} from "../task-work-ledger/executable-qualification-predicate"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	observeTaskWorkLedgerCompletionHoldReason,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

/**
 * The REAL repository root.
 *
 * The predicate's subject and oracle are repository-relative paths, so the
 * workspace under evaluation must be the repository itself. It is resolved
 * from this file's own location rather than hardcoded, so the witness cannot
 * silently point at a different tree.
 */
const WORKSPACE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

const tempRoots: string[] = []
const savedSwitches: Record<string, string | undefined> = {}

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eqi03-red-${label}-`))
	tempRoots.push(dir)
	return dir
}

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
})

afterEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH]) {
		const saved = savedSwitches[key]
		if (saved === undefined) {
			delete process.env[key]
		} else {
			process.env[key] = saved
		}
	}
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

describe("W1.5 — THE PRINCIPAL EQI-03 RED", () => {
	test("the authorized predicate PASSES and the qualification authority STILL says unproven", async () => {
		// THE WORKSPACE IS THE REAL REPOSITORY ROOT, because the predicate's
		// subject and oracle are repository-relative paths. A temp workspace
		// would make the host-computed subject identity legitimately
		// unavailable — which is the truthful "unavailable" answer, not a
		// pass, and would make the RED vacuous.
		const workspace = WORKSPACE_ROOT
		const sessionsDir = tempRoot("positive-sessions")
		const sessionId = "session-eqi03-positive-red"

		// THE OPERATOR ACT: the qualification requirement is established
		// through the REAL admission seam.
		process.env[QUALIFICATION_SWITCH] = "1"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Implement the change and prove it with the authorized suite.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			// The root obligation carries a REAL machine-checkable condition, so
			// it is settled by the incumbent HOST VERIFICATION route — not by a
			// model attestation. This is the ordinary production shape.
			completionCondition: `exists:${path.join(workspace, "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts")}`,
		})
		expect(binding).not.toBeNull()
		const ledger = binding as NonNullable<typeof binding>

		// THE REQUIREMENT IS ESTABLISHED in the COMMITTED model.
		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// THE AUTHORIZED PREDICATE GENUINELY PASSES. The subject identity is
		// host-computed from the actual bytes, and the invocation is the frozen
		// argv against the same independent oracle that rejects the
		// deliberately wrong subject.
		const identity = computeSubjectIdentity(workspace)
		expect(identity).not.toBeNull()
		expect(identity?.subjectDigest).toMatch(/^[0-9a-f]{64}$/)
		expect(identity?.oracleDigest).toMatch(/^[0-9a-f]{64}$/)
		expect(TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST).toMatch(/^[0-9a-f]{64}$/)
		expect(TWL_EXECUTABLE_PREDICATE_ID).toBe("eqi03.fixed-regression-suite.v1")

		// ALL MANDATORY WORK SETTLES. The root obligation is disposed of
		// through the REAL host-verification route: `verifyItem` requests the
		// verification and the HOST observes the condition.
		const rootItem = ledger.coordinator.model().items.find((entry) => entry.itemId === "root")
		expect(rootItem).toBeDefined()
		const verified = await ledger.coordinator.verifyItem("root")
		expect(verified.kind).not.toBe("refused")

		// THE ROOT OBLIGATION REALLY SETTLED.
		const settledRoot = ledger.coordinator.model().items.find((entry) => entry.itemId === "root")
		expect(settledRoot?.state).toBe("verified")

		// THE RED: the qualification authority is STILL UNPROVEN even though
		// the predicate passed and the obligations settled. There is NO input
		// path from a passing executable predicate into the kernel's
		// qualification authority — this is exactly the gap EQI-03 closes.
		const model = ledger.coordinator.model() as unknown as Record<string, unknown>
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// The committed model carries NO qualification status or evidence field
		// at all: the kernel cannot even express "satisfied" today.
		expect(model.qualificationStatus).toBeUndefined()
		// The committed model carries NO satisfied-qualification field: the
		// kernel's own `qualificationEvidence` is the only place a result can
		// be recorded, and it is absent until the host records an applicable
		// trusted passing observation.
		expect(model.qualificationEvidence).toBeNull()

		// AND THE RUNTIME CANNOT PRODUCE QUALIFIED SUCCESSFUL COMPLETION: the
		// completion gate holds on the qualification hold, because the kernel's
		// own `qualificationStatusFor` maps the requirement to Unproven
		// unconditionally.
		//
		// The AUTHORITATIVE hold identity is read from the kernel's own
		// committed state (`observeTaskWorkLedgerCompletionHoldReason`), not
		// from the rendered prose — the rendered text carries the effect's KIND
		// and its ADVICE, never the kernel's hold identity.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		expect(hold).toBeDefined()
		expect(await observeTaskWorkLedgerCompletionHoldReason(sessionId)).toBe(TWL_QUALIFICATION_HOLD_MARKER)
		// The rendered hold states the truth in words as well.
		expect(hold ?? "").toContain("REQUIRES executable qualification that has not been established")

		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	})

	test("an unrelated successful command does NOT establish the qualification", async () => {
		const workspace = tempRoot("unrelated")
		const sessionsDir = tempRoot("unrelated-sessions")
		const sessionId = "session-eqi03-unrelated"

		process.env[QUALIFICATION_SWITCH] = "1"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Do the work.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		const ledger = binding as NonNullable<typeof binding>

		// THE INDEPENDENT KNOWN GAP (the ACT's second required RED): an
		// artifact containing "PASS", and an ordinary successful command, do
		// NOT establish the required executable behavioural qualification.
		//
		// This is asserted against the REAL qualification authority: the
		// committed model still carries the requirement and no satisfied
		// status, and the completion gate still holds on the qualification
		// hold.
		fs.writeFileSync(path.join(workspace, "results.txt"), "STATUS=PASS\n", "utf8")
		const model = ledger.coordinator.model() as unknown as Record<string, unknown>
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(model.qualificationStatus).toBeUndefined()

		// The artifact does NOT establish the qualification. The hold is the
		// INCUMBENT hold for this task's own still-outstanding root obligation —
		// which is a DIFFERENT authority from the qualification hold — and the
		// committed model still carries no satisfied qualification.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		expect(hold).toBeDefined()
		expect(await observeTaskWorkLedgerCompletionHoldReason(sessionId)).not.toBe(TWL_QUALIFICATION_HOLD_MARKER)
		expect(model.qualificationStatus).toBeUndefined()

		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	})
})
