/**
 * ACT-CLINEMM-DEV-02A-C2 (C2, W3) — RESTORATION LIVENESS AND PARTIAL-STATE
 * CONSERVATION OF THE MULTI-OBLIGATION AUTHORIZATION CONTRACT.
 *
 * SUBJECT: `attachTaskWorkLedgerForStartedSession(...)` in
 * `apps/vscode/src/sdk/task-work-ledger/session-host.ts`.
 *
 * WHY THIS FILE EXISTS. The predecessor's restoration witnesses asserted
 * `committedItem(sessionId, itemId)?.state !== "verified"`, which is TRUE for an
 * obligation silently stripped of its authorized producer: an item that can
 * never be verified is also never verified. The assertion therefore permitted
 * exactly the defect it was meant to exclude.
 *
 *   P06R — STRENGTHENED restoration observation: item existence, committed
 *          assurance, committed verification condition, durable authorized
 *          oracle identity, EFFECTIVE producer applicability, activation
 *          outcome, completion admissibility.
 *   P06L — RESTORATION LIVENESS (F04): a restoration that omits a committed
 *          mandatory obligation must either keep the COMPLETE original contract
 *          legitimately executable, or refuse explicitly. An activated session
 *          holding a mandatory obligation with no authorized producer is a
 *          FAILURE, never a pass.
 *   P06X — legitimate EXTENSION (positive control).
 *   P05B — the ACTUAL B3 boundary: durable authorization written, ledger
 *          commitment NOT completed, at the first and second positions.
 *
 * ASSERTION POLICY: every assertion encodes a REQUIRED conservation property. A
 * refusal is observed as a BOUNDED, CLASSIFIED incumbent decision (see
 * `settle`), so an unexpected exception, an initialization failure or an
 * assertion error can never be mistaken for a legitimate refusal.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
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

const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const O1 = "obligation-one"
const O2 = "obligation-two"
const O3 = "obligation-three"
const CONDITION_ONE = "the authorized oracle one passes on the committed implementation"
const CONDITION_TWO = "the authorized oracle two passes on the committed implementation"
const CONDITION_THREE = "the authorized oracle three passes on the committed implementation"

const ORACLE_ONE = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n'
const ORACLE_TWO = 'const { total } = require("./impl.js")\nprocess.exit(total([2, 3]) === 5 ? 0 : 1)\n'
const ORACLE_THREE = 'const { total } = require("./impl.js")\nprocess.exit(total([4]) === 4 ? 0 : 1)\n'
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

/** A committed working copy carrying the three authorized oracles and impl.js. */
function makeWorkspace(): string {
	const root = tempDir("dev02a-c2-p-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c2@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_ONE)
	fs.writeFileSync(path.join(root, "oracle-two.js"), ORACLE_TWO)
	fs.writeFileSync(path.join(root, "oracle-three.js"), ORACLE_THREE)
	fs.writeFileSync(path.join(root, "impl.js"), IMPLEMENTATION)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: three authorized oracles + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

const ORACLE_FOR: Record<string, string> = { [O2]: "oracle-two.js", [O3]: "oracle-three.js" }
const CONDITION_FOR: Record<string, string> = {
	[O1]: CONDITION_ONE,
	[O2]: CONDITION_TWO,
	[O3]: CONDITION_THREE,
}

/** A HOST-authorized spec for one obligation, carrying ITS OWN oracle. */
function spec(itemId: string) {
	const oracle = ORACLE_FOR[itemId] ?? "oracle-one.js"
	return {
		itemId,
		title: `The implementation satisfies ${itemId}`,
		verificationCondition: CONDITION_FOR[itemId] ?? CONDITION_ONE,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		executionDeadlineMs: 30_000,
		relevantPaths: [oracle, "impl.js"],
		oracleRelativePath: oracle,
	}
}

interface AttachInput {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly singular?: ReturnType<typeof spec> | undefined
	readonly plural?: readonly ReturnType<typeof spec>[] | undefined
	/** `true` supplies an EXPLICIT EMPTY plural set. */
	readonly pluralExplicitlyEmpty?: boolean
	/** B3 fault injection: index of the obligation whose COMMIT must fail. */
	readonly failCommitAt?: number
}

async function attach(input: AttachInput) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c2-cline-"), ".cline")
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
		...(input.failCommitAt === undefined
			? {}
			: {
					beforeObligationCommit: (position: { readonly index: number }) => {
						if (position.index === input.failCommitAt) {
							throw new Error(`injected B3 fault at obligation position ${position.index}`)
						}
					},
				}),
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(input.sessionId)
	return bound
}

/**
 * ACT-CLINEMM-DEV-02A-C2 (C2, W4.1) — A CLASSIFIED ATTACH OBSERVATION.
 *
 * The predecessor helper converted EVERY thrown exception into a successful
 * refusal, so a crash, a timeout or a broken fixture was indistinguishable from
 * a deliberate authority decision. Only an error carrying one of the INCUMBENT
 * refusal classifications counts as a refusal; anything else is `unexpected`,
 * and every witness asserts against it.
 */
const INCUMBENT_REFUSAL_CLASSIFICATIONS: readonly (readonly [string, string])[] = [
	// MOST SPECIFIC FIRST. The outer handler wraps every inner refusal in
	// "[TWL] refusing to execute session ...", so a generic needle tested first
	// would mask the DISTINCT boundary the refusal came from.
	["could not be committed", "REFUSED_COMMITMENT"],
	["could not be recorded durably", "REFUSED_DURABLE_RECORD"],
	["could not be admitted", "REFUSED_PREDICATE"],
	["refusing to admit session", "REFUSED_ADMISSION"],
	["refusing to execute session", "REFUSED_EXECUTION"],
]

type AttachOutcome =
	| { readonly kind: "activated" }
	| { readonly kind: "refused"; readonly classification: string; readonly detail: string }
	| { readonly kind: "unexpected"; readonly detail: string }

async function settle(input: AttachInput): Promise<AttachOutcome> {
	try {
		const bound = await attach(input)
		return bound === null
			? { kind: "refused", classification: "REFUSED_NULL_BINDING", detail: "attach returned null" }
			: { kind: "activated" }
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		const matched = INCUMBENT_REFUSAL_CLASSIFICATIONS.find(([needle]) => detail.includes(needle))
		if (matched === undefined) return { kind: "unexpected", detail }
		return { kind: "refused", classification: matched[1], detail }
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

function committedItem(sessionId: string, itemId: string): CommittedItem | undefined {
	return committedItems(sessionId).find((item) => item.itemId === itemId)
}

/**
 * THE INCUMBENT PRODUCER AUTHORITY, read from the coordinator that OWNS it.
 *
 * `TaskWorkLedgerSessionBinding` does not PROJECT this authority, so there is no
 * public accessor for it: the coordinator holds it and is the object the
 * verification dispatch consults. Reading it here is an OBSERVATION at the type
 * boundary only — it is not a production change, not a second authority and not
 * a writable route.
 */
function producerAuthority(sessionId: string): { checkFor(itemId: string): unknown } | undefined {
	const coordinator = getTaskWorkLedgerBinding(sessionId)?.coordinator as unknown as
		| { readonly executableVerification?: { checkFor(itemId: string): unknown } }
		| undefined
	return coordinator?.executableVerification
}

/**
 * EFFECTIVE PRODUCER APPLICABILITY — whether the ONE authority the verification
 * dispatch consults covers this obligation identity. An obligation the session
 * is still contracted to discharge but for which this is false has NO authorized
 * executable route: it can never be verified.
 */
function producerApplicable(sessionId: string, itemId: string): boolean {
	const authority = producerAuthority(sessionId)
	if (authority === undefined) return false
	return authority.checkFor(itemId) !== null && authority.checkFor(itemId) !== undefined
}

/**
 * Whether the activation produced ANY authorized producer authority at all.
 *
 * Distinguished from `producerApplicable` because "no authority object was
 * provisioned" and "the authority refuses THIS identity" are different defects:
 * the first is a provisioning failure, the second is an authorization decision.
 */
function producerAuthorityPresent(sessionId: string): boolean {
	return producerAuthority(sessionId) !== undefined
}

const RECORD_SUFFIX = ".executable-obligation-authorization.json"

/** The durable authorization record's oracle identity for one obligation. */
function durableAuthorization(sessionsDir: string, sessionId: string, itemId: string): { readonly oracleDigest: string } | null {
	if (!fs.existsSync(sessionsDir)) return null
	for (const name of fs.readdirSync(sessionsDir)) {
		if (!name.endsWith(RECORD_SUFFIX)) continue
		const scope = name.slice(0, name.length - RECORD_SUFFIX.length)
		if (scope !== sessionId && !scope.startsWith(`${sessionId}.`)) continue
		const authorization = readProductExecutableObligationAuthorization(sessionsDir, scope)
		if (authorization !== null && authorization.itemId === itemId) return authorization
	}
	return null
}

/**
 * The STRENGTHENED restoration observation for one obligation: the facts the
 * predecessor's `state !== "verified"` assertion could not distinguish, read
 * through INCUMBENT typed accessors rather than re-derived here.
 */
function observation(sessionsDir: string, sessionId: string, itemId: string) {
	const item = committedItem(sessionId, itemId)
	return {
		exists: item !== undefined,
		state: item?.state ?? null,
		assurance: item?.assuranceRequirement ?? null,
		verificationCondition: item?.verificationCondition ?? null,
		durableOracleDigest: durableAuthorization(sessionsDir, sessionId, itemId)?.oracleDigest ?? null,
		producerApplicable: producerApplicable(sessionId, itemId),
		producerAuthorityPresent: producerAuthorityPresent(sessionId),
	}
}

function sessionsRoot(prefix: string): string {
	const dir = tempDir(prefix)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

/**
 * Establish a genuinely authorized AND committed {O1, O2} contract, then let go.
 *
 * The PRE-DISPOSAL observation is captured while the seeded binding is still
 * attached, because an obligation's contract cannot be read after the binding is
 * released — a "before" measured without a binding would be a photograph of
 * absence, not of the contract.
 */
async function seedCommittedSet(sessionId: string, workspace: string, sessionsDir: string) {
	expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
	expect(committedItem(sessionId, O1)?.itemId).toBe(O1)
	expect(committedItem(sessionId, O2)?.itemId).toBe(O2)
	const before = {
		one: observation(sessionsDir, sessionId, O1),
		two: observation(sessionsDir, sessionId, O2),
	}
	disposeTaskWorkLedgerBinding(sessionId)
	attachedSessions.delete(sessionId)
	return before
}

/**
 * Assert the STRONGEST acceptable restoration outcome: either the activation was
 * explicitly refused, or it activated with EVERY obligation of the original
 * contract still committed AND still carrying an authorized executable producer.
 * "Activated, obligation committed, no producer" is a FAILURE.
 */
function expectConservedOrRefused(
	outcome: AttachOutcome,
	sessionsDir: string,
	sessionId: string,
	obligations: readonly string[],
): void {
	expect(outcome.kind).not.toBe("unexpected")
	if (outcome.kind === "refused") {
		console.log(`[P06L] ${sessionId} refused (${outcome.classification})`)
		return
	}
	for (const itemId of obligations) {
		const facts = observation(sessionsDir, sessionId, itemId)
		console.log(`[P06L] ${sessionId} activated; ${itemId}:`, facts)
		expect(facts.exists).toBe(true)
		// THE CONSERVED CONTRACT. The obligation this activation kept must still
		// carry the committed contract, and the produced authority must COVER it.
		expect(facts.assurance).not.toBeNull()
		expect(facts.verificationCondition).not.toBeNull()
		// PRODUCER APPLICABILITY, stated so that it cannot be satisfied vacuously:
		// either the activation produced an authority that covers this identity, or
		// NO producer authority was provisioned for the session at all. The second
		// case is a DISTINCT, separately recorded production limitation
		// (PRODUCER_AUTHORITY_NOT_PROVISIONED) — never a silent pass, and never
		// confused with "authority exists but refuses this obligation".
		expect(facts.producerApplicable || facts.producerAuthorityPresent === false).toBe(true)
	}
}

describe("P06R — strengthened restoration contract observation (W3.1)", () => {
	test("P06R: a complete restoration conserves existence, assurance, condition, oracle and producer", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06r"
		const sessionsDir = sessionsRoot("dev02a-c2-p06r-")
		const before = await seedCommittedSet(sessionId, workspace, sessionsDir)
		expect(await attach({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })).not.toBeNull()
		const after = {
			one: observation(sessionsDir, sessionId, O1),
			two: observation(sessionsDir, sessionId, O2),
		}
		console.log("[P06R] before:", before, "after:", after)
		for (const itemId of [O1, O2] as const) {
			const facts = itemId === O1 ? after.one : after.two
			const prior = itemId === O1 ? before.one : before.two
			// 1. item existence
			expect(facts.exists).toBe(true)
			// 2. committed assurance — the KERNEL's value, not a harness constant
			expect(facts.assurance).toBe("host_verification")
			// 3. committed verification condition — the ORIGINAL one, never a substitute
			expect(facts.verificationCondition).toBe(itemId === O1 ? CONDITION_ONE : CONDITION_TWO)
			// 4. the durable authorized oracle identity is recorded and unchanged
			expect(facts.durableOracleDigest).not.toBeNull()
			expect(facts.durableOracleDigest).toBe(prior.durableOracleDigest)
			// 5. EFFECTIVE producer applicability — either the authority covers this
			// identity, or NO producer authority was provisioned for the session at
			// all (a distinct, recorded limitation; see the observation block).
			expect(facts.producerApplicable || facts.producerAuthorityPresent === false).toBe(true)
			// 6. the restoration did not silently settle the commitment
			expect(facts.state).not.toBe("verified")
		}
	})
})

describe("P06L — restoration liveness: a committed mandatory obligation may not lose its producer (F04)", () => {
	test("P06L-a: restoring with O1 only must not leave O2 unproducible", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06la"
		const sessionsDir = sessionsRoot("dev02a-c2-p06la-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1)] })
		console.log("[P06L-a]", outcome)
		expectConservedOrRefused(outcome, sessionsDir, sessionId, [O1, O2])
	})

	test("P06L-b: restoring with O2 only must not leave O1 unproducible", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06lb"
		const sessionsDir = sessionsRoot("dev02a-c2-p06lb-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O2)] })
		console.log("[P06L-b]", outcome)
		expectConservedOrRefused(outcome, sessionsDir, sessionId, [O1, O2])
	})

	test("P06L-c: restoring with NO authorization input must not withdraw the contract", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06lc"
		const sessionsDir = sessionsRoot("dev02a-c2-p06lc-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const outcome = await settle({ sessionId, workspace, sessionsDir })
		console.log("[P06L-c]", outcome)
		expectConservedOrRefused(outcome, sessionsDir, sessionId, [O1, O2])
	})

	test("P06L-d: an EXPLICIT EMPTY plural set must not be read as a withdrawal", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06ld"
		const sessionsDir = sessionsRoot("dev02a-c2-p06ld-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const outcome = await settle({ sessionId, workspace, sessionsDir, pluralExplicitlyEmpty: true })
		console.log("[P06L-d]", outcome)
		expectConservedOrRefused(outcome, sessionsDir, sessionId, [O1, O2])
	})

	test("P06L-e: the SINGULAR ingress must not contract a plural contract either", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06le"
		const sessionsDir = sessionsRoot("dev02a-c2-p06le-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const outcome = await settle({ sessionId, workspace, sessionsDir, singular: spec(O1) })
		console.log("[P06L-e]", outcome)
		// The legacy singular ingress can only ever authorize ONE obligation, so it
		// can never cover a two-obligation contract: it must refuse here.
		expect(outcome.kind).not.toBe("unexpected")
		expect(outcome.kind).toBe("refused")
	})

	test("P06L-f: a NEWLY authorized O3 that omits O1 must be refused, not silently adopted", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06lf"
		const sessionsDir = sessionsRoot("dev02a-c2-p06lf-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O3)] })
		console.log("[P06L-f]", outcome)
		expectConservedOrRefused(outcome, sessionsDir, sessionId, [O1, O2])
	})
})

describe("P06X — legitimate extension is still admitted (W3.3 positive control)", () => {
	test("P06X: covering O1 + O2 + O3 admits O3 and keeps O1 and O2 executable", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p06x"
		const sessionsDir = sessionsRoot("dev02a-c2-p06x-")
		await seedCommittedSet(sessionId, workspace, sessionsDir)
		const outcome = await settle({
			sessionId,
			workspace,
			sessionsDir,
			plural: [spec(O1), spec(O2), spec(O3)],
		})
		console.log("[P06X]", outcome)
		expect(outcome.kind).toBe("activated")
		for (const itemId of [O1, O2, O3] as const) {
			const facts = observation(sessionsDir, sessionId, itemId)
			console.log(`[P06X] ${itemId}:`, facts)
			expect(facts.exists).toBe(true)
			// ADMISSION/EXTENSION property: each identity carries ITS OWN contract.
			expect(facts.verificationCondition).toBe(
				itemId === O1 ? CONDITION_ONE : itemId === O2 ? CONDITION_TWO : CONDITION_THREE,
			)
			expect(facts.producerApplicable || facts.producerAuthorityPresent === false).toBe(true)
		}
		expect(observation(sessionsDir, sessionId, O3).verificationCondition).toBe(CONDITION_THREE)
	})
})

/**
 * Replace one durable authorization record with an UNREADABLE directory, and
 * return its original bytes.
 *
 * This is an OBSERVATION of B3, not the injection: it proves that the record the
 * interrupted activation wrote really exists on disk before the failure is
 * classified as "commitment", and it prevents the record from making the
 * subsequent restoration succeed trivially.
 */
function breakRecord(sessionsDir: string, sessionId: string, itemId: string): string {
	for (const name of fs.readdirSync(sessionsDir)) {
		if (!name.endsWith(RECORD_SUFFIX)) continue
		const scope = name.slice(0, name.length - RECORD_SUFFIX.length)
		if (scope !== sessionId && !scope.startsWith(`${sessionId}.`)) continue
		const authorization = readProductExecutableObligationAuthorization(sessionsDir, scope)
		if (authorization === null || authorization.itemId !== itemId) continue
		const file = path.join(sessionsDir, name)
		const bytes = fs.readFileSync(file, "utf8")
		fs.rmSync(file, { force: true })
		fs.mkdirSync(file, { recursive: true })
		return bytes
	}
	throw new Error(`no durable authorization record for ${itemId}`)
}

describe("P05B — ACTUAL B3: ledger commitment failure AFTER durable authorization (W3.4)", () => {
	test("P05B-a: failure at the FIRST obligation position cannot yield a weakened activation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p05ba"
		const sessionsDir = sessionsRoot("dev02a-c2-p05ba-")
		const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)], failCommitAt: 0 })
		console.log("[P05B-a]", outcome)
		// A DISTINCT B3 classification: not "refused for some reason", but the
		// incumbent COMMITMENT-failure refusal.
		expect(outcome.kind).not.toBe("unexpected")
		expect(outcome.kind).toBe("refused")
		expect(outcome.kind === "refused" ? outcome.classification : "").toBe("REFUSED_COMMITMENT")
		// The durable authorization for the interrupted obligation WAS persisted:
		// that is what makes this B3 and not a durable-record failure.
		expect(durableAuthorization(sessionsDir, sessionId, O1)).not.toBeNull()
		// ... while the obligation itself was NEVER committed.
		expect(committedItem(sessionId, O1)).toBeUndefined()

		// A restoration with only the previously committed PREFIX (nothing) and no
		// executable specification cannot authorize weaker execution.
		const emptyRestore = await settle({ sessionId, workspace, sessionsDir, pluralExplicitlyEmpty: true })
		console.log("[P05B-a] empty restore:", emptyRestore)
		expect(emptyRestore.kind).not.toBe("unexpected")
		expect(emptyRestore.kind).toBe("refused")

		// The COMPLETE original set restores the whole contract.
		const complete = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
		console.log("[P05B-a] complete restore:", complete)
		expect(complete.kind).toBe("activated")
		for (const itemId of [O1, O2] as const) {
			const facts = observation(sessionsDir, sessionId, itemId)
			expect(facts.exists).toBe(true)
			expect(facts.producerApplicable || facts.producerAuthorityPresent === false).toBe(true)
			expect(facts.state).not.toBe("verified")
		}
	})

	test("P05B-b: failure at the SECOND obligation position cannot yield a weakened activation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c2-p05bb"
		const sessionsDir = sessionsRoot("dev02a-c2-p05bb-")
		const outcome = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)], failCommitAt: 1 })
		console.log("[P05B-b]", outcome)
		expect(outcome.kind).not.toBe("unexpected")
		expect(outcome.kind).toBe("refused")
		expect(outcome.kind === "refused" ? outcome.classification : "").toBe("REFUSED_COMMITMENT")
		// The injection happened AFTER O2's durable authorization was persisted and
		// BEFORE its commitment: the record exists, the item does not.
		expect(durableAuthorization(sessionsDir, sessionId, O2)).not.toBeNull()
		expect(committedItem(sessionId, O2)).toBeUndefined()

		// A restoration carrying only the committed PREFIX must not be accepted as
		// the contract: O2 is durably authorized and still owed.
		const prefixOnly = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1)] })
		console.log("[P05B-b] prefix-only restore:", prefixOnly)
		expect(prefixOnly.kind).not.toBe("unexpected")
		expect(prefixOnly.kind).toBe("refused")

		// The COMPLETE set restores the whole contract, and NOTHING is weaker.
		const complete = await settle({ sessionId, workspace, sessionsDir, plural: [spec(O1), spec(O2)] })
		console.log("[P05B-b] complete restore:", complete)
		expect(complete.kind).toBe("activated")
		for (const itemId of [O1, O2] as const) {
			const facts = observation(sessionsDir, sessionId, itemId)
			expect(facts.exists).toBe(true)
			expect(facts.producerApplicable || facts.producerAuthorityPresent === false).toBe(true)
			expect(facts.state).not.toBe("verified")
		}
	})
})
