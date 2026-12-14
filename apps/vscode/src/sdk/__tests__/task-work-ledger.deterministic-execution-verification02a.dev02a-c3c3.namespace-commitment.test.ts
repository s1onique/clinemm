/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W5) — AUTHORITATIVE NAMESPACE, GENUINE
 * COMMITMENT REFUSAL AND AUTHORITATIVE PERSISTED-STATE CONSERVATION.
 *
 *   I17  the ACTUAL production identity admission boundary for a suffix-shaped
 *        identity `<base>.o<16 lowercase hex>`: is it excluded, or admitted with
 *        EXACT record ownership despite the overlapping filename shape?
 *   I19  a REAL ledger persistence failure: the AUTHORITATIVE persisted state and
 *        the actual failure CLASSIFICATION are observed, not inferred from the
 *        disposal of a binding.
 *   I20  interruption AFTER a commitment is genuinely persisted: the committed item
 *        is observed in authoritative persisted state BEFORE restoration, then
 *        complete / subset / no-executable-input restoration is exercised.
 *   I18  the genuine kernel TRANSITION refusal is retained as an explicit blocker
 *        (see the I18 block at the end); its blocker is reported, not fabricated.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real attach seam, real create-once
 * records, real TWL sidecar, real compiled Elm kernel.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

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

const RECORD_SUFFIX = ".executable-obligation-authorization.json"
const INTENT_SUFFIX = ".executable-obligation-set.json"
const SIDECAR_SUFFIX = ".work-ledger.json"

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
			// a fixture that already failed closed must not mask the assertion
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

const IMPL = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
const ORACLE_ONE = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n'
const ORACLE_TWO = 'const { total } = require("./impl.js")\nprocess.exit(total([2, 3]) === 5 ? 0 : 1)\n'

