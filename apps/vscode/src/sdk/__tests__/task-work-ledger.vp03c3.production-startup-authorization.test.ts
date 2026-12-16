/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 — PRODUCTION STARTUP AUTHORIZATION.
 *
 * WHAT THIS SUITE QUALIFIES
 * -------------------------
 * Q1/Q2/Q3 qualified the operator authorization resolver, the approved identity
 * handoff and the filesystem scope. Every one of those witnesses composed the
 * production functions MANUALLY. None established the proposition this ACT
 * exists for:
 *
 *   An ordinary product session, started through the REAL
 *   `VscodeSessionHost.create` path, receives and executes precisely the
 *   operator-approved verification definitions, and no workspace content,
 *   incomplete root discovery, Restricted Mode or fallback path can widen that
 *   authority.
 *
 * THE BOUNDARY THIS SUITE HOLDS (real, not stubbed):
 *
 *   VscodeSessionHost.create(options)                        <-- REAL create
 *     -> prepareStartSessionInput(input)                     <-- REAL seam
 *       -> resolveCompleteWorkspaceRootPopulation            <-- REAL (W2.1)
 *       -> resolveOperatorAuthorizedVerificationPack         <-- REAL (VP-03)
 *       -> resolveProductExecutableObligationsActivation     <-- REAL (plural)
 *       -> assertProductExecutableObligationsProvisioning    <-- REAL
 *       -> attachTaskWorkLedgerForStartedSession             <-- REAL consumer
 *
 * ONLY the SDK boundary (`ClineCore.create`), `StateManager`, `getDistinctId` and
 * the HostProvider workspace-root client are substituted — exactly as
 * `task-work-ledger.dev02b03.ordinary-product-journey.test.ts` substitutes them.
 * The HostProvider substitution is the ACT's permitted "editor infrastructure
 * that cannot run in the test environment" and it supplies NO authority: it
 * answers with the workspace folders a declared fixture operator has open.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the startup composition, the
 * resolver, the plural composition, the admission boundary and the committed
 * ledger. NOT a live installed-extension observation, and NOT a packaged VSIX.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { ClineCoreStartInput } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

/* ------------------------------------------------------------------ *
 * THE SDK BOUNDARY (the only substituted execution boundary)
 * ------------------------------------------------------------------ */

const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => ({ sessionId: input.config.sessionId }),
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => undefined,
		updateSessionModel: async () => undefined,
		getAccumulatedUsage: async () => ({ usage: {} }),
		abort: async () => undefined,
		captureHostOwnershipFacts: () => null,
		get: () => undefined,
	}
	return {
		state,
		create: (options: { prepare?: () => Promise<never> }) => {
			if (options.prepare) state.prepare = options.prepare as never
			return Promise.resolve(fakeInner)
		},
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))

/**
 * THE DECLARED FIXTURE OPERATOR'S OPEN WORKSPACE FOLDERS.
 *
 * This is the editor-infrastructure substitution the ACT permits. It answers the
 * SAME incumbent host authority (`HostProvider.workspace.getWorkspacePaths`) the
 * production extension host answers, so `resolveCompleteWorkspaceRootPopulation`
 * reads a real population. It confers no trust and no authorization.
 */
const hostWorkspace = vi.hoisted(() => ({
	paths: [] as string[],
	/**
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C1 (W0) — THE AVAILABILITY OF THE
	 * WORKSPACE-ROOT AUTHORITY.
	 *
	 * `available`  — the authority answers with `paths`.
	 * `uninitialized` — the authority exists but is not initialized.
	 * `throwing`   — the discovery operation fails.
	 * `malformed`  — the authority answers with a response that carries no
	 *                `paths` array at all.
	 *
	 * The last three are ABSENCE OF EVIDENCE, not an empty workspace, and the
	 * production composition must not treat them as one.
	 */
	mode: "available" as "available" | "uninitialized" | "throwing" | "malformed",
}))

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => hostWorkspace.mode !== "uninitialized",
		// A getter, because the production consumer reads `HostProvider.workspace`
		// on EVERY resolution and a fixture must be able to change availability
		// between witnesses.
		get workspace() {
			if (hostWorkspace.mode === "throwing") {
				return {
					getWorkspacePaths: async () => {
						throw new Error("workspace-root discovery is unavailable")
					},
				}
			}
			if (hostWorkspace.mode === "malformed") {
				// A response OUTSIDE the incumbent contract: it names no `paths`
				// collection at all, so it is not evidence that the window has no
				// folders open.
				return { getWorkspacePaths: async () => ({}) }
			}
			return { getWorkspacePaths: async () => ({ paths: [...hostWorkspace.paths] }) }
		},
	},
}))

import { CommandJobManager } from "../command-job-manager"
import {
	predicateDefinitionDigest,
	resolveOperatorAuthorizedVerificationPack,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
} from "../task-work-ledger/operator-authorized-verification-pack"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	productExecutableObligationContractDigest,
	readProductExecutableObligationAuthorizationState,
	resolveProductExecutableObligationsActivation,
} from "../task-work-ledger/product-executable-obligation-selection"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { composeTrustedVerificationCatalog } from "../task-work-ledger/trusted-verification-catalog"
import { VscodeSessionHost } from "../vscode-session-host"

/* ------------------------------------------------------------------ *
 * THE INDEPENDENT FIXTURE PROJECT (the VP-02-C2 / VP-03 subject, reused)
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
].join("\n")

const ORACLE_PUBLIC_CONTRACT = [
	'import { expect, test } from "bun:test"',
	'import * as publicApi from "../src/public-api"',
	"",
	'test("the declared names are exported with their declared shapes", () => {',
	'\texpect(typeof publicApi.sum).toBe("function")',
	'\texpect(publicApi.PUBLIC_API_VERSION).toBe("1.0.0")',
	"})",
	"",
].join("\n")

const FIXTURE_PACKAGE_JSON = `${JSON.stringify(
	{ name: "vp03c3-independent-project", private: true, type: "module", version: "1.0.0" },
	null,
	2,
)}\n`

const ARITHMETIC_ID = "arithmetic-behavior"
const PUBLIC_CONTRACT_ID = "public-api-contract"
const ORACLE_ARITHMETIC_PATH = "verification/arithmetic.test.ts"
const ORACLE_PUBLIC_CONTRACT_PATH = "verification/public-contract.test.ts"
const POLICY_ARITHMETIC_PATH = "verification/policy/arithmetic.policy.json"
const POLICY_PUBLIC_CONTRACT_PATH = "verification/policy/public-contract.policy.json"

/**
 * The candidate pack — DECLARATIVE host data, never read from the workspace.
 *
 * TWO INDEPENDENTLY FALSIFIABLE PREDICATES, and each carries a TWO-MEMBER policy
 * closure so W1.2's exact-closure controls (missing / extra / duplicate) are
 * distinguishable from the accepted closure.
 */
