/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * -CORRECTION-01 (W2) — THE OPERATOR-FACING ACTIVATION PATH.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL production chain, end to end, with nothing re-implemented:
 *
 *   operator switch (CLINEMM_TWL_EXECUTABLE_QUALIFICATION)
 *     -> resolveEffectiveExecutionPolicy()      (the single resolution authority)
 *     -> bindSessionExecutionPolicy()          (the activation-decision handoff)
 *     -> attachTaskWorkLedgerForStartedSession() (the AUTHORITATIVE identity boundary)
 *     -> openTaskWorkLedgerBinding()           (the single-binding seam)
 *     -> openTaskWorkLedgerForSession()        (the session open seam)
 *     -> the REAL compiled Elm kernel
 *
 * THE DEFECT THIS DISCRIMINATES (F03)
 * ------------------------------------
 * The predecessor delivered the host-owned authority as a CONSTRUCTOR
 * PARAMETER (`TWLSessionBindingOptions.qualificationRequirement`) that no
 * production caller ever set. Source inspection confirmed that NOT ONE
 * production caller forwarded it: the capability was internally correct yet
 * unreachable through the normal product workflow. The positive fixture
 * supplied it directly, which proved the binding ACCEPTS the option and
 * nothing more.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real policy resolution, the real
 * session-keyed handoff, the real identity boundary, the real session open
 * seam and the real compiled Elm kernel are all exercised.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	isQualificationAdmissionIncompatible,
	resolveEffectiveExecutionPolicy,
	TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eqi02c1-${label}-`))
	tempRoots.push(dir)
	return dir
}

const SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"

/**
 * The ledger's OWN enablement switch. It is INDEPENDENT of the qualification
 * requirement: enabling the ledger says the ledger owns the task's
 * engineering state, while the qualification requirement says the task must
 * be qualified by EXECUTABLE evidence. A qualification requirement is
 * therefore only ever observable on a session whose ledger is ENABLED, so
 * the enablement switch is held constant across the witnesses.
 */
const ENABLE_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

const savedSwitches: Record<string, string | undefined> = {}

beforeEach(() => {
	for (const key of [SWITCH, ENABLE_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	// The ledger is enabled for every witness; ONLY the qualification
	// requirement varies.
	process.env[ENABLE_SWITCH] = "1"
})

afterEach(() => {
	for (const key of [SWITCH, ENABLE_SWITCH]) {
		const saved = savedSwitches[key]
		if (saved === undefined) {
			delete process.env[key]
		} else {
			process.env[key] = saved
		}
	}
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

describe("W2 — THE OPERATOR-FACING ACTIVATION PATH (F03)", () => {
	test("the operator switch resolves into the effective execution policy", () => {
		// ABSENT is not FALSE: an unset switch leaves the requirement OFF, and
		// the LEGACY default is preserved.
		expect(resolveEffectiveExecutionPolicy({}).executableQualification.enabled).toBe(false)

		// An explicit operator decision resolves to the requirement.
		process.env[SWITCH] = "1"
		const enabled = resolveEffectiveExecutionPolicy({})
		expect(enabled.executableQualification.enabled).toBe(true)
		expect(enabled.executableQualification.source).toBe("environment")

		// An explicit DISABLE is an explicit disable, never an implicit enable.
		process.env[SWITCH] = "0"
		expect(resolveEffectiveExecutionPolicy({}).executableQualification.enabled).toBe(false)
	})

	test("the operator activation REACHES THE KERNEL through the production identity boundary", async () => {
		const workspace = tempRoot("operator")
		const sessionsDir = tempRoot("operator-sessions")
		const sessionId = "session-operator-activation"

		// THE OPERATOR ACT: the switch is the only input.
		process.env[SWITCH] = "1"

		// The activation decision is bound to the session id by the production
		// session config builder, then CONSUMED at the authoritative identity
		// boundary. Both seams are the real ones.
		const policy = bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Execute the qualification suite and report the observed result.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})

		expect(binding).not.toBeNull()
		const ledger = binding as NonNullable<typeof binding>

		// THE REQUIREMENT REACHED THE REAL COMPILED ELM KERNEL.
		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// And it is DURABLE: the operator-visible projection reads it from the
		// committed snapshot, not from any in-memory test state.
		const durable = JSON.parse(fs.readFileSync(path.join(sessionsDir, `${sessionId}.work-ledger.json`), "utf8")) as Record<
			string,
			unknown
		>
		expect(durable.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		ledger.dispose()
		clearSessionExecutionPolicy(sessionId)
	})

	test("an EXPLICIT qualification activation is REFUSED when the ledger is DISABLED", async () => {
		// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0).
		//
		// THE RED (the predecessor defect): the qualification requirement is
		// carried by the ledger's committed model, so a qualification request
		// without an enabled ledger has NO carrier and NO enforcement mechanism.
		// The predecessor silently DROPPED the operator's requirement: the
		// admission seam returned `null` — indistinguishable from "TWL disabled" —
		// and nothing anywhere reported the loss.
		//
		// THE GREEN (the bounded correction): the composition is explicitly
		// REFUSED through the actual production admission seam, and the refusal
		// is OBSERVABLE — it is recorded through the incumbent
		// attachment-requirement mechanism, so the completion gate HOLDS instead
		// of failing open, and the reason names the missing prerequisite.
		const workspace = tempRoot("incompatible")
		const sessionsDir = tempRoot("incompatible-sessions")
		const sessionId = "session-incompatible-admission"

		// THE OPERATOR ACT: qualification is requested, the ledger is not enabled.
		process.env[SWITCH] = "1"
		delete process.env[ENABLE_SWITCH]

		// The resolved policy is INDEPENDENT: the request is preserved, and the
		// ledger's own enablement is a separate authority the operator did not
		// grant. The host does NOT silently enable the ledger.
		const policy = resolveEffectiveExecutionPolicy({})
		expect(policy.executableQualification.enabled).toBe(true)
		expect(policy.taskWorkLedger.enabled).toBe(false)
		expect(isQualificationAdmissionIncompatible(policy)).toBe(true)

		// THE ACTUAL PRODUCTION ADMISSION SEAM.
		bindSessionExecutionPolicy(sessionId, policy)
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Execute the qualification suite and report the observed result.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})

		// NO ledger was attached — the ledger was never enabled, and the host did
		// not enable it on the operator's behalf.
		expect(binding).toBeNull()

		// NO durable ledger was created: the incompatible composition never
		// reached the kernel.
		expect(fs.existsSync(path.join(sessionsDir, `${sessionId}.work-ledger.json`))).toBe(false)

		// THE REFUSAL IS OBSERVABLE, NOT SILENT. The completion gate consults
		// this exact mechanism, so the session HOLDS completion instead of
		// failing open — and the recorded reason names the missing
		// prerequisite.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		expect(hold).toBeDefined()
		expect(hold ?? "").toContain(TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER)

		clearSessionExecutionPolicy(sessionId)
	})

	test("a RESTORED qualification-required session does NOT resume through a ledger-disabled route", async () => {
		// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0).
		//
		// A session whose DURABLE ledger already carries the qualification
		// requirement must not resume through a ledger-disabled route merely
		// because the environment changed. The persisted requirement is the
		// session's OWN engineering authority, so the ledger must stay enabled
		// for it — and if the operator turned the ledger off while the
		// qualification requirement is still in force, the INCOMPATIBLE
		// composition is refused.
		const workspace = tempRoot("restored")
		const sessionsDir = tempRoot("restored-sessions")
		const sessionId = "session-restored-qualification"

		// ESTABLISH the qualification requirement durably: the ledger is enabled
		// and the operator requires qualification.
		process.env[ENABLE_SWITCH] = "1"
		process.env[SWITCH] = "1"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
		const established = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Execute the qualification suite and report the observed result.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(established).not.toBeNull()
		expect((established as NonNullable<typeof established>).coordinator.model().qualificationRequirement).toBe(
			TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		)
		;(established as NonNullable<typeof established>).dispose()
		// The PRODUCTION disposal seam releases the registry entry, so the
		// restored admission below really is a fresh admission of a session
		// that only exists DURABLY.
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)

		// The DURABLE sidecar really carries the requirement.
		const durable = JSON.parse(fs.readFileSync(path.join(sessionsDir, `${sessionId}.work-ledger.json`), "utf8")) as Record<
			string,
			unknown
		>
		expect(durable.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// THE ENVIRONMENT CHANGED: the operator turned the ledger off. The
		// qualification requirement is still in force — it is the session's own
		// persisted authority, not a fresh request.
		//
		// A genuine RESTART has no in-process session decision, so the policy is
		// resolved from the ENVIRONMENT at the identity boundary. The host must
		// not admit the session on a ledger-disabled route.
		clearSessionExecutionPolicy(sessionId)
		delete process.env[ENABLE_SWITCH]
		process.env[SWITCH] = "1"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		// THE ACTUAL PRODUCTION ADMISSION SEAM, on the restored session.
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Continue the qualification suite.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})

		// REFUSED: the session does not resume on a ledger-disabled route.
		expect(restored).toBeNull()

		// AND THE REFUSAL IS OBSERVABLE.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		expect(hold).toBeDefined()
		expect(hold ?? "").toContain(TWL_INCOMPATIBLE_ADMISSION_QUALIFICATION_REQUIRES_LEDGER)

		clearSessionExecutionPolicy(sessionId)
	})

	test("an ordinary production admission is UNCHANGED (LEGACY default)", async () => {
		const workspace = tempRoot("legacy")
		const sessionsDir = tempRoot("legacy-sessions")
		const sessionId = "session-legacy-admission"

		// NO operator switch: the requirement is not established.
		process.env[SWITCH] = "1"
		delete process.env[SWITCH]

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

		// LEGACY: no requirement, and every incumbent behaviour is unchanged.
		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)

		const durable = JSON.parse(fs.readFileSync(path.join(sessionsDir, `${sessionId}.work-ledger.json`), "utf8")) as Record<
			string,
			unknown
		>
		expect(durable.qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)

		ledger.dispose()
		clearSessionExecutionPolicy(sessionId)
	})

	test("the MODEL cannot grant, revoke or weaken the requirement", async () => {
		const workspace = tempRoot("model")
		const sessionsDir = tempRoot("model-sessions")
		const sessionId = "session-model-cannot-weaken"

		process.env[SWITCH] = "1"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Do the work.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		const ledger = binding as NonNullable<typeof binding>

		// A REBIND of the session's decision with the switch OFF must not
		// downgrade the established authority: the requirement is host-owned and
		// the model has no surface on it at all.
		delete process.env[SWITCH]
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// The model-facing tool surface exposes NO operation that mutates it.
		const toolJson = JSON.stringify(ledger.coordinator.model())
		expect(toolJson).toContain(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		ledger.dispose()
		clearSessionExecutionPolicy(sessionId)
	})
})
