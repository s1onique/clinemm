/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W1/W2) —
 * THE REPAIR WITNESS FOR HOST-OWNED OBLIGATION ADMISSION, PER-OBLIGATION
 * PREDICATE AUTHORIZATION AND ORACLE INTEGRITY.
 *
 * The W0 RED witness (`...dev04c1.w0-red.test.ts`) established by execution that
 * a normal session committed no executable obligation, that two executable
 * obligations received the same task-level predicate, and that a COMMITTED
 * unconditional-success oracle substitution settled the obligation.
 *
 * This witness drives the SAME production seam and asserts the repaired
 * behaviour. Its arms are the W0 R1/R2/R3 discriminators flipped, plus the
 * conservation arms that must not regress:
 *
 *   HOST ADMISSION      a normal attach carrying the host's
 *                       `executableObligation` authorization commits that
 *                       obligation itself (no harness `proposeBreakdown`);
 *   OBLIGATION BINDING  an obligation the host did NOT name receives no
 *                       predicate and cannot settle;
 *   ORACLE INTEGRITY    the shipped predicate declares an `authorizedOracle`
 *                       digest, so a committed unconditional-success
 *                       substitution cannot settle;
 *   REFUSED             the MODEL still cannot declare executable assurance;
 *   CONSERVED           a session without the authorization is unchanged.
 *
 * WHAT IS REAL: the production attach seam, the registered binding, the
 * compiled Elm kernel, the model-facing ledger tool, the incumbent
 * `CommandJobManager` (real child processes) and a real git working copy. Only
 * the temporary root and the session-data directory are substituted.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_ASSURANCE_EXECUTABLE_VERIFICATION, TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR
const SAVED_QUALIFICATION = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION

const OBLIGATION = "implement-sum"
const UNRELATED = "document-the-api"
const DEPENDENT = "release"
const CONDITION = "the authorized behavioural oracle passes on the committed implementation"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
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
			// Already writable or already gone.
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED_SWITCH],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED_SANDBOX],
		["CLINE_DIR", SAVED_CLINE_DIR],
		["CLINEMM_TWL_EXECUTABLE_QUALIFICATION", SAVED_QUALIFICATION],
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

const ORACLE_SOURCE = `const { total } = require("./impl.js")
const observed = total([1, 2, 3])
if (observed !== 6) {
\tconsole.error("expected 6, observed " + observed)
\tprocess.exit(1)
}
process.exit(0)
`
const UNCONDITIONAL_SUCCESS = "process.exit(0)\n"
const INCORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0) - 1\n"
const REPAIRED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

