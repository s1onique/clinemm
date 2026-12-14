/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W4) — BOUNDED D12 REACHABILITY
 * ADJUDICATION.
 *
 * D12 asks: is a GENUINE CLASSIFIED KERNEL COMMITMENT REFUSAL reachable AFTER a
 * successful durable authorization, under valid incumbent attach preconditions?
 *
 * The commitment transition the attach seam invokes is
 * `coordinator.proposeBreakdown("root", [spec])` -> kernel
 * `breakdown "propose_breakdown"`. Its refusal conditions are, in order:
 *
 *   UninitializedLedger | TerminalLedgerFrozen      (requireActive)
 *   StaleRevision                                   (requireRevision)
 *   BreakdownTooLarge                               (fanout)
 *   UnknownItem parentItemId                        (parent lookup)
 *   ImplicitScopeExpansion                          (parent disposed)
 *   DuplicateItemId | SelfDependency | UnknownItem(dep) | CyclicDependency |
 *   AssuranceRequirementNotAdmissible               (validateSpecs)
 *
 * The host pre-excludes several BY CONSTRUCTION (it skips an obligation the
 * durable model already carries, it supplies no dependencies, and the
 * coordinator passes `expectRevision = this.committed.revision`). This witness
 * does NOT fabricate a kernel response: it drives the REAL attach seam and
 * records whatever classified refusal actually occurs.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	readProductExecutableObligationAuthorizationState,
	readProductExecutableObligationSetIntentState,
} from "../task-work-ledger/product-executable-obligation-selection"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const SESSION = "c3c3c1-d12"
const O1 = "c3c3c1-d12-one"
const OBJECTIVE = "Carry out the authorized engineering obligations and report what was observed."

const tempRoots: string[] = []
const managers: CommandJobManager[] = []

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
})

afterEach(() => {
	while (managers.length > 0) managers.pop()?.dispose()
	try {
		disposeTaskWorkLedgerBinding(SESSION)
	} catch {
		// not bound
	}
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED.ledger],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
		[ADMISSION_SWITCH, SAVED.admission],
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

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function recordScope(sessionId: string, itemId: string): string {
	return `${sessionId}.o${createHash("sha256").update(itemId).digest("hex").slice(0, 16)}`
}

interface ActivateInput {
	readonly sessionId: string
	readonly objective: string
	readonly mode: "act"
	readonly sessionsDir: string
	readonly workspaceRoots: readonly string[]
	readonly qualificationExecutor: CommandJobManager
	readonly taskQualificationRequirement?: string
	readonly executableObligation?: Record<string, unknown>
}

async function activate(input: ActivateInput): Promise<{ outcome: "admitted" | "refused"; detail: string }> {
	try {
		const bound = await attachTaskWorkLedgerForStartedSession(
			input as unknown as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0],
		)
		if (bound === null) return { outcome: "refused", detail: "attach returned no binding" }
		const model = bound.coordinator.model() as unknown as Record<string, unknown>
		const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
		return {
			outcome: "admitted",
			detail: `revision=${String(model.revision)} qualificationRequirement=${String(model.qualificationRequirement)} items=${JSON.stringify(items.map((item) => item.itemId))}`,
		}
	} catch (error) {
		return { outcome: "refused", detail: error instanceof Error ? error.message : String(error) }
	}
}

function workspaceFixture(): { workspace: string; spec: Record<string, unknown> } {
	const workspace = tempDir("dev02a-c3c3c1-d12-workspace-")
	execFileSync("git", ["init", "-q"], { cwd: workspace })
	execFileSync("git", ["config", "user.email", "c3c3c1@example.invalid"], { cwd: workspace })
	execFileSync("git", ["config", "user.name", "C3C3C1"], { cwd: workspace })
	execFileSync("git", ["config", "commit.gpgsign", "false"], { cwd: workspace })
	fs.writeFileSync(path.join(workspace, "impl.js"), "exports.total = (v) => v.reduce((a, b) => a + b, 0)\n")
	fs.writeFileSync(
		path.join(workspace, "oracle.js"),
		'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n',
	)
	execFileSync("git", ["add", "-A"], { cwd: workspace })
	execFileSync("git", ["commit", "-qm", "fixture"], { cwd: workspace })
	const spec = {
		itemId: O1,
		title: `The implementation satisfies ${O1}`,
		verificationCondition: `the authorized oracle for ${O1} passes on the committed implementation`,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle.js", "impl.js"],
		oracleRelativePath: "oracle.js",
	}
	expect(admitProductExecutableObligation({ spec, workspaceRoot: workspace })).not.toBeNull()
	return { workspace, spec }
}

