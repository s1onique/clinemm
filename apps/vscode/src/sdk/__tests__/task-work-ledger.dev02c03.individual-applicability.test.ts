/**
 * ACT-CLINEMM-DEV-02C-03 (W5.1, F119/F120) — CURRENT APPLICABILITY OF A
 * COMMITTED INDIVIDUAL OBLIGATION'S EVIDENCE.
 *
 * THE PROPOSITION: a committed individual executable obligation's settlement is
 * HISTORICAL FACT, while its CURRENT APPLICABILITY is a separate fact. Advancing
 * a relevant engineering-subject dimension must leave the historical settlement
 * conserved AND withdraw the evidence's current applicability, so no dependent
 * selection and no parent completion is granted from stale evidence. A fresh
 * execution then restores applicable evidence.
 *
 * OBSERVED PER DIMENSION (exactly the four W5.1 observations):
 *   HISTORICAL_SETTLEMENT_STATE     the committed item stays `verified`;
 *   CURRENT_EVIDENCE_APPLICABILITY  `qualificationApplicability` becomes
 *                                   `not_applicable:…`;
 *   DEPENDENT_SELECTION_OUTCOME     the dependent receives no verification;
 *   PARENT_COMPLETION_EFFECT        the root receives no completion credit.
 *
 * DIMENSIONS EXERCISED: EXTENSION_IMPLEMENTATION_SOURCE,
 * WEBVIEW_IMPLEMENTATION_SOURCE, RELEVANT_PROTOBUF_SOURCE. The COMPILER_POLICY
 * dimension is established by the F115 witnesses (a policy change is refused as
 * `oracle_not_authorized` rather than becoming applicable evidence).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real attach boundary, the real
 * `CommandJobManager`, the real kernel transitions, a disposable COMMITTED git
 * subject. No receipt, settlement or applicability record is injected.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const OBLIGATION = "implement-sum"
const DEPENDENT = "release"
const CONDITION = "the authorized behavioural oracle passes on the committed implementation"

const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_LEDGER = process.env.CLINEMM_TASK_WORK_LEDGER
const SAVED_CLINE_DIR = process.env.CLINE_DIR
const SAVED_QUALIFICATION = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

const ORACLE_SOURCE = `const { total } = require("./impl.js")
const observed = total([1, 2, 3])
if (observed !== 6) {
\tconsole.error("expected 6, observed " + observed)
\tprocess.exit(1)
}
process.exit(0)
`
const IMPLEMENTATION = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

/** The three engineering-subject dimensions the ACT names. */
const DIMENSIONS = [
	{ name: "EXTENSION_IMPLEMENTATION_SOURCE", relativePath: "apps/vscode/src/extension.ts" },
	{ name: "WEBVIEW_IMPLEMENTATION_SOURCE", relativePath: "apps/vscode/webview-ui/src/view.ts" },
	{ name: "RELEVANT_PROTOBUF_SOURCE", relativePath: "proto/subject.proto" },
] as const

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

/** ONE disposable COMMITTED engineering subject carrying all three dimensions. */
function makeWorkspace(): string {
	const root = tempDir("dev02c03-applic-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02c03-applic@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02C03 APPLIC"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "impl.js"), IMPLEMENTATION)
	for (const dimension of DIMENSIONS) {
		const absolute = path.join(root, dimension.relativePath)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, `export const marker = "v1"\n`)
	}
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle, implementation and three subject dimensions"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

async function attach(sessionId: string, workspace: string): Promise<void> {
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Implement, settle and keep the subject applicable.",
		mode: "act",
		sessionsDir: tempDir("dev02c03-applic-sessions-"),
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligation: {
			itemId: OBLIGATION,
			title: "The implementation satisfies the authorized oracle",
			verificationCondition: CONDITION,
			executable: process.execPath,
			argv: ["oracle.js"],
			executionDeadlineMs: 30_000,
			relevantPaths: ["oracle.js", "impl.js", ...DIMENSIONS.map((dimension) => dimension.relativePath)],
			oracleRelativePath: "oracle.js",
		},
	})
	expect(bound).not.toBeNull()
	attached.add(sessionId)
}

function bindingFor(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	expect(binding).toBeDefined()
	return binding as NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>
}

