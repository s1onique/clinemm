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
import { declareAuthorizedLocalQualificationContractForCatalogEntry } from "../task-work-ledger/local-qualification-selection"
import {
	assertOperatorAuthorizedPackProvisioning,
	predicateDefinitionDigest,
	resolveOperatorAuthorizedVerificationPack,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
	type TWLOperatorAuthorizedPackResolution,
	TWLOperatorPackProvisioningError,
} from "../task-work-ledger/operator-authorized-verification-pack"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	assertProductExecutableObligationsProvisioning,
	productExecutableObligationContractDigest,
	readProductExecutableObligationAuthorizationState,
	resolveProductExecutableObligationsActivation,
	TWLProductExecutableObligationProvisioningError,
} from "../task-work-ledger/product-executable-obligation-selection"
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
	"CLINEMM_EXPERIMENTAL_SANDBOX",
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
	/**
	 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE ALREADY-RESOLVED OPERATOR
	 * AUTHORIZATION, when the arm needs to substitute bytes BETWEEN resolution and
	 * the handoff. Omitting it resolves here, exactly as production does.
	 */
	readonly authorization?: TWLOperatorAuthorizedPackResolution
}

/**
 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — A REAL `CommandJobManager` THAT
 * COUNTS ITS OWN LAUNCHES.
 *
 * The adversarial arms must establish that NO unauthorized supervised launch
 * happened, which is a fact about the incumbent execution authority — not about a
 * receipt count. Counting at `start` observes the actual launch boundary, so an
 * arm cannot claim "zero executions" merely because nothing settled.
 */
class CountingCommandJobManager extends CommandJobManager {
	readonly launchCount = { value: 0 }
	override async start(...args: Parameters<CommandJobManager["start"]>): ReturnType<CommandJobManager["start"]> {
		this.launchCount.value += 1
		return super.start(...args)
	}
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
	//
	// Q3: an arm may hand in an ALREADY-RESOLVED authorization, which is how a
	// substitution is placed BETWEEN the approval and the handoff.
	const authorization = input.authorization ?? resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [input.workspace] })
	if (input.authorization === undefined) assertOperatorAuthorizedPackProvisioning(authorization)
	const catalog = authorization.kind === "authorized" ? authorization.catalog : undefined
	const activation = resolveProductExecutableObligationsActivation({
		workspaceRoots: [input.workspace],
		env,
		...(catalog === undefined ? {} : { catalog }),
		// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — the PRODUCTION handoff: the
		// resolver's own approved predicate identities reach the composition, so
		// the specification (and therefore the admission decision) is bound to
		// the operator's approval rather than to the live working copy.
		...(authorization.kind === "authorized" ? { approvedPredicateIdentities: authorization.predicateIdentities } : {}),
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

/**
 * ONE observation of the ACTUAL completion authority — the incumbent coordinator
 * decision and the incumbent projection. Nothing here writes a marker: the
 * authority is READ, never asserted into it.
 */
interface JourneyCheckpoint {
	readonly mandatoryExecutable: string[]
	readonly states: Record<string, string | undefined>
	readonly qualification: string
	readonly qualifiedCompletionAuthorized: boolean
	readonly outcomeKind: string
	readonly effectKind: string | undefined
	readonly mandatoryOutstanding: string[]
	readonly verifiedCount: number
}

async function journeyCheckpoint(sessionId: string): Promise<JourneyCheckpoint> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	const model = binding.coordinator.model()
	const states: Record<string, string | undefined> = {}
	for (const item of model.items ?? []) states[String(item.itemId)] = item.state
	const outcome = await binding.coordinator.evaluateCompletion()
	const projection = binding.projection()
	const qualification = model as unknown as { qualificationAuthority?: { outcome?: string } | null }
	return {
		mandatoryExecutable: mandatoryExecutableIds(sessionId),
		states,
		qualification: qualification.qualificationAuthority?.outcome ?? "unsatisfied",
		qualifiedCompletionAuthorized: outcome.kind === "committed" && outcome.effect.kind === "authorize_parent_completion",
		outcomeKind: outcome.kind,
		effectKind: outcome.kind === "committed" ? outcome.effect.kind : undefined,
		mandatoryOutstanding: [...projection.mandatoryOutstanding].map(String),
		verifiedCount: projection.verifiedCount,
	}
}

/** The job id a genuine receipt names, without the receipt scheme prefix. */
function jobIdOf(receiptId: string): string {
	return receiptId.replace(/^executable-evidence:/, "")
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
	// VP-03-C1 (W3.1) — THE FIXTURE'S EXECUTION SUBSTRATE.
	//
	// The measured first divergent boundary against the accepted VP-02-C1/C2
	// harness is the SANDBOX EXECUTION POLICY, not selection, admission,
	// authorization or settlement: this fixture previously left
	// `CLINEMM_EXPERIMENTAL_SANDBOX` unset, so `resolveExperimentalSandboxMode()`
	// chose the secure darwin default ("seatbelt-experimental"), the substrate
	// probe in `getSandboxBackend` reported NO available backend in this
	// environment, and `CommandJobManager.start` correctly fail-closed with
	// `sandbox-unavailable: opt-in seatbelt-experimental but no backend
	// resolved` — a terminal `spawn_failed` that `classifyLocalTerminalResult`
	// maps to `unavailable` / `execution_substrate_failed`. Nothing was ever
	// spawned, so the probe produced no receipt.
	//
	// The incumbent test harnesses that DO execute (VP-02-C1, VP-02-C2,
	// DEV-02C-01) select the legacy substrate explicitly. The fixture therefore
	// makes the SAME explicit selection, and W3 RECORDS the resulting operating
	// mode so the qualification never claims a sandboxed execution it did not
	// perform.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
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
		const storePath = writeAuthorizationStore([authorizationFor(workspace, FIXTURE_PACK)])
		const sessionsDir = path.join(tempDir("vp03-sessions-"), "sessions")
		const sessionId = `vp03-${Date.now().toString(36)}`
		const execution = new CommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
		const { binding, authorization, activation } = await attachAuthorizedSession({
			sessionId,
			workspace,
			sessionsDir,
			executor: execution,
		})

		/* ----------- W3.1 — THE RECORDED OPERATING MODE ----------- */
		console.log(
			`VP03_OPERATING_MODE ${JSON.stringify({
				platform: process.platform,
				sandboxSelection: process.env.CLINEMM_EXPERIMENTAL_SANDBOX ?? null,
				authorizationStore: storePath,
				authorizationScope: authorization.kind === "authorized" ? authorization.workspaceScope : null,
				activationSource: activation.source,
				qualificationExecutor: execution.constructor.name,
			})}`,
		)

		expect(binding).not.toBeNull()
		expect(authorization.kind).toBe("authorized")
		expect(activation.source).toBe("operator_mandated_capability_set")
		expect(activation.specs.map((spec) => spec.itemId).sort()).toEqual([...FIXTURE_PREDICATE_IDS].sort())
		expect(activation.localQualificationContract).toBeDefined()
		expect(mandatoryExecutableIds(sessionId)).toEqual([...FIXTURE_PREDICATE_IDS].sort())
		expect(modelOf(sessionId).qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		/* ----------- W3.3 — COMPLETION IS REFUSED BEFORE SATISFACTION ----------- */
		const before = await journeyCheckpoint(sessionId)
		console.log(`VP03_BEFORE ${JSON.stringify({ sessionId, ...before })}`)
		expect(before.mandatoryExecutable).toEqual([...FIXTURE_PREDICATE_IDS].sort())
		expect(before.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([...FIXTURE_PREDICATE_IDS].sort())
		expect(before.verifiedCount).toBe(0)
		expect(before.qualification).not.toBe("pass")
		expect(before.qualifiedCompletionAuthorized).toBe(false)
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeDefined()

		/* ---------------- W3.2/W3.3 — BOTH MANDATORY PREDICATES ---------------- */
		const receipts: Record<string, { verdict?: string; cause?: string; receiptId?: string }> = {}
		for (const itemId of FIXTURE_PREDICATE_IDS) {
			const result = await requestVerification(sessionId, itemId)
			const verification = (result.verification ?? {}) as { verdict?: string; cause?: string; receiptId?: string }
			receipts[itemId] = verification
			console.log(
				`VP03_RECEIPT ${JSON.stringify({
					itemId,
					ok: result.ok,
					verdict: verification.verdict,
					cause: verification.cause,
					receiptId: verification.receiptId,
				})}`,
			)
			expect(result.ok).toBe(true)
			expect(verification.verdict).toBe("verified")
			// A GENUINE executed-check receipt — not an empty receipt string and
			// not a historical array count.
			expect(verification.cause).toBe("executed_check")
			expect((verification.receiptId ?? "").length).toBeGreaterThan(0)
			expect(receiptsOf(sessionId, itemId).length).toBeGreaterThanOrEqual(1)
		}

		// TWO DISTINCT GENUINE RECEIPT IDENTITIES.
		const receiptIds = FIXTURE_PREDICATE_IDS.map((itemId) => String(receipts[itemId].receiptId))
		expect(new Set(receiptIds).size).toBe(FIXTURE_PREDICATE_IDS.length)

		/* ----------- W3.2 — THE ACTUAL MANAGER LAUNCH IDENTITIES ----------- */
		const launched: Array<{ itemId: string; jobId: string; state: string; exitCode: number | null }> = []
		for (const itemId of FIXTURE_PREDICATE_IDS) {
			const jobId = jobIdOf(String(receipts[itemId].receiptId))
			expect(jobId.startsWith("cmd_")).toBe(true)
			// The SAME manager the qualification executor was told to use holds
			// the terminal record of that launch.
			const status = await execution.status({ jobId, waitMs: 5_000 })
			expect(status.ok).toBe(true)
			if (!status.ok) continue
			launched.push({
				itemId,
				jobId,
				state: status.snapshot.state,
				exitCode: typeof status.snapshot.exitCode === "number" ? status.snapshot.exitCode : null,
			})
			expect(status.snapshot.state).toBe("exited")
			expect(status.snapshot.exitCode).toBe(0)
		}
		console.log(`VP03_SUPERVISED ${JSON.stringify({ launched })}`)
		expect(launched.map((entry) => entry.jobId).sort()).toEqual([...receiptIds].map(jobIdOf).sort())

		/* ---------------- TASK-LEVEL QUALIFICATION ---------------- */
		const afterBoth = await journeyCheckpoint(sessionId)
		console.log(`VP03_AFTER_BOTH ${JSON.stringify(afterBoth)}`)
		expect(afterBoth.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([])
		expect(afterBoth.verifiedCount).toBe(FIXTURE_PREDICATE_IDS.length)
		expect(afterBoth.qualification).toBe("pass")

		const gateAfterBoth = await taskWorkLedgerCompletionGate(sessionId)
		console.log(
			`VP03_COMPLETION_GATE ${JSON.stringify({
				released: gateAfterBoth === undefined,
				reason:
					typeof gateAfterBoth === "object" && gateAfterBoth !== null && "reason" in gateAfterBoth
						? String(gateAfterBoth.reason).slice(0, 300)
						: null,
			})}`,
		)

		/* ---------------- LEGITIMATE ROOT ATTESTATION ---------------- */
		const rootBefore = (modelOf(sessionId).items ?? []).find((item) => item.itemId === "root")
		expect(rootBefore?.state).not.toBe("settled")
		const { call } = ledgerOf(sessionId)
		const attestation = await call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await call({ operation: "inspect" })).revision,
			account:
				"Both mandatory executable propositions of this operator-authorized independent project were established by genuine host-observed executions of their own authorized oracles, through the incumbent execution authority.",
			evidenceRefs: receiptIds.map((receiptId) => `command-job:${jobIdOf(receiptId)}`),
		})
		console.log(`VP03_ATTEST ${JSON.stringify(attestation).slice(0, 400)}`)
		expect(attestation.ok).toBe(true)

		/* -------- THE ACTUAL COMPLETION-AUTHORITY DECISION -------- */
		const final = await journeyCheckpoint(sessionId)
		console.log(
			`VP03_COMPLETION ${JSON.stringify({
				OUTCOME_KIND: final.outcomeKind,
				EFFECT_KIND: final.effectKind,
				QUALIFICATION: final.qualification,
				VERIFIED_COUNT: final.verifiedCount,
				MANDATORY_OUTSTANDING: final.mandatoryOutstanding,
				RECEIPTS: receiptIds,
			})}`,
		)
		expect(final.qualifiedCompletionAuthorized).toBe(true)
		expect(final.outcomeKind).toBe("committed")
		expect(final.effectKind).toBe("authorize_parent_completion")
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
	}, 300_000)
})

