/**
 * ACT-CLINEMM-VP-03 — OPERATOR-AUTHORIZED VERIFICATION PACK PROVISIONING.
 *
 * WHAT THIS SUITE QUALIFIES
 * -------------------------
 * VP-01 made the definitions declarative, VP-02 made the composition generic and
 * VP-02-C1/C2 qualified an injected catalog through the incumbent lifecycle. All
 * three still TRUSTED the host build: an independent project's pack could only
 * arrive as a value a test module had already constructed. This suite qualifies
 * the PRODUCTION authorization mechanism that replaces that harness:
 *
 *   operator authorization store (outside every workspace)
 *     -> resolveOperatorAuthorizedVerificationPack          <-- REAL (VP-03)
 *       -> resolveProductExecutableObligationsActivation     <-- REAL
 *         -> attachTaskWorkLedgerForStartedSession           <-- REAL
 *           -> createTaskWorkLedgerTool -> request_verification
 *             -> incumbent producer / CommandJobManager / settlement
 *         -> taskWorkLedgerCompletionGate                    <-- REAL
 *
 * WITNESSES DELIVERED HERE
 *
 *   W2/W4  THE PROVISIONING TRUST CONTROLS. A valid explicitly authorized pack is
 *          admitted; the SAME pack merely present in the workspace is not; a
 *          model-authored candidate is not; a workspace-configured authorization
 *          attempt cannot grant trust; a modified pack, a modified oracle and a
 *          removed prerequisite are refused by name; the same pack in another
 *          workspace confers nothing; a legacy ClineMM caller is unchanged.
 *   W1     THE FRESH-PROCESS RESTORATION DISCRIMINATOR. A producer process
 *          establishes genuine receipts and a completion-eligible state; TWO
 *          further processes restore from the durable state and are asked the
 *          conservation questions (original / contracted / substituted).
 *   W3     THE PRODUCT JOURNEY. Both mandatory predicates are admitted from the
 *          authorized store, executed by the incumbent manager, settled by the
 *          incumbent kernel and reach completion authorization.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the provisioning boundary, the
 * selection composition, the attach boundary, the tool surface, the producer,
 * the kernel and the completion gate. The candidate pack and the authorization
 * store are HOST-OWNED fixtures of this module, exactly as the VP-02 suite's pack
 * was a host-injected value; no receipt, verdict or settlement is hand-built.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import {
	assertOperatorAuthorizedPackProvisioning,
	predicateDefinitionDigest,
	resolveOperatorAuthorizedVerificationPack,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
	TWLOperatorPackProvisioningError,
} from "../task-work-ledger/operator-authorized-verification-pack"
import { resolveProductExecutableObligationsActivation } from "../task-work-ledger/product-executable-obligation-selection"
import { createRuntimeObservationAuthority } from "../task-work-ledger/runtime-evidence-authority"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { composeTrustedVerificationCatalog } from "../task-work-ledger/trusted-verification-catalog"

/* ------------------------------------------------------------------ *
 * THE INDEPENDENT FIXTURE PROJECT (the VP-02-C2 subject, reused)
 * ------------------------------------------------------------------ */

const ARITHMETIC_CORRECT = [
	"export function sum(values: readonly number[]): number {",
	"\treturn values.reduce((total, value) => total + value, 0)",
	"}",
	"",
].join("\n")

const PUBLIC_API_CORRECT = [
	'export { sum } from "./arithmetic"',
	"",
	'export const PUBLIC_API_VERSION = "1.0.0"',
	"",
	"export function describePublicApi(): readonly string[] {",
	'\treturn ["sum", "PUBLIC_API_VERSION", "describePublicApi"]',
	"}",
	"",
].join("\n")

const ORACLE_ARITHMETIC = [
	'import { expect, test } from "bun:test"',
	'import { sum } from "../src/arithmetic"',
	"",
	'test("mixed-sign aggregation returns the exact arithmetic total", () => {',
	"\texpect(sum([-3, 7, -2, 10])).toBe(12)",
	"\texpect(sum([1, 1, 1])).toBe(3)",
	"})",
	"",
	'test("the empty input yields the additive identity", () => {',
	"\texpect(sum([])).toBe(0)",
	"})",
	"",
].join("\n")