function committedItem(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = bindingFor(sessionId).coordinator.model() as unknown as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

async function call(sessionId: string, input: Record<string, unknown>): Promise<Record<string, unknown>> {
	const tool = buildTaskWorkLedgerTool(bindingFor(sessionId), () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? (raw[0] as Record<string, unknown>) : (raw as Record<string, unknown>)
}

async function commitDependent(sessionId: string): Promise<void> {
	const proposed = await bindingFor(sessionId).coordinator.proposeBreakdown("root", [
		{
			itemId: DEPENDENT,
			title: "The release rests on the implementation",
			dependencies: [OBLIGATION],
			verificationCondition: "the release rests on the implementation",
		},
	])
	expect(proposed.kind).toBe("committed")
}

/** Settle the host-provisioned obligation with ONE genuine executed PASS. */
async function settle(sessionId: string): Promise<void> {
	if (committedItem(sessionId, DEPENDENT) === undefined) await commitDependent(sessionId)
	expect((await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)).kind).toBe("committed")
	const outcome = await call(sessionId, {
		operation: "request_verification",
		itemId: OBLIGATION,
		expectedRevision: bindingFor(sessionId).coordinator.engineeringRevisionValue(),
	})
	expect(outcome.ok).toBe(true)
	expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
}

beforeEach(() => {
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env.CLINE_DIR = path.join(tempDir("dev02c03-applic-cline-"), ".cline")
	// Pinned ABSENT so neither the ambient shell nor a profile default can steer
	// the measurement.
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
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED_SANDBOX],
		["CLINEMM_TASK_WORK_LEDGER", SAVED_LEDGER],
		["CLINE_DIR", SAVED_CLINE_DIR],
		["CLINEMM_TWL_EXECUTABLE_QUALIFICATION", SAVED_QUALIFICATION],
	] as const) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

describe("DEV-02C-03 — committed individual obligation applicability", () => {
	for (const dimension of DIMENSIONS) {
		test(`${dimension.name}: advancing it withdraws current applicability and conserves the settlement`, async () => {
			const workspace = makeWorkspace()
			const sessionId = `dev02c03-applic-${dimension.name.toLowerCase()}`
			await attach(sessionId, workspace)
			await settle(sessionId)

			// The dependent never receives credit from the mere existence of a
			// settlement; only CURRENT applicability can release it.
			expect(committedItem(sessionId, DEPENDENT)?.state).not.toBe("verified")

			// Advance ONLY this engineering-subject dimension, on a COMMITTED subject.
			fs.writeFileSync(path.join(workspace, dimension.relativePath), `export const marker = "v2"\n`)
			gitIn(workspace, ["add", dimension.relativePath])
			gitIn(workspace, ["commit", "-qm", `advance ${dimension.name}`])

			await bindingFor(sessionId).coordinator.evaluateCompletion()

			// 1. HISTORICAL_SETTLEMENT_STATE — the settlement is conserved, never
			//    rewritten by the subject advancing.
			expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
			// 2. CURRENT_EVIDENCE_APPLICABILITY — the earlier evidence is NO LONGER
			//    applicable to the advanced subject.
			expect(String(committedItem(sessionId, OBLIGATION)?.qualificationApplicability)).toContain("not_applicable:")
			// 3. DEPENDENT_SELECTION_OUTCOME — the dependent gets no verification.
			expect(committedItem(sessionId, DEPENDENT)?.state).not.toBe("verified")
			// 4. PARENT_COMPLETION_EFFECT — no completion credit is manufactured.
			expect(committedItem(sessionId, "root")?.state).not.toBe("verified")

			console.log(
				`DEV02C03_APPLICABILITY ${JSON.stringify({
					DIMENSION: dimension.name,
					HISTORICAL_SETTLEMENT_STATE: committedItem(sessionId, OBLIGATION)?.state,
					CURRENT_EVIDENCE_APPLICABILITY: committedItem(sessionId, OBLIGATION)?.qualificationApplicability,
					DEPENDENT_SELECTION_OUTCOME: committedItem(sessionId, DEPENDENT)?.state,
					PARENT_COMPLETION_EFFECT: committedItem(sessionId, "root")?.state,
				})}`,
			)

			// A FRESH execution of the SAME authorized predicate is what restores
			// CURRENT applicable evidence for the advanced subject. The incumbent
			// admission refuses a bare re-selection of a withdrawn settlement, so
			// the recovery is driven through the incumbent request path.
			const reselect = await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)
			console.log(`DEV02C03_RECOVERY_RESELECT ${JSON.stringify(reselect)}`)
			const recovery = await call(sessionId, {
				operation: "request_verification",
				itemId: OBLIGATION,
				expectedRevision: bindingFor(sessionId).coordinator.engineeringRevisionValue(),
			})
			console.log(`DEV02C03_RECOVERY ${JSON.stringify(recovery).slice(0, 300)}`)
			expect(recovery.ok).toBe(true)
			expect(String(committedItem(sessionId, OBLIGATION)?.qualificationApplicability)).not.toContain("not_applicable:")
		}, 300_000)
	}
})