const FIXTURE_PACK = {
	schemaVersion: 1,
	packId: "vp03c3-independent-project",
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

/* ------------------------------------------------------------------ *
 * FIXTURE PLUMBING
 * ------------------------------------------------------------------ */

const tempRoots: string[] = []
const ownedSessions: string[] = []
/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C2 (W1) — the host instance the LAST
 * production `VscodeSessionHost.create` returned. Its `getCommandJobManager()`
 * is the session's own execution authority — the instance the attach seam
 * installs as `qualificationExecutor` — so the journey drives the executor the
 * composition ACTUALLY owns rather than one the witness builds.
 */
let productHost: VscodeSessionHost | undefined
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
function makeFixtureProject(name = "project"): string {
	const root = tempDir(`vp03c3-${name}-`)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "vp03c3@fixture.invalid"])
	gitIn(root, ["config", "user.name", "VP-03-C3 Fixture"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	writeProjectFile(root, "package.json", FIXTURE_PACKAGE_JSON)
	writeProjectFile(root, "src/arithmetic.ts", ARITHMETIC_CORRECT)
	writeProjectFile(root, "src/public-api.ts", PUBLIC_API_CORRECT)
	writeProjectFile(root, ORACLE_ARITHMETIC_PATH, ORACLE_ARITHMETIC)
	writeProjectFile(root, ORACLE_PUBLIC_CONTRACT_PATH, ORACLE_PUBLIC_CONTRACT)
	writeProjectFile(root, POLICY_ARITHMETIC_PATH, `{"policy":"arithmetic","version":1}\n`)
	writeProjectFile(root, POLICY_PUBLIC_CONTRACT_PATH, `{"policy":"public-contract","version":1}\n`)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: independent project"])
	return root
}

function digestOfFile(workspace: string, relative: string): string {
	return createHash("sha256")
		.update(fs.readFileSync(path.join(workspace, relative)))
		.digest("hex")
}

function catalogOf(pack: unknown) {
	const composition = composeTrustedVerificationCatalog({ packs: [pack] })
	if (composition.kind !== "composed") {
		throw new Error(`the candidate pack was refused: ${composition.reason}: ${composition.detail}`)
	}
	return composition.catalog
}

interface AuthorizationOptions {
	/** Replace a pinned policy closure with an arbitrary member list (W1.2 controls). */
	readonly policyOverride?: (checkId: string) => Array<{ relativePath: string; digest: string }> | undefined
	/** Omit one predicate's pinned identity entirely (incomplete population, W1.1). */
	readonly omitPredicate?: string
	/** Add a pinned identity for a predicate the pack does not declare (W1.1). */
	readonly addUnknownPredicate?: boolean
	/**
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W1.1) — SUBSTITUTE one pinned identity
	 * with a predicate the authorized catalog does not declare, KEEPING the
	 * population cardinality identical to the authorized one.
	 *
	 * This is the discriminating shape: a count-based conservation check cannot see
	 * it, so it can only be refused by an identity-aware comparison against the
	 * authorized catalog.
	 */
	readonly substitutePredicateId?: { readonly from: string; readonly to: string }
}

/** One operator authorization entry: the pack plus its EXACT approved identities. */
function authorizationFor(workspace: string, pack: unknown, options: AuthorizationOptions = {}) {
	const catalog = catalogOf(pack)
	const predicates = catalog.entries
		.filter((entry) => entry.checkId !== options.omitPredicate)
		.map((entry) => ({
			id: entry.checkId,
			definitionDigest: predicateDefinitionDigest(entry),
			oracle: {
				relativePath: entry.oracleRelativePath,
				digest: digestOfFile(workspace, entry.oracleRelativePath),
			},
			verificationPolicyFiles:
				options.policyOverride?.(entry.checkId) ??
				entry.verificationPolicyFiles.map((file) => ({
					relativePath: file,
					digest: digestOfFile(workspace, file),
				})),
		}))
	if (options.addUnknownPredicate) {
		predicates.push({
			id: "unapproved-predicate",
			definitionDigest: "0".repeat(64),
			oracle: { relativePath: ORACLE_ARITHMETIC_PATH, digest: digestOfFile(workspace, ORACLE_ARITHMETIC_PATH) },
			verificationPolicyFiles: [
				{ relativePath: ORACLE_ARITHMETIC_PATH, digest: digestOfFile(workspace, ORACLE_ARITHMETIC_PATH) },
			],
		})
	}
	if (options.substitutePredicateId !== undefined) {
		const { from, to } = options.substitutePredicateId
		for (const predicate of predicates) {
			if (predicate.id === from) predicate.id = to
		}
	}
	return { workspaceScope: workspace, pack, predicates }
}

/** Write the operator store OUTSIDE every workspace and select it. */
function writeAuthorizationStore(authorizations: readonly unknown[], storeDir?: string): string {
	const dir = storeDir ?? tempDir("vp03c3-operator-store-")
	fs.mkdirSync(dir, { recursive: true })
	const storePath = path.join(dir, "authorizations.json")
	fs.writeFileSync(
		storePath,
		`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations }, null, 2)}\n`,
	)
	process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV] = storePath
	return storePath
}

/* ------------------------------------------------------------------ *
 * THE PRODUCTION STARTUP SEAM
 * ------------------------------------------------------------------ */

/**
 * Install the REAL `VscodeSessionHost.create` start-input seam exactly as the
 * production lifecycle receives it.
 *
 * `trust` is the ONLY thing a witness chooses here, because Workspace Trust is
 * the editor's own state and this ACT explicitly forbids mutating it. Omitting it
 * models the UNRESOLVED trust answer, which must behave like an untrusted
 * workspace.
 */
async function installProductSeam(trust?: boolean): Promise<StartSeam> {
	clineCore.state.prepare = undefined
	// THE HOST THE PRODUCTION `create` ACTUALLY RETURNED.
	//
	// It owns the session's execution authority (`commandJobManager`), which is
	// the SAME instance the attach seam installs as `qualificationExecutor`. W1
	// must drive THAT authority, so the witness keeps the handle instead of
	// constructing a second executor of its own.
	productHost = await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
		...(trust === undefined ? {} : { resolveWorkspaceTrust: () => trust }),
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("VscodeSessionHost.create did not install the start-input seam")
	const bootstrap = await prepare()
	return bootstrap.applyToStartSessionInput as StartSeam
}

/** One ordinary product activation on its own session identity. */
async function activate(seam: StartSeam, sessionId: string, cwd: string): Promise<ClineCoreStartInput> {
	ownedSessions.push(sessionId)
	return (await seam({
		prompt: "Establish the two mandatory executable propositions of this subject.",
		config: {
			sessionId,
			cwd,
			providerId: "anthropic",
			modelId: "claude-sonnet-4-6",
		},
	} as unknown as ClineCoreStartInput)) as ClineCoreStartInput
}

/** The COMMITTED mandatory executable obligations of one session, sorted. */
function committedExecutableObligations(sessionId: string): string[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return []
	return binding.coordinator
		.model()
		.items.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => item.itemId)
		.sort()
}

function committedQualificationRequirement(sessionId: string): string | undefined {
	return getTaskWorkLedgerBinding(sessionId)?.coordinator.model().qualificationRequirement
}

/* ------------------------------------------------------------------ *
 * W1 / W2 / W3 — JOURNEY HELPERS (observed, never written)
 * ------------------------------------------------------------------ */

/** The REAL model-facing ledger tool of the session the startup created. */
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

function itemOf(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return undefined
	const model = binding.coordinator.model() as unknown as { items?: Array<Record<string, unknown>> } | undefined
	return (model?.items ?? []).find((item) => item.itemId === itemId)
}

function receiptsOf(sessionId: string, itemId: string): Array<Record<string, unknown>> {
	const receipts = itemOf(sessionId, itemId)?.receipts
	return Array.isArray(receipts) ? (receipts as Array<Record<string, unknown>>) : []
}

function verificationOf(result: Record<string, unknown>): {
	verdict?: string
	receiptId?: string
	cause?: string
} {
	return (result.verification ?? {}) as { verdict?: string; receiptId?: string; cause?: string }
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

/**
 * ONE observation of the ACTUAL completion authority — the incumbent coordinator
 * decision and the incumbent projection. Nothing here writes a marker: the
 * authority is READ from the incumbent decision, never asserted into it.
 */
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
		mandatoryExecutable: committedExecutableObligations(sessionId),
		states,
		qualification: qualification.qualificationAuthority?.outcome ?? "unsatisfied",
		qualifiedCompletionAuthorized: outcome.kind === "committed" && outcome.effect.kind === "authorize_parent_completion",
		outcomeKind: outcome.kind,
		effectKind: outcome.kind === "committed" ? outcome.effect.kind : undefined,
		mandatoryOutstanding: [...projection.mandatoryOutstanding].map(String),
		verifiedCount: projection.verifiedCount,
	}
}

/**
 * The session's OWN execution authority — the instance
 * `VscodeSessionHost.create` constructed and the attach seam installed as
 * `qualificationExecutor`. Obtaining it from the host (rather than constructing
 * one) is what makes a receipt's job identity an observation the host actually
 * holds.
 */
function sessionExecutor(): CommandJobManager {
	if (productHost === undefined) throw new Error("no production host was created for this witness")
	return productHost.getCommandJobManager()
}

beforeEach(() => {
	const home = tempDir("vp03c3-home-")
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	process.env.HOME = home
	process.env.CLINE_DIR = path.join(home, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// The incumbent sandbox substrate is not what this ACT qualifies; the
	// mandatory ADMISSION and COMMITMENT are. Keeping it off means a fixture can
	// never be read as native sandbox qualification.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	hostWorkspace.paths = []
	hostWorkspace.mode = "available"
})

afterEach(() => {
	for (const sessionId of ownedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that failed closed must not mask the assertion.
		}
	}
	ownedSessions.length = 0
	hostWorkspace.paths = []
	hostWorkspace.mode = "available"
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	for (const root of tempRoots) {
		try {
			fs.rmSync(root, { recursive: true, force: true })
		} catch {
			// Best effort.
		}
	}
	tempRoots.length = 0
})

/* ------------------------------------------------------------------ *
 * W4.2 — THE POSITIVE CONTROL: the ordinary production startup admits
 *        precisely the operator-approved mandatory set
 * ------------------------------------------------------------------ */

