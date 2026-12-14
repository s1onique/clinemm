/**
 * ACT-CLINEMM-DEV-02A-C2 (C2, W4) — ADVERSARIAL WITNESS STRENGTHENING.
 *
 * The predecessor corpus left five bounded witness deficiencies. This file
 * corrects them WITHOUT touching production authority:
 *
 *   F14 ORACLE_SUBSTITUTION_ASSERTION_WRONG_PROPERTY — P03c inferred oracle
 *       conservation from CONDITION-STRING equality. Here the AUTHORIZED ORACLE
 *       IDENTITY is asserted from the durable record's digest against the actual
 *       oracle bytes, so a substituted oracle cannot survive an unchanged
 *       condition string.
 *   F15 NEGATIVE_PRODUCT_REACHABILITY_ENFORCED_AS_INVARIANT — the negative
 *       caller inventory is preserved as a CHARACTERIZATION. It no longer
 *       requires future legitimate product integration to fail a test; what is
 *       asserted is that no MODEL-FACING surface carries the authorization input.
 *   W4.3 identity observer — the mandatory-set witnesses record REQUESTED,
 *       ADMITTED, DURABLE, COMMITTED and PROVISIONED identities separately,
 *       because an identity is not proof of executable assurance.
 *   W4.5 singular-ingress controls — the legacy invariants are exercised through
 *       the ACTUAL singular path, never through a plural input.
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
import { readProductExecutableObligationAuthorization } from "../task-work-ledger/product-executable-obligation-selection"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"

const O1 = "obligation-one"
const O2 = "obligation-two"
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
})

afterEach(() => {
	for (const sessionId of attachedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// ignore
		}
	}
	attachedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// ignore
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[ADMISSION_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function makeWorkspace(): string {
	const root = tempDir("dev02a-c2-w4-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c2@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C2"])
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

function inadmissibleSpec(itemId: string) {
	return spec(itemId, { oracleRelativePath: "../outside-the-working-copy.js" })
}

function sessionsRoot(prefix: string): string {
	const dir = tempDir(prefix)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex")
}

interface AttachInput {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly singular?: ReturnType<typeof spec> | undefined
	readonly plural?: readonly ReturnType<typeof spec>[] | undefined
}

async function attach(input: AttachInput) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c2-w4-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the authorized engineering obligations and report what was observed.",
		mode: "act",
		sessionsDir: input.sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(input.singular === undefined ? {} : { executableObligation: input.singular }),
		...(input.plural === undefined ? {} : { executableObligations: input.plural }),
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(input.sessionId)
	return bound
}

/** Only an INCUMBENT refusal classification is a refusal (C2, W4.1). */
const INCUMBENT_REFUSAL_CLASSIFICATIONS: readonly string[] = [
	"could not be committed",
	"could not be recorded durably",
	"could not be admitted",
	"refusing to admit session",
	"refusing to execute session",
]

type Outcome = { readonly refused: boolean; readonly detail?: string }

async function settle(input: AttachInput): Promise<Outcome> {
	try {
		const bound = await attach(input)
		return { refused: bound === null }
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		if (!INCUMBENT_REFUSAL_CLASSIFICATIONS.some((needle) => detail.includes(needle))) {
			throw new Error(`[W4] UNCLASSIFIED exception is not an authority refusal: ${detail}`)
		}
		return { refused: true, detail }
	}
}

interface CommittedItem {
	readonly itemId?: string
	readonly state?: string
	readonly assuranceRequirement?: string
	readonly verificationCondition?: string
}

function committedItems(sessionId: string): CommittedItem[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) return []
	const model = binding.coordinator.model() as unknown as { items?: CommittedItem[] }
	return Array.isArray(model.items) ? model.items : []
}

function committedIds(sessionId: string, requested: readonly string[]): string[] {
	const present = new Set(committedItems(sessionId).map((item) => String(item.itemId)))
	return requested.filter((itemId) => present.has(itemId)).sort()
}

const RECORD_SUFFIX = ".executable-obligation-authorization.json"

/** The durable authorization identities this sessions directory holds. */
function durableIds(sessionsDir: string, sessionId: string): string[] {
	if (!fs.existsSync(sessionsDir)) return []
	const identities: string[] = []
	for (const name of fs.readdirSync(sessionsDir)) {
		if (!name.endsWith(RECORD_SUFFIX)) continue
		const scope = name.slice(0, name.length - RECORD_SUFFIX.length)
		if (scope !== sessionId && !scope.startsWith(`${sessionId}.`)) continue
		const authorization = readProductExecutableObligationAuthorization(sessionsDir, scope)
		if (authorization !== null) identities.push(authorization.itemId)
	}
	return identities.sort()
}