/* ================================================================== *
 * ACT-CLINEMM-VP-03-C1 CONTINUATION-01 — Q1
 * ORACLE AND POLICY IDENTITY BINDING, WITH TWO DISTINCT REQUIRED
 * POLICY FILES.
 *
 * The predecessor suite (VP-03 W4) pinned EACH predicate's policy closure to
 * exactly ONE file — its own oracle — so oracle identity and closure identity
 * collapsed into the same fact. This fixture carries TWO DISTINCT REQUIRED
 * POLICY FILES per predicate (the oracle PLUS a separate declared policy file),
 * so each arm exercises ONE independent decision.
 *
 * Every arm drives the REAL production resolver over a disposable committed
 * fixture; no receipt, verdict or settlement is built here.
 * ================================================================== */

const POLICY_ARITHMETIC_PATH = "verification/policy/arithmetic-policy.json"
const POLICY_PUBLIC_CONTRACT_PATH = "verification/policy/public-contract-policy.json"
const POLICY_ARITHMETIC_CONTENT = '{\n\t"rule": "the oracle must evaluate exact additive totals"\n}\n'
const POLICY_PUBLIC_CONTENT = '{\n\t"rule": "the oracle must evaluate the declared public surface"\n}\n'

/** The SAME two predicates, each with TWO distinct required policy files. */
const TWO_POLICY_PACK = {
	schemaVersion: 1,
	packId: "independent-arithmetic-project-two-policy",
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
			verificationPolicyFiles: [ORACLE_ARITHMETIC_PATH, POLICY_ARITHMETIC_PATH],
			relevantPaths: ["src/arithmetic.ts", ORACLE_ARITHMETIC_PATH, POLICY_ARITHMETIC_PATH],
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
			verificationPolicyFiles: [ORACLE_PUBLIC_CONTRACT_PATH, POLICY_PUBLIC_CONTRACT_PATH],
			relevantPaths: ["src/public-api.ts", ORACLE_PUBLIC_CONTRACT_PATH, POLICY_PUBLIC_CONTRACT_PATH],
		},
	],
} as const