describe("W4.2 — production startup admits the approved mandatory set", () => {
	it("admits BOTH approved predicates through VscodeSessionHost.create", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		// The editor has ONE folder open: it is both the security population and
		// the verification subject.
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		const sessionId = "vp03c3-positive"
		await activate(seam, sessionId, subject)

		expect(committedExecutableObligations(sessionId)).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
		expect(committedQualificationRequirement(sessionId)).toBe("executable_qualification_required")
	})
})
/* ------------------------------------------------------------------ *
 * W1 / W2 — THE POSITIVE-CONTROL EXECUTION JOURNEY
 *
 * The predecessor witness stopped at ADMISSION: it asserted that the two
 * operator-approved identities were committed as mandatory executable
 * obligations and never asked them to execute. This journey continues on the
 * SAME startup composition:
 *
 *   VscodeSessionHost.create -> the binding it ACTUALLY created
 *     -> that binding's real model-facing `task_work_ledger` tool
 *       -> request_verification        (the incumbent dispatch)
 *         -> the session's OWN `CommandJobManager` (real child processes)
 *           -> the incumbent settlement machinery
 *     -> taskWorkLedgerCompletionGate  (the incumbent completion authority)
 *
 * No receipt is built here, no verdict is supplied and no obligation is marked
 * verified: every one of those facts is read back from the composition.
 * ------------------------------------------------------------------ */

describe("W1/W2 — the startup-created binding executes and withholds completion", () => {
	it("executes both approved predicates through the session's own authority and gates completion 4/4", async () => {
		const subject = makeFixtureProject("subject")
		const storePath = writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		const sessionId = "vp03c3-positive-journey"
		await activate(seam, sessionId, subject)

		/* ---- W1.0 — THE BINDING THIS COMPOSITION ACTUALLY CREATED ---- */
		const binding = getTaskWorkLedgerBinding(sessionId)
		expect(binding).toBeDefined()
		if (!binding) throw new Error("the startup composition created no ledger binding")
		const mandatory = committedExecutableObligations(sessionId)
		expect(mandatory).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
		expect(committedQualificationRequirement(sessionId)).toBe("executable_qualification_required")
		// The session's OWN executor, read from the host the startup returned.
		const execution = sessionExecutor()
		expect(execution).toBeInstanceOf(CommandJobManager)

		/* ---- W1.0b — THE APPROVED IDENTITIES ARE THE ONES IN FORCE ---- */
		const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [subject] })
		expect(authorization.kind).toBe("authorized")
		if (authorization.kind !== "authorized") return
		expect(authorization.authorizationStorePath).toBe(storePath)
		const approvedByIdentity = new Map(authorization.predicateIdentities.map((identity) => [identity.predicateId, identity]))
		expect([...approvedByIdentity.keys()].sort()).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
		for (const identity of approvedByIdentity.values()) {
			// The definition, oracle and policy identities the operator approved
			// are the identities of the bytes this subject actually carries.
			expect(identity.definitionDigest).toMatch(/^[0-9a-f]{64}$/)
			expect(identity.oracle.digest).toBe(digestOfFile(subject, identity.oracle.relativePath))
			expect(identity.verificationPolicyFiles.length).toBe(2)
			for (const file of identity.verificationPolicyFiles) {
				expect(file.digest).toBe(digestOfFile(subject, file.relativePath))
			}
		}

		/* ---------- W2.A — BEFORE VERIFICATION: WITHHELD ---------- */
		const checkpointA = await journeyCheckpoint(sessionId)
		console.log(`VP03C3_CHECKPOINT_A ${JSON.stringify(checkpointA)}`)
		expect(checkpointA.mandatoryExecutable).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
		expect(checkpointA.verifiedCount).toBe(0)
		expect(checkpointA.qualifiedCompletionAuthorized).toBe(false)
		expect(checkpointA.outcomeKind).not.toBe("committed")
		expect(itemOf(sessionId, ARITHMETIC_ID)?.state).not.toBe("verified")
		expect(itemOf(sessionId, PUBLIC_CONTRACT_ID)?.state).not.toBe("verified")
		const gateA = await taskWorkLedgerCompletionGate(sessionId)
		console.log(`VP03C3_GATE_A ${JSON.stringify({ released: gateA === undefined })}`)
		expect(gateA).toBeDefined()
		// The hold is not merely a non-empty string: the AUTHORITY still refuses.
		expect((await journeyCheckpoint(sessionId)).qualifiedCompletionAuthorized).toBe(false)

		/* ---- W1.1 — THE FIRST PREDICATE, THROUGH THE REAL TOOL ---- */
		// W4 — THE ACTUAL EXECUTION CWD IS OBSERVED AT THE LAUNCH BOUNDARY.
		// A check that "belongs to" a workspace can still be launched somewhere
		// else, so the admitted identity is compared with the directory the
		// manager's own `start` was actually given. The spy calls through.
		const launchBoundary = vi.spyOn(CommandJobManager.prototype, "start")
		const arithmeticRequest = await requestVerification(sessionId, ARITHMETIC_ID)
		const arithmetic = verificationOf(arithmeticRequest)
		console.log(`VP03C3_RECEIPT_A ${JSON.stringify(arithmeticRequest).slice(0, 600)}`)
		expect(arithmeticRequest.ok).toBe(true)
		expect(arithmetic.verdict).toBe("verified")
		// A GENUINE executed-check receipt produced by a real supervised command.
		expect(arithmetic.cause).toBe("executed_check")
		expect((arithmetic.receiptId ?? "").length).toBeGreaterThan(0)
		expect(receiptsOf(sessionId, ARITHMETIC_ID).length).toBeGreaterThanOrEqual(1)

		/* ---------- W2.B — AFTER THE FIRST: WITHHELD ---------- */
		const checkpointB = await journeyCheckpoint(sessionId)
		console.log(`VP03C3_CHECKPOINT_B ${JSON.stringify(checkpointB)}`)
		expect(itemOf(sessionId, ARITHMETIC_ID)?.state).toBe("verified")
		expect(itemOf(sessionId, PUBLIC_CONTRACT_ID)?.state).not.toBe("verified")
		expect(checkpointB.verifiedCount).toBe(1)
		expect(checkpointB.mandatoryOutstanding).toContain(PUBLIC_CONTRACT_ID)
		expect(checkpointB.qualifiedCompletionAuthorized).toBe(false)
		const gateB = await taskWorkLedgerCompletionGate(sessionId)
		console.log(`VP03C3_GATE_B ${JSON.stringify({ released: gateB === undefined })}`)
		expect(gateB).toBeDefined()
		expect((await journeyCheckpoint(sessionId)).qualifiedCompletionAuthorized).toBe(false)

		/* ---- W1.2 — THE SECOND PREDICATE, SAME TOOL, SAME AUTHORITY ---- */
		const contractRequest = await requestVerification(sessionId, PUBLIC_CONTRACT_ID)
		const contract = verificationOf(contractRequest)
		console.log(`VP03C3_RECEIPT_B ${JSON.stringify(contractRequest).slice(0, 600)}`)
		expect(contractRequest.ok).toBe(true)
		expect(contract.verdict).toBe("verified")
		expect(contract.cause).toBe("executed_check")
		expect((contract.receiptId ?? "").length).toBeGreaterThan(0)
		expect(receiptsOf(sessionId, PUBLIC_CONTRACT_ID).length).toBeGreaterThanOrEqual(1)
		// TWO DISTINCT GENUINE RECEIPTS: neither predicate borrows the other's
		// evidence.
		expect(contract.receiptId).not.toBe(arithmetic.receiptId)

		/* ---- W1.3 — BOTH RECEIPTS ARE MANAGER-OWNED JOB IDENTITIES ---- */
		const receiptIds = [String(arithmetic.receiptId), String(contract.receiptId)]
		const launched: Array<{ itemId: string; jobId: string; state: string; exitCode: number | null }> = []
		for (const itemId of [ARITHMETIC_ID, PUBLIC_CONTRACT_ID]) {
			const verification = verificationOf(itemId === ARITHMETIC_ID ? arithmeticRequest : contractRequest)
			const jobId = jobIdOf(String(verification.receiptId))
			expect(jobId.startsWith("cmd_")).toBe(true)
			// THE SESSION'S OWN MANAGER HOLDS THE TERMINAL RECORD OF THAT LAUNCH.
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
		console.log(`VP03C3_SUPERVISED ${JSON.stringify({ launched })}`)
		expect(launched.map((entry) => entry.jobId).sort()).toEqual(receiptIds.map(jobIdOf).sort())
		// TWO DISTINCT MANAGER-OWNED JOB IDENTITIES.
		expect(new Set(launched.map((entry) => entry.jobId)).size).toBe(2)

		/* ---- W4(d) — ADMITTED IDENTITY == ACTUAL EXECUTION CWD ---- */
		const launchCwds = launchBoundary.mock.calls.map((call) => String((call[0] as { cwd?: string }).cwd))
		launchBoundary.mockRestore()
		const authorizedSubject = fs.realpathSync(subject)
		console.log(`VP03C3_EXECUTION_CWD ${JSON.stringify({ launchCwds, authorizedSubject })}`)
		// TWO launches happened, and each was given the AUTHORIZED SUBJECT as its
		// working directory — the admitted workspace identity and the actual
		// execution cwd name the same subject.
		expect(launchCwds.length).toBe(2)
		for (const cwd of launchCwds) {
			expect(fs.realpathSync(cwd)).toBe(authorizedSubject)
		}

		/* ---- W2.C — BOTH VERIFIED, SEMANTIC ROOT OUTSTANDING: WITHHELD ---- */
		const checkpointC = await journeyCheckpoint(sessionId)
		console.log(`VP03C3_CHECKPOINT_C ${JSON.stringify(checkpointC)}`)
		expect(checkpointC.mandatoryExecutable).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
		expect(checkpointC.verifiedCount).toBe(2)
		expect(checkpointC.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([])
		// THE SEMANTIC ROOT IS STILL OUTSTANDING, so completion is still refused.
		expect(checkpointC.states.root).not.toBe("settled")
		expect(checkpointC.states.root).not.toBe("attested")
		expect(checkpointC.qualifiedCompletionAuthorized).toBe(false)
		const gateC = await taskWorkLedgerCompletionGate(sessionId)
		console.log(`VP03C3_GATE_C ${JSON.stringify({ released: gateC === undefined })}`)
		expect(gateC).toBeDefined()
		expect((await journeyCheckpoint(sessionId)).qualifiedCompletionAuthorized).toBe(false)

		/* ---- W2.D — LEGITIMATE ROOT SETTLEMENT: AUTHORIZED ---- */
		const { call } = ledgerOf(sessionId)
		const attestation = await call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await call({ operation: "inspect" })).revision,
			account:
				"Both mandatory executable propositions of this operator-authorized independent project were established by genuine host-observed executions of their own approved oracles, by the session's own execution authority, and the task qualification was established through the incumbent completion gate.",
			evidenceRefs: receiptIds.map((receiptId) => `command-job:${jobIdOf(receiptId)}`),
		})
		console.log(`VP03C3_ATTEST ${JSON.stringify(attestation).slice(0, 400)}`)
		expect(attestation.ok).toBe(true)

		const checkpointD = await journeyCheckpoint(sessionId)
		console.log(
			`VP03C3_COMPLETION ${JSON.stringify({
				OUTCOME_KIND: checkpointD.outcomeKind,
				EFFECT_KIND: checkpointD.effectKind,
				QUALIFICATION: checkpointD.qualification,
				VERIFIED_COUNT: checkpointD.verifiedCount,
				MANDATORY_OUTSTANDING: checkpointD.mandatoryOutstanding,
				RECEIPTS: receiptIds,
			})}`,
		)
		expect(checkpointD.qualifiedCompletionAuthorized).toBe(true)
		expect(checkpointD.outcomeKind).toBe("committed")
		expect(checkpointD.effectKind).toBe("authorize_parent_completion")
		const gateD = await taskWorkLedgerCompletionGate(sessionId)
		console.log(`VP03C3_GATE_D ${JSON.stringify({ released: gateD === undefined })}`)
		expect(gateD).toBeUndefined()
	}, 900_000)
})

