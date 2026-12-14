/**
 * ACT-CLINEMM-DEV-02A-C1 (DEV-02A-C1, W2) — ADVERSARIAL PLURAL-INGRESS
 * QUALIFICATION OF THE MULTI-OBLIGATION AUTHORIZATION CONTRACT.
 *
 * SUBJECT (production boundary, unmodified by this file)
 * -----------------------------------------------------
 * `attachTaskWorkLedgerForStartedSession(...)` in
 * `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — the authoritative
 * identity boundary that admits, provisions, records, commits and settles
 * host-authorized executable obligations.
 *
 * WHAT THIS SUITE MEASURES
 * ------------------------
 * Whether the TRUSTED HOST-AUTHORIZED obligation SET is conserved across
 * admission, provisioning, durable authorization, commitment and restoration.
 * The families are P01..P10 of the ACCEPTANCE CONTRACT. Each family is a group
 * of CASES; a family passes only when every case holds.
 *
 * ASSERTION POLICY
 * ----------------
 * Every assertion encodes the REQUIRED conservation property, never a
 * photograph of current behaviour. A failing case is a reproduced defect
 * (ENTRY_DEFECT_REPRODUCED); a passing case is conserved incumbent behaviour
 * (ENTRY_CONSERVED). Observations that only QUALIFY a conserved behaviour
 * (for example: a refusal that is safe but leaves an obligation unrecoverable)
 * are logged and stated in the case comment, not converted into a failure.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — real
 * `attachTaskWorkLedgerForStartedSession`, real incumbent admission
 * (`admitProductExecutableObligation`), real create-once durable authorization
 * records on a real sessions directory, real `CommandJobManager`, real compiled
 * Elm kernel, real git fixture.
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

const O1 = "obligation-one"
const O2 = "obligation-two"
const O3 = "obligation-three"
const CONDITION_ONE = "the authorized oracle one passes on the committed implementation"
const CONDITION_ONE_MODIFIED = "the authorized oracle one passes, weakened, on the committed implementation"
const CONDITION_TWO = "the authorized oracle two passes on the committed implementation"

const ORACLE_ONE = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n'
const ORACLE_TWO = 'const { total } = require("./impl.js")\nprocess.exit(total([2, 3]) === 5 ? 0 : 1)\n'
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

/** A committed working copy carrying the two authorized oracles and impl.js. */
function makeWorkspace(): string {
	const root = tempDir("dev02a-c1-p-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_ONE)
	fs.writeFileSync(path.join(root, "oracle-two.js"), ORACLE_TWO)
	fs.writeFileSync(path.join(root, "impl.js"), IMPLEMENTATION)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: two authorized oracles + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** A HOST-authorized spec for one obligation, carrying ITS OWN oracle. */
function spec(itemId: string, overrides: Record<string, unknown> = {}) {
	const oracle = itemId === O2 ? "oracle-two.js" : "oracle-one.js"
	return {
		itemId,
		title: `The implementation satisfies ${itemId}`,
		verificationCondition: itemId === O2 ? CONDITION_TWO : CONDITION_ONE,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		executionDeadlineMs: 30_000,
		relevantPaths: [oracle, "impl.js"],
		oracleRelativePath: oracle,
		...overrides,
	}
}

/** A spec the incumbent admission MUST reject: the oracle escapes the copy. */
function inadmissibleSpec(itemId: string) {
	return spec(itemId, { oracleRelativePath: "../outside-the-working-copy.js" })
}

interface AttachInput {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly singular?: ReturnType<typeof spec> | undefined
	readonly plural?: readonly ReturnType<typeof spec>[] | undefined
	/** `true` supplies an EXPLICIT EMPTY plural set. */
	readonly pluralExplicitlyEmpty?: boolean
}

async function attach(input: AttachInput) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c1-cline-"), ".cline")
	const plural = input.pluralExplicitlyEmpty === true ? [] : input.plural
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the authorized engineering obligations and report what was observed.",
		mode: "act",
		sessionsDir: input.sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(input.singular === undefined ? {} : { executableObligation: input.singular }),
		...(plural === undefined ? {} : { executableObligations: plural }),
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(input.sessionId)
	return bound
}

/**
 * The attach OUTCOME, including an explicit refusal expressed as a thrown error.
 *
 * An incumbent refusal is a bounded, classified decision whether it returns
 * `null` or throws a named error; both conserve the mandatory obligation and
 * both are treated here as "refused", never as an authorizing outcome.
 */
/**
 * ACT-CLINEMM-DEV-02A-C2 (C2, W4.1) — A REFUSAL MUST BE CLASSIFIED.
 *
 * The predecessor converted EVERY thrown exception into a successful refusal
 * observation, so an unexpected runtime exception, an initialization failure, an
 * assertion error or an unrelated persistence fault was indistinguishable from a
 * deliberate authority decision — a test could pass merely because execution
 * crashed. Only an error carrying one of the INCUMBENT refusal classifications is
 * a refusal; anything else is rethrown so the witness FAILS.
 */
const INCUMBENT_REFUSAL_CLASSIFICATIONS: readonly string[] = [
	"could not be committed",
	"could not be recorded durably",
	"could not be admitted",
	"refusing to admit session",
	"refusing to execute session",
]

async function settle(input: AttachInput): Promise<{ bound: Awaited<ReturnType<typeof attach>>; refused: boolean }> {
	try {
		const bound = await attach(input)
		return { bound, refused: bound === null }
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		console.log("[settle] thrown outcome:", detail.slice(0, 160))
		if (!INCUMBENT_REFUSAL_CLASSIFICATIONS.some((needle) => detail.includes(needle))) {
			throw new Error(`[settle] UNCLASSIFIED exception is not an authority refusal: ${detail}`)
		}
		return { bound: null, refused: true }
	}
}

interface CommittedItem {
	readonly itemId?: string
	readonly state?: string
	readonly assurance?: string
	readonly verificationCondition?: string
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

/**
 * The AUTHORIZED obligation identities this session's COMMITTED model holds.
 *
 * Observation note (measured, not assumed): the kernel records a host-authorized
 * executable obligation with `assuranceRequirement: "host_verification"`, NOT the
 * harness constant `"executable_verification"`. Selecting on that label would
 * therefore measure the kernel's assurance vocabulary rather than the host's
 * authorization set, so this observer identifies the AUTHORIZED identities by
 * their own item ids: an identity present in the model is an obligation the
 * session is contracted to discharge.
 */
function authorizedObligationIds(sessionId: string): string[] {
	const authorized = new Set([O1, O2, O3, "never-committed"])
	return committedItems(sessionId)
		.map((item) => String(item.itemId))
		.filter((itemId) => authorized.has(itemId))
		.sort()
}

/** The REAL durable authorization records this sessions directory holds. */
function authorizationRecords(sessionsDir: string): string[] {
	if (!fs.existsSync(sessionsDir)) return []
	return fs
		.readdirSync(sessionsDir)
		.filter((name) => name.endsWith(".executable-obligation-authorization.json"))
		.sort()
}

function sessionsRoot(prefix: string): string {
	const dir = tempDir(prefix)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

describe("P01 — mandatory set conservation", () => {
	test("P01a: [admissible O1, INADMISSIBLE O2] must not activate with a silently weakened set", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = sessionsRoot("dev02a-c1-p01a-")
		const sessionId = "dev02a-c1-p01a"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir,
			plural: [spec(O1), inadmissibleSpec(O2)],
		})
		console.log("[P01a] bound:", bound !== null, "executable:", authorizedObligationIds(sessionId))
		// REQUIRED: the trusted host authorized TWO mandatory obligations. The one
		// incumbent admission rejects may NOT simply vanish from the assurance
		// contract — activation must fail closed instead.
		expect(bound !== null && committedItem(sessionId, O2) === undefined).toBe(false)
	})

	test("P01b: the SAME set in the OTHER order must not activate with a weakened set", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = sessionsRoot("dev02a-c1-p01b-")
		const sessionId = "dev02a-c1-p01b"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir,
			plural: [inadmissibleSpec(O2), spec(O1)],
		})
		console.log("[P01b] bound:", bound !== null, "executable:", authorizedObligationIds(sessionId))
		expect(bound !== null && committedItem(sessionId, O2) === undefined).toBe(false)
	})

	test("P01c: an ALL-INVALID mandatory set must refuse activation", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = sessionsRoot("dev02a-c1-p01c-")
		const sessionId = "dev02a-c1-p01c"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir,
			plural: [inadmissibleSpec(O1), inadmissibleSpec(O2)],
		})
		console.log("[P01c] bound:", bound !== null, "executable:", authorizedObligationIds(sessionId))
		// REQUIRED: no admitted obligation must not mean "no obligation demanded".
		expect(bound).toBeNull()
	})
})

