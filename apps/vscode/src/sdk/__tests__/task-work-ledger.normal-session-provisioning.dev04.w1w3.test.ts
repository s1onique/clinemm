/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04 (DEV-04, W1/W3) — THE
 * NORMAL-SESSION PRODUCT PATH FOR AN INDEPENDENTLY AUTHORIZED EXECUTABLE
 * OBLIGATION.
 *
 * THE DEFECT THIS QUALIFIES (W0)
 * ------------------------------
 * `TWLExecutableVerificationAuthority` was threaded through the composition but
 * never CONSTRUCTED by production, so every normal session ran with no
 * authorized executable route. An `executable_verification` obligation failed
 * closed for ever and no ordinary session could exercise the capability.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - `attachTaskWorkLedgerForStartedSession()` — the ONE production attach
 *     caller's seam (the same function `VscodeSessionHost.create` invokes),
 *     including its host-owned qualification composition;
 *   - the real registered binding (`getTaskWorkLedgerBinding`) — the SAME
 *     object the verification dispatch consults;
 *   - the real compiled Elm kernel, the real coordinator and the real
 *     `buildTaskWorkLedgerTool` model surface;
 *   - the incumbent `CommandJobManager` and real child processes;
 *   - a real git working copy and a byte-stable authorized oracle.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * Only the temporary filesystem root and the session-data directory.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
} from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { declareAuthorizedLocalCheck, type TWLAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { provisionProductExecutableVerification } from "../task-work-ledger/product-verification-provisioning"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR
const SAVED_QUALIFICATION = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
const SAVED_DEMONSTRATION = process.env[DEMONSTRATION_SWITCH]

const SESSION = "session-dev04-w1w3"
const OBLIGATION = "implement-sum"
const DEPENDENT = "release"
const CONDITION = "the authorized behavioural oracle passes on the committed implementation"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	// The task requirement is a HOST decision passed at the identity boundary;
	// it must not depend on an operator-wide environment mandate.
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	delete process.env[DEMONSTRATION_SWITCH]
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
		[DEMONSTRATION_SWITCH, SAVED_DEMONSTRATION],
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

/** The binding the PRODUCTION attach returned, for identity comparison. */
let lastAttached: ReturnType<typeof getTaskWorkLedgerBinding>

describe("DEV-04 W1/W3 — the normal-session product path", () => {
	test("PROVISIONED: the registered binding carries an authorized executable route and a genuine PASS settles", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession(workspace, true)

		// AC-02: ONE session identity, ONE registered binding. The production
		// attach returned the binding the registry serves to verification.
		expect(getTaskWorkLedgerBinding(sessionId)).toBe(lastAttached)

		// The HOST commits the dependent; the executable one is host-provisioned.
		await commitDependentObligation(sessionId)
		const outcome = await requestVerification(sessionId)

		// AC-08: a real executed PASS settles the obligation.
		expect(outcome.ok).toBe(true)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
		const verified = receiptsOf(sessionId, OBLIGATION).filter((receipt) => receipt.verdict === "verified")
		expect(verified).toHaveLength(1)
		expect(verified[0].source).toBe("executed_check")
		expect(String(verified[0].receiptId)).toMatch(/^executable-evidence:/)

		// AC-12: the dependent obligation becomes eligible.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
	})

	test("FAIL THEN REPAIR: a genuine FAIL settles nothing, and a repaired subject under the same oracle passes", async () => {
		const workspace = makeWorkspace(INCORRECT)
		const sessionId = await attachSession(workspace, true)
		await commitDependentObligation(sessionId)

		// AC-05: a genuine executed FAIL cannot settle the mandatory obligation.
		await requestVerification(sessionId)
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")
		expect(receiptsOf(sessionId, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toEqual([])
		const recorded = receiptsOf(sessionId, OBLIGATION)
		expect(recorded.at(-1)?.verdict).toBe("unverified")
		expect(recorded.at(-1)?.source).toBe("executed_check")
		// AC-10: the dependent obligation is NOT eligible.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("refused")

		// AC-07/AC-11: the repair changes ONLY the implementation, and it is a
		// COMMITTED source change (an uncommitted edit is not an engineering
		// state the oracle was authorized against).
		fs.writeFileSync(path.join(workspace, "impl.js"), REPAIRED)
		gitIn(workspace, ["add", "impl.js"])
		gitIn(workspace, ["commit", "-qm", "repair: total() no longer subtracts one"])
		expect(gitIn(workspace, ["status", "--porcelain"])).toBe("")

		// AC-12: the SAME authorized oracle now passes and progression resumes.
		await requestVerification(sessionId)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
	})
})

const ORACLE_SOURCE = `const { total } = require("./impl.js")
const observed = total([1, 2, 3])
if (observed !== 6) {
\tconsole.error("expected 6, observed " + observed)
\tprocess.exit(1)
}
process.exit(0)
`
const INCORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0) - 1\n"
const REPAIRED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

function makeWorkspace(implementation: string): string {
	const root = tempDir("dev04-w1w3-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev04-w1w3@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV04 W1W3"])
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

/** The ONE host-authorized check: run the byte-stable oracle. */
function authorizedCheck(): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: "dev04-product-check",
		executable: process.execPath,
		argv: ["oracle.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["oracle.js", "impl.js"],
	})
}