/** The AUTHORIZED ORACLE DIGEST this session recorded for one obligation. */
function oracleDigestFor(sessionsDir: string, sessionId: string, itemId: string): string | null {
	if (!fs.existsSync(sessionsDir)) return null
	for (const name of fs.readdirSync(sessionsDir)) {
		if (!name.endsWith(RECORD_SUFFIX)) continue
		const scope = name.slice(0, name.length - RECORD_SUFFIX.length)
		if (scope !== sessionId && !scope.startsWith(`${sessionId}.`)) continue
		const authorization = readProductExecutableObligationAuthorization(sessionsDir, scope)
		if (authorization !== null && authorization.itemId === itemId) return authorization.oracleDigest
	}
	return null
}

/**
 * The provisioned predicate identities the activation actually produced.
 *
 * The authority is NOT projected by `TaskWorkLedgerSessionBinding`; the
 * coordinator owns it and is what the verification dispatch consults. The cast
 * is an observation at the type boundary only — no production change.
 */
function provisionedIds(sessionId: string, requested: readonly string[]): string[] {
	const coordinator = getTaskWorkLedgerBinding(sessionId)?.coordinator as unknown as
		| { readonly executableVerification?: { checkFor(itemId: string): unknown } }
		| undefined
	const authority = coordinator?.executableVerification
	if (authority === undefined) return []
	return requested.filter((itemId) => authority.checkFor(itemId) != null).sort()
}

/**
 * W4.3 — THE FIVE SEPARATE IDENTITY SETS.
 *
 * An item identity is not proof of executable assurance, so the mandatory-set
 * witnesses record each stage independently instead of inferring one from
 * another.
 */
function identitySets(sessionsDir: string, sessionId: string, requested: readonly string[], admitted: readonly string[]) {
	return {
		REQUESTED_IDENTITIES: [...requested].sort(),
		ADMITTED_IDENTITIES: [...admitted].sort(),
		DURABLE_AUTHORIZATION_IDENTITIES: durableIds(sessionsDir, sessionId),
		COMMITTED_MANDATORY_EXECUTABLE_IDENTITIES: committedIds(sessionId, requested),
		PROVISIONED_PREDICATE_IDENTITIES: provisionedIds(sessionId, requested),
	}
}

describe("P02M — the five identity sets of a mandatory request (W4.3)", () => {
	test("P02M-a: a mixed-validity request leaves NO durable, committed or provisioned identity", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p02ma"
		const sessionsDir = sessionsRoot("dev02a-c2-p02ma-")
		const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1), inadmissibleSpec(O2)] })
		const sets = identitySets(sessionsDir, sessionId, [O1, O2], [])
		console.log("[P02M-a]", outcome, sets)
		// The trusted set is all-or-nothing: refusing must leave no half state.
		expect(outcome.refused).toBe(true)
		expect(sets.REQUESTED_IDENTITIES).toEqual([O1, O2].sort())
		expect(sets.ADMITTED_IDENTITIES).toEqual([])
		expect(sets.DURABLE_AUTHORIZATION_IDENTITIES).toEqual([])
		expect(sets.COMMITTED_MANDATORY_EXECUTABLE_IDENTITIES).toEqual([])
		expect(sets.PROVISIONED_PREDICATE_IDENTITIES).toEqual([])
	})

	test("P02M-b: a fully valid request carries the SAME identities through every stage", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p02mb"
		const sessionsDir = sessionsRoot("dev02a-c2-p02mb-")
		const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
		expect(outcome.refused).toBe(false)
		const sets = identitySets(sessionsDir, sessionId, [O1, O2], [O1, O2])
		console.log("[P02M-b]", sets)
		expect(sets.ADMITTED_IDENTITIES).toEqual([O1, O2].sort())
		expect(sets.DURABLE_AUTHORIZATION_IDENTITIES).toEqual([O1, O2].sort())
		expect(sets.COMMITTED_MANDATORY_EXECUTABLE_IDENTITIES).toEqual([O1, O2].sort())
		// PROVISIONED is a SEPARATE fact: every provisioned predicate must belong to
		// an admitted identity, never to one the host did not authorize.
		for (const itemId of sets.PROVISIONED_PREDICATE_IDENTITIES) {
			expect(sets.ADMITTED_IDENTITIES).toContain(itemId)
		}
	})
})

describe("P03C2 — ORACLE IDENTITY, not condition-string equality (F14)", () => {
	test("P03C2: the durable oracle digest identifies the AUTHORIZED oracle's own bytes", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p03c2"
		const sessionsDir = sessionsRoot("dev02a-c2-p03c2-")
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1)] })).not.toBeNull()
		const committed = committedItems(sessionId).find((item) => item.itemId === O1)
		const digest = oracleDigestFor(sessionsDir, sessionId, O1)
		console.log("[P03C2] committed:", committed, "oracle digest:", digest)
		// The AUTHORIZED ORACLE IDENTITY is the digest of the oracle the host named.
		expect(digest).toBe(sha256(ORACLE_ONE))
		// ... and it is NOT the digest of the other trusted oracle, so an unchanged
		// condition string could never have distinguished them.
		expect(digest).not.toBe(sha256(ORACLE_TWO))
		// The committed condition is the authorized one, independently of the digest.
		expect(committed?.verificationCondition).toBe(CONDITION_ONE)
	})

	test("P03C2-b: a same-identity substitution with a DIFFERENT oracle is refused and the digest is conserved", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p03c2b"
		const sessionsDir = sessionsRoot("dev02a-c2-p03c2b-")
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1)] })).not.toBeNull()
		const originalDigest = oracleDigestFor(sessionsDir, sessionId, O1)
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		// SAME condition string, DIFFERENT oracle: the predecessor's condition-string
		// assertion could not see this substitution at all.
		const outcome = await settle({
			sessionId,
			workspace,
			sessionsDir,
			plural: [spec(O1, { oracleRelativePath: "oracle-two.js", argv: ["oracle-two.js"] })],
		})
		const afterDigest = oracleDigestFor(sessionsDir, sessionId, O1)
		console.log("[P03C2-b]", outcome, "before:", originalDigest, "after:", afterDigest)
		expect(outcome.refused).toBe(true)
		expect(afterDigest).toBe(originalDigest)
		expect(afterDigest).not.toBe(sha256(ORACLE_TWO))
	})
})

