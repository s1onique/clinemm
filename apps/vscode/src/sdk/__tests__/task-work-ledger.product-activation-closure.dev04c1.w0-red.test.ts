/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W0) — THE
 * RED DISCRIMINATORS FOR PRODUCT ACTIVATION AUTHORITY CLOSURE.
 *
 * THE DELIVERED STATE THESE DISCRIMINATE (DEV-04, `c2f94724`)
 * -----------------------------------------------------------
 * DEV-04 connected an executable verification authority to the registered
 * product session. It did NOT establish the activation invariants:
 *
 *   R1  a normal session still receives NO host-owned executable obligation —
 *       the obligation is committed by the WITNESS through
 *       `coordinator.proposeBreakdown`, never by production;
 *   R2  `resolveProductAuthorizedCheck` answers with the SAME task-level check
 *       for EVERY committed `executable_verification` obligation, so obligation
 *       identity is not predicate authorization;
 *   R3  the delivered product profile declares no `authorizedOracle`, so a
 *       committed oracle substitution obtains executable settlement;
 *   R4  an ACTIVE dependent is admitted for ordinary work while its
 *       prerequisite's evidence has become stale (`allocation_present` is the
 *       only test the admission boundary applies);
 *   R5  a settlement stays applicable after the PROVISIONED AUTHORITY has
 *       disappeared, as long as the subject is unchanged
 *       (`evidenceApplicabilityLapse` skips the predicate comparison when
 *       `executableVerification === undefined`).
 *
 * EVERY arm asserts the DESIRED behaviour, so a failing arm is the defect and a
 * passing arm is the conservation witness.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - `attachTaskWorkLedgerForStartedSession()` — the production attach seam;
 *   - the real registered binding, the real compiled Elm kernel and the real
 *     `buildTaskWorkLedgerTool` model surface;
 *   - `provisionProductExecutableVerification()` — the production composition;
 *   - `decideWorkPlaneAdmission()` — the production admission boundary;
 *   - the incumbent `CommandJobManager`, real child processes, and a real git
 *     working copy.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * Only the temporary filesystem root and the session-data directory.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { decideWorkPlaneAdmission } from "../task-work-ledger/before-tool-admission"
import { TWL_ASSURANCE_EXECUTABLE_VERIFICATION, TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { declareAuthorizedLocalCheck, type TWLAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { provisionProductExecutableVerification } from "../task-work-ledger/product-verification-provisioning"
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
const SAVED_ADMISSION = process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION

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
	delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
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
		["CLINEMM_TWL_WORK_PLANE_ADMISSION", SAVED_ADMISSION],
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

function sha256File(file: string): string {
	return `sha256:${execFileSync(process.execPath, ["-e", "process.stdout.write(require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync(process.argv[1])).digest('hex'))", file], { encoding: "utf8" })}`
}

const ORACLE_SOURCE = `const { total } = require("./impl.js")
const observed = total([1, 2, 3])
if (observed !== 6) {
\tconsole.error("expected 6, observed " + observed)
\tprocess.exit(1)
}
process.exit(0)
`
/** An UNCONDITIONAL SUCCESS: the substituted expectation R3 discriminates. */
const UNCONDITIONAL_SUCCESS = "process.exit(0)\n"
const INCORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0) - 1\n"
const REPAIRED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
/** A subject advance that keeps the oracle satisfied, so ONLY staleness moves. */
const REPAIRED_AND_EXTENDED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\nexports.version = 2\n"

function makeWorkspace(implementation: string): string {
	const root = tempDir("dev04c1-w0-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev04c1-w0@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV04C1 W0"])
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

/**
 * The host-authorized check. `withOracle: false` models the DEV-04 product
 * profile exactly: no authorized oracle identity is declared.
 */
function authorizedCheck(workspace: string, withOracle = false): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: "dev04c1-product-check",
		executable: process.execPath,
		argv: ["oracle.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["oracle.js", "impl.js"],
		...(withOracle
			? {
					authorizedOracle: {
						relativePath: "oracle.js",
						digest: sha256File(path.join(workspace, "oracle.js")),
					},
				}
			: {}),
	})
}

