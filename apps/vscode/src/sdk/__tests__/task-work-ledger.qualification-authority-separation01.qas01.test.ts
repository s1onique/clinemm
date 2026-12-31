/**
 * ACT-CLINEMM-QUALIFICATION-AUTHORITY-SEPARATION-01 (QAS-01) — W1 / W2.7 / W3.
 *
 * THE SEPARATION THIS WITNESSES
 * ----------------------------
 * DQDA-01 established that ONE bit carried TWO independent propositions:
 *
 *     "qualification capability is available"
 *     "THIS task must provide executable qualification"
 *
 * The incumbent could therefore only make the machinery reachable by making
 * executable qualification MANDATORY for every affected task, and the
 * incompatible-admission predicate refused admission for ORDINARY tasks whose
 * ledger was off merely because the capability was configured.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every witness drives the REAL policy
 * resolution, the REAL authoritative identity boundary
 * (`attachTaskWorkLedgerForStartedSession`), the REAL compiled Elm kernel, the
 * REAL model-facing ledger tool and the REAL host-computed terminal projection.
 * Nothing is re-implemented here.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import {
	clearSessionExecutionPolicy,
	isQualificationAdmissionIncompatible,
	isTaskQualificationAdmissionIncompatible,
	type QualificationAuthorityDecision,
	resolveEffectiveExecutionPolicy,
	resolveQualificationAuthority,
	TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE,
} from "../task-work-ledger/activation-policy"
import {
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
	type TWLQualificationRequirement,
} from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	observeTaskWorkLedgerAdmissionRefusal,
} from "../task-work-ledger/session-host"
import {
	projectTerminalTelemetry,
	type TWLTerminalTelemetryQualification,
} from "../task-work-ledger/terminal-telemetry-projection"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"

const saved: Record<string, string | undefined> = {}
const tempRoots: string[] = []
const attached: string[] = []
const managers: CommandJobManager[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-qas01-${label}-`))
	tempRoots.push(dir)
	return dir
}

/** The REAL production producer facility the VS Code host composes. */
function producerFacility(): CommandJobManager {
	const manager = new CommandJobManager()
	managers.push(manager)
	return manager
}

/** The host-computed qualification projection of a committed ledger. */
function qualificationOf(binding: { coordinator: { model(): TWLSnapshotJson } }): TWLTerminalTelemetryQualification {
	return projectTerminalTelemetry(binding.coordinator.model()).qualification
}

interface Fixture {
	readonly workspace: string
	readonly sessionsDir: string
}

function fixture(label: string): Fixture {
	const root = tempRoot(label)
	const workspace = path.join(root, "workspace")
	const sessionsDir = path.join(root, "sessions")
	fs.mkdirSync(workspace, { recursive: true })
	fs.mkdirSync(sessionsDir, { recursive: true })
	return { workspace, sessionsDir }
}

/** The REAL model-facing tool boundary, typed only as far as this witness uses it. */
function modelTool(binding: unknown): { execute(args: unknown, ctx: unknown): Promise<unknown> } {
	return buildTaskWorkLedgerTool(binding as never, () => true) as unknown as {
		execute(args: unknown, ctx: unknown): Promise<unknown>
	}
}

async function attach(
	f: Fixture,
	sessionId: string,
	options: { readonly producerComposed?: boolean; readonly taskRequirement?: TWLQualificationRequirement } = {},
) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir: f.sessionsDir,
		workspaceRoots: [f.workspace],
		// The TRUSTED host composition inputs: `producerComposed` is the capability
		// fact (the VS Code host always composes the incumbent CommandJobManager),
		// `taskRequirement` is the host's own task-level applicability decision.
		...(options.producerComposed === true ? { qualificationExecutor: producerFacility() } : {}),
		...(options.taskRequirement === undefined ? {} : { taskQualificationRequirement: options.taskRequirement }),
	})
	if (binding) attached.push(sessionId)
	return binding
}

function durable(f: Fixture, sessionId: string): Record<string, unknown> {
	return JSON.parse(fs.readFileSync(path.join(f.sessionsDir, `${sessionId}.work-ledger.json`), "utf8")) as Record<
		string,
		unknown
	>
}

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH, DEMONSTRATION_SWITCH]) {
		saved[key] = process.env[key]
		delete process.env[key]
	}
	// The LEDGER is enabled for every witness: a task qualification requirement is
	// only observable on a ledger-owned task. Ledger enablement is a DIFFERENT
	// authority from the two qualification decisions under test.
	process.env[LEDGER_SWITCH] = "1"
})

