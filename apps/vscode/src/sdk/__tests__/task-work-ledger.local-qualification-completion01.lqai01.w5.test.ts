/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01 (LQAI-01, W5) —
 * THE CONNECTED COMPLETION TRAJECTORIES.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Each witness settles every ledger
 * obligation through the production coordinator, then asks the REAL kernel
 * (`evaluateCompletion()`) whether completion is permitted. The only remaining
 * dimension is therefore the executable qualification, which is moved — or not
 * moved — by the REAL local producer executing a REAL child process in a REAL
 * git fixture and by the host consuming its receipt.
 *
 *   E1 ordinary task, no qualification        -> completion PERMITTED
 *   E2 mandatory, no check executed           -> completion REFUSED
 *   E3 mandatory, real check fails            -> completion REFUSED
 *   E4 mandatory, real check passes           -> completion PERMITTED
 *   E5 source changes after the PASS          -> completion REFUSED again
 *   E6 model fabricates a PASS                -> completion REFUSED
 *   E7 receipt lost across a restart          -> REFUSED, requalify to PERMIT
 *   E8 stronger assurance demanded            -> completion REFUSED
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
	revokeStaleBoundLocalQualification,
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

function makeWorkspace(files: Record<string, string>): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "lqai01-w5-"))
	tempRoots.push(root)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqai01w5@example.invalid"])
	gitIn(root, ["config", "user.name", "LQAI01 W5"])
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

function sessionsRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `lqai01-w5-sessions-${label}-`))
	tempRoots.push(dir)
	return dir
}

async function openLedger(workspace: string, sessionId: string, requirement: string, sessionsDir: string = sessionsRoot("open")) {
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationRequirement: requirement as never,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(binding).not.toBeNull()
	return binding as NonNullable<typeof binding>
}

/** Settle every obligation, so only the qualification dimension remains. */
async function settleObligations(
	ledger: {
		coordinator: {
			requestVerification(id: string): Promise<{ kind: string }>
			attestSemanticCompletion(input: never): Promise<{ kind: string }>
		}
	},
	evidenceRef: string,
) {
	expect((await ledger.coordinator.requestVerification("root")).kind).toBe("committed")
	const attested = await ledger.coordinator.attestSemanticCompletion({
		itemId: "root",
		attestationId: "att-lqai01-w5",
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: [evidenceRef],
	} as never)
	expect(attested.kind).toBe("committed")
}

/** The KERNEL's completion decision: `permitted`, or the hold identity. */
async function completionDecision(ledger: {
	coordinator: { evaluateCompletion(): Promise<{ kind: string; effect?: { kind?: string; hold?: string } }> }
}): Promise<string> {
	const outcome = await ledger.coordinator.evaluateCompletion()
	if (outcome.kind === "committed") return "permitted"
	if (outcome.kind === "not_persisted" && outcome.effect?.kind === "hold_parent_completion") {
		return outcome.effect.hold ?? "hold"
	}
	return outcome.kind
}

const QUALIFICATION_HOLD = "executable_qualification_unproven"

/**
 * The HOST-COMPUTED qualification status of the committed ledger.
 *
 * It is used where the witness must observe that a PASS made the task
 * qualified WITHOUT consuming the ledger's one completion decision:
 * `evaluateCompletion()` COMMITS completion and freezes the ledger, so a
 * witness that still has a trajectory left must not call it early.
 */
function qualificationStatusOf(ledger: { coordinator: { model(): unknown } }): string {
	return projectTerminalTelemetry(ledger.coordinator.model() as never).qualification.status
}

