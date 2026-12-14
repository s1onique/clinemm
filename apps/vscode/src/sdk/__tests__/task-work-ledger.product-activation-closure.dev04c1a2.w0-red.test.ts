/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A2 (DEV-04-C1-A2, W0) —
 * DURABLE ORACLE AUTHORIZATION IS CLOSED, NOT OPTIONAL.
 *
 * THE CONTRADICTION THIS SUITE DISCRIMINATES (A1 review, F1)
 * ---------------------------------------------------------
 * A1 recorded the authorization durably and compared every later admission
 * against it — but the RECORD ITSELF was treated as advisory:
 *
 *   - the reader answered `null` for ABSENT, UNREADABLE, MALFORMED and
 *     INCOMPLETE records alike, and
 *   - the caller read `null` as "no mismatch", i.e. permission to establish a
 *     fresh authorization from whatever the oracle contains NOW.
 *
 * The consequence is the exact defect the durable record was introduced to
 * prevent: deleting, truncating or corrupting one small sidecar re-opens the
 * session to a substituted oracle.
 *
 * THE DISCRIMINATORS (all driven through the REAL attach seam)
 * -----------------------------------------------------------
 *   FIRST ADMISSION       no prior record, no prior obligation   -> ADMITTED
 *   RESTORATION           prior record still matches             -> ADMITTED
 *   DELETED RECORD        restored + oracle substituted          -> REFUSED
 *   CORRUPT RECORD        restored + oracle substituted          -> REFUSED
 *   UNWRITABLE RECORD     first admission cannot persist         -> REFUSED
 *   CHANGED CONTRACT      oracle identical, predicate changed    -> REFUSED
 *
 * "Restored" is established by the HOST's own durable ledger, not by the test
 * remembering a boolean: the snapshot of the first admission carries
 * `qualificationRequirement === executable_qualification_required`, which is the
 * incumbent restored-authority marker.
 *
 * Every refusal is the INCUMBENT refusal shape: the seam answers `null`, so the
 * session is not admitted as an obligation-bearing task at all.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import type { TWLProductExecutableObligationSpec } from "../task-work-ledger/product-executable-obligation"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const MANDATE_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"

const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
	mandate: process.env[MANDATE_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const OBLIGATION = "implement-sum"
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
	// The work-plane admission enforcement is a DIFFERENT mechanism (measured by
	// DEV-04-C1-A1); it is pinned OFF here so this suite measures the
	// authorization boundary alone.
	delete process.env[ADMISSION_SWITCH]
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
		[ADMISSION_SWITCH, SAVED.admission],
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

/** A working copy with an authorized oracle and a satisfied implementation. */
function makeOracleWorkspace(): string {
	const root = tempDir("dev04c1a2-w0-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev04c1a2-w0@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV04C1A2 W0"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "impl.js"), REPAIRED)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle + implementation"])
	return root
}

/** Replace the trusted oracle with one that accepts the broken subject. */
function substituteOracle(workspace: string): void {
	fs.writeFileSync(path.join(workspace, "oracle.js"), ORACLE_SUBSTITUTED)
	gitIn(workspace, ["add", "oracle.js"])
	gitIn(workspace, ["commit", "-qm", "oracle: substitute the expectation"])
}

/**
 * The DURABLE sidecars this suite manipulates, named exactly as production names
 * them: one directory the incumbent session persistence already owns.
 */
function authorizationPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}.executable-obligation-authorization.json`)
}

function snapshotPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}.work-ledger.json`)
}

/** The HOST's own durable statement that this session is a RESTORED one. */
function durableRequiresQualification(sessionsDir: string, sessionId: string): boolean {
	const snapshot = JSON.parse(fs.readFileSync(snapshotPath(sessionsDir, sessionId), "utf8")) as Record<string, unknown>
	return snapshot.qualificationRequirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED
}