/** The committed fixture project carrying TWO distinct required policy files. */
function makeTwoPolicyFixtureProject(): string {
	const root = tempDir("vp03c1-two-policy-project-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "vp03c1@fixture.invalid"])
	gitIn(root, ["config", "user.name", "VP-03-C1 Fixture"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	writeProjectFile(root, "package.json", FIXTURE_PACKAGE_JSON)
	writeProjectFile(root, "src/arithmetic.ts", ARITHMETIC_CORRECT)
	writeProjectFile(root, "src/public-api.ts", PUBLIC_API_CORRECT)
	writeProjectFile(root, ORACLE_ARITHMETIC_PATH, ORACLE_ARITHMETIC)
	writeProjectFile(root, ORACLE_PUBLIC_CONTRACT_PATH, ORACLE_PUBLIC_CONTRACT)
	writeProjectFile(root, POLICY_ARITHMETIC_PATH, POLICY_ARITHMETIC_CONTENT)
	writeProjectFile(root, POLICY_PUBLIC_CONTRACT_PATH, POLICY_PUBLIC_CONTENT)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: independent arithmetic project with two policy files"])
	return root
}

/** A structural clone of one authorization, so each arm mutates its own copy. */
function cloneAuthorization<T>(authorization: T): T {
	return JSON.parse(JSON.stringify(authorization)) as T
}

interface MutableAuthorization {
	predicates: Array<{
		id: string
		definitionDigest: string
		oracle: { relativePath: string; digest: string }
		verificationPolicyFiles: Array<{ relativePath: string; digest: string }>
	}>
}

/** Resolve one mutated authorization through the REAL operator resolver. */
function resolveArm(workspace: string, authorization: unknown) {
	writeAuthorizationStore([authorization])
	return resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
}

describe("ACT-CLINEMM-VP-03-C1 — Q1 oracle and policy identity binding (two distinct policy files)", () => {
	it("Q1/A — the EXACT oracle and COMPLETE policy closure are AUTHORIZED", () => {
		const workspace = makeTwoPolicyFixtureProject()
		const resolution = resolveArm(workspace, authorizationFor(workspace, TWO_POLICY_PACK))
		console.log(
			`VP03C1_Q1_A ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("authorized")
		if (resolution.kind !== "authorized") return
		const identity = resolution.predicateIdentities.find((candidate) => candidate.predicateId === ARITHMETIC_ID)
		expect(identity).toBeDefined()
		const closure = identity?.verificationPolicyFiles.map((file) => file.relativePath) ?? []
		// TWO DISTINCT REQUIRED POLICY FILES are conserved.
		expect(new Set(closure).size).toBe(2)
		expect([...closure].sort()).toEqual([ORACLE_ARITHMETIC_PATH, POLICY_ARITHMETIC_PATH].sort())
	})

	it("Q1/B — a DIFFERENT oracle path with a VALID digest is refused (oracle_identity_mismatch)", () => {
		const workspace = makeTwoPolicyFixtureProject()
		const authorization = cloneAuthorization(authorizationFor(workspace, TWO_POLICY_PACK)) as MutableAuthorization
		const arithmetic = authorization.predicates.find((candidate) => candidate.id === ARITHMETIC_ID)
		if (arithmetic === undefined) throw new Error("fixture lost its arithmetic authorization")
		// A DIFFERENT file, whose OWN digest is valid for its own bytes, is pinned
		// as the oracle: the approved bytes are therefore not the executed oracle.
		arithmetic.oracle = {
			relativePath: POLICY_ARITHMETIC_PATH,
			digest: digestOfFile(workspace, POLICY_ARITHMETIC_PATH),
		}
		const resolution = resolveArm(workspace, authorization)
		console.log(
			`VP03C1_Q1_B ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("oracle_identity_mismatch")
	})

	it("Q1/C — a MISSING required policy-closure member is refused (policy_closure_mismatch)", () => {
		const workspace = makeTwoPolicyFixtureProject()
		const authorization = cloneAuthorization(authorizationFor(workspace, TWO_POLICY_PACK)) as MutableAuthorization
		const arithmetic = authorization.predicates.find((candidate) => candidate.id === ARITHMETIC_ID)
		if (arithmetic === undefined) throw new Error("fixture lost its arithmetic authorization")
		arithmetic.verificationPolicyFiles = arithmetic.verificationPolicyFiles.filter(
			(file) => file.relativePath !== POLICY_ARITHMETIC_PATH,
		)
		const resolution = resolveArm(workspace, authorization)
		console.log(
			`VP03C1_Q1_C ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("policy_closure_mismatch")
	})

	it("Q1/D — an ADDITIONAL unrelated policy-closure member is refused (policy_closure_mismatch)", () => {
		const workspace = makeTwoPolicyFixtureProject()
		const authorization = cloneAuthorization(authorizationFor(workspace, TWO_POLICY_PACK)) as MutableAuthorization
		const arithmetic = authorization.predicates.find((candidate) => candidate.id === ARITHMETIC_ID)
		if (arithmetic === undefined) throw new Error("fixture lost its arithmetic authorization")
		arithmetic.verificationPolicyFiles = [
			...arithmetic.verificationPolicyFiles,
			{ relativePath: "package.json", digest: digestOfFile(workspace, "package.json") },
		]
		const resolution = resolveArm(workspace, authorization)
		console.log(
			`VP03C1_Q1_D ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("policy_closure_mismatch")
	})

	it("Q1/E — a DUPLICATE policy-closure member is refused (policy_closure_mismatch)", () => {
		const workspace = makeTwoPolicyFixtureProject()
		const authorization = cloneAuthorization(authorizationFor(workspace, TWO_POLICY_PACK)) as MutableAuthorization
		const arithmetic = authorization.predicates.find((candidate) => candidate.id === ARITHMETIC_ID)
		if (arithmetic === undefined) throw new Error("fixture lost its arithmetic authorization")
		const first = arithmetic.verificationPolicyFiles[0]
		if (first === undefined) throw new Error("fixture lost its arithmetic closure")
		// SAME LENGTH as the authorized closure, but the second member repeats the
		// FIRST: the real second required file is silently unpinned.
		arithmetic.verificationPolicyFiles = [first, { ...first }]
		const resolution = resolveArm(workspace, authorization)
		console.log(
			`VP03C1_Q1_E ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("policy_closure_mismatch")
	})

	it("Q1/F — the CORRECT oracle path with MODIFIED bytes is refused (oracle_digest_mismatch)", () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		writeProjectFile(
			workspace,
			ORACLE_ARITHMETIC_PATH,
			`${ORACLE_ARITHMETIC}\ntest("weakened after authorization", () => {})\n`,
		)
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		console.log(
			`VP03C1_Q1_F ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("oracle_digest_mismatch")
	})

	it("Q1/G — the CORRECT policy paths with MODIFIED bytes are refused (policy_digest_mismatch)", () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		writeProjectFile(workspace, POLICY_ARITHMETIC_PATH, '{\n\t"rule": "weakened after authorization"\n}\n')
		const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		console.log(
			`VP03C1_Q1_G ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("policy_digest_mismatch")
	})
})

/* ================================================================== *
 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 — Q3
 * APPROVED VERIFICATION IDENTITY CONSERVATION ACROSS THE HANDOFF.
 *
 * THE REPRODUCED DEFECT. Q1/Q2 qualify the RESOLVER: an approved definition,
 * its oracle bytes and its complete policy closure are conserved *at the
 * resolver boundary*. They say nothing about the HANDOFF. The production caller
 * hands the composed `catalog` to `resolveProductExecutableObligationsActivation`
 * and discards `predicateIdentities`; `admitProductExecutableObligation` then
 * re-hashes the LIVE oracle bytes, so an oracle edited AFTER the operator
 * authorized it is admitted under its NEW digest. The operator's approval is
 * therefore not authoritative past the resolver.
 *
 * THE WITNESS BELOW IS THE DECISIVE RED. It composes the REAL resolver, the REAL
 * plural activation and the REAL admission over the SAME two-policy fixture the
 * Q1 arms use, changes the oracle AFTER resolution, and requires admission to
 * REFUSE. At the entry implementation it instead ADMITS the modified bytes.
 * ================================================================== */

describe("ACT-CLINEMM-VP-03-C1 CONTINUATION-02 — Q3 approved identity conservation", () => {
	/**
	 * THE PRODUCTION HANDOFF, transcribed from `VscodeSessionHost.create()`:
	 * the resolver's own authorized catalog and approved predicate identities are
	 * handed to the incumbent plural composition, which the attach seam then
	 * admits. It takes the ALREADY-RESOLVED authorization on purpose — the probe
	 * resolves first, substitutes second, so the substitution lands between the
	 * approval and the handoff rather than inside the resolver.
	 */
	function composeFromAuthorization(
		workspace: string,
		authorization: ReturnType<typeof resolveOperatorAuthorizedVerificationPack>,
		env: NodeJS.ProcessEnv,
	) {
		const activation = resolveProductExecutableObligationsActivation({
			workspaceRoots: [workspace],
			env,
			...(authorization.kind === "authorized" ? { catalog: authorization.catalog } : {}),
			...(authorization.kind === "authorized" ? { approvedPredicateIdentities: authorization.predicateIdentities } : {}),
		})
		return activation
	}

	it("Q3/A — the operator's approved bytes are CONSERVED through execution and settlement", async () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		expect(authorization.kind).toBe("authorized")
		if (authorization.kind !== "authorized") return
		const approvedById = new Map(authorization.predicateIdentities.map((identity) => [identity.predicateId, identity]))
		const sessionsDir = path.join(tempDir("vp03c1-q3a-sessions-"), "sessions")
		const sessionId = `vp03c1-q3a-${Date.now().toString(36)}`
		const execution = new CountingCommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
		const { binding, activation } = await attachAuthorizedSession({
			sessionId,
			workspace,
			sessionsDir,
			executor: execution,
			authorization,
		})
		expect(binding).not.toBeNull()
		expect(activation.specs.map((spec) => spec.itemId).sort()).toEqual([...FIXTURE_PREDICATE_IDS].sort())

		// THE EXACT APPROVED IDENTITIES ARE THE ADMITTED CONTRACT'S IDENTITIES.
		for (const spec of activation.specs) {
			const approved = approvedById.get(spec.itemId)
			expect(approved).toBeDefined()
			if (approved === undefined) continue
			expect(spec.approvedIdentity?.predicateId).toBe(approved.predicateId)
			expect(spec.approvedIdentity?.definitionDigest).toBe(approved.definitionDigest)
			expect(spec.approvedIdentity?.oracle).toEqual(approved.oracle)
			expect([...(spec.approvedIdentity?.verificationPolicyFiles ?? [])]).toEqual([...approved.verificationPolicyFiles])
			// The closure really is TWO DISTINCT required policy files.
			expect(new Set(approved.verificationPolicyFiles.map((file) => file.relativePath)).size).toBe(2)
			const admission = admitProductExecutableObligation({ spec, workspaceRoot: workspace })
			expect(admission).not.toBeNull()
			expect(admission?.oracleDigest).toBe(approved.oracle.digest)
			expect(admission?.check.authorizedOracle?.digest).toBe(approved.oracle.digest)
			for (const policyFile of approved.verificationPolicyFiles) {
				const declared = admission?.check.authorizedPolicyFiles?.find(
					(file) => file.relativePath === policyFile.relativePath,
				)
				expect(declared?.digest).toBe(policyFile.digest)
			}
		}

		// GENUINE SUPERVISED EXECUTION, NONEMPTY RECEIPTS AND VERIFIED SETTLEMENT.
		const receipts: Record<string, { verdict?: string; cause?: string; receiptId?: string }> = {}
		for (const itemId of FIXTURE_PREDICATE_IDS) {
			const result = await requestVerification(sessionId, itemId)
			const verification = (result.verification ?? {}) as { verdict?: string; cause?: string; receiptId?: string }
			receipts[itemId] = verification
			expect(result.ok).toBe(true)
			expect(verification.verdict).toBe("verified")
			expect(verification.cause).toBe("executed_check")
			expect((verification.receiptId ?? "").length).toBeGreaterThan(0)
		}
		const launches: Array<{ itemId: string; jobId: string; state: string; exitCode: number | null }> = []
		for (const itemId of FIXTURE_PREDICATE_IDS) {
			const jobId = jobIdOf(String(receipts[itemId].receiptId))
			expect(jobId.startsWith("cmd_")).toBe(true)
			const status = await execution.status({ jobId, waitMs: 5_000 })
			expect(status.ok).toBe(true)
			if (!status.ok) continue
			launches.push({
				itemId,
				jobId,
				state: status.snapshot.state,
				exitCode: typeof status.snapshot.exitCode === "number" ? status.snapshot.exitCode : null,
			})
			expect(status.snapshot.state).toBe("exited")
			expect(status.snapshot.exitCode).toBe(0)
		}
		const after = await journeyCheckpoint(sessionId)
		console.log(
			`VP03C1_Q3_A ${JSON.stringify({
				approvedIdentities: [...approvedById.values()].map((identity) => ({
					predicateId: identity.predicateId,
					definitionDigest: identity.definitionDigest,
					oracleDigest: identity.oracle.digest,
					policyDigests: identity.verificationPolicyFiles.map((file) => file.digest),
				})),
				receipts,
				launches,
				launchCount: execution.launchCount.value,
				verifiedCount: after.verifiedCount,
				qualification: after.qualification,
				mandatoryOutstanding: after.mandatoryOutstanding,
			})}`,
		)
		expect(after.verifiedCount).toBe(FIXTURE_PREDICATE_IDS.length)
		expect(after.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([])
		// Verified settlement: both mandatory predicates settled from genuine receipts.
		expect(after.states[ARITHMETIC_ID]).toBe("verified")
		expect(after.states[PUBLIC_CONTRACT_ID]).toBe("verified")
	}, 300_000)

	it("Q3/RED — an oracle changed AFTER resolution must be REFUSED at admission", () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		expect(authorization.kind).toBe("authorized")
		if (authorization.kind !== "authorized") return
		const approved = authorization.predicateIdentities.find((candidate) => candidate.predicateId === ARITHMETIC_ID)
		expect(approved).toBeDefined()
		if (approved === undefined) return
		const approvedDigest = approved.oracle.digest

		// THE SUBSTITUTION: after resolution, BEFORE activation and admission.
		writeProjectFile(workspace, ORACLE_ARITHMETIC_PATH, `${ORACLE_ARITHMETIC}\ntest("weakened after resolution", () => {})\n`)
		const modifiedDigest = digestOfFile(workspace, ORACLE_ARITHMETIC_PATH)

		const activation = composeFromAuthorization(workspace, authorization, selectionEnv(FIXTURE_PREDICATE_IDS.join(",")))
		const spec = activation.specs.find((candidate) => candidate.itemId === ARITHMETIC_ID)
		expect(spec).toBeDefined()
		if (spec === undefined) return

		const admission = admitProductExecutableObligation({ spec, workspaceRoot: workspace })
		console.log(
			`VP03C1_Q3_RED ${JSON.stringify({
				approvedDigest,
				modifiedDigest,
				admittedDigest: admission === null ? null : admission.oracleDigest,
				ADMITTED_CHANGED_BYTES: admission !== null,
				CONSERVED_AUTHORIZED: admission === null,
			})}`,
		)
		expect(admission).toBeNull()
	})
})

/* ================================================================== *
 * ACT-CLINEMM-VP-03-C1 CONTINUATION-01 — Q2
 * FILESYSTEM SCOPE OF THE OPERATOR STORE.
 *
 * The ACTUAL production caller supplies `workspaceRoots = config.cwd ?
 * [config.cwd] : undefined` — a SINGLE cwd-derived root, NOT the full
 * multi-folder workspace population. These arms therefore qualify CONTAINMENT
 * AGAINST THE SUPPLIED ROOTS (and their canonical identities); they do NOT
 * claim all-workspace containment, because production does not supply every
 * folder.
 *
 * Every arm drives the REAL `resolveOperatorAuthorizedVerificationPack`. The
 * positive arm (Q2/6) proves a legitimate external absolute store is still
 * ADMITTED, so the refusals are not a blanket denial.
 * ================================================================== */

describe("ACT-CLINEMM-VP-03-C1 — Q2 filesystem scope of the operator store", () => {
	it("Q2/1 — a DIRECT store inside the workspace is refused (store_inside_workspace)", () => {
		const workspace = makeFixtureProject()
		const inside = path.join(workspace, "verification-packs", "authorizations.json")
		fs.mkdirSync(path.dirname(inside), { recursive: true })
		fs.writeFileSync(
			inside,
			`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [authorizationFor(workspace, FIXTURE_PACK)] })}\n`,
		)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [workspace],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: inside },
		})
		console.log(
			`VP03C1_Q2_1 ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("store_inside_workspace")
	})

	it("Q2/2 — an EXTERNAL symlink alias resolving INSIDE the workspace is refused (store_inside_workspace)", () => {
		const workspace = makeFixtureProject()
		const inside = path.join(workspace, "authorizations.json")
		fs.writeFileSync(
			inside,
			`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [authorizationFor(workspace, FIXTURE_PACK)] })}\n`,
		)
		const alias = path.join(tempDir("vp03c1-alias-"), "alias.json")
		fs.symlinkSync(inside, alias)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [workspace],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: alias },
		})
		console.log(
			`VP03C1_Q2_2 ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("store_inside_workspace")
	})

	it("Q2/3 — a workspace ROOT reached through a symlink alias still refuses an inside store", () => {
		const workspace = makeFixtureProject()
		const inside = path.join(workspace, "authorizations.json")
		fs.writeFileSync(
			inside,
			`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [authorizationFor(workspace, FIXTURE_PACK)] })}\n`,
		)
		const aliasRoot = path.join(tempDir("vp03c1-root-alias-"), "ws-alias")
		fs.symlinkSync(workspace, aliasRoot)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [aliasRoot],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: inside },
		})
		console.log(
			`VP03C1_Q2_3 ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("store_inside_workspace")
	})

	it("Q2/4 — an ordinary workspace directory beginning with two dots is still INSIDE (store_inside_workspace)", () => {
		const workspace = makeFixtureProject()
		const dotsDir = path.join(workspace, "..scratch")
		fs.mkdirSync(dotsDir, { recursive: true })
		const store = path.join(dotsDir, "authorizations.json")
		fs.writeFileSync(
			store,
			`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [authorizationFor(workspace, FIXTURE_PACK)] })}\n`,
		)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [workspace],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: store },
		})
		console.log(
			`VP03C1_Q2_4 ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("store_inside_workspace")
	})

	it("Q2/5 — a RELATIVE configured store path is refused (relative_store_path)", () => {
		const workspace = makeFixtureProject()
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [workspace],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: "relative/authorizations.json" },
		})
		console.log(
			`VP03C1_Q2_5 ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("relative_store_path")
	})

	it("Q2/6 — a LEGITIMATE absolute external store is still ADMITTED (authorized)", () => {
		const workspace = makeFixtureProject()
		const externalStore = path.join(tempDir("vp03c1-external-store-"), "authorizations.json")
		fs.writeFileSync(
			externalStore,
			`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [authorizationFor(workspace, FIXTURE_PACK)] })}\n`,
		)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [workspace],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: externalStore },
		})
		console.log(
			`VP03C1_Q2_6 ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		// The refusals above are NOT a blanket denial: a real external store works.
		expect(resolution.kind).toBe("authorized")
		if (resolution.kind !== "authorized") return
		expect(resolution.authorizationStorePath).toBe(externalStore)
		expect(resolution.workspaceScope).toBe(workspace)
	})

	it("Q2/7a — an EXISTING store whose canonical identity cannot be established confers NO authority", () => {
		const workspace = makeFixtureProject()
		// The store dirent exists, but it is a symbolic link into a cycle: its
		// canonical identity cannot be established. It must never authorize.
		const loopDir = tempDir("vp03c1-store-loop-")
		const cycle = path.join(loopDir, "cycle")
		fs.symlinkSync(cycle, cycle)
		const storeLoop = path.join(tempDir("vp03c1-store-loop-link-"), "authorizations.json")
		fs.symlinkSync(path.join(cycle, "authorizations.json"), storeLoop)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [workspace],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: storeLoop },
		})
		console.log(
			`VP03C1_Q2_7a ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		// Never AUTHORIZED: an unresolvable canonical identity cannot create
		// authority (the readable store is `absent`, so no catalog is produced).
		expect(resolution.kind).not.toBe("authorized")
	})

	it("Q2/7b — a canonicalization ERROR on the root does not silently authorize a workspace-inside store", () => {
		const workspace = makeFixtureProject()
		const inside = path.join(workspace, "authorizations.json")
		fs.writeFileSync(
			inside,
			`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [authorizationFor(workspace, FIXTURE_PACK)] })}\n`,
		)
		// A workspace root supplied through an unresolvable symlink cycle: the
		// canonical root identity cannot be established. The store physically
		// inside the real workspace must still NOT obtain authority.
		const loopRoot = path.join(tempDir("vp03c1-root-loop-"), "cycle")
		fs.symlinkSync(loopRoot, loopRoot)
		const resolution = resolveOperatorAuthorizedVerificationPack({
			workspaceRoots: [loopRoot],
			env: { ...process.env, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: inside },
		})
		console.log(
			`VP03C1_Q2_7b ${JSON.stringify({ kind: resolution.kind, reason: resolution.kind === "refused" ? resolution.reason : null })}`,
		)
		// A canonicalization error must not silently create authorization.
		expect(resolution.kind).not.toBe("authorized")
	})
})