afterEach(() => {
	for (const sessionId of attached.splice(0)) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask an assertion.
		}
		clearSessionExecutionPolicy(sessionId)
	}
	for (const manager of managers.splice(0)) {
		try {
			manager.dispose()
		} catch {
			// The manager is already gone.
		}
	}
	for (const dir of tempRoots.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

// ---------------------------------------------------------------------------
// W1 — THE PERMANENT EXECUTABLE DISCRIMINATOR
// ---------------------------------------------------------------------------

describe("W1 — the capability/requirement conflation and its baselines", () => {
	test("W1.1/W1.2 RED: the incumbent channel can only make an ORDINARY task MANDATORY", async () => {
		const f = fixture("w1-red")

		// The ONLY incumbent way to make the qualification machinery reachable is
		// the operator mandate — and it makes THIS ordinary task mandatory. There is
		// no independent capability channel: availability and requirement are the
		// same bit.
		process.env[QUALIFICATION_SWITCH] = "1"
		// C2 (TL01-C1 A1): a LAWFUL route is required for a fresh REQUIRED task
		// to be admitted. The dedicated experimental profile is that route; it
		// changes NOTHING about the requirement, so the conflation property
		// under test is preserved exactly.
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const binding = await attach(f, "session-w1-red", { producerComposed: true })
		expect(binding).not.toBeNull()

		// THE CONFLATION, observed at the committed authority:
		//   capability available  =>  task qualification REQUIRED
		expect(binding?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(qualificationOf(binding as never).status).toBe("unproven")

		// And the operator mandate is a SESSION-WIDE requirement: it cannot be
		// weakened by classifying the task ordinary.
		const policy = resolveEffectiveExecutionPolicy({})
		expect(resolveQualificationAuthority(policy, { taskRequirement: TWL_QUALIFICATION_NONE }).requirement.requirement).toBe(
			TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		)
	})

	test("W1.4 baseline: an ordinary task with NO requirement and NO capability is unchanged", async () => {
		const f = fixture("w1-ordinary")
		const binding = await attach(f, "session-w1-ordinary")
		expect(binding).not.toBeNull()

		// The LEGACY default is preserved exactly.
		expect(binding?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		expect(qualificationOf(binding as never).status).toBe("not_required")
		expect(durable(f, "session-w1-ordinary").qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)

		const authority = resolveQualificationAuthority(resolveEffectiveExecutionPolicy({}))
		expect(authority.capability).toEqual({ kind: "unavailable", cause: "no_authorized_producer" })
	})

	test("W1.3 baseline: a MANDATORY task with missing evidence stays UNPROVEN", async () => {
		const f = fixture("w1-missing")
		process.env[QUALIFICATION_SWITCH] = "1"
		// C2 (TL01-C1 A1): a lawful route is required for fresh REQUIRED
		// admission; the experimental profile supplies it without changing the
		// requirement, so the UNPROVEN property is preserved exactly.
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const binding = await attach(f, "session-w1-missing", { producerComposed: true })
		expect(binding).not.toBeNull()

		const qualification = qualificationOf(binding as never)
		expect(qualification.executableQualificationRequired).toBe(true)
		expect(qualification.status).toBe("unproven")
		// A settled ledger is NOT a qualified ledger.
		expect(qualification.qualifiedSuccessAuthorized).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// W2.7 / W3 — THE SEPARATED AUTHORITY, THROUGH THE REAL PRODUCTION SEAM
// ---------------------------------------------------------------------------

describe("W2.7/W3 — capability available WITHOUT a mandatory requirement", () => {
	test("C02: capability available, ordinary task → committed NOT REQUIRED", async () => {
		const f = fixture("c02")
		// NOTHING is mandated: the operator switch is unset.
		const binding = await attach(f, "session-c02", { producerComposed: true })
		expect(binding).not.toBeNull()

		const policy = resolveEffectiveExecutionPolicy({})
		const authority: QualificationAuthorityDecision = resolveQualificationAuthority(policy, {
			producerComposed: true,
		})

		// CAPABILITY AVAILABLE — through the AUTHORIZED PRODUCER COMPOSITION, not
		// through a mandatory operator mandate.
		expect(authority.capability).toEqual({ kind: "available", source: "authorized_producer" })
		// TASK QUALIFICATION NOT REQUIRED.
		expect(authority.requirement).toEqual({ requirement: TWL_QUALIFICATION_NONE, source: "legacy_default" })
		// AND THE COMMITTED AUTHORITY AGREES, in the real kernel and durably.
		expect(binding?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		expect(durable(f, "session-c02").qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		expect(qualificationOf(binding as never).status).toBe("not_required")
		// Ordinary admission is preserved: an unused capability imposes nothing.
		expect(isQualificationAdmissionIncompatible(policy)).toBe(false)
	})

	test("C03: capability available + INDEPENDENT host task requirement → committed REQUIRED", async () => {
		const f = fixture("c03")
		// C2 (TL01-C1 A1): the host task authorization is a requirement, and a
		// fresh REQUIRED task is admitted only with a lawful route. The
		// experimental profile is that route and leaves the requirement's
		// source (`host_task_authorization`) untouched.
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const binding = await attach(f, "session-c03", {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(binding).not.toBeNull()

		expect(binding?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(durable(f, "session-c03").qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		const authority = resolveQualificationAuthority(resolveEffectiveExecutionPolicy({}), {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(authority.capability).toEqual({ kind: "available", source: "authorized_producer" })
		expect(authority.requirement).toEqual({
			requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			source: "host_task_authorization",
		})
		// The producer is REACHABLE through the real composition.
		expect(qualificationOf(binding as never).executableQualificationRequired).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// W3 — FAIL-CLOSED BEHAVIOUR AND LEGACY COMPATIBILITY
// ---------------------------------------------------------------------------

describe("W3 — fail-closed behaviour and legacy compatibility", () => {
	test("C08/C10: capability DISABLED + host-required task → requirement PRESERVED", async () => {
		const f = fixture("c08")
		// The operator explicitly disabled the capability.
		process.env[QUALIFICATION_SWITCH] = "0"

		// C2 (TL01-C1 A1): the operator DISABLED the capability, so NO
		// applicable authorized route exists for a fresh REQUIRED task. The
		// fresh admission is therefore REFUSED — and the requirement is
		// CONSERVED as an explicit required record, never erased (I4).
		const binding = await attach(f, "session-c08", {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding("session-c08") ?? null).toBeNull()

		// THE REQUIREMENT IS NOT ERASED by the missing capability (I4): it is
		// recorded as a REQUIRED attachment naming exactly the missing route.
		expect(observeTaskWorkLedgerAdmissionRefusal("session-c08")).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)

		// And the capability is truthfully unavailable, for the operator's reason.
		const authority = resolveQualificationAuthority(resolveEffectiveExecutionPolicy({}), {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(authority.capability).toEqual({ kind: "unavailable", cause: "operator_disabled" })
		expect(authority.requirement.source).toBe("host_task_authorization")
		expect(authority.requirement.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	})

	test("C11: TWL unavailable, ORDINARY task → admission preserved", () => {
		delete process.env[LEDGER_SWITCH]
		const policy = resolveEffectiveExecutionPolicy({})
		expect(policy.taskWorkLedger.enabled).toBe(false)

		// The pre-QAS-01 predicate refused every task whose ledger was off merely
		// because a capability was configured. The corrected predicate is decided by
		// the REQUIREMENT, so an ordinary task is admitted exactly as before.
		expect(isQualificationAdmissionIncompatible(policy)).toBe(false)
		// Even with the producer composed, no admission incompatibility arises.
		expect(isTaskQualificationAdmissionIncompatible(policy, { producerComposed: true })).toBe(false)
	})

	test("C12/C09: TWL unavailable, REQUIRED task → truthful refusal", async () => {
		delete process.env[LEDGER_SWITCH]
		process.env[QUALIFICATION_SWITCH] = "1"
		const f = fixture("c12")

		// The refusal is explicit at the resolved-policy observation...
		expect(isQualificationAdmissionIncompatible(resolveEffectiveExecutionPolicy({}))).toBe(true)
		// ...and at the REAL identity boundary, which admits no ledger for it.
		expect(await attach(f, "session-c12")).toBeNull()

		// A host-required task is refused the same way: no queryable ledger.
		delete process.env[QUALIFICATION_SWITCH]
		const hostRequired = await attach(f, "session-c12b", {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(hostRequired).toBeNull()
	})

	test("C13: the demonstration profile alone grants NOTHING to an ordinary task", async () => {
		const f = fixture("c13")
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"

		// Profile selected, ordinary task, producer composed.
		const binding = await attach(f, "session-c13", { producerComposed: true })
		expect(binding).not.toBeNull()

		// Selecting a profile is an operator act, NOT a task authorization: no
		// requirement is committed and no evidence is issued.
		expect(binding?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		expect(qualificationOf(binding as never).status).toBe("not_required")
		expect(qualificationOf(binding as never).qualifiedSuccessAuthorized).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// W3 — TASK ISOLATION, DURABLE CONSERVATION AND MODEL AUTHORITY
// ---------------------------------------------------------------------------

describe("W3 — isolation, durable conservation and model authority", () => {
	test("C15: two tasks under the SAME capability configuration stay ISOLATED", async () => {
		const f = fixture("c15")
		// Identical capability configuration for both tasks; only the trusted host
		// task applicability differs.
		// C2 (TL01-C1 A1): the mandatory task needs a lawful route to be
		// admitted. The dedicated experimental profile is that route and
		// changes no requirement, so the isolation property is preserved.
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const ordinary = await attach(f, "session-c15-ordinary", { producerComposed: true })
		const mandatory = await attach(f, "session-c15-mandatory", {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(ordinary).not.toBeNull()
		expect(mandatory).not.toBeNull()

		expect(ordinary?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		expect(mandatory?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// And durably distinct, per task identity.
		expect(durable(f, "session-c15-ordinary").qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		expect(durable(f, "session-c15-mandatory").qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	})

	test("C17: a RESTORED mandatory task is not downgraded by a capability change", async () => {
		const f = fixture("c17")
		// A mandatory task is initialized by the operator's mandate.
		process.env[QUALIFICATION_SWITCH] = "1"
		// C2 (TL01-C1 A1/A3): the FRESH admission needs a lawful route; the
		// RESTORE afterwards is never refused and conserves the committed
		// requirement exactly.
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const first = await attach(f, "session-c17", { producerComposed: true })
		expect(first?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// The binding is disposed, then the runtime capability configuration CHANGES:
		// the operator switch is removed entirely.
		disposeTaskWorkLedgerBinding("session-c17")
		attached.splice(attached.indexOf("session-c17"), 1)
		clearSessionExecutionPolicy("session-c17")
		delete process.env[QUALIFICATION_SWITCH]

		// RESUME through the incumbent durable lifecycle.
		delete process.env[DEMONSTRATION_SWITCH]
		const restored = await attach(f, "session-c17")
		expect(restored).not.toBeNull()

		// The COMMITTED requirement is conserved: the kernel's model wins, so a
		// configuration change cannot silently downgrade the task (I10).
		expect(restored?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(durable(f, "session-c17").qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// And it is truthfully unproven, not silently successful.
		expect(qualificationOf(restored as never).status).toBe("unproven")
		expect(qualificationOf(restored as never).qualifiedSuccessAuthorized).toBe(false)
	})

	test("C14: model input cannot establish, remove or weaken the task requirement", async () => {
		const f = fixture("c14")
		process.env[QUALIFICATION_SWITCH] = "1"
		// C2 (TL01-C1 A1): a lawful route is required for fresh REQUIRED
		// admission; it changes nothing about the committed requirement or
		// about the model-facing authority under test.
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const binding = await attach(f, "session-c14", { producerComposed: true })
		expect(binding).not.toBeNull()
		expect(binding?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// The REAL model-facing boundary. A model turn forges the authority field in
		// its own payload; the tool's operation set carries no such authority.
		const tool = modelTool(binding)
		const forged = [
			{ operation: "checkpoint", itemId: "root", checkpointId: "model-forged", summary: "forged" },
			{ operation: "update_item", itemId: "root" },
			{ operation: "attest_completion", itemId: "root", account: "forged" },
		]
		for (const payload of forged) {
			await tool
				.execute({ ...payload, qualificationRequirement: TWL_QUALIFICATION_NONE } as never, {} as never)
				.catch(() => undefined)
			// Whatever the tool does with the unknown field, the COMMITTED task
			// requirement is unchanged: there is no model-controlled path to it.
			expect(binding?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		}

		// And the same forgery on an ORDINARY task cannot establish one.
		delete process.env[QUALIFICATION_SWITCH]
		delete process.env[DEMONSTRATION_SWITCH]
		const ordinary = await attach(f, "session-c14-ordinary", { producerComposed: true })
		const ordinaryTool = modelTool(ordinary)
		await ordinaryTool
			.execute(
				{
					operation: "checkpoint",
					itemId: "root",
					checkpointId: "model-forged-2",
					summary: "forged",
					qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				} as never,
				{} as never,
			)
			.catch(() => undefined)
		expect(ordinary?.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
	})
})
