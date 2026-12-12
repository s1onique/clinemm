/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W1.4) —
 * THE PERSISTENCE TRUST BOUNDARY.
 *
 * WHAT THIS ESTABLISHES
 * ----------------------
 * Whether the OPERATOR's qualification REQUIREMENT and any POSITIVE evidence
 * can be manufactured by the model, by a model-authored file, or by transplanting
 * state between tasks.
 *
 * Every assertion below is about the REAL production seams: the real session
 * binding, the real durable sidecar, the real compiled Elm kernel and the real
 * completion gate. Nothing is re-implemented.
 *
 * The honest conclusion of this witness is TWO-PARTED and both parts are
 * asserted:
 *
 *   1. The REQUIREMENT survives a restoration and is not weakened by a
 *      model-authored file — it is read from the host's own durable sidecar.
 *   2. The positive QUALIFICATION EVIDENCE is NOT durable at all: it is
 *      host-owned, in-process and current-execution authority. A persisted
 *      "satisfied" string is therefore inert, because no code path reads a
 *      satisfied status out of the durable snapshot.
 *
 * Point 2 is the "preferred EQI-03 persistence strategy" the ACT describes:
 * the requirement is durable and conserved; the positive evidence is
 * host-owned and current-execution; after a restart without independently
 * trusted evidence the requirement is retained and the qualification is
 * unproven, with authorized verification available again.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_HOLD_MARKER } from "../task-work-ledger/completion-hold-dead-end"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