/* ================================================================== *
 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 — Q3 ADVERSARIAL ARMS (B–F)
 *
 * Every arm drives the REAL provisioning resolver, the REAL plural
 * activation, the REAL attach/admission seam and the REAL CommandJobManager.
 * A substitution is placed AFTER resolution and the arm asks whether the
 * operator's approval still governs. Launches are counted at the execution
 * boundary, so "no unauthorized execution" is an observed fact rather than an
 * inference from an absent receipt.
 * ================================================================== */

const WEAKENED_ORACLE = `${ORACLE_ARITHMETIC}\ntest("weakened after approval", () => {})\n`
const WEAKENED_POLICY = '{\n\t"rule": "weakened after approval"\n}\n'

describe("ACT-CLINEMM-VP-03-C1 CONTINUATION-02 — Q3 adversarial arms", () => {
	it("Q3/B — an oracle substituted AFTER resolution cannot be admitted or executed", async () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		expect(authorization.kind).toBe("authorized")
		if (authorization.kind !== "authorized") return
		const approvedOracleDigest = authorization.predicateIdentities.find(
			(candidate) => candidate.predicateId === ARITHMETIC_ID,
		)?.oracle.digest
		// THE SUBSTITUTION, WITH THE ORIGINAL AUTHORIZATION UNCHANGED.
		writeProjectFile(workspace, ORACLE_ARITHMETIC_PATH, WEAKENED_ORACLE)
		const sessionsDir = path.join(tempDir("vp03c1-q3b-sessions-"), "sessions")
		const sessionId = `vp03c1-q3b-${Date.now().toString(36)}`
		const execution = new CountingCommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
		const { binding, activation } = await attachAuthorizedSession({
			sessionId,
			workspace,
			sessionsDir,
			executor: execution,
			authorization,
		})
		console.log(
			`VP03C1_Q3_B ${JSON.stringify({
				assemblySource: activation.source,
				assembledSpecs: activation.specs.length,
				approvedOracleDigest,
				modifiedOracleDigest: digestOfFile(workspace, ORACLE_ARITHMETIC_PATH),
				admittedBinding: binding === null ? null : "ADMITTED",
				ledgerBound: getTaskWorkLedgerBinding(sessionId) !== undefined,
				UNAUTHORIZED_EXECUTION_COUNT: execution.launchCount.value,
			})}`,
		)
		// A spec is host data; the ADMISSION is the authorization boundary.
		expect(activation.specs.length).toBe(FIXTURE_PREDICATE_IDS.length)
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
		expect(execution.launchCount.value).toBe(0)
	})

	it("Q3/C — a required POLICY file substituted AFTER resolution cannot be admitted", async () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		expect(authorization.kind).toBe("authorized")
		if (authorization.kind !== "authorized") return
		const approvedPolicyDigest = authorization.predicateIdentities
			.find((candidate) => candidate.predicateId === ARITHMETIC_ID)
			?.verificationPolicyFiles.find((file) => file.relativePath === POLICY_ARITHMETIC_PATH)?.digest
		writeProjectFile(workspace, POLICY_ARITHMETIC_PATH, WEAKENED_POLICY)
		const sessionsDir = path.join(tempDir("vp03c1-q3c-sessions-"), "sessions")
		const sessionId = `vp03c1-q3c-${Date.now().toString(36)}`
		const execution = new CountingCommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
		const { binding } = await attachAuthorizedSession({
			sessionId,
			workspace,
			sessionsDir,
			executor: execution,
			authorization,
		})
		console.log(
			`VP03C1_Q3_C ${JSON.stringify({
				approvedPolicyDigest,
				modifiedPolicyDigest: digestOfFile(workspace, POLICY_ARITHMETIC_PATH),
				admittedBinding: binding === null ? null : "ADMITTED",
				ledgerBound: getTaskWorkLedgerBinding(sessionId) !== undefined,
				UNAUTHORIZED_EXECUTION_COUNT: execution.launchCount.value,
			})}`,
		)
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
		expect(execution.launchCount.value).toBe(0)
	})
})