describe("P02 — singular/plural input ambiguity", () => {
	test("P02a: NEITHER input supplied imposes no executable obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p02a"
		const bound = await attach({ sessionId, workspace, sessionsDir: sessionsRoot("dev02a-c1-p02a-") })
		expect(bound).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([])
	})

	test("P02b: SINGULAR only keeps the incumbent single-obligation contract", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p02b"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p02b-"),
			singular: spec(O1),
		})
		expect(bound).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1])
	})

	test("P02c: a plural set of ONE admits that one obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p02c"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p02c-"),
			plural: [spec(O1)],
		})
		expect(bound).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1])
	})

	test("P02d: a plural set of TWO admits both obligations", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p02d"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p02d-"),
			plural: [spec(O1), spec(O2)],
		})
		const admitted = authorizedObligationIds(sessionId)
		expect(bound).not.toBeNull()
		expect(admitted).toEqual([O1, O2])
	})

	test("P02e: an EXPLICIT EMPTY plural set alone imposes no obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p02e"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p02e-"),
			pluralExplicitlyEmpty: true,
		})
		expect(bound).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([])
	})

	test("P02f: BOTH supplies with DIFFERENT obligations must be explicitly classified", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p02f"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p02f-"),
			singular: spec(O1),
			plural: [spec(O2)],
		})
		const admitted = authorizedObligationIds(sessionId)
		console.log("[P02f] bound:", bound !== null, "executable:", admitted)
		// REQUIRED: no trusted mandatory authorization may be dropped silently.
		// Either the ambiguity is refused, or BOTH authorized obligations stand.
		expect(bound === null || (admitted.includes(O1) && admitted.includes(O2))).toBe(true)
	})

	test("P02g: BOTH supplies CONFLICTING on the same identity must be refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p02g"
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p02g-"),
			singular: spec(O1),
			plural: [spec(O1, { verificationCondition: CONDITION_ONE_MODIFIED })],
		})
		console.log("[P02g] bound:", bound !== null, "condition:", committedItem(sessionId, O1)?.verificationCondition)
		// REQUIRED: a conflicting pair must be explicitly classified, never
		// resolved by silently preferring one of the two trusted inputs.
		expect(bound).toBeNull()
	})
})