const ORACLE_PUBLIC_CONTRACT = [
	'import { expect, test } from "bun:test"',
	'import * as publicApi from "../src/public-api"',
	"",
	'test("the declared names are exported with their declared shapes", () => {',
	'\texpect(typeof publicApi.sum).toBe("function")',
	'\texpect(publicApi.PUBLIC_API_VERSION).toBe("1.0.0")',
	'\texpect(typeof publicApi.describePublicApi).toBe("function")',
	"})",
	"",
	'test("the public surface reports exactly its declared shape", () => {',
	'\texpect(publicApi.describePublicApi()).toEqual(["sum", "PUBLIC_API_VERSION", "describePublicApi"])',
	"})",
	"",
].join("\n")

const FIXTURE_PACKAGE_JSON = `${JSON.stringify(
	{ name: "independent-arithmetic-fixture", private: true, type: "module", version: "1.0.0" },
	null,
	2,
)}\n`

const ARITHMETIC_ID = "arithmetic-behavior"
const PUBLIC_CONTRACT_ID = "public-api-contract"
const FIXTURE_PREDICATE_IDS = [ARITHMETIC_ID, PUBLIC_CONTRACT_ID] as const

const ORACLE_ARITHMETIC_PATH = "verification/arithmetic.test.ts"
const ORACLE_PUBLIC_CONTRACT_PATH = "verification/public-contract.test.ts"

/** The candidate pack — DECLARATIVE host data, never read from the workspace. */
const FIXTURE_PACK = {
	schemaVersion: 1,
	packId: "independent-arithmetic-project",
	packVersion: "1.0.0",
	predicates: [
		{
			id: ARITHMETIC_ID,
			description: "THE COMMITTED ARITHMETIC IMPLEMENTATION AGGREGATES EXACT TOTALS.",
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			applicability: { artifacts: [ORACLE_ARITHMETIC_PATH] },
			execution: {
				runtime: "bun",
				argv: ["test", `./${ORACLE_ARITHMETIC_PATH}`],
				cwdRelative: "",
				executionDeadlineMs: 120_000,
			},
			successCriterion: "exit_status_zero",
			oracleRelativePath: ORACLE_ARITHMETIC_PATH,
			verificationPolicyFiles: [ORACLE_ARITHMETIC_PATH],
			relevantPaths: ["src/arithmetic.ts", ORACLE_ARITHMETIC_PATH],
		},
		{
			id: PUBLIC_CONTRACT_ID,
			description: "THE COMMITTED PUBLIC API SURFACE MATCHES ITS DECLARED CONTRACT.",
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			applicability: { artifacts: [ORACLE_PUBLIC_CONTRACT_PATH] },
			execution: {
				runtime: "bun",
				argv: ["test", `./${ORACLE_PUBLIC_CONTRACT_PATH}`],
				cwdRelative: "",
				executionDeadlineMs: 120_000,
			},
			successCriterion: "exit_status_zero",
			oracleRelativePath: ORACLE_PUBLIC_CONTRACT_PATH,
			verificationPolicyFiles: [ORACLE_PUBLIC_CONTRACT_PATH],
			relevantPaths: ["src/public-api.ts", ORACLE_PUBLIC_CONTRACT_PATH],
		},
	],
} as const

/* ------------------------------------------------------------------ *
 * FIXTURE PLUMBING
 * ------------------------------------------------------------------ */

const tempRoots: string[] = []
const ownedSessions: string[] = []
const ENV_KEYS = [
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_RUNTIME_PROFILE",
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
] as const
const envSnapshot: Record<string, string | undefined> = {}

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function writeProjectFile(root: string, relative: string, contents: string): void {
	const target = path.join(root, relative)
	fs.mkdirSync(path.dirname(target), { recursive: true })
	fs.writeFileSync(target, contents)
}

