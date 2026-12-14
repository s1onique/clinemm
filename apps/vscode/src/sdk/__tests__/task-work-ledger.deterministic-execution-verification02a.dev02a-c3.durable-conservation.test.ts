/**
 * ACT-CLINEMM-DEV-02A-C3 (DEV-02A-C3, W4) — RESIDUAL DURABLE AUTHORIZATION-SET
 * CONSERVATION.
 *
 * THE INVARIANT EVERY CASE HERE MEASURES
 * -------------------------------------
 * A FAILED AUTHORITY ENUMERATION OR AN UNUSABLE AUTHORIZATION RECORD MUST NEVER
 * BECOME EVIDENCE OF A SMALLER TRUSTED AUTHORIZATION SET.
 *
 * The durable per-obligation authorization record is the only durable proof that
 * the host once DEMANDED an executable obligation for an identity. A restored
 * activation therefore owes a set at least as large as the one those records
 * describe; a record it cannot enumerate or cannot decode is NOT the same fact
 * as "no record", and treating the two as equal silently converts a mandatory
 * obligation into no obligation at all.
 *
 * FAMILIES
 *   F18 — unreadable authority is not absent authority (enumeration + record
 *         decoding, on a real sessions directory).
 *   F19 — the complete intended mandatory set survives an interruption that
 *         lands only part of it.
 *   F20 — authorization namespace ownership is exact, not a broad prefix match.
 *   F21 — the relationship between the TASK-LEVEL executable qualification
 *         requirement and the INDIVIDUAL-OBLIGATION executable specification.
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

const O1 = "c3-dur-obligation-one"
const O2 = "c3-dur-obligation-two"
const RECORD_SUFFIX = ".executable-obligation-authorization.json"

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

const IMPL = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
const ORACLE_ONE = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n'
const ORACLE_TWO = 'const { total } = require("./impl.js")\nprocess.exit(total([2, 3]) === 5 ? 0 : 1)\n'

function makeWorkspace(): string {
	const root = tempDir("dev02a-c3-w4-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3"])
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
	/** The operator-facing task-level executable qualification requirement. */
	readonly requirement?: string
	/** A fault injected at the durable/commit boundary, by obligation position. */
	readonly beforeObligationCommit?: (position: { itemId: string; index: number }) => void
}

/**
 * The attach OUTCOME. An incumbent refusal is a bounded, classified decision:
 * `null` (or a named refusal thrown by the identity boundary). Anything else is
 * rethrown so an unexpected crash cannot pass as a refusal.
 */
const INCUMBENT_REFUSAL_CLASSIFICATIONS: readonly string[] = [
	"could not be committed",
	"could not be recorded durably",
	"could not be admitted",
	"refusing to admit session",
	"refusing to execute session",
]

async function settleAttach(options: AttachOptions): Promise<{ admitted: boolean; detail?: string }> {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3-cline-"), ".cline")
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

/** Release a binding so the next attach is a genuine RESTORATION. */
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

/** The record whose CONTENT pins this obligation identity, or `undefined`. */
function recordFor(sessionsDir: string, itemId: string): string | undefined {
	for (const name of records(sessionsDir)) {
		const full = path.join(sessionsDir, name)
		let text: string
		try {
			text = fs.readFileSync(full, "utf8")
		} catch {
			continue
		}
		try {
			const parsed = JSON.parse(text) as { itemId?: unknown }
			if (parsed.itemId === itemId) return name
		} catch {}
	}
	return undefined
}

/** Seed a session that genuinely admits the given obligations, then release it. */
async function seed(sessionId: string, workspace: string, sessionsDir: string, items: readonly string[]) {
	const outcome = await settleAttach({ sessionId, workspace, sessionsDir, items })
	expect(outcome).toMatchObject({ admitted: true })
	release(sessionId)
	expect(records(sessionsDir).length).toBeGreaterThan(0)
}

describe("F18 — unreadable authority is not absent authority", () => {
	test("F18a CONTROL: a COMPLETE valid durable set restores and stays executable", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3-f18a-")
		const sessionId = "dev02a-c3-f18a"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1, O2] })
		console.log("[F18a] KNOWN_AUTHORIZATION_SET restore:", JSON.stringify(restored))
		expect(restored.admitted).toBe(true)
	}, 180_000)

	test("F18b: an UNDECODABLE record omitted from the incoming set must not shrink the set", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3-f18b-")
		const sessionId = "dev02a-c3-f18b"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		const o2Record = recordFor(sessionsDir, O2)
		expect(o2Record).toBeDefined()
		// The O2 authorization exists and is now UNUSABLE. It proves a prior
		// authorization, so it may never be read as "no obligation was ever
		// authorized for O2".
		fs.writeFileSync(path.join(sessionsDir, o2Record as string), "{ not json")
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[F18b] AUTHORIZATION_RECORD_INVALID restore with O1 only:", JSON.stringify(restored))
		// REQUIRED: the incomplete authority must not become a lawful activation.
		expect(restored.admitted).toBe(false)
	}, 180_000)

	test("F18c: an UNENUMERABLE authority directory must not read as an empty set", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3-f18c-")
		const sessionId = "dev02a-c3-f18c"
		await seed(sessionId, workspace, sessionsDir, [O1, O2])
		// `execute-only` on the directory denies ENUMERATION while still allowing
		// an exact-name open. That isolates "the authority cannot be enumerated"
		// from "the authority cannot be read at all".
		fs.chmodSync(sessionsDir, 0o111)
		try {
			const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
			console.log("[F18c] AUTHORIZATION_ENUMERATION_UNAVAILABLE restore with O1 only:", JSON.stringify(restored))
			// REQUIRED: an unavailable enumeration is NOT evidence of a smaller set.
			expect(restored.admitted).toBe(false)
		} finally {
			fs.chmodSync(sessionsDir, 0o755)
		}
	}, 180_000)
})