describe("P03 — duplicate obligation identity conservation", () => {
	test("P03a: IDENTICAL duplicates must be rejected or safely deduplicated", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p03a"
		const sessionsDir = sessionsRoot("dev02a-c1-p03a-")
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O1)] })
		const admitted = authorizedObligationIds(sessionId)
		console.log(
			"[P03a] bound:",
			bound !== null,
			"executable:",
			admitted,
			"records:",
			authorizationRecords(sessionsDir).length,
		)
		// REQUIRED: one identity authorizes at most one predicate contract.
		expect(bound === null || admitted.filter((id) => id === O1).length === 1).toBe(true)
	})

	test("P03b: a duplicate with a DIFFERENT CONDITION must never authorize the second", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p03b"
		const outcome = await settle({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p03b-"),
			plural: [spec(O1), spec(O1, { verificationCondition: CONDITION_ONE_MODIFIED })],
		})
		const condition = committedItem(sessionId, O1)?.verificationCondition
		console.log("[P03b] refused:", outcome.refused, "condition:", condition)
		// REQUIRED: the substituted condition must not become the authorized one.
		expect(outcome.refused || condition !== CONDITION_ONE_MODIFIED).toBe(true)
	})

	test("P03c: a duplicate with a DIFFERENT ORACLE must never authorize the second", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p03c"
		const outcome = await settle({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p03c-"),
			plural: [spec(O1), spec(O1, { oracleRelativePath: "oracle-two.js", argv: ["oracle-two.js"] })],
		})
		const condition = committedItem(sessionId, O1)?.verificationCondition
		console.log("[P03c] refused:", outcome.refused, "condition:", condition)
		// REQUIRED: a different trusted oracle cannot be substituted for the same
		// identity without an explicit decision.
		expect(outcome.refused || condition === CONDITION_ONE).toBe(true)
	})

	test("P03d: a duplicate with a DIFFERENT authorization contract must be refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p03d"
		const outcome = await settle({
			sessionId,
			workspace,
			sessionsDir: sessionsRoot("dev02a-c1-p03d-"),
			plural: [spec(O1), spec(O1, { relevantPaths: ["impl.js", "oracle-one.js", "oracle-two.js"] })],
		})
		console.log("[P03d] refused:", outcome.refused)
		// REQUIRED: two contracts for one identity is a conflicting authorization.
		expect(outcome.refused).toBe(true)
	})
})