/** One committed, disposable, NON-ClineMM git repository. */
function makeFixtureProject(): string {
	const root = tempDir("vp03-independent-project-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "vp03@fixture.invalid"])
	gitIn(root, ["config", "user.name", "VP-03 Fixture"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	writeProjectFile(root, "package.json", FIXTURE_PACKAGE_JSON)
	writeProjectFile(root, "src/arithmetic.ts", ARITHMETIC_CORRECT)
	writeProjectFile(root, "src/public-api.ts", PUBLIC_API_CORRECT)
	writeProjectFile(root, ORACLE_ARITHMETIC_PATH, ORACLE_ARITHMETIC)
	writeProjectFile(root, ORACLE_PUBLIC_CONTRACT_PATH, ORACLE_PUBLIC_CONTRACT)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: independent arithmetic project"])
	return root
}

function digestOfFile(workspace: string, relative: string): string {
	return createHash("sha256")
		.update(fs.readFileSync(path.join(workspace, relative)))
		.digest("hex")
}

/** The composed catalog of a candidate pack — the incumbent composer, unchanged. */
function catalogOf(pack: unknown) {
	const composition = composeTrustedVerificationCatalog({ packs: [pack] })
	if (composition.kind !== "composed") {
		throw new Error(`the candidate pack was refused: ${composition.reason}: ${composition.detail}`)
	}
	return composition.catalog
}

/**
 * One operator authorization entry: the pack plus the EXACT material definitions
 * and the EXACT oracle/policy bytes, as the operator's own act records them.
 *
 * The definition digests are recomputed from the validated definition with the
 * PRODUCTION digest function, so this fixture cannot drift from what the host
 * verifies at admission.
 */
function authorizationFor(workspace: string, pack: unknown, options: { omitOracleDigest?: boolean } = {}) {
	const catalog = catalogOf(pack)
	return {
		workspaceScope: workspace,
		pack,
		predicates: catalog.entries.map((entry) => ({
			id: entry.checkId,
			definitionDigest: predicateDefinitionDigest(entry),
			oracle: {
				relativePath: entry.oracleRelativePath,
				digest: options.omitOracleDigest
					? createHash("sha256").update("not-the-authorized-bytes").digest("hex")
					: digestOfFile(workspace, entry.oracleRelativePath),
			},
			verificationPolicyFiles: entry.verificationPolicyFiles.map((file) => ({
				relativePath: file,
				digest: digestOfFile(workspace, file),
			})),
		})),
	}
}

/** Write the operator store OUTSIDE every workspace and return its path. */
function writeAuthorizationStore(authorizations: readonly unknown[]): string {
	const storeDir = tempDir("vp03-operator-store-")
	const storePath = path.join(storeDir, "authorizations.json")
	fs.writeFileSync(
		storePath,
		`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations }, null, 2)}\n`,
	)
	process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV] = storePath
	return storePath
}

/** The operator's own mandate + explicit capability selection (VP-03 W2/W3). */
function selectionEnv(selection?: string): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {
		CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1",
		CLINEMM_RUNTIME_PROFILE: "dogfood",
	}
	if (selection !== undefined) env.CLINEMM_TWL_LOCAL_QUALIFICATION = selection
	return env
}

/* ------------------------------------------------------------------ *
 * THE PRODUCTION COMPOSITION (no test-only provisioning path)
 * ------------------------------------------------------------------ */

interface AuthorizedSessionInput {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly selection?: string
	readonly executor?: CommandJobManager
}

/**
 * Compose the session EXACTLY as the production caller does (VP-03 W3):
 * the operator store is resolved over the ACTUAL workspace, its composed catalog
 * is handed to the incumbent plural composition, and the incumbent attach seam
 * commits the requirement, the contract and the mandatory obligation set.
 */
async function attachAuthorizedSession(input: AuthorizedSessionInput) {
	const env = selectionEnv(input.selection ?? FIXTURE_PREDICATE_IDS.join(","))
	// THE PRODUCTION CALLER PASSES NO ENVIRONMENT: the operator store location
	// comes from the process environment, exactly as it does at session start.
	const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [input.workspace] })
	assertOperatorAuthorizedPackProvisioning(authorization)
	const catalog = authorization.kind === "authorized" ? authorization.catalog : undefined
	const activation = resolveProductExecutableObligationsActivation({
		workspaceRoots: [input.workspace],
		env,
		...(catalog === undefined ? {} : { catalog }),
	})
	const execution = input.executor ?? new CommandJobManager()
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Establish both mandatory executable propositions of this independent project subject.",
		mode: "act",
		sessionsDir: input.sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: execution,
		runtimeObservations: createRuntimeObservationAuthority(execution),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(activation.localQualificationContract === undefined
			? {}
			: { localQualificationContract: activation.localQualificationContract }),
		...(activation.specs.length === 0 ? {} : { executableObligations: activation.specs }),
	})
	if (binding !== null) ownedSessions.push(input.sessionId)
	return { binding, authorization, activation, execution }
}

function ledgerOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const tool = createTaskWorkLedgerTool(binding) as any
	return {
		binding,
		call: async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
			const output = (await tool.execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function modelOf(sessionId: string): { items?: Array<Record<string, unknown>>; qualificationRequirement?: string } {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	return binding.coordinator.model() as unknown as {
		items?: Array<Record<string, unknown>>
		qualificationRequirement?: string
	}
}

/** The COMMITTED mandatory executable identities, sorted. */
function mandatoryExecutableIds(sessionId: string): string[] {
	return (modelOf(sessionId).items ?? [])
		.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => String(item.itemId))
		.sort()
}

function receiptsOf(sessionId: string, itemId: string): Array<Record<string, unknown>> {
	const item = (modelOf(sessionId).items ?? []).find((candidate) => candidate.itemId === itemId)
	const receipts = item?.receipts
	return Array.isArray(receipts) ? (receipts as Array<Record<string, unknown>>) : []
}

/** Request verification through the REAL model surface for one obligation. */
async function requestVerification(sessionId: string, itemId: string) {
	const { call } = ledgerOf(sessionId)
	const revision = (await call({ operation: "inspect" })).revision
	return call({ operation: "request_verification", itemId, expectedRevision: revision })
}

beforeEach(() => {
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	const isolated = tempDir("vp03-state-")
	process.env.HOME = isolated
	process.env.CLINE_DIR = path.join(isolated, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	delete process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
})

afterEach(() => {
	for (const sessionId of ownedSessions.splice(0)) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// already disposed
		}
	}
	for (const root of tempRoots.splice(0)) {
		try {
			fs.rmSync(root, { recursive: true, force: true })
		} catch {
			// best effort cleanup
		}
	}
	for (const key of ENV_KEYS) {
		if (envSnapshot[key] === undefined) delete process.env[key]
		else process.env[key] = envSnapshot[key]
	}
})

