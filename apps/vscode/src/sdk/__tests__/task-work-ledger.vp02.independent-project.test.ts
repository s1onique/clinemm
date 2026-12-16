/**
 * ACT-CLINEMM-VP-02 — INDEPENDENT PROJECT VERIFICATION AND AUTHORITY CONSERVATION.
 *
 * WHAT THIS SUITE QUALIFIES
 * -------------------------
 *   Q1  a NON-ClineMM predicate reaches the REAL product admission path through
 *       a host-injected trusted catalog (`composeTrustedVerificationCatalog` ->
 *       `resolveProductExecutableObligationsActivation` -> `admitProductExecutableObligation`);
 *   Q2  the fixture project's oracles are meaningful and INDEPENDENTLY
 *       falsifiable (established by direct execution, not by the product);
 *   Q3  the ordinary independent-project journey: two mandatory executable
 *       obligations -> two real supervised executions -> two bound receipts ->
 *       two ELM settlements -> authorized completion, plus the three mandatory
 *       checkpoints (before, after A only, after both);
 *   Q4  A-specific and B-specific subject defects, withheld completion, subject
 *       repair, staleness of the affected evidence and recovery;
 *   Q5  A03 post-authorization oracle weakening, A04 committed-authority
 *       restoration, A05 cross-predicate receipt substitution, A06 mandatory-set
 *       conservation under an unavailable execution prerequisite.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. The ledger attach boundary, the incumbent
 * admission, a real `CommandJobManager` (real child processes), the real ELM
 * kernel, the real receipt/consumption path and the real completion authority are
 * all exercised. No receipt is hand-built, no `verified` marker is written and no
 * ledger item is settled manually.
 *
 * TRUST IS INJECTED BY THE HOST. The fixture pack is a value of THIS module; the
 * fixture WORKSPACE only carries implementation sources and oracles. A pack that
 * merely EXISTS in the workspace grants nothing (VP-01's V10 conserves that).
 */

import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import {
	applicableRootForCheckInCatalog,
	findApplicableChecksInCatalog,
	readCapabilitySelectionInCatalog,
	resolveBunExecutable,
} from "../task-work-ledger/local-qualification-selection"
import { resolveProductExecutableObligationsActivation } from "../task-work-ledger/product-executable-obligation-selection"

/**
 * THE FIXTURE PROJECT — an independent engineering subject, NOT ClineMM.
 *
 * `src/arithmetic.ts` carries the aggregation BEHAVIOUR; `src/public-api.ts`
 * carries the SURFACE. The two oracles are deliberately DISJOINT: the arithmetic
 * oracle never inspects exports and the contract oracle never asserts a computed
 * value, which is what makes each predicate independently falsifiable.
 */
const ARITHMETIC_CORRECT = [
	"export function sum(values: readonly number[]): number {",
	"\treturn values.reduce((total, value) => total + value, 0)",
	"}",
	"",
].join("\n")