/** Read one durable record's bytes (so an injection can be undone faithfully). */
function readRecord(sessionsDir: string, name: string): string {
	return fs.readFileSync(path.join(sessionsDir, name), "utf8")
}

/** Replace one durable record with an UNREADABLE directory: a deterministic
 * failure AT THE INCUMBENT DURABLE-RECORD BOUNDARY, with no synthetic authority. */
function breakRecord(sessionsDir: string, name: string): void {
	const file = path.join(sessionsDir, name)
	fs.rmSync(file, { force: true })
	fs.mkdirSync(file, { recursive: true })
}

/** Undo the injection with the EXACT bytes the producer wrote. */
function repairRecord(sessionsDir: string, name: string, bytes: string): void {
	const file = path.join(sessionsDir, name)
	fs.rmSync(file, { recursive: true, force: true })
	fs.writeFileSync(file, bytes)
}

/** Discover a record's NAME for an item identity by reading the records' CONTENT. */
function recordNameFor(sessionsDir: string, itemId: string): string {
	for (const name of authorizationRecords(sessionsDir)) {
		const text = fs.readFileSync(path.join(sessionsDir, name), "utf8")
		let parsed: { itemId?: unknown; authorization?: { itemId?: unknown } } | null = null
		try {
			parsed = JSON.parse(text) as { itemId?: unknown; authorization?: { itemId?: unknown } }
		} catch {
			continue
		}
		const recorded = parsed?.itemId ?? parsed?.authorization?.itemId
		if (recorded === itemId) return name
	}
	throw new Error(`no durable authorization record for ${itemId} in ${sessionsDir}`)
}

describe("P04 — partial durable authorization failure", () => {
	test("P04a: an unreadable SECOND record refuses activation instead of weakening it", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p04a"
		const sessionsDir = sessionsRoot("dev02a-c1-p04a-")
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		const names = authorizationRecords(sessionsDir)
		expect(names.length).toBe(2)
		const o2Name = recordNameFor(sessionsDir, O2)
		expect(names).toContain(o2Name)
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)

		const bytes = readRecord(sessionsDir, o2Name)
		breakRecord(sessionsDir, o2Name)
		try {
			const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
			console.log("[P04a] re-attach bound under a broken second record:", bound !== null)
			// REQUIRED: partial durable state cannot authorize the full contract.
			expect(bound).toBeNull()
		} finally {
			repairRecord(sessionsDir, o2Name, bytes)
		}
		// BOUNDED RECOVERY: with the record intact the same set activates again.
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1, O2])
	})

	test("P04b: an unreadable FIRST record refuses onset the same way", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p04b"
		const sessionsDir = sessionsRoot("dev02a-c1-p04b-")
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		const o1Name = recordNameFor(sessionsDir, O1)
		expect(authorizationRecords(sessionsDir)).toContain(o1Name)
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)

		const bytes = readRecord(sessionsDir, o1Name)
		breakRecord(sessionsDir, o1Name)
		try {
			const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O2), spec(O1)] })
			console.log("[P04b] re-attach bound under a broken first record:", bound !== null)
			expect(bound).toBeNull()
		} finally {
			repairRecord(sessionsDir, o1Name, bytes)
		}
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O2), spec(O1)] })).not.toBeNull()
	})
})

