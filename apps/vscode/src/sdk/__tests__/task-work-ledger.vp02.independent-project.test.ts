/**
 * ACT-CLINEMM-VP-02 — INDEPENDENT PROJECT VERIFICATION AND AUTHORITY CONSERVATION.
 *
 * WHAT THIS SUITE QUALIFIES
 * -------------------------
 * IMPLEMENTED WITNESSES (ACT-CLINEMM-VP-02-C1)
 *
 *   Q1  a NON-ClineMM predicate is ADDRESSABLE through the host-injected trusted
 *       catalog (`composeTrustedVerificationCatalog` ->
 *       `readCapabilitySelectionInCatalog` -> `findApplicableChecksInCatalog` ->
 *       `resolveProductExecutableObligationsActivation`);
 *   Q2  the fixture oracles are ADEQUATE, and the two predicates are
 *       INDEPENDENTLY FALSIFIABLE — established by DIRECTLY executing both
 *       declared commands against three subject states (correct, arithmetic
 *       defect, public-API defect). These are ORACLE observations only: no
 *       admission, no receipt and no settlement is involved, so they are NOT
 *       product verification receipts;
 *   Q3  the FIRST INDEPENDENT VERIFICATION JOURNEY: explicit operator selection
 *       -> the REAL ledger attachment boundary
 *       (`attachTaskWorkLedgerForStartedSession`) -> two admitted mandatory
 *       executable identities -> two real supervised executions through the
 *       INCUMBENT `request_verification` path -> two bound executed-check
 *       receipts -> two ELM settlements -> task qualification through the
 *       incumbent completion gate -> the ACTUAL completion-authority decision,
 *       captured at the three mandatory checkpoints.
 *
 * PLANNED WITNESSES — NOT implemented by this ACT, and NOT claimed by this suite:
 *
 *   P4  A-specific and B-specific subject defects, withheld completion, subject
 *       repair, staleness of the affected evidence and recovery;
 *   P5  A03 post-authorization oracle weakening, A04 committed-authority
 *       restoration, A05 cross-predicate receipt substitution, A06 mandatory-set
 *       conservation under an unavailable execution prerequisite.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. The ledger attach boundary, the incumbent
 * admission, a real `CommandJobManager` (real child processes), the real ELM
 * kernel, the real receipt/consumption path and the real completion authority are
 * all exercised. No receipt is hand-built, no `verified` marker is written and no
 * ledger item is settled manually.
 *
 * COMPOSED PRODUCTION-SEAM FACT (disclosed, not hidden): Q3 composes the
 * operator selection and the ledger attachment itself — it does NOT execute the
 * normal production session-start caller. The selection path
 * (`resolveProductExecutableObligationsActivation`) and the attachment boundary
 * (`attachTaskWorkLedgerForStartedSession`) are the real production functions,
 * but their COMPOSITION here is test-owned. Nothing in this suite claims that
 * the independent fixture pack is provisioned by the installed product.
 *
 * TRUST IS INJECTED BY THE HOST. The fixture pack is a value of THIS module; the
 * fixture WORKSPACE only carries implementation sources and oracles. A pack that
 * merely EXISTS in the workspace grants nothing (VP-01's V10 conserves that).
 */

import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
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
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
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

/**
 * THE CAUSAL DISCRIMINATOR — a HOST-DECLARED task-level contract for ONE
 * GENERIC catalog entry.
 *
 * It is built through the incumbent `declareAuthorizedLocalCheck`, from the
 * pack's own declared runtime/argv/closure, and with the producer's own bare-hex
 * digest format. It grants nothing that the host does not already own: it names
 * the fixture's own oracle as the expectation.
 */
