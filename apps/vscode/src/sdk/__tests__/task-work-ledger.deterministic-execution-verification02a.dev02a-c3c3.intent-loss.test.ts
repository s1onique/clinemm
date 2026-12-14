/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W1) — COMPLETE-INTENT LOSS AND RESTORATION
 * PROVENANCE (F29).
 *
 * THE QUESTION
 * ------------
 * The predecessor conserves the intended set while the complete-intent record
 * survives, but it interprets a MISSING intent file as LEGACY ABSENCE. These
 * witnesses ask the decisive question: can the incumbent durable session metadata
 * distinguish a session that NEVER established complete intent from a session
 * whose complete intent was SUBSEQUENTLY LOST?
 *
 * FAMILIES
 *   I01  intent loss after PARTIAL admission (O1 committed, O2 never recorded).
 *   I02  intent loss after FULL commitment (both records survive).
 *   I03  COMBINED detectable loss (intent + O2's individual record gone).
 *   I04  corrupt / foreign / unusable intent must never be overwritten.
 *   I05  genuine legacy absence (characterized, not synthesized).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real attach seam, real create-once
 * records on a real sessions directory, real compiled Elm kernel.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import {
	readProductExecutableObligationSetIntentState,
	recordProductExecutableObligationSetIntent,
} from "../task-work-ledger/product-executable-obligation-selection"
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

const O1 = "c3c3-loss-obligation-one"
const O2 = "c3c3-loss-obligation-two"
const RECORD_SUFFIX = ".executable-obligation-authorization.json"
const INTENT_SUFFIX = ".executable-obligation-set.json"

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
	const root = tempDir("dev02a-c3c3-loss-")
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
	const oracle = itemId === O2 ? "oracle-two.js" : "oracle-one.js"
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

interface AttachOptions {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly items: readonly string[]
	readonly requirement?: string
	readonly beforeObligationRecord?: (position: { itemId: string; index: number }) => void
}

const INCUMBENT_REFUSAL_CLASSIFICATIONS: readonly string[] = [
	"could not be committed",
	"could not be recorded durably",
	"could not be admitted",
	"refusing to admit session",
	"refusing to execute session",
]

async function settleAttach(options: AttachOptions): Promise<{ admitted: boolean; detail?: string }> {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c3-cline-"), ".cline")
	try {
		const bound = await attachTaskWorkLedgerForStartedSession({
			sessionId: options.sessionId,
			objective: "Carry out the authorized engineering obligations and report what was observed.",
			mode: "act",
			sessionsDir: options.sessionsDir,
			workspaceRoots: [options.workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: options.requirement ?? TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			executableObligations: options.items.map(specFor),
			...(options.beforeObligationRecord === undefined ? {} : { beforeObligationRecord: options.beforeObligationRecord }),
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

/**
 * A weakened ACTIVATION is what must never be admitted: an activation that
 * proceeds while the durable ledger still carries mandatory executable
 * obligations for which it authorized no predicate.
 */
function expectNotWeakened(
	outcome: { admitted: boolean },
	sessionId: string,
	owed: readonly string[],
	authorized: readonly string[],
): void {
	if (!outcome.admitted) return
	const binding = getTaskWorkLedgerBinding(sessionId)
	const model = binding?.coordinator.model() as unknown as { items?: { itemId?: string }[] } | undefined
	const ids = (model?.items ?? []).map((item) => item.itemId)
	// WEAKENED = a mandatory obligation the durable ledger STILL OWES for which this
	// activation authorized NO executable predicate. An owed obligation that IS
	// covered is not a weakening: it stays mandatory AND remains producible.
	const covered = new Set(authorized)
	const unproducible = owed.filter((itemId) => ids.includes(itemId) && !covered.has(itemId))
	if (unproducible.length > 0) {
		throw new Error(
			`WEAKENED ACTIVATION: session admitted with no authorized predicate for ${unproducible.join(", ")} while its durable ledger still owes them`,
		)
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

function recordFor(sessionsDir: string, itemId: string): string | undefined {
	for (const name of records(sessionsDir)) {
		try {
			const parsed = JSON.parse(fs.readFileSync(path.join(sessionsDir, name), "utf8")) as { itemId?: unknown }
			if (parsed.itemId === itemId) return name
		} catch {
			// not a readable per-obligation record
		}
	}
	return undefined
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

async function seed(sessionId: string, workspace: string, sessionsDir: string, items: readonly string[]) {
	const outcome = await settleAttach({ sessionId, workspace, sessionsDir, items })
	expect(outcome).toMatchObject({ admitted: true })
	release(sessionId)
	expect(records(sessionsDir).length).toBeGreaterThan(0)
}

describe("I01 — intent loss after PARTIAL admission", () => {
	test("I01: deleting the complete intent after a partial admission must not authorize a weakened session", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3-i01-")
		const sessionId = "dev02a-c3c3-i01"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationRecord: (position) => {
				if (position.index === 1) throw new Error("fixture: interrupted before the O2 record")
			},
		})
		console.log("[I01] interrupted activation:", JSON.stringify(interrupted))
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		// The surviving authoritative persistence state, exactly.
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2].sort())
		expect(recordFor(sessionsDir, O1)).toBeDefined()
		expect(recordFor(sessionsDir, O2)).toBeUndefined()
		// Delete ONLY the complete-intent record.
		fs.rmSync(intentPath(sessionsDir, sessionId))
		console.log(
			"[I01] surviving durable authority:",
			JSON.stringify({ intent: durableIntent(sessionsDir, sessionId), persisted: persistedItemIds(sessionsDir) }),
		)
		expect(durableIntent(sessionsDir, sessionId)).toBeUndefined()
		expect(persistedItemIds(sessionsDir)).toEqual([O1])
		// (i) O1 only, (ii) neither: neither may authorize a DETECTABLY weakened session.
		const onlyOne = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[I01] O1-only restoration:", JSON.stringify(onlyOne))
		expectNotWeakened(onlyOne, sessionId, [O1, O2], [O1])
		// An ADMITTED restore leaves a live binding; a later restore must be evaluated
		// FRESH, so the binding is disposed before the next attempt.
		release(sessionId)
		// DIAGNOSTIC: the durable LEDGER state the restoration actually reads.
		const sidecar = path.join(sessionsDir, `${sessionId}.work-ledger.json`)
		console.log(
			"[I01] durable ledger sidecar:",
			fs.existsSync(sidecar) ? fs.readFileSync(sidecar, "utf8").slice(0, 900) : "<absent>",
		)
		console.log("[I01] init marker:", fs.existsSync(path.join(sessionsDir, `${sessionId}.work-ledger.init.json`)))
		const neither = await settleAttach({ sessionId, workspace, sessionsDir, items: [] })
		console.log("[I01] neither-authorization restoration:", JSON.stringify(neither))
		expectNotWeakened(neither, sessionId, [O1, O2], [])
		// (iii) the complete original authorization must recover.
		const complete = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[I01] complete-set restoration:", JSON.stringify(complete))
		expect(complete.admitted).toBe(true)
	}, 240_000)
})

describe("I02 — intent loss after FULL commitment", () => {
	test("I02: deleted intent with both individual records intact follows the surviving authority", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3-i02-")
		const sessionId = "dev02a-c3c3-i02"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		fs.rmSync(intentPath(sessionsDir, sessionId))
		console.log("[I02] surviving durable authority:", JSON.stringify({ persisted: persistedItemIds(sessionsDir) }))
		expect(persistedItemIds(sessionsDir)).toEqual([O1, O2])
		// A SUBSET restore must be refused: the surviving records still demand both.
		const subset = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[I02] subset restoration:", JSON.stringify(subset))
		expectNotWeakened(subset, sessionId, [O1, O2], [O1])
		// The COMPLETE set is sufficient authority: the surviving records pin the same
		// oracle+predicate contract the intent pinned.
		const complete = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[I02] complete-set restoration:", JSON.stringify(complete))
		expect(complete.admitted).toBe(true)
	}, 240_000)
})

describe("I03 — combined detectable record loss", () => {
	test("I03: intent + O2's record deleted must not authorize O1-only activation", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3-i03-")
		const sessionId = "dev02a-c3c3-i03"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		// The authoritative committed ledger carries BOTH obligations; the binding is
		// released by `seed`, so the durable snapshot is the authority under test.
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
		fs.rmSync(intentPath(sessionsDir, sessionId))
		fs.rmSync(path.join(sessionsDir, recordFor(sessionsDir, O2) as string))
		console.log(
			"[I03] surviving durable authority:",
			JSON.stringify({ intent: durableIntent(sessionsDir, sessionId), persisted: persistedItemIds(sessionsDir) }),
		)
		expect(durableIntent(sessionsDir, sessionId)).toBeUndefined()
		expect(persistedItemIds(sessionsDir)).toEqual([O1])
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[I03] O1-only restoration under combined loss:", JSON.stringify(restored))
		expectNotWeakened(restored, sessionId, [O1, O2], [O1])
	}, 240_000)
})

describe("I04 — a corrupt, incomplete or foreign intent is never overwritten", () => {
	const variants: readonly { readonly name: string; readonly payload: string }[] = [
		{ name: "invalid JSON", payload: "{ not json" },
		{ name: "missing mandatory fields", payload: JSON.stringify({ sessionId: "dev02a-c3c3-i04" }) },
		{
			name: "incomplete contract digest",
			payload: JSON.stringify({
				sessionId: "dev02a-c3c3-i04",
				obligations: [{ itemId: O1, oracleDigest: "oracle-digest:one" }],
			}),
		},
		{
			name: "duplicate conflicting identities",
			payload: JSON.stringify({
				sessionId: "dev02a-c3c3-i04",
				obligations: [
					{ itemId: O1, oracleDigest: "a", contractDigest: "a" },
					{ itemId: O1, oracleDigest: "b", contractDigest: "b" },
				],
			}),
		},
		{
			name: "foreign session identity",
			payload: JSON.stringify({
				sessionId: "some-other-session",
				obligations: [{ itemId: O1, oracleDigest: "a", contractDigest: "a" }],
			}),
		},
	]

	for (const variant of variants) {
		test(`I04: ${variant.name} is refused as invalid and never treated as absence`, () => {
			const sessionsDir = tempDir("dev02a-c3c3-i04-")
			const sessionId = "dev02a-c3c3-i04"
			const file = intentPath(sessionsDir, sessionId)
			fs.writeFileSync(file, variant.payload)
			const state = readProductExecutableObligationSetIntentState(sessionsDir, sessionId)
			console.log(`[I04:${variant.name}] state=${JSON.stringify(state)}`)
			expect(state.kind).toBe("invalid")
			// An unusable EXISTING authority must not be overwritten as if it never
			// existed: the write is refused and the bytes are preserved.
			let thrown: unknown
			try {
				recordProductExecutableObligationSetIntent(sessionsDir, sessionId, {
					sessionId,
					obligations: [{ itemId: O1, oracleDigest: "x", contractDigest: "x" }],
				})
			} catch (error) {
				thrown = error
			}
			expect(thrown).toBeInstanceOf(Error)
			expect((thrown as Error).message).toContain("never replaced")
			expect(fs.readFileSync(file, "utf8")).toBe(variant.payload)
		})
	}
})

describe("I05 — genuine legacy absence (characterized)", () => {
	test("I05: a session that never carried an executable obligation keeps ordinary activation", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3-i05-")
		const sessionId = "dev02a-c3c3-i05"
		const outcome = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [],
			requirement: TWL_QUALIFICATION_NONE,
		})
		console.log("[I05] legacy no-obligation session:", JSON.stringify(outcome))
		expect(outcome.admitted).toBe(true)
		// No intent was ever required of a session that demanded no executable work.
		expect(durableIntent(sessionsDir, sessionId)).toBeUndefined()
		expect(persistedItemIds(sessionsDir)).toEqual([])
	}, 240_000)
})
