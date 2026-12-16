/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04 (Q5) — FRESH-PROCESS RESTORATION PHASE.
 *
 * WHAT THIS FILE IS
 * -----------------
 * ONE production phase, executed TWICE by `scripts/vp03c4-restoration-journey.ts`
 * in TWO genuinely independent operating-system processes:
 *
 *   VP03C4_PHASE=produce   PROCESS A — ordinary production provisioning,
 *                          genuine executable verification through the session's
 *                          OWN `CommandJobManager`, durable state, clean exit.
 *
 *   VP03C4_PHASE=restore   PROCESS B — fresh runtime process, ordinary
 *                          production restoration of the SAME durable state,
 *                          current authority evaluation, completion decision.
 *
 * The producer terminates before the restorer starts. The only transferred
 * product authority is what the production persistence mechanism actually
 * stores: `HOME`/`CLINE_DIR` point into one shared disposable root, so the
 * production `resolveSessionDataDir()` resolves the SAME sessions directory in
 * both processes and the durable sidecar + the per-obligation durable
 * authorization records are the only channel between them.
 *
 * THE BOUNDARY THAT IS REAL (unchanged from the accepted Q4 harness)
 * -----------------------------------------------------------------
 *   VscodeSessionHost.create(options)                     <-- REAL create
 *     -> prepareStartSessionInput(input)                  <-- REAL seam
 *       -> resolveCompleteWorkspaceRootPopulation         <-- REAL
 *       -> resolveOperatorAuthorizedVerificationPack      <-- REAL
 *       -> resolveProductExecutableObligationsActivation  <-- REAL
 *       -> assertProductExecutableObligationsProvisioning <-- REAL
 *       -> attachTaskWorkLedgerForStartedSession          <-- REAL consumer
 *
 * SUBSTITUTED (declared, and conferring NO authority):
 *   - `ClineCore.create`               the SDK boundary (Q4's substitution)
 *   - `StateManager` / `getDistinctId` the Q4 substitutions
 *   - `HostProvider.workspace.getWorkspacePaths`
 *                                      the editor-infrastructure substitution:
 *                                      it answers the SAME incumbent host
 *                                      authority with the declared fixture
 *                                      operator's open folders.
 *   - `CommandJobManager.start`        monkey-patched on the REAL instance the
 *                                      host created, purely to COUNT execution
 *                                      starts at the actual calling-through
 *                                      execution-start boundary. It never
 *                                      supplies a verdict.
 *
 * NOTHING ELSE is replaced. No receipt is built here, no verdict is supplied and
 * no obligation is marked verified: every fact below is read back from the
 * composition.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for both the producer and the restorer.
 * Not a live installed-extension observation, not a packaged VSIX.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import type { ClineCoreStartInput } from "@cline/core"
import { describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

/* ------------------------------------------------------------------ *
 * THE SDK BOUNDARY (the Q4 substitution, reused unchanged)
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
 * THE DECLARED FIXTURE OPERATOR'S OPEN WORKSPACE FOLDERS — the same permitted
 * editor-infrastructure substitution the Q4 harness declares. It confers no
 * trust and no authorization; it answers `getWorkspacePaths` only.
 */
const hostWorkspace = vi.hoisted(() => ({
	paths: [] as string[],
	mode: "available" as "available" | "uninitialized" | "throwing" | "malformed",
}))

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => hostWorkspace.mode !== "uninitialized",
		get workspace() {
			if (hostWorkspace.mode === "throwing") {
				return {
					getWorkspacePaths: async () => {
						throw new Error("workspace-root discovery is unavailable")
					},
				}
			}
			if (hostWorkspace.mode === "malformed") {
				return { getWorkspacePaths: async () => ({}) }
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
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { composeTrustedVerificationCatalog } from "../task-work-ledger/trusted-verification-catalog"
import { VscodeSessionHost } from "../vscode-session-host"

/* ------------------------------------------------------------------ *
 * THE INDEPENDENT FIXTURE PROJECT (the VP-02-C2 / VP-03 / Q4 subject)
 * ------------------------------------------------------------------ */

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

const ARITHMETIC_ID = "arithmetic-behavior"
const PUBLIC_CONTRACT_ID = "public-api-contract"
const ORACLE_ARITHMETIC_PATH = "verification/arithmetic.test.ts"
const ORACLE_PUBLIC_CONTRACT_PATH = "verification/public-contract.test.ts"
const POLICY_ARITHMETIC_PATH = "verification/policy/arithmetic.policy.json"
const POLICY_PUBLIC_CONTRACT_PATH = "verification/policy/public-contract.policy.json"

/**
 * The candidate pack — DECLARATIVE host data, never read from the workspace.
 *
 * TWO INDEPENDENTLY FALSIFIABLE PREDICATES. Each carries a TWO-MEMBER policy
 * closure, so the oracle-substitution control (W2.4) and the policy-closure
 * control (W2.5) address DISTINCT closure members and cannot collapse into one
 * another.
 */
function fixturePack(): Record<string, unknown> {
	return {
		schemaVersion: 1,
		packId: "vp03c4-independent-project",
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
	}
}

/* ------------------------------------------------------------------ *
 * FIXTURE PLUMBING
 * ------------------------------------------------------------------ */

function digestOfFile(root: string, relative: string): string {
	return createHash("sha256")
		.update(fs.readFileSync(path.join(root, relative)))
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
	/** Compute the pinned digests from a PRISTINE copy of the subject bytes. */
	readonly digestRoot?: string
	/** Keep only this predicate of the pack (W2.2 contraction arm). */
	readonly onlyPredicate?: string
	/** Replace the pack's own execution deadline for one predicate (W2.3). */
	readonly deadlineOverrideMs?: { readonly predicateId: string; readonly deadlineMs: number }
}

/** One operator authorization entry: the pack plus its EXACT approved identities. */
function authorizationFor(workspace: string, pack: unknown, options: AuthorizationOptions = {}) {
	const digestRoot = options.digestRoot ?? workspace
	const catalog = catalogOf(pack)
	const predicates = catalog.entries
		.filter((entry) => options.onlyPredicate === undefined || entry.checkId === options.onlyPredicate)
		.map((entry) => ({
			id: entry.checkId,
			definitionDigest: predicateDefinitionDigest(entry),
			oracle: {
				relativePath: entry.oracleRelativePath,
				digest: digestOfFile(digestRoot, entry.oracleRelativePath),
			},
			verificationPolicyFiles: entry.verificationPolicyFiles.map((file) => ({
				relativePath: file,
				digest: digestOfFile(digestRoot, file),
			})),
		}))
	return { workspaceScope: workspace, pack, predicates }
}

/** Write the operator store OUTSIDE every workspace and select it. */
function writeAuthorizationStore(storeDir: string, authorizations: readonly unknown[]): string {
	fs.mkdirSync(storeDir, { recursive: true })
	const storePath = path.join(storeDir, "authorizations.json")
	fs.writeFileSync(
		storePath,
		`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations }, null, 2)}\n`,
	)
	process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV] = storePath
	return storePath
}

/* ------------------------------------------------------------------ *
 * THE PHASE CONTRACT (read from the environment the driver sets)
 * ------------------------------------------------------------------ */

type Mutation =
	| "none" //             W1.3  unchanged authorization
	| "authorization-removed" //   W2.1  the original authorization is gone
	| "mandatory-contracted" //    W2.2  a valid but SMALLER pack replaces it
	| "definition-substituted" //  W2.3  same predicate id, changed definition
	| "oracle-modified" //         W2.4  approved oracle bytes changed
	| "policy-modified" //         W2.5  a distinct required policy member changed

const PHASE = process.env.VP03C4_PHASE
const SHARED_ROOT = process.env.VP03C4_ROOT
const SESSION_ID = process.env.VP03C4_SESSION
const OBSERVATIONS_PATH = process.env.VP03C4_OBSERVATIONS
const MUTATION = (process.env.VP03C4_MUTATION ?? "none") as Mutation
const TRUST = process.env.VP03C4_TRUST !== "false"
const WORKSPACE_MODE = (process.env.VP03C4_WORKSPACE_MODE ?? "available") as
	| "available"
	| "uninitialized"
	| "throwing"
	| "malformed"

const SUBJECT = SHARED_ROOT === undefined ? "" : path.join(SHARED_ROOT, "subject")
const PRISTINE = SHARED_ROOT === undefined ? "" : path.join(SHARED_ROOT, "pristine")
const STORE_DIR = SHARED_ROOT === undefined ? "" : path.join(SHARED_ROOT, "operator-store")

/** The host instance the LAST production `VscodeSessionHost.create` returned. */
let productHost: VscodeSessionHost | undefined

/* ------------------------------------------------------------------ *
 * THE PRODUCTION STARTUP / RESTORATION SEAM (identical in both processes)
 * ------------------------------------------------------------------ */

async function installProductSeam(trust: boolean): Promise<StartSeam> {
	clineCore.state.prepare = undefined
	productHost = await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
		resolveWorkspaceTrust: () => trust,
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("VscodeSessionHost.create did not install the start-input seam")
	const bootstrap = await prepare()
	return bootstrap.applyToStartSessionInput as StartSeam
}

/**
 * One ordinary product activation on its own session identity.
 *
 * In the RESTORER this call is the ordinary production restore: the durable
 * sidecar and the per-obligation durable authorization records already exist, so
 * `openTaskWorkLedgerBinding` restores instead of initializing.
 */
async function activate(seam: StartSeam, sessionId: string, cwd: string): Promise<ClineCoreStartInput> {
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

/* ------------------------------------------------------------------ *
 * READ-ONLY OBSERVATION HELPERS (nothing here writes authority)
 * ------------------------------------------------------------------ */

function committedExecutableObligations(sessionId: string): string[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return []
	return binding.coordinator
		.model()
		.items.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => item.itemId)
		.sort()
}

function itemStates(sessionId: string): Record<string, string | undefined> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return {}
	const states: Record<string, string | undefined> = {}
	for (const item of binding.coordinator.model().items ?? []) states[String(item.itemId)] = item.state
	return states
}

function receiptIdentities(sessionId: string): Record<string, string[]> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return {}
	const out: Record<string, string[]> = {}
	const model = binding.coordinator.model() as unknown as { items?: Array<Record<string, unknown>> }
	for (const item of model.items ?? []) {
		const receipts = item.receipts
		const ids = Array.isArray(receipts)
			? (receipts as Array<Record<string, unknown>>).map((receipt) => String(receipt.receiptId))
			: []
		if (ids.length > 0) out[String(item.itemId)] = ids
	}
	return out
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

async function requestVerification(sessionId: string, itemId: string): Promise<Record<string, unknown>> {
	const { call } = ledgerOf(sessionId)
	const revision = (await call({ operation: "inspect" })).revision
	return call({ operation: "request_verification", itemId, expectedRevision: revision })
}

/* ------------------------------------------------------------------ *
 * THE EXECUTION-START BOUNDARY
 *
 * The ACT requires every zero-execution claim to be measured at an actual
 * calling-through execution-start boundary. The boundary the composition really
 * uses is the REAL `CommandJobManager` instance the host constructed and the
 * attach seam installed as `qualificationExecutor`. This wraps THAT instance's
 * own `start` — it observes the call and delegates unchanged. It supplies no
 * verdict, no receipt and no authority.
 * ------------------------------------------------------------------ */

interface ExecutionCounter {
	readonly starts: string[]
}

function instrumentExecutionStart(): ExecutionCounter {
	const counter: ExecutionCounter = { starts: [] }
	if (productHost === undefined) return counter
	const manager = productHost.getCommandJobManager()
	// biome-ignore lint/suspicious/noExplicitAny: observing the real instance's own method
	const target = manager as any
	const original = target.start
	target.start = async (...args: unknown[]) => {
		const first = (args[0] ?? {}) as { command?: unknown; jobId?: unknown; id?: unknown }
		counter.starts.push(String(first.command ?? first.jobId ?? first.id ?? "unnamed"))
		return original.apply(target, args)
	}
	return counter
}

/* ------------------------------------------------------------------ *
 * THE OPERATOR-SIDE AUTHORIZATION FIXTURE (the driver's disposable store)
 *
 * Only the OPERATOR side of the fixture writes this. The agent-facing product
 * surface is never used to manufacture operator approval.
 * ------------------------------------------------------------------ */

function applyMutation(): Record<string, unknown> {
	process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV] = path.join(STORE_DIR, "authorizations.json")
	switch (MUTATION) {
		case "none": {
			writeAuthorizationStore(STORE_DIR, [authorizationFor(SUBJECT, fixturePack())])
			return { mutation: MUTATION, authorizations: 1 }
		}
		case "authorization-removed": {
			writeAuthorizationStore(STORE_DIR, [])
			return { mutation: MUTATION, authorizations: 0 }
		}
		case "mandatory-contracted": {
			// A VALID pack — for its own smaller population. It is not equivalent to
			// the original session's committed two-predicate obligation set.
			writeAuthorizationStore(STORE_DIR, [authorizationFor(SUBJECT, fixturePack(), { onlyPredicate: ARITHMETIC_ID })])
			return { mutation: MUTATION, authorizations: 1, predicates: [ARITHMETIC_ID] }
		}
		case "definition-substituted": {
			// Same predicate IDENTITY, one MATERIAL field changed: the execution
			// deadline. The resulting definition digest is genuinely different.
			const changed = fixturePack()
			type MutablePredicate = { id?: unknown; execution?: { executionDeadlineMs?: number } }
			const predicates = changed.predicates as MutablePredicate[]
			for (const predicate of predicates) {
				if (predicate.id === ARITHMETIC_ID && predicate.execution !== undefined) {
					predicate.execution.executionDeadlineMs = 45_000
				}
			}
			const original = catalogOf(fixturePack()).entries.find((entry) => entry.checkId === ARITHMETIC_ID)
			const substitute = catalogOf(changed).entries.find((entry) => entry.checkId === ARITHMETIC_ID)
			writeAuthorizationStore(STORE_DIR, [authorizationFor(SUBJECT, changed)])
			return {
				mutation: MUTATION,
				authorizations: 1,
				originalDefinitionDigest: original === undefined ? null : predicateDefinitionDigest(original),
				substitutedDefinitionDigest: substitute === undefined ? null : predicateDefinitionDigest(substitute),
			}
		}
		case "oracle-modified": {
			// The operator approval is UNCHANGED and still pins the originally
			// approved oracle bytes; the working bytes are changed underneath it.
			const store = writeAuthorizationStore(STORE_DIR, [authorizationFor(SUBJECT, fixturePack(), { digestRoot: PRISTINE })])
			fs.writeFileSync(path.join(SUBJECT, ORACLE_ARITHMETIC_PATH), `${ORACLE_ARITHMETIC.replace("toBe(12)", "toBe(13)")}\n`)
			return {
				mutation: MUTATION,
				store,
				approvedOracleDigest: digestOfFile(PRISTINE, ORACLE_ARITHMETIC_PATH),
				currentOracleDigest: digestOfFile(SUBJECT, ORACLE_ARITHMETIC_PATH),
			}
		}
		case "policy-modified": {
			// A DISTINCT required closure member from the oracle.
			const store = writeAuthorizationStore(STORE_DIR, [authorizationFor(SUBJECT, fixturePack(), { digestRoot: PRISTINE })])
			fs.writeFileSync(path.join(SUBJECT, POLICY_ARITHMETIC_PATH), `{"policy":"arithmetic","version":2}\n`)
			return {
				mutation: MUTATION,
				store,
				approvedPolicyDigest: digestOfFile(PRISTINE, POLICY_ARITHMETIC_PATH),
				currentPolicyDigest: digestOfFile(SUBJECT, POLICY_ARITHMETIC_PATH),
			}
		}
		default: {
			throw new Error(`unknown VP03C4 mutation '${String(MUTATION)}'`)
		}
	}
}

/* ------------------------------------------------------------------ *
 * DURABLE ARTIFACT IDENTITY (observed, never fabricated)
 * ------------------------------------------------------------------ */

function findDurableSnapshot(sessionId: string): { path: string; sha256: string } | null {
	const home = process.env.HOME
	if (home === undefined) return null
	const wanted = `${sessionId}.work-ledger.json`
	const stack = [home]
	while (stack.length > 0) {
		const current = stack.pop()
		if (current === undefined) break
		let entries: fs.Dirent[]
		try {
			entries = fs.readdirSync(current, { withFileTypes: true })
		} catch {
			continue
		}
		for (const entry of entries) {
			const full = path.join(current, entry.name)
			if (entry.isDirectory()) {
				stack.push(full)
				continue
			}
			if (entry.name !== wanted) continue
			const bytes = fs.readFileSync(full)
			return { path: full, sha256: createHash("sha256").update(bytes).digest("hex") }
		}
	}
	return null
}

function sourceHead(): string {
	try {
		return execFileSync("git", ["rev-parse", "HEAD"], {
			cwd: path.resolve(__dirname, "../../../../.."),
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim()
	} catch {
		return "unknown"
	}
}

function writeObservations(payload: Record<string, unknown>): void {
	if (OBSERVATIONS_PATH === undefined) return
	fs.mkdirSync(path.dirname(OBSERVATIONS_PATH), { recursive: true })
	fs.writeFileSync(OBSERVATIONS_PATH, `${JSON.stringify(payload, null, 2)}\n`)
}

/* ------------------------------------------------------------------ *
 * THE PHASE
 * ------------------------------------------------------------------ */

const PHASE_PRESENT = PHASE === "produce" || PHASE === "restore"

describe.skipIf(!PHASE_PRESENT)("VP-03-C1-CONT04 — fresh-process restoration phase", () => {
	it(`runs the '${String(PHASE)}' phase for mutation '${MUTATION}'`, async () => {
		const observations: Record<string, unknown> = {
			phase: PHASE,
			mutation: MUTATION,
			pid: process.pid,
			sourceHead: sourceHead(),
			sessionId: SESSION_ID ?? null,
			workspaceRoot: SUBJECT,
			trust: TRUST,
			workspaceMode: WORKSPACE_MODE,
			failure: null,
		}
		let counter: ExecutionCounter = { starts: [] }

		try {
			if (SHARED_ROOT === undefined) throw new Error("VP03C4_ROOT is required")
			if (SESSION_ID === undefined) throw new Error("VP03C4_SESSION is required")
			if (!fs.existsSync(SUBJECT)) throw new Error(`the fixture subject is missing at ${SUBJECT}`)

			/* ---- the operator-side fixture (disposable store) ---- */
			observations.operatorStore = applyMutation()

			/* ---- the declared host workspace population ---- */
			hostWorkspace.paths = [SUBJECT]
			hostWorkspace.mode = WORKSPACE_MODE
			process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${ARITHMETIC_ID},${PUBLIC_CONTRACT_ID}`

			/* ---- ORDINARY PRODUCTION STARTUP / RESTORATION ---- */
			const seam = await installProductSeam(TRUST)
			counter = instrumentExecutionStart()
			await activate(seam, SESSION_ID, SUBJECT)

			/* ---- what the composition ACTUALLY established ---- */
			const binding = getTaskWorkLedgerBinding(SESSION_ID)
			observations.bindingAttached = binding !== undefined
			observations.restored = binding?.restored ?? null
			observations.mandatoryExecutable = committedExecutableObligations(SESSION_ID)
			observations.itemStates = itemStates(SESSION_ID)
			observations.historicalReceipts = receiptIdentities(SESSION_ID)
			observations.qualificationRequirement = binding?.coordinator.model().qualificationRequirement ?? null

			if (PHASE === "produce" && binding !== undefined) {
				/* ---- GENUINE EXECUTABLE VERIFICATION through the real tool ---- */
				const results: Record<string, unknown> = {}
				for (const itemId of observations.mandatoryExecutable as string[]) {
					results[itemId] = await requestVerification(SESSION_ID, itemId)
				}
				observations.producerVerification = results
				observations.producerReceipts = receiptIdentities(SESSION_ID)
				observations.producerItemStates = itemStates(SESSION_ID)
				// The semantic ROOT is deliberately left outstanding: an ACTIVE task
				// awaiting completion is a different lifecycle from a completed one.
				observations.producerCompletionGate = await taskWorkLedgerCompletionGate(SESSION_ID)
			}

			if (PHASE === "restore") {
				/* ---- CURRENT evidence authority BEFORE any new execution ---- */
				observations.restoredItemStates = itemStates(SESSION_ID)
				observations.restoredReceipts = receiptIdentities(SESSION_ID)
				if (binding !== undefined) {
					const outcome = await binding.coordinator.evaluateCompletion()
					observations.completionOutcomeKind = outcome.kind
					observations.completionEffectKind = outcome.kind === "committed" ? outcome.effect.kind : null
					observations.qualifiedCompletionAuthorized =
						outcome.kind === "committed" && outcome.effect.kind === "authorize_parent_completion"
					const projection = binding.projection()
					observations.mandatoryOutstanding = [...projection.mandatoryOutstanding].map(String)
					observations.verifiedCount = projection.verifiedCount
				}
				observations.completionGate = await taskWorkLedgerCompletionGate(SESSION_ID)

				/* ---- the ACTUAL verification request boundary ---- */
				const mandatoryAfterRestore = observations.mandatoryExecutable as string[]
				observations.restoreRequestPopulation = mandatoryAfterRestore.length
				if (mandatoryAfterRestore.length > 0) {
					const before = counter.starts.length
					try {
						observations.restoreVerificationRequest = await requestVerification(SESSION_ID, mandatoryAfterRestore[0])
					} catch (error) {
						observations.restoreVerificationRequest = {
							threw: error instanceof Error ? error.message : String(error),
						}
					}
					observations.executionStartsDuringRequest = counter.starts.length - before
					observations.restoreItemStatesAfterRequest = itemStates(SESSION_ID)
					observations.restoreReceiptsAfterRequest = receiptIdentities(SESSION_ID)
					observations.completionGateAfterRequest = await taskWorkLedgerCompletionGate(SESSION_ID)
				} else {
					observations.executionStartsDuringRequest = 0
				}
			}
		} catch (error) {
			observations.failure = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
		} finally {
			observations.executionStarts = counter.starts
			observations.executionStartCount = counter.starts.length
			observations.durableSnapshot = findDurableSnapshot(SESSION_ID ?? "")
			if (SESSION_ID !== undefined) {
				try {
					disposeTaskWorkLedgerBinding(SESSION_ID)
				} catch {
					// A phase that failed closed must not mask the observation.
				}
			}
			writeObservations(observations)
		}

		// The phase's own contract: it captured its observation. The DRIVER owns
		// the assertions, because the producer and the restorer are different
		// processes with different expectations.
		expect(observations.phase).toBe(PHASE)
	})
})
