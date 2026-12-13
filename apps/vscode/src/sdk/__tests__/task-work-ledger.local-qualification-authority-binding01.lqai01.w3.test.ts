/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01 (LQAI-01, W3) —
 * FOCUSED WITNESSES FOR THE COMMITTED-REQUIREMENT BINDING.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every witness drives the REAL compiled
 * Elm kernel through the production `openTaskWorkLedgerForSession` binding, so
 * the executable-qualification REQUIREMENT is the one the kernel actually
 * committed at task admission — never a value a witness (or a model) supplied.
 *
 * What is proven here:
 *
 *   B01 a mandatory task BINDS a host-authorized local check
 *   B02 an ORDINARY task is refused (no obligation is invented)
 *   B03 a model-authored look-alike check is refused (no executable enters)
 *   B04 a foreign session cannot bind
 *   B05 a foreign task cannot bind
 *   B06 the requirement SURVIVES a restart, so requalification is the remedy
 *   B07 the model-facing tool surface exposes no binding operation
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, test } from "vitest"

import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import {
	bindLocalQualificationToCommittedRequirement,
	hasLocalQualificationBindingCapability,
	resolveBoundLocalCheck,
} from "../task-work-ledger/local-qualification-authority"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

afterAll(() => {
	for (const root of tempRoots) {
		try {
			fs.rmSync(root, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
})

interface Fixture {
	readonly workspace: string
	readonly sessionsDir: string
}

function fixture(label: string): Fixture {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `lqai01-w3-${label}-`))
	tempRoots.push(root)
	const workspace = path.join(root, "workspace")
	const sessionsDir = path.join(root, "sessions")
	fs.mkdirSync(workspace, { recursive: true })
	fs.mkdirSync(sessionsDir, { recursive: true })
	return { workspace, sessionsDir }
}

/** Open the REAL ledger with a HOST-CHOSEN task-level requirement. */
async function openLedger(
	f: Fixture,
	sessionId: string,
	requirement: typeof TWL_QUALIFICATION_NONE | typeof TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
) {
	const binding = await openTaskWorkLedgerForSession({
		// The HOST owns the activation decision; this witness supplies it
		// explicitly rather than depending on an environment switch.
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: f.sessionsDir,
		workspaceRoots: [f.workspace],
		qualificationRequirement: requirement,
	})
	expect(binding).not.toBeNull()
	return binding as NonNullable<typeof binding>
}

/** A host-authorized check (mints the in-process capability). */
function hostCheck(checkId: string) {
	return declareAuthorizedLocalCheck({
		checkId,
		executable: process.execPath,
		argv: ["-e", "process.exit(0)"],
		cwdRelative: "",
		executionDeadlineMs: 5_000,
		successCriterion: "exit_status_zero",
		relevantPaths: [],
	})
}

describe("LQAI-01 W3 — binding a host-authorized local check to the committed requirement", () => {
	test("B01 MANDATORY_BINDS: a mandatory task binds a host-authorized local check", async () => {
		const f = fixture("bind")
		const sessionId = "session-lqai01-w3-b01"
		const binding = await openLedger(f, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const check = hostCheck("b01-host-check")

		const outcome = bindLocalQualificationToCommittedRequirement({
			coordinator: binding.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: f.workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})

		expect(outcome.kind).toBe("bound")
		if (outcome.kind !== "bound") return
		expect(outcome.binding.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(outcome.binding.checkId).toBe("b01-host-check")
		expect(outcome.binding.checkDefinitionDigest).toBe(check.definitionDigest)
		expect(outcome.binding.bindingDigest.startsWith("sha256:")).toBe(true)
		expect(hasLocalQualificationBindingCapability(outcome.binding)).toBe(true)
		expect(resolveBoundLocalCheck(outcome.binding)).toBe(check)

		// The binding grants NO credit: the committed requirement is still unproven.
		const model = binding.coordinator.model() as unknown as Record<string, unknown>
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	})

	test("B02 ORDINARY_REFUSED: an ordinary task is refused and acquires no obligation", async () => {
		const f = fixture("ordinary")
		const sessionId = "session-lqai01-w3-b02"
		const binding = await openLedger(f, sessionId, TWL_QUALIFICATION_NONE)

		const outcome = bindLocalQualificationToCommittedRequirement({
			coordinator: binding.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: f.workspace,
			check: hostCheck("b02-host-check"),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})

		expect(outcome).toMatchObject({ kind: "refused", reason: "requirement_not_executable" })
		const model = binding.coordinator.model() as unknown as Record<string, unknown>
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
	})

	test("B03 FABRICATED_CHECK_REFUSED: a model-authored look-alike check cannot bind", async () => {
		const f = fixture("fabricated")
		const sessionId = "session-lqai01-w3-b03"
		const binding = await openLedger(f, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const genuine = hostCheck("b03-host-check")

		// A look-alike carrying the SAME definition fields and digest.
		const lookAlike = Object.freeze({
			checkId: genuine.checkId,
			executable: "/bin/sh",
			argv: Object.freeze(["-c", "exit 0"]),
			cwdRelative: "",
			executionDeadlineMs: genuine.executionDeadlineMs,
			successCriterion: genuine.successCriterion,
			relevantPaths: Object.freeze([]),
			definitionDigest: genuine.definitionDigest,
		})

		const outcome = bindLocalQualificationToCommittedRequirement({
			coordinator: binding.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: f.workspace,
			check: lookAlike as never,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})

		expect(outcome).toMatchObject({ kind: "refused", reason: "check_not_authorized" })
	})

	test("B04 FOREIGN_SESSION_REFUSED: another session cannot bind this ledger", async () => {
		const f = fixture("session")
		const sessionId = "session-lqai01-w3-b04"
		const binding = await openLedger(f, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		const outcome = bindLocalQualificationToCommittedRequirement({
			coordinator: binding.coordinator,
			taskId: sessionId,
			sessionId: "session-lqai01-w3-b04-other",
			workspaceRoot: f.workspace,
			check: hostCheck("b04-host-check"),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})

		expect(outcome).toMatchObject({ kind: "refused", reason: "session_mismatch" })
	})

	test("B05 FOREIGN_TASK_REFUSED: another task cannot bind this ledger", async () => {
		const f = fixture("task")
		const sessionId = "session-lqai01-w3-b05"
		const binding = await openLedger(f, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		const outcome = bindLocalQualificationToCommittedRequirement({
			coordinator: binding.coordinator,
			taskId: "task-lqai01-w3-b05-other",
			sessionId,
			workspaceRoot: f.workspace,
			check: hostCheck("b05-host-check"),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})

		expect(outcome).toMatchObject({ kind: "refused", reason: "task_mismatch" })
	})

	test("B06 RESTART_REQUALIFICATION: the requirement survives a restart and a fresh check rebinds", async () => {
		const f = fixture("restart")
		const sessionId = "session-lqai01-w3-b06"
		const first = await openLedger(f, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const firstOutcome = bindLocalQualificationToCommittedRequirement({
			coordinator: first.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: f.workspace,
			check: hostCheck("b06-host-check"),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(firstOutcome.kind).toBe("bound")

		// A RESTORED binding is a look-alike: shape survives, authority does not.
		const restored = JSON.parse(JSON.stringify(firstOutcome.kind === "bound" ? firstOutcome.binding : {}))
		expect(hasLocalQualificationBindingCapability(restored)).toBe(false)

		// Restart: release the live writer, then reopen the SAME session sidecar.
		first.coordinator.dispose()

		// Restart: the committed requirement must be CONSERVED even though the
		// reopen explicitly asks for the LEGACY default.
		const second = await openLedger(f, sessionId, TWL_QUALIFICATION_NONE)
		const restoredModel = second.coordinator.model() as unknown as Record<string, unknown>
		expect(restoredModel.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// REQUALIFICATION IS THE REMEDY: a fresh host-authorized check binds again.
		const freshCheck = hostCheck("b06-host-check")
		const secondOutcome = bindLocalQualificationToCommittedRequirement({
			coordinator: second.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: f.workspace,
			check: freshCheck,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(secondOutcome.kind).toBe("bound")
		if (secondOutcome.kind !== "bound") return
		expect(resolveBoundLocalCheck(secondOutcome.binding)).toBe(freshCheck)
	})

	test("B07 MODEL_SURFACE_ABSENT: the model-facing tool exposes no binding operation", () => {
		const source = fs.readFileSync(path.join(import.meta.dirname, "../task-work-ledger/ledger-tool.ts"), "utf8")
		expect(source).not.toMatch(/local-qualification-authority/)
		expect(source).not.toMatch(/bindLocalQualificationToCommittedRequirement/)
		expect(source).not.toMatch(/declareAuthorizedLocalCheck/)
	})
})
