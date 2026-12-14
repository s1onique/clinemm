/**
 * ACT-CLINEMM-DEV-02A-C3 (DEV-02A-C3, W1.1) — THE EXECUTABLE PRODUCER
 * REACHABILITY DISCRIMINATOR.
 *
 * THE QUESTION THIS SUITE DECIDES, BY BEHAVIOUR
 * ---------------------------------------------
 * C2 reported `PRODUCER_AUTHORITY_NOT_PROVISIONED`, but its observer read an
 * unchecked presumed coordinator property (`coordinator.executableVerification`)
 * from outside the type system. The ABSENCE OF A PROPERTY IS NOT THE ABSENCE OF
 * AUTHORITY: a composition, an accessor or a different dispatch shape can carry
 * the same production route without exposing that name.
 *
 * So this file does not inspect a property. It builds ONE real host-authorized
 * executable obligation through the incumbent product attach seam, then invokes
 * the ACTUAL production-facing verification operation — `coordinator.verifyItem`
 * — and reads what the production seam did:
 *
 *   committed assurance -> committed condition -> producer selection ->
 *   producer dispatch -> real command execution -> predicate outcome ->
 *   receipt issuance -> receipt consumption -> Elm settlement
 *
 * The observed facts select exactly one diagnostic class:
 *
 *   H1_PRODUCER_AUTHORITY_ABSENT
 *   H2_OBSERVER_INCORRECT
 *   H3_AUTHORITY_PRESENT_BUT_PREDICATE_UNRESOLVABLE
 *   H4_PREDICATE_RESOLVED_BUT_DISPATCH_UNREACHABLE
 *   H5_EXECUTION_SUCCEEDS_BUT_SETTLEMENT_UNREACHABLE
 *   H6_COMPLETE_EXECUTABLE_JOURNEY
 *
 * These are DIAGNOSTIC CLASSIFICATIONS for this ACT, never new production state
 * names, and nothing here writes production state.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — real
 * `attachTaskWorkLedgerForStartedSession`, real incumbent admission, real
 * create-once durable authorization records on a real sessions directory, real
 * `CommandJobManager`, real compiled Elm kernel, real git fixture with a real
 * trusted oracle file.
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

const O1 = "c3-reach-obligation"
const CONDITION_ONE = "the authorized oracle one passes on the committed implementation"
const ORACLE_ONE = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n'
const IMPLEMENTATION = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attachedSessions = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
	delete process.env[MANDATE_SWITCH]
})

afterEach(() => {
	for (const sessionId of attachedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attachedSessions.clear()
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

/** A committed working copy carrying the trusted oracle and the implementation. */
function makeWorkspace(): string {
	const root = tempDir("dev02a-c3-w1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_ONE)
	fs.writeFileSync(path.join(root, "impl.js"), IMPLEMENTATION)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** A HOST-authorized spec for one obligation, carrying ITS OWN trusted oracle. */
function spec(itemId: string, overrides: Record<string, unknown> = {}) {
	return {
		itemId,
		title: `The implementation satisfies ${itemId}`,
		verificationCondition: CONDITION_ONE,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle-one.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle-one.js", "impl.js"],
		oracleRelativePath: "oracle-one.js",
		...overrides,
	}
}

async function attach(sessionId: string, workspace: string, sessionsDir: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Carry out the authorized engineering obligations and report what was observed.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligations: [spec(O1)],
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(sessionId)
	return bound
}

interface CommittedItem {
	readonly itemId?: string
	readonly state?: string
	readonly assuranceRequirement?: string
	readonly assurance?: string
	readonly verificationCondition?: string
	readonly receipts?: readonly { readonly receiptId?: string; readonly source?: string; readonly verdict?: string }[]
}

function committedItems(sessionId: string): CommittedItem[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) return []
	const model = binding.coordinator.model() as unknown as { items?: CommittedItem[] }
	return Array.isArray(model.items) ? model.items : []
}

function committedItem(sessionId: string, itemId: string): CommittedItem | undefined {
	return committedItems(sessionId).find((item) => item.itemId === itemId)
}

describe("W1.1b — where the declared executable class is lost", () => {
	test("a direct proposeBreakdown carrying the host class persists it", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3-w1-probe"
		const sessionsDir = tempDir("dev02a-c3-w1-probe-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()
		const binding = getTaskWorkLedgerBinding(sessionId)
		expect(binding).toBeDefined()
		const coordinator = binding?.coordinator
		expect(coordinator).toBeDefined()
		if (coordinator === undefined) return

		const direct = await coordinator.proposeBreakdown("root", [
			{
				itemId: "probe-direct",
				title: "The implementation satisfies probe-direct",
				verificationCondition: CONDITION_ONE,
				assuranceRequirement: "executable_verification",
			} as never,
		])
		const probe = committedItem(sessionId, "probe-direct")
		console.log(
			"[W1.1b] direct proposeBreakdown:",
			JSON.stringify({ kind: direct.kind, violation: (direct as { violation?: string }).violation }),
			"persisted assurance:",
			probe?.assuranceRequirement,
		)
		// The kernel accepts the host's declared class under a task that requires
		// executable qualification, so the class must SURVIVE the transition.
		expect(probe?.assuranceRequirement).toBe("executable_verification")
	}, 180_000)

	test("the pure wire derivation preserves the host-declared class", async () => {
		// Nothing here is production state: these are the two PURE functions the
		// coordinator applies to a proposed spec before the kernel sees it. If the
		// class survives them, the loss is elsewhere; if it does not, the loss is
		// exactly here.
		const { deriveEffectiveAssurance } = await import("../task-work-ledger/host-verification")
		const { specToWire } = await import("../task-work-ledger/contracts")
		const derived = deriveEffectiveAssurance(
			{ itemId: "probe-pure", verificationCondition: CONDITION_ONE },
			"host_verification_only",
			"executable_verification" as never,
		)
		const wire = specToWire({
			itemId: "probe-pure",
			title: "t",
			verificationCondition: CONDITION_ONE,
			assuranceRequirement: "executable_verification",
		} as never)
		console.log("[W1.1b] pure:", JSON.stringify({ derived, wireAssurance: wire.assuranceRequirement }))
		expect(derived).toBe("executable_verification")
		expect(wire.assuranceRequirement).toBe("executable_verification")
	}, 180_000)
})

describe("W1.1 — executable producer reachability discriminator", () => {
	test("the actual model-facing verification operation on a host-authorized executable obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3-w1-discriminator"
		const sessionsDir = tempDir("dev02a-c3-w1-sessions-")

		const bound = await attach(sessionId, workspace, sessionsDir)
		expect(bound).not.toBeNull()

		// 1. COMMITTED ASSURANCE AND CONDITION — the contract the kernel persisted.
		const committed = committedItem(sessionId, O1)
		expect(committed).toBeDefined()
		const model = (getTaskWorkLedgerBinding(sessionId)?.coordinator.model() ?? {}) as unknown as Record<string, unknown>
		console.log(
			"[W1.1] committed:",
			JSON.stringify({
				qualificationRequirement: model.qualificationRequirement,
				assuranceRequirement: committed?.assuranceRequirement,
				assurance: committed?.assurance,
				state: committed?.state,
				verificationCondition: committed?.verificationCondition,
			}),
		)
		// The RAW durable bytes the kernel's own snapshot store wrote: this is the
		// authoritative persisted state, not an in-memory projection of it.
		for (const name of fs.readdirSync(sessionsDir)) {
			if (!name.endsWith(".json")) continue
			const raw = fs.readFileSync(path.join(sessionsDir, name), "utf8")
			const marker = raw.includes(`"${O1}"`) ? "carries-obligation" : "-"
			console.log("[W1.1] sidecar:", name, raw.length, "bytes", marker)
			if (marker === "carries-obligation") {
				const match = raw.match(new RegExp(`\\{[^{}]*"${O1}"[^{}]*\\}`))
				console.log("[W1.1] persisted item bytes:", match?.[0]?.slice(0, 400))
			}
		}
		// The obligation must be genuinely outstanding, not already settled.
		expect(committed?.state).not.toBe("verified")

		const binding = getTaskWorkLedgerBinding(sessionId)
		expect(binding).toBeDefined()
		const coordinator = (binding as { coordinator: unknown }).coordinator as {
			verifyItem(itemId: string): Promise<{ kind?: string; violation?: string }>
		}

		// 2. THE ACTUAL PRODUCTION-FACING OPERATION. The model supplies only the
		//    item id; the manager, working copy, authorized check, receipt and
		//    settlement all belong to the host.
		const outcome = await coordinator.verifyItem(O1)
		const settled = committedItem(sessionId, O1)
		const receipts = Array.isArray(settled?.receipts) ? (settled?.receipts ?? []) : []
		console.log(
			"[W1.1] verifyItem outcome:",
			JSON.stringify({
				kind: outcome.kind,
				violation: outcome.violation,
				state: settled?.state,
				receipts: receipts.map((receipt) => ({
					receiptId: receipt.receiptId,
					source: receipt.source,
					verdict: receipt.verdict,
				})),
			}),
		)

		// 3. THE REQUIRED POSITIVE RESULT: one genuine executable settlement.
		expect({ kind: outcome.kind, violation: outcome.violation }).toEqual({ kind: "committed", violation: undefined })
		expect(settled?.state).toBe("verified")
		expect(receipts.length).toBeGreaterThan(0)
		expect(receipts.some((receipt) => receipt.source === "executed_check" && receipt.verdict === "verified")).toBe(true)
	}, 180_000)
})
