/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W1)
 * — EXISTING-PASS APPLICABILITY MUST BE POSITIVELY ESTABLISHED.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 *
 * The reviewer's P0 defect: the C1 host seam reused a recorded local PASS after
 * correlating the PREDICATE ID alone. A pass for the SAME check id but a
 * DIFFERENT authorized definition, or a pass that could only ever establish a
 * WEAKER assurance class than the task contract demands, therefore kept
 * completion authorized.
 *
 * WHAT IS DRIVEN HERE
 * -------------------
 *   - the REAL host completion gate (`taskWorkLedgerCompletionGate`), i.e. the
 *     exact function the runtime consults before declaring a run complete;
 *   - a REAL session ledger and the REAL compiled Elm kernel behind it;
 *   - a REAL `CommandJobManager` and REAL child processes for the check;
 *   - the REAL recorded authority, seeded through the kernel's OWN
 *     `recordQualificationEvidence` transition with a genuinely OBSERVED subject
 *     digest — never a fabricated value and never a coordinator double.
 *
 * WHAT EACH WITNESS DISCRIMINATES
 * -------------------------------
 *   R1 every correlation holds          -> the PASS is REUSED, no re-execution
 *   R2 definition digest differs        -> WITHDRAWN, completion DENIED
 *   R3 required assurance is stronger   -> WITHDRAWN, completion DENIED
 *
 * R2 and R3 hold every other correlation fixed, so each one demonstrates the
 * INDEPENDENT influence of the dimension it varies.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import {
	declareAuthorizedLocalCheck,
	observeLocalSourceSubject,
	TWL_LOCAL_QUALIFICATION_ORACLE,
	TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
	type TWLAuthorizedLocalCheckSpec,
	type TWLLocalAssuranceRequirement,
} from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	for (const key of [LEDGER_SWITCH, SEMANTIC_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[SEMANTIC_SWITCH] = "1"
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
	for (const [key, value] of Object.entries(savedSwitches)) {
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

/** A REAL git working copy with a TRACKED check script, so it stays clean. */
function makeWorkspace(files: Record<string, string>): string {
	const root = tempDir("lqra01-w1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqra01@example.invalid"])
	gitIn(root, ["config", "user.name", "LQRA01 W1"])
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

/** A check whose verdict is a REAL process exit code, logging each execution. */
function checkScript(exitCode: number): string {
	return `require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(${exitCode})\n`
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

function localCheck(overrides: Partial<TWLAuthorizedLocalCheckSpec> = {}) {
	return declareAuthorizedLocalCheck({
		checkId: "lqra01-w1-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
		...overrides,
	})
}

/** Open the ledger through the AUTHORITATIVE identity boundary. */
async function openHostSession(input: {
	readonly sessionId: string
	readonly workspace: string
	readonly requiredAssurance: TWLLocalAssuranceRequirement
	readonly check?: ReturnType<typeof localCheck>
}) {
	process.env.CLINE_DIR = path.join(tempDir("lqra01-w1-cline-"), ".cline")
	bindSessionExecutionPolicy(input.sessionId, resolveEffectiveExecutionPolicy({}))
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir: tempDir("lqra01-w1-sessions-"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		localQualificationContract: {
			check: input.check ?? localCheck(),
			requiredAssurance: input.requiredAssurance,
		},
	})
	expect(binding).not.toBeNull()
	openedSessions.add(input.sessionId)
	return binding as NonNullable<typeof binding>
}

/** Settle every ledger obligation, so only the qualification dimension remains. */
async function settleObligations(binding: { coordinator: any }, label: string): Promise<void> {
	expect((await binding.coordinator.requestVerification("root")).kind).toBe("committed")
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId: "root",
		attestationId: `att-lqra01-w1-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: ["subject.txt"],
	} as never)
	expect(attested.kind).toBe("committed")
}

/** The INCUMBENT host completion decision: `true` means success may proceed. */
async function hostPermitsCompletion(sessionId: string): Promise<boolean> {
	return (await taskWorkLedgerCompletionGate(sessionId)) === undefined
}

function authorityOutcome(binding: { coordinator: { model(): unknown } }): string | undefined {
	const model = binding.coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | null | undefined
	return authority?.outcome
}

/**
 * Seed the kernel's CURRENT authority through the kernel's OWN transition, with
 * a genuinely OBSERVED subject digest. Only the dimension named by `overrides`
 * departs from the authorized contract; everything else is exactly what the
 * local consumer would record.
 */
async function seedRecordedPass(
	binding: { coordinator: any },
	workspace: string,
	check: ReturnType<typeof localCheck>,
	overrides: { readonly definitionDigest?: string } = {},
): Promise<void> {
	const observed = observeLocalSourceSubject(workspace, check.relevantPaths)
	expect(observed).not.toBeNull()
	expect((observed as { unsupportedRelevantPaths: readonly string[] }).unsupportedRelevantPaths).toEqual([])
	const outcome = await binding.coordinator.recordQualificationEvidence({
		predicateId: check.checkId,
		predicateDefinitionDigest: overrides.definitionDigest ?? check.definitionDigest,
		subjectDigest: (observed as { subjectDigest: string }).subjectDigest,
		oracleDigest: TWL_LOCAL_QUALIFICATION_ORACLE,
		invocationId: "seeded-observation",
		producerIdentity: TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
		outcome: "pass",
	})
	expect(outcome.kind).toBe("committed")
	// THE BASELINE: the kernel now holds a positive authority, so the GATE must
	// be the thing that withdraws it.
	expect(authorityOutcome(binding)).toBe("pass")
}

describe("LQRA-01 W1 — existing-PASS applicability", () => {
	test("R1 CORRELATED: a fully correlated recorded pass is reused without re-execution", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const sessionId = "session-lqra01-w1-r1"
		const binding = await openHostSession({ sessionId, workspace, requiredAssurance: "LOCAL_ENGINEERING_CHECK" })
		await settleObligations(binding, "r1")

		expect(await hostPermitsCompletion(sessionId)).toBe(true)
		expect(executions(workspace)).toBe(1)
		expect(authorityOutcome(binding)).toBe("pass")

		// SECOND decision on the SAME subject: the recorded pass is REUSED.
		expect(await hostPermitsCompletion(sessionId)).toBe(true)
		expect(executions(workspace)).toBe(1)
		expect(authorityOutcome(binding)).toBe("pass")
	})

	test("R2 DEFINITION: a pass for another definition of the same check id cannot carry a FAILING check to completion", async () => {
		// A FAILING check makes the discrimination unambiguous: if the seeded
		// pass were REUSED (the predecessor's behaviour), completion would be
		// permitted without any execution. The corrected host withdraws the
		// inapplicable pass and the fresh execution fails, so completion is
		// DENIED.
		const workspace = makeWorkspace({ "check.js": checkScript(3), "subject.txt": "subject\n" })
		const sessionId = "session-lqra01-w1-r2"
		const check = localCheck()
		const binding = await openHostSession({
			sessionId,
			workspace,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			check,
		})
		await settleObligations(binding, "r2")
		await seedRecordedPass(binding, workspace, check, {
			definitionDigest: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
		})

		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		expect(authorityOutcome(binding)).not.toBe("pass")
		// THE WITHDRAWAL IS WHAT MAKES THE FAILURE VISIBLE: the host re-executed
		// the AUTHORIZED check instead of trusting the inapplicable pass.
		expect(executions(workspace)).toBe(1)
	})

	test("R3 ASSURANCE: a local pass cannot satisfy a contract that demands isolated assurance", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(3), "subject.txt": "subject\n" })
		const sessionId = "session-lqra01-w1-r3"
		const check = localCheck()
		const binding = await openHostSession({
			sessionId,
			workspace,
			requiredAssurance: "ISOLATED_COMMITTED_SUBJECT",
			check,
		})
		await settleObligations(binding, "r3")
		// FULLY CORRELATED on every other dimension, including the authorized
		// definition digest: ONLY the assurance class is insufficient.
		await seedRecordedPass(binding, workspace, check)

		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		expect(authorityOutcome(binding)).not.toBe("pass")
		// The fresh local attempt ran and could not establish the stronger class,
		// and the withdrawn pass was NOT reused for it.
		expect(executions(workspace)).toBe(1)
	})

	test("R4 SYMLINK ANCESTOR: a REAL leaf beneath a LINKED ancestor is refused as unsupported", async () => {
		const outside = tempDir("lqra01-w1-outside-")
		fs.writeFileSync(path.join(outside, "input.txt"), "outside data\n")
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		fs.symlinkSync(outside, path.join(workspace, "link"), "dir")

		// THE DISCRIMINATING PREMISE: the LEAF is a REAL file, so a leaf-only
		// `lstat` symlink refusal cannot see the redirect at all.
		expect(fs.lstatSync(path.join(workspace, "link", "input.txt")).isSymbolicLink()).toBe(false)
		expect(fs.readFileSync(path.join(workspace, "link", "input.txt"), "utf8")).toBe("outside data\n")

		const observed = observeLocalSourceSubject(workspace, ["link/input.txt"])
		expect(observed).not.toBeNull()
		expect((observed as { unsupportedRelevantPaths: readonly string[] }).unsupportedRelevantPaths).toContain("link/input.txt")
	})

	test("R5 DIAGNOSTICS: a failed host-executed check reaches the model with identity, outcome, exit and job", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(3), "subject.txt": "subject\n" })
		const sessionId = "session-lqra01-w1-r5"
		const check = localCheck()
		const binding = await openHostSession({ sessionId, workspace, requiredAssurance: "LOCAL_ENGINEERING_CHECK", check })
		await settleObligations(binding, "r5")

		const decision = await taskWorkLedgerCompletionGate(sessionId)
		const text = typeof decision === "string" ? decision : (decision?.reason ?? "")
		// THE ACTIONABLE FACTS, not a bare `executable_qualification_unproven`.
		expect(text).toContain(check.checkId)
		expect(text).toContain("outcome=fail")
		expect(text).toContain("exit 3")
		expect(text).toMatch(/job [A-Za-z0-9_.:-]+/)
		expect(text).toContain("command-status")
		expect(executions(workspace)).toBe(1)
	})
})