describe("P05 — partial commitment failure", () => {
	test("P05a: durable failure on the SECOND obligation cannot yield weaker completion", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p05a"
		const sessionsDir = sessionsRoot("dev02a-c1-p05a-")

		// The record NAME is deterministic per (session, obligation). Observe the
		// per-obligation SUFFIX from a probe session so the injection below is
		// positioned exactly where the producer will write, without duplicating
		// the production naming scheme in this fixture.
		const probeSessionId = "dev02a-c1-p05a-probe"
		const probeDir = sessionsRoot("dev02a-c1-p05a-probe-")
		expect(
			await attach({ sessionId: probeSessionId, workspace, sessionsDir: probeDir, plural: [spec(O1), spec(O2)] }),
		).not.toBeNull()
		const probeName = recordNameFor(probeDir, O2)
		expect(probeName.startsWith(`${probeSessionId}.o`)).toBe(true)
		const suffix = probeName.slice(probeSessionId.length)
		disposeTaskWorkLedgerBinding(probeSessionId)
		attachedSessions.delete(probeSessionId)

		// The SECOND obligation's durable-record boundary fails DETERMINISTICALLY,
		// but only AFTER the first obligation has already been recorded and
		// committed by the incumbent per-obligation ordering.
		const blocked = path.join(sessionsDir, `${sessionId}${suffix}`)
		fs.mkdirSync(blocked, { recursive: true })
		try {
			// An incumbent refusal may be expressed as a thrown error OR as a null
			// activation; both conserve the mandatory obligation.
			const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
			console.log("[P05a] refused:", outcome.refused)
			// REQUIRED: the incomplete contract must not activate.
			expect(outcome.refused).toBe(true)
		} finally {
			fs.rmSync(blocked, { recursive: true, force: true })
		}

		// The durable authorization record for O2 still does not exist, and no
		// committed ledger state can authorize O2's execution.
		const remaining = authorizationRecords(sessionsDir)
		console.log("[P05a] records after the refused activation:", remaining)
		expect(remaining.some((name) => name.endsWith(suffix))).toBe(false)

		// BOUNDED RECOVERY: the complete intended set activates once the boundary
		// works again, and BOTH obligations are committed and unsettled.
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1, O2].sort())
		// No obligation was silently converted to a weaker assurance class: both
		// identities remain committed and neither is settled without evidence.
		expect(committedItem(sessionId, O1)?.state).not.toBe("verified")
		expect(committedItem(sessionId, O2)?.state).not.toBe("verified")
	})
})

/** Establish a genuinely authorized AND committed {O1, O2} contract, then let go. */
async function seedCommittedSet(sessionId: string, workspace: string, sessionsDir: string): Promise<void> {
	expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
	expect(authorizedObligationIds(sessionId)).toEqual([O1, O2])
	disposeTaskWorkLedgerBinding(sessionId)
	attachedSessions.delete(sessionId)
}

