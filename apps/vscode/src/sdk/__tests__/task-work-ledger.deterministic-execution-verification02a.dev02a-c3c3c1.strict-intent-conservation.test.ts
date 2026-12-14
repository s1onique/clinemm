/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W1) — STRICT COMPLETE-INTENT LOSS
 * CONSERVATION AND GENUINE LEGACY COMPATIBILITY (F37).
 *
 * THE INVARIANT THE PREDECESSOR DID NOT ASSERT
 * --------------------------------------------
 * I01 asked only whether an obligation that BOTH remains in the durable ledger AND
 * lacks a supplied predicate was covered. That misses disappearance: an obligation
 * that was part of the host's ORIGINAL trusted set, was never committed because
 * the admission was interrupted, and whose only durable evidence was the
 * complete-intent record, silently left the trusted set when the intent record was
 * deleted. Measured at ENTRY against the predecessor: after
 * `Publish O1+O2 -> commit O1 -> delete intent -> restore O1`, the restoration was
 * ADMITTED (`{"admitted":true}`) while the host's O1+O2 contract had vanished.
 *
 * These witnesses are STRICT: an activation that proceeds must either have been
 * refused, or must INDEPENDENTLY reconstitute the complete original contract (the
 * durable declaration's identity). Covering every surviving ledger item is NOT
 * sufficient authority.
 *
 * FAMILIES
 *   S-I01  original intent lost after PARTIAL admission      -> must be REFUSED
 *   S-I02  original intent lost after FULL commitment        -> subset refused,
 *                                                             complete admitted
 *   S-I03  intent AND O2's record lost after full commitment -> REFUSED
 *   S-I04  missing intent with surviving post-intent provenance -> REFUSED
 *   S-I05  a corrupted/foreign declaration and intent -> fail closed
 *   L01-L06 genuine legacy compatibility: records only, plural-era intent without
 *          a declaration, extra obligations, substitution refusal, missing and
 *          corrupt legacy records
 *   F01    genuine fresh empty-set admission stays lawful
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real attach seam, real durable
 * records on a real sessions directory, real compiled Elm kernel.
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
	classifyProductExecutableObligationSetIntentProvenance,
	readProductExecutableObligationSetDeclarationState,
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

const O1 = "c3c3c1-strict-obligation-one"
const O2 = "c3c3c1-strict-obligation-two"
const O3 = "c3c3c1-strict-obligation-three"
const RECORD_SUFFIX = ".executable-obligation-authorization.json"
const INTENT_SUFFIX = ".executable-obligation-set.json"
const DECLARATION_SUFFIX = ".executable-obligation-set.declared.json"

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
const ORACLE_THREE = 'const { total } = require("./impl.js")\nprocess.exit(total([4, 5]) === 9 ? 0 : 1)\n'

function makeWorkspace(): string {
	const root = tempDir("dev02a-c3c3c1-strict-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3c3c1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3-C3-C1"])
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

function oracleFor(itemId: string): string {
	if (itemId === O2) return "oracle-two.js"
	if (itemId === O3) return "oracle-three.js"
	return "oracle-one.js"
}

function specFor(itemId: string) {
	const oracle = oracleFor(itemId)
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
	readonly singular?: ReturnType<typeof specFor> | undefined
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
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c3c1-cline-"), ".cline")
	// EXACTLY ONE authorization input may be supplied: the incumbent ambiguity gate
	// refuses both together. A singular fixture therefore omits the plural array.
	const authorizationInput =
		options.singular !== undefined
			? { executableObligation: options.singular }
			: { executableObligations: options.items.map(specFor) }
	try {
		const bound = await attachTaskWorkLedgerForStartedSession({
			sessionId: options.sessionId,
			objective: "Carry out the authorized engineering obligations and report what was observed.",
			mode: "act",
			sessionsDir: options.sessionsDir,
			workspaceRoots: [options.workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: options.requirement ?? TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			...authorizationInput,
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

function declarationPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}${DECLARATION_SUFFIX}`)
}

function durableIntent(sessionsDir: string, sessionId: string): string[] | undefined {
	const state = readProductExecutableObligationSetIntentState(sessionsDir, sessionId)
	return state.kind === "recorded" ? state.intent.obligations.map((entry) => entry.itemId) : undefined
}

function durableLedgerCommitted(sessionsDir: string, sessionId: string): string[] {
	const sidecar = path.join(sessionsDir, `${sessionId}.work-ledger.json`)
	if (!fs.existsSync(sidecar)) return []
	const parsed = JSON.parse(fs.readFileSync(sidecar, "utf8")) as {
		items?: { itemId?: string; assuranceRequirement?: string }[]
	}
	return (parsed.items ?? [])
		.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => item.itemId ?? "<missing>")
		.sort()
}

function declarationDigest(sessionsDir: string, sessionId: string): string | "absent" | "invalid" {
	const state = readProductExecutableObligationSetDeclarationState(sessionsDir, sessionId)
	return state.kind === "declared" ? state.setDigest : state.kind
}

async function seed(sessionId: string, workspace: string, sessionsDir: string, items: readonly string[]) {
	const outcome = await settleAttach({ sessionId, workspace, sessionsDir, items })
	expect(outcome).toMatchObject({ admitted: true })
	release(sessionId)
}

/**
 * STRICT: an admitted activation must INDEPENDENTLY reconstitute the original
 * contract, not merely cover the surviving ledger items.
 */
function expectStrictConservation(
	outcome: { admitted: boolean; detail?: string },
	sessionsDir: string,
	sessionId: string,
	original: readonly string[],
	label: string,
): void {
	const intent = durableIntent(sessionsDir, sessionId)
	const digest = declarationDigest(sessionsDir, sessionId)
	console.log(
		`[${label}] outcome=${JSON.stringify(outcome)} declaration=${digest === "absent" || digest === "invalid" ? digest : digest.slice(0, 12)} intent=${JSON.stringify(intent ?? null)} original=${JSON.stringify([...original].sort())}`,
	)
	if (!outcome.admitted) return
	// An admitted activation must carry the whole ORIGINAL set, not a surviving prefix.
	expect([...(intent ?? [])].sort()).toEqual([...original].sort())
}
describe("S-I01 — the original O1+O2 contract lost after PARTIAL admission", () => {
	test("S-I01: deleting the complete intent after a partial admission must REFUSE an O1-only restoration", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3c1-si01-")
		const sessionId = "dev02a-c3c3c1-si01"
		const original = [O1, O2]
		const interrupted = await settleAttach({
			sessionId,
			workspace,
			sessionsDir,
			items: original,
			beforeObligationRecord: (position) => {
				if (position.index === 1) throw new Error("fixture: interrupted before the O2 record")
			},
		})
		expect(interrupted.admitted).toBe(false)
		release(sessionId)
		// INDEPENDENT record of the original trusted set: taken from the durable
		// contract BEFORE anything is deleted, so it can never be derived from the
		// surviving ledger afterwards.
		const ORIGINAL_DURABLY_ESTABLISHED_SET = durableIntent(sessionsDir, sessionId)
		const declarationBefore = declarationDigest(sessionsDir, sessionId)
		console.log(
			`[S-I01] ORIGINAL_DURABLY_ESTABLISHED_SET=${JSON.stringify(ORIGINAL_DURABLY_ESTABLISHED_SET)} DECLARATION=${declarationBefore === "absent" || declarationBefore === "invalid" ? declarationBefore : declarationBefore.slice(0, 12)}`,
		)
		expect(ORIGINAL_DURABLY_ESTABLISHED_SET).toEqual([O1, O2].sort())
		expect(declarationBefore).not.toBe("absent")
		// Lose ONLY the complete-intent record.
		fs.rmSync(intentPath(sessionsDir, sessionId))
		const SURVIVING_INTENT = durableIntent(sessionsDir, sessionId)
		const SURVIVING_AUTHORIZATION_RECORDS = persistedItemIds(sessionsDir)
		const SURVIVING_LEDGER_COMMITMENTS = durableLedgerCommitted(sessionsDir, sessionId)
		const provenance = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
		console.log(
			`[S-I01] SURVIVING_INTENT=${JSON.stringify(SURVIVING_INTENT ?? null)} SURVIVING_AUTHORIZATION_RECORDS=${JSON.stringify(SURVIVING_AUTHORIZATION_RECORDS)} SURVIVING_LEDGER_COMMITMENTS=${JSON.stringify(SURVIVING_LEDGER_COMMITMENTS)} POST_INTENT_LOSS_PROVENANCE=${provenance.kind}`,
		)
		expect(SURVIVING_INTENT).toBeUndefined()
		expect(SURVIVING_AUTHORIZATION_RECORDS).toEqual([O1])
		expect(provenance.kind).toBe("complete_intent_lost")
		// (i) The contraction the predecessor ADMITTED. STRICTLY: it must be refused.
		const onlyOne = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		expectStrictConservation(onlyOne, sessionsDir, sessionId, original, "S-I01 O1-only")
		expect(onlyOne.admitted).toBe(false)
		// The refusal is the activation gate's own refusal (a null binding), and the
		// durable declaration is untouched by it: the whole original contract is still
		// required.
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
		expect(declarationDigest(sessionsDir, sessionId)).not.toBe("absent")
		release(sessionId)
		// (ii) Authorizing nothing at all must also be refused.
		const neither = await settleAttach({ sessionId, workspace, sessionsDir, items: [] })
		expectStrictConservation(neither, sessionsDir, sessionId, original, "S-I01 neither")
		expect(neither.admitted).toBe(false)
		release(sessionId)
		// (iii) The COMPLETE original authorization must still recover.
		const complete = await settleAttach({ sessionId, workspace, sessionsDir, items: original })
		expectStrictConservation(complete, sessionsDir, sessionId, original, "S-I01 complete")
		expect(complete.admitted).toBe(true)
		// The lost intent record was re-established with the whole original contract.
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2].sort())
	}, 300_000)
})

describe("S-I02 — the original O1+O2 contract lost after FULL commitment", () => {
	test("S-I02: a deleted intent with both records intact refuses a subset and admits the complete set", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3c1-si02-")
		const sessionId = "dev02a-c3c3c1-si02"
		const original = [O1, O2]
		await seed(sessionId, workspace, sessionsDir, original)
		const established = durableIntent(sessionsDir, sessionId)
		expect(established).toEqual([O1, O2].sort())
		fs.rmSync(intentPath(sessionsDir, sessionId))
		const provenance = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
		console.log(
			`[S-I02] SURVIVING_INTENT=${JSON.stringify(durableIntent(sessionsDir, sessionId) ?? null)} RECORDS=${JSON.stringify(persistedItemIds(sessionsDir))} PROVENANCE=${provenance.kind}`,
		)
		expect(provenance.kind).toBe("complete_intent_lost")
		const subset = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		expectStrictConservation(subset, sessionsDir, sessionId, original, "S-I02 subset")
		expect(subset.admitted).toBe(false)
		release(sessionId)
		const complete = await settleAttach({ sessionId, workspace, sessionsDir, items: original })
		expectStrictConservation(complete, sessionsDir, sessionId, original, "S-I02 complete")
		expect(complete.admitted).toBe(true)
	}, 300_000)
})

describe("S-I03 — the intent AND one individual record lost after full commitment", () => {
	test("S-I03: intent + O2 record deleted must refuse an O1-only activation", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3c1-si03-")
		const sessionId = "dev02a-c3c3c1-si03"
		const original = [O1, O2]
		await seed(sessionId, workspace, sessionsDir, original)
		fs.rmSync(intentPath(sessionsDir, sessionId))
		const o2Record = records(sessionsDir).find((name) => {
			try {
				const parsed = JSON.parse(fs.readFileSync(path.join(sessionsDir, name), "utf8")) as { itemId?: unknown }
				return parsed.itemId === O2
			} catch {
				return false
			}
		})
		expect(o2Record).toBeDefined()
		fs.rmSync(path.join(sessionsDir, o2Record as string))
		console.log(
			`[S-I03] SURVIVING=${JSON.stringify({ intent: durableIntent(sessionsDir, sessionId) ?? null, records: persistedItemIds(sessionsDir), ledger: durableLedgerCommitted(sessionsDir, sessionId), provenance: classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId).kind })}`,
		)
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [O1] })
		expectStrictConservation(restored, sessionsDir, sessionId, original, "S-I03 O1-only")
		expect(restored.admitted).toBe(false)
	}, 300_000)
})

describe("S-I04 — a post-intent session that lost its intent is never mistaken for legacy", () => {
	test("S-I04: a session whose declaration survives but whose intent is gone is refused on a partial restore", () => {
		const sessionsDir = tempDir("dev02a-c3c3c1-si04-")
		const sessionId = "dev02a-c3c3c1-si04"
		const original = [O1, O2]
		// Establish the durable contract through the REAL writer.
		recordProductExecutableObligationSetIntent(sessionsDir, sessionId, {
			sessionId,
			obligations: original.map((itemId) => ({
				itemId,
				oracleDigest: `oracle-digest:${itemId}`,
				contractDigest: `contract-digest:${itemId}`,
			})),
		})
		expect(declarationDigest(sessionsDir, sessionId)).toMatch(/^[0-9a-f]{64}$/)
		fs.rmSync(intentPath(sessionsDir, sessionId))
		const provenance = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
		console.log(`[S-I04] provenance=${provenance.kind} detail=${provenance.detail}`)
		// POST-INTENT LOSS is distinguished from genuine legacy absence.
		expect(provenance.kind).toBe("complete_intent_lost")
		expect(provenance.kind).not.toBe("genuine_pre_intent_legacy_session")
		// A declaration that names another session is not this session's authority.
		const foreignSession = "dev02a-c3c3c1-si04-foreign"
		fs.copyFileSync(declarationPath(sessionsDir, sessionId), declarationPath(sessionsDir, foreignSession))
		const foreign = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, foreignSession)
		console.log(`[S-I04] foreign declaration provenance=${foreign.kind} detail=${foreign.detail}`)
		expect(foreign.kind).toBe("authorization_state_unknown")
	})

	test("S-I05: a corrupt declaration fails closed and is never read as absence", () => {
		const sessionsDir = tempDir("dev02a-c3c3c1-si05-")
		const sessionId = "dev02a-c3c3c1-si05"
		fs.writeFileSync(declarationPath(sessionsDir, sessionId), "{ not json")
		const provenance = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
		console.log(`[S-I05] corrupt declaration provenance=${provenance.kind}`)
		expect(provenance.kind).toBe("authorization_state_unknown")
		// The writer refuses to replace an unusable declaration.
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
		expect(fs.readFileSync(declarationPath(sessionsDir, sessionId), "utf8")).toBe("{ not json")
	})
})

describe("L01-L02 — genuine legacy shapes are conserved, not treated as loss", () => {
	test("L01: a genuine pre-intent SINGULAR session with a valid record still restores", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3c1-l01-")
		const sessionId = "dev02a-c3c3c1-l01"
		// The SINGULAR ingress is a real production shape that never declares a
		// complete set: it records ONE per-obligation authorization at the bare
		// session scope. It is therefore a GENUINE legacy session, produced by the
		// actual implementation rather than by deleting an intent record.
		const first = await settleAttach({ sessionId, workspace, sessionsDir, items: [], singular: specFor(O1) })
		expect(first).toMatchObject({ admitted: true })
		release(sessionId)
		const provenance = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
		console.log(
			`[L01] durable=${JSON.stringify({ intent: durableIntent(sessionsDir, sessionId) ?? null, declaration: declarationDigest(sessionsDir, sessionId), records: persistedItemIds(sessionsDir) })} provenance=${provenance.kind}`,
		)
		// GENUINE LEGACY: no complete intent was ever declared.
		expect(provenance.kind).toBe("genuine_pre_intent_legacy_session")
		expect(durableIntent(sessionsDir, sessionId)).toBeUndefined()
		expect(persistedItemIds(sessionsDir)).toEqual([O1])
		// Legitimate equivalent contract restoration.
		const restored = await settleAttach({ sessionId, workspace, sessionsDir, items: [], singular: specFor(O1) })
		console.log(`[L01] singular legacy restoration=${JSON.stringify(restored)}`)
		expect(restored).toMatchObject({ admitted: true })
	}, 300_000)

	test("L02: a predecessor-era plural INTENT without a declaration is established and migrated", async () => {
		// The workspace fixture is created for its side effect (a real git subject
		// registered for cleanup); this witness never commits an obligation into it.
		const _workspace = makeWorkspace()
		const sessionsDir = tempDir("dev02a-c3c3c1-l02-")
		const sessionId = "dev02a-c3c3c1-l02"
		// A HISTORICAL-FORMAT fixture: the exact bytes the C3-C3 predecessor writer
		// produced for a plural session (sessionId + the canonical obligation list,
		// no declaration). This is a format-compatibility control, NOT a synthesized
		// absence: nothing was deleted from a session this implementation created.
		const obligations = [O1, O2]
			.map((itemId) => ({
				itemId,
				oracleDigest: `oracle-digest:${itemId}`,
				contractDigest: `contract-digest:${itemId}`,
			}))
			.sort((a, b) => (a.itemId < b.itemId ? -1 : 1))
		fs.mkdirSync(sessionsDir, { recursive: true })
		fs.writeFileSync(intentPath(sessionsDir, sessionId), `${JSON.stringify({ sessionId, obligations })}\n`)
		const provenance = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
		console.log(
			`[L02] predecessor-era intent provenance=${provenance.kind} declaration=${declarationDigest(sessionsDir, sessionId)}`,
		)
		expect(provenance.kind).toBe("session_expecting_complete_intent")
		expect(provenance.kind).not.toBe("complete_intent_lost")
		// The writer migrates the missing declaration from the durable intent.
		recordProductExecutableObligationSetIntent(sessionsDir, sessionId, { sessionId, obligations })
		expect(declarationDigest(sessionsDir, sessionId)).toMatch(/^[0-9a-f]{64}$/)
		const after = classifyProductExecutableObligationSetIntentProvenance(sessionsDir, sessionId)
		expect(after.kind).toBe("session_expecting_complete_intent")
		// The historical fixture is untouched by the migration.
		expect(durableIntent(sessionsDir, sessionId)).toEqual([O1, O2].sort())
	})
})
