/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01 (LQAI-01, W4) —
 * CONNECTED CONSUMPTION WITNESSES.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Each witness drives a REAL child
 * process through the incumbent `CommandJobManager` inside a REAL temporary git
 * repository, consumes the receipt through the production binding seam, and
 * reads the result from the REAL compiled Elm kernel through the REAL host
 * terminal projection (`projectTerminalTelemetry`). No completion authority is
 * simulated.
 *
 *   D01 genuine pass        -> kernel records CURRENT authority, status `satisfied`
 *   D02 no receipt          -> status `unproven`
 *   D03 failing check       -> refused, status `unproven`
 *   D04 stale source        -> refused, status `unproven`
 *   D05 fabricated receipt  -> refused, status `unproven`
 *   D06 unbound binding     -> refused, status `unproven`
 *   D07 ordinary task       -> no binding, status `not_required`
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
} from "../task-work-ledger/contracts"
import {
	bindLocalQualificationToCommittedRequirement,
	consumeBoundLocalQualification,
} from "../task-work-ledger/local-qualification-authority"
import {
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
	type TWLLocalQualificationReceipt,
} from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []

afterAll(() => {
	for (const manager of managers) {
		try {
			manager.dispose()
		} catch {
			// best effort
		}
	}
	for (const root of tempRoots) {
		try {
			fs.rmSync(root, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
})

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

/** A REAL committed git repository, which is also the qualified workspace. */
function makeWorkspace(files: Record<string, string>): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "lqai01-w4-"))
	tempRoots.push(root)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqai01w4@example.invalid"])
	gitIn(root, ["config", "user.name", "LQAI01 W4"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	for (const [relative, content] of Object.entries(files)) {
		const absolute = path.join(root, relative)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, content)
	}
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

const PASS_SCRIPT = "process.exit(0)\n"
const FAIL_SCRIPT = "process.exit(3)\n"

function newManager(): CommandJobManager {
	const manager = new CommandJobManager()
	managers.push(manager)
	return manager
}

function checkFor(checkId: string) {
	return declareAuthorizedLocalCheck({
		checkId,
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

async function openLedger(
	workspace: string,
	sessionId: string,
	requirement: string,
	options: { readonly attestationAuthorized?: boolean } = {},
) {
	const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "lqai01-w4-sessions-"))
	tempRoots.push(sessionsDir)
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationRequirement: requirement as never,
		...(options.attestationAuthorized === true
			? {
					completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
					rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				}
			: {}),
	})
	expect(binding).not.toBeNull()
	return binding as NonNullable<typeof binding>
}

/** The HOST-COMPUTED qualification projection of the committed kernel model. */
function qualificationOf(binding: { coordinator: { model(): unknown } }) {
	return projectTerminalTelemetry(binding.coordinator.model() as never).qualification
}

describe("LQAI-01 W4 — genuine local receipts through the incumbent completion authority", () => {
	test("D01 GENUINE_PASS: a real local pass moves the kernel qualification status", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d01"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const check = checkFor("w4-genuine")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		// BEFORE: required and unproven.
		expect(qualificationOf(ledger).status).toBe("unproven")
		expect(qualificationOf(ledger).qualifiedSuccessAuthorized).toBe(false)

		// A REAL child process, in the INCUMBENT working copy.
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		const consumption = await consumeBoundLocalQualification({
			coordinator: ledger.coordinator,
			binding: bound.binding,
			receipt,
		})
		expect(consumption).toEqual({ kind: "accepted", qualificationStatus: "satisfied" })

		// AFTER: the KERNEL now holds current authority, and the host projection
		// reports the requirement as satisfied.
		const projection = qualificationOf(ledger)
		expect(projection.status).toBe("satisfied")
		expect(projection.qualifiedSuccessAuthorized).toBe(true)
	})

	test("D02 NO_RECEIPT: without a receipt the requirement stays unproven", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d02"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		expect(qualificationOf(ledger).status).toBe("unproven")
		expect(qualificationOf(ledger).qualifiedSuccessAuthorized).toBe(false)
	})

	test("D03 FAILING_CHECK: a genuinely failing local check grants nothing", async () => {
		const workspace = makeWorkspace({ "check.js": FAIL_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d03"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const check = checkFor("w4-failing")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(receipt.outcome).toBe("fail")

		const consumption = await consumeBoundLocalQualification({
			coordinator: ledger.coordinator,
			binding: bound.binding,
			receipt,
		})
		expect(consumption).toMatchObject({ kind: "refused", reason: "outcome_not_pass" })
		expect(qualificationOf(ledger).status).toBe("unproven")
		expect(qualificationOf(ledger).qualifiedSuccessAuthorized).toBe(false)
	})

	test("D04 STALE_SOURCE: a pass is refused after the source advances", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d04"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const check = checkFor("w4-stale")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		// THE SOURCE ADVANCES between the pass and the consumption.
		fs.writeFileSync(path.join(workspace, "subject.txt"), "advanced\n")

		const consumption = await consumeBoundLocalQualification({
			coordinator: ledger.coordinator,
			binding: bound.binding,
			receipt,
		})
		expect(consumption).toMatchObject({ kind: "refused", reason: "stale_source" })
		expect(qualificationOf(ledger).status).toBe("unproven")
	})

	test("D05 FABRICATED_RECEIPT: a hand-built receipt establishes nothing", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d05"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const check = checkFor("w4-fabricated")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const genuine = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(genuine.outcome).toBe("pass")

		// A MODEL-CLAIMED look-alike: shape and every field survive, authority does not.
		const fabricated = JSON.parse(JSON.stringify(genuine)) as TWLLocalQualificationReceipt

		const consumption = await consumeBoundLocalQualification({
			coordinator: ledger.coordinator,
			binding: bound.binding,
			receipt: fabricated,
		})
		expect(consumption).toMatchObject({ kind: "refused", reason: "receipt_unverified" })
		expect(qualificationOf(ledger).status).toBe("unproven")
		expect(qualificationOf(ledger).qualifiedSuccessAuthorized).toBe(false)
	})

	test("D06 UNBOUND_BINDING: a look-alike binding carries no authority", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d06"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		const check = checkFor("w4-unbound")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		const lookAlikeBinding = JSON.parse(JSON.stringify(bound.binding))

		const consumption = await consumeBoundLocalQualification({
			coordinator: ledger.coordinator,
			binding: lookAlikeBinding,
			receipt,
		})
		expect(consumption).toMatchObject({ kind: "refused", reason: "binding_unverified" })
		expect(qualificationOf(ledger).status).toBe("unproven")
	})

	test("D08 PERMITS_COMPLETION: the kernel holds completion until the genuine pass is consumed", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d08"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED, {
			attestationAuthorized: true,
		})

		// SETTLE every obligation, so the ONLY remaining dimension is qualification.
		// The kernel requires an explicit verification REQUEST before an
		// attestation may settle an obligation (`attestation_without_request`).
		expect((await ledger.coordinator.requestVerification("root")).kind).toBe("committed")
		const attested = await ledger.coordinator.attestSemanticCompletion({
			itemId: "root",
			attestationId: "att-w4-d08",
			account: "the requested engineering work was carried out and the result reported",
			evidenceRefs: ["check.js"],
		})
		expect(attested.kind).toBe("committed")
		const before = await ledger.coordinator.evaluateCompletion()
		expect(before.kind).toBe("not_persisted")
		if (before.kind !== "not_persisted") return
		expect(before.effect).toMatchObject({
			kind: "hold_parent_completion",
			hold: "executable_qualification_unproven",
		})

		// A REAL local pass in the incumbent working copy, consumed by the host.
		const check = checkFor("w4-permits")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(receipt.outcome).toBe("pass")
		const consumption = await consumeBoundLocalQualification({
			coordinator: ledger.coordinator,
			binding: bound.binding,
			receipt,
		})
		expect(consumption.kind).toBe("accepted")

		// AFTER: completion is PERMITTED. This is the property the ACT exists for.
		const after = await ledger.coordinator.evaluateCompletion()
		expect(after.kind).toBe("committed")
	})

	test("D07 ORDINARY_TASK: no binding exists and the status stays not_required", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w4-d07"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_NONE)

		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check: checkFor("w4-ordinary"),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound).toMatchObject({ kind: "refused", reason: "requirement_not_executable" })

		const projection = qualificationOf(ledger)
		expect(projection.executableQualificationRequired).toBe(false)
		expect(projection.status).toBe("not_required")
		expect(projection.qualifiedSuccessAuthorized).toBe(false)
	})
})