describe("ACT-CLINEMM-VP-03-C1 CONTINUATION-02 — Q3 post-construction and handoff arms", () => {
	it("Q3/D — bytes modified AFTER contract construction cannot obtain verification", async () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		const sessionsDir = path.join(tempDir("vp03c1-q3d-sessions-"), "sessions")
		const sessionId = `vp03c1-q3d-${Date.now().toString(36)}`
		const execution = new CountingCommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
		const { binding } = await attachAuthorizedSession({ sessionId, workspace, sessionsDir, executor: execution })
		expect(binding).not.toBeNull()
		const launchesAfterConstruction = execution.launchCount.value
		// THE LEGITIMATE AUTHORIZED CONTRACT NOW EXISTS. Modify its oracle AFTERWARDS.
		writeProjectFile(workspace, ORACLE_ARITHMETIC_PATH, WEAKENED_ORACLE)
		const result = await requestVerification(sessionId, ARITHMETIC_ID)
		const verification = (result.verification ?? {}) as { verdict?: string; cause?: string; receiptId?: string }
		const checkpoint = await journeyCheckpoint(sessionId)
		console.log(
			`VP03C1_Q3_D ${JSON.stringify({
				verdict: verification.verdict,
				cause: verification.cause,
				receiptId: verification.receiptId,
				launchesAfterConstruction,
				launchCount: execution.launchCount.value,
				FALSE_VERIFICATION_ACCEPTED: verification.verdict === "verified",
				verifiedCount: checkpoint.verifiedCount,
				qualifiedCompletionAuthorized: checkpoint.qualifiedCompletionAuthorized,
			})}`,
		)
		expect(verification.verdict).not.toBe("verified")
		expect(receiptsOf(sessionId, ARITHMETIC_ID)).toEqual([])
		expect(checkpoint.verifiedCount).toBe(0)
		expect(checkpoint.qualifiedCompletionAuthorized).toBe(false)
	}, 300_000)

	it("Q3/E — a selected predicate WITHOUT its approved identity refuses the handoff", () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		expect(authorization.kind).toBe("authorized")
		if (authorization.kind !== "authorized") return
		const env = selectionEnv(FIXTURE_PREDICATE_IDS.join(","))
		// ONE OF THE TWO SELECTED PREDICATES LOSES ITS APPROVED IDENTITY.
		const partial = authorization.predicateIdentities.filter((identity) => identity.predicateId !== PUBLIC_CONTRACT_ID)
		const missing = resolveProductExecutableObligationsActivation({
			workspaceRoots: [workspace],
			env,
			catalog: authorization.catalog,
			approvedPredicateIdentities: partial,
		})
		const first = authorization.predicateIdentities[0]
		const duplicated =
			first === undefined
				? undefined
				: resolveProductExecutableObligationsActivation({
						workspaceRoots: [workspace],
						env,
						catalog: authorization.catalog,
						approvedPredicateIdentities: [first, first],
					})
		console.log(
			`VP03C1_Q3_E ${JSON.stringify({
				missingSource: missing.source,
				missingSpecs: missing.specs.length,
				duplicatedSource: duplicated?.source ?? null,
				duplicatedSpecs: duplicated?.specs.length ?? null,
				MANDATORY_SET_CONTRACTED: missing.specs.length > 0,
			})}`,
		)
		expect(missing.source).toBe("approval_identity_missing")
		expect(missing.specs).toEqual([])
		expect(() => assertProductExecutableObligationsProvisioning(missing)).toThrow(
			TWLProductExecutableObligationProvisioningError,
		)
		expect(duplicated?.source).toBe("approval_identity_unusable")
		expect(duplicated?.specs).toEqual([])
	})
})