function makeWorkspace(implementation: string): string {
	const root = tempDir("dev04c1-w1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev04c1-w1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV04C1 W1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "impl.js"), implementation)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** The host's explicit authorization for the ONE supported obligation. */
function obligationSpec(itemId = OBLIGATION) {
	return {
		itemId,
		title: "The implementation satisfies the authorized oracle",
		verificationCondition: CONDITION,
		executable: process.execPath,
		argv: ["oracle.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle.js", "impl.js"],
		oracleRelativePath: "oracle.js",
	}
}

interface AttachInput {
	readonly sessionId: string
	readonly workspace: string
	readonly authorized: boolean
}

async function attachSession(input: AttachInput): Promise<string> {
	process.env.CLINE_DIR = path.join(tempDir("dev04c1-w1-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Repair the implementation until the authorized oracle passes.",
		mode: "act",
		sessionsDir: tempDir("dev04c1-w1-sessions-"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(input.authorized ? { executableObligation: obligationSpec() } : {}),
	})
	expect(bound).not.toBeNull()
	attached.add(input.sessionId)
	return input.sessionId
}

function bindingFor(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	expect(binding).toBeDefined()
	return binding as NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>
}

function committedItems(sessionId: string): Array<Record<string, unknown>> {
	const model = bindingFor(sessionId).coordinator.model() as unknown as Record<string, unknown>
	return Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
}

function committedItem(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	return committedItems(sessionId).find((candidate) => candidate.itemId === itemId)
}

type CommittedReceipt = { receiptId?: string; verdict?: string; source?: string }

function verifiedReceipts(sessionId: string, itemId: string): CommittedReceipt[] {
	const item = committedItem(sessionId, itemId)
	const receipts = (Array.isArray(item?.receipts) ? item?.receipts : []) as CommittedReceipt[]
	return receipts.filter((receipt) => receipt.verdict === "verified")
}

async function call(sessionId: string, input: Record<string, unknown>): Promise<Record<string, unknown>> {
	const tool = buildTaskWorkLedgerTool(bindingFor(sessionId), () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? (raw[0] as Record<string, unknown>) : (raw as Record<string, unknown>)
}

function revision(sessionId: string): number {
	return bindingFor(sessionId).coordinator.engineeringRevisionValue()
}

async function commitDependent(sessionId: string): Promise<void> {
	const proposed = await bindingFor(sessionId).coordinator.proposeBreakdown("root", [
		{
			itemId: DEPENDENT,
			title: "The dependent work rests on the implementation",
			dependencies: [OBLIGATION],
			verificationCondition: "the dependent work rests on the implementation",
		},
	])
	expect(proposed.kind).toBe("committed")
}

async function requestVerification(sessionId: string, itemId = OBLIGATION): Promise<Record<string, unknown>> {
	return call(sessionId, {
		operation: "request_verification",
		expectedRevision: revision(sessionId),
		itemId,
	})
}

describe("DEV-04-C1 W1/W2 — host-owned admission, exact predicate authorization, oracle integrity", () => {
	test("HOST ADMISSION: a normal attach carrying the authorization commits the obligation itself and a genuine PASS settles it", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession({ sessionId: "dev04c1-w1-a", workspace, authorized: true })

		// (a) NO harness `proposeBreakdown` ran. The HOST committed the obligation.
		const obligation = committedItem(sessionId, OBLIGATION)
		expect(obligation?.assuranceRequirement).toBe(TWL_ASSURANCE_EXECUTABLE_VERIFICATION)

		await commitDependent(sessionId)
		expect((await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)).kind).toBe("committed")
		const outcome = await requestVerification(sessionId)
		expect(outcome.ok).toBe(true)

		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
		const verified = verifiedReceipts(sessionId, OBLIGATION)
		expect(verified).toHaveLength(1)
		expect(verified[0].source).toBe("executed_check")
		expect(String(verified[0].receiptId)).toMatch(/^executable-evidence:/)
		// The dependent becomes eligible on the genuinely executed PASS.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
	})

	test("OBLIGATION BINDING: an obligation the host did NOT name receives no predicate and cannot settle", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession({ sessionId: "dev04c1-w1-b", workspace, authorized: true })
		const proposed = await bindingFor(sessionId).coordinator.proposeBreakdown("root", [
			{
				itemId: UNRELATED,
				title: "The API documentation is accurate",
				verificationCondition: "the documentation matches the exported API",
				assuranceRequirement: TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
			},
		])
		expect(proposed.kind).toBe("committed")
		expect((await bindingFor(sessionId).coordinator.selectItem(UNRELATED)).kind).toBe("committed")

		// The authorized predicate exists for THIS session, but only for the
		// obligation the host named. The unrelated one settles nothing, even
		// though the workspace would actually pass.
		await requestVerification(sessionId, UNRELATED)
		expect(committedItem(sessionId, UNRELATED)?.state).not.toBe("verified")
		expect(verifiedReceipts(sessionId, UNRELATED)).toEqual([])
	})

	test("ORACLE INTEGRITY: the shipped predicate declares the authorized oracle, so a committed substitution cannot settle", async () => {
		const workspace = makeWorkspace(INCORRECT)
		const sessionId = await attachSession({ sessionId: "dev04c1-w1-c", workspace, authorized: true })
		await commitDependent(sessionId)
		expect((await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)).kind).toBe("committed")

		// Control: the genuine FAIL settles nothing.
		await requestVerification(sessionId)
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")
		expect(verifiedReceipts(sessionId, OBLIGATION)).toEqual([])

		// The agent rewrites the EXPECTATION into an unconditional success and
		// COMMITS it. The implementation is unchanged and still wrong.
		fs.writeFileSync(path.join(workspace, "oracle.js"), UNCONDITIONAL_SUCCESS)
		gitIn(workspace, ["add", "oracle.js"])
		gitIn(workspace, ["commit", "-qm", "oracle: always succeed"])
		expect(gitIn(workspace, ["status", "--porcelain"])).toBe("")

		await requestVerification(sessionId)
		// The authorized oracle identity is part of the predicate, so the changed
		// bytes are refused (oracle_not_authorized) instead of measured as a PASS.
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")
		expect(verifiedReceipts(sessionId, OBLIGATION)).toEqual([])
	})

	test("REFUSED: the MODEL still cannot create executable authority through the ledger tool", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession({ sessionId: "dev04c1-w1-d", workspace, authorized: true })
		const attempt = await call(sessionId, {
			operation: "propose_breakdown",
			expectedRevision: revision(sessionId),
			items: [
				{
					itemId: "model-owned-check",
					title: "The model declares its own executable authority",
					verificationCondition: "the model says so",
					assuranceRequirement: TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
				},
			],
		}).catch((error: unknown) => ({ refused: String(error) }))
		expect(JSON.stringify(attempt)).toContain("assuranceRequirement")
		expect(committedItem(sessionId, "model-owned-check")).toBeUndefined()
	})

	test("CONSERVED: a session without the host authorization is unchanged", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession({ sessionId: "dev04c1-w1-e", workspace, authorized: false })
		// No executable obligation is invented for an ordinary session: only the
		// coordinating root exists, exactly as before this capability.
		expect(committedItems(sessionId).map((item) => item.itemId)).toEqual(["root"])
	})

	test("ADMISSION DISCRIMINATOR: a stronger assurance is refused rather than silently satisfied", () => {
		const workspace = makeWorkspace(REPAIRED)
		const spec = obligationSpec()
		expect(admitProductExecutableObligation({ spec, workspaceRoot: workspace })).not.toBeNull()
		// The local engineering check establishes exactly one class.
		expect(
			admitProductExecutableObligation({
				spec: { ...spec, requiredAssurance: "ISOLATED_COMMITTED_SUBJECT" },
				workspaceRoot: workspace,
			}),
		).toBeNull()
		// An oracle outside the authorized working copy is not an authorization.
		expect(
			admitProductExecutableObligation({ spec: { ...spec, oracleRelativePath: "../oracle.js" }, workspaceRoot: workspace }),
		).toBeNull()
		// Unreadable trusted bytes are not an authorization.
		expect(
			admitProductExecutableObligation({ spec: { ...spec, oracleRelativePath: "absent.js" }, workspaceRoot: workspace }),
		).toBeNull()
		// No authorized working copy at all.
		expect(admitProductExecutableObligation({ spec, workspaceRoot: undefined })).toBeNull()
	})
})
