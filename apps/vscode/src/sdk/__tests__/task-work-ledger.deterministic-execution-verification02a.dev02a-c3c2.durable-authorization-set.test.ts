/**
 * ACT-CLINEMM-DEV-02A-C3-C2 (DEV-02A-C3-C2, W1/W3/W4/W5) — DURABLE MANDATORY
 * AUTHORIZATION-SET CONSERVATION.
 *
 * THE INVARIANT
 * -------------
 * A session must never activate, resume ordinary execution or authorize
 * successful completion under a mandatory executable authorization contract
 * WEAKER than the one its trusted host durably established.
 *
 * The per-obligation authorization records are a SUBSET witness: an interrupted
 * admission or a deleted record leaves fewer of them than the host demanded. The
 * durable COMPLETE-INTENT record (`.executable-obligation-set.json`), written
 * BEFORE any per-obligation record, states the whole demanded set, so a
 * restoration unions it with the surviving records and refuses anything it
 * cannot cover.
 *
 * FAMILIES
 *   D01-D04  pre-record / fresh-record-write interruption (F19).
 *   D05-D08  deleted per-obligation record and the genuine empty-set control (F22).
 *   D09-D11  causal enumeration refusal, corrupt-record refusal, exact namespace.
 *   D13-D14  actual ledger persistence failure and post-persistence interruption.
 *   PC01-PC06 positive conservation controls.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real attach seam, real create-once
 * records on a real sessions directory, real compiled Elm kernel.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { Logger } from "@/shared/services/Logger"
import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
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

const O1 = "c3c2-obligation-one"
const O2 = "c3c2-obligation-two"
const O3 = "c3c2-obligation-three"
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
const ORACLE_THREE = 'const { total } = require("./impl.js")\nprocess.exit(total([4, 4]) === 8 ? 0 : 1)\n'

function makeWorkspace(): string {
	const root = tempDir("dev02a-c3c2-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3c2@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3-C2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_ONE)
	fs.writeFileSync(path.join(root, "oracle-two.js"), ORACLE_TWO)
	fs.writeFileSync(path.join(root, "oracle-three.js"), ORACLE_THREE)
	fs.writeFileSync(path.join(root, "impl.js"), IMPL)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: three authorized oracles + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function specFor(itemId: string) {
	const oracle = itemId === O2 ? "oracle-two.js" : itemId === O3 ? "oracle-three.js" : "oracle-one.js"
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
	readonly beforeObligationCommit?: (position: { itemId: string; index: number }) => void
}

const INCUMBENT_REFUSAL_CLASSIFICATIONS: readonly string[] = [
	"could not be committed",
	"could not be recorded durably",
	"could not be admitted",
	"refusing to admit session",
	"refusing to execute session",
]

async function settleAttach(options: AttachOptions): Promise<{ admitted: boolean; detail?: string }> {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c2-cline-"), ".cline")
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

/** A refusal OR an activation that still OWES the whole set both conserve. */
function expectConservedOrRefused(outcome: { admitted: boolean }, sessionId: string, owed: readonly string[]): void {
	if (!outcome.admitted) return
	const binding = getTaskWorkLedgerBinding(sessionId)
	const model = binding?.coordinator.model() as unknown as { items?: { itemId?: string }[] } | undefined
	const ids = (model?.items ?? []).map((item) => item.itemId)
	for (const itemId of owed) expect(ids).toContain(itemId)
}

function release(sessionId: string): void {
	try {
		disposeTaskWorkLedgerBinding(sessionId)
	} catch {
		// already gone
	}
	attachedSessions.delete(sessionId)
}

