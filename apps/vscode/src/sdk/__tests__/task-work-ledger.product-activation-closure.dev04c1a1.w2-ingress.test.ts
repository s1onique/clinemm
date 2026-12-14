/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1, W2) —
 * THE LAST PRODUCT INGRESS.
 *
 * INGRESS (F2)      the ONE operator-authorized producer composes the obligation
 *                   spec from the explicit operator mandate plus the CLOSED host
 *                   check catalog, and refuses every missing premise;
 * ORACLE (F5)       a re-attached session cannot reauthorize a MODIFIED oracle
 *                   merely by hashing its current bytes: the first admission is
 *                   recorded durably and a later mismatch is REFUSED;
 * FAIL CLOSED (F3)  a mandatory obligation that cannot be COMMITTED refuses the
 *                   activation instead of silently downgrading the task.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import {
	readProductExecutableObligationAuthorization,
	resolveProductExecutableObligationActivation,
} from "../task-work-ledger/product-executable-obligation-selection"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const MANDATE_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"

const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	mode: process.env[ADMISSION_SWITCH],
	mandate: process.env[MANDATE_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const CONDITION = "the authorized behavioural oracle passes on the committed implementation"
const ORACLE_SOURCE = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n'
const ORACLE_SUBSTITUTED = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) !== 6 ? 0 : 1)\n'
const REPAIRED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
	delete process.env[MANDATE_SWITCH]
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED.ledger],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
		[ADMISSION_SWITCH, SAVED.mode],
		[MANDATE_SWITCH, SAVED.mandate],
		["CLINE_DIR", SAVED.clineDir],
	] as const) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function initRepo(root: string): void {
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev04c1a1-w2@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV04C1A1 W2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
}

/** A working copy that carries the CLOSED catalog's host artifacts AND its oracle. */
function makeApplicableWorkspace(): string {
	const root = tempDir("dev04c1a1-w2-")
	initRepo(root)
	fs.mkdirSync(path.join(root, "factory/scripts"), { recursive: true })
	fs.mkdirSync(path.join(root, "apps/vscode/src/sdk/task-work-ledger"), { recursive: true })
	fs.writeFileSync(path.join(root, "factory/scripts/repository-hygiene.test.ts"), "export {}\n")
	fs.writeFileSync(path.join(root, "apps/vscode/src/sdk/task-work-ledger/activation-policy.ts"), "export {}\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: host catalog artifacts"])
	return root
}

/** A working copy WITHOUT any catalog artifact: an unrelated repository. */
function makeUnrelatedWorkspace(): string {
	const root = tempDir("dev04c1a1-w2-unrelated-")
	initRepo(root)
	fs.writeFileSync(path.join(root, "impl.js"), REPAIRED)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: unrelated repository"])
	return root
}