describe("D12 — reachability of a classified kernel commitment refusal", () => {
	test("D12: a legacy-requirement ledger re-attached with an executable requirement reaches the kernel's OWN commitment refusal AFTER the durable authorization exists", async () => {
		const sessionsDir = tempDir("dev02a-c3c3c1-d12-sessions-")
		const { workspace, spec } = workspaceFixture()

		// (1) VALID INCUMBENT ATTACH PRECONDITIONS, step 1: a lawful ledger with NO
		// executable requirement is initialized (the legacy shape). This is the
		// persisted authority the kernel will judge the later transition against.
		const first = await activate({
			sessionId: SESSION,
			objective: OBJECTIVE,
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
		})
		console.log(`[D12] step1 legacy attach=${JSON.stringify(first)}`)
		expect(first.outcome).toBe("admitted")
		disposeTaskWorkLedgerBinding(SESSION)

		// (2) Step 2: the SAME session is re-activated with the host's executable
		// requirement and an authorized obligation. The host admits the obligation
		// and publishes the durable authorization BEFORE the commitment attempt.
		const second = await activate({
			sessionId: SESSION,
			objective: OBJECTIVE,
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			executableObligation: spec,
		})
		console.log(`[D12] step2 required attach=${JSON.stringify(second)}`)
		// THE ADJUDICATION, ASSERTED: the activation is refused by the KERNEL'S
		// OWN classified commitment refusal — not by a callback exception, not by
		// a persistence failure, not by a fabricated response.
		expect(second.outcome).toBe("refused")
		expect(second.detail).toContain("assurance_requirement_not_admissible")

		// (3) THE OBSERVATION THAT DECIDES REACHABILITY: does the durable
		// authorization for O1 exist even when the activation was refused?
		// The SINGULAR ingress names its record by the SESSION identity (the
		// incumbent name), and it does not write a complete-intent set record;
		// the PLURAL ingress names it by the obligation scope. BOTH are read here
		// so the probe cannot mistake "read the wrong name" for "not recorded".
		const record = readProductExecutableObligationAuthorizationState(sessionsDir, SESSION)
		const scopedRecord = readProductExecutableObligationAuthorizationState(sessionsDir, recordScope(SESSION, O1))
		const intent = readProductExecutableObligationSetIntentState(sessionsDir, SESSION)
		const listing = fs.readdirSync(sessionsDir).sort()
		console.log(
			`[D12] SINGULAR_RECORD=${JSON.stringify(record.kind)} SCOPED_RECORD=${JSON.stringify(scopedRecord.kind)} INTENT_KIND=${intent.kind} FILES=${JSON.stringify(listing)}`,
		)

		// (4) COMPLETE-INTENT CONSERVATION THROUGH RESTORATION: a restoration that
		// does NOT cover the durably authorized obligation must be refused, so the
		// state a refusal leaves behind cannot be weakened by a silent subset.
		const third = await activate({
			sessionId: SESSION,
			objective: OBJECTIVE,
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		const intentAfter = readProductExecutableObligationSetIntentState(sessionsDir, SESSION)
		console.log(`[D12] step3 subset restoration=${JSON.stringify(third)} INTENT_AFTER=${JSON.stringify(intentAfter.kind)}`)
		expect(third.outcome).toBe("refused")
	}, 300_000)

	test("D12-P: the SAME kernel refusal through the PLURAL ingress leaves the COMPLETE intent durable, and a covering-subset restoration is refused", async () => {
		const sessionsDir = tempDir("dev02a-c3c3c1-d12p-sessions-")
		const { workspace } = workspaceFixture()
		const O2 = "c3c3c1-d12-two"
		const specFor = (itemId: string) => ({
			itemId,
			title: `The implementation satisfies ${itemId}`,
			verificationCondition: `the authorized oracle for ${itemId} passes on the committed implementation`,
			executable: resolveBunExecutable() ?? process.execPath,
			argv: ["oracle.js"],
			executionDeadlineMs: 30_000,
			relevantPaths: ["oracle.js", "impl.js"],
			oracleRelativePath: "oracle.js",
		})

		// (1) The legacy ledger: requirement `none`, no obligation.
		const first = await activate({
			sessionId: SESSION,
			objective: OBJECTIVE,
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
		})
		console.log(`[D12-P] step1=${JSON.stringify(first)}`)
		expect(first.outcome).toBe("admitted")
		disposeTaskWorkLedgerBinding(SESSION)

		// (2) The host demands TWO executable obligations. The complete intent is
		// published BEFORE any per-obligation record, and the first commitment is
		// refused by the kernel's own classified transition refusal.
		let second: { outcome: "admitted" | "refused"; detail: string }
		try {
			const bound = await attachTaskWorkLedgerForStartedSession({
				sessionId: SESSION,
				objective: OBJECTIVE,
				mode: "act",
				sessionsDir,
				workspaceRoots: [workspace],
				qualificationExecutor: manager(),
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				executableObligations: [specFor(O1), specFor(O2)],
			} as unknown as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
			second = { outcome: bound === null ? "refused" : "admitted", detail: bound === null ? "no binding" : "binding" }
		} catch (error) {
			second = { outcome: "refused", detail: error instanceof Error ? error.message : String(error) }
		}
		const intent = readProductExecutableObligationSetIntentState(sessionsDir, SESSION)
		const files = fs.readdirSync(sessionsDir).sort()
		console.log(
			`[D12-P] step2=${JSON.stringify(second)} INTENT=${JSON.stringify(intent.kind)}${intent.kind === "recorded" ? `=${JSON.stringify(intent.intent.obligations.map((o) => o.itemId))}` : ""} FILES=${JSON.stringify(files)}`,
		)
		expect(second.outcome).toBe("refused")
		expect(second.detail).toContain("assurance_requirement_not_admissible")
		// THE COMPLETE INTENT SURVIVES THE REFUSAL: the refused activation cannot
		// contract the demanded set, because the intent is published first.
		expect(intent.kind).toBe("recorded")
		if (intent.kind === "recorded") {
			expect(intent.intent.obligations.map((obligation) => obligation.itemId).sort()).toEqual([O1, O2].sort())
		}

		// (3) A restoration covering only ONE of the two demanded obligations is
		// refused: the complete intent is the authority of record.
		let third: { outcome: "admitted" | "refused"; detail: string }
		try {
			const bound = await attachTaskWorkLedgerForStartedSession({
				sessionId: SESSION,
				objective: OBJECTIVE,
				mode: "act",
				sessionsDir,
				workspaceRoots: [workspace],
				qualificationExecutor: manager(),
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				executableObligations: [specFor(O1)],
			} as unknown as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
			third = { outcome: bound === null ? "refused" : "admitted", detail: bound === null ? "no binding" : "binding" }
		} catch (error) {
			third = { outcome: "refused", detail: error instanceof Error ? error.message : String(error) }
		}
		const intentAfter = readProductExecutableObligationSetIntentState(sessionsDir, SESSION)
		console.log(
			`[D12-P] step3 subset restoration=${JSON.stringify(third)} INTENT_AFTER=${JSON.stringify(intentAfter.kind)}${intentAfter.kind === "recorded" ? `=${JSON.stringify(intentAfter.intent.obligations.map((o) => o.itemId))}` : ""}`,
		)
		expect(third.outcome).toBe("refused")
		// The durable contract is neither weakened nor withdrawn by the refusal.
		expect(intentAfter.kind).toBe("recorded")
		if (intentAfter.kind === "recorded") {
			expect(intentAfter.intent.obligations.map((obligation) => obligation.itemId).sort()).toEqual([O1, O2].sort())
		}
	}, 300_000)
})