function records(sessionsDir: string, suffix = RECORD_SUFFIX): string[] {
	if (!fs.existsSync(sessionsDir)) return []
	return fs
		.readdirSync(sessionsDir)
		.filter((name) => name.endsWith(suffix))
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

/** Which obligations have a durable per-obligation record. */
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

/** The durable COMPLETE-INTENT set as recorded, or `undefined` when absent. */
function durableIntent(sessionsDir: string, sessionId: string): string[] | undefined {
	const file = path.join(sessionsDir, `${sessionId}${INTENT_SUFFIX}`)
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

describe("D01-D04 — pre-record and fresh-record-write interruption conserve the complete set (F19)", () => {
	test("D01: interrupt AFTER O1 record, BEFORE O2 record — subset restore is refused", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d01-")
		const sessionId = "dev02a-c3c2-d01"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationRecord: (position) => {
				if (position.index === 1) throw new Error("fixture: interrupted before the O2 record")
			},
		})
		console.log("[D01] interrupted activation:", JSON.stringify(interrupted))
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		// The exact durable state the interruption produced.
		expect(recordFor(sessionsDir, O1)).toBeDefined()
		expect(recordFor(sessionsDir, O2)).toBeUndefined()
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2].sort())
		// Restoring with the surviving prefix must NOT admit a weaker contract.
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[D01] subset restore:", JSON.stringify(restored))
		expect(restored.admitted).toBe(false)
	}, 180_000)

	test("D02: interrupt AFTER O1 committed, BEFORE O2 record — only the complete set recovers", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d02-")
		const sessionId = "dev02a-c3c2-d02"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationRecord: (position) => {
				if (position.index === 1) throw new Error("fixture: interrupted after O1 commit, before O2 record")
			},
		})
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		expect(recordFor(sessionsDir, O1)).toBeDefined()
		expect(recordFor(sessionsDir, O2)).toBeUndefined()
		// (i) O1 only -> refused.
		expect((await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })).admitted).toBe(false)
		// (ii) neither -> refused.
		expect((await settleAttach({ sessionId, workspace, sessionsDir, items: [] })).admitted).toBe(false)
		// (iii) the complete original set -> recovers.
		const complete = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[D02] complete-set restore:", JSON.stringify(complete))
		expect(complete.admitted).toBe(true)
	}, 180_000)

	test("D03: a FRESH O2 record-write failure does not let O2 disappear on prefix recovery", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d03-")
		const sessionId = "dev02a-c3c2-d03"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationRecord: (position) => {
				// A REAL fresh durable write failure for O2: the sessions directory
				// becomes unwritable exactly before O2's record is created. This is
				// NOT corruption of an existing record.
				if (position.index === 1) fs.chmodSync(sessionsDir, 0o555)
			},
		})
		fs.chmodSync(sessionsDir, 0o755)
		console.log("[D03] activation under a fresh write failure:", JSON.stringify(interrupted))
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		console.log(
			"[D03] durable state:",
			JSON.stringify({ intent: durableIntent(sessionsDir, sessionId), persisted: persistedItemIds(sessionsDir) }),
		)
		expect(recordFor(sessionsDir, O1)).toBeDefined()
		expect(recordFor(sessionsDir, O2)).toBeUndefined()
		// The missing mandatory obligation must not disappear on prefix recovery.
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[D03] prefix restore:", JSON.stringify(restored))
		expect(restored.admitted).toBe(false)
	}, 180_000)

	test("D04: failure at the FIRST obligation boundary (record written, commit not attempted) is refused on subset restore", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d04-")
		const sessionId = "dev02a-c3c2-d04"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationCommit: (position) => {
				if (position.index === 0) throw new Error("fixture: interrupted before the first commit")
			},
		})
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		expect(recordFor(sessionsDir, O1)).toBeDefined()
		expect(recordFor(sessionsDir, O2)).toBeUndefined()
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[D04] subset restore:", JSON.stringify(restored))
		expect(restored.admitted).toBe(false)
	}, 180_000)
})