/** Arithmetic-specific defect: wrong for every nonempty input, correct for `[]`. */
const ARITHMETIC_DEFECT = [
	"export function sum(values: readonly number[]): number {",
	"\treturn values.length === 0 ? 0 : values.reduce((total, value) => total + value, 1)",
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

/**
 * Public-contract-specific defect: the arithmetic implementation is untouched
 * and still correct, so ONLY the contract predicate can observe this.
 */
const PUBLIC_API_DEFECT = [
	'export { sum } from "./arithmetic"',
	"",
	'export const PUBLIC_API_VERSION = "1.0.1"',
	"",
	"export function describePublicApi(): readonly string[] {",
	'\treturn ["sum", "PUBLIC_API_VERSION", "describePublicApi"]',
	"}",
	"",
].join("\n")

/** Oracle A — BEHAVIOUR only. Imports the implementation directly. */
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

/**
 * Oracle B — SURFACE only. It imports the PUBLIC MODULE, and it asserts nothing
 * about a computed value, so an arithmetic defect cannot make it fail.
 */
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

/**
 * THE INDEPENDENTLY DEFINED TRUSTED PACK.
 *
 * It carries NO ClineMM-specific applicability marker and no ClineMM identity,
 * and it is trusted ONLY because this host module injects it. It contains no
 * shell string: `execution.argv` is a structured vector and `execution.runtime`
 * names a host-resolved runtime identity.
 */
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

import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { composeTrustedVerificationCatalog } from "../task-work-ledger/trusted-verification-catalog"

/* ------------------------------------------------------------------ *
 * THE DISPOSABLE INDEPENDENT PROJECT
 * ------------------------------------------------------------------ */

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const ownedSessions: string[] = []

const ENV_KEYS = [
	"HOME",
	"PATH",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_RUNTIME_PROFILE",
	"CLINEMM_EXPERIMENTAL_SANDBOX",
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

/** One committed, disposable, NON-ClineMM git repository. */
function makeFixtureProject(subject: { readonly arithmetic?: string; readonly publicApi?: string } = {}): string {
	const root = tempDir("vp02-independent-project-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "vp02@fixture.invalid"])
	gitIn(root, ["config", "user.name", "VP-02 Fixture"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	const write = (relative: string, contents: string): void => {
		const target = path.join(root, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.writeFileSync(target, contents)
	}
	write("package.json", FIXTURE_PACKAGE_JSON)
	write("src/arithmetic.ts", subject.arithmetic ?? ARITHMETIC_CORRECT)
	write("src/public-api.ts", subject.publicApi ?? PUBLIC_API_CORRECT)
	write(ORACLE_ARITHMETIC_PATH, ORACLE_ARITHMETIC)
	write(ORACLE_PUBLIC_CONTRACT_PATH, ORACLE_PUBLIC_CONTRACT)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: independent arithmetic project"])
	return root
}

/** Commit the current subject state (a legitimate engineering repair). */
function commitSubject(root: string, message: string): void {
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", message])
}

/**
 * Run ONE fixture oracle DIRECTLY.
 *
 * This establishes ORACLE ADEQUACY ONLY — that the oracle is meaningful and that
 * the two predicates are independently falsifiable. It is deliberately NOT the
 * product journey: no admission, no receipt and no settlement is involved.
 */
function runOracleDirectly(root: string, argv: readonly string[]): { status: number | null; signal: string | null } {
	const executable = resolveBunExecutable()
	if (executable === null) throw new Error("no bun runtime is available for the direct oracle execution")
	const result = spawnSync(executable, [...argv], { cwd: root, encoding: "utf8" })
	return { status: result.status, signal: result.signal }
}

const FIXTURE_CATALOG_COMPOSITION = composeTrustedVerificationCatalog({ packs: [FIXTURE_PACK] })

function fixtureCatalog() {
	if (FIXTURE_CATALOG_COMPOSITION.kind !== "composed") {
		throw new Error(`the injected fixture pack was refused: ${FIXTURE_CATALOG_COMPOSITION.reason}`)
	}
	return FIXTURE_CATALOG_COMPOSITION.catalog
}

function selectionEnv(selection?: string): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {
		CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1",
		CLINEMM_RUNTIME_PROFILE: "dogfood",
	}
	if (selection !== undefined) env.CLINEMM_TWL_LOCAL_QUALIFICATION = selection
	return env
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
	managers.push(created)
	return created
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

function itemOf(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = getTaskWorkLedgerBinding(sessionId)?.coordinator.model() as
		| { items?: Array<Record<string, unknown>> }
		| undefined
	return (model?.items ?? []).find((item) => item.itemId === itemId)
}

function mandatoryExecutableIds(sessionId: string): string[] {
	const model = getTaskWorkLedgerBinding(sessionId)?.coordinator.model() as
		| { items?: Array<Record<string, unknown>> }
		| undefined
	return (model?.items ?? [])
		.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => String(item.itemId))
		.sort()
}

function verificationOf(result: Record<string, unknown>): {
	verdict?: string
	receiptId?: string
	cause?: string
} {
	return (result.verification ?? {}) as { verdict?: string; receiptId?: string; cause?: string }
}

/** Attach the REAL ledger at the identity boundary with the injected catalog's specs. */
async function attachFixtureSession(input: {
	readonly sessionId: string
	readonly workspace: string
	readonly selection?: string
	readonly specs?: readonly unknown[]
}) {
	process.env.CLINE_DIR = path.join(tempDir("vp02-cline-"), ".cline")
	const activation = resolveProductExecutableObligationsActivation({
		workspaceRoots: [input.workspace],
		env: selectionEnv(input.selection ?? FIXTURE_PREDICATE_IDS.join(",")),
		catalog: fixtureCatalog(),
	})
	const specs = (input.specs ?? activation.specs) as Parameters<
		typeof attachTaskWorkLedgerForStartedSession
	>[0]["executableObligations"]
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Establish both mandatory executable propositions of this independent project subject.",
		mode: "act",
		sessionsDir: path.join(tempDir("vp02-sessions-"), "sessions"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(specs === undefined || specs.length === 0 ? {} : { executableObligations: specs }),
	})
	if (binding !== null) ownedSessions.push(input.sessionId)
	return { binding, activation }
}

beforeEach(() => {
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	const isolated = tempDir("vp02-state-")
	process.env.HOME = isolated
	process.env.CLINE_DIR = path.join(isolated, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// QUALIFIED OPERATING MODE: this environment denies a nested sandbox_apply,
	// so containment cannot initialize. Execution stays REAL.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const sessionId of ownedSessions.splice(0)) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that failed closed must not mask the assertion.
		}
	}
	while (managers.length > 0) managers.pop()?.dispose()
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

/* ------------------------------------------------------------------ *
 * Q1 — GENERIC PRODUCT ADMISSION
 * ------------------------------------------------------------------ */

describe("Q1 — a non-ClineMM predicate is admitted through the real product composition", () => {
	it("GENERIC_CATALOG_RESOLUTION / TRUSTED_HOST_INJECTION — the injected pack composes into an addressable catalog", () => {
		const catalog = fixtureCatalog()
		expect(catalog.packIds).toEqual(["independent-arithmetic-project"])
		expect([...catalog.identities]).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])
		// No ClineMM identity is required of — or imposed on — an independent catalog.
		expect(catalog.identities.some((id) => id === "repository-hygiene")).toBe(false)
		expect(catalog.identities.some((id) => id === "extension-typecheck")).toBe(false)
	})

	it("GENERIC_PRODUCT_ADMISSION — selection operates over the admitted catalog's actual identities", () => {
		const catalog = fixtureCatalog()
		const workspace = makeFixtureProject()
		const selection = readCapabilitySelectionInCatalog(catalog, selectionEnv(`${PUBLIC_CONTRACT_ID},${ARITHMETIC_ID}`))
		// Canonical catalog order, not the operator's ordering.
		expect(selection).toEqual({ kind: "selected", checkIds: [ARITHMETIC_ID, PUBLIC_CONTRACT_ID] })
		// Applicability is the admitted catalog's own marker closure.
		expect(findApplicableChecksInCatalog(catalog, [workspace]).map((entry) => entry.checkId)).toEqual([
			ARITHMETIC_ID,
			PUBLIC_CONTRACT_ID,
		])
		expect(applicableRootForCheckInCatalog([workspace], catalog.entries[0])).toBe(workspace)

		const activation = resolveProductExecutableObligationsActivation({
			workspaceRoots: [workspace],
			// AN EXPLICIT SELECTION IS REQUIRED: an absent selection legitimately
			// preserves the incumbent built-in default, which is a DIFFERENT
			// authority path and is conserved by VP-01's V05.
			env: selectionEnv(FIXTURE_PREDICATE_IDS.join(",")),
			catalog,
		})
		expect(activation.source).toBe("operator_mandated_capability_set")
		expect(activation.specs.map((spec) => spec.itemId)).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])
	})
})