/** A working copy with an authorized oracle and a satisfied implementation. */
function makeOracleWorkspace(): string {
	const root = tempDir("dev04c1a1-w2-oracle-")
	initRepo(root)
	fs.writeFileSync(path.join(root, "oracle.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "impl.js"), REPAIRED)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** The host's own obligation spec for the oracle-integrity witnesses. */
function obligationSpec(itemId: string) {
	return {
		itemId,
		title: "The implementation satisfies the authorized oracle",
		verificationCondition: CONDITION,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle.js", "impl.js"],
		oracleRelativePath: "oracle.js",
	}
}

async function attach(input: {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly itemId: string
	/** Omit the host authorization entirely (the incumbent activation). */
	readonly authorized?: boolean
}) {
	process.env.CLINE_DIR = path.join(tempDir("dev04c1a1-w2-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Repair the implementation until the authorized oracle passes.",
		mode: "act",
		sessionsDir: input.sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(input.authorized === false ? {} : { executableObligation: obligationSpec(input.itemId) }),
	})
	if (bound !== null) attached.add(input.sessionId)
	return bound
}

function bindingFor(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	expect(binding).toBeDefined()
	return binding as NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>
}

describe("DEV-04-C1-A1 W2 — the last product ingress", () => {
	test("INGRESS: the operator's explicit mandate plus the CLOSED catalog is the only producer", () => {
		const applicable = makeApplicableWorkspace()
		const unrelated = makeUnrelatedWorkspace()
		const env = (mandate: string | undefined): NodeJS.ProcessEnv =>
			(mandate === undefined ? {} : { [MANDATE_SWITCH]: mandate }) as NodeJS.ProcessEnv

		// 1. NO EXPLICIT MANDATE: the obligation is never imposed on its own.
		const absent = resolveProductExecutableObligationActivation({ workspaceRoots: [applicable], env: env(undefined) })
		expect(absent.source).toBe("requirement_not_explicit")
		expect(absent.spec).toBeUndefined()

		// 1b. An EXPLICIT DISABLE is not an enablement either.
		const disabled = resolveProductExecutableObligationActivation({ workspaceRoots: [applicable], env: env("0") })
		expect(disabled.source).toBe("requirement_not_explicit")
		expect(disabled.spec).toBeUndefined()

		// 2. MANDATE ON AN UNRELATED REPOSITORY: no ClineMM-specific obligation.
		const notApplicable = resolveProductExecutableObligationActivation({ workspaceRoots: [unrelated], env: env("1") })
		expect(notApplicable.source).toBe("repository_not_applicable")
		expect(notApplicable.spec).toBeUndefined()

		// 3. MANDATE + APPLICABLE WORKSPACE: exactly ONE obligation, whose oracle is
		//    the catalog's OWN file and whose predicate is the catalog's own argv.
		const admitted = resolveProductExecutableObligationActivation({ workspaceRoots: [applicable], env: env("1") })
		if (resolveBunExecutable() === null) {
			// Truthful environment outcome, never a substitution: no runtime means
			// no executed expectation, so no obligation is imposed.
			expect(admitted.source).toBe("no_executable_route")
			expect(admitted.spec).toBeUndefined()
			return
		}
		expect(admitted.source).toBe("operator_mandated_catalog_check")
		expect(admitted.spec?.itemId).toBe("repository-hygiene")
		expect(admitted.spec?.oracleRelativePath).toBe("factory/scripts/repository-hygiene.test.ts")
		expect(admitted.spec?.argv).toEqual(["test", "./factory/scripts/repository-hygiene.test.ts"])
		expect(admitted.spec?.requiredAssurance).toBe("LOCAL_ENGINEERING_CHECK")
	})

	test("ORACLE INTEGRITY: re-attachment cannot reauthorize a MODIFIED oracle", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a1-w2-auth-")
		const sessionId = "dev04c1a1-w2-oracle"

		// The FIRST admission records the oracle identity the host authorized.
		expect(await attach({ sessionId, workspace, sessionsDir, itemId: "implement-sum" })).not.toBeNull()
		const recorded = readProductExecutableObligationAuthorization(sessionsDir, sessionId)
		expect(recorded).not.toBeNull()
		expect(recorded?.itemId).toBe("implement-sum")

		// The oracle is SUBSTITUTED with one that accepts the broken subject.
		disposeTaskWorkLedgerBinding(sessionId)
		attached.delete(sessionId)
		fs.writeFileSync(path.join(workspace, "oracle.js"), ORACLE_SUBSTITUTED)
		gitIn(workspace, ["add", "oracle.js"])
		gitIn(workspace, ["commit", "-qm", "oracle: substitute the expectation"])

		// REFUSED: the session is not admitted as an obligation-bearing task, and
		// the recorded authorization is NOT rewritten.
		expect(await attach({ sessionId, workspace, sessionsDir, itemId: "implement-sum" })).toBeNull()
		expect(readProductExecutableObligationAuthorization(sessionsDir, sessionId)?.oracleDigest).toBe(recorded?.oracleDigest)
	})

	test("FAIL CLOSED: a mandatory obligation that cannot be COMMITTED refuses the activation", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a1-w2-fc-")
		const sessionId = "dev04c1a1-w2-failclosed"

		// A REAL production sequence: the session ran WITHOUT the host
		// authorization and its ledger reached a TERMINAL disposition.
		expect(await attach({ sessionId, workspace, sessionsDir, itemId: "unused", authorized: false })).not.toBeNull()
		expect((await bindingFor(sessionId).coordinator.cancel("fixture: the session is cancelled")).kind).toBe("committed")
		disposeTaskWorkLedgerBinding(sessionId)
		attached.delete(sessionId)

		// The same session is re-activated WITH the host authorization. The kernel
		// cannot admit a new item into a terminal ledger, so the mandatory
		// obligation cannot be COMMITTED.
		await expect(attach({ sessionId, workspace, sessionsDir, itemId: "release" })).rejects.toThrow(
			/refusing to execute session|host-authorized executable obligation/,
		)
	})

	test("ORACLE INTEGRITY: a SEPARATE PROCESS cannot reauthorize a MODIFIED oracle", async () => {
		const bun = resolveBunExecutable()
		if (bun === null) {
			// Truthful environment limitation: with no runtime there is no separate
			// process to drive, and the in-process witness above still holds.
			return
		}
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a1-w2-xproc-")
		const sessionId = "dev04c1a1-w2-xproc"
		const spec = obligationSpec("implement-sum")

		// The FIRST admission (this process) records the authorized oracle.
		expect(await attach({ sessionId, workspace, sessionsDir, itemId: spec.itemId })).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		attached.delete(sessionId)

		// The oracle is substituted and committed BETWEEN processes.
		fs.writeFileSync(path.join(workspace, "oracle.js"), ORACLE_SUBSTITUTED)
		gitIn(workspace, ["add", "oracle.js"])
		gitIn(workspace, ["commit", "-qm", "oracle: substitute the expectation"])

		// A FRESH PROCESS drives the REAL attach seam. The authorization is durable,
		// so the substitution is refused there too — it is not a process-local flag.
		const modulePath = path.join(process.cwd(), "src/sdk/task-work-ledger/session-host.ts")
		const contractsPath = path.join(process.cwd(), "src/sdk/task-work-ledger/contracts.ts")
		const scriptPath = path.join(tempDir("dev04c1a1-w2-child-"), "attach.ts")
		fs.writeFileSync(
			scriptPath,
			[
				`import { attachTaskWorkLedgerForStartedSession } from ${JSON.stringify(modulePath)}`,
				`import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from ${JSON.stringify(contractsPath)}`,
				"const bound = await attachTaskWorkLedgerForStartedSession({",
				`\tsessionId: ${JSON.stringify(sessionId)},`,
				'\tobjective: "Repair the implementation until the authorized oracle passes.",',
				'\tmode: "act",',
				`\tsessionsDir: ${JSON.stringify(sessionsDir)},`,
				`\tworkspaceRoots: [${JSON.stringify(workspace)}],`,
				"\ttaskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,",
				`\texecutableObligation: ${JSON.stringify(spec)},`,
				"})",
				'console.log("CHILD_RESULT", bound === null ? "REFUSED" : "ADMITTED")',
			].join("\n"),
		)
		const output = execFileSync(bun, [scriptPath], {
			cwd: process.cwd(),
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			env: {
				...process.env,
				[LEDGER_SWITCH]: "1",
				CLINEMM_EXPERIMENTAL_SANDBOX: "off",
				CLINE_DIR: path.join(tempDir("dev04c1a1-w2-child-cline-"), ".cline"),
			},
		})
		expect(output).toContain("CHILD_RESULT REFUSED")
	})
})