describe("F19 — the complete intended mandatory set survives a partial landing", () => {
	test("F19a: interruption BEFORE the second obligation lands must not reduce the set", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3-f19a-")
		const sessionId = "dev02a-c3-f19a"
		// The host requested O1 + O2. The FIRST obligation lands completely and
		// the SECOND is interrupted at the incumbent commitment boundary.
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			beforeObligationCommit: (position) => {
				if (position.index === 1) throw new Error("fixture: interrupted before the second commit")
			},
		})
		console.log("[F19a] interrupted activation:", JSON.stringify(interrupted))
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		// The interrupted activation must not have activated with a WEAKENED set.
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		console.log("[F19a] restore with the SUBSET:", JSON.stringify(restored))
		// REQUIRED: the intended mandatory set {O1, O2} must not be silently
		// reduced to {O1}. Either the set-level intent is durable and the subset
		// is refused, or the subset is admitted and O2 is still owed.
		if (restored.admitted) {
			const binding = getTaskWorkLedgerBinding(sessionId)
			const model = binding?.coordinator.model() as unknown as { items?: { itemId?: string }[] } | undefined
			const ids = (model?.items ?? []).map((item) => item.itemId)
			expect(ids).toContain(O2)
		} else {
			expect(restored.admitted).toBe(false)
		}
	}, 180_000)
})

describe("F20 — authorization namespace ownership is exact", () => {
	test("F20: a record belonging to a LONGER session identity is not this session's authority", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3-f20-")
		// Two DISTINCT sessions whose identities share a dotted prefix. The
		// durable record name is `${scope}${RECORD_SUFFIX}` and the per-obligation
		// scope is `${sessionId}.o<digest>`, so a bare `startsWith("${sessionId}.")`
		// test cannot tell `base` from `base.suffix`.
		const base = "dev02a-c3-f20"
		const longer = "dev02a-c3-f20.nested"
		const FOREIGN = "c3-dur-foreign-obligation"

		await seed(base, workspace, sessionsDir, [O1])
		// The LONGER identity authorizes a DIFFERENT obligation, in the SAME
		// sessions directory.
		const foreign = await settleAttach({ sessionId: longer, workspace, sessionsDir, items: [FOREIGN] })
		expect(foreign.admitted).toBe(true)
		release(longer)
		console.log("[F20] records present:", JSON.stringify(records(sessionsDir)))

		// Restoring `base` with ITS OWN set must not consult the longer identity's
		// authorization: that record is another session's authority.
		const restored = await settleAttach({ sessionId: base, workspace, sessionsDir, items: [O1] })
		console.log("[F20] restore of the SHORTER identity:", JSON.stringify(restored))
		expect(restored.admitted).toBe(true)
	}, 240_000)
})

describe("F21 — task-level requirement versus individual executable specification", () => {
	test("F21: an executable spec under a task WITHOUT the requirement imposes no obligation", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3-f21-")
		const sessionId = "dev02a-c3-f21"
		// The HOST supplies authorized executable specs, but the TASK does not
		// carry the executable qualification requirement. The kernel refuses an
		// executable-required item under such a task, because the requirement is
		// task-level authority; silently discarding the specification would be a
		// silent withdrawal, and silently accepting it would fabricate authority.
		const outcome = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: [O1, O2],
			requirement: TWL_QUALIFICATION_NONE,
		})
		console.log("[F21] activation without the task-level requirement:", JSON.stringify(outcome))
		expect(outcome.admitted).toBe(true)
		const binding = getTaskWorkLedgerBinding(sessionId)
		const model = binding?.coordinator.model() as unknown as
			| { items?: { itemId?: string; assuranceRequirement?: string }[]; qualificationRequirement?: string }
			| undefined
		const ids = (model?.items ?? []).map((item) => item.itemId)
		console.log(
			"[F21] committed under requirement=none:",
			JSON.stringify({ qualificationRequirement: model?.qualificationRequirement, ids }),
		)
		// REQUIRED: no executable obligation may be imposed without the
		// task-level requirement, and none may be silently mislabelled as one.
		expect(ids).not.toContain(O1)
		expect(ids).not.toContain(O2)
	}, 180_000)
})