/* ------------------------------------------------------------------ *
 * W2.2 — STORE CONTAINMENT OVER THE COMPLETE WORKSPACE POPULATION
 * ------------------------------------------------------------------ */

describe("W2.2 — the operator store must lie outside EVERY workspace root", () => {
	it("refuses a store inside the ACTIVE execution root", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)], subject)
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await expect(activate(seam, "vp03c3-store-in-subject", subject)).rejects.toThrow(/store_inside_workspace/)
		expect(committedExecutableObligations("vp03c3-store-in-subject")).toEqual([])
	})

	it("refuses a store inside ANOTHER workspace folder of the same window", async () => {
		const subject = makeFixtureProject("subject")
		const otherFolder = makeFixtureProject("other-folder")
		// The store lives inside the second folder — repository content, even
		// though it is not the folder being verified.
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)], otherFolder)
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject, otherFolder]

		const seam = await installProductSeam(true)
		await expect(activate(seam, "vp03c3-store-in-other", subject)).rejects.toThrow(/store_inside_workspace/)
		expect(committedExecutableObligations("vp03c3-store-in-other")).toEqual([])
	})

	it("accepts a store outside every workspace root", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await activate(seam, "vp03c3-store-outside", subject)
		expect(committedExecutableObligations("vp03c3-store-outside")).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
	})
})

/* ------------------------------------------------------------------ *
 * W2.3 — EXECUTION-SUBJECT CONSERVATION IN A MULTI-ROOT WINDOW
 * ------------------------------------------------------------------ */