describe("LQAI-01 W5 — the connected completion trajectories", () => {
	test("E1 ORDINARY_TASK: an ordinary task completes with no qualification", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const ledger = await openLedger(workspace, "session-lqai01-w5-e1", TWL_QUALIFICATION_NONE)
		await settleObligations(ledger, "subject.txt")

		expect(await completionDecision(ledger)).toBe("permitted")
	})

	test("E2 MANDATORY_NO_CHECK: a mandatory task is refused while no check ran", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const ledger = await openLedger(workspace, "session-lqai01-w5-e2", TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		await settleObligations(ledger, "subject.txt")

		expect(await completionDecision(ledger)).toBe(QUALIFICATION_HOLD)
	})

	test("E3 MANDATORY_FAILING: a genuinely failing check leaves completion refused", async () => {
		const workspace = makeWorkspace({ "check.js": FAIL_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w5-e3"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		await settleObligations(ledger, "subject.txt")

		const check = checkFor("w5-failing")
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

		expect(await completionDecision(ledger)).toBe(QUALIFICATION_HOLD)
	})

	test("E4 MANDATORY_PASS: a genuine local pass permits completion", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w5-e4"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		await settleObligations(ledger, "subject.txt")
		expect(await completionDecision(ledger)).toBe(QUALIFICATION_HOLD)

		const check = checkFor("w5-pass")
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
		expect(
			await consumeBoundLocalQualification({
				coordinator: ledger.coordinator,
				binding: bound.binding,
				receipt,
			}),
		).toMatchObject({ kind: "accepted" })

		expect(await completionDecision(ledger)).toBe("permitted")
	})

	test("E5 STALE_AFTER_PASS: advancing the source revokes the pass and refuses completion", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w5-e5"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		await settleObligations(ledger, "subject.txt")

		const check = checkFor("w5-stale")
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
		expect(
			await consumeBoundLocalQualification({
				coordinator: ledger.coordinator,
				binding: bound.binding,
				receipt,
			}),
		).toMatchObject({ kind: "accepted" })
		// The PASS made the task qualified — observed WITHOUT spending the
		// ledger's single completion decision.
		expect(qualificationStatusOf(ledger)).toBe("satisfied")

		// THE SOURCE ADVANCES after the pass.
		fs.writeFileSync(path.join(workspace, "subject.txt"), "advanced\n")

		// The host re-checks applicability and WITHDRAWS the current authority.
		const revocation = await revokeStaleBoundLocalQualification({
			coordinator: ledger.coordinator,
			binding: bound.binding,
			recordedSubjectDigest: receipt.postSource?.subjectDigest ?? null,
		})
		expect(revocation).toMatchObject({ revoked: true, reason: "subject_advanced" })

		expect(await completionDecision(ledger)).toBe(QUALIFICATION_HOLD)
	})

	test("E6 FABRICATED_PASS: a model-claimed pass leaves completion refused", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w5-e6"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		await settleObligations(ledger, "subject.txt")

		const check = checkFor("w5-fabricated")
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
		const fabricated = JSON.parse(JSON.stringify(genuine)) as TWLLocalQualificationReceipt
		expect(
			await consumeBoundLocalQualification({
				coordinator: ledger.coordinator,
				binding: bound.binding,
				receipt: fabricated,
			}),
		).toMatchObject({ kind: "refused", reason: "receipt_unverified" })

		expect(await completionDecision(ledger)).toBe(QUALIFICATION_HOLD)
	})

	test("E7 RESTART: a lost receipt refuses completion until the check is rerun", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w5-e7"
		const sessionsDir = sessionsRoot("e7")
		const first = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED, sessionsDir)
		await settleObligations(first, "subject.txt")

		const check = checkFor("w5-restart")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: first.coordinator,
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
		expect(
			await consumeBoundLocalQualification({
				coordinator: first.coordinator,
				binding: bound.binding,
				receipt,
			}),
		).toMatchObject({ kind: "accepted" })
		expect(qualificationStatusOf(first)).toBe("satisfied")

		// HOST RESTART: a restored ledger carries HISTORY, not current authority.
		first.coordinator.dispose()
		const second = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED, sessionsDir)
		expect((await second.coordinator.resume()).kind).toBe("committed")
		expect(await completionDecision(second)).toBe(QUALIFICATION_HOLD)

		// REQUALIFICATION IS THE REMEDY: rerun the AUTHORIZED local check.
		const freshCheck = checkFor("w5-restart")
		const rebound = bindLocalQualificationToCommittedRequirement({
			coordinator: second.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check: freshCheck,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(rebound.kind).toBe("bound")
		if (rebound.kind !== "bound") return
		const rerun = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check: freshCheck,
		})
		expect(
			await consumeBoundLocalQualification({
				coordinator: second.coordinator,
				binding: rebound.binding,
				receipt: rerun,
			}),
		).toMatchObject({ kind: "accepted" })
		expect(await completionDecision(second)).toBe("permitted")
	})

	test("E8 STRONGER_ASSURANCE: a task demanding isolated execution refuses local evidence", async () => {
		const workspace = makeWorkspace({ "check.js": PASS_SCRIPT, "subject.txt": "subject\n" })
		const sessionId = "session-lqai01-w5-e8"
		const ledger = await openLedger(workspace, sessionId, TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		await settleObligations(ledger, "subject.txt")

		const check = checkFor("w5-stronger")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "ISOLATED_COMMITTED_SUBJECT",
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

		expect(
			await consumeBoundLocalQualification({
				coordinator: ledger.coordinator,
				binding: bound.binding,
				receipt,
			}),
		).toMatchObject({ kind: "refused", reason: "assurance_downgrade_refused" })

		expect(await completionDecision(ledger)).toBe(QUALIFICATION_HOLD)
	})
})