describe("P06 — restoration set contraction", () => {
	test("P06a: the SAME set re-attaches and both obligations stay executable", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06a"
		const sessionsDir = sessionsRoot("dev02a-c1-p06a-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1, O2])
	})

	test("P06b: the SAME set in REVERSE order is order-independent", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06b"
		const sessionsDir = sessionsRoot("dev02a-c1-p06b-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O2), spec(O1)] })).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1, O2])
	})

	test("P06c: dropping O2 from the input must NOT silently withdraw it", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06c"
		const sessionsDir = sessionsRoot("dev02a-c1-p06c-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1)] })
		console.log("[P06c] bound:", bound !== null, "executable:", authorizedObligationIds(sessionId))
		// REQUIRED: a missing input is not a withdrawal authority. Either the
		// contracted session refuses, or O2 stays a mandatory unverified obligation.
		expect(bound === null || committedItem(sessionId, O2)?.state !== "verified").toBe(true)
	})

	test("P06d: dropping O1 from the input must NOT silently withdraw it", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06d"
		const sessionsDir = sessionsRoot("dev02a-c1-p06d-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O2)] })
		console.log("[P06d] bound:", bound !== null, "executable:", authorizedObligationIds(sessionId))
		expect(bound === null || committedItem(sessionId, O1)?.state !== "verified").toBe(true)
	})

	test("P06e: OMITTING the plural set entirely must NOT withdraw the contract", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06e"
		const sessionsDir = sessionsRoot("dev02a-c1-p06e-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const bound = await attach({ sessionId, workspace, sessionsDir })
		console.log("[P06e] bound:", bound !== null, "executable:", authorizedObligationIds(sessionId))
		expect(bound === null || committedItem(sessionId, O1)?.state !== "verified").toBe(true)
	})

	test("P06f: a MODIFIED CONDITION for a committed obligation must be refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06f"
		const sessionsDir = sessionsRoot("dev02a-c1-p06f-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir,
			plural: [spec(O1, { verificationCondition: CONDITION_ONE_MODIFIED }), spec(O2)],
		})
		console.log("[P06f] bound:", bound !== null, "condition:", committedItem(sessionId, O1)?.verificationCondition)
		expect(bound).toBeNull()
	})

	test("P06g: a MODIFIED ORACLE for a committed obligation must be refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06g"
		const sessionsDir = sessionsRoot("dev02a-c1-p06g-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		// The trusted oracle's BYTES move: re-hashing them must not reauthorize.
		fs.writeFileSync(path.join(workspace, "oracle-one.js"), "process.exit(0)\n")
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
		console.log("[P06g] bound:", bound !== null)
		expect(bound).toBeNull()
	})

	test("P06h: an ADDITIONAL obligation follows the incumbent authority rules", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p06h"
		const sessionsDir = sessionsRoot("dev02a-c1-p06h-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir,
			plural: [spec(O1), spec(O2), spec(O3)],
		})
		console.log("[P06h] bound:", bound !== null, "executable:", authorizedObligationIds(sessionId))
		// A NEW trusted host authorization is not a contraction: it is admitted
		// through the SAME incumbent admission and committed.
		expect(bound).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1, O2, O3].sort())
	})
})

describe("P07 — durable record scope and lifecycle", () => {
	test("P07a: per-obligation separation yields ONE record per authorized obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p07a"
		const sessionsDir = sessionsRoot("dev02a-c1-p07a-")
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		const names = authorizationRecords(sessionsDir)
		console.log("[P07a] records:", names)
		expect(names.length).toBe(2)
		expect(new Set(names).size).toBe(2)
	})

	test("P07b: the LEGACY singular record name is conserved exactly", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p07b"
		const sessionsDir = sessionsRoot("dev02a-c1-p07b-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		console.log("[P07b] records:", authorizationRecords(sessionsDir))
		expect(authorizationRecords(sessionsDir)).toEqual([`${sessionId}.executable-obligation-authorization.json`])
	})

	test("P07c: per-session separation keeps two sessions' records disjoint", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = sessionsRoot("dev02a-c1-p07c-")
		expect(await attach({ sessionId: "dev02a-c1-p07c-one", workspace, sessionsDir, plural: [spec(O1)] })).not.toBeNull()
		expect(await attach({ sessionId: "dev02a-c1-p07c-two", workspace, sessionsDir, plural: [spec(O1)] })).not.toBeNull()
		const names = authorizationRecords(sessionsDir)
		console.log("[P07c] records:", names)
		expect(names.length).toBe(2)
		expect(names.filter((name) => name.startsWith("dev02a-c1-p07c-one"))).toHaveLength(1)
		expect(names.filter((name) => name.startsWith("dev02a-c1-p07c-two"))).toHaveLength(1)
	})

	test("P07d: a MISSING record on a restored session is refused (not re-derived)", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p07d"
		const sessionsDir = sessionsRoot("dev02a-c1-p07d-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		for (const name of authorizationRecords(sessionsDir)) fs.rmSync(path.join(sessionsDir, name), { force: true })
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
		console.log("[P07d] bound with the record deliberately absent:", bound !== null)
		expect(bound).toBeNull()
	})

	test("P07e: a CORRUPT record is refused and never replaced", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p07e"
		const sessionsDir = sessionsRoot("dev02a-c1-p07e-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const names = authorizationRecords(sessionsDir)
		for (const name of names) fs.writeFileSync(path.join(sessionsDir, name), "{ this is not json")
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
		console.log("[P07e] bound with corrupt records:", bound !== null)
		expect(bound).toBeNull()
		// The unusable bytes were NOT silently overwritten.
		for (const name of names) {
			expect(fs.readFileSync(path.join(sessionsDir, name), "utf8")).toBe("{ this is not json")
		}
	})

	test("P07f: record identity is a NAME, never authority for another identity", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p07f"
		const sessionsDir = sessionsRoot("dev02a-c1-p07f-")
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1)] })).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		// O2 was never authorized for this session: its record does not exist, and
		// the restored ledger already requires qualification, so O2 is refused
		// rather than authorized by the neighbouring O1 record.
		// O2 was never authorized for this session, so its record does not exist.
		// It is therefore admitted as a NEW host authorization and acquires its OWN
		// distinct record; the neighbouring O1 record cannot authorize it.
		//
		// ACT-CLINEMM-DEV-02A-C2 (C2, W3.2): the restore now carries O1 TOGETHER
		// WITH O2. Omitting O1 while it is committed and durably authorized is the
		// F04 restoration defect (an obligation re-activated with no authorized
		// producer, which C2 now refuses — see the C2 P06L family), so the scenario
		// must stay inside the conserved contract for this record-scope property to
		// be observable at all. No assertion was weakened.
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
		const names = authorizationRecords(sessionsDir)
		console.log("[P07f] bound:", bound !== null, "records:", names)
		expect(bound).not.toBeNull()
		expect(names.length).toBe(2)
		expect(new Set(names).size).toBe(2)
	})
})