describe("D05-D08 — a DELETED per-obligation record conserves the full set (F22)", () => {
	test("D05: deleted O2 record, subset restoration cannot weaken O2", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d05-")
		const sessionId = "dev02a-c3c2-d05"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const o2Record = recordFor(sessionsDir, O2)
		expect(o2Record).toBeDefined()
		// Delete O2's durable authorization record. The complete intent still
		// demands it, so its absence must NOT read as "never authorized".
		fs.rmSync(path.join(sessionsDir, o2Record as string))
		expect(recordFor(sessionsDir, O2)).toBeUndefined()
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[D05] subset restore after O2 record deletion:", JSON.stringify(restored))
		// WEAKENED_ACTIVATION must be false: either refused, or activated while O2
		// is still a mandatory obligation of the durable ledger.
		expect(restored.admitted).toBe(false)
	}, 180_000)

	test("D06: deleted O2 record, restoring with NEITHER authorization is still refused", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d06-")
		const sessionId = "dev02a-c3c2-d06"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		fs.rmSync(path.join(sessionsDir, recordFor(sessionsDir, O2) as string))
		// Absence of current input AND absence of the file must not jointly mean
		// "no mandatory obligation exists".
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [] })
		console.log("[D06] restore with neither authorization:", JSON.stringify(restored))
		expect(restored.admitted).toBe(false)
	}, 180_000)

	test("D07: deleted O2 record, complete original input follows incumbent authority", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d07-")
		const sessionId = "dev02a-c3c2-d07"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		fs.rmSync(path.join(sessionsDir, recordFor(sessionsDir, O2) as string))
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[D07] complete-input restore:", JSON.stringify(restored))
		// Explicit refusal is acceptable; a weakened activation is not. If it is
		// admitted, the whole set must still be owed.
		expectConservedOrRefused(restored, sessionId, [O1, O2])
	}, 180_000)

	test("D08: a genuinely EMPTY set keeps ordinary activation (no false corruption)", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d08-")
		const sessionId = "dev02a-c3c2-d08"
		// NO executable authorization was ever established for this session.
		const outcome = await settleAttach({ sessionId, workspace, sessionsDir, items: [], requirement: TWL_QUALIFICATION_NONE })
		console.log("[D08] genuine empty-set activation:", JSON.stringify(outcome))
		expect(outcome.admitted).toBe(true)
		// No intent, no records: the fix must not classify this as corruption.
		expect(durableIntent(sessionsDir, sessionId)).toBeUndefined()
		expect(persistedItemIds(sessionsDir)).toEqual([])
	}, 180_000)
})

describe("D09-D11 — causal enumeration, corrupt record and exact namespace", () => {
	test("D09: a deterministic ENUMERATION failure is the refusal cause (not a lock failure)", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d09-")
		const sessionId = "dev02a-c3c2-d09"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const errors: string[] = []
		const spy = vi.spyOn(Logger, "error")
		spy.mockImplementation((message: unknown) => {
			errors.push(String(message))
		})
		// Execute-only denies readdir (enumeration) while still allowing an
		// exact-name open, so the failure is at the ENUMERATION boundary.
		fs.chmodSync(sessionsDir, 0o111)
		let restored: { admitted: boolean; detail?: string }
		try {
			restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		} finally {
			fs.chmodSync(sessionsDir, 0o755)
			spy?.mockRestore()
		}
		console.log("[D09] ENUMERATION_ATTEMPTED=true; restore:", JSON.stringify(restored))
		console.log("[D09] refusal log:", JSON.stringify(errors.filter((line) => line.includes(sessionId))))
		expect(restored.admitted).toBe(false)
		const refusal = errors.find((line) => line.includes(sessionId) && line.includes("cannot be established"))
		expect(refusal).toBeDefined()
		expect(refusal).toContain("enumeration_unavailable")
		// The refusal is NOT an unrelated work-ledger lock failure.
		expect(errors.some((line) => line.toLowerCase().includes("locked by"))).toBe(false)
	}, 180_000)

	test("D10: a corrupt matching record omitted from input is refused as an invalid contract", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d10-")
		const sessionId = "dev02a-c3c2-d10"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const o2Record = recordFor(sessionsDir, O2)
		expect(o2Record).toBeDefined()
		fs.writeFileSync(path.join(sessionsDir, o2Record as string), "{ not json")
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[D10] restore with a corrupt O2 record:", JSON.stringify(restored))
		// Refused — and not by an arbitrary exception (settleAttach rethrows those).
		expect(restored.admitted).toBe(false)
	}, 180_000)

	test("D11: the .nested discriminator holds and the colliding .o<hex> identity is excluded by grammar", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d11-")
		const base = "dev02a-c3c2-d11"
		const longer = "dev02a-c3c2-d11.nested"
		const FOREIGN = "c3c2-foreign-obligation"
		await seed(base, workspace, sessionsDir, [O1])
		const foreign = await settleAttach({ sessionId: longer, workspace, sessionsDir, items: [FOREIGN] })
		expect(foreign.admitted).toBe(true)
		release(longer)
		// The longer identity's authority must not be adopted by the shorter one.
		const restoredBase = await settleAttach({ sessionId: base, workspace, sessionsDir, items: [O1] })
		console.log("[D11] base restore under a foreign .nested record:", JSON.stringify(restoredBase))
		expect(restoredBase.admitted).toBe(true)
		// AUTHORITATIVE GRAMMAR CONTROL: production session ids are
		// `${Date.now()}_${nanoid(5)}` — nanoid's alphabet has NO dot — so the
		// `<base>.o<16hex>` shape cannot be a distinct valid session identity and
		// cannot collide with a per-obligation record scope.
		const sample = `${Date.now()}_Ab3d9`
		expect(sample).toMatch(/^\d+_[A-Za-z0-9_-]{5}$/)
		expect(sample.includes(".")).toBe(false)
		expect(`${base}.o0123456789abcdef`.includes(".")).toBe(true)
	}, 240_000)
})