function fixtureLocalCheckContract(workspace: string, entry: (typeof FIXTURE_PACK.predicates)[number]) {
	const executable = resolveBunExecutable()
	if (executable === null) throw new Error("no bun runtime is available for the fixture contract")
	const digestOf = (relative: string): string =>
		createHash("sha256")
			.update(fs.readFileSync(path.join(workspace, relative)))
			.digest("hex")
	return {
		check: declareAuthorizedLocalCheck({
			checkId: entry.id,
			executable,
			argv: [...entry.execution.argv],
			cwdRelative: entry.execution.cwdRelative,
			executionDeadlineMs: entry.execution.executionDeadlineMs,
			successCriterion: entry.successCriterion,
			relevantPaths: [...entry.relevantPaths],
			authorizedOracle: { relativePath: entry.oracleRelativePath, digest: digestOf(entry.oracleRelativePath) },
			authorizedPolicyFiles: entry.verificationPolicyFiles.map((file) => ({
				relativePath: file,
				digest: digestOf(file),
			})),
		}),
		requiredAssurance: entry.requiredAssurance,
	}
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
	readonly localQualificationContract?: unknown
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
	const localContract = (input.localQualificationContract ?? activation.localQualificationContract) as Parameters<
		typeof attachTaskWorkLedgerForStartedSession
	>[0]["localQualificationContract"]
	// THE ONE EXECUTION AUTHORITY OF THIS SESSION. The SAME `CommandJobManager`
	// is both the qualification executor and the terminal-observation authority,
	// so the job identity a receipt names is exactly the observation the host
	// itself holds — which is what makes a settlement's evidence reference
	// resolvable instead of manufactured.
	const execution = manager()
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Establish both mandatory executable propositions of this independent project subject.",
		mode: "act",
		sessionsDir: path.join(tempDir("vp02-sessions-"), "sessions"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: execution,
		runtimeObservations: createRuntimeObservationAuthority(execution),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(localContract === undefined ? {} : { localQualificationContract: localContract }),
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

/* ------------------------------------------------------------------ *
 * Q2 — ORACLE ADEQUACY AND INDEPENDENT FALSIFIABILITY (DIRECT EXECUTION)
 * ------------------------------------------------------------------ */

/**
 * The argv vectors are read FROM THE PACK, not re-typed here, so what is
 * executed directly is exactly what the product is later asked to execute.
 * A divergence between the two would be a fixture-definition defect.
 */
const ARITHMETIC_ARGV: readonly string[] = [...FIXTURE_PACK.predicates[0].execution.argv]
const PUBLIC_CONTRACT_ARGV: readonly string[] = [...FIXTURE_PACK.predicates[1].execution.argv]

describe("Q2 — the declared oracles are adequate and independently falsifiable", () => {
	it("CORRECT SUBJECT — both declared subject/oracle closures exit zero", () => {
		const project = makeFixtureProject()
		const arithmetic = runOracleDirectly(project, ARITHMETIC_ARGV)
		const contract = runOracleDirectly(project, PUBLIC_CONTRACT_ARGV)
		console.log(`VP02C1_ORACLE_CORRECT ${JSON.stringify({ arithmetic, contract })}`)
		// A spawn failure or an unavailable runtime is NOT a passing observation.
		expect(arithmetic.signal).toBeNull()
		expect(contract.signal).toBeNull()
		expect(arithmetic.status).toBe(0)
		expect(contract.status).toBe(0)
	})

	it("ARITHMETIC DEFECT — ONLY the arithmetic predicate is falsified", () => {
		const project = makeFixtureProject({ arithmetic: ARITHMETIC_DEFECT })
		const arithmetic = runOracleDirectly(project, ARITHMETIC_ARGV)
		const contract = runOracleDirectly(project, PUBLIC_CONTRACT_ARGV)
		console.log(`VP02C1_ORACLE_ARITHMETIC_DEFECT ${JSON.stringify({ arithmetic, contract })}`)
		expect(arithmetic.signal).toBeNull()
		expect(contract.signal).toBeNull()
		// The behaviour oracle observes the defect: a REAL nonzero exit status.
		expect(arithmetic.status).not.toBeNull()
		expect(arithmetic.status).not.toBe(0)
		// The surface oracle cannot see it: the arithmetic predicate is the only
		// one that can falsify this subject.
		expect(contract.status).toBe(0)
	})

	it("PUBLIC API DEFECT — ONLY the contract predicate is falsified", () => {
		const project = makeFixtureProject({ publicApi: PUBLIC_API_DEFECT })
		const arithmetic = runOracleDirectly(project, ARITHMETIC_ARGV)
		const contract = runOracleDirectly(project, PUBLIC_CONTRACT_ARGV)
		console.log(`VP02C1_ORACLE_PUBLIC_API_DEFECT ${JSON.stringify({ arithmetic, contract })}`)
		expect(arithmetic.signal).toBeNull()
		expect(contract.signal).toBeNull()
		expect(arithmetic.status).toBe(0)
		expect(contract.status).not.toBeNull()
		expect(contract.status).not.toBe(0)
	})
})

describe("Q3 — the first independent verification journey", () => {
	/**
	 * CAUSAL DISCRIMINATOR (W3). The measured RED is: with no task-level contract
	 * declared for a GENERIC identity, two genuine receipts leave
	 * `TASK_QUALIFICATION=UNSATISFIED`. This witness establishes the CAUSE: the
	 * qualification machinery itself accepts a generic identity, so the defect is
	 * that no PRODUCTION composition can produce that contract for an injected
	 * catalog — not that the consumer rejects generic predicates.
	 */
	it("DISCRIMINATOR — a host-declared contract for a GENERIC identity qualifies the task", async () => {
		const workspace = makeFixtureProject()
		const sessionId = "vp02c1-discriminator"
		const contract = fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[0])
		const { binding } = await attachFixtureSession({
			sessionId,
			workspace,
			localQualificationContract: contract,
		})
		if (!binding) throw new Error("the discriminator session was not admitted")
		const { call } = ledgerOf(sessionId)
		for (const itemId of [ARITHMETIC_ID, PUBLIC_CONTRACT_ID]) {
			const receipt = await call({
				operation: "request_verification",
				itemId,
				expectedRevision: (await call({ operation: "inspect" })).revision,
			})
			expect(receipt.ok).toBe(true)
		}
		await taskWorkLedgerCompletionGate(sessionId)
		const checkpoint = await journeyCheckpoint(sessionId)
		console.log(`VP02C1_DISCRIMINATOR ${JSON.stringify(checkpoint)}`)
		expect(checkpoint.verifiedCount).toBe(2)
		expect(checkpoint.qualification).toBe("pass")
	}, 900_000)

	it("admits two independent predicates, executes and settles both, and reaches qualified completion", async () => {
		const workspace = makeFixtureProject()
		const sessionId = "vp02c1-independent-journey"

		// THE REAL ATTACHMENT BOUNDARY, with an EXPLICIT operator selection.
		const { binding, activation } = await attachFixtureSession({ sessionId, workspace })
		if (!binding) throw new Error("the independent project session was not admitted")
		expect(activation.source).toBe("operator_mandated_capability_set")
		expect(activation.specs.map((spec) => spec.itemId)).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])

		/* ---------------- CHECKPOINT A — BEFORE VERIFICATION ---------------- */
		const checkpointA = await journeyCheckpoint(sessionId)
		console.log(`VP02C1_CHECKPOINT_A ${JSON.stringify({ sessionId, workspace, ...checkpointA })}`)
		expect(checkpointA.mandatoryExecutable).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])
		// The EXECUTABLE subset of the mandatory set — the semantic root is its
		// own separate obligation and is observed at the completion decision.
		expect(checkpointA.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])
		expect(checkpointA.verifiedCount).toBe(0)
		expect(checkpointA.qualification).not.toBe("pass")
		expect(checkpointA.qualifiedCompletionAuthorized).toBe(false)

		const { call } = ledgerOf(sessionId)

		/* --------- CHECKPOINT B — AFTER THE FIRST VERIFICATION (A) --------- */
		const arithmeticRequest = await call({
			operation: "request_verification",
			itemId: ARITHMETIC_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const arithmetic = verificationOf(arithmeticRequest)
		console.log(`VP02C1_RECEIPT_A ${JSON.stringify(arithmeticRequest)}`)
		expect(arithmeticRequest.ok).toBe(true)
		expect(arithmetic.verdict).toBe("verified")
		// A GENUINE executed-check receipt, produced by a real supervised command.
		expect(arithmetic.cause).toBe("executed_check")
		expect((arithmetic.receiptId ?? "").length).toBeGreaterThan(0)

		const checkpointB = await journeyCheckpoint(sessionId)
		console.log(`VP02C1_CHECKPOINT_B ${JSON.stringify(checkpointB)}`)
		expect(itemOf(sessionId, ARITHMETIC_ID)?.state).toBe("verified")
		expect(itemOf(sessionId, PUBLIC_CONTRACT_ID)?.state).not.toBe("verified")
		expect(checkpointB.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([PUBLIC_CONTRACT_ID])
		expect(checkpointB.verifiedCount).toBe(1)
		expect(checkpointB.qualifiedCompletionAuthorized).toBe(false)

		/* --------- CHECKPOINT C — AFTER BOTH VERIFICATIONS (B) ------------- */
		const contractRequest = await call({
			operation: "request_verification",
			itemId: PUBLIC_CONTRACT_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const contract = verificationOf(contractRequest)
		console.log(`VP02C1_RECEIPT_B ${JSON.stringify(contractRequest)}`)
		expect(contractRequest.ok).toBe(true)
		expect(contract.verdict).toBe("verified")
		expect(contract.cause).toBe("executed_check")
		expect((contract.receiptId ?? "").length).toBeGreaterThan(0)
		// TWO DISTINCT receipts: neither predicate borrows the other's evidence.
		expect(contract.receiptId).not.toBe(arithmetic.receiptId)

		// TASK-LEVEL QUALIFICATION through the INCUMBENT completion gate — the
		// same runtime completion-rejection point the installed product uses.
		await taskWorkLedgerCompletionGate(sessionId)
		const checkpointC = await journeyCheckpoint(sessionId)
		console.log(`VP02C1_CHECKPOINT_C ${JSON.stringify(checkpointC)}`)
		expect(checkpointC.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([])
		expect(checkpointC.verifiedCount).toBe(2)
		expect(checkpointC.qualification).toBe("pass")

		/* ------------- THE ROOT OBLIGATION, VIA THE INCUMBENT CONTRACT ------ */
		const rootBefore = itemOf(sessionId, "root")
		expect(rootBefore?.state).not.toBe("settled")
		const attestation = await call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await call({ operation: "inspect" })).revision,
			account:
				"Both mandatory executable propositions of this independent (non-ClineMM) project were established by genuine host-observed executions of their own declared oracles, and the task qualification was established through the incumbent completion gate.",
			evidenceRefs: [
				`command-job:${String(arithmetic.receiptId ?? "").replace(/^executable-evidence:/, "")}`,
				`command-job:${String(contract.receiptId ?? "").replace(/^executable-evidence:/, "")}`,
			],
		})
		console.log(`VP02C1_ATTEST ${JSON.stringify(attestation).slice(0, 400)}`)
		expect(attestation.ok).toBe(true)

		/* ------------- THE ACTUAL COMPLETION-AUTHORITY DECISION ------------- */
		const final = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C1_COMPLETION ${JSON.stringify({
				SESSION_ID: sessionId,
				OUTCOME_KIND: final.outcomeKind,
				EFFECT_KIND: final.effectKind,
				QUALIFICATION: final.qualification,
				VERIFIED_COUNT: final.verifiedCount,
				MANDATORY_OUTSTANDING: final.mandatoryOutstanding,
				RECEIPT_A: arithmetic.receiptId,
				RECEIPT_B: contract.receiptId,
			})}`,
		)
		expect(final.qualifiedCompletionAuthorized).toBe(true)
		expect(final.outcomeKind).toBe("committed")
		expect(final.effectKind).toBe("authorize_parent_completion")
	}, 900_000)
})

/* ------------------------------------------------------------------ *
 * Q3 — THE FIRST INDEPENDENT VERIFICATION JOURNEY
 * ------------------------------------------------------------------ */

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
 * ONE observation of the ACTUAL completion authority, taken through the real
 * coordinator and the real projection. Nothing here writes a marker: the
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