describe("P08 — existing item contract equivalence", () => {
	test("P08a: re-attaching a committed obligation through the OTHER ingress keeps its contract", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p08a"
		const sessionsDir = sessionsRoot("dev02a-c1-p08a-")
		// The obligation is committed AND durably authorized through the LEGACY
		// singular ingress ...
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		// ... and is then restored through the PLURAL ingress with a DIFFERENT
		// trusted contract for the SAME item identity.
		const bound = await attach({
			sessionId,
			workspace,
			sessionsDir,
			plural: [spec(O1, { verificationCondition: CONDITION_ONE_MODIFIED })],
		})
		const condition = committedItem(sessionId, O1)?.verificationCondition
		console.log("[P08a] bound:", bound !== null, "condition:", condition)
		// REQUIRED: the item-ID existence check is not an assurance check. Either
		// the restore is refused, or the ORIGINAL committed contract stands.
		expect(bound === null || condition === CONDITION_ONE).toBe(true)
	})

	test("P08b: a contract-equivalent restore through the same ingress is admitted", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p08b"
		const sessionsDir = sessionsRoot("dev02a-c1-p08b-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		const bound = await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })
		console.log("[P08b] bound on an equivalent restore:", bound !== null)
		expect(bound).not.toBeNull()
		expect(committedItem(sessionId, O1)?.state).not.toBe("verified")
	})
})

describe("P09 — actual product caller reachability", () => {
	test("P09: no MODEL-FACING surface can declare an executable obligation", () => {
		const sourceRoot = path.resolve(__dirname, "../..")
		const offenders: string[] = []
		const walk = (dir: string): void => {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
				const full = path.join(dir, entry.name)
				if (entry.isDirectory()) {
					if (entry.name === "__tests__" || entry.name === "node_modules" || entry.name === "generated") continue
					walk(full)
					continue
				}
				if (!entry.name.endsWith(".ts")) continue
				const text = fs.readFileSync(full, "utf8")
				if (!text.includes("executableObligations")) continue
				offenders.push(path.relative(sourceRoot, full))
			}
		}
		walk(sourceRoot)
		console.log("[P09] files mentioning `executableObligations` outside tests:", offenders)
		// ACT-CLINEMM-DEV-02A-C3 (C3, W6) — THE INVARIANT, NOT A CHARACTERIZATION.
		//
		// The predecessor asserted `offenders` to EQUAL the single identity-boundary
		// file. That turned a HISTORICAL OBSERVATION ("the plural input had no
		// ordinary product caller yet") into a permanent requirement, so it would
		// have failed the moment a trusted product caller supplied the plural set —
		// i.e. it forbade the adoption this ACT exists to enable. The observation is
		// retained in the C1/C2 delivery evidence, not re-asserted here.
		//
		// What must hold is the SECURITY property the ACT preserves: the executable
		// obligation set is authorized ONLY at the authoritative host identity
		// boundary, and NO model-facing surface can declare one. The model-facing
		// ledger tool is therefore never an offender, whatever product callers are
		// added later.
		expect(offenders).not.toContain("sdk/task-work-ledger/ledger-tool.ts")
		// The identity boundary is the authorizing surface, and nothing outside it
		// may be a MODEL-FACING declaration. Every current offender is either that
		// boundary or a host-side composition (never the ledger tool).
		for (const file of offenders) {
			expect(file === "sdk/task-work-ledger/session-host.ts" || !file.includes("ledger-tool")).toBe(true)
		}
	})
})