/**
 * Attach through the PRODUCTION seam.
 *
 * `withContract: false` models the incumbent ordinary task: the host authorized
 * no local check, so the provisioning seam must compose NO authority.
 */
async function attachSession(workspace: string, withContract: boolean): Promise<string> {
	process.env.CLINE_DIR = path.join(tempDir("dev04-w1w3-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION,
		objective: "Repair the implementation until the authorized oracle passes.",
		mode: "act",
		sessionsDir: tempDir("dev04-w1w3-sessions-"),
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(withContract
			? {
					localQualificationContract: { check: authorizedCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
					// DEV-04-C1 (W1/W2): the HOST's explicit, per-obligation
					// authorization. It names ONE obligation and supplies the trusted
					// oracle identity the host admits the predicate from.
					executableObligation: {
						itemId: OBLIGATION,
						title: "The implementation satisfies the authorized oracle",
						verificationCondition: CONDITION,
						executable: process.execPath,
						argv: ["oracle.js"],
						executionDeadlineMs: 30_000,
						relevantPaths: ["oracle.js", "impl.js"],
						oracleRelativePath: "oracle.js",
					},
				}
			: {}),
	})
	expect(bound).not.toBeNull()
	lastAttached = bound ?? undefined
	attached.add(SESSION)
	return SESSION
}

function bindingFor(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	expect(binding).toBeDefined()
	return binding as NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>
}

/** One model-facing turn through the REAL model-callable tool. */
async function call(sessionId: string, input: Record<string, unknown>): Promise<Record<string, unknown>> {
	const tool = buildTaskWorkLedgerTool(bindingFor(sessionId), () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? (raw[0] as Record<string, unknown>) : (raw as Record<string, unknown>)
}

function revision(sessionId: string): number {
	return bindingFor(sessionId).coordinator.engineeringRevisionValue()
}

function committedItem(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = bindingFor(sessionId).coordinator.model() as unknown as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

type CommittedReceipt = { receiptId?: string; verdict?: string; source?: string }

function receiptsOf(sessionId: string, itemId: string): CommittedReceipt[] {
	const item = committedItem(sessionId, itemId)
	return (Array.isArray(item?.receipts) ? item?.receipts : []) as CommittedReceipt[]
}

/** The HOST commits the dependent obligation; the executable one is host-provisioned. */
async function commitDependentObligation(sessionId: string): Promise<void> {
	const proposed = await bindingFor(sessionId).coordinator.proposeBreakdown("root", [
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

/** The arm with NO host authorization commits BOTH obligations by harness. */
async function commitObligationAndDependent(sessionId: string): Promise<void> {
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

async function requestVerification(sessionId: string): Promise<Record<string, unknown>> {
	return call(sessionId, {
		operation: "request_verification",
		expectedRevision: revision(sessionId),
		itemId: OBLIGATION,
	})
}

describe("DEV-04 W3/W4 — authority, admission and fail-closed boundaries", () => {
	test("CONSERVED: an ordinary task with NO host-authorized check composes NO executable authority", async () => {
		const workspace = makeWorkspace(REPAIRED)
		// C2 (TL01-C1 A1): a fresh REQUIRED task is admitted only when a lawful
		// authorized route exists. This arm supplies NO host-authorized local
		// check, so the ONLY lawful route is the dedicated experimental profile
		// — an isolated demonstration route, NOT a host-authorized executable
		// check. The property under test is unchanged: with no authorized check
		// the provisioning seam composes NO executable authority and nothing
		// settles.
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const sessionId = await attachSession(workspace, false)

		// The obligation is still committed by the HOST (the task requirement is
		// host-owned), but the session has no authorized check for it.
		await commitObligationAndDependent(sessionId)
		await requestVerification(sessionId)

		// AC-03/AC-18/AC-14: no authority ⇒ no executed settlement. The item keeps
		// no verified receipt and is NOT verified, even though the workspace would
		// actually pass.
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")
		expect(receiptsOf(sessionId, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toEqual([])
		// AC-09 is not reached: the dependent stays ineligible.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("refused")
	})

	test("REFUSED: the MODEL cannot create executable authority through the ledger tool", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachSession(workspace, true)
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
		// AC-04: refused, and NOTHING was committed.
		expect(JSON.stringify(attempt)).toContain("assuranceRequirement")
		expect(committedItem(sessionId, "model-owned-check")).toBeUndefined()
	})

	test("PROVISIONING DISCRIMINATOR: every missing premise yields no authority, and only a committed executable obligation gets the check", () => {
		const workspace = makeWorkspace(REPAIRED)
		const check = authorizedCheck()
		const noModel = () => null
		const base = {
			sessionId: "s",
			manager: manager(),
			workspaceRoot: workspace,
			authorizedObligations: [{ itemId: OBLIGATION, check }],
			readCommittedModel: noModel,
		}

		// Fail closed on every missing premise.
		expect(provisionProductExecutableVerification({ ...base, manager: undefined })).toBeUndefined()
		expect(provisionProductExecutableVerification({ ...base, workspaceRoot: "  " })).toBeUndefined()
		expect(provisionProductExecutableVerification({ ...base, sessionId: " " })).toBeUndefined()
		// A look-alike check object carries no host capability.
		expect(
			provisionProductExecutableVerification({
				...base,
				authorizedObligations: [{ itemId: OBLIGATION, check: { ...check } as TWLAuthorizedLocalCheck }],
			}),
		).toBeUndefined()

		// All premises present ⇒ an authority exists, but it still answers PER
		// OBLIGATION from the committed ledger.
		const authority = provisionProductExecutableVerification(base)
		expect(authority).toBeDefined()
		expect(authority?.checkFor(OBLIGATION)).toBeNull() // no committed model

		const committed = (requirement: string, assurance: string) => () =>
			({
				qualificationRequirement: requirement,
				items: [{ itemId: OBLIGATION, assuranceRequirement: assurance }],
			}) as never
		// AC-14: a task with no executable requirement authorizes nothing.
		expect(
			provisionProductExecutableVerification({
				...base,
				readCommittedModel: committed(TWL_QUALIFICATION_NONE, TWL_ASSURANCE_EXECUTABLE_VERIFICATION),
			})?.checkFor(OBLIGATION),
		).toBeNull()
		// A host-verification obligation is not an executable one.
		expect(
			provisionProductExecutableVerification({
				...base,
				readCommittedModel: committed(TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_ASSURANCE_HOST_VERIFICATION),
			})?.checkFor(OBLIGATION),
		).toBeNull()
		// The authorized case answers the SAME host-authorized check object.
		expect(
			provisionProductExecutableVerification({
				...base,
				readCommittedModel: committed(TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_ASSURANCE_EXECUTABLE_VERIFICATION),
			})?.checkFor(OBLIGATION),
		).toBe(check)
	})
})