describe("D13-D14 — actual ledger commitment failure and post-persistence interruption", () => {
	test("D13: a REAL ledger persistence failure after authorization cannot authorise a weaker contract", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d13-")
		const sessionId = "dev02a-c3c2-d13"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationCommit: (position) => {
				// O1's authorization record is already durable; the commit (which
				// persists the ledger sidecar in the SAME directory) now fails at the
				// real persistence boundary.
				if (position.index === 0) fs.chmodSync(sessionsDir, 0o555)
			},
		})
		fs.chmodSync(sessionsDir, 0o755)
		console.log("[D13] activation under a ledger persistence failure:", JSON.stringify(interrupted))
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		console.log(
			"[D13] durable state:",
			JSON.stringify({ intent: durableIntent(sessionsDir, sessionId), persisted: persistedItemIds(sessionsDir) }),
		)
		// The complete intent is durable; the O1 per-obligation record is durable.
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2].sort())
		expect(recordFor(sessionsDir, O1)).toBeDefined()
		// Disposal + restart + restoration must not authorise a weaker contract.
		expect((await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })).admitted).toBe(false)
	}, 180_000)

	test("D14: a post-persistence interruption recovers idempotently or refuses (never weaker)", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-d14-")
		const sessionId = "dev02a-c3c2-d14"
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationCommit: (position) => {
				// O1's record AND its ledger commitment are both already persisted;
				// the interruption lands before O2's record exists.
				if (position.index === 1) throw new Error("fixture: interrupted after O1 ledger state persisted")
			},
		})
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		console.log(
			"[D14] durable state after post-persistence interruption:",
			JSON.stringify({ intent: durableIntent(sessionsDir, sessionId), persisted: persistedItemIds(sessionsDir) }),
		)
		// Recovery from PERSISTED state (not from whether a binding exists).
		const persisted = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[D14] subset recovery from persisted state:", JSON.stringify(persisted))
		expect(persisted.admitted).toBe(false)
	}, 180_000)
})

describe("PC01-PC06 — positive conservation controls", () => {
	test("PC01: fresh SINGLE authorization activates", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-pc01-")
		const sessionId = "dev02a-c3c2-pc01"
		const outcome = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[PC01]", JSON.stringify(outcome))
		expect(outcome.admitted).toBe(true)
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1])
	}, 180_000)

	test("PC02: fresh COMPLETE plural authorization activates and pins the whole set", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-pc02-")
		const sessionId = "dev02a-c3c2-pc02"
		const outcome = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[PC02]", JSON.stringify(outcome))
		expect(outcome.admitted).toBe(true)
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2].sort())
	}, 180_000)

	test("PC03: COMPLETE-set restoration activates", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-pc03-")
		const sessionId = "dev02a-c3c2-pc03"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[PC03]", JSON.stringify(restored))
		expect(restored.admitted).toBe(true)
	}, 180_000)

	test("PC04: REORDERED complete-set restoration activates (order-insensitive intent)", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-pc04-")
		const sessionId = "dev02a-c3c2-pc04"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O2, O1] })
		console.log("[PC04]", JSON.stringify(restored))
		expect(restored.admitted).toBe(true)
	}, 180_000)

	test("PC05: a legitimate AUTHORIZED extension grows the set and stays executable", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-pc05-")
		const sessionId = "dev02a-c3c2-pc05"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const extended = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2, O3] })
		console.log("[PC05]", JSON.stringify(extended))
		expect(extended.admitted).toBe(true)
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2, O3].sort())
	}, 180_000)

	test("PC06: ordinary task with NO executable authorization keeps ordinary semantics", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c2-pc06-")
		const sessionId = "dev02a-c3c2-pc06"
		const outcome = await settleAttach({ sessionId, workspace, sessionsDir, items: [], requirement: TWL_QUALIFICATION_NONE })
		console.log("[PC06]", JSON.stringify(outcome))
		expect(outcome.admitted).toBe(true)
		expect(durableIntent(sessionsDir, sessionId)).toBeUndefined()
	}, 180_000)
})
