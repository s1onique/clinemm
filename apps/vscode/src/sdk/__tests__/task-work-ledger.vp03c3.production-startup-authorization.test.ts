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
	 *
	 * The last two are ABSENCE OF EVIDENCE, not an empty workspace, and the
	 * production composition must not treat them as one.
	 */
	mode: "available" as "available" | "uninitialized" | "throwing",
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
			return { getWorkspacePaths: async () => ({ paths: [...hostWorkspace.paths] }) }
		},
	},
}))

import {
	predicateDefinitionDigest,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
} from "../task-work-ledger/operator-authorized-verification-pack"
import { disposeTaskWorkLedgerBinding, getTaskWorkLedgerBinding } from "../task-work-ledger/session-host"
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
	await VscodeSessionHost.create({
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
		it(`${label} + approved: NO executable obligation is admitted`, async () => {
			const subject = makeFixtureProject("subject")
			writeAuthorizationStore([authorizationFor(subject, FIXTURE_PACK)])
			process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`
			hostWorkspace.paths = [subject]

			// `undefined` models the UNRESOLVED answer: it must behave like untrusted.
			const seam = await installProductSeam(label === "untrusted" ? false : undefined)
			await activate(seam, `vp03c3-${label}`, subject)

			// THE DECISIVE ASSERTIONS: no executable obligation was admitted, so no
			// verification can run, and the task-level contract was not declared from
			// an unrelated catalog, so completion cannot be authorised by a weaker
			// contract either.
			const obligations = committedExecutableObligations(`vp03c3-${label}`)
			expect(obligations).toEqual([])
			expect(obligations).not.toContain(ARITHMETIC_ID)
			expect(obligations).not.toContain(PUBLIC_CONTRACT_ID)
			// The operator's mandate is still committed, so completion stays withheld
			// rather than being granted with no verification at all.
			expect(committedQualificationRequirement(`vp03c3-${label}`)).toBe("executable_qualification_required")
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
		for (const mode of ["throwing", "uninitialized"] as const) {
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
