/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1)
 * — REPAIR-ADMISSION CONTAINMENT AND THE UNCHANGED-TEST RECOVERY WITNESS.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the trajectory; DIRECT_UNIT for the
 * classification matrix.
 *
 * WHY THIS EXISTS
 * ---------------
 * LQRA-01 admitted a qualification repair after ANY unsuccessful receipt
 * consumption, and it admitted it for ANY ordinary-work tool. Both bounds were
 * missing:
 *
 *   W1 — the recorded signal had no OUTCOME DISCRIMINATOR, so a missing
 *        executable, an assurance downgrade refusal, a foreign-session receipt
 *        or a kernel refusal authorized source-repair work that no source
 *        repair can discharge;
 *   W2 — the admission exception covered the whole ordinary-work surface, so
 *        it was a general widening rather than a bounded repair authority.
 *
 * LQRA-01's own witness was also weaker than its name suggested: the fixture
 * changed the CHECK ITSELF (`process.exit(3)` -> `process.exit(0)`), which
 * proves the host lifecycle but not that an implementation defect is repaired
 * while the engineering oracle is conserved. The witness here uses a REAL test
 * oracle that is NEVER modified and a genuinely WRONG implementation that is.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the real compiled Elm kernel through `attachTaskWorkLedgerForStartedSession`;
 *   - the real host completion gate (`taskWorkLedgerCompletionGate`);
 *   - the real authorized local producer against the incumbent `CommandJobManager`
 *     executing `node check.mjs` in a real git working copy;
 *   - the real work-plane admission decision (`decideWorkPlaneAdmission`);
 *   - the real host classification (`classifyLocalQualificationRepairEligibility`).
 *
 * WHAT IS SUBSTITUTED: nothing in the production path. The fixture supplies the
 * workspace, the wrong implementation and the authorized check definition.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import {
	decideWorkPlaneAdmission,
	isQualificationRepairTool,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import { classifyLocalQualificationRepairEligibility } from "../task-work-ledger/local-qualification-authority"
import { resolveLocalQualificationActivation } from "../task-work-ledger/local-qualification-selection"
import {
	declareAuthorizedLocalCheck,
	hasAuthorizedLocalCheckCapability,
	type TWLLocalQualificationReceipt,
} from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"

const REPAIR_REASON = "qualification_repair_owed"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const saved: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	for (const key of [LEDGER_SWITCH, SEMANTIC_SWITCH, ADMISSION_SWITCH]) {
		saved[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[SEMANTIC_SWITCH] = "1"
	process.env[ADMISSION_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
		try {
			clearSessionExecutionPolicy(sessionId)
		} catch {
			// The policy binding is already gone.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	if (savedClineDir === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = savedClineDir
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

/**
 * THE ENGINEERING ORACLE. It is written ONCE and NEVER modified by any repair:
 * the whole point of this witness is that the check stays identical while the
 * implementation changes.
 */
const CHECK_ORACLE = [
	'import assert from "node:assert/strict"',
	'import { appendFileSync } from "node:fs"',
	'import { add } from "./add.mjs"',
	'appendFileSync("executions.log", "ran\\n")',
	"assert.equal(add(2, 2), 4)",
	"",
].join("\n")

/** THE FIXTURE IMPLEMENTATION. `wrong` is a genuine defect, not a fake exit code. */
function implementationBody(wrong: boolean): string {
	return wrong ? "export function add(a, b) {\n\treturn a - b\n}\n" : "export function add(a, b) {\n\treturn a + b\n}\n"
}

/** A REAL git working copy: the oracle, a tracked implementation and a subject. */
function makeWorkspace(input: { readonly wrong: boolean }): string {
	const root = tempDir("lqra01c1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqra01c1@example.invalid"])
	gitIn(root, ["config", "user.name", "LQRA01 C1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.mjs"), CHECK_ORACLE)
	fs.writeFileSync(path.join(root, "add.mjs"), implementationBody(input.wrong))
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

/**
 * THE REPAIR an agent performs: ONLY the implementation changes, and it is
 * COMMITTED because the producer refuses to qualify an unexplained dirty tree.
 */
function repairImplementation(workspace: string): void {
	fs.writeFileSync(path.join(workspace, "add.mjs"), implementationBody(false))
	gitIn(workspace, ["add", "add.mjs"])
	gitIn(workspace, ["commit", "-qm", "correct the implementation the oracle rejected"])
}

function digestOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

function executions(workspace: string): number {
	try {
		return fs
			.readFileSync(path.join(workspace, "executions.log"), "utf8")
			.split("\n")
			.filter((line) => line.length > 0).length
	} catch {
		return 0
	}
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** The HOST-AUTHORIZED check. `overrides` lets a control point it at a missing executable. */
function localCheck(overrides: { readonly executable?: string } = {}) {
	return declareAuthorizedLocalCheck({
		checkId: "lqra01c1-add",
		executable: overrides.executable ?? process.execPath,
		argv: ["check.mjs"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt", "add.mjs", "check.mjs"],
	})
}

/** Open the ledger through the AUTHORITATIVE identity boundary. */
async function openHostSession(input: {
	readonly sessionId: string
	readonly workspace: string
	readonly requiredAssurance?: "LOCAL_ENGINEERING_CHECK" | "ISOLATED_COMMITTED_SUBJECT"
	readonly executable?: string
}) {
	process.env.CLINE_DIR = path.join(tempDir("lqra01c1-cline-"), ".cline")
	bindSessionExecutionPolicy(input.sessionId, resolveEffectiveExecutionPolicy({}))
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir: tempDir("lqra01c1-sessions-"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		localQualificationContract: {
			check: localCheck(input.executable === undefined ? {} : { executable: input.executable }),
			requiredAssurance: input.requiredAssurance ?? "LOCAL_ENGINEERING_CHECK",
		},
	})
	expect(binding).not.toBeNull()
	openedSessions.add(input.sessionId)
	return binding as NonNullable<typeof binding>
}

/** Settle ONE obligation through the incumbent kernel transitions. */
async function settleItem(binding: { coordinator: any }, itemId: string, label: string): Promise<void> {
	expect((await binding.coordinator.requestVerification(itemId)).kind).toBe("committed")
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId,
		attestationId: `att-lqra01c1-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: ["subject.txt"],
	} as never)
	expect(attested.kind).toBe("committed")
}

/** The model-facing completion decision (hold or termination reason). */
async function completionDecision(sessionId: string): Promise<{ permitted: boolean; text: string }> {
	const decision = await taskWorkLedgerCompletionGate(sessionId)
	return {
		permitted: decision === undefined,
		text: typeof decision === "string" ? decision : (decision?.reason ?? ""),
	}
}

function authorityOutcome(binding: { coordinator: { model(): unknown } }): string | undefined {
	const model = binding.coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | null | undefined
	return authority?.outcome
}

/** Whether a session is currently admitted for its OWN repair, not something else. */
function repairAdmission(sessionId: string, toolName = "editor"): { admit: boolean; reason: string } {
	const decision = decideWorkPlaneAdmission({ sessionId, toolName })
	return { admit: decision.admit, reason: decision.reason }
}

/** Whether a denial is an ORDINARY work-plane denial rather than a repair grant. */
function isOrdinaryDenial(decision: { admit: boolean; reason: string }): boolean {
	return decision.admit === false && decision.reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)
}

describe("LQRA-01-C1 W1 — host classification of unsuccessful qualification outcomes", () => {
	const receipt = (overrides: Partial<TWLLocalQualificationReceipt>) =>
		({
			outcome: "fail",
			terminalState: "completed",
			exitCode: 1,
			...overrides,
		}) as TWLLocalQualificationReceipt

	test("ONLY a real terminal failure or a dirty tracked subject is locally repairable", () => {
		// THE TWO ADMITTED CLASSES, each requiring a POSITIVE host observation.
		expect(classifyLocalQualificationRepairEligibility({ receipt: receipt({}), reason: "outcome_not_pass" })).toEqual({
			repairable: true,
			cause: "authorized_check_failed",
		})
		expect(
			classifyLocalQualificationRepairEligibility({
				receipt: receipt({ outcome: "unavailable", terminalState: null, exitCode: null }),
				reason: "tracked_source_dirty",
			}),
		).toEqual({ repairable: true, cause: "tracked_source_dirty" })

		// A NON-DEFECT OUTCOME IS NOT A REPAIR, even when the consumer refused it.
		for (const outcome of ["timeout", "cancelled", "unavailable", "invalidated"] as const) {
			const verdict = classifyLocalQualificationRepairEligibility({
				receipt: receipt({ outcome }),
				reason: "outcome_not_pass",
			})
			expect(verdict.repairable, outcome).toBe(false)
		}
		// AN UNTERMINAL FAILURE IS NOT AN OBSERVED FAILURE.
		expect(
			classifyLocalQualificationRepairEligibility({
				receipt: receipt({ terminalState: null }),
				reason: "outcome_not_pass",
			}).repairable,
		).toBe(false)
		expect(
			classifyLocalQualificationRepairEligibility({
				receipt: receipt({ exitCode: null }),
				reason: "outcome_not_pass",
			}).repairable,
		).toBe(false)

		// UNAVAILABLE / UNAUTHORIZED / UNOBSERVABLE / FOREIGN / REFUSED / MOVED.
		const nonRepairable: Array<[string, string]> = [
			["check_not_authorized", "qualification_unauthorized"],
			["assurance_downgrade_refused", "qualification_unauthorized"],
			["check_mismatch", "qualification_unauthorized"],
			["definition_mismatch", "qualification_unauthorized"],
			["binding_unverified", "qualification_unauthorized"],
			["coordinator_mismatch", "qualification_unauthorized"],
			["receipt_unverified", "qualification_unauthorized"],
			["source_unavailable", "qualification_unavailable"],
			["invocation_start_failed", "qualification_unavailable"],
			["execution_substrate_failed", "qualification_unavailable"],
			["terminal_observation_unavailable", "qualification_unavailable"],
			["invocation_still_running", "qualification_unavailable"],
			["unsupported_index_state", "qualification_subject_unobservable"],
			["relevant_source_unreadable", "qualification_subject_unobservable"],
			["relevant_source_unsupported", "qualification_subject_unobservable"],
			["cwd_outside_workspace", "qualification_subject_unobservable"],
			["task_mismatch", "qualification_identity_mismatch"],
			["session_mismatch", "qualification_identity_mismatch"],
			["workspace_mismatch", "qualification_identity_mismatch"],
			["kernel_refused", "qualification_kernel_refused"],
			["stale_source", "qualification_subject_moved"],
			["source_changed_during_execution", "qualification_subject_moved"],
		]
		for (const [reason, cause] of nonRepairable) {
			const verdict = classifyLocalQualificationRepairEligibility({
				receipt: receipt({}),
				reason: reason as never,
			})
			expect(verdict, reason).toEqual({ repairable: false, cause })
		}
	})
})

describe("LQRA-01-C1 W3 — unchanged test oracle, real implementation defect", () => {
	/**
	 * THE WITNESS THE REVIEWER ASKED FOR: the CHECK IS IDENTICAL before and after,
	 * the IMPLEMENTATION is genuinely wrong, and the repair changes only the
	 * implementation.
	 */
	test("RECOVERY: the oracle stays byte-identical while the failing implementation is repaired", async () => {
		const workspace = makeWorkspace({ wrong: true })
		const sessionId = "session-lqra01c1-recovery"
		const binding = await openHostSession({ sessionId, workspace })
		await settleItem(binding, "root", "c1-root")

		const oraclePath = path.join(workspace, "check.mjs")
		const implementationPath = path.join(workspace, "add.mjs")
		const oracleBefore = digestOf(oraclePath)
		const implementationBefore = digestOf(implementationPath)

		// (1) THE REAL COMPLETION GATE RUNS THE REAL ORACLE AGAINST THE REAL DEFECT.
		const failed = await completionDecision(sessionId)
		expect(failed.permitted).toBe(false)
		expect(executions(workspace)).toBe(1)
		expect(authorityOutcome(binding), failed.text).not.toBe("pass")

		// (2) THE FAILURE IS CLASSIFIED AS REPAIRABLE BY THE HOST ITSELF, and only
		// the bounded repair family is admitted.
		const duringRepair = repairAdmission(sessionId, "editor")
		expect(duringRepair, JSON.stringify(duringRepair)).toEqual({ admit: true, reason: REPAIR_REASON })

		// (3) THE REPAIR CHANGES THE IMPLEMENTATION AND NOTHING ELSE.
		repairImplementation(workspace)
		expect(digestOf(oraclePath), "the engineering oracle must not change").toBe(oracleBefore)
		expect(digestOf(implementationPath), "the implementation must change").not.toBe(implementationBefore)

		// (4) A FRESH EXECUTION OF THE SAME ORACLE NOW PASSES.
		const recovered = await completionDecision(sessionId)
		expect(executions(workspace)).toBe(2)
		expect(authorityOutcome(binding), recovered.text).toBe("pass")
		expect(recovered.permitted).toBe(true)
		expect(digestOf(oraclePath), "the oracle is still the one that failed").toBe(oracleBefore)

		// (5) THE REPAIR ADMISSION IS RELEASED BY THE ACCEPTED QUALIFICATION.
		expect(repairAdmission(sessionId, "editor").reason).not.toBe(REPAIR_REASON)
	})

	test("W2 BOUNDED_FAMILY: the repair grants the repair tools and nothing else", async () => {
		const workspace = makeWorkspace({ wrong: true })
		const sessionId = "session-lqra01c1-family"
		const binding = await openHostSession({ sessionId, workspace })
		await settleItem(binding, "root", "c1-family-root")
		expect((await completionDecision(sessionId)).permitted).toBe(false)

		// EVERY tool in the bounded family is admitted FOR THE REPAIR REASON.
		for (const toolName of [
			"read_files",
			"search_files",
			"list_files",
			"editor",
			"apply_patch",
			"write_to_file",
			"run_commands",
		]) {
			expect(isQualificationRepairTool(toolName), toolName).toBe(true)
			expect(repairAdmission(sessionId, toolName), toolName).toEqual({ admit: true, reason: REPAIR_REASON })
		}

		// AN ORDINARY-WORK TOOL OUTSIDE THE FAMILY KEEPS THE INCUMBENT DENIAL: the
		// exception is NOT a general widening of the ordinary-work surface.
		for (const toolName of ["browser_action", "spawn_agent", "create_pull_request"]) {
			expect(isQualificationRepairTool(toolName), toolName).toBe(false)
			expect(isOrdinaryDenial(repairAdmission(sessionId, toolName)), toolName).toBe(true)
		}

		// THE CONTROL PLANE AND INDEPENDENT AUTHORITIES ARE UNCHANGED.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "task_work_ledger" })).toMatchObject({ admit: true })
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "submit_and_exit" })).toMatchObject({ admit: true })
	})
})

describe("LQRA-01-C1 W2 — mandatory negative controls", () => {
	test("STRONGER ASSURANCE DEMANDED is not a local repair", async () => {
		const workspace = makeWorkspace({ wrong: false })
		const sessionId = "session-lqra01c1-assurance"
		const binding = await openHostSession({
			sessionId,
			workspace,
			requiredAssurance: "ISOLATED_COMMITTED_SUBJECT",
		})
		await settleItem(binding, "root", "c1-assurance-root")

		const held = await completionDecision(sessionId)
		expect(held.permitted).toBe(false)
		expect(isOrdinaryDenial(repairAdmission(sessionId, "editor"))).toBe(true)
	})

	test("A MISSING EXECUTABLE is not a local repair", async () => {
		const workspace = makeWorkspace({ wrong: true })
		const sessionId = "session-lqra01c1-missing-exec"
		const binding = await openHostSession({
			sessionId,
			workspace,
			executable: path.join(workspace, "no-such-bun"),
		})
		await settleItem(binding, "root", "c1-missing-exec-root")

		const held = await completionDecision(sessionId)
		expect(held.permitted).toBe(false)
		expect(repairAdmission(sessionId, "editor").reason).not.toBe(REPAIR_REASON)
		expect(isOrdinaryDenial(repairAdmission(sessionId, "editor"))).toBe(true)
	})

	test("AN UNFINISHED TASK is not a repair: outstanding work keeps the ordinary denial", async () => {
		const workspace = makeWorkspace({ wrong: true })
		const sessionId = "session-lqra01c1-unfinished"
		// The root is NOT settled, so no qualification is owed yet.
		await openHostSession({ sessionId, workspace })

		expect(isOrdinaryDenial(repairAdmission(sessionId, "editor"))).toBe(true)
	})

	test("A FOREIGN SESSION cannot acquire another session's repair", async () => {
		const repairing = makeWorkspace({ wrong: true })
		const foreign = makeWorkspace({ wrong: false })
		const repairingSession = "session-lqra01c1-owner"
		const foreignSession = "session-lqra01c1-foreign"

		const owner = await openHostSession({ sessionId: repairingSession, workspace: repairing })
		await settleItem(owner, "root", "c1-owner-root")
		expect((await completionDecision(repairingSession)).permitted).toBe(false)
		expect(repairAdmission(repairingSession, "editor")).toEqual({ admit: true, reason: REPAIR_REASON })

		const other = await openHostSession({ sessionId: foreignSession, workspace: foreign })
		await settleItem(other, "root", "c1-foreign-root")
		// The foreign session's own check PASSES, so it owes no repair at all.
		expect((await completionDecision(foreignSession)).permitted).toBe(true)
		expect(repairAdmission(foreignSession, "editor").reason).not.toBe(REPAIR_REASON)

		// The owner's repair is still its own and was not widened or transferred.
		expect(repairAdmission(repairingSession, "editor")).toEqual({ admit: true, reason: REPAIR_REASON })
	})

	test("A DISPOSED BINDING releases the repair admission", async () => {
		const workspace = makeWorkspace({ wrong: true })
		const sessionId = "session-lqra01c1-disposed"
		const binding = await openHostSession({ sessionId, workspace })
		await settleItem(binding, "root", "c1-disposed-root")
		expect((await completionDecision(sessionId)).permitted).toBe(false)
		expect(repairAdmission(sessionId, "editor").reason).toBe(REPAIR_REASON)

		disposeTaskWorkLedgerBinding(sessionId)
		const afterDisposal = repairAdmission(sessionId, "editor")
		expect(afterDisposal.reason, JSON.stringify(afterDisposal)).not.toBe(REPAIR_REASON)
	})
})

/**
 * LQRA-01-C1 MANDATORY OPERATOR AMENDMENT A1 — W-A1.5 **D10** (LOAD-BEARING).
 *
 * A RESOLVER-ONLY test would be insufficient. This witness exercises the REAL
 * production composition the attach seam performs — the effective execution
 * policy (which decides the ledger CARRIER) plus
 * `resolveLocalQualificationActivation` (which decides the REQUIREMENT and the
 * authorized CHECK) — and then hands BOTH to the real authoritative identity
 * boundary (`attachTaskWorkLedgerForStartedSession`), whose committed ledger
 * model is read back.
 *
 * THE CONDITION IS "NO MANUAL ENVIRONMENT SETTINGS": the only environment
 * input is the launcher-owned profile marker. Not one `CLINEMM_TWL_*` switch is
 * set, so the requirement and the check must arise from the dogfood profile
 * default alone.
 */
describe("LQRA-01-C1/A1 D10 — the production attach path activates qualification by default", () => {
	const REPO_ROOT = path.resolve(fileURLToPath(new URL("../../../../..", import.meta.url)))

	test("no manual settings: the dogfood default commits the requirement AND binds the check", async () => {
		expect(fs.existsSync(path.join(REPO_ROOT, "factory/scripts/repository-hygiene.test.ts"))).toBe(true)

		const savedProfile = process.env.CLINEMM_RUNTIME_PROFILE
		const savedQualificationSwitch = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		const savedSelectionSwitch = process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
		process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
		try {
			// (1) THE SAME TWO PRODUCTION DECISIONS THE ATTACH SEAM MAKES.
			const policy = resolveEffectiveExecutionPolicy({
				providerId: "minimax",
				modelId: "MiniMax-M3.1-Flash",
			})
			// The ledger CARRIER comes from the incumbent model default: no
			// environment variable establishes it.
			expect(policy.taskWorkLedger.enabled).toBe(true)

			const activation = resolveLocalQualificationActivation({
				workspaceRoots: [REPO_ROOT],
				engineeringTaskEligible: policy.taskWorkLedger.enabled,
			})
			expect(activation.source).toBe("dogfood_profile_default")
			expect(activation.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
			expect(activation.contract).toBeDefined()
			// The bound check carries the HOST's in-process capability: it is host
			// data, not a model value and not an environment string.
			expect(hasAuthorizedLocalCheckCapability(activation.contract?.check as object)).toBe(true)
			expect(activation.contract?.check.checkId).toBe("repository-hygiene")

			// (2) THE REAL AUTHORITATIVE IDENTITY BOUNDARY COMMITS IT.
			const sessionId = "session-lqra01c1-a1-d10"
			process.env.CLINE_DIR = path.join(tempDir("lqra01c1-a1-cline-"), ".cline")
			bindSessionExecutionPolicy(sessionId, policy)
			const binding = await attachTaskWorkLedgerForStartedSession({
				sessionId,
				objective: "Carry out the requested engineering task and report what was observed.",
				mode: "act",
				sessionsDir: tempDir("lqra01c1-a1-sessions-"),
				workspaceRoots: [REPO_ROOT],
				qualificationExecutor: manager(),
				taskQualificationRequirement: activation.requirement,
				localQualificationContract: activation.contract as never,
			})
			expect(binding).not.toBeNull()
			openedSessions.add(sessionId)

			const model = (binding as NonNullable<typeof binding>).coordinator.model() as unknown as Record<string, unknown>
			// THE COMMITTED REQUIREMENT IS THE LOAD-BEARING OBSERVATION: the task's
			// own durable ledger carries it, so it survives Resume and restart.
			expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		} finally {
			if (savedProfile === undefined) delete process.env.CLINEMM_RUNTIME_PROFILE
			else process.env.CLINEMM_RUNTIME_PROFILE = savedProfile
			if (savedQualificationSwitch === undefined) delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
			else process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = savedQualificationSwitch
			if (savedSelectionSwitch === undefined) delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
			else process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = savedSelectionSwitch
		}
	})
})

/**
 * LQRA-01-C1/A1 — **D11** (CARRIER DISCRIMINATOR, review F01/F02).
 *
 * WHY D10 ALONE WAS NOT SUFFICIENT. This suite's shared `beforeEach`
 * establishes `CLINEMM_TASK_WORK_LEDGER=1`, so D10's load-bearing observation
 * ("the ledger carrier is enabled") could have been produced by that inherited
 * fixture switch rather than by anything the operator's own launch establishes.
 * D10 also ran the MiniMax model default, which the operator does not run.
 *
 * WHAT THIS WITNESS DISCRIMINATES. It holds the profile (dogfood), the
 * workspace (this repository) and the request constant, and varies ONLY the
 * two independent inputs that can establish the ledger CARRIER: the explicit
 * switch and the model identity.
 *
 * The resulting truth is load-bearing and is stated plainly:
 *
 *   - the carrier is what makes a task an "eligible engineering task", so the
 *     carrier — not the qualification code — is what decides whether the
 *     dogfood default commits a mandate (review F02);
 *   - the dogfood default activation therefore fires for the operator's
 *     DeepSeek identity ONLY when the carrier is established by an explicit
 *     switch; with no switch it does NOT fire. This is DISCLOSED, not asserted
 *     away: it is the exact gap review F01 predicted, now observed.
 *
 * No policy is changed here. Resolving it (a dogfood carrier default, or a
 * different eligibility input) is an operator decision.
 */
describe("LQRA-01-C1/A1 D11 — the ledger carrier decides dogfood activation", () => {
	const REPO_ROOT = path.resolve(fileURLToPath(new URL("../../../../..", import.meta.url)))

	test("with every switch removed the carrier, and therefore the mandate, depends on the model identity", async () => {
		expect(fs.existsSync(path.join(REPO_ROOT, "factory/scripts/repository-hygiene.test.ts"))).toBe(true)

		const savedProfile = process.env.CLINEMM_RUNTIME_PROFILE
		const savedLedgerSwitch = process.env.CLINEMM_TASK_WORK_LEDGER
		const savedQualificationSwitch = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		const savedSelectionSwitch = process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
		process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
		try {
			// ARM 1 — the operator's identity, NO switches, NO model default.
			// The carrier is not established, so the dogfood default has no
			// carrier to commit a requirement into and preserves incumbent
			// behaviour.
			const deepseekPolicy = resolveEffectiveExecutionPolicy({ providerId: "deepseek", modelId: "deepseek-chat" })
			expect(deepseekPolicy.taskWorkLedger.enabled).toBe(false)
			const deepseekActivation = resolveLocalQualificationActivation({
				workspaceRoots: [REPO_ROOT],
				engineeringTaskEligible: deepseekPolicy.taskWorkLedger.enabled,
			})
			expect(deepseekActivation.source).toBe("task_not_eligible")
			expect(deepseekActivation.requirement).toBe(TWL_QUALIFICATION_NONE)
			expect(deepseekActivation.contract).toBeUndefined()

			// ARM 2 — the SAME identity WITH the explicit carrier switch. Nothing
			// about the qualification decision changes: the dogfood default now
			// commits the requirement AND binds the host check.
			process.env.CLINEMM_TASK_WORK_LEDGER = "1"
			const switchedPolicy = resolveEffectiveExecutionPolicy({ providerId: "deepseek", modelId: "deepseek-chat" })
			expect(switchedPolicy.taskWorkLedger.enabled).toBe(true)
			const switchedActivation = resolveLocalQualificationActivation({
				workspaceRoots: [REPO_ROOT],
				engineeringTaskEligible: switchedPolicy.taskWorkLedger.enabled,
			})
			expect(switchedActivation.source).toBe("dogfood_profile_default")
			expect(switchedActivation.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
			expect(hasAuthorizedLocalCheckCapability(switchedActivation.contract?.check as object)).toBe(true)
			expect(switchedActivation.contract?.check.checkId).toBe("repository-hygiene")

			// ARM 3 — the model DEFAULT (MiniMax M3.1 Flash) establishes the
			// carrier with no switch at all, which is the configuration D10 ran.
			const minimaxPolicy = resolveEffectiveExecutionPolicy({ providerId: "minimax", modelId: "MiniMax-M3.1-Flash" })
			expect(minimaxPolicy.taskWorkLedger.enabled).toBe(true)

			// The commit itself is exercised ONCE, on the arm that has a mandate.
			const sessionId = "session-lqra01c1-a1-d11"
			process.env.CLINE_DIR = path.join(tempDir("lqra01c1-a1-d11-cline-"), ".cline")
			bindSessionExecutionPolicy(sessionId, switchedPolicy)
			const binding = await attachTaskWorkLedgerForStartedSession({
				sessionId,
				objective: "Carry out the requested engineering task and report what was observed.",
				mode: "act",
				sessionsDir: tempDir("lqra01c1-a1-d11-sessions-"),
				workspaceRoots: [REPO_ROOT],
				qualificationExecutor: manager(),
				taskQualificationRequirement: switchedActivation.requirement,
				localQualificationContract: switchedActivation.contract as never,
			})
			expect(binding).not.toBeNull()
			openedSessions.add(sessionId)

			const model = (binding as NonNullable<typeof binding>).coordinator.model() as unknown as Record<string, unknown>
			expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		} finally {
			if (savedProfile === undefined) delete process.env.CLINEMM_RUNTIME_PROFILE
			else process.env.CLINEMM_RUNTIME_PROFILE = savedProfile
			if (savedLedgerSwitch === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
			else process.env.CLINEMM_TASK_WORK_LEDGER = savedLedgerSwitch
			if (savedQualificationSwitch === undefined) delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
			else process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = savedQualificationSwitch
			if (savedSelectionSwitch === undefined) delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
			else process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = savedSelectionSwitch
		}
	})
})