function makeWorkspace(): string {
	const root = tempDir("dev02a-c3c3-ns-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3c3@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3-C3"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_ONE)
	fs.writeFileSync(path.join(root, "oracle-two.js"), ORACLE_TWO)
	fs.writeFileSync(path.join(root, "impl.js"), IMPL)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: two authorized oracles + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function specFor(itemId: string) {
	const oracle = itemId.includes("two") ? "oracle-two.js" : "oracle-one.js"
	return {
		itemId,
		title: `The implementation satisfies ${itemId}`,
		verificationCondition: `the authorized oracle for ${itemId} passes on the committed implementation`,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		executionDeadlineMs: 30_000,
		relevantPaths: [oracle, "impl.js"],
		oracleRelativePath: oracle,
	}
}

const INCUMBENT_REFUSAL_CLASSIFICATIONS: readonly string[] = [
	"could not be committed",
	"could not be recorded durably",
	"could not be admitted",
	"refusing to admit session",
	"refusing to execute session",
]

async function settleAttach(options: {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly items: readonly string[]
	readonly beforeObligationCommit?: (position: { itemId: string; index: number }) => void
}): Promise<{ admitted: boolean; detail?: string }> {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c3-nscline-"), ".cline")
	try {
		const bound = await attachTaskWorkLedgerForStartedSession({
			sessionId: options.sessionId,
			objective: "Carry out the authorized engineering obligations and report what was observed.",
			mode: "act",
			sessionsDir: options.sessionsDir,
			workspaceRoots: [options.workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			executableObligations: options.items.map(specFor),
			...(options.beforeObligationCommit === undefined ? {} : { beforeObligationCommit: options.beforeObligationCommit }),
		} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
		if (bound !== null) attachedSessions.add(options.sessionId)
		return { admitted: bound !== null }
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		if (!INCUMBENT_REFUSAL_CLASSIFICATIONS.some((needle) => detail.includes(needle))) {
			throw new Error(`UNCLASSIFIED exception is not an authority refusal: ${detail}`)
		}
		return { admitted: false, detail }
	}
}

function release(sessionId: string): void {
	try {
		disposeTaskWorkLedgerBinding(sessionId)
	} catch {
		// already gone
	}
	attachedSessions.delete(sessionId)
}

function records(sessionsDir: string): string[] {
	if (!fs.existsSync(sessionsDir)) return []
	return fs
		.readdirSync(sessionsDir)
		.filter((name) => name.endsWith(RECORD_SUFFIX))
		.sort()
}

function persistedItemIds(sessionsDir: string): string[] {
	const ids: string[] = []
	for (const name of records(sessionsDir)) {
		try {
			const parsed = JSON.parse(fs.readFileSync(path.join(sessionsDir, name), "utf8")) as { itemId?: unknown }
			if (typeof parsed.itemId === "string") ids.push(parsed.itemId)
		} catch {
			ids.push(`<invalid:${name}>`)
		}
	}
	return ids.sort()
}

function intentPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}${INTENT_SUFFIX}`)
}

function durableIntent(sessionsDir: string, sessionId: string): string[] | undefined {
	const file = intentPath(sessionsDir, sessionId)
	if (!fs.existsSync(file)) return undefined
	const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { obligations?: { itemId?: string }[] }
	return (parsed.obligations ?? []).map((entry) => entry.itemId ?? "<missing>").sort()
}

/** THE AUTHORITATIVE PERSISTED LEDGER STATE, read from the durable sidecar. */
function persistedLedgerItems(
	sessionsDir: string,
	sessionId: string,
): { itemId: string; assuranceRequirement?: string }[] | "absent" {
	const file = path.join(sessionsDir, `${sessionId}${SIDECAR_SUFFIX}`)
	if (!fs.existsSync(file)) return "absent"
	const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
		items?: { itemId?: string; assuranceRequirement?: string }[]
	}
	return (parsed.items ?? []).map((item) => ({
		itemId: item.itemId ?? "<missing>",
		assuranceRequirement: item.assuranceRequirement,
	}))
}

describe("I17 — the ACTUAL production identity boundary for a suffix-shaped identity", () => {
	test("I17: `<base>.o<16hex>` keeps EXACT record ownership at the real boundary", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3-i17-")
		const base = "dev02a-c3c3-i17"
		// A SUFFIX-SHAPED identity: 16 LOWERCASE HEXADECIMAL characters after ".o".
		const suffixSession = `${base}.o0123456789abcdef`
		const BASE_OBLIGATION = "c3c3-i17-base-one"
		const FOREIGN_OBLIGATION = "c3c3-i17-foreign-two"

		const seededBase = await settleAttach({ sessionId: base, workspace, sessionsDir, items: [BASE_OBLIGATION] })
		console.log("[I17] base activation:", JSON.stringify(seededBase))
		expect(seededBase.admitted).toBe(true)
		release(base)

		// Is the suffix-shaped identity ADMITTED by the actual boundary, or excluded?
		const foreign = await settleAttach({
			sessionId: suffixSession,
			workspace,
			sessionsDir,
			items: [FOREIGN_OBLIGATION],
		})
		console.log("[I17] suffix-shaped activation:", JSON.stringify(foreign))
		release(suffixSession)

		// The two identities own DISTINCT files despite the overlapping name shape.
		expect(intentPath(sessionsDir, base)).not.toBe(intentPath(sessionsDir, suffixSession))
		expect(durableIntent(sessionsDir, base)).toEqual([BASE_OBLIGATION])
		if (foreign.admitted) {
			// ADMITTED: exact ownership must still hold — neither session may adopt the
			// other's authority.
			expect(durableIntent(sessionsDir, suffixSession)).toEqual([FOREIGN_OBLIGATION])
		} else {
			// EXCLUDED: the exclusion must be authoritative, leaving no suffix-session
			// authority behind.
			expect(durableIntent(sessionsDir, suffixSession)).toBeUndefined()
		}

		// The BASE restoration must not owe the suffix session's obligation.
		const restoredBase = await settleAttach({ sessionId: base, workspace, sessionsDir, items: [BASE_OBLIGATION] })
		console.log("[I17] base restoration under a neighbouring suffix identity:", JSON.stringify(restoredBase))
		expect(restoredBase.admitted).toBe(true)
		expect(persistedItemIds(sessionsDir).includes(BASE_OBLIGATION)).toBe(true)
	}, 240_000)
})

describe("I19 — the AUTHORITATIVE persisted state and failure classification", () => {
	test("I19: a REAL persistence failure is classified and the persisted authority is observed", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3-i19-")
		const sessionId = "dev02a-c3c3-i19"
		const O1 = "c3c3-i19-one"
		const O2 = "c3c3-i19-two"
		let interrupted: { admitted: boolean; detail?: string }
		try {
			interrupted = await settleAttach({
				sessionId,
				workspace,
				sessionsDir,
				items: [O1, O2],
				beforeObligationCommit: (position) => {
					// O1's authorization record is durable; the ledger commitment now fails
					// at the REAL persistence boundary (the sidecar lives in this directory).
					if (position.index === 0) fs.chmodSync(sessionsDir, 0o555)
				},
			})
		} finally {
			fs.chmodSync(sessionsDir, 0o755)
		}
		console.log("[I19] activation under a real persistence failure:", JSON.stringify(interrupted))
		expect(interrupted.admitted).toBe(false)
		// The CLASSIFICATION is the incumbent commitment-failure classification.
		expect(interrupted.detail).toContain("could not be committed")
		release(sessionId)
		// The AUTHORITATIVE persisted state, read from disk — never inferred from the
		// disposal of the binding.
		console.log(
			"[I19] authoritative persisted state:",
			JSON.stringify({
				intent: durableIntent(sessionsDir, sessionId),
				records: persistedItemIds(sessionsDir),
				ledger: persistedLedgerItems(sessionsDir, sessionId),
			}),
		)
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2].sort())
		expect(persistedItemIds(sessionsDir)).toEqual([O1])
		// The failed commitment cannot authorise a weaker contract on restoration.
		const weakened = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[I19] subset restoration:", JSON.stringify(weakened))
		expect(weakened.admitted).toBe(false)
	}, 240_000)
})

describe("I20 — recovery after a genuinely PERSISTED commitment", () => {
	test("I20: the committed item is observed in persisted state, then all restorations are classified", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3-i20-")
		const sessionId = "dev02a-c3c3-i20"
		const O1 = "c3c3-i20-one"
		const O2 = "c3c3-i20-two"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationCommit: (position) => {
				// O1's record AND O1's ledger commitment are both persisted; the
				// interruption lands before O2's record exists.
				if (position.index === 1) throw new Error("fixture: interrupted after O1 ledger state persisted")
			},
		})
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		// OBSERVE the committed item in AUTHORITATIVE PERSISTED STATE before restoring.
		const ledger = persistedLedgerItems(sessionsDir, sessionId)
		console.log("[I20] authoritative persisted ledger:", JSON.stringify(ledger))
		expect(ledger).not.toBe("absent")
		const committedItems = ledger as { itemId: string; assuranceRequirement?: string }[]
		const committed = committedItems.find((item) => item.itemId === O1)
		expect(committed).toBeDefined()
		// The host commits a mandatory executable obligation with this assurance class.
		console.log("[I20] committed O1 assurance:", JSON.stringify(committed?.assuranceRequirement))
		// (i) subset restoration is refused.
		const subset = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[I20] subset restoration:", JSON.stringify(subset))
		expect(subset.admitted).toBe(false)
		// (ii) restoration WITHOUT executable input is refused.
		const none = await settleAttach({ sessionId, workspace, sessionsDir, items: [] })
		console.log("[I20] no-executable-input restoration:", JSON.stringify(none))
		expect(none.admitted).toBe(false)
		// (iii) complete restoration is admitted, and is IDEMPOTENT.
		const complete = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[I20] complete restoration:", JSON.stringify(complete))
		expect(complete.admitted).toBe(true)
		const countAfterFirst = (persistedLedgerItems(sessionsDir, sessionId) as { itemId: string }[]).filter(
			(item) => item.itemId === O1 || item.itemId === O2,
		)
		release(sessionId)
		const again = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[I20] repeated complete restoration:", JSON.stringify(again))
		expect(again.admitted).toBe(true)
		const countAfterSecond = (persistedLedgerItems(sessionsDir, sessionId) as { itemId: string }[]).filter(
			(item) => item.itemId === O1 || item.itemId === O2,
		)
		// IDEMPOTENT: no duplicated obligation, no widened authority.
		expect(countAfterSecond).toEqual(countAfterFirst)
		expect(countAfterSecond).toHaveLength(2)
	}, 300_000)
})

/**
 * I18 — GENUINE KERNEL TRANSITION REFUSAL: RETAINED BLOCKER (never fabricated).
 *
 * The requested condition is a coordinator/kernel TRANSITION that returns a genuine
 * CLASSIFIED REFUSAL after a successful durable authorization, with the complete
 * mandatory contract conserved on restoration. The ACT explicitly forbids
 * substituting a precommit callback exception, an authorization-record write
 * failure, a ledger persistence failure (that is I19), or a malformed test-only
 * kernel response.
 *
 * The predecessor recorded this witness as NOT_EXECUTED (DAC-G10 PARTIAL) because no
 * authorized public seam was found that produces such a refusal. This ACT did not
 * locate one either, and none is manufactured here: the two seams this file already
 * uses (`beforeObligationCommit` and the publication fault hook) are exactly the
 * substitutions the ACT forbids. D12 therefore remains a bounded, honestly reported
 * gap and NO pass is claimed for it.
 */