function readAuthorization(sessionsDir: string, sessionId: string): Record<string, unknown> | null {
	if (!fs.existsSync(authorizationPath(sessionsDir, sessionId))) return null
	return JSON.parse(fs.readFileSync(authorizationPath(sessionsDir, sessionId), "utf8")) as Record<string, unknown>
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** The host's own obligation spec: the predicate the operator authorized. */
function obligationSpec(overrides: Partial<TWLProductExecutableObligationSpec> = {}): TWLProductExecutableObligationSpec {
	return {
		itemId: OBLIGATION,
		title: "The implementation satisfies the authorized oracle",
		verificationCondition: CONDITION,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle.js", "impl.js"],
		oracleRelativePath: "oracle.js",
		...overrides,
	}
}

async function attach(input: {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly spec?: TWLProductExecutableObligationSpec | null
}) {
	process.env.CLINE_DIR = path.join(tempDir("dev04c1a2-w0-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Repair the implementation until the authorized oracle passes.",
		mode: "act",
		sessionsDir: input.sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(input.spec === null ? {} : { executableObligation: input.spec ?? obligationSpec() }),
	})
	if (bound !== null) attached.add(input.sessionId)
	return bound
}

function detach(sessionId: string): void {
	disposeTaskWorkLedgerBinding(sessionId)
	attached.delete(sessionId)
}

describe("DEV-04-C1-A2 W0 — durable authorization is closed", () => {
	test("CONTROL FIRST ADMISSION: a fresh session is admitted and the authorization is recorded durably", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a2-w0-fresh-")
		const sessionId = "dev04c1a2-w0-fresh"

		expect(await attach({ sessionId, workspace, sessionsDir })).not.toBeNull()
		const recorded = readAuthorization(sessionsDir, sessionId)
		expect(recorded).not.toBeNull()
		expect(recorded?.itemId).toBe(OBLIGATION)
		expect(String(recorded?.oracleDigest ?? "")).not.toBe("")
	})

	test("CONTROL RESTORATION: a restored session whose authorization still matches is admitted", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a2-w0-restore-")
		const sessionId = "dev04c1a2-w0-restore"

		expect(await attach({ sessionId, workspace, sessionsDir })).not.toBeNull()
		// THE PREMISE IS THE HOST'S OWN DURABLE STATE: this session is RESTORED,
		// not a first admission, so a missing record is a LOST authorization.
		expect(durableRequiresQualification(sessionsDir, sessionId)).toBe(true)
		detach(sessionId)

		expect(await attach({ sessionId, workspace, sessionsDir })).not.toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeDefined()
	})

	test("F1 DELETED AUTHORIZATION: a restored session cannot reauthorize a substituted oracle", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a2-w0-deleted-")
		const sessionId = "dev04c1a2-w0-deleted"

		expect(await attach({ sessionId, workspace, sessionsDir })).not.toBeNull()
		expect(durableRequiresQualification(sessionsDir, sessionId)).toBe(true)
		detach(sessionId)

		// The durable authorization is LOST and the oracle is SUBSTITUTED.
		fs.rmSync(authorizationPath(sessionsDir, sessionId))
		substituteOracle(workspace)

		// REFUSED: a lost authorization is not a fresh admission.
		expect(await attach({ sessionId, workspace, sessionsDir })).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
		// The refusal manufactured no replacement authorization.
		expect(readAuthorization(sessionsDir, sessionId)).toBeNull()
	})

	test("F1 CORRUPT AUTHORIZATION: a restored session cannot reauthorize a substituted oracle", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a2-w0-corrupt-")
		const sessionId = "dev04c1a2-w0-corrupt"

		expect(await attach({ sessionId, workspace, sessionsDir })).not.toBeNull()
		expect(durableRequiresQualification(sessionsDir, sessionId)).toBe(true)
		detach(sessionId)

		// A TRUNCATED / MALFORMED record is not an absent one.
		fs.writeFileSync(authorizationPath(sessionsDir, sessionId), '{ "itemId": "implement-sum", "oracleDig', "utf8")
		substituteOracle(workspace)

		expect(await attach({ sessionId, workspace, sessionsDir })).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
	})

	test("F1 UNWRITABLE AUTHORIZATION: a first admission that cannot persist authorization is refused", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a2-w0-unwritable-")
		const sessionId = "dev04c1a2-w0-unwritable"

		// The durable record cannot be created as a file at all: a directory
		// occupies its path, so both reading and writing it fail.
		fs.mkdirSync(authorizationPath(sessionsDir, sessionId), { recursive: true })

		// REFUSED ACTIVATION: admitting the obligation while being unable to
		// record what was authorized is exactly the silent state A1 forbids.
		expect(await attach({ sessionId, workspace, sessionsDir })).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
	})

	test("F1 PERSISTENCE FAILURE: a first admission that cannot CREATE the record refuses the activation", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a2-w0-nocreate-")
		const sessionId = "dev04c1a2-w0-nocreate"

		// A DANGLING SYMLINK at the record path: reading it reports ABSENCE (its
		// target does not exist), while creating it fails with EEXIST. This is the
		// WRITE boundary form of "the authorization cannot be persisted" — the
		// read alone cannot see the problem, so the failure must PROPAGATE.
		expect(() =>
			fs.symlinkSync(path.join(sessionsDir, "no-such-target.json"), authorizationPath(sessionsDir, sessionId)),
		).not.toThrow()

		await expect(attach({ sessionId, workspace, sessionsDir })).rejects.toThrow(/could not be recorded durably/)
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
	})

	test("F3 CHANGED CONTRACT: a restored session cannot substitute the authorized predicate", async () => {
		const workspace = makeOracleWorkspace()
		const sessionsDir = tempDir("dev04c1a2-w0-contract-")
		const sessionId = "dev04c1a2-w0-contract"

		expect(await attach({ sessionId, workspace, sessionsDir })).not.toBeNull()
		expect(durableRequiresQualification(sessionsDir, sessionId)).toBe(true)
		detach(sessionId)

		// The ORACLE BYTES ARE UNCHANGED, so an identity-only comparison matches.
		// The authorized PREDICATE is different, so the authorization contract is
		// not the one the host recorded.
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir,
			spec: obligationSpec({ argv: ["oracle.js", "--relaxed"] }),
		})
		expect(bound).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
	})
})