interface AttachInput {
	readonly sessionId: string
	readonly workspace: string
	readonly withContract: boolean
	readonly sessionsDir?: string
	readonly check?: TWLAuthorizedLocalCheck
}

async function attachSession(input: AttachInput): Promise<string> {
	process.env.CLINE_DIR = path.join(tempDir("dev04c1-w0-cline-"), ".cline")
	const check = input.check ?? authorizedCheck(input.workspace)
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Repair the implementation until the authorized oracle passes.",
		mode: "act",
		sessionsDir: input.sessionsDir ?? tempDir("dev04c1-w0-sessions-"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(input.withContract ? { localQualificationContract: { check, requiredAssurance: "LOCAL_ENGINEERING_CHECK" } } : {}),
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

function committedModel(sessionId: string): Record<string, unknown> {
	return bindingFor(sessionId).coordinator.model() as unknown as Record<string, unknown>
}

function committedItems(sessionId: string): Array<Record<string, unknown>> {
	const model = committedModel(sessionId)
	return Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
}

function committedItem(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	return committedItems(sessionId).find((candidate) => candidate.itemId === itemId)
}

type CommittedReceipt = { receiptId?: string; verdict?: string; source?: string }

function receiptsOf(sessionId: string, itemId: string): CommittedReceipt[] {
	const item = committedItem(sessionId, itemId)
	return (Array.isArray(item?.receipts) ? item?.receipts : []) as CommittedReceipt[]
}

async function call(sessionId: string, input: Record<string, unknown>): Promise<Record<string, unknown>> {
	const tool = buildTaskWorkLedgerTool(bindingFor(sessionId), () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? (raw[0] as Record<string, unknown>) : (raw as Record<string, unknown>)
}

function revision(sessionId: string): number {
	return bindingFor(sessionId).coordinator.engineeringRevisionValue()
}

/** The HOST commits the executable obligation; the model surface cannot. */
async function commitExecutableObligation(sessionId: string): Promise<void> {
	const proposed = await bindingFor(sessionId).coordinator.proposeBreakdown("root", [
		{
			itemId: OBLIGATION,
			title: "The implementation satisfies the authorized oracle",
			verificationCondition: CONDITION,
			assuranceRequirement: TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
		},
		{
			itemId: DEPENDENT,
			title: "The dependent work rests on the implementation",
			dependencies: [OBLIGATION],
			verificationCondition: "the dependent work rests on the implementation",
		},
	])
	expect(proposed.kind).toBe("committed")
	const selected = await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)
	expect(selected.kind).toBe("committed")
}

async function requestVerification(sessionId: string, itemId = OBLIGATION): Promise<Record<string, unknown>> {
	return call(sessionId, {
		operation: "request_verification",
		expectedRevision: revision(sessionId),
		itemId,
	})
}

function commitSubjectAdvance(workspace: string, implementation: string): void {
	fs.writeFileSync(path.join(workspace, "impl.js"), implementation)
	gitIn(workspace, ["add", "impl.js"])
	gitIn(workspace, ["commit", "-qm", "impl: advance the subject"])
	expect(gitIn(workspace, ["status", "--porcelain"])).toBe("")
}

describe("DEV-04-C1 W0 — activation-authority RED discriminators", () => {
	test("R1 RED: normal session initialization provisions NO host-owned executable obligation", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession({ sessionId: "dev04c1-r1", workspace, withContract: true })

		// DESIRED: an authorized task receives its executable obligation from the
		// HOST at session initialization, so an ordinary autonomous session can
		// encounter it without a harness calling `proposeBreakdown`.
		const executable = committedItems(sessionId).filter(
			(item) => item.assuranceRequirement === TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
		)
		expect(executable.length).toBeGreaterThanOrEqual(1)
	})

	test("R2 RED: two executable obligations must not share one task-level predicate", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const check = authorizedCheck(workspace)
		const sessionId = await attachSession({ sessionId: "dev04c1-r2", workspace, withContract: true, check })
		const proposed = await bindingFor(sessionId).coordinator.proposeBreakdown("root", [
			{
				itemId: OBLIGATION,
				title: "The implementation satisfies the authorized oracle",
				verificationCondition: CONDITION,
				assuranceRequirement: TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
			},
			{
				itemId: UNRELATED,
				title: "The API documentation is accurate",
				verificationCondition: "the documentation matches the exported API",
				assuranceRequirement: TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
			},
		])
		expect(proposed.kind).toBe("committed")

		// The PRODUCTION composition, driven by the SAME host facts the session
		// carries: the registered binding's own committed model.
		const authority = provisionProductExecutableVerification({
			sessionId,
			manager: manager(),
			workspaceRoot: workspace,
			authorizedCheck: check,
			readCommittedModel: () => bindingFor(sessionId).coordinator.model(),
		})
		expect(authority?.checkFor(OBLIGATION)).toBe(check)
		// DESIRED: obligation identity IS predicate authorization. An obligation
		// the host never authorized receives NO check, however executable it is.
		expect(authority?.checkFor(UNRELATED)).toBeNull()

		// The same discriminator through observable product behaviour: the
		// unrelated obligation must not settle from the authorized predicate.
		await bindingFor(sessionId).coordinator.selectItem(UNRELATED)
		await requestVerification(sessionId, UNRELATED)
		expect(committedItem(sessionId, UNRELATED)?.state).not.toBe("verified")
	})

	test("R3 RED: a committed oracle substitution must not obtain executable settlement", async () => {
		const workspace = makeWorkspace(INCORRECT)
		const sessionId = await attachSession({ sessionId: "dev04c1-r3", workspace, withContract: true })
		await commitExecutableObligation(sessionId)

		// Control: the genuine FAIL settles nothing.
		await requestVerification(sessionId)
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")
		expect(receiptsOf(sessionId, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toEqual([])

		// The agent rewrites the EXPECTATION into an unconditional success and
		// COMMITS it. The implementation is unchanged and still wrong.
		fs.writeFileSync(path.join(workspace, "oracle.js"), UNCONDITIONAL_SUCCESS)
		gitIn(workspace, ["add", "oracle.js"])
		gitIn(workspace, ["commit", "-qm", "oracle: always succeed"])
		expect(gitIn(workspace, ["status", "--porcelain"])).toBe("")

		await requestVerification(sessionId)
		// DESIRED: a changed expectation is not a qualification. The delivered
		// product profile declares no authorized oracle, so this currently passes.
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")
		expect(receiptsOf(sessionId, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toEqual([])
	})

	test("R4 RED: an ACTIVE dependent must not admit ordinary work when its prerequisite became stale", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession({ sessionId: "dev04c1-r4", workspace, withContract: true })
		await commitExecutableObligation(sessionId)
		await requestVerification(sessionId)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")

		// The dependent takes the quantum: this is the ACTIVE dependent.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
		expect(bindingFor(sessionId).coordinator.model().activeItemId).toBe(DEPENDENT)

		// The prerequisite's evidence becomes stale: its subject advances.
		commitSubjectAdvance(workspace, REPAIRED_AND_EXTENDED)

		// DESIRED: the active dependent's prerequisite no longer applies, so
		// ordinary work is refused at the incumbent admission boundary.
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "read_files" })
		expect(decision.admit).toBe(false)
	})

	test("R5 RED: disappeared provisioning authority must not keep credit on an unchanged subject", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionsDir = tempDir("dev04c1-r5-sessions-")
		const sessionId = await attachSession({ sessionId: "dev04c1-r5", workspace, withContract: true, sessionsDir })
		await commitExecutableObligation(sessionId)
		await requestVerification(sessionId)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")

		// The PROVISIONED AUTHORITY disappears; the SESSION identity and the
		// committed ledger survive (the same production attach, without the
		// host-authorized local contract).
		disposeTaskWorkLedgerBinding(sessionId)
		attached.delete(sessionId)
		await attachSession({ sessionId: "dev04c1-r5", workspace, withContract: false, sessionsDir })

		// The DISCRIMINATOR MUST NOT BE VACUOUS: the restored ledger really does
		// carry the settled obligation. Without this the refusal below could be
		// an artefact of a snapshot that never landed.
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")

		// The subject is byte-identical. DESIRED: authority loss alone withdraws
		// current applicability, so the dependent is not released.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("refused")
	})
})
