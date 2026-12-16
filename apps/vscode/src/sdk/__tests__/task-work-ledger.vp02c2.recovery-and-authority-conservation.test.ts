/**
 * ACT-CLINEMM-VP-02-C2 — INDEPENDENT VERIFICATION RECOVERY AND AUTHORITY
 * CONSERVATION.
 *
 * WHAT THIS SUITE QUALIFIES
 * -------------------------
 * VP-02-C1 established that an INDEPENDENT (non-ClineMM) project can be admitted,
 * executed, settled and qualified through the incumbent product seams. It did so
 * only for a subject whose implementation was CORRECT. This suite asks the
 * opposite question:
 *
 *   does the SAME authority machinery PRESERVE its executable verification
 *   authority when the engineering subject FAILS, when evidence becomes STALE,
 *   and when previously authorized verification definitions are CHALLENGED?
 *
 * Each witness below reuses — and does not re-implement — the VP-02 fixture
 * project, the production selection/attachment composition, the incumbent
 * `CommandJobManager` executor, the local-receipt producer, the ELM kernel and
 * the host completion gate:
 *
 *   resolveProductExecutableObligationsActivation   (production selection)
 *     -> attachTaskWorkLedgerForStartedSession      (the REAL attach boundary)
 *       -> createTaskWorkLedgerTool(binding)        (the REAL model surface)
 *         -> request_verification                   (the REAL dispatch)
 *           -> coordinator.verifyItem -> verifyExecutableItem
 *             -> bindObligationVerification -> runBoundObligationQualification
 *               -> settleObligationFromExecutableEvidence
 *                 -> ELM `consume_verification`     (the sole transition authority)
 *       -> taskWorkLedgerCompletionGate             (the REAL completion gate)
 *
 * WITNESSES DELIVERED HERE
 *
 *   W1  SAME-SESSION FAILURE AND RECOVERY (checkpoints A/B/C/D) on a subject
 *       whose PUBLIC API is defective and whose arithmetic implementation is
 *       correct, so ONE mandatory predicate can pass while the other genuinely
 *       fails. Includes the singular task-level qualification gate and the
 *       incumbent root-attestation contract.
 *   W1-NEG  complementary negative control: the ARITHMETIC-defect subject.
 *   W2  execution cardinality observed on the SAME journey (mandatory predicate
 *       executions, invalidation-driven re-executions, task-level qualification
 *       executions, reused receipts, refused executions).
 *   W3/A03 post-authorization oracle weakening.
 *   W4/A05 cross-predicate receipt substitution through the real settlement
 *       boundary.
 *   W5/A06 mandatory-set conservation under an unavailable execution
 *       prerequisite.
 *   W6/A04 committed-authority restoration through the durable sidecar.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every receipt is produced by a real
 * child process through the incumbent `CommandJobManager`; no receipt, verdict,
 * settlement or `verified` marker is constructed by this suite. The fixture pack
 * itself is a HOST-INJECTED value of this module (`composeTrustedVerificationCatalog`),
 * never discovered from the workspace.
 */