describe("ACT-CLINEMM-VP-03-C1 CONTINUATION-02 — Q3 singular qualification arm", () => {
	it("Q3/F — the singular task-level qualification conserves the approved identities", async () => {
		const workspace = makeTwoPolicyFixtureProject()
		writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
		const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] })
		expect(authorization.kind).toBe("authorized")
		if (authorization.kind !== "authorized") return
		const approved = authorization.predicateIdentities.find((candidate) => candidate.predicateId === ARITHMETIC_ID)
		const entry = authorization.catalog.entryFor(ARITHMETIC_ID)
		expect(approved).toBeDefined()
		expect(entry).toBeDefined()
		if (approved === undefined || entry === undefined) return

		// THE SINGULAR DECLARATION, OVER THE APPROVED IDENTITY.
		const contract = declareAuthorizedLocalQualificationContractForCatalogEntry(entry, [workspace], approved)
		expect(contract).toBeDefined()
		expect(contract?.check.authorizedOracle?.digest).toBe(approved.oracle.digest)
		for (const file of approved.verificationPolicyFiles) {
			const declared = contract?.check.authorizedPolicyFiles?.find(
				(candidate) => candidate.relativePath === file.relativePath,
			)
			expect(declared?.digest).toBe(file.digest)
		}

		// THE SAME CONTROLLED SUBSTITUTION AFTER THE DECLARATION.
		writeProjectFile(workspace, ORACLE_ARITHMETIC_PATH, WEAKENED_ORACLE)
		const substituted = declareAuthorizedLocalQualificationContractForCatalogEntry(entry, [workspace], approved)

		// AND THE REAL TASK-LEVEL EXECUTION PATH OF THE ALTERNATE PACK.
		const sessionsDir = path.join(tempDir("vp03c1-q3f-sessions-"), "sessions")
		const sessionId = `vp03c1-q3f-${Date.now().toString(36)}`
		const execution = new CountingCommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
		const attached = await attachAuthorizedSession({
			sessionId,
			workspace,
			sessionsDir,
			executor: execution,
			authorization: resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace] }),
		})
		const launchesAtAttach = execution.launchCount.value
		await taskWorkLedgerCompletionGate(sessionId)
		const model = modelOf(sessionId) as { qualificationAuthority?: { outcome?: string } | null }
		const qualification = model.qualificationAuthority?.outcome ?? "unsatisfied"
		console.log(
			`VP03C1_Q3_F ${JSON.stringify({
				declaredOracleDigest: contract?.check.authorizedOracle?.digest,
				approvedOracleDigest: approved.oracle.digest,
				substitutedContractDeclared: substituted !== undefined,
				attachedBinding: attached.binding === null ? null : "attached",
				SINGULAR_QUALIFICATION_UNAUTHORIZED_LAUNCHES: execution.launchCount.value - launchesAtAttach,
				qualification,
				SINGULAR_QUALIFICATION_FALSE_PASS: qualification === "pass",
			})}`,
		)
		expect(substituted).toBeUndefined()
		expect(qualification).not.toBe("pass")
		// ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C2 (W4): the singular arm's two
		// residual properties are now ASSERTED, not merely logged — no
		// unauthorized supervised launch happened, and the task-level
		// qualification was not falsely granted.
		expect(execution.launchCount.value - launchesAtAttach).toBe(0)
		expect(qualification === "pass").toBe(false)
	}, 300_000)
})

/* ================================================================== *
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04-C4 (W1) — SINGULAR POST-ATTACHMENT
 * AUTHORITY CONSERVATION.
 *
 * THE QUESTION THE PREDECESSOR ARMS NEVER ASKED.
 *
 * Q3/B and Q3/C substitute the approved bytes BEFORE any attachment, and Q3/F
 * re-resolves the operator's approval AFTER the substitution. Neither arm
 * exercises the state this ACT owes: the operator's approved contract is
 * ATTACHED (admitted and durable) and the approved material is substituted
 * afterwards, with NO re-resolution and NO reconstruction of the approved
 * contract.
 *
 * Every arm below therefore:
 *   1. attaches ONCE over the production composition (exactly one resolution);
 *   2. RECORDS the approved / admitted / durable records at attach time;
 *   3. (B and C only) substitutes ONE approved material file AFTER attachment;
 *   4. invokes the REAL singular qualification consumer — the runtime's own
 *      completion gate, which reaches `runAuthorizedLocalQualificationIfRequired`
 *      with the contract recorded at attach time.
 * ================================================================== */

const POST_ATTACHMENT_WEAKENED_ORACLE = `${ORACLE_ARITHMETIC}\ntest("weakened after attachment", () => {})\n`
const POST_ATTACHMENT_WEAKENED_POLICY = '{\n\t"rule": "weakened after attachment"\n}\n'

interface PostAttachmentAttachment {
	readonly workspace: string
	readonly sessionsDir: string
	readonly sessionId: string
	readonly execution: CountingCommandJobManager
	readonly authorization: TWLOperatorAuthorizedPackResolution
	readonly activation: Awaited<ReturnType<typeof attachAuthorizedSession>>["activation"]
	readonly binding: Awaited<ReturnType<typeof attachAuthorizedSession>>["binding"]
}

/** Attach ONCE through the production composition, and do nothing else. */
async function attachSingularContract(prefix: string): Promise<PostAttachmentAttachment> {
	const workspace = makeTwoPolicyFixtureProject()
	writeAuthorizationStore([authorizationFor(workspace, TWO_POLICY_PACK)])
	const sessionsDir = path.join(tempDir(`${prefix}-sessions-`), "sessions")
	const sessionId = `${prefix}-${Date.now().toString(36)}`
	const execution = new CountingCommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
	const attached = await attachAuthorizedSession({ sessionId, workspace, sessionsDir, executor: execution })
	return {
		workspace,
		sessionsDir,
		sessionId,
		execution,
		authorization: attached.authorization,
		activation: attached.activation,
		binding: attached.binding,
	}
}