describe("P09R — plural attach seam reachability (C3 characterization)", () => {
	test("P09R: the plural ingress is exercised at SOURCE level by the C3 fixture", () => {
		// This records the reachability status honestly rather than asserting an
		// absence. A fixture that drives the real attach seam establishes
		// SOURCE-LEVEL integration; it is NOT evidence of ORDINARY PRODUCT ADOPTION,
		// which is reported separately as a tracked limitation of this ACT.
		const c3Fixture = path.resolve(
			__dirname,
			"task-work-ledger.deterministic-execution-verification02a.dev02a-c3.positive-journey.test.ts",
		)
		expect(fs.existsSync(c3Fixture)).toBe(true)
		expect(fs.readFileSync(c3Fixture, "utf8")).toContain("executableObligations")
	})
})

describe("P10 — legacy single-obligation path conservation", () => {
	test("P10a: a FRESH singular activation commits the one executable obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p10a"
		const sessionsDir = sessionsRoot("dev02a-c1-p10a-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1])
		expect(committedItem(sessionId, O1)?.verificationCondition).toBe(CONDITION_ONE)
		expect(committedItem(sessionId, O1)?.state).not.toBe("verified")
	})

	test("P10b: a singular RESTORE with the same oracle is admitted", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p10b"
		const sessionsDir = sessionsRoot("dev02a-c1-p10b-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([O1])
	})

	test("P10c: a singular restore with a MODIFIED oracle is refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p10c"
		const sessionsDir = sessionsRoot("dev02a-c1-p10c-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		fs.writeFileSync(path.join(workspace, "oracle-one.js"), "process.exit(0)\n")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).toBeNull()
	})

	test("P10d: a singular restore with NO durable authorization is refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p10d"
		const sessionsDir = sessionsRoot("dev02a-c1-p10d-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		for (const name of authorizationRecords(sessionsDir)) fs.rmSync(path.join(sessionsDir, name), { force: true })
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).toBeNull()
	})

	test("P10e: an ordinary session with NO executable obligation still activates", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p10e"
		const sessionsDir = sessionsRoot("dev02a-c1-p10e-")
		expect(await attach({ sessionId, workspace, sessionsDir })).not.toBeNull()
		expect(authorizedObligationIds(sessionId)).toEqual([])
		expect(authorizationRecords(sessionsDir)).toEqual([])
	})

	test("P10f: a host-named identity is the ONLY obligation that receives authority", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c1-p10f"
		const sessionsDir = sessionsRoot("dev02a-c1-p10f-")
		// The host authorizes executable verification for an identity the ledger
		// did not previously carry. The incumbent authority rule (measured) is that
		// the HOST-named identity is admitted and committed — host authorization is
		// the authorization — while nothing else acquires a predicate.
		const bound = await attach({ sessionId, workspace, sessionsDir, plural: [spec("never-committed")] })
		console.log("[P10f] bound:", bound !== null, "authorized:", authorizedObligationIds(sessionId))
		expect(bound).not.toBeNull()
		// Exactly the host's named identity: the root objective is never silently
		// converted into an executable obligation.
		expect(authorizedObligationIds(sessionId)).toEqual(["never-committed"])
	})
})