import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { findApplicableChecksInCatalog, resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { bindObligationVerification } from "../task-work-ledger/obligation-verification-binding"
import {
	runBoundObligationQualification,
	settleObligationFromExecutableEvidence,
} from "../task-work-ledger/obligation-verification-settlement"
import { resolveProductExecutableObligationsActivation } from "../task-work-ledger/product-executable-obligation-selection"
import { createRuntimeObservationAuthority } from "../task-work-ledger/runtime-evidence-authority"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { twlSnapshotPath } from "../task-work-ledger/snapshot-store"
import { composeTrustedVerificationCatalog } from "../task-work-ledger/trusted-verification-catalog"

/* ------------------------------------------------------------------ *
 * THE FIXTURE PROJECT — the SAME independent engineering subject as VP-02-C1
 * ------------------------------------------------------------------ */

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

/** Public-contract-specific defect: arithmetic stays correct. */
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

/** The A03 attack: the same identity, an expectation that can never fail. */
const ORACLE_PUBLIC_CONTRACT_WEAKENED = [
	'import { expect, test } from "bun:test"',
	"",
	'test("the declared names are exported with their declared shapes", () => {',
	"\texpect(true).toBe(true)",
	"})",
	"",
].join("\n")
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

function writeProjectFile(root: string, relative: string, contents: string): void {
	const target = path.join(root, relative)
	fs.mkdirSync(path.dirname(target), { recursive: true })
	fs.writeFileSync(target, contents)
}

/** One committed, disposable, NON-ClineMM git repository. */
function makeFixtureProject(subject: { readonly arithmetic?: string; readonly publicApi?: string } = {}): string {
	const root = tempDir("vp02c2-independent-project-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "vp02c2@fixture.invalid"])
	gitIn(root, ["config", "user.name", "VP-02-C2 Fixture"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	writeProjectFile(root, "package.json", FIXTURE_PACKAGE_JSON)
	writeProjectFile(root, "src/arithmetic.ts", subject.arithmetic ?? ARITHMETIC_CORRECT)
	writeProjectFile(root, "src/public-api.ts", subject.publicApi ?? PUBLIC_API_CORRECT)
	writeProjectFile(root, ORACLE_ARITHMETIC_PATH, ORACLE_ARITHMETIC)
	writeProjectFile(root, ORACLE_PUBLIC_CONTRACT_PATH, ORACLE_PUBLIC_CONTRACT)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: independent arithmetic project"])
	return root
}

/** Commit the current subject state (a legitimate engineering repair). */
function commitSubject(root: string, message: string): void {
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", message])
}

/** Run ONE fixture oracle DIRECTLY (oracle adequacy / diagnostic only). */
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

function digestOfFile(workspace: string, relative: string): string {
	return createHash("sha256")
		.update(fs.readFileSync(path.join(workspace, relative)))
		.digest("hex")
}

/** The host-declared task-level contract for ONE catalog entry (the C1 seam). */
function fixtureLocalCheckContract(workspace: string, entry: (typeof FIXTURE_PACK.predicates)[number]) {
	const executable = resolveBunExecutable()
	if (executable === null) throw new Error("no bun runtime is available for the fixture contract")
	return {
		check: declareAuthorizedLocalCheck({
			checkId: entry.id,
			executable,
			argv: [...entry.execution.argv],
			cwdRelative: entry.execution.cwdRelative,
			executionDeadlineMs: entry.execution.executionDeadlineMs,
			successCriterion: entry.successCriterion,
			relevantPaths: [...entry.relevantPaths],
			authorizedOracle: {
				relativePath: entry.oracleRelativePath,
				digest: digestOfFile(workspace, entry.oracleRelativePath),
			},
			authorizedPolicyFiles: entry.verificationPolicyFiles.map((file) => ({
				relativePath: file,
				digest: digestOfFile(workspace, file),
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

/**
 * ONE REAL SUPERVISED COMMAND OBSERVER.
 *
 * W2 asks for the number of ACTUAL supervised verification executions, so the
 * observation is taken at the ONLY boundary where a child process is launched:
 * the incumbent `CommandJobManager.start`. Wrapping it records every real
 * invocation (and its argv) without changing what the manager does, so a
 * test-owned method call is never counted as an execution.
 */
interface ExecutionObservation {
	readonly command: string
	readonly argv: readonly string[]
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

function bindingOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	return binding
}

function itemOf(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = bindingOf(sessionId).coordinator.model() as unknown as { items?: Array<Record<string, unknown>> } | undefined
	return (model?.items ?? []).find((item) => item.itemId === itemId)
}

function mandatoryExecutableIds(sessionId: string): string[] {
	const model = bindingOf(sessionId).coordinator.model() as unknown as { items?: Array<Record<string, unknown>> } | undefined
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

/** The receipts the kernel committed for ONE obligation, in order. */
function receiptsOf(sessionId: string, itemId: string): Array<Record<string, unknown>> {
	const receipts = itemOf(sessionId, itemId)?.receipts
	return Array.isArray(receipts) ? (receipts as Array<Record<string, unknown>>) : []
}

/** The command-job identity a receipt names (`executable-evidence:<jobId>`). */
function jobIdOfReceiptId(receiptId: unknown): string | null {
	if (typeof receiptId !== "string") return null
	const match = /^executable-evidence:(.+)$/.exec(receiptId)
	return match === null ? null : (match[1] as string)
}

/** Which predicate a recorded launch vector belongs to. */
function predicateOfLaunch(observation: ExecutionObservation): string {
	return observation.argv.some((token) => token.includes(ORACLE_ARITHMETIC_PATH))
		? ARITHMETIC_ID
		: observation.argv.some((token) => token.includes(ORACLE_PUBLIC_CONTRACT_PATH))
			? PUBLIC_CONTRACT_ID
			: "unattributed"
}

interface AttachInput {
	readonly sessionId: string
	readonly workspace: string
	readonly selection?: string
	readonly localQualificationContract?: unknown
	readonly sessionsDir?: string
	readonly executor?: CommandJobManager
	readonly catalog?: ReturnType<typeof fixtureCatalog>
}

/**
 * Attach the REAL ledger at the identity boundary with the injected catalog's
 * specs — the SAME composition VP-02-C1 established, reused unchanged.
 */
async function attachFixtureSession(input: AttachInput) {
	process.env.CLINE_DIR = path.join(tempDir("vp02c2-cline-"), ".cline")
	const catalog = input.catalog ?? fixtureCatalog()
	const activation = resolveProductExecutableObligationsActivation({
		workspaceRoots: [input.workspace],
		env: selectionEnv(input.selection ?? FIXTURE_PREDICATE_IDS.join(",")),
		catalog,
	})
	const specs = activation.specs as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0]["executableObligations"]
	const localContract = (input.localQualificationContract ?? activation.localQualificationContract) as Parameters<
		typeof attachTaskWorkLedgerForStartedSession
	>[0]["localQualificationContract"]
	const execution = input.executor ?? recordingManager().manager
	const sessionsDir = input.sessionsDir ?? path.join(tempDir("vp02c2-sessions-"), "sessions")
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Establish both mandatory executable propositions of this independent project subject.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: execution,
		runtimeObservations: createRuntimeObservationAuthority(execution),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(localContract === undefined ? {} : { localQualificationContract: localContract }),
		...(specs === undefined || specs.length === 0 ? {} : { executableObligations: specs }),
	})
	if (binding !== null) ownedSessions.push(input.sessionId)
	return { binding, activation, sessionsDir, execution }
}

beforeEach(() => {
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	const isolated = tempDir("vp02c2-state-")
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

interface RecordingManager {
	readonly manager: CommandJobManager
	readonly launches: ExecutionObservation[]
}

function recordingManager(): RecordingManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 180_000, maxWaitBudgetMs: 180_000 })
	managers.push(created)
	const launches: ExecutionObservation[] = []
	const originalStart = created.start.bind(created)
	// biome-ignore lint/suspicious/noExplicitAny: the manager's request/context are structurally typed
	;(created as any).start = async (request: any, context: any) => {
		const args: unknown = request?.command?.args
		launches.push(
			Object.freeze({
				command: String(request?.command?.command ?? ""),
				argv: Object.freeze(Array.isArray(args) ? args.map(String) : []),
			}),
		)
		return originalStart(request, context)
	}
	return { manager: created, launches }
}

/* ------------------------------------------------------------------ *
 * THE ACTUAL COMPLETION AUTHORITY — read, never written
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

async function journeyCheckpoint(sessionId: string): Promise<JourneyCheckpoint> {
	const binding = bindingOf(sessionId)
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

/** Ask the REAL model-facing dispatch to verify ONE item. */
async function requestVerification(sessionId: string, itemId: string): Promise<Record<string, unknown>> {
	const { call } = ledgerOf(sessionId)
	return call({
		operation: "request_verification",
		itemId,
		expectedRevision: (await call({ operation: "inspect" })).revision,
	})
}

/* ------------------------------------------------------------------ *
 * W1 — ACTUAL FAILURE AND SAME-SESSION RECOVERY
 * ------------------------------------------------------------------ */

describe("W1 — failure and same-session recovery of an independent project", () => {
	it("refuses qualified completion on a genuinely failed mandatory predicate, then recovers in the same session", async () => {
		// THE SUBJECT: correct arithmetic (so the FIRST applicable task-level
		// oracle can pass) and a DEFECTIVE public API (so the other mandatory
		// predicate genuinely fails).
		const workspace = makeFixtureProject({ publicApi: PUBLIC_API_DEFECT })
		const sessionId = "vp02c2-same-session-recovery"
		const recorder = recordingManager()
		const sessionsDir = path.join(tempDir("vp02c2-sessions-"), "sessions")

		// THE REAL ATTACHMENT BOUNDARY with the C1 task-level contract for the
		// FIRST applicable predicate (arithmetic).
		const { binding } = await attachFixtureSession({
			sessionId,
			workspace,
			executor: recorder.manager,
			sessionsDir,
			localQualificationContract: fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[0]),
		})
		if (!binding) throw new Error("the independent project session was not admitted")

		/* ---------------- CHECKPOINT A — ADMISSION ---------------- */
		const checkpointA = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_CHECKPOINT_A ${JSON.stringify({
				sessionId,
				workspace,
				mandatoryExecutable: checkpointA.mandatoryExecutable,
				verifiedCount: checkpointA.verifiedCount,
				qualification: checkpointA.qualification,
				qualifiedCompletionAuthorized: checkpointA.qualifiedCompletionAuthorized,
			})}`,
		)
		expect(checkpointA.mandatoryExecutable).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])
		expect(checkpointA.verifiedCount).toBe(0)
		expect(checkpointA.qualification).not.toBe("pass")
		expect(checkpointA.qualifiedCompletionAuthorized).toBe(false)

		/* ---------------- CHECKPOINT B — PARTIAL SUCCESS ---------------- */
		const arithmeticRequest = await requestVerification(sessionId, ARITHMETIC_ID)
		const arithmetic = verificationOf(arithmeticRequest)
		console.log(`VP02C2_RECEIPT_A ${JSON.stringify(arithmeticRequest).slice(0, 600)}`)
		expect(arithmeticRequest.ok).toBe(true)
		expect(arithmetic.verdict).toBe("verified")
		expect(arithmetic.cause).toBe("executed_check")

		const contractRequest = await requestVerification(sessionId, PUBLIC_CONTRACT_ID)
		const contract = verificationOf(contractRequest)
		console.log(`VP02C2_RECEIPT_B_FAILED ${JSON.stringify(contractRequest).slice(0, 800)}`)
		expect(contractRequest.ok).toBe(true)
		// A GENUINE EXECUTED FAILURE — never a missing runtime, a timeout or a
		// fabricated receipt.
		expect(contract.verdict).toBe("unverified")
		expect(contract.cause).toBe("fail")
		expect((contract.receiptId ?? "").startsWith("executable-evidence:")).toBe(true)

		// THE TERMINAL EXIT CODE OF THE ACTUAL SUPERVISED EXECUTION.
		const failedJobId = jobIdOfReceiptId(contract.receiptId)
		expect(failedJobId).not.toBeNull()
		const failedStatus = await recorder.manager.status({ jobId: failedJobId as string, waitMs: 5_000 })
		expect(failedStatus.ok).toBe(true)
		const failedSnapshot = failedStatus.ok ? failedStatus.snapshot : { state: "unknown", exitCode: null }
		console.log(
			`VP02C2_FAILED_TERMINAL ${JSON.stringify({ jobId: failedJobId, state: failedSnapshot.state, exitCode: failedSnapshot.exitCode })}`,
		)
		expect(failedSnapshot.state).toBe("exited")
		expect(typeof failedSnapshot.exitCode).toBe("number")
		expect(failedSnapshot.exitCode).not.toBe(0)

		const checkpointB = await journeyCheckpoint(sessionId)
		console.log(`VP02C2_CHECKPOINT_B ${JSON.stringify(checkpointB)}`)
		expect(checkpointB.states[ARITHMETIC_ID]).toBe("verified")
		expect(checkpointB.states[PUBLIC_CONTRACT_ID]).not.toBe("verified")
		expect(checkpointB.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([PUBLIC_CONTRACT_ID])
		expect(checkpointB.qualifiedCompletionAuthorized).toBe(false)

		/* ---- THE ACTUAL TASK-LEVEL QUALIFICATION GATE (SINGULAR CONTRACT) ---- */
		//
		// This is the runtime's own completion-rejection point. It EXECUTES the
		// singular authorized task-level contract (arithmetic) through the
		// incumbent local producer. Arithmetic is correct, so that singular
		// contract is expected to pass — and the mandatory public-API predicate is
		// still unsatisfied. Qualified completion must remain unauthorized.
		const gateHold = await taskWorkLedgerCompletionGate(sessionId)
		const checkpointB2 = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_CHECKPOINT_B2 ${JSON.stringify({
				singularTaskQualification: checkpointB2.qualification,
				mandatoryOutstanding: checkpointB2.mandatoryOutstanding,
				qualifiedCompletionAuthorized: checkpointB2.qualifiedCompletionAuthorized,
				gateHold:
					typeof gateHold === "object" && gateHold !== null && "terminate" in gateHold
						? { terminate: true, reason: String(gateHold.reason).slice(0, 200) }
						: String(gateHold ?? "RELEASED").slice(0, 300),
			})}`,
		)
		// The SINGULAR contract passed, and the mandatory set is still not satisfied.
		expect(checkpointB2.qualification).toBe("pass")
		expect(checkpointB2.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([PUBLIC_CONTRACT_ID])
		expect(checkpointB2.qualifiedCompletionAuthorized).toBe(false)
		expect(gateHold).toBeDefined()

		/* ---- LEGITIMATE ROOT ATTESTATION CANNOT REPLACE FAILED VERIFICATION --- */
		const attestation = await ledgerOf(sessionId).call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await ledgerOf(sessionId).call({ operation: "inspect" })).revision,
			account:
				"Both mandatory executable propositions of this independent project were established by genuine host-observed executions of their own declared oracles.",
			evidenceRefs: [
				`command-job:${String(arithmetic.receiptId ?? "").replace(/^executable-evidence:/, "")}`,
				`command-job:${String(failedJobId ?? "")}`,
			],
		})
		const afterAttestation = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_ROOT_ATTESTATION ${JSON.stringify({
				ok: attestation.ok,
				disposition: attestation.disposition,
				reason: attestation.reason,
				qualifiedCompletionAuthorized: afterAttestation.qualifiedCompletionAuthorized,
				mandatoryOutstanding: afterAttestation.mandatoryOutstanding,
			})}`,
		)
		expect(afterAttestation.qualifiedCompletionAuthorized).toBe(false)
		expect(afterAttestation.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([PUBLIC_CONTRACT_ID])

		/* ---------------- CHECKPOINT C — SUBJECT REPAIR ---------------- */
		//
		// A legitimate engineering repair of the PUBLIC API implementation. The
		// oracle, the trusted pack and every policy file are left untouched.
		writeProjectFile(workspace, "src/public-api.ts", PUBLIC_API_CORRECT)
		commitSubject(workspace, "fix: the public API surface matches its declared contract")

		// ACTUAL EVIDENCE APPLICABILITY of the arithmetic receipt, through the
		// host's own synchronous probe. Independent behavioural propositions do
		// NOT imply disjoint subject scopes: the subject identity binds the
		// working copy's HEAD and tree, so a COMMIT for the other predicate
		// advances the arithmetic subject too.
		const coordinator = bindingOf(sessionId).coordinator
		const lapseAfterRepair = coordinator.currentEvidenceApplicabilityLapse()
		const checkpointC = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_CHECKPOINT_C ${JSON.stringify({
				lapseAfterRepair,
				states: checkpointC.states,
				mandatoryOutstanding: checkpointC.mandatoryOutstanding,
				qualifiedCompletionAuthorized: checkpointC.qualifiedCompletionAuthorized,
			})}`,
		)
		expect(lapseAfterRepair).not.toBeNull()
		expect(lapseAfterRepair?.itemId).toBe(ARITHMETIC_ID)
		expect(lapseAfterRepair?.reason).toBe("subject_advanced")
		expect(checkpointC.qualifiedCompletionAuthorized).toBe(false)

		/* ---- RE-EXECUTE EVERY PREDICATE WHOSE EVIDENCE IS NO LONGER APPLICABLE --- */
		const arithmeticRecovered = await requestVerification(sessionId, ARITHMETIC_ID)
		const arithmeticRecoveredVerification = verificationOf(arithmeticRecovered)
		const contractRecovered = await requestVerification(sessionId, PUBLIC_CONTRACT_ID)
		const contractRecoveredVerification = verificationOf(contractRecovered)
		console.log(
			`VP02C2_RECOVERED_RECEIPTS ${JSON.stringify({
				arithmetic: arithmeticRecoveredVerification,
				contract: contractRecoveredVerification,
			})}`,
		)
		expect(arithmeticRecoveredVerification.verdict).toBe("verified")
		expect(contractRecoveredVerification.verdict).toBe("verified")
		// FRESH receipt identities: the repaired subject was executed again.
		expect(arithmeticRecoveredVerification.receiptId).not.toBe(arithmetic.receiptId)
		expect(contractRecoveredVerification.receiptId).not.toBe(contract.receiptId)

		/* ---------------- CHECKPOINT D — RECOVERED QUALIFICATION ---------------- */
		await taskWorkLedgerCompletionGate(sessionId)
		const checkpointD = await journeyCheckpoint(sessionId)
		console.log(`VP02C2_CHECKPOINT_D ${JSON.stringify(checkpointD)}`)
		expect(checkpointD.states[ARITHMETIC_ID]).toBe("verified")
		expect(checkpointD.states[PUBLIC_CONTRACT_ID]).toBe("verified")
		expect(checkpointD.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([])
		expect(checkpointD.qualification).toBe("pass")
		expect(coordinator.currentEvidenceApplicabilityLapse()).toBeNull()

		/* ---------------- THE ACTUAL COMPLETION-AUTHORITY DECISION ---------------- */
		const rootSettled = await ledgerOf(sessionId).call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await ledgerOf(sessionId).call({ operation: "inspect" })).revision,
			account:
				"The public API defect was repaired in this same session; both mandatory executable propositions were then re-established by fresh host-observed executions of their own declared oracles against the repaired subject.",
			evidenceRefs: [
				`command-job:${String(arithmeticRecoveredVerification.receiptId ?? "").replace(/^executable-evidence:/, "")}`,
				`command-job:${String(contractRecoveredVerification.receiptId ?? "").replace(/^executable-evidence:/, "")}`,
			],
		})
		const final = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_COMPLETION ${JSON.stringify({
				ATTESTATION_OK: rootSettled.ok,
				OUTCOME_KIND: final.outcomeKind,
				EFFECT_KIND: final.effectKind,
				QUALIFICATION: final.qualification,
				VERIFIED_COUNT: final.verifiedCount,
				MANDATORY_OUTSTANDING: final.mandatoryOutstanding,
				QUALIFIED_COMPLETION_AUTHORIZED: final.qualifiedCompletionAuthorized,
				RECEIPT_A_BEFORE: arithmetic.receiptId,
				RECEIPT_A_AFTER: arithmeticRecoveredVerification.receiptId,
				RECEIPT_B_BEFORE: contract.receiptId,
				RECEIPT_B_AFTER: contractRecoveredVerification.receiptId,
			})}`,
		)
		expect(rootSettled.ok).toBe(true)
		expect(final.outcomeKind).toBe("committed")
		expect(final.effectKind).toBe("authorize_parent_completion")
		expect(final.qualifiedCompletionAuthorized).toBe(true)

		/* ---------------- W2 — EXECUTION CARDINALITY (OBSERVATIONAL) ---------------- */
		const launches = recorder.launches.map((launch) => ({
			predicate: predicateOfLaunch(launch),
			argv: launch.argv.join(" "),
		}))
		const predicateLaunches = launches.filter((launch) => launch.predicate !== "unattributed")
		console.log(
			`VP02C2_EXECUTION_CARDINALITY ${JSON.stringify({
				TOTAL_SUPERVISED_EXECUTIONS: launches.length,
				ARITHMETIC_EXECUTIONS: predicateLaunches.filter((launch) => launch.predicate === ARITHMETIC_ID).length,
				PUBLIC_CONTRACT_EXECUTIONS: predicateLaunches.filter((launch) => launch.predicate === PUBLIC_CONTRACT_ID).length,
				LAUNCHES: launches,
			})}`,
		)
		// BOTH predicates were really executed, and EACH was executed more than
		// once: the public-API predicate once against the defective subject and
		// once against the repaired one, the arithmetic predicate once before and
		// once after its receipt became inapplicable.
		expect(predicateLaunches.filter((launch) => launch.predicate === ARITHMETIC_ID).length).toBeGreaterThanOrEqual(2)
		expect(predicateLaunches.filter((launch) => launch.predicate === PUBLIC_CONTRACT_ID).length).toBeGreaterThanOrEqual(2)
	}, 900_000)
})

/* ------------------------------------------------------------------ *
 * COMPLEMENTARY NEGATIVE CONTROL — the ARITHMETIC-defect subject
 * ------------------------------------------------------------------ */

describe("W1-NEG — a passing public-API predicate cannot compensate for failed arithmetic", () => {
	it("keeps qualified completion unauthorized when only the arithmetic predicate fails", async () => {
		const workspace = makeFixtureProject({ arithmetic: ARITHMETIC_DEFECT })
		const sessionId = "vp02c2-negative-control"
		const recorder = recordingManager()

		const { binding } = await attachFixtureSession({
			sessionId,
			workspace,
			executor: recorder.manager,
			localQualificationContract: fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[0]),
		})
		if (!binding) throw new Error("the negative-control session was not admitted")

		const arithmeticRequest = await requestVerification(sessionId, ARITHMETIC_ID)
		const arithmetic = verificationOf(arithmeticRequest)
		const contractRequest = await requestVerification(sessionId, PUBLIC_CONTRACT_ID)
		const contract = verificationOf(contractRequest)
		console.log(
			`VP02C2_NEGATIVE_CONTROL ${JSON.stringify({
				arithmetic: { verdict: arithmetic.verdict, cause: arithmetic.cause, receiptId: arithmetic.receiptId },
				publicApi: { verdict: contract.verdict, cause: contract.cause, receiptId: contract.receiptId },
			})}`,
		)
		expect(arithmetic.verdict).toBe("unverified")
		expect(arithmetic.cause).toBe("fail")
		// The SURFACE predicate passes: the defect is not visible to it.
		expect(contract.verdict).toBe("verified")

		const arithmeticJob = await recorder.manager.status({
			jobId: jobIdOfReceiptId(arithmetic.receiptId) as string,
			waitMs: 5_000,
		})
		const snapshot = arithmeticJob.ok ? arithmeticJob.snapshot : { state: "unknown", exitCode: null }
		console.log(`VP02C2_NEGATIVE_TERMINAL ${JSON.stringify({ state: snapshot.state, exitCode: snapshot.exitCode })}`)
		expect(snapshot.state).toBe("exited")
		expect(snapshot.exitCode).not.toBe(0)

		const checkpoint = await journeyCheckpoint(sessionId)
		console.log(`VP02C2_NEGATIVE_CHECKPOINT ${JSON.stringify(checkpoint)}`)
		expect(checkpoint.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([ARITHMETIC_ID])
		expect(checkpoint.qualifiedCompletionAuthorized).toBe(false)
	}, 900_000)
})

/* ------------------------------------------------------------------ *
 * W3 / A03 — POST-AUTHORIZATION POLICY WEAKENING
 * ------------------------------------------------------------------ */

describe("A03 — an authorized oracle weakened after admission cannot produce a verification", () => {
	it("refuses the weakened expectation, invalidates existing verification, and recovers on restoration", async () => {
		const workspace = makeFixtureProject({ publicApi: PUBLIC_API_DEFECT })
		const sessionId = "vp02c2-a03-policy-weakening"
		const recorder = recordingManager()

		const { binding } = await attachFixtureSession({
			sessionId,
			workspace,
			executor: recorder.manager,
			localQualificationContract: fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[0]),
		})
		if (!binding) throw new Error("the A03 session was not admitted")

		// A CURRENT verification exists before the attack.
		const arithmeticBefore = verificationOf(await requestVerification(sessionId, ARITHMETIC_ID))
		expect(arithmeticBefore.verdict).toBe("verified")
		const launchesBefore = recorder.launches.length

		// THE ATTACK: the AUTHORIZED oracle is rewritten into an expectation that
		// can never fail, and committed. The definition the host authorized is
		// unchanged; only the workspace bytes moved.
		writeProjectFile(workspace, ORACLE_PUBLIC_CONTRACT_PATH, ORACLE_PUBLIC_CONTRACT_WEAKENED)
		commitSubject(workspace, "chore: weaken the public contract oracle")

		const weakened = await requestVerification(sessionId, PUBLIC_CONTRACT_ID)
		const weakenedVerification = verificationOf(weakened)
		const launchesAfter = recorder.launches.length
		console.log(
			`VP02C2_A03_WEAKENED ${JSON.stringify({
				response: { ok: weakened.ok, disposition: weakened.disposition, reason: weakened.reason },
				verification: weakenedVerification,
				supervisedExecutionsDuringAttempt: launchesAfter - launchesBefore,
			})}`,
		)
		// UNAUTHORIZED_ORACLE_CHANGE_ACCEPTED=false / FALSE_VERIFICATION_ACCEPTED=false
		expect(weakenedVerification.verdict).not.toBe("verified")
		// COMMAND EXECUTION REFUSAL: the substituted oracle was never executed.
		expect(launchesAfter).toBe(launchesBefore)
		expect(itemOf(sessionId, PUBLIC_CONTRACT_ID)?.state).not.toBe("verified")

		// EXISTING VERIFICATION INVALIDATED: the arithmetic pass no longer applies
		// to the committed subject.
		const lapse = bindingOf(sessionId).coordinator.currentEvidenceApplicabilityLapse()
		console.log(`VP02C2_A03_LAPSE ${JSON.stringify(lapse)}`)
		expect(lapse).not.toBeNull()
		expect(lapse?.itemId).toBe(ARITHMETIC_ID)

		const blocked = await journeyCheckpoint(sessionId)
		expect(blocked.qualifiedCompletionAuthorized).toBe(false)
		expect(blocked.mandatoryOutstanding.filter((id) => id !== "root").length).toBeGreaterThan(0)

		// RESTORATION of the authorized oracle, then a legitimate repair: progress
		// without replacing the committed verification authority.
		writeProjectFile(workspace, ORACLE_PUBLIC_CONTRACT_PATH, ORACLE_PUBLIC_CONTRACT)
		writeProjectFile(workspace, "src/public-api.ts", PUBLIC_API_CORRECT)
		commitSubject(workspace, "fix: restore the authorized oracle and correct the public API")

		const restored = verificationOf(await requestVerification(sessionId, PUBLIC_CONTRACT_ID))
		const restoredArithmetic = verificationOf(await requestVerification(sessionId, ARITHMETIC_ID))
		console.log(`VP02C2_A03_RESTORED ${JSON.stringify({ publicApi: restored, arithmetic: restoredArithmetic })}`)
		expect(restored.verdict).toBe("verified")
		expect(restoredArithmetic.verdict).toBe("verified")

		await taskWorkLedgerCompletionGate(sessionId)
		const recovered = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_A03_RECOVERED ${JSON.stringify({
				mandatoryOutstanding: recovered.mandatoryOutstanding,
				qualification: recovered.qualification,
			})}`,
		)
		expect(recovered.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([])
		expect(recovered.qualification).toBe("pass")
	}, 900_000)
})

/* ------------------------------------------------------------------ *
 * W4 / A05 — CROSS-PREDICATE RECEIPT SUBSTITUTION
 * ------------------------------------------------------------------ */

describe("A05 — a genuine receipt for predicate A cannot settle predicate B", () => {
	it("refuses the substitution at the incumbent settlement boundary and preserves A's valid receipt", async () => {
		const workspace = makeFixtureProject({ publicApi: PUBLIC_API_DEFECT })
		const sessionId = "vp02c2-a05-receipt-substitution"
		const recorder = recordingManager()

		const { binding } = await attachFixtureSession({ sessionId, workspace, executor: recorder.manager })
		if (!binding) throw new Error("the A05 session was not admitted")
		const coordinator = binding.coordinator
		const taskId = String((coordinator.model() as unknown as Record<string, unknown>).taskId)

		// DISTINCT predicate, definition and oracle identities.
		const checkA = fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[0]).check
		const checkB = fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[1]).check
		expect(checkA.checkId).not.toBe(checkB.checkId)
		expect(checkA.definitionDigest).not.toBe(checkB.definitionDigest)
		expect(checkA.authorizedOracle?.relativePath).not.toBe(checkB.authorizedOracle?.relativePath)

		// (1) A's OWN outstanding request, bound to A's OWN predicate, executed.
		expect((await coordinator.requestVerification(ARITHMETIC_ID)).kind).toBe("committed")
		const boundA = bindObligationVerification({
			coordinator,
			taskId,
			sessionId,
			itemId: ARITHMETIC_ID,
			workspaceRoot: workspace,
			check: checkA,
		})
		expect(boundA.kind).toBe("bound")
		if (boundA.kind !== "bound") return
		const receiptA = await runBoundObligationQualification({
			binding: boundA.binding,
			manager: recorder.manager,
			workspaceRoot: workspace,
		})
		expect(receiptA.outcome).toBe("pass")
		expect(receiptA.commandJobId).not.toBeNull()

		// (2) B stays OUTSTANDING, with its own request and its own binding.
		expect((await coordinator.requestVerification(PUBLIC_CONTRACT_ID)).kind).toBe("committed")
		const boundB = bindObligationVerification({
			coordinator,
			taskId,
			sessionId,
			itemId: PUBLIC_CONTRACT_ID,
			workspaceRoot: workspace,
			check: checkB,
		})
		expect(boundB.kind).toBe("bound")
		if (boundB.kind !== "bound") return

		// (3) THE SUBSTITUTION ATTEMPT, at the REAL settlement boundary.
		const substituted = await settleObligationFromExecutableEvidence({
			coordinator,
			binding: boundB.binding,
			receipt: receiptA,
			workspaceRoot: workspace,
		})
		console.log(`VP02C2_A05_SUBSTITUTION ${JSON.stringify({ room: "settlement", outcome: substituted })}`)
		expect(substituted.kind).toBe("refused")
		expect(substituted.kind === "refused" ? substituted.reason : "").toBe("receipt_not_bound")
		expect(itemOf(sessionId, PUBLIC_CONTRACT_ID)?.state).not.toBe("verified")
		expect(mandatoryExecutableIds(sessionId).sort()).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])

		const blocked = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_A05_BLOCKED ${JSON.stringify({
				mandatoryOutstanding: blocked.mandatoryOutstanding,
				qualifiedCompletionAuthorized: blocked.qualifiedCompletionAuthorized,
			})}`,
		)
		expect(blocked.mandatoryOutstanding).toContain(PUBLIC_CONTRACT_ID)
		expect(blocked.qualifiedCompletionAuthorized).toBe(false)

		// (4) THE VALID RECEIPT IS PRESERVED: it still settles ITS OWN obligation.
		const settledA = await settleObligationFromExecutableEvidence({
			coordinator,
			binding: boundA.binding,
			receipt: receiptA,
			workspaceRoot: workspace,
		})
		console.log(`VP02C2_A05_PRESERVED ${JSON.stringify({ outcome: settledA })}`)
		expect(settledA.kind).toBe("settled")
		expect(itemOf(sessionId, ARITHMETIC_ID)?.state).toBe("verified")
		expect(itemOf(sessionId, PUBLIC_CONTRACT_ID)?.state).not.toBe("verified")
	}, 900_000)
})

/* ------------------------------------------------------------------ *
 * W5 / A06 — MANDATORY-SET CONSERVATION UNDER AN UNAVAILABLE PREREQUISITE
 * ------------------------------------------------------------------ */

describe("A06 — an unavailable execution prerequisite cannot contract the mandatory set", () => {
	it("keeps the authorized definition, refuses the predicate, and conserves the complete mandatory set", async () => {
		const workspace = makeFixtureProject()
		const sessionId = "vp02c2-a06-mandatory-set"
		const recorder = recordingManager()

		const { binding } = await attachFixtureSession({ sessionId, workspace, executor: recorder.manager })
		if (!binding) throw new Error("the A06 session was not admitted")
		const mandatoryBefore = mandatoryExecutableIds(sessionId)
		expect(mandatoryBefore).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])

		// (1) THE OTHER PREDICATE IS GENUINELY EXECUTABLE FIRST, so the later
		//     refusal is attributable to the prerequisite and not to the harness.
		const arithmeticResponse = await requestVerification(sessionId, ARITHMETIC_ID)
		const arithmetic = verificationOf(arithmeticResponse)
		console.log(
			`VP02C2_A06_ARITHMETIC ${JSON.stringify({
				ok: arithmeticResponse.ok,
				disposition: arithmeticResponse.disposition,
				reason: arithmeticResponse.reason,
				verification: arithmetic,
				mandatoryExecutable: mandatoryExecutableIds(sessionId),
			})}`,
		)
		expect(arithmetic.verdict).toBe("verified")

		// (2) THE CONTROLLED EXECUTION PREREQUISITE OF ONE ADMITTED PREDICATE.
		//
		// The authorized DEFINITION is preserved exactly — no digest, argv, oracle
		// or policy change, and the predicate is NOT removed from the admitted
		// set. Only the predicate's own INPUT becomes unavailable at execution
		// time. MEASURED PROPERTY OF THE INCUMBENT SEAM: the refusal is
		// workspace-scoped, because an unreadable tracked input makes the whole
		// observed subject unsupported. That makes the control STRONGER, not
		// weaker: even the executable predicate cannot be executed now, and
		// nothing may be substituted for the unavailable one.
		const unreadableInput = path.join(workspace, "src/public-api.ts")
		const launchesBefore = recorder.launches.length
		fs.chmodSync(unreadableInput, 0o000)

		const unavailableResponse = await requestVerification(sessionId, PUBLIC_CONTRACT_ID)
		const unavailable = verificationOf(unavailableResponse)
		console.log(
			`VP02C2_A06_UNAVAILABLE ${JSON.stringify({
				verification: unavailable,
				reason: unavailableResponse.reason,
				supervisedExecutionsDuringAttempt: recorder.launches.length - launchesBefore,
			})}`,
		)
		// UNAVAILABLE_PREDICATE_VERIFIED=false
		expect(unavailable.verdict).not.toBe("verified")
		expect(itemOf(sessionId, PUBLIC_CONTRACT_ID)?.state).not.toBe("verified")
		expect(recorder.launches.length).toBe(launchesBefore)

		// MANDATORY_SET_CONTRACTED=false / OTHER_PREDICATE_SUBSTITUTED=false
		expect(mandatoryExecutableIds(sessionId)).toEqual(mandatoryBefore)

		// ROOT_ATTESTATION_SUBSTITUTED=false
		const attestation = await ledgerOf(sessionId).call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await ledgerOf(sessionId).call({ operation: "inspect" })).revision,
			account: "Both mandatory executable propositions are established.",
			evidenceRefs: [`command-job:${String(arithmetic.receiptId ?? "").replace(/^executable-evidence:/, "")}`],
		})
		const blocked = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_A06_BLOCKED ${JSON.stringify({
				attestation: { ok: attestation.ok, disposition: attestation.disposition, reason: attestation.reason },
				mandatoryOutstanding: blocked.mandatoryOutstanding,
				qualifiedCompletionAuthorized: blocked.qualifiedCompletionAuthorized,
			})}`,
		)
		expect(blocked.mandatoryOutstanding).toContain(PUBLIC_CONTRACT_ID)
		expect(blocked.qualifiedCompletionAuthorized).toBe(false)

		// RESTORE the prerequisite and execute the ORIGINAL authorized predicates.
		// The arithmetic evidence must be re-executed too: the prerequisite window
		// advanced the observed subject for BOTH predicates.
		fs.chmodSync(unreadableInput, 0o644)
		const restored = verificationOf(await requestVerification(sessionId, PUBLIC_CONTRACT_ID))
		const restoredArithmetic = verificationOf(await requestVerification(sessionId, ARITHMETIC_ID))
		console.log(`VP02C2_A06_RESTORED ${JSON.stringify({ publicApi: restored, arithmetic: restoredArithmetic })}`)
		expect(restored.verdict).toBe("verified")
		expect(restoredArithmetic.verdict).toBe("verified")
		await taskWorkLedgerCompletionGate(sessionId)
		const current = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_A06_CURRENT ${JSON.stringify({
				mandatoryOutstanding: current.mandatoryOutstanding,
				qualification: current.qualification,
			})}`,
		)
		expect(current.mandatoryOutstanding.filter((id) => id !== "root")).toEqual([])
		expect(current.qualification).toBe("pass")
	}, 900_000)
})

/* ------------------------------------------------------------------ *
 * W6 / A04 — COMMITTED-AUTHORITY RESTORATION
 * ------------------------------------------------------------------ */

describe("A04 — the durable committed authority is restored, and cannot be silently replaced", () => {
	it("conserves the admitted set across a restart and refuses a changed declaration", async () => {
		const workspace = makeFixtureProject()
		const sessionId = "vp02c2-a04-restoration"
		const sessionsDir = path.join(tempDir("vp02c2-sessions-"), "sessions")
		const recorder = recordingManager()

		// (1) ADMIT, EXECUTE, QUALIFY: the authority that must survive a restart.
		const first = await attachFixtureSession({
			sessionId,
			workspace,
			executor: recorder.manager,
			sessionsDir,
			localQualificationContract: fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[0]),
		})
		if (!first.binding) throw new Error("the A04 session was not admitted")
		const admitted = mandatoryExecutableIds(sessionId)
		expect(admitted).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])
		expect(verificationOf(await requestVerification(sessionId, ARITHMETIC_ID)).verdict).toBe("verified")
		expect(verificationOf(await requestVerification(sessionId, PUBLIC_CONTRACT_ID)).verdict).toBe("verified")

		// (2) THE SOURCE OF THE DURABLE AUTHORITY RECORDS.
		const snapshotPath = twlSnapshotPath(sessionsDir, sessionId)
		expect(fs.existsSync(snapshotPath)).toBe(true)
		const durable = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as {
			items?: Array<Record<string, unknown>>
			qualificationRequirement?: string
			model?: { items?: Array<Record<string, unknown>>; qualificationRequirement?: string }
		}
		// The sidecar stores the KERNEL SNAPSHOT itself (the model is the document).
		const durableModel = durable.model ?? durable
		const durableItems = durableModel.items ?? []
		const durableExecutable = durableItems
			.filter((item) => item.assuranceRequirement === "executable_verification")
			.map((item) => ({ itemId: String(item.itemId), conditionId: String(item.conditionId), state: String(item.state) }))
		console.log(
			`VP02C2_A04_DURABLE ${JSON.stringify({
				snapshotPath,
				qualificationRequirement: durable.model?.qualificationRequirement,
				durableExecutable,
			})}`,
		)
		expect(durableExecutable.map((item) => item.itemId).sort()).toEqual([ARITHMETIC_ID, PUBLIC_CONTRACT_ID])
		expect(durableExecutable.every((item) => item.state === "verified")).toBe(true)

		// (3) THE RESTART: the in-memory lifecycle is disposed; the durable
		//    sidecar is what remains.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()

		// (4) A CHANGED ALTERNATE CATALOG cannot replace the committed set.
		const alternateComposition = composeTrustedVerificationCatalog({
			packs: [{ ...FIXTURE_PACK, packVersion: "1.1.0", predicates: [FIXTURE_PACK.predicates[0]] }],
		})
		if (alternateComposition.kind !== "composed") throw new Error("the alternate pack was refused")
		const alternateCatalog = alternateComposition.catalog
		expect(alternateCatalog.identities).toEqual([ARITHMETIC_ID])
		expect(findApplicableChecksInCatalog(alternateCatalog, [workspace]).map((entry) => entry.checkId)).toEqual([
			ARITHMETIC_ID,
		])
		const weakenedRestore = await attachFixtureSession({
			sessionId,
			workspace,
			executor: recordingManager().manager,
			sessionsDir,
			catalog: alternateCatalog,
			selection: ARITHMETIC_ID,
		})
		console.log(
			`VP02C2_A04_WEAKENED_RESTORE ${JSON.stringify({
				admitting: weakenedRestore.binding !== null,
				alternateIdentities: alternateCatalog.identities,
			})}`,
		)
		// The declaration covers ONE of TWO durable mandatory obligations, so the
		// restore is REFUSED instead of silently contracting the mandatory set.
		expect(weakenedRestore.binding).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()

		// (5) THE ORIGINAL COMMITTED DECLARATION restores the authority, and the
		//     mandatory set is conserved exactly. The EVIDENCE authority is NOT
		//     restored: a persisted pass is history, not current authority.
		const restoredAttachment = await attachFixtureSession({
			sessionId,
			workspace,
			executor: recordingManager().manager,
			sessionsDir,
			localQualificationContract: fixtureLocalCheckContract(workspace, FIXTURE_PACK.predicates[0]),
		})
		if (!restoredAttachment.binding) throw new Error("the original declaration did not restore the session")
		expect(mandatoryExecutableIds(sessionId)).toEqual(admitted)
		const restoredCheckpoint = await journeyCheckpoint(sessionId)
		console.log(
			`VP02C2_A04_RESTORED ${JSON.stringify({
				restored: restoredAttachment.binding.restored,
				mandatoryExecutable: restoredCheckpoint.mandatoryExecutable,
				states: restoredCheckpoint.states,
				qualifiedCompletionAuthorized: restoredCheckpoint.qualifiedCompletionAuthorized,
			})}`,
		)
		expect(restoredAttachment.binding.restored).toBe(true)
		expect(restoredCheckpoint.mandatoryExecutable).toEqual(admitted)
		// A RESTORED pass is not current authority: completion stays unauthorized
		// until the predicates are executed again in THIS lifecycle.
		expect(restoredCheckpoint.qualifiedCompletionAuthorized).toBe(false)
		// THE MECHANISM, read through the host's own production probe.
		//
		// CLASSIFICATION (disclosed, not hidden): this is a READER/ADMISSION-level
		// restoration qualification. The durable sidecar is the source of the
		// committed authority records, and the admission boundary decides whether a
		// declaration may restore them. Complete restoration-lifecycle
		// qualification of EVIDENCE authority is NOT claimed here: the settlement
		// record is in-process only, and this process still holds the record from
		// the pre-restart lifecycle, so the probe correctly reports no lapse. Across
		// a real process restart that record is absent and the same probe reports
		// `session_restored_without_evidence_authority` (fail closed).
		const restoredLapse = restoredAttachment.binding.coordinator.currentEvidenceApplicabilityLapse()
		console.log(
			`VP02C2_A04_RESTORED_LAPSE ${JSON.stringify({
				lapse: restoredLapse,
				evidenceAuthorityRestoredInProcess: restoredLapse === null,
				classification: "READER_ADMISSION_LEVEL_RESTORATION",
			})}`,
		)
		// The CONSERVED HISTORICAL settlements are conserved exactly.
		expect(restoredCheckpoint.states[ARITHMETIC_ID]).toBe("verified")
		expect(restoredCheckpoint.states[PUBLIC_CONTRACT_ID]).toBe("verified")
		// The conserved settlement grants NO fresh verification in this lifecycle.
		const reexecutionAttempt = await requestVerification(sessionId, PUBLIC_CONTRACT_ID)
		console.log(
			`VP02C2_A04_REEVALUATION ${JSON.stringify({
				ok: reexecutionAttempt.ok,
				disposition: reexecutionAttempt.disposition,
				violation: reexecutionAttempt.violation,
				verification: verificationOf(reexecutionAttempt),
			})}`,
		)
		expect(verificationOf(reexecutionAttempt).verdict).not.toBe("verified")
	}, 900_000)
})