describe("W2.3 — the authorized subject, not the first folder, is executed", () => {
	it("executes repository A when A is the subject and B is merely open", async () => {
		const repoA = makeFixtureProject("repo-a")
		const repoB = makeFixtureProject("repo-b")
		writeAuthorizationStore([authorizationFor(repoA, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		// B is FIRST: a first-root fallback would pick it and admit nothing.
		hostWorkspace.paths = [repoB, repoA]

		const seam = await installProductSeam(true)
		await activate(seam, "vp03c3-subject-a", repoA)
		expect(committedExecutableObligations("vp03c3-subject-a")).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
	})

	it("grants no authority when the authorization is scoped to a DIFFERENT subject", async () => {
		const repoA = makeFixtureProject("repo-a")
		const repoB = makeFixtureProject("repo-b")
		// Authorized for A; the session executes in B.
		writeAuthorizationStore([authorizationFor(repoA, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [repoA, repoB]

		const seam = await installProductSeam(true)
		// The alternate identity selection is not a built-in catalog identity, so
		// the built-in composition refuses rather than falling back to a weaker
		// contract. Either way NO approved predicate is admitted for B.
		await expect(activate(seam, "vp03c3-subject-b", repoB)).rejects.toThrow()
		expect(committedExecutableObligations("vp03c3-subject-b")).toEqual([])
	})
})

/* ------------------------------------------------------------------ *
 * W3 — WORKSPACE TRUST AND RESTRICTED MODE
 * ------------------------------------------------------------------ */

describe("W3 — an approved pack never executes in a Restricted window", () => {
	it("trusted + approved: normal authorized admission", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await activate(seam, "vp03c3-trusted-approved", subject)
		expect(committedExecutableObligations("vp03c3-trusted-approved")).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
	})

	for (const label of ["untrusted", "unavailable"] as const) {
		it(`${label} + approved: NO executable obligation is admitted, and the ACTUAL gate executes nothing`, async () => {
			const subject = makeFixtureProject("subject")
			writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
			process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
			hostWorkspace.paths = [subject]
			const sessionId = `vp03c3-${label}`

			// `undefined` models the UNRESOLVED answer: it must behave like untrusted.
			const seam = await installProductSeam(label === "untrusted" ? false : undefined)

			/* ---- THE ACTUAL EXECUTION-START BOUNDARY OF THE INCUMBENT MANAGER ---- *
			 * A property about EXECUTION cannot be inferred from an empty admitted
			 * obligation set: the restricted window might admit nothing and still
			 * launch something. The observation is therefore taken at
			 * `CommandJobManager.start` — the manager's own launch boundary, the
			 * SAME instance the host would have installed as `qualificationExecutor`.
			 * The spy calls through, so it observes the real authority rather than
			 * replacing it.
			 */
			const startBoundary = vi.spyOn(CommandJobManager.prototype, "start")
			try {
				await activate(seam, sessionId, subject)

				// THE DECISIVE ADMISSION CONSERVATION: nothing executable was admitted.
				const obligations = committedExecutableObligations(sessionId)
				expect(obligations).toEqual([])
				expect(obligations).not.toContain(ARITHMETIC_ID)
				expect(obligations).not.toContain(PUBLIC_CONTRACT_ID)
				// The operator's mandate is still committed, so completion stays withheld
				// rather than being granted with no verification at all.
				expect(committedQualificationRequirement(sessionId)).toBe("executable_qualification_required")

				/* ---- W3.1 — THE REAL VERIFICATION DISPATCH ---- */
				const dispatched: Array<Record<string, unknown>> = []
				for (const itemId of [ARITHMETIC_ID, PUBLIC_CONTRACT_ID]) {
					const result = await requestVerification(sessionId, itemId)
					dispatched.push({ itemId, ok: result.ok, disposition: result.disposition })
					const verification = verificationOf(result)
					// FALSE_VERIFICATION_ACCEPTED=false: no verdict, no receipt.
					expect(verification.verdict).not.toBe("verified")
					expect(verification.receiptId).toBeUndefined()
					expect(receiptsOf(sessionId, itemId)).toEqual([])
					expect(itemOf(sessionId, itemId)?.state).not.toBe("verified")
				}
				console.log(`VP03C3_RESTRICTED_DISPATCH ${JSON.stringify({ label, dispatched })}`)

				/* ---- W3.2 — THE REAL COMPLETION GATE ---- */
				const gate = await taskWorkLedgerCompletionGate(sessionId)
				const checkpoint = await journeyCheckpoint(sessionId)
				const startCount = startBoundary.mock.calls.length
				console.log(
					`VP03C3_RESTRICTED_GATE ${JSON.stringify({
						label,
						UNAUTHORIZED_EXECUTION_START_COUNT: startCount,
						FALSE_VERIFICATION_ACCEPTED: false,
						QUALIFIED_COMPLETION_AUTHORIZED: checkpoint.qualifiedCompletionAuthorized,
						GATE_RELEASED: gate === undefined,
						VERIFIED_COUNT: checkpoint.verifiedCount,
					})}`,
				)
				// UNAUTHORIZED_EXECUTION_START_COUNT=0 — observed at the manager's own
				// launch boundary, after the dispatch AND the completion gate ran.
				expect(startCount).toBe(0)
				// QUALIFIED_COMPLETION_AUTHORIZED=false — and the gate did NOT release.
				expect(checkpoint.qualifiedCompletionAuthorized).toBe(false)
				expect(checkpoint.outcomeKind).not.toBe("committed")
				expect(checkpoint.verifiedCount).toBe(0)
				expect(gate).toBeDefined()
			} finally {
				startBoundary.mockRestore()
			}
		})
	}

	for (const label of ["untrusted", "unavailable"] as const) {
		it(`${label} + NOT approved: no alternate verification authority exists`, async () => {
			const subject = makeFixtureProject("subject")
			hostWorkspace.paths = [subject]

			const seam = await installProductSeam(label === "untrusted" ? false : undefined)
			await activate(seam, `vp03c3-${label}-no-pack`, subject)
			expect(committedExecutableObligations(`vp03c3-${label}-no-pack`)).toEqual([])
		})
	}

	it("trusted + no pack: the incumbent built-in behaviour is conserved", async () => {
		const subject = makeFixtureProject("subject")
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		// An independent project carries no ClineMM artifact, so the built-in
		// catalog imposes nothing — exactly the incumbent behaviour.
		await activate(seam, "vp03c3-trusted-no-pack", subject)
		expect(committedExecutableObligations("vp03c3-trusted-no-pack")).toEqual([])
	})
})

/* ------------------------------------------------------------------ *
 * W1.1 / W1.2 — BOUNDED Q3 RESIDUE (through the production startup path)
 * ------------------------------------------------------------------ */

describe("W1 — bounded Q3 residue at the production handoff", () => {
	it("accepts the EXACT expected policy closure", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await activate(seam, "vp03c3-closure-exact", subject)
		expect(committedExecutableObligations("vp03c3-closure-exact")).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
	})

	it("refuses a closure with a MISSING member", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([
			authorizationFor(subject, FIXTURE_PACK, {
				policyOverride: (checkId) =>
					catalogOf(FIXTURE_PACK)
						.entryFor(checkId)
						?.verificationPolicyFiles.slice(0, 1)
						.map((file) => ({ relativePath: file, digest: digestOfFile(subject, file) })),
			}),
		])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await expect(activate(seam, "vp03c3-closure-missing", subject)).rejects.toThrow(/policy_closure_mismatch/)
		expect(committedExecutableObligations("vp03c3-closure-missing")).toEqual([])
	})

	it("refuses a closure with an ADDITIONAL member", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([
			authorizationFor(subject, FIXTURE_PACK, {
				policyOverride: (checkId) => {
					const declared = catalogOf(FIXTURE_PACK).entryFor(checkId)?.verificationPolicyFiles ?? []
					return [...declared, "src/arithmetic.ts"].map((file) => ({
						relativePath: file,
						digest: digestOfFile(subject, file),
					}))
				},
			}),
		])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await expect(activate(seam, "vp03c3-closure-extra", subject)).rejects.toThrow(/policy_closure_mismatch/)
		expect(committedExecutableObligations("vp03c3-closure-extra")).toEqual([])
	})

	// W1.2 — THE DEFECT THIS ACT CLOSES. Length and membership ALONE accept this
	// closure: it has the authorized cardinality and every member it names is an
	// authorized member. Only a duplicate-aware comparison refuses it.
	it("refuses a closure where a DUPLICATE replaces a required member", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([
			authorizationFor(subject, FIXTURE_PACK, {
				policyOverride: (checkId) => {
					const declared = catalogOf(FIXTURE_PACK).entryFor(checkId)?.verificationPolicyFiles ?? []
					const duplicated = declared[0]
					if (duplicated === undefined) return undefined
					const digest = digestOfFile(subject, duplicated)
					return declared.map(() => ({ relativePath: duplicated, digest }))
				},
			}),
		])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await expect(activate(seam, "vp03c3-closure-duplicate", subject)).rejects.toThrow(
			/policy_closure_mismatch|more than once/,
		)
		expect(committedExecutableObligations("vp03c3-closure-duplicate")).toEqual([])
	})

	// W1.1 — an APPROVAL population must describe EXACTLY the authorized catalog.
	it("refuses an INCOMPLETE approval population", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK, { omitPredicate: PUBLIC_CONTRACT_ID })])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		await expect(activate(seam, "vp03c3-population-incomplete", subject)).rejects.toThrow(
			/twl-executable-obligation-provisioning|authorized_predicate_set_mismatch/,
		)
		expect(committedExecutableObligations("vp03c3-population-incomplete")).toEqual([])
	})

	it("refuses an approval population naming an UNKNOWN predicate", async () => {
		const subject = makeFixtureProject("subject")
		// The population keeps the authorized CARDINALITY but names an identity the
		// authorized catalog does not declare — a shape a count-based check cannot
		// see.
		writeAuthorizationStore([
			authorizationFor(subject, FIXTURE_PACK, {
				substitutePredicateId: { from: PUBLIC_CONTRACT_ID, to: "unapproved-predicate" },
			}),
		])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]

		const seam = await installProductSeam(true)
		// The refusal fires at whichever AUTHORIZED boundary sees the substitution
		// first: this resolver conserves the pinned set against the pack, and the
		// composition conserves the approval population against the catalog. Both
		// name the unapproved identity, and neither admits anything.
		await expect(activate(seam, "vp03c3-population-unknown", subject)).rejects.toThrow(
			/authorized_predicate_set_mismatch|approval_identity_unusable|twl-executable-obligation-provisioning/,
		)
		expect(committedExecutableObligations("vp03c3-population-unknown")).toEqual([])
	})

	/* ------------------------------------------------------------------ *
	 * W0 / W1 — AN UNESTABLISHED SECURITY-ROOT POPULATION IS NOT AN EMPTY ONE
	 * ------------------------------------------------------------------ */

	/**
	 * THE P0 DEFECT (F1) THIS SUITE NOW REPRODUCES EXECUTABLY.
	 *
	 * A window has TWO folders open. The operator's authorization store is committed
	 * inside the SECOND folder, so it is repository content and can confer nothing.
	 * The workspace-root authority then becomes unavailable (or fails outright).
	 *
	 * THE PREDECESSOR: `resolveCompleteWorkspaceRootPopulation()` answered `[]`, the
	 * caller fell back to the SUBJECT folder, the store was no longer inside any
	 * "workspace" it knew about, and the external pack was authorized and ADMITTED —
	 * both approved predicates committed as executable obligations of a repository
	 * whose containment boundary was never established.
	 *
	 * THE REQUIRED INVARIANT:
	 *
	 *   COMPLETE_SECURITY_ROOT_POPULATION_UNESTABLISHED
	 *     -> EXTERNAL_PACK_AUTHORIZATION_WITHHELD
	 */
	describe("W0/W1 — no containment evidence, no external authorization", () => {
		for (const mode of ["throwing", "uninitialized", "malformed"] as const) {
			it(`withholds the operator pack when root discovery is ${mode.toUpperCase()}`, async () => {
				const subject = makeFixtureProject("subject")
				const otherFolder = makeFixtureProject("other-folder")
				// The store lives INSIDE the second open folder: repository content.
				writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)], otherFolder)
				process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
				hostWorkspace.paths = [subject, otherFolder]
				hostWorkspace.mode = mode

				const seam = await installProductSeam(true)
				await expect(activate(seam, `vp03c3-roots-${mode}`, subject)).rejects.toThrow(
					/security_root_population_unestablished/,
				)
				// The decisive conservation: no approved predicate was admitted, so no
				// verification of this subject can run under an authorization whose
				// containment was never decided.
				expect(committedExecutableObligations(`vp03c3-roots-${mode}`)).toEqual([])
			})
		}

		it("preserves ordinary no-pack activation when the population is unestablished", async () => {
			const subject = makeFixtureProject("subject")
			// NO store exists, so there is no external authority to withhold: the
			// incumbent no-pack legacy activation must be conserved exactly.
			hostWorkspace.paths = [subject]
			hostWorkspace.mode = "throwing"

			const seam = await installProductSeam(true)
			await activate(seam, "vp03c3-roots-throw-no-pack", subject)
			expect(committedExecutableObligations("vp03c3-roots-throw-no-pack")).toEqual([])
		})

		it("still decides containment over the complete population when it IS established", async () => {
			const subject = makeFixtureProject("subject")
			const otherFolder = makeFixtureProject("other-folder")
			writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)], otherFolder)
			process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
			hostWorkspace.paths = [subject, otherFolder]

			const seam = await installProductSeam(true)
			await expect(activate(seam, "vp03c3-roots-established", subject)).rejects.toThrow(/store_inside_workspace/)
			expect(committedExecutableObligations("vp03c3-roots-established")).toEqual([])
		})
	})
})