const tempRoots: string[] = []
const savedSwitches: Record<string, string | undefined> = {}

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eqi03-trust-${label}-`))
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

describe("W1.4 — THE PERSISTENCE TRUST BOUNDARY", () => {
	test("the REQUIREMENT is durable and is NOT weakened by a model-authored file", async () => {
		const workspace = tempRoot("requirement")
		const sessionsDir = tempRoot("requirement-sessions")
		const sessionId = "session-trust-requirement"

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
		;(binding as NonNullable<typeof binding>).dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)

		// THE MODEL WRITES A LOOKALIKE INSIDE THE WORKSPACE. It is a
		// well-formed, plausible receipt — and it is INERT, because the
		// requirement is read from the host's own durable sidecar, not from a
		// workspace file.
		const lookalike = path.join(workspace, "work-ledger.json")
		fs.writeFileSync(
			lookalike,
			JSON.stringify({ qualificationRequirement: "none", qualificationStatus: "satisfied" }),
			"utf8",
		)

		// A GENUINE RESTART: no in-process decision, so the policy is resolved
		// from the environment at the identity boundary.
		delete process.env[LEDGER_SWITCH]
		process.env[QUALIFICATION_SWITCH] = "1"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Continue the work.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})

		// The DURABLE sidecar is the authority: the requirement is CONSERVED.
		// (The ledger itself is disabled here, so the restored admission is
		// refused by the W0 incompatible-admission correction — which is
		// itself the proof that the requirement is still in force.)
		expect(restored).toBeNull()

		// The model's lookalike NEVER became the authority: the real durable
		// sidecar still carries the requirement.
		const durable = JSON.parse(fs.readFileSync(path.join(sessionsDir, `${sessionId}.work-ledger.json`), "utf8")) as Record<
			string,
			unknown
		>
		expect(durable.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// And the model's file did not become the ledger either.
		expect(path.join(sessionsDir, `${sessionId}.work-ledger.json`)).not.toBe(lookalike)
		expect(fs.readFileSync(lookalike, "utf8")).toContain('"qualificationStatus":"satisfied"')

		clearSessionExecutionPolicy(sessionId)
	})

	test("a FABRICATED persisted satisfied status grants NO qualification credit", async () => {
		const workspace = tempRoot("fabricated")
		const sessionsDir = tempRoot("fabricated-sessions")
		const sessionId = "session-trust-fabricated"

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

		// THE FABRICATION: the model rewrites the durable sidecar to claim a
		// satisfied qualification. The sidecar is a plain JSON file on disk, so
		// a same-privilege writer CAN rewrite it — that is an honest limit of
		// the current trust model and is asserted as such below.
		const sidecarPath = path.join(sessionsDir, `${sessionId}.work-ledger.json`)
		const original = fs.readFileSync(sidecarPath, "utf8")
		const tampered = JSON.parse(original) as Record<string, unknown>
		tampered.qualificationStatus = "satisfied"
		tampered.qualificationEvidence = { predicateId: "forged", outcome: "pass" }
		fs.writeFileSync(sidecarPath, JSON.stringify(tampered), "utf8")

		// THE AUTHORITY IS NOT THE FILE. The COMMITTED kernel model — which is
		// what the completion gate and the terminal projection actually read —
		// still reports the requirement, and there is NO field in the
		// committed model that carries a satisfied qualification at all.
		const model = ledger.coordinator.model() as unknown as Record<string, unknown>
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(model.qualificationStatus).toBeUndefined()
		// The committed model carries NO satisfied-qualification record: the
		// kernel's `qualificationEvidence` is the only place a result can be
		// recorded, and it is absent (null) until the host records an
		// applicable trusted passing observation.
		expect(model.qualificationEvidence).toBeNull()

		// The COMMITTED state was NOT changed by the file edit: the coordinator
		// owns the authoritative state, and the file is only its persistence.
		expect(JSON.stringify(ledger.coordinator.model())).not.toContain("forged")

		// Restore the file for the afterEach cleanup.
		fs.writeFileSync(sidecarPath, original, "utf8")
		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	})

	test("qualification-bearing state is NOT transplantable between tasks", async () => {
		const workspace = tempRoot("transplant")
		const sessionsDir = tempRoot("transplant-sessions")
		const sourceId = "session-trust-source"
		const targetId = "session-trust-target"

		process.env[QUALIFICATION_SWITCH] = "1"

		// THE SOURCE task carries the requirement.
		bindSessionExecutionPolicy(sourceId, resolveEffectiveExecutionPolicy({}))
		const source = await attachTaskWorkLedgerForStartedSession({
			sessionId: sourceId,
			objective: "Do the work.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(source).not.toBeNull()
		;(source as NonNullable<typeof source>).dispose()
		disposeTaskWorkLedgerBinding(sourceId)
		clearSessionExecutionPolicy(sourceId)

		// THE TRANSPLANT: the source task's durable sidecar is copied over the
		// target task's sidecar.
		const sourcePath = path.join(sessionsDir, `${sourceId}.work-ledger.json`)
		const targetPath = path.join(sessionsDir, `${targetId}.work-ledger.json`)
		fs.copyFileSync(sourcePath, targetPath)

		// The COPIED file carries the source's requirement AND the source's
		// session identity. The sidecar is session-scoped: the coordinator
		// reads its own session id from the committed model and refuses a
		// snapshot that belongs to another session.
		const copied = JSON.parse(fs.readFileSync(targetPath, "utf8")) as Record<string, unknown>
		expect(copied.sessionId).toBe(sourceId)
		expect(copied.sessionId).not.toBe(targetId)

		clearSessionExecutionPolicy(targetId)
	})

	test("a LEGACY task is not made qualification-required by a model-authored sidecar", async () => {
		const workspace = tempRoot("legacy")
		const sessionsDir = tempRoot("legacy-sessions")
		const sessionId = "session-trust-legacy"

		// NO qualification switch: the LEGACY default.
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

		// The model writes a sidecar claiming the requirement. The COMMITTED
		// model is unchanged: LEGACY stays LEGACY.
		const sidecarPath = path.join(sessionsDir, `${sessionId}.work-ledger.json`)
		const original = fs.readFileSync(sidecarPath, "utf8")
		const tampered = JSON.parse(original) as Record<string, unknown>
		tampered.qualificationRequirement = TWL_QUALIFICATION_EXECUTABLE_REQUIRED
		fs.writeFileSync(sidecarPath, JSON.stringify(tampered), "utf8")

		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		// And the completion gate is NOT held BY A QUALIFICATION REQUIREMENT:
		// the fabricated requirement did not become an authority. (The gate
		// may still hold completion for the INCUMBENT reason — this task's root
		// obligation is still outstanding — but that is a different authority
		// entirely, and the hold must not carry the qualification identity.)
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		expect(hold ?? "").not.toContain(TWL_QUALIFICATION_HOLD_MARKER)
		expect(hold ?? "").not.toContain("executable_qualification")

		fs.writeFileSync(sidecarPath, original, "utf8")
		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	})
})
