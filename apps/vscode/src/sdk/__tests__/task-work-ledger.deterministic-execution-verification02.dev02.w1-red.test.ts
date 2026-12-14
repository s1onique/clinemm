/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02 (DEV-02, W1) —
 * THE MISSING COMPOSITION, REPRODUCED ON THE PRODUCTION PATH.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (characterization of an ABSENCE).
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ----------------------------
 * Everything below is REAL: a real git working copy, a real
 * `CommandJobManager`, a real child process, the real incumbent local
 * qualification producer, the real incumbent committed-requirement binding,
 * the real receipt consumer and the real kernel (Elm) behind the coordinator.
 * No manager, coordinator or receipt double is used, and NO failure is mocked.
 *
 * The observation is a RED: after a GENUINE authorized check has ACTUALLY RUN
 * and PASSED, and after the incumbent task-level qualification machinery has
 * ACCEPTED that pass (task credit is really established), the executable
 * evidence still cannot settle the specific obligation `W-A`:
 *
 *   - `W-A` remains unsettled (no `verified` state, no `verified` receipt);
 *   - `W-B`, which depends on `W-A`, remains ineligible;
 *   - the genuine producer receipt names NO obligation identity at all, so it
 *     is structurally undeliverable to the per-item settlement transition.
 *
 * The gap is therefore the MISSING COMPOSITION — a host-owned binding of an
 * authorized check to a committed obligation and request identity BEFORE
 * execution — not a defect in any component.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
} from "../task-work-ledger/contracts"
import {
	bindLocalQualificationToCommittedRequirement,
	consumeBoundLocalQualification,
} from "../task-work-ledger/local-qualification-authority"
import {
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
} from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

/** The committed obligation whose settlement would require EXECUTABLE evidence. */
const OBLIGATION_ITEM = "W-A"
/** The obligation that may only become eligible once W-A is settled. */
const DEPENDENT_ITEM = "W-B"

/**
 * A SEMANTIC condition text, deliberately not machine-checkable: no incumbent
 * host verifier can decide it from an artifact, which is exactly why only an
 * executable observation could settle it.
 */
const EXECUTABLE_CONDITION = "the authorized executable predicate passes on the committed source subject"
const DEPENDENT_CONDITION = "the dependent obligation rests on the independently verified settlement of W-A"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	savedSwitches[LEDGER_SWITCH] = process.env[LEDGER_SWITCH]
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	openedSessions.clear()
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

/**
 * A REAL git working copy. `check.js` is TRACKED, so the copy stays clean; the
 * check's own execution log is UNTRACKED and NOT a relevant input, so running
 * the check cannot perturb the source identity it is qualifying.
 */
function makeWorkspace(): string {
	const root = tempDir("dev02-w1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02-w1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02 W1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(
		path.join(root, "check.js"),
		'require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(0)\n',
	)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

/** How many times the authorized check ACTUALLY ran in this working copy. */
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

function localCheck() {
	return declareAuthorizedLocalCheck({
		checkId: "dev02-w1-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

function sessionsRoot(): string {
	return tempDir("dev02-w1-sessions-")
}

/** Open a REAL session ledger that REQUIRES executable qualification. */
async function openLedger(input: { readonly sessionId: string; readonly workspace: string }) {
	process.env.CLINE_DIR = path.join(tempDir("dev02-w1-cline-"), ".cline")
	const ledger = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: input.sessionId,
		taskId: input.sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: sessionsRoot(),
		workspaceRoots: [input.workspace],
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(ledger).not.toBeNull()
	openedSessions.add(input.sessionId)
	return ledger as NonNullable<typeof ledger>
}

type CommittedItem = Record<string, any>

function items(coordinator: { model(): unknown }): CommittedItem[] {
	const model = coordinator.model() as Record<string, unknown>
	return Array.isArray(model.items) ? (model.items as CommittedItem[]) : []
}

function item(coordinator: { model(): unknown }, itemId: string): CommittedItem | undefined {
	return items(coordinator).find((candidate) => candidate.itemId === itemId)
}

describe("DEV-02 W1 — the missing obligation composition, reproduced", () => {
	test("RED: a genuine PASS establishes TASK credit but cannot settle the committed obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w1"
		const ledger = await openLedger({ sessionId, workspace })
		const coordinator = ledger.coordinator

		// (1) Register the two engineering obligations through the REAL kernel.
		const proposed = await coordinator.proposeBreakdown("root", [
			{
				itemId: OBLIGATION_ITEM,
				title: "the executable predicate is independently verified",
				verificationCondition: EXECUTABLE_CONDITION,
			},
			{
				itemId: DEPENDENT_ITEM,
				title: "the dependent obligation rests on W-A",
				dependencies: [OBLIGATION_ITEM],
				verificationCondition: DEPENDENT_CONDITION,
			},
		])
		expect(proposed.kind).toBe("committed")

		// (2) A REAL authorized check is bound to the committed requirement.
		const check = localCheck()
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		// (3) The check ACTUALLY RUNS and ACTUALLY PASSES (real child process).
		const receipt = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(receipt.outcome).toBe("pass")
		expect(receipt.commandJobId).not.toBeNull()
		expect(executions(workspace)).toBe(1)

		// (4) The INCUMBENT task-level machinery really establishes its credit.
		expect(await consumeBoundLocalQualification({ coordinator, binding: bound.binding, receipt })).toMatchObject({
			kind: "accepted",
		})
		expect(JSON.stringify(coordinator.model())).toContain('"outcome":"pass"')

		// (5) THE RED — the capability and the requirement authorities do not
		// compose: the obligation is still unsettled.
		expect(item(coordinator, OBLIGATION_ITEM)?.state).not.toBe("verified")

		// The host asks the INCUMBENT per-item verifier to settle it. The
		// committed condition is not a condition the host can decide, so no
		// `verified` receipt can be produced from the executable observation.
		await coordinator.verifyItem(OBLIGATION_ITEM)
		const settled = item(coordinator, OBLIGATION_ITEM)
		expect(settled?.state).not.toBe("verified")
		const verifiedReceipts = (settled?.receipts ?? []).filter(
			(candidate: Record<string, unknown>) => candidate.verdict === "verified",
		)
		expect(verifiedReceipts).toHaveLength(0)

		// (6) The dependent obligation therefore stays INELIGIBLE.
		expect((await coordinator.selectItem(DEPENDENT_ITEM)).kind).toBe("refused")
		expect(item(coordinator, DEPENDENT_ITEM)?.state).not.toBe("verified")

		// (7) STRUCTURAL ABSENCE: the genuine receipt carries NO obligation
		// identity, so it is undeliverable to `consumeVerification(itemId,
		// receiptId, source, verdict, conditionId, requestRevision)` — the
		// verdict and identity would have to be supplied by the caller, i.e.
		// manufactured after execution rather than bound before it.
		const receiptIdentity = Object.keys(receipt)
		expect(receiptIdentity).not.toContain("itemId")
		expect(receiptIdentity).not.toContain("conditionId")
		expect(receiptIdentity).not.toContain("requestRevision")
		expect(receiptIdentity).not.toContain("obligationId")
	})
})