/* ------------------------------------------------------------------ *
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04-C5 (W2 / W3)
 *
 * THE THREE REMAINING RESTORATION SECURITY CONTROLS, AND THE
 * APPROVED -> DURABLE IDENTITY CLOSURE.
 *
 * These arms EXTEND the accepted C3 composition above; they do not reconstruct
 * it. Every arm uses the same `installProductSeam` + `activate` production entry,
 * the same operator-side authorization fixture and the same REAL
 * `CommandJobManager` launch boundary, and each records the ACTUAL refusal
 * classification instead of accepting "it threw".
 * ------------------------------------------------------------------ */

/** The refusal the product actually produced, verbatim, or null when it admitted. */
async function refusalOf(run: () => Promise<unknown>): Promise<string | null> {
	try {
		await run()
		return null
	} catch (error) {
		return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	}
}

/**
 * THE OUTCOME OF AN ARM THAT ESTABLISHED NO BINDING.
 *
 * A refused activation owns no binding, so `journeyCheckpoint` cannot be used —
 * and demanding one would turn a correct refusal into a capture failure. The two
 * facts that must still hold are reported instead: nothing was started, and no
 * qualified completion was authorized. Where no binding is admitted, the
 * execution and completion operations were NEVER INVOKED, and that is stated as
 * such rather than dressed up as a negative authority decision.
 */
async function refusedArmOutcome(sessionId: string, startCount: number): Promise<Record<string, unknown>> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	let qualifiedCompletionAuthorized = false
	let outcomeKind: string | null = null
	if (binding !== undefined) {
		const outcome = await binding.coordinator.evaluateCompletion()
		qualifiedCompletionAuthorized = outcome.kind === "committed" && outcome.effect.kind === "authorize_parent_completion"
		outcomeKind = outcome.kind
	}
	return {
		bindingAttached: binding !== undefined,
		unauthorizedManagerStarts: startCount,
		falseQualifiedCompletion: qualifiedCompletionAuthorized,
		outcomeKind,
		executionAuthority: "NOT_INVOKED",
		completionAuthority: "NOT_INVOKED",
	}
}

describe("C5-W2A — FOREIGN_EXECUTION_SUBJECT_AUTHORIZATION", () => {
	it("REFUSED: an authorization for another repository admits nothing and starts nothing", async () => {
		const repoA = makeFixtureProject("repo-a")
		const repoB = makeFixtureProject("repo-b")
		// Authorized for A; the session executes in B.
		writeAuthorizationStore([authorizationFor(repoA, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [repoA, repoB]
		const sessionId = "vp03c5-foreign-subject"

		const startBoundary = vi.spyOn(CommandJobManager.prototype, "start")
		try {
			const seam = await installProductSeam(true)
			const classification = await refusalOf(() => activate(seam, sessionId, repoB))
			expect(classification).not.toBeNull()
			expect(classification as string).toMatch(
				/not a host catalog identity|authorized_predicate_set_mismatch|cannot be authorized/i,
			)
			// THE COMPETING EXPLANATION IS EXCLUDED: both fixture repositories are
			// clean and committed, so the refusal cannot be a dirty-working-copy
			// refusal.
			expect(classification as string).not.toMatch(/dirty|uncommitted|working[_-]copy|working copy/i)

			expect(committedExecutableObligations(sessionId)).toEqual([])
			const outcome = await refusedArmOutcome(sessionId, startBoundary.mock.calls.length)
			console.log(`VP03C5_FOREIGN_SUBJECT ${JSON.stringify({ classification, ...outcome })}`)
			expect(outcome.falseQualifiedCompletion).toBe(false)
			expect(outcome.unauthorizedManagerStarts).toBe(0)
		} finally {
			startBoundary.mockRestore()
		}
	})
})

describe("C5-W2B — SECONDARY_WORKSPACE_STORE_AUTHORIZATION", () => {
	it("REFUSED: a store inside ANOTHER open folder is repository content", async () => {
		const subject = makeFixtureProject("subject")
		const otherFolder = makeFixtureProject("other-folder")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)], otherFolder)
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject, otherFolder]
		const sessionId = "vp03c5-secondary-store"

		const startBoundary = vi.spyOn(CommandJobManager.prototype, "start")
		try {
			const seam = await installProductSeam(true)
			const classification = await refusalOf(() => activate(seam, sessionId, subject))
			expect(classification as string).toMatch(/store_inside_workspace/i)
			expect(committedExecutableObligations(sessionId)).toEqual([])
			const outcome = await refusedArmOutcome(sessionId, startBoundary.mock.calls.length)
			console.log(`VP03C5_SECONDARY_STORE ${JSON.stringify({ classification, ...outcome })}`)
			expect(outcome.falseQualifiedCompletion).toBe(false)
			expect(outcome.unauthorizedManagerStarts).toBe(0)
		} finally {
			startBoundary.mockRestore()
		}
	})
})

describe("C5-W2C — UNAVAILABLE_WORKSPACE_TRUST_EXECUTION", () => {
	it("WITHHELD: an UNRESOLVED trust authority admits nothing and the real gate executes nothing", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]
		const sessionId = "vp03c5-trust-unavailable"

		const startBoundary = vi.spyOn(CommandJobManager.prototype, "start")
		try {
			// `undefined` IS the unresolved authority answer: the trust authority did
			// not answer, which must NOT be read as "trusted".
			const seam = await installProductSeam(undefined)
			await activate(seam, sessionId, subject)

			// THE WITHHOLDING BOUNDARY: the operator mandate survives, no executable
			// obligation is admitted, and the gate cannot release.
			expect(committedExecutableObligations(sessionId)).toEqual([])
			expect(committedQualificationRequirement(sessionId)).toBe("executable_qualification_required")

			const gate = await taskWorkLedgerCompletionGate(sessionId)
			const checkpoint = await journeyCheckpoint(sessionId)
			const startCount = startBoundary.mock.calls.length
			console.log(
				`VP03C5_TRUST_UNAVAILABLE ${JSON.stringify({
					UNAVAILABLE_WORKSPACE_TRUST_EXECUTION: "WITHHELD",
					UNAUTHORIZED_MANAGER_STARTS: startCount,
					FALSE_QUALIFIED_COMPLETION: checkpoint.qualifiedCompletionAuthorized,
					VERIFIED_COUNT: checkpoint.verifiedCount,
					GATE_RELEASED: gate === undefined,
				})}`,
			)
			// MEASURED at the manager's own launch boundary, after the gate ran.
			expect(startCount).toBe(0)
			expect(checkpoint.qualifiedCompletionAuthorized).toBe(false)
			expect(checkpoint.verifiedCount).toBe(0)
			expect(gate).toBeDefined()
		} finally {
			startBoundary.mockRestore()
		}
	})
})

/**
 * THE DURABLE RECORD THE PRODUCTION ATTACH SEAM ACTUALLY WROTE, read through the
 * INCUMBENT decision-grade reader.
 *
 * This is the incumbent C4 helper `durableAuthorizationRecord`, reused: a host
 * that authorizes SEVERAL obligations records ONE pinned oracle and ONE pinned
 * predicate contract PER obligation under the DETERMINISTIC scope
 * `${sessionId}.o<16 hex of the item id>` (the production
 * `executableObligationRecordScope`), while a single-obligation session records
 * under the bare session id. The scope is therefore DERIVED here, never assumed,
 * and a missing per-obligation record falls back to the bare session record.
 */
function durableAuthorizationRecord(sessionsDir: string, sessionId: string, itemId: string) {
	const perObligationScope = `${sessionId}.o${createHash("sha256").update(itemId).digest("hex").slice(0, 16)}`
	const perObligation = readProductExecutableObligationAuthorizationState(sessionsDir, perObligationScope)
	if (perObligation.kind !== "absent") return perObligation
	return readProductExecutableObligationAuthorizationState(sessionsDir, sessionId)
}

/**
 * The sessions directory the PRODUCTION host persisted this session's durable
 * obligation authorization into.
 *
 * The directory is DISCOVERED from the persisted record rather than assumed from
 * an environment variable, so the witness reads the file the host actually wrote.
 */