describe("P09C — reachability as CHARACTERIZATION, not invariant (F15)", () => {
	test("P09C: the caller inventory is recorded, and no MODEL-FACING surface carries it", () => {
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
		// THE HISTORICAL NEGATIVE OBSERVATION IS PRESERVED AS A MEASUREMENT, not as
		// a requirement that future legitimate product integration must fail.
		const reachability = {
			PRODUCT_CALLER_REACHABILITY: offenders.filter((file) => !file.includes("session-host")).length > 0,
			PRODUCTION_ACTIVATION_REACHABILITY: offenders.length > 0,
			MODEL_FACING_VERIFICATION_REACHABILITY: offenders.some((file) => file.includes("ledger-tool")),
			INVENTORY: offenders,
		}
		console.log("[P09C] reachability characterization:", reachability)
		expect(Array.isArray(offenders)).toBe(true)
		// THE DURABLE INVARIANT THAT DOES NOT EXPIRE: the MODEL-CALLABLE tool surface
		// must never carry an executable-authorization input. Product adoption is
		// free to grow; model-facing authority is not.
		expect(reachability.MODEL_FACING_VERIFICATION_REACHABILITY).toBe(false)
	})
})

describe("P10S — the ACTUAL singular ingress (W4.5)", () => {
	test("P10S-a: a fresh SINGULAR activation commits one obligation under the LEGACY record name", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p10sa"
		const sessionsDir = sessionsRoot("dev02a-c2-p10sa-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		// The singular ingress never touches the plural input, so this is an
		// INDEPENDENT control for the legacy contract.
		expect(committedIds(sessionId, [O1, O2])).toEqual([O1])
		expect(committedItems(sessionId).find((item) => item.itemId === O1)?.verificationCondition).toBe(CONDITION_ONE)
		expect(fs.existsSync(path.join(sessionsDir, `${sessionId}${RECORD_SUFFIX}`))).toBe(true)
		expect(durableIds(sessionsDir, sessionId)).toEqual([O1])
	})

	test("P10S-b: a singular RESTORE with the same oracle is admitted", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p10sb"
		const sessionsDir = sessionsRoot("dev02a-c2-p10sb-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		const digest = oracleDigestFor(sessionsDir, sessionId, O1)
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		const outcome = await settle({ sessionId, workspace, sessionsDir, singular: spec(O1) })
		console.log("[P10S-b]", outcome)
		expect(outcome.refused).toBe(false)
		expect(oracleDigestFor(sessionsDir, sessionId, O1)).toBe(digest)
	})

	test("P10S-c: a singular restore against MODIFIED oracle bytes is refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p10sc"
		const sessionsDir = sessionsRoot("dev02a-c2-p10sc-")
		expect(await attach({ sessionId, workspace, sessionsDir, singular: spec(O1) })).not.toBeNull()
		const digest = oracleDigestFor(sessionsDir, sessionId, O1)
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		fs.writeFileSync(path.join(workspace, "oracle-one.js"), "process.exit(0)\n")
		const outcome = await settle({ sessionId, workspace, sessionsDir, singular: spec(O1) })
		console.log("[P10S-c]", outcome)
		expect(outcome.refused).toBe(true)
		expect(oracleDigestFor(sessionsDir, sessionId, O1)).toBe(digest)
	})

	test("P10S-d: the singular ingress cannot cover a TWO-obligation contract", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p10sd"
		const sessionsDir = sessionsRoot("dev02a-c2-p10sd-")
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		expect(durableIds(sessionsDir, sessionId)).toEqual([O1, O2].sort())
		disposeTaskWorkLedgerBinding(sessionId)
		attachedSessions.delete(sessionId)
		const outcome = await settle({ sessionId, workspace, sessionsDir, singular: spec(O1) })
		console.log("[P10S-d]", outcome)
		// The legacy ingress authorizes ONE obligation, so it can never conserve a
		// two-obligation contract: it must refuse rather than contract the set.
		expect(outcome.refused).toBe(true)
	})
})