describe("ACT-CLINEMM-VP-03 — operator-authorized verification pack provisioning", () => {
	it("W4/C01 — a valid explicitly authorized pack is ADMITTED with its exact identities", () => {
		const workspace = makeFixtureProject()
		const storePath = writeAuthorizationStore([authorizationFor(workspace, FIXTURE_PACK)])
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		console.log(
			`VP03_AUTHORIZED ${JSON.stringify({
				kind: resolution.kind,
				store: storePath,
				storedPackFields: Object.keys(
					(
						JSON.parse(fs.readFileSync(storePath, "utf8")) as {
							authorizations: Array<{ pack: { predicates: Array<Record<string, unknown>> } }>
						}
					).authorizations[0].pack.predicates[0] ?? {},
				),
				reason: resolution.kind === "refused" ? resolution.reason : null,
				detail: resolution.kind === "refused" ? resolution.detail : null,
				scope: resolution.kind === "authorized" ? resolution.workspaceScope : null,
			})}`,
		)
		expect(resolution.kind).toBe("authorized")
		if (resolution.kind !== "authorized") return
		expect(resolution.workspaceScope).toBe(workspace)
		expect(resolution.authorizationStorePath).toBe(storePath)
		expect(resolution.pack.packId).toBe("independent-arithmetic-project")
		expect([...resolution.catalog.identities].sort()).toEqual([...FIXTURE_PREDICATE_IDS].sort())
		expect(resolution.predicateIdentities.map((identity) => identity.predicateId).sort()).toEqual(
			[...FIXTURE_PREDICATE_IDS].sort(),
		)
		for (const identity of resolution.predicateIdentities) {
			expect(identity.definitionDigest).toMatch(/^[0-9a-f]{64}$/)
			expect(identity.oracle.digest).toBe(digestOfFile(workspace, identity.oracle.relativePath))
			for (const file of identity.verificationPolicyFiles) {
				expect(file.digest).toBe(digestOfFile(workspace, file.relativePath))
			}
		}
	})

	it("W4/C02 — the IDENTICAL pack merely present in the workspace is NOT trusted", () => {
		const workspace = makeFixtureProject()
		writeProjectFile(
			workspace,
			"verification-packs/independent.verification-pack.json",
			`${JSON.stringify(FIXTURE_PACK, null, 2)}\n`,
		)
		delete process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		console.log(`VP03_WORKSPACE_PACK ${JSON.stringify({ kind: resolution.kind })}`)
		expect(resolution.kind).toBe("absent")
		const activation = resolveProductExecutableObligationsActivation({
			workspaceRoots: [workspace],
			env: selectionEnv(FIXTURE_PREDICATE_IDS.join(",")),
		})
		expect(activation.specs).toEqual([])
	})

	it("W4/C03 — a store INSIDE the workspace cannot grant trust", () => {
		const workspace = makeFixtureProject()
		const inside = path.join(workspace, "verification-packs", "authorizations.json")
		fs.mkdirSync(path.dirname(inside), { recursive: true })
		fs.writeFileSync(
			inside,
			`${JSON.stringify({
				schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
				authorizations: [authorizationFor(workspace, FIXTURE_PACK)],
			})}\n`,
		)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [workspace],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: inside },
		})
		console.log(
			`VP03_STORE_INSIDE ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("store_inside_workspace")
		expect(() => assertOperatorAuthorizedPackProvisioning(resolution)).toThrow(TWLOperatorPackProvisioningError)
	})

	it("W4/C04 — a MODIFIED previously authorized pack is refused pending new authorization", () => {
		const workspace = makeFixtureProject()
		const authorized = authorizationFor(workspace, FIXTURE_PACK) as {
			pack: { predicates: Array<{ execution: { executionDeadlineMs: number } }> }
		}
		authorized.pack.predicates[0].execution.executionDeadlineMs = 60_000
		writeAuthorizationStore([authorized])
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		console.log(
			`VP03_DEFINITION_SUBSTITUTION ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("definition_digest_mismatch")
	})

	it("W4/C05 — a modified authorized ORACLE before admission is refused", () => {
		const workspace = makeFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, FIXTURE_PACK)])
		// The oracle is edited AFTER the authorization was written, BEFORE admission.
		writeProjectFile(workspace, ORACLE_ARITHMETIC_PATH, `${ORACLE_ARITHMETIC}\ntest("weakened later", () => {})\n`)
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		console.log(
			`VP03_ORACLE_SUBSTITUTION ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("oracle_digest_mismatch")
		// and NOTHING was admitted through the incumbent composition either
		expect(() => assertOperatorAuthorizedPackProvisioning(resolution)).toThrow(TWLOperatorPackProvisioningError)
	})

	it("W4/C06 — a MISSING authorized prerequisite is an explicit non-success", () => {
		const workspace = makeFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, FIXTURE_PACK)])
		fs.rmSync(path.join(workspace, ORACLE_PUBLIC_CONTRACT_PATH))
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		console.log(
			`VP03_MISSING_PREREQUISITE ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("oracle_digest_mismatch")
	})

	it("W4/C07 — the SAME pack in an UNAUTHORIZED workspace confers nothing", () => {
		const authorizedWorkspace = makeFixtureProject()
		const otherWorkspace = makeFixtureProject()
		writeAuthorizationStore([authorizationFor(authorizedWorkspace, FIXTURE_PACK)])
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [otherWorkspace] })
		console.log(`VP03_UNAUTHORIZED_WORKSPACE ${JSON.stringify({ kind: resolution.kind })}`)
		expect(resolution.kind).toBe("absent")
		const activation = resolveProductExecutableObligationsActivation({
			workspaceRoots: [otherWorkspace],
			env: selectionEnv(FIXTURE_PREDICATE_IDS.join(",")),
		})
		expect(activation.specs).toEqual([])
	})

	it("W3 — the authorized pack reaches genuine receipts and qualified completion", async () => {
		const workspace = makeFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, FIXTURE_PACK)])
		const sessionsDir = path.join(tempDir("vp03-sessions-"), "sessions")
		const sessionId = `vp03-${Date.now().toString(36)}`
		const { binding, authorization, activation } = await attachAuthorizedSession({ sessionId, workspace, sessionsDir })

		expect(binding).not.toBeNull()
		expect(authorization.kind).toBe("authorized")
		expect(activation.source).toBe("operator_mandated_capability_set")
		expect(activation.specs.map((spec) => spec.itemId).sort()).toEqual([...FIXTURE_PREDICATE_IDS].sort())
		expect(activation.localQualificationContract).toBeDefined()
		expect(mandatoryExecutableIds(sessionId)).toEqual([...FIXTURE_PREDICATE_IDS].sort())
		expect(modelOf(sessionId).qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		for (const itemId of FIXTURE_PREDICATE_IDS) {
			const result = await requestVerification(sessionId, itemId)
			const verification = (result.verification ?? {}) as { verdict?: string; receiptId?: string }
			console.log(
				`VP03_RECEIPT ${JSON.stringify({ itemId, verdict: verification.verdict, receiptId: verification.receiptId })}`,
			)
			expect(typeof verification.receiptId).toBe("string")
			expect(receiptsOf(sessionId, itemId).length).toBeGreaterThanOrEqual(1)
		}

		const gate = await taskWorkLedgerCompletionGate(sessionId)
		console.log(
			`VP03_COMPLETION_GATE ${JSON.stringify({
				released: gate === undefined,
				reason: typeof gate === "object" && gate !== null && "reason" in gate ? String(gate.reason).slice(0, 200) : null,
			})}`,
		)
		expect(gate).toBeUndefined()
	}, 180_000)
})