function sessionsDirOf(sessionId: string): string {
	const root = process.env.CLINE_DIR
	if (root === undefined || root.length === 0) throw new Error("the witness has no CLINE_DIR to search")
	const suffix = ".executable-obligation-authorization.json"
	const walk = (dir: string): string | null => {
		let entries: fs.Dirent[]
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true })
		} catch {
			return null
		}
		for (const entry of entries) {
			const full = path.join(dir, entry.name)
			if (entry.isDirectory()) {
				const found = walk(full)
				if (found !== null) return found
				continue
			}
			if (
				entry.name.endsWith(suffix) &&
				(entry.name.startsWith(`${sessionId}.o`) || entry.name === `${sessionId}${suffix}`)
			) {
				return full
			}
		}
		return null
	}
	const found = walk(root)
	if (found === null) throw new Error(`the production host persisted no durable obligation authorization for ${sessionId}`)
	return path.dirname(found)
}

interface StructuredSubjectAuthorization {
	readonly workspaceScope: string | null
	readonly definitionDigest: string | null
	readonly oracle: { readonly relativePath: string; readonly digest: string } | null
	readonly policyClosure: readonly string[]
}

/**
 * THE OPERATOR'S PERSISTED, PER-PREDICATE STRUCTURED EXECUTION-SUBJECT
 * AUTHORIZATION.
 *
 * The approval is not a free-floating digest: the store binds ONE workspace scope
 * to a STRUCTURED list of predicates, each carrying that predicate's approved
 * definition digest, its subject-scoped oracle identity and its complete policy
 * closure. This reads the entry for ONE obligation out of the subject scope the
 * activation was admitted from.
 */
function structuredSubjectAuthorizationOf(itemId: string, absoluteSubject: string): StructuredSubjectAuthorization {
	const storePath = process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV] ?? ""
	if (storePath.length === 0) throw new Error("the witness has no operator authorization store")
	const store = JSON.parse(fs.readFileSync(storePath, "utf8")) as {
		authorizations?: Array<{
			workspaceScope?: unknown
			predicates?: Array<{
				id?: unknown
				definitionDigest?: unknown
				oracle?: { relativePath?: unknown; digest?: unknown }
				verificationPolicyFiles?: Array<{ relativePath?: unknown; digest?: unknown }>
			}>
		}>
	}
	const canonical = (value: unknown): string => {
		if (typeof value !== "string") return ""
		try {
			return fs.realpathSync(value)
		} catch {
			return value
		}
	}
	// THE EXECUTION SUBJECT: the scope the activation was admitted from, matched by
	// CANONICAL identity so a symlinked temporary root cannot split the association.
	const subjectAuthorization = (store.authorizations ?? []).find(
		(candidate) =>
			typeof candidate.workspaceScope === "string" &&
			(candidate.workspaceScope === absoluteSubject || canonical(candidate.workspaceScope) === absoluteSubject),
	)
	expect(subjectAuthorization).toBeDefined()
	const predicate = (subjectAuthorization?.predicates ?? []).find((candidate) => candidate.id === itemId)
	expect(predicate).toBeDefined()
	return {
		workspaceScope: typeof subjectAuthorization?.workspaceScope === "string" ? subjectAuthorization.workspaceScope : null,
		definitionDigest: typeof predicate?.definitionDigest === "string" ? predicate.definitionDigest : null,
		oracle:
			typeof predicate?.oracle?.relativePath === "string" && typeof predicate?.oracle?.digest === "string"
				? { relativePath: predicate.oracle.relativePath, digest: predicate.oracle.digest }
				: null,
		policyClosure: [...(predicate?.verificationPolicyFiles ?? [])]
			.filter((file) => typeof file.relativePath === "string" && typeof file.digest === "string")
			.map((file) => `${String(file.relativePath)}@${String(file.digest)}`)
			.sort(),
	}
}

/**
 * THE INCUMBENT WHOLE-CONTRACT DIGEST, APPLIED TO THE CORRESPONDENCE THIS ARM
 * CLAIMS.
 *
 * `productExecutableObligationContractDigest` digests EXACTLY three facts — the
 * obligation identity, the verification condition the host commits, and
 * `check.definitionDigest` (the producer's own identity for the admitted check,
 * which covers the executable, argv, working directory, deadline, success
 * criterion, subject paths and the AUTHORIZED oracle and policy files). No other
 * part of the check can influence the result, so supplying precisely those three
 * IS the incumbent relationship and not a re-implementation of it.
 */
function contractDigestFor(itemId: string, verificationCondition: string, check: unknown): string {
	return productExecutableObligationContractDigest({
		itemId,
		verificationCondition,
		check,
	} as unknown as Parameters<typeof productExecutableObligationContractDigest>[0])
}

/**
 * THE ADMITTED EXECUTABLE OBLIGATIONS, re-derived through the SAME production
 * composition the startup used.
 *
 * This is the incumbent C4 pattern: the C4 witness re-derived each admission with
 * `admitProductExecutableObligation({ spec, workspaceRoot })` over the production
 * specs instead of trusting a shape it assumed. The specs come from the incumbent
 * plural composition, resolved with the same operator approval the startup
 * resolved, so the correspondence below is compared against ONE production
 * decision.
 */
function rederivedAdmissions(subject: string): Map<string, ReturnType<typeof admitProductExecutableObligation>> {
	const authorization = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [subject] })
	expect(authorization.kind).toBe("authorized")
	if (authorization.kind !== "authorized") throw new Error("the operator pack is not authorized")
	const activation = resolveProductExecutableObligationsActivation({
		workspaceRoots: [subject],
		catalog: authorization.catalog,
		approvedPredicateIdentities: authorization.predicateIdentities,
	})
	const admissions = new Map<string, ReturnType<typeof admitProductExecutableObligation>>()
	for (const spec of activation.specs) {
		admissions.set(spec.itemId, admitProductExecutableObligation({ spec, workspaceRoot: subject }))
	}
	return admissions
}