/**
 * THE THREE RECORDS THIS ACT COMPARES, read from the ACTUAL production state:
 *
 *   approved  — the operator's resolution (`predicateIdentities`);
 *   admitted  — the composition's specification PLUS the singular contract the
 *               attach seam recorded for the task-level qualification;
 *   durable   — the incumbent per-obligation authorization record on disk.
 */
interface SingularAuthorityRecords {
	readonly approvedPredicateId: string | null
	readonly approvedDefinitionDigest: string | null
	readonly approvedOracle: { readonly relativePath: string; readonly digest: string } | null
	readonly approvedPolicyClosure: readonly string[]
	readonly admittedItemId: string | null
	/** The APPROVED material definition carried by the admitted specification. */
	readonly admittedApprovedDefinitionDigest: string | null
	/** The identity the admission actually DECLARED, from the live subject. */
	readonly admittedObligationOracleDigest: string | null
	/** The whole-contract digest the admission binds to the durable record. */
	readonly admittedObligationContractDigest: string | null
	readonly admittedRuntime: string | null
	readonly admittedArgv: readonly string[]
	readonly admittedCwdRelative: string | null
	readonly admittedDeadlineMs: number | null
	readonly admittedAssurance: string | null
	readonly contractCheckId: string | null
	readonly contractDefinitionDigest: string | null
	readonly contractRuntime: string | null
	readonly contractArgv: readonly string[]
	readonly contractCwdRelative: string | null
	readonly contractDeadlineMs: number | null
	readonly contractAssurance: string | null
	readonly contractOracle: { readonly relativePath: string; readonly digest: string } | null
	readonly contractPolicyClosure: readonly string[]
	readonly subjectRoots: readonly string[]
	readonly durableState: string
	readonly durableItemId: string | null
	readonly durableOracleDigest: string | null
	readonly durableContractDigest: string | null
}

function policyClosureOf(files: readonly { readonly relativePath: string; readonly digest: string }[]): string[] {
	return [...files].map((file) => `${file.relativePath}@${file.digest}`).sort()
}

/**
 * THE DURABLE RECORD THE ATTACH SEAM ACTUALLY WROTE.
 *
 * A host that authorizes SEVERAL obligations records ONE pinned oracle and ONE
 * pinned predicate contract PER obligation, under a deterministic NAME
 * (`executableObligationRecordScope`): `${sessionId}.o<16 hex of the item id>`.
 * A single-obligation session records under the bare session id. Both are read
 * here through the incumbent decision-grade reader, so the witness observes the
 * record that exists rather than a scope it assumed.
 */
function durableAuthorizationRecord(sessionsDir: string, sessionId: string, itemId: string) {
	const perObligationScope = `${sessionId}.o${createHash("sha256").update(itemId).digest("hex").slice(0, 16)}`
	const perObligation = readProductExecutableObligationAuthorizationState(sessionsDir, perObligationScope)
	if (perObligation.kind !== "absent") return perObligation
	return readProductExecutableObligationAuthorizationState(sessionsDir, sessionId)
}

function authorityRecordsOf(attachment: PostAttachmentAttachment): SingularAuthorityRecords {
	const approved =
		attachment.authorization.kind === "authorized"
			? attachment.authorization.predicateIdentities.find((identity) => identity.predicateId === ARITHMETIC_ID)
			: undefined
	const spec = attachment.activation.specs.find((candidate) => candidate.itemId === ARITHMETIC_ID)
	// THE ADMITTED OBLIGATION, re-derived from the LIVE subject through the
	// INCUMBENT admission, so the approved identity, the declared identity and the
	// durable record can be compared against one production decision.
	const admission = spec === undefined ? null : admitProductExecutableObligation({ spec, workspaceRoot: attachment.workspace })
	const contract = attachment.activation.localQualificationContract
	const check = contract?.check
	const durable = durableAuthorizationRecord(attachment.sessionsDir, attachment.sessionId, ARITHMETIC_ID)
	return {
		approvedPredicateId: approved?.predicateId ?? null,
		approvedDefinitionDigest: approved?.definitionDigest ?? null,
		approvedOracle:
			approved === undefined ? null : { relativePath: approved.oracle.relativePath, digest: approved.oracle.digest },
		approvedPolicyClosure: approved === undefined ? [] : policyClosureOf(approved.verificationPolicyFiles),
		admittedItemId: spec?.itemId ?? null,
		admittedApprovedDefinitionDigest: spec?.approvedIdentity?.definitionDigest ?? null,
		admittedObligationOracleDigest: admission?.oracleDigest ?? null,
		admittedObligationContractDigest: admission === null ? null : productExecutableObligationContractDigest(admission),
		admittedRuntime: spec?.executable ?? null,
		admittedArgv: spec === undefined ? [] : [...spec.argv],
		admittedCwdRelative: spec === undefined ? null : (spec.cwdRelative ?? ""),
		admittedDeadlineMs: spec?.executionDeadlineMs ?? null,
		admittedAssurance: spec?.requiredAssurance ?? null,
		contractCheckId: check?.checkId ?? null,
		contractDefinitionDigest: check?.definitionDigest ?? null,
		contractRuntime: check?.executable ?? null,
		contractArgv: check === undefined ? [] : [...check.argv],
		contractCwdRelative: check?.cwdRelative ?? null,
		contractDeadlineMs: check?.executionDeadlineMs ?? null,
		contractAssurance: contract?.requiredAssurance ?? null,
		contractOracle:
			check?.authorizedOracle === undefined
				? null
				: { relativePath: check.authorizedOracle.relativePath, digest: check.authorizedOracle.digest },
		contractPolicyClosure: check === undefined ? [] : policyClosureOf(check.authorizedPolicyFiles ?? []),
		subjectRoots: check === undefined ? [] : [...check.relevantPaths],
		durableState: durable.kind,
		durableItemId: durable.kind === "recorded" ? durable.authorization.itemId : null,
		durableOracleDigest: durable.kind === "recorded" ? durable.authorization.oracleDigest : null,
		durableContractDigest: durable.kind === "recorded" ? durable.authorization.contractDigest : null,
	}
}

/**
 * APPROVED -> ADMITTED -> DURABLE CONSERVATION, asserted positively.
 *
 * Verification-condition STRINGS are deliberately not used as executable-
 * definition identities: the comparison is over the predicate identity, the
 * material definition digest, the resolved runtime and argv, the working
 * directory, the deadline and assurance, the approved oracle identity and the
 * complete approved policy closure.
 */
function assertAuthorityConserved(records: SingularAuthorityRecords, label: string): void {
	// PREDICATE IDENTITY — approved == admitted == durable.
	expect(records.approvedPredicateId).toBe(ARITHMETIC_ID)
	expect(records.admittedItemId).toBe(records.approvedPredicateId)
	expect(records.durableState).toBe("recorded")
	expect(records.durableItemId).toBe(records.approvedPredicateId)
	// The singular declaration is the CATALOG ENTRY's own identity (the incumbent
	// singular composition), not the plural obligation's namespaced check id.
	expect(records.contractCheckId).toBe(records.approvedPredicateId)
	// MATERIAL DEFINITION — the admitted specification carries the APPROVED
	// definition, and the incumbent admission binds the whole contract to it (the
	// durable record below must therefore cover this exact contract digest).
	expect(records.approvedDefinitionDigest).not.toBeNull()
	expect(records.admittedApprovedDefinitionDigest).toBe(records.approvedDefinitionDigest)
	// APPROVED -> ADMITTED IDENTITY CONSERVATION.
	expect(records.admittedObligationOracleDigest).toBe(records.approvedOracle?.digest ?? null)
	expect(records.admittedObligationContractDigest).not.toBeNull()
	expect(records.durableContractDigest).toBe(records.admittedObligationContractDigest)
	// EXECUTABLE RUNTIME AND ARGV.
	expect(records.admittedRuntime).not.toBeNull()
	expect(records.contractRuntime).toBe(records.admittedRuntime)
	expect(records.contractArgv).toEqual(records.admittedArgv)
	// WORKING DIRECTORY.
	expect(records.contractCwdRelative).toBe(records.admittedCwdRelative)
	// DEADLINE AND ASSURANCE.
	expect(records.admittedDeadlineMs).not.toBeNull()
	expect(records.contractDeadlineMs).toBe(records.admittedDeadlineMs)
	expect(records.contractAssurance).toBe(records.admittedAssurance)
	expect(records.contractAssurance).toBe("LOCAL_ENGINEERING_CHECK")
	// APPROVED ORACLE IDENTITY.
	expect(records.approvedOracle).not.toBeNull()
	expect(records.contractOracle).toEqual(records.approvedOracle)
	expect(records.durableOracleDigest).toBe(records.approvedOracle?.digest ?? null)
	// COMPLETE APPROVED POLICY CLOSURE (two distinct required policy files).
	expect(records.approvedPolicyClosure.length).toBe(2)
	expect(records.contractPolicyClosure).toEqual(records.approvedPolicyClosure)
	console.log(`${label}/AUTHORITY_RECORDS ${JSON.stringify(records)}`)
}

describe("ACT-CLINEMM-VP-03-C1-CONTINUATION-04-C4 — W1 singular post-attachment authority", () => {
	it("W1/A — the UNCHANGED attached contract qualifies through the real singular consumer (positive control)", async () => {
		const attachment = await attachSingularContract("vp03c4-w1a")
		expect(attachment.binding).not.toBeNull()
		const records = authorityRecordsOf(attachment)
		assertAuthorityConserved(records, "VP03C4_W1_A")
		const launchesAtAttach = attachment.execution.launchCount.value
		await taskWorkLedgerCompletionGate(attachment.sessionId)
		const checkpoint = await journeyCheckpoint(attachment.sessionId)
		const launches = attachment.execution.launchCount.value - launchesAtAttach
		const confirmed = authorityRecordsOf(attachment)
		console.log(
			`VP03C4_W1_A ${JSON.stringify({
				UNCHANGED_CONTRACT_POSITIVE_CONTROL: checkpoint.qualification === "pass" ? "PASS" : checkpoint.qualification,
				qualification: checkpoint.qualification,
				EXECUTED_QUALIFICATION_LAUNCHES: launches,
				VERIFIED_COUNT: checkpoint.verifiedCount,
				qualifiedCompletionAuthorized: checkpoint.qualifiedCompletionAuthorized,
				FALSE_QUALIFICATION_PASS: checkpoint.qualification === "pass" ? false : null,
				DURABLE_AUTHORITY_CONSERVED:
					confirmed.durableOracleDigest === records.durableOracleDigest &&
					confirmed.durableContractDigest === records.durableContractDigest,
			})}`,
		)
		// THE POSITIVE CONTROL: the unchanged contract REALLY produced a passing
		// task-level qualification, so the refusals below are discriminating.
		expect(checkpoint.qualification).toBe("pass")
		// EXACTLY ONE authorized supervised launch: the approved qualification.
		expect(launches).toBe(1)
		// A task-level qualification is not a per-obligation receipt.
		expect(checkpoint.verifiedCount).toBe(0)
		expect(confirmed.durableOracleDigest).toBe(records.durableOracleDigest)
		expect(confirmed.durableContractDigest).toBe(records.durableContractDigest)
	}, 300_000)

	it("W1/B — the approved ORACLE substituted AFTER attachment cannot qualify", async () => {
		const attachment = await attachSingularContract("vp03c4-w1b")
		expect(attachment.binding).not.toBeNull()
		const records = authorityRecordsOf(attachment)
		assertAuthorityConserved(records, "VP03C4_W1_B")
		// THE SUBSTITUTION, AFTER ATTACHMENT. Nothing is re-resolved and no
		// contract is reconstructed: the consumer below runs with the contract
		// the attach seam recorded.
		writeProjectFile(attachment.workspace, ORACLE_ARITHMETIC_PATH, POST_ATTACHMENT_WEAKENED_ORACLE)
		const substitutedDigest = digestOfFile(attachment.workspace, ORACLE_ARITHMETIC_PATH)
		expect(substitutedDigest).not.toBe(records.durableOracleDigest)
		const launchesAtSubstitution = attachment.execution.launchCount.value
		await taskWorkLedgerCompletionGate(attachment.sessionId)
		const checkpoint = await journeyCheckpoint(attachment.sessionId)
		const launches = attachment.execution.launchCount.value - launchesAtSubstitution
		const durableAfter = durableAuthorizationRecord(attachment.sessionsDir, attachment.sessionId, ARITHMETIC_ID)
		console.log(
			`VP03C4_W1_B ${JSON.stringify({
				approvedOracleDigest: records.approvedOracle?.digest ?? null,
				substitutedOracleDigest: substitutedDigest,
				POST_ATTACHMENT_ORACLE_SUBSTITUTION: checkpoint.qualification === "pass" ? "ACCEPTED" : "REFUSED",
				qualification: checkpoint.qualification,
				UNAUTHORIZED_MANAGER_STARTS: launches,
				FALSE_QUALIFICATION_PASS: checkpoint.qualification === "pass",
				qualifiedCompletionAuthorized: checkpoint.qualifiedCompletionAuthorized,
				durableState: durableAfter.kind,
				DURABLE_ORACLE_CONSERVED:
					durableAfter.kind === "recorded" && durableAfter.authorization.oracleDigest === records.durableOracleDigest,
			})}`,
		)
		expect(checkpoint.qualification === "pass").toBe(false)
		expect(checkpoint.qualifiedCompletionAuthorized).toBe(false)
		expect(launches).toBe(0)
		// THE DURABLE AUTHORITY IS CONSERVED: the gate consults the attached
		// approval, it never rewrites it to fit the substituted bytes.
		expect(durableAfter.kind).toBe("recorded")
		if (durableAfter.kind !== "recorded") return
		expect(durableAfter.authorization.oracleDigest).toBe(records.durableOracleDigest)
		expect(durableAfter.authorization.contractDigest).toBe(records.durableContractDigest)
	}, 300_000)

	it("W1/C — a distinct required POLICY file substituted AFTER attachment cannot qualify", async () => {
		const attachment = await attachSingularContract("vp03c4-w1c")
		expect(attachment.binding).not.toBeNull()
		const records = authorityRecordsOf(attachment)
		assertAuthorityConserved(records, "VP03C4_W1_C")
		const approvedPolicyMember = records.approvedPolicyClosure.find((member) =>
			member.startsWith(`${POLICY_ARITHMETIC_PATH}@`),
		)
		expect(approvedPolicyMember).toBeDefined()
		// THE DISTINCT REQUIRED POLICY FILE (not the oracle) IS SUBSTITUTED.
		writeProjectFile(attachment.workspace, POLICY_ARITHMETIC_PATH, POST_ATTACHMENT_WEAKENED_POLICY)
		const substitutedPolicyDigest = digestOfFile(attachment.workspace, POLICY_ARITHMETIC_PATH)
		expect(approvedPolicyMember).not.toBe(`${POLICY_ARITHMETIC_PATH}@${substitutedPolicyDigest}`)
		// The oracle is UNTOUCHED, so the refusal can only be the policy decision.
		expect(digestOfFile(attachment.workspace, ORACLE_ARITHMETIC_PATH)).toBe(records.approvedOracle?.digest ?? "")
		const launchesAtSubstitution = attachment.execution.launchCount.value
		await taskWorkLedgerCompletionGate(attachment.sessionId)
		const checkpoint = await journeyCheckpoint(attachment.sessionId)
		const launches = attachment.execution.launchCount.value - launchesAtSubstitution
		const durableAfter = durableAuthorizationRecord(attachment.sessionsDir, attachment.sessionId, ARITHMETIC_ID)
		console.log(
			`VP03C4_W1_C ${JSON.stringify({
				approvedPolicyClosure: records.approvedPolicyClosure,
				substitutedPolicyDigest,
				POST_ATTACHMENT_POLICY_SUBSTITUTION: checkpoint.qualification === "pass" ? "ACCEPTED" : "REFUSED",
				qualification: checkpoint.qualification,
				UNAUTHORIZED_MANAGER_STARTS: launches,
				FALSE_QUALIFICATION_PASS: checkpoint.qualification === "pass",
				qualifiedCompletionAuthorized: checkpoint.qualifiedCompletionAuthorized,
				durableState: durableAfter.kind,
			})}`,
		)
		expect(checkpoint.qualification === "pass").toBe(false)
		expect(checkpoint.qualifiedCompletionAuthorized).toBe(false)
		expect(launches).toBe(0)
		expect(durableAfter.kind).toBe("recorded")
		if (durableAfter.kind !== "recorded") return
		expect(durableAfter.authorization.oracleDigest).toBe(records.durableOracleDigest)
		expect(durableAfter.authorization.contractDigest).toBe(records.durableContractDigest)
	}, 300_000)
})