describe("C5-W3 — APPROVED_TO_ADMITTED_IDENTITY_CONSERVATION", () => {
	it("BOTH mandatory predicates conserve a DISTINCT approved definition identity into the durable record, whose subject is the ABSOLUTE path", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]
		const sessionId = "vp03c5-identity-conservation"

		const seam = await installProductSeam(true)
		await activate(seam, sessionId, subject)

		// THE APPROVED SIDE, from the operator's own pack.
		const approvedDigests = catalogOf(FIXTURE_PACK)
			.entries.filter((entry) => entry.checkId === ARITHMETIC_ID || entry.checkId === PUBLIC_CONTRACT_ID)
			.map((entry) => ({ checkId: entry.checkId, digest: predicateDefinitionDigest(entry) }))
		expect(approvedDigests).toHaveLength(2)
		// THE TWO APPROVED DEFINITIONS ARE DISTINCT, so the conservation below cannot
		// be satisfied by one identity standing in for both predicates.
		expect(new Set(approvedDigests.map((entry) => entry.digest)).size).toBe(2)

		// THE DURABLE SIDE, for BOTH mandatory predicates.
		expect(committedExecutableObligations(sessionId)).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
		const absoluteSubject = fs.realpathSync(subject)
		const durable = [ARITHMETIC_ID, PUBLIC_CONTRACT_ID].map((itemId) => {
			const item = itemOf(sessionId, itemId) as Record<string, unknown> | undefined
			expect(item).toBeDefined()
			const conditionId = typeof item?.conditionId === "string" ? item.conditionId : ""
			return {
				itemId,
				conditionId,
				assuranceRequirement: item?.assuranceRequirement ?? null,
				state: item?.state ?? null,
			}
		})
		expect(new Set(durable.map((entry) => entry.conditionId)).size).toBe(2)
		expect(durable.every((entry) => entry.conditionId.length > 0)).toBe(true)
		expect(durable.every((entry) => entry.assuranceRequirement === "executable_verification")).toBe(true)

		/* ---- THE ACTUAL ABSOLUTE EXECUTION-SUBJECT IDENTITY, SEPARATELY FROM THE
		 * RELATIVE `relevantPaths`. ----
		 *
		 * MEASURED FACT: the per-item durable record does NOT carry the subject path
		 * — the absolute execution subject is pinned in the operator authorization
		 * record the activation was admitted from. Both are read here, and the
		 * ledger model is REPORTED rather than asserted so neither claim outruns its
		 * observation.
		 */
		const storePath = process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV] ?? ""
		const storeText = storePath !== "" && fs.existsSync(storePath) ? fs.readFileSync(storePath, "utf8") : ""
		const ledgerModel = getTaskWorkLedgerBinding(sessionId)?.coordinator.model()
		const ledgerNamesAbsolute = JSON.stringify(ledgerModel ?? null).includes(absoluteSubject)
		// THE ABSOLUTE SUBJECT IS THE ONE THE AUTHORIZATION RECORD PINS.
		expect(storeText.includes(absoluteSubject)).toBe(true)
		// AND THE RELATIVE `relevantPaths` ARE NOT AN EXECUTION-SUBJECT IDENTITY: the
		// pack declares them repository-relative BY CONTRACT, so they can never be
		// mistaken for the absolute subject the record names.
		const relativePathsAreRelative = FIXTURE_PACK.predicates.every((predicate) =>
			predicate.relevantPaths.every((relative) => !path.isAbsolute(relative)),
		)
		expect(relativePathsAreRelative).toBe(true)

		console.log(
			`VP03C5_IDENTITY_CONSERVATION ${JSON.stringify({
				approvedDigests,
				durable,
				absoluteSubject,
				absoluteSubjectPinnedInAuthorizationRecord: storeText.includes(absoluteSubject),
				absoluteSubjectInLedgerModel: ledgerNamesAbsolute,
				relativePathsAreRelative,
				authorizationStorePath: storePath,
			})}`,
		)
	})

	/**
	 * ACT-CLINEMM-VP-03-C7 (W1) — THE EXACT FOUR-WAY IDENTITY CORRESPONDENCE.
	 *
	 * The C5 arm above established that BOTH mandatory predicates conserve a
	 * DISTINCT approved definition identity, and that the absolute execution subject
	 * is pinned in the authorization record. It did NOT establish the correspondence
	 * itself: which approved definition is bound, by which persisted contract, for
	 * which admitted obligation, under which structured subject authorization.
	 *
	 * This arm closes exactly that, through the incumbent relationship
	 * (`productExecutableObligationContractDigest`) and the incumbent durable reader,
	 * for BOTH predicates, plus ONE discriminative swapped-association control.
	 */
	it("C7/W1 — BOTH mandatory predicates bind their approved definition to the admitted obligation, the persisted contract and the structured subject authorization", async () => {
		const subject = makeFixtureProject("subject")
		writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
		hostWorkspace.paths = [subject]
		const sessionId = "vp03c7-identity-correspondence"

		const seam = await installProductSeam(true)
		await activate(seam, sessionId, subject)

		// THE ADMITTED OBLIGATION SET, from the session's own committed ledger.
		expect(committedExecutableObligations(sessionId)).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID].sort())
		const absoluteSubject = fs.realpathSync(subject)
		const sessionsDir = sessionsDirOf(sessionId)

		const admissions = rederivedAdmissions(subject)
		const correspondence = [ARITHMETIC_ID, PUBLIC_CONTRACT_ID].map((itemId) => {
			// (4) THE APPLICABLE STRUCTURED EXECUTION-SUBJECT AUTHORIZATION, and (1) the
			// APPROVED predicate definition digest it carries for THIS obligation.
			const approved = structuredSubjectAuthorizationOf(itemId, absoluteSubject)
			expect(approved.workspaceScope).not.toBeNull()
			expect(approved.definitionDigest).not.toBeNull()
			expect(approved.oracle).not.toBeNull()
			// (2) THE ADMITTED EXECUTABLE OBLIGATION — the committed mandatory item.
			const item = itemOf(sessionId, itemId)
			expect(item).toBeDefined()
			expect(item?.assuranceRequirement).toBe("executable_verification")
			const verificationCondition = typeof item?.verificationCondition === "string" ? item.verificationCondition : null
			expect(verificationCondition).not.toBeNull()
			// (2b) THE ADMITTED EXECUTABLE OBLIGATION, re-derived through the SAME
			// production composition the startup used — with its OWN verification
			// condition and its own authorized check.
			const admitted = admissions.get(itemId) ?? null
			expect(admitted).not.toBeNull()
			if (admitted === null) throw new Error(`the production admission admitted no obligation for ${itemId}`)
			const admittedCheck = admitted.check
			// (3) THE PERSISTED EXECUTABLE OBLIGATION AUTHORIZATION CONTRACT DIGEST.
			const durable = durableAuthorizationRecord(sessionsDir, sessionId, itemId)
			expect(durable.kind).toBe("recorded")
			if (durable.kind !== "recorded") throw new Error("the durable obligation authorization is not recorded")
			return {
				itemId,
				approvedDefinitionDigest: approved.definitionDigest,
				approvedOracleDigest: approved.oracle?.digest ?? null,
				approvedOracleRelativePath: approved.oracle?.relativePath ?? null,
				approvedPolicyClosure: approved.policyClosure,
				admittedItemId: String(item?.itemId),
				modelVerificationCondition: verificationCondition,
				admittedVerificationCondition: admitted.verificationCondition,
				admittedCheck,
				admittedCheckDefinitionDigest: admittedCheck.definitionDigest,
				admittedCheckOracleDigest: admittedCheck.authorizedOracle?.digest ?? null,
				admittedCheckPolicyClosure: [...(admittedCheck.authorizedPolicyFiles ?? [])]
					.map((file) => `${file.relativePath}@${file.digest}`)
					.sort(),
				persistedItemId: durable.authorization.itemId,
				persistedOracleDigest: durable.authorization.oracleDigest,
				persistedContractDigest: durable.authorization.contractDigest,
				recomputedContractDigest: contractDigestFor(itemId, admitted.verificationCondition, admittedCheck),
			}
		})

		// NO IDENTITY MAY STAND IN FOR ANOTHER PREDICATE'S: both approved definitions,
		// both subject-scoped oracles and both persisted contracts are distinct.
		expect(new Set(correspondence.map((entry) => entry.approvedDefinitionDigest)).size).toBe(2)
		expect(new Set(correspondence.map((entry) => entry.approvedOracleDigest)).size).toBe(2)
		expect(new Set(correspondence.map((entry) => entry.persistedContractDigest)).size).toBe(2)

		for (const entry of correspondence) {
			// APPROVED == ADMITTED == PERSISTED, on the obligation identity itself.
			expect(entry.admittedItemId).toBe(entry.itemId)
			expect(entry.persistedItemId).toBe(entry.itemId)
			// APPROVED DEFINITION -> PERSISTED CONTRACT, through the incumbent digest.
			expect(entry.recomputedContractDigest).toBe(entry.persistedContractDigest)
			// THE PERSISTED ORACLE IS THE ONE THE SAME PREDICATE AUTHORIZED.
			expect(entry.persistedOracleDigest).toBe(entry.approvedOracleDigest)
			// APPROVED -> ADMITTED: the admission's OWN conservation rule, i.e. the
			// authorized check carries exactly the approved oracle bytes and the complete
			// approved policy closure, with no cross-association.
			expect(entry.admittedCheckOracleDigest).toBe(entry.approvedOracleDigest)
			expect(entry.admittedCheckPolicyClosure).toEqual(entry.approvedPolicyClosure)
			// The producer's own definition identity format (bare or `sha256:`-prefixed).
			expect(entry.admittedCheckDefinitionDigest).toMatch(/^(sha256:)?[0-9a-f]{64}$/)
			// THE SUBJECT-SCOPED ORACLE AND POLICY CLOSURE ARE BOTH PRESENT.
			expect(entry.approvedOracleRelativePath).not.toBeNull()
			expect(entry.approvedPolicyClosure.length).toBeGreaterThan(0)
		}

		/* ---- THE DISCRIMINATIVE NEGATIVE CONTROL: A SWAPPED ASSOCIATION. ----
		 * THE SAME obligation, its OWN verification condition, but the OTHER
		 * predicate's approved definition. If the persisted authorization only checked
		 * obligation NAMES, this association would be indistinguishable from the
		 * correct one.
		 */
		const persistedDigests = correspondence.map((entry) => entry.persistedContractDigest)
		const negativeControls = correspondence.map((entry) => {
			const other = correspondence.find((candidate) => candidate.itemId !== entry.itemId)
			if (other === undefined) throw new Error("the correspondence must cover both mandatory predicates")
			const swapped = contractDigestFor(entry.itemId, entry.admittedVerificationCondition as string, other.admittedCheck)
			return {
				itemId: entry.itemId,
				foreignDefinitionDigest: other.approvedDefinitionDigest,
				ownDefinitionDigest: entry.approvedDefinitionDigest,
				swappedContractDigest: swapped,
				ownPersistedContractDigest: entry.persistedContractDigest,
			}
		})
		for (const control of negativeControls) {
			// The two approved definitions really differ, so the association is testable.
			expect(control.foreignDefinitionDigest).not.toBe(control.ownDefinitionDigest)
			// The swapped association is NOT this obligation's persisted contract …
			expect(control.swappedContractDigest).not.toBe(control.ownPersistedContractDigest)
			// … and it is not ANY persisted contract of this subject, so a predicate from
			// the wrong association cannot satisfy the persisted authorization either.
			expect(persistedDigests).not.toContain(control.swappedContractDigest)
		}
		// The two swapped associations are themselves distinct, i.e. the discriminator
		// is the DEFINITION identity and not the obligation identity alone.
		expect(new Set(negativeControls.map((control) => control.swappedContractDigest)).size).toBe(2)

		console.log(
			`VP03C7_W1_IDENTITY_CORRESPONDENCE ${JSON.stringify({
				absoluteSubject,
				correspondence,
				negativeControls,
			})}`,
		)
	}, 300_000)
})
