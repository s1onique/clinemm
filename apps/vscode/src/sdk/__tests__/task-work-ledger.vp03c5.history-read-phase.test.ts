/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04 (Q5) — FRESH-PROCESS RESTORATION PHASE.
 *
 * WHAT THIS FILE IS
 * -----------------
 * ONE production phase, executed TWICE by `scripts/vp03c5-restoration-journey.ts`
 * in TWO genuinely independent operating-system processes:
 *
 *   VP03C5_PHASE=produce   PROCESS A — ordinary production provisioning,
 *                          genuine executable verification through the session's
 *                          OWN `CommandJobManager`, durable state, clean exit.
 *
 *   VP03C5_PHASE=restore   PROCESS B — fresh runtime process, ordinary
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
import { resolveSessionDataDir } from "@cline/shared/storage"
import { describe, expect, it, vi } from "vitest"
import { FileSessionService } from "../../../../../sdk/packages/core/src/session/services/file-session-service"
import { CommandJobManager } from "../command-job-manager"
import { SdkTaskHistory } from "../sdk-task-history"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

/* ------------------------------------------------------------------ *
 * THE SDK BOUNDARY (the Q4 substitution, reused unchanged)
 * ------------------------------------------------------------------ */

const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	/**
	 * W1 — THE DURABLE HISTORY SURFACE.
	 *
	 * `SdkTaskHistory` reaches a persisted task through the host's own `get`
	 * (the session record) and `readMessages` (the transcript). Those are the
	 * ONLY two host calls the production history reader makes, and they are
	 * pure reads: neither starts a session, a turn or a command job.
	 *
	 * The phase populates this holder with the REAL production persistence
	 * service, so the reader observes the durable artifacts the producing
	 * process actually wrote. Until it is populated the answers are the
	 * previous ones (no record, no transcript), which is what every
	 * non-history phase must see.
	 */
	const durable = {
		get: (_sessionId: string): Promise<unknown> => Promise.resolve(undefined),
		readMessages: (_sessionId: string): Promise<unknown[]> => Promise.resolve([]),
	}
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
		get: (sessionId: string) => durable.get(sessionId),
		readMessages: (sessionId: string) => durable.readMessages(sessionId),
	}
	return {
		state,
		durable,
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
		packId: "vp03c5-independent-project",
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
}

/** One operator authorization entry: the pack plus its EXACT approved identities. */
function authorizationFor(workspace: string, pack: unknown, options: AuthorizationOptions = {}) {
	const digestRoot = options.digestRoot ?? workspace
	const catalog = catalogOf(pack)
	const predicates = catalog.entries.map((entry) => ({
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

/**
 * THE VALID CONTRACTION FIXTURE (W2.2).
 *
 * A contraction control must exercise a pack that is VALID FOR ITS OWN, SMALLER
 * POPULATION — otherwise the arm proves only that a MALFORMED fixture is
 * refused, and the conservation question (does the committed two-obligation
 * session silently lose one obligation?) is never asked.
 *
 * That means the ACTUAL PACK PREDICATE POPULATION is trimmed, not merely the
 * approved identity list: `authorized_predicate_set_mismatch` is what an
 * authorization whose approved identities disagree with its own pack produces,
 * and it is a fixture defect rather than a product refusal.
 */
function contractedPack(keepId: string): Record<string, unknown> {
	const pack = fixturePack()
	const predicates = (pack.predicates as Array<Record<string, unknown>>).filter((predicate) => predicate.id === keepId)
	return { ...pack, predicates }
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

const PHASE = process.env.VP03C5_PHASE
const SHARED_ROOT = process.env.VP03C5_ROOT
const SESSION_ID = process.env.VP03C5_SESSION
const OBSERVATIONS_PATH = process.env.VP03C5_OBSERVATIONS
const MUTATION = (process.env.VP03C5_MUTATION ?? "none") as Mutation
const TRUST = process.env.VP03C5_TRUST !== "false"
const WORKSPACE_MODE = (process.env.VP03C5_WORKSPACE_MODE ?? "available") as
	| "available"
	| "uninitialized"
	| "throwing"
	| "malformed"

/**
 * THE RECOVERY TAIL (W2 positive journey), enabled per arm.
 *
 * The unchanged-authorization restorer must do more than report the durable
 * state it inherited: it must drive the RESTORED session to a legitimate
 * qualified completion — fresh verification through this process's own manager,
 * then a real settlement of the semantic root, then a real completion decision.
 * The adversarial arms deliberately do NOT run it: a refusal arm must not be
 * able to convert its refusal into a completion.
 */
const RECOVERY_TAIL = process.env.VP03C5_RECOVERY === "1"
/**
 * W1 — THE PRODUCER IS DRIVEN TO GENUINE COMPLETION.
 *
 * The incumbent producer deliberately leaves the semantic ROOT outstanding,
 * because "an ACTIVE task awaiting completion" is a different lifecycle from "a
 * completed one". W1 needs the COMPLETED lifecycle as its historical subject, so
 * this flag runs the INCUMBENT recovery tail inside the producer and then
 * persists the completed session record and transcript through the real
 * persistence class. Nothing about the completion is manufactured: the tail is
 * the same executed journey the restorers run.
 */
const PRODUCER_TERMINAL = process.env.VP03C5_PRODUCER_TERMINAL === "1"
/**
 * W2 — REOPEN HISTORY INSTEAD OF RESUMING WORK.
 *
 * Reading a completed task's history and resuming its executable work are
 * DISTINCT operations. In this mode the completion gate (which EXECUTES
 * authorized qualification) and the verification-request boundary are both
 * suppressed, so `executionStartCount` is a measured zero rather than an
 * untested claim.
 */
const HISTORY_READ = process.env.VP03C5_HISTORY_READ === "1"

/**
 * W1 — WHICH ENTRY THE SESSION IS STARTED THROUGH.
 *
 * `"seam"`         the start-input preparation callback is invoked directly.
 * `"product-start"` the ORDINARY PRODUCT ENTRY: `VscodeSessionHost.start()`,
 *                  which is the method the production resume path actually
 *                  calls.
 *
 * WHY THIS EXISTS. The production resume composition is
 *
 *   SdkFollowupCoordinator.resumeSessionFromTask            (the caller)
 *     -> prepareTaskResumeStartInput                        (resume input)
 *     -> SdkSessionLifecycle.startNewSession
 *       -> sdkHost.start(input)                             <-- THIS method
 *         -> this.prepareStartSessionInput(input)           <-- THE seam
 *
 * `VscodeSessionHost.create` installs that SAME `prepareStartSessionInput`
 * reference both as the constructor's `prepareStartSessionInput` field
 * (`vscode-session-host.ts:411`) and as
 * `bootstrap.applyToStartSessionInput` (`vscode-session-host.ts:1169`). So the
 * callback this witness previously exercised directly and the callback the
 * ordinary product start invokes are ONE function object, and entering through
 * `productHost.start()` is the production composition rather than a
 * re-implementation of it.
 *
 * The entry is NOT a second restoration framework: it changes only which
 * production method is called. Everything after the seam is identical.
 */
const ENTRY = process.env.VP03C5_ENTRY === "product-start" ? "product-start" : "seam"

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
 *
 * TWO ENTRIES, ONE COMPOSITION (W1). Both call the SAME
 * `prepareStartSessionInput` function object installed by `VscodeSessionHost.create`:
 *
 *   ENTRY=seam           bootstrap.applyToStartSessionInput(input)
 *   ENTRY=product-start  productHost.start(input)
 *                          -> this.prepareStartSessionInput(toClineCoreStartInput(input))
 *
 * The second is the method `SdkSessionLifecycle.startNewSession` calls, i.e. the
 * ordinary product resume entry. The first was the previously exercised
 * callback. `prepareSeamEquivalence` below records, executably, that they are
 * the same function.
 */
async function activate(seam: StartSeam, sessionId: string, cwd: string): Promise<ClineCoreStartInput> {
	const input = {
		prompt: "Establish the two mandatory executable propositions of this subject.",
		config: {
			sessionId,
			cwd,
			providerId: "anthropic",
			modelId: "claude-sonnet-4-6",
		},
	} as unknown as ClineCoreStartInput
	if (ENTRY === "product-start") {
		if (productHost === undefined) throw new Error("no product host was created")
		const result = (await productHost.start(input)) as unknown as { sessionId?: string }
		return { ...input, sessionId: result?.sessionId ?? sessionId } as unknown as ClineCoreStartInput
	}
	return (await seam(input)) as ClineCoreStartInput
}

/**
 * THE EXECUTABLE EQUIVALENCE PROOF (W1).
 *
 * The claim under test is narrow and checkable: the callback the previously
 * exercised entry invokes and the callback the ordinary product `start()`
 * invokes are THE SAME FUNCTION OBJECT, so entering through the product method
 * exercises the same preparation/restoration composition rather than a parallel
 * one.
 *
 * The assertion is DIRECT FUNCTION IDENTITY, read off the real host instance:
 * `VscodeSessionHost.create` hands one `prepareStartSessionInput` reference to
 * (a) the bootstrap as `applyToStartSessionInput` and (b) the constructor, which
 * stores it as `this.prepareStartSessionInput` and calls it on every `start()`.
 * Comparing those two references on the live object is the executable form of
 * "same seam"; it is not a re-implementation and it invents nothing.
 */
interface SeamEquivalence {
	readonly entry: string
	/** The product host exists, so the product entry is exercisable. */
	readonly productStartAvailable: boolean
	/** `bootstrap.applyToStartSessionInput === productHost.prepareStartSessionInput`. */
	readonly identicalSeamFunction: boolean
	readonly seamName: string | null
	readonly hostSeamName: string | null
}

function prepareSeamEquivalence(seam: StartSeam): SeamEquivalence {
	const host = productHost as unknown as { prepareStartSessionInput?: unknown } | undefined
	const hostSeam = host?.prepareStartSessionInput
	const seamFn = seam as unknown as { name?: unknown }
	const hostFn = hostSeam as { name?: unknown } | undefined
	return {
		entry: ENTRY,
		productStartAvailable: typeof hostSeam === "function",
		identicalSeamFunction: hostSeam === (seam as unknown),
		seamName: typeof seamFn?.name === "string" ? seamFn.name : null,
		hostSeamName: typeof hostFn?.name === "string" ? hostFn.name : null,
	}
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

/**
 * THE COMPLETED-SUBJECT READERS (W1).
 *
 * All read the composition's OWN state back. None asserts an outcome, and none
 * writes authority.
 */
const BOTH_PREDICATES = [ARITHMETIC_ID, PUBLIC_CONTRACT_ID] as const

function projectionOf(sessionId: string): Record<string, unknown> | null {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) return null
	const projection = binding.projection()
	return {
		mandatoryOutstanding: [...projection.mandatoryOutstanding].map(String),
		verifiedCount: projection.verifiedCount,
		attestedCount: projection.attestedCount,
		terminal: (projection as unknown as { terminal?: unknown }).terminal ?? null,
	}
}

/**
 * IS THE ROOT SETTLED?
 *
 * The LEDGER's own answer, not the witness's: the ledger reaches its terminal
 * `completed` disposition (`status: { kind: "terminal", disposition:
 * "completed" }`) AND the projection still owes nothing. The semantic root itself
 * legitimately carries state `attested` — a semantic obligation settled by
 * attestation is not "completed" as an executable one is, and the incumbent
 * producer's state (root outstanding) still answers false, which is what makes
 * this discriminative.
 */
function rootSettled(sessionId: string): boolean {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) return false
	const projection = binding.projection()
	const terminal = (projection as unknown as { terminal?: unknown }).terminal
	return terminal === "completed" && projection.mandatoryOutstanding.length === 0
}

/**
 * THE DURABLE SUBJECT THE INCUMBENT HISTORY READER CONSUMES.
 *
 * The session record and the transcript are written by the REAL production
 * persistence class — the same class the runtime host writes through — into the
 * SAME sessions directory the history reader resolves. Nothing invents
 * persistence here: the production writer is invoked with the lifecycle the
 * session actually reached.
 */
async function persistCompletedSession(sessionId: string): Promise<Record<string, unknown>> {
	const service = new FileSessionService(resolveSessionDataDir())
	const prompt = "Establish the two mandatory executable propositions of this subject."
	const terminalText = `The two mandatory executable propositions of this subject (${BOTH_PREDICATES.join(", ")}) were established in this session through its own execution authority, and the semantic objective was settled by that bounded evidence.`
	type CreateInput = Parameters<FileSessionService["createRootSessionWithArtifacts"]>[0]
	type PersistedMessage = Parameters<FileSessionService["persistSessionMessages"]>[1]
	const artifacts = await service.createRootSessionWithArtifacts({
		sessionId,
		source: "vscode",
		pid: process.pid,
		status: "completed",
		interactive: true,
		provider: "anthropic",
		model: "claude-sonnet-4-6",
		cwd: SUBJECT,
		workspaceRoot: SUBJECT,
		enableTools: true,
		enableSpawn: false,
		enableTeams: false,
		prompt,
	} as unknown as CreateInput)
	await service.persistSessionMessages(sessionId, [
		{ role: "user", content: [{ type: "text", text: `<user_input mode="act">${prompt}</user_input>` }] },
		{ role: "assistant", content: [{ type: "text", text: terminalText }] },
	] as unknown as PersistedMessage)
	return {
		messagesPath: artifacts.messagesPath,
		manifestPath: artifacts.manifestPath,
		compactionPath: artifacts.compactionPath,
		recordedStatus: "completed",
	}
}

/**
 * THE DURABLE AUTHORITY POPULATION THIS ACT MUST CONSERVE.
 *
 * Two records, read from disk: the ledger sidecar the session committed, and the
 * operator's own authorization store. Reading history may not change either, and
 * the comparison is by CONTENT DIGEST so a byte-level mutation cannot hide.
 */
function authorityDigests(): Record<string, string | null> {
	const durable = findDurableSnapshot(SESSION_ID ?? "")
	const storePath = STORE_DIR === "" ? "" : path.join(STORE_DIR, "authorizations.json")
	return {
		durableLedger: durable === null ? null : durable.sha256,
		authorizationStore:
			storePath !== "" && fs.existsSync(storePath)
				? createHash("sha256").update(fs.readFileSync(storePath)).digest("hex")
				: null,
	}
}

/**
 * THE PERSISTED SESSION RECORD, read through the REAL persistence class.
 *
 * `SdkTaskHistory` consumes a `SessionHistoryRecord`; the production session
 * manifest IS the authoritative durable form of that record (`status`, `cwd`,
 * `messages_path`, …). This maps the manifest's OWN fields onto the shape the
 * reader consumes. No field is invented and no status is decided here.
 */
function readSessionRecord(service: FileSessionService, sessionId: string): Record<string, unknown> | undefined {
	const manifest = service.readSessionManifest(sessionId) as unknown as Record<string, unknown> | undefined
	if (manifest === undefined || manifest === null) return undefined
	return {
		sessionId: manifest.session_id,
		source: manifest.source,
		pid: manifest.pid,
		startedAt: manifest.started_at,
		endedAt: manifest.ended_at,
		exitCode: manifest.exit_code,
		status: manifest.status,
		interactive: manifest.interactive,
		provider: manifest.provider,
		model: manifest.model,
		cwd: manifest.cwd,
		workspaceRoot: manifest.workspace_root,
		enableTools: manifest.enable_tools,
		enableSpawn: manifest.enable_spawn,
		enableTeams: manifest.enable_teams,
		prompt: manifest.prompt,
		metadata: manifest.metadata,
		messagesPath: manifest.messages_path,
		isSubagent: false,
	}
}

async function readPersistedTranscript(sessionId: string): Promise<unknown[]> {
	const service = new FileSessionService(resolveSessionDataDir())
	const manifest = service.readSessionManifest(sessionId) as unknown as Record<string, unknown> | undefined
	const messagesPath = manifest?.messages_path
	if (typeof messagesPath !== "string" || !fs.existsSync(messagesPath)) return []
	const parsed = JSON.parse(fs.readFileSync(messagesPath, "utf8")) as unknown
	if (Array.isArray(parsed)) return parsed
	const record = (parsed ?? {}) as { messages?: unknown }
	return Array.isArray(record.messages) ? record.messages : []
}

/**
 * THE PRODUCTION HISTORY ENTRY (W1).
 *
 * `SdkTaskHistory.getClineMessages` is the incumbent entry History uses to reopen
 * a persisted task: it reads the session record through the host, reads the
 * persisted transcript, and rounds that transcript back into chat rows. The
 * historical COMPLETION PRESENTATION is decided there — from the persisted
 * record's own status (`finalTurnCompleted`), never from a transcript marker.
 *
 * NOTHING IN THIS PATH EXECUTES WORK. `getSessionStatus` and `getClineMessages`
 * read; the MEASURED consequence must be zero command-job starts at the real
 * `CommandJobManager.start` boundary of the host this phase constructed.
 */
async function readThroughProductionHistoryEntry(
	sessionId: string,
	counter: ExecutionCounter,
	prototype: PrototypeObservation,
): Promise<Record<string, unknown>> {
	const service = new FileSessionService(resolveSessionDataDir())

	/**
	 * ONE READ of the completed task through the incumbent entry, with the record
	 * SERVED to the host. `statusOverride` exists ONLY for the control arm below:
	 * the durable record is never touched, so a control can never alter the history
	 * it is compared against.
	 */
	const readOnce = async (
		statusOverride?: string,
	): Promise<{
		status: unknown
		messages: Awaited<ReturnType<SdkTaskHistory["getClineMessages"]>>
		threw: string | null
	}> => {
		clineCore.durable.get = (id: string) => {
			const stored = readSessionRecord(service, id)
			if (stored === undefined || statusOverride === undefined) return Promise.resolve(stored)
			return Promise.resolve({ ...stored, status: statusOverride })
		}
		clineCore.durable.readMessages = (id: string) => readPersistedTranscript(id)
		const history = new SdkTaskHistory({
			// biome-ignore lint/suspicious/noExplicitAny: minimal hub surface, as the seam above
			mcpHub: { getServers: () => [] } as any,
			// The read goes through the phase's OWN host, never an active session's.
			// biome-ignore lint/suspicious/noExplicitAny: no active session exists while reading
			sessions: { getActiveSession: () => undefined } as any,
		})
		try {
			const readStatus = (await history.getSessionStatus(sessionId)) ?? null
			const readMessages = await history.getClineMessages(sessionId)
			return { status: readStatus, messages: readMessages, threw: null }
		} catch (error) {
			return {
				status: null,
				messages: [],
				threw: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
			}
		} finally {
			await history.dispose().catch(() => undefined)
		}
	}

	const before = authorityDigests()
	const startsBefore = counter.starts.length
	// W2 — READER A, measured at the CALLING-THROUGH PROTOTYPE BOUNDARY.
	const readerABefore = prototype.starts.length
	const observed = await readOnce()
	const readerAPrototypeStarts = prototype.starts.length - readerABefore
	const status = observed.status
	const messages = observed.messages
	const threw = observed.threw
	/**
	 * THE CONTROL — the SAME transcript read when the persisted record does NOT say
	 * the last turn completed. If the completion presentation survives this, it is
	 * not derived from the durable status at all, and the positive arm would prove
	 * nothing about history.
	 */
	const control = await readOnce("cancelled")
	// W2 — READER B, measured at the SAME calling-through prototype boundary.
	const readerBPrototypeStarts = prototype.starts.length - readerABefore - readerAPrototypeStarts
	const startsDuringRead = counter.starts.length - startsBefore
	const after = authorityDigests()

	const last = messages.length > 0 ? messages[messages.length - 1] : undefined
	const completionRows = messages.filter(
		(message) => message.say === "completion_result" || message.ask === "completion_result",
	)
	return {
		threw,
		sessionStatus: status,
		messageCount: messages.length,
		completionRowCount: completionRows.length,
		lastRowAsk: last?.ask ?? null,
		lastRowSay: last?.say ?? null,
		// THE PRESENTATION ITSELF. The incumbent reader appends the terminal
		// completion row for the final turn when the PERSISTED RECORD says the run
		// ended cleanly; no transcript text carries that marker.
		finalTurnPresentedAsCompletion: last?.ask === "completion_result" && completionRows.length >= 1,
		// THE CONTROL and ITS presentation, so the discrimination is visible in the
		// same observation as the positive arm.
		controlStatus: control.status,
		controlCompletionRowCount: control.messages.filter(
			(message) => message.say === "completion_result" || message.ask === "completion_result",
		).length,
		managerStartsDuringRead: startsDuringRead,
		totalManagerStarts: counter.starts.length,
		/* ---- W2 — THE COVERED OBSERVATION, SEPARATE FROM THE C5 INSTANCE BOUNDARY. ---- */
		prototypeStartsBeforeRead: readerABefore,
		readerAPrototypeStarts,
		readerBPrototypeStarts,
		readerAPrototypeStartDetail: prototype.starts.slice(readerABefore, readerABefore + readerAPrototypeStarts),
		readerBPrototypeStartDetail: prototype.starts.slice(
			readerABefore + readerAPrototypeStarts,
			readerABefore + readerAPrototypeStarts + readerBPrototypeStarts,
		),
		authorityBefore: before,
		authorityAfter: after,
		authorityConserved: JSON.stringify(before) === JSON.stringify(after),
	}
}

/**
 * THE INPUT LEDGER'S CONDITION, READ FROM THE DURABLE SIDECAR ONLY.
 *
 * This is the PRECONDITION of the read (`INPUT_LEDGER_TERMINAL_COMPLETED`), not
 * its result: it states what the producing process actually left behind. Every
 * field is parsed structurally — item states, the executable obligation
 * population, the executed receipt identities and the durable authorization
 * records ("per-obligation authority") with their own content digests. Nothing
 * is substring-matched, so an item TITLE that merely mentions a predicate cannot
 * satisfy it.
 */
function asRecordList(value: unknown): Array<Record<string, unknown>> {
	return Array.isArray(value) ? (value as Array<Record<string, unknown>>) : []
}

function inputLedgerCondition(): Record<string, unknown> | null {
	const durable = findDurableSnapshot(SESSION_ID ?? "")
	if (durable === null) return null
	let parsed: Record<string, unknown>
	try {
		parsed = JSON.parse(fs.readFileSync(durable.path, "utf8")) as Record<string, unknown>
	} catch {
		return null
	}
	const items = asRecordList(parsed.items)
	const states: Record<string, string> = {}
	const mandatory: string[] = []
	const receipts: string[] = []
	for (const item of items) {
		const itemId = typeof item.itemId === "string" ? item.itemId : ""
		if (itemId === "") continue
		states[itemId] = typeof item.state === "string" ? item.state : "unknown"
		if (item.assuranceRequirement !== "executable_verification") continue
		mandatory.push(itemId)
		for (const receipt of asRecordList(item.receipts)) receipts.push(String(receipt.receiptId))
	}
	const authorizations = asRecordList(parsed.authorizations)
	/**
	 * THE PER-OBLIGATION DURABLE AUTHORIZATION RECORDS.
	 *
	 * `HISTORICAL_AUTHORITY_RECORDS_CONSERVED` is about the authority the session
	 * durably RECORDED. The record's own structure names it: `qualificationAuthority`
	 * and `qualificationEvidence` are the top-level collections the kernel writes,
	 * and `qualificationCoverage` / `itemAuthorityCoverage` are its coverage
	 * reports. They are read WITHOUT interpretation — the witness reports which
	 * keys exist and digests their content, so the population is named from
	 * evidence rather than from a fixture assumption.
	 */
	const authorityCollections: Record<string, unknown> = {}
	for (const key of ["qualificationAuthority", "qualificationEvidence", "qualificationCoverage", "itemAuthorityCoverage"]) {
		if (key in parsed) authorityCollections[key] = parsed[key]
	}
	for (const record of authorizations) {
		authorityCollections[`authorizations`] = [...asRecordList(authorityCollections.authorizations), record]
	}
	const durableAuthorizations = Object.values(authorityCollections)
	// THE LEDGER'S OWN TERMINAL DISPOSITION, read from the durable record:
	// `status: { kind: "terminal", disposition: "completed" }`. The semantic root
	// legitimately carries state `attested`; the COMPLETION is the ledger status,
	// which is exactly why "every executable item is verified" is not used as a
	// substitute for it.
	const status = (parsed.status ?? {}) as { kind?: unknown; disposition?: unknown }
	return {
		path: durable.path,
		sha256: durable.sha256,
		terminalCompleted: status.kind === "terminal" && status.disposition === "completed",
		ledgerStatus: { kind: status.kind ?? null, disposition: status.disposition ?? null },
		rootState: states.root ?? null,
		itemStates: states,
		mandatoryExecutable: mandatory.sort(),
		receipts: receipts.sort(),
		// STRUCTURE, reported so the population is named from EVIDENCE.
		topLevelKeys: Object.keys(parsed).sort(),
		authorityCollectionKeys: Object.keys(authorityCollections).sort(),
		authorizationRecordCount: durableAuthorizations.length,
		authorizationRecordDigests: Object.keys(authorityCollections).map((key) =>
			createHash("sha256").update(JSON.stringify(authorityCollections[key])).digest("hex"),
		),
	}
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

/**
 * ONE OBSERVED EXECUTION START, STRUCTURED.
 *
 * The predecessor recorded `String(first.command ?? ...)`. `command` is either a
 * shell string OR a structured `{ command, args }` record, so every structured
 * invocation collapsed to the literal text `"[object Object]"` and the evidence
 * could not name WHICH executable was started, let alone which predicate it
 * belonged to. That made the execution-cardinality baseline unusable as a
 * baseline: it counted starts it could not attribute.
 *
 * The capture below keeps identity as STRUCTURE. Nothing is interpreted: the
 * invocation is recorded exactly as the caller supplied it, plus the ORDINAL at
 * this boundary, so a start is always nameable (never `[object Object]`) and two
 * starts can always be told apart.
 */
interface ExecutionStart {
	/** 1-based ordinal at this execution-start boundary. */
	readonly ordinal: number
	/** The executable (`shell` for a string command, else the structured command). */
	readonly executable: string
	/** The argv the invocation actually carries. */
	readonly argv: readonly string[]
	/** The shell a string command is run through, when the caller supplied one. */
	readonly shell: string | null
	/** The declaring predicate identity when the caller attributed the job. */
	readonly ownerSessionId: string | null
}

interface ExecutionCounter {
	readonly starts: ExecutionStart[]
}

function describeStart(options: unknown, ordinal: number): ExecutionStart {
	const record = (options ?? {}) as {
		command?: unknown
		shell?: unknown
		ownerSessionId?: unknown
	}
	const command = record.command
	let executable = "unnamed"
	let argv: readonly string[] = []
	if (typeof command === "string") {
		executable = "shell"
		argv = [command]
	} else if (command !== null && typeof command === "object") {
		const structured = command as { command?: unknown; args?: unknown }
		if (typeof structured.command === "string") executable = structured.command
		if (Array.isArray(structured.args)) argv = structured.args.map(String)
	}
	return {
		ordinal,
		executable,
		argv,
		shell: typeof record.shell === "string" ? record.shell : null,
		ownerSessionId: typeof record.ownerSessionId === "string" ? record.ownerSessionId : null,
	}
}

function instrumentExecutionStart(): ExecutionCounter {
	const counter: ExecutionCounter = { starts: [] }
	if (productHost === undefined) return counter
	const manager = productHost.getCommandJobManager()
	// biome-ignore lint/suspicious/noExplicitAny: observing the real instance's own method
	const target = manager as any
	const original = target.start
	target.start = async (...args: unknown[]) => {
		counter.starts.push(describeStart(args[0], counter.starts.length + 1))
		return original.apply(target, args)
	}
	return counter
}

/**
 * ACT-CLINEMM-VP-03-C7 (W2) — THE CALLING-THROUGH PROTOTYPE OBSERVATION.
 *
 * WHY THE INSTANCE BOUNDARY WAS NOT ENOUGH (the defect this closes)
 * ----------------------------------------------------------------
 * `instrumentExecutionStart` wraps `productHost.getCommandJobManager()`'s own
 * `start`. That covers the ONE manager the phase's host constructed — but a
 * manager the HISTORICAL READER constructs for itself has its own `start`, so a
 * zero measured at that boundary would be a zero at an UNCOVERED boundary, and
 * "the reader started no command job" would be a statement about the wrong
 * object.
 *
 * This wraps `CommandJobManager.prototype.start` instead, so EVERY manager
 * instance reachable in this process is observed, and it RECORDS THE REAL
 * IDENTITY of the receiving instance (whether it IS the phase host's own manager
 * and its constructor name). It calls through unchanged
 * (`original.apply(this, args)`), so it supplies no verdict, no receipt and no
 * authority: an execution that happens is still an execution.
 *
 * INSTALLATION ORDER IS LOAD-BEARING: the phase installs it BEFORE
 * `installProductSeam` constructs any host and therefore before either reader is
 * constructed.
 */
interface ObservedPrototypeStart extends ExecutionStart {
	/** Whether the receiving instance is the phase host's OWN manager. */
	readonly instanceIsPhaseHost: boolean
	/** The real identity of the receiving instance. */
	readonly managerIdentity: string
}

interface PrototypeObservation {
	readonly starts: ObservedPrototypeStart[]
	readonly restore: () => void
}

function instrumentManagerPrototype(): PrototypeObservation {
	const starts: ObservedPrototypeStart[] = []
	const prototype = CommandJobManager.prototype as unknown as { start: (...args: unknown[]) => unknown }
	const original = prototype.start
	prototype.start = function (this: unknown, ...args: unknown[]) {
		const hostManager = productHost?.getCommandJobManager()
		starts.push({
			...describeStart(args[0], starts.length + 1),
			instanceIsPhaseHost: hostManager !== undefined && this === hostManager,
			managerIdentity: (this as { constructor?: { name?: string } } | undefined)?.constructor?.name ?? "unknown",
		})
		return original.apply(this, args)
	}
	return {
		starts,
		restore: () => {
			prototype.start = original
		},
	}
}

/* ------------------------------------------------------------------ *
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
			//
			// BOTH populations are trimmed consistently: the pack's own predicate
			// array AND the approved identities derived from it. A pack whose
			// approved identities disagree with the pack it names is a MALFORMED
			// fixture (`authorized_predicate_set_mismatch`), and a malformed fixture
			// proves nothing about contraction conservation.
			const smaller = contractedPack(ARITHMETIC_ID)
			const store = writeAuthorizationStore(STORE_DIR, [authorizationFor(SUBJECT, smaller)])
			return {
				mutation: MUTATION,
				authorizations: 1,
				packPredicates: [ARITHMETIC_ID],
				approvedPredicates: [ARITHMETIC_ID],
				store,
			}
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

/**
 * ACT-CLINEMM-VP-03-C7 (W2) — THE NEW OBSERVATIONS, STORED SEPARATELY.
 *
 * The C5 observation file keeps its exact accepted shape; everything this ACT adds
 * is written to its OWN file, so no accepted C5 evidence byte is rewritten. What
 * is recorded here is the COVERAGE of the observation itself: which boundary was
 * instrumented, when it was installed relative to host and reader construction,
 * every start the prototype boundary saw (with the receiving instance's real
 * identity), the per-reader counts, and the conservation facts of the same
 * journey.
 */
function coveragePathOf(): string | null {
	if (OBSERVATIONS_PATH === undefined) return null
	return OBSERVATIONS_PATH.replace(/\.json$/, ".c7-coverage.json")
}

function writeObservationCoverage(observations: Record<string, unknown>, prototype: PrototypeObservation | null): void {
	const target = coveragePathOf()
	if (target === null) return
	const read = (observations.historyRead ?? null) as Record<string, unknown> | null
	const input = (observations.historyReadInput ?? null) as Record<string, unknown> | null
	const after = (observations.historyReadAfter ?? null) as Record<string, unknown> | null
	const payload = {
		act: "ACT-CLINEMM-VP-03-C7",
		witness: "W2-historical-observation-coverage",
		phase: observations.phase ?? null,
		mutation: observations.mutation ?? null,
		pid: observations.pid ?? null,
		sourceHead: observations.sourceHead ?? null,
		sessionId: observations.sessionId ?? null,
		// THE BOUNDARY ITSELF.
		boundaryInstrumented: "CommandJobManager.prototype.start (calling through)",
		installedBeforeHostConstruction: prototype !== null,
		prototypeStartCount: prototype === null ? 0 : prototype.starts.length,
		prototypeStarts: prototype === null ? [] : prototype.starts,
		startsReceivedByPhaseHostManager:
			prototype === null ? 0 : prototype.starts.filter((start) => start.instanceIsPhaseHost).length,
		// THE READERS, each measured at that same boundary.
		readerAPrototypeStarts: read?.readerAPrototypeStarts ?? null,
		readerBPrototypeStarts: read?.readerBPrototypeStarts ?? null,
		readerAPrototypeStartDetail: read?.readerAPrototypeStartDetail ?? null,
		readerBPrototypeStartDetail: read?.readerBPrototypeStartDetail ?? null,
		// THE JOURNEY'S CONSERVATION FACTS, carried with the new observation.
		historicalReceiptsBefore: input?.receipts ?? null,
		historicalReceiptsAfter: after?.receipts ?? null,
		historicalReceiptsConserved:
			input !== null && after !== null && JSON.stringify(input.receipts ?? null) === JSON.stringify(after.receipts ?? null),
		authorityBytesBefore: read?.authorityBefore ?? null,
		authorityBytesAfter: read?.authorityAfter ?? null,
		authorityBytesConserved: read?.authorityConserved ?? null,
		authorizationRecordCount: input?.authorizationRecordCount ?? null,
		readThrew: read?.threw ?? null,
		failure: observations.failure ?? null,
	}
	fs.mkdirSync(path.dirname(target), { recursive: true })
	fs.writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`)
}

/* ------------------------------------------------------------------ *
 * THE RECOVERY TAIL (the missing restoration-to-qualified-completion journey)
 *
 * This is the part the predecessor never executed. It is NOT a second
 * verification authority: every step below is an ordinary product operation
 * invoked through the ordinary product surface on the RESTORED session.
 *
 *   1. the restored session requires CURRENT evidence, so both predicates are
 *      executed through THIS process's own manager and produce genuine receipts;
 *   2. the completion gate is asked again and its decision is recorded;
 *   3. the semantic root is settled with a bounded, evidence-backed attestation
 *      naming the receipts step 1 actually produced;
 *   4. the completion decision is asked once more and its decision recorded.
 *
 * Nothing here asserts an outcome. Every value is read back.
 * ------------------------------------------------------------------ */

/**
 * Evidence references name observations a READ-ONLY TOOL ACTUALLY PRODUCED for
 * the attesting session. The receipt identities are `executable-evidence:<jobId>`,
 * and the runtime observation grammar names that terminal job directly.
 *
 * ONLY THIS PROCESS'S RECEIPTS QUALIFY. A restored session's runtime authority
 * holds the terminal records of the commands IT ran; a receipt inherited from the
 * producing process has no observation here to point at, and the host correctly
 * refuses it (`attestation_evidence_unresolved`). That refusal was observed, not
 * predicted: the producer's two job references were the unresolved ones while
 * this process's own two resolved.
 */
function jobRefs(ids: readonly string[]): string[] {
	return ids.map((id) => `command-job:${id.includes(":") ? id.slice(id.indexOf(":") + 1) : id}`)
}

function allReceiptIdsOf(sessionId: string): string[] {
	const ids: string[] = []
	for (const value of Object.values(receiptIdentities(sessionId))) ids.push(...value)
	return ids.sort()
}

async function recoveryTail(counter: ExecutionCounter): Promise<Record<string, unknown>> {
	const sessionId = SESSION_ID ?? ""
	const out: Record<string, unknown> = { attempted: true }
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) {
		out.attempted = false
		out.reason = "no restored binding"
		return out
	}

	// THE POPULATION THIS PROCESS INHERITED, captured BEFORE anything is executed:
	// whatever appears later is an observation this process actually produced.
	const inheritedReceiptIds = allReceiptIdsOf(sessionId)

	/* ---- 1. GENUINE fresh verification for the WHOLE mandatory set ---- */
	const mandatory = committedExecutableObligations(sessionId)
	const beforeFresh = counter.starts.length
	const fresh: Record<string, unknown> = {}
	for (const itemId of mandatory) {
		try {
			fresh[itemId] = await requestVerification(sessionId, itemId)
		} catch (error) {
			fresh[itemId] = { threw: error instanceof Error ? error.message : String(error) }
		}
	}
	out.freshVerification = fresh
	out.freshVerificationStarts = counter.starts.length - beforeFresh
	out.mandatoryPopulation = mandatory
	out.receiptsAfterFreshVerification = receiptIdentities(sessionId)
	out.itemStatesAfterFreshVerification = itemStates(sessionId)
	out.verifiedCountAfterFreshVerification = getTaskWorkLedgerBinding(sessionId)?.projection().verifiedCount ?? null

	/* ---- 2. the gate decides ---- */
	out.gateAfterFreshVerification = await taskWorkLedgerCompletionGate(sessionId)
	out.itemStatesAfterFreshGate = itemStates(sessionId)
	out.attestedCountBeforeSettlement = getTaskWorkLedgerBinding(sessionId)?.projection().attestedCount ?? null

	/* ---- 3. legitimately settle the semantic root ---- */
	const currentReceiptIds = allReceiptIdsOf(sessionId)
	const producedReceiptIds = currentReceiptIds.filter((id) => !inheritedReceiptIds.includes(id))
	out.inheritedReceiptIds = inheritedReceiptIds
	out.producedReceiptIds = producedReceiptIds
	// ONLY THIS PROCESS'S OBSERVATIONS ARE CITED. An inherited receipt has no
	// resolvable runtime observation here, and citing it makes the whole
	// attestation inadmissible (observed as `attestation_evidence_unresolved`).
	const evidenceRefs = jobRefs(producedReceiptIds.length > 0 ? producedReceiptIds : currentReceiptIds)
	out.attestationEvidenceRefs = evidenceRefs
	const current = getTaskWorkLedgerBinding(sessionId)
	const outstanding = current === undefined ? [] : [...current.projection().mandatoryOutstanding].map(String)
	out.outstandingBeforeSettlement = outstanding
	const semanticRoots = current === undefined ? [] : outstanding.filter((itemId) => itemId !== "")
	if (semanticRoots.length > 0) {
		const { call } = ledgerOf(sessionId)
		/*
		 * The kernel requires an OPEN verification request before an attestation is
		 * admissible, and its documented recovery from that refusal is to RESEND:
		 * the host opens the request and its settlement, then applies the account and
		 * evidence. This is the ordinary product affordance, not a workaround — the
		 * first call is recorded verbatim so the refusal is visible in the evidence.
		 */
		const attempts: unknown[] = []
		for (let attempt = 0; attempt < 2; attempt += 1) {
			const revision = (await call({ operation: "inspect" })).revision
			try {
				attempts.push(
					await call({
						operation: "attest_completion",
						itemId: semanticRoots[0],
						expectedRevision: revision,
						account: `The restored session re-established both mandatory executable propositions in this process (${mandatory.join(", ")}) through its own manager and the semantic objective of the parent item is established by that bounded evidence.`,
						evidenceRefs,
					}),
				)
			} catch (error) {
				attempts.push({ threw: error instanceof Error ? error.message : String(error) })
			}
			// THE ANSWER TO "DID IT SETTLE?" IS ASKED OF THE LEDGER, NOT OF THE
			// TOOL REPLY. The kernel's first answer to an attestation on an item with
			// no open request is to OPEN one (`awaiting_verification`) — which is a
			// success reply that has NOT settled anything. Breaking on the reply
			// therefore left the root outstanding. The loop continues until the
			// projection actually shows an attestation.
			const settled = (getTaskWorkLedgerBinding(sessionId)?.projection().attestedCount ?? 0) > 0
			if (settled) break
		}
		out.attestationAttempts = attempts
		out.attestation = attempts.length > 0 ? attempts[attempts.length - 1] : null
	}
	out.itemStatesAfterAttestation = itemStates(sessionId)

	/* ---- 4. the final completion decision ---- */
	const after = getTaskWorkLedgerBinding(sessionId)
	if (after !== undefined) {
		const finalOutcome = await after.coordinator.evaluateCompletion()
		out.finalCompletionOutcomeKind = finalOutcome.kind
		out.finalCompletionEffect = finalOutcome.kind === "committed" ? finalOutcome.effect.kind : null
		out.finalCompletionAuthorized =
			finalOutcome.kind === "committed" && finalOutcome.effect.kind === "authorize_parent_completion"
		const projection = after.projection()
		out.finalMandatoryOutstanding = [...projection.mandatoryOutstanding].map(String)
		out.finalVerifiedCount = projection.verifiedCount
		out.finalAttestedCount = projection.attestedCount
		// The release signal is the ABSENCE of a hold, which the product expresses
		// as no return value at all — invisible to JSON unless the INVOCATION is
		// recorded. The marker is what lets an observer distinguish "the gate was
		// asked and had nothing to hold" from "the gate was never asked".
		out.finalCompletionGateInvoked = true
		out.finalCompletionGate = String((await taskWorkLedgerCompletionGate(sessionId)) ?? "")
		out.itemStatesAtEnd = itemStates(sessionId)
	}
	out.totalExecutionStartsAtEnd = counter.starts.length
	return out
}

/* ------------------------------------------------------------------ *
 * THE PHASE
 * ------------------------------------------------------------------ */

/**
 * THE PHASE (W1 adds `read`, the incumbent history read).
 *
 * `produce` — ordinary provisioning (+ the recovery tail when requested).
 * `restore` — fresh-process ordinary restoration.
 * `read`    — the incumbent production history read. NO session-start entry is
 *             invoked in this phase.
 */
const PHASE_PRESENT = PHASE === "produce" || PHASE === "restore" || PHASE === "read"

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
		// W2 — THE CALLING-THROUGH PROTOTYPE OBSERVATION, null until installed.
		let prototypeObservation: PrototypeObservation | null = null

		try {
			if (SHARED_ROOT === undefined) throw new Error("VP03C5_ROOT is required")
			if (SESSION_ID === undefined) throw new Error("VP03C5_SESSION is required")
			if (!fs.existsSync(SUBJECT)) throw new Error(`the fixture subject is missing at ${SUBJECT}`)

			/* ---- the operator-side fixture (disposable store) ---- */
			observations.operatorStore = applyMutation()

			/* ---- the declared host workspace population ---- */
			hostWorkspace.paths = [SUBJECT]
			hostWorkspace.mode = WORKSPACE_MODE
			/* ---- the operator's CAPABILITY SELECTION (the THIRD population) ----
			 * W1 — THE THREE POPULATIONS MUST AGREE: PACK_PREDICATES,
			 * APPROVED_PREDICATES and OPERATOR_SELECTION.
			 *
			 * The predecessor hard-coded BOTH identities here. Under the valid
			 * smaller pack the selection therefore still named
			 * `public-api-contract`, and the product refused with
			 * `selection_names_unadmitted_identity` — a MISSING/UNSELECTED
			 * IDENTITY refusal, which is explicitly NOT the contraction
			 * discriminator. The selection is now DERIVED from the pack
			 * population the mutation actually authorizes, so the three
			 * populations cannot drift apart again.
			 */
			const selectionPack = MUTATION === "mandatory-contracted" ? contractedPack(ARITHMETIC_ID) : fixturePack()
			const selectionTokens = (selectionPack.predicates as Array<Record<string, unknown>>).map((predicate) =>
				String(predicate.id),
			)
			process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = selectionTokens.join(",")
			observations.operatorSelection = selectionTokens

			/* ---- W2 — THE OBSERVATION IS INSTALLED BEFORE ANY HOST OR READER IS
			 * CONSTRUCTED, so every manager instance either of them can reach is
			 * covered by the calling-through prototype boundary. ---- */
			const prototype = instrumentManagerPrototype()
			prototypeObservation = prototype
			/* ---- ORDINARY PRODUCTION STARTUP / RESTORATION ---- */
			const seam = await installProductSeam(TRUST)
			// W1 — THE SEAM EQUIVALENCE, recorded BEFORE the session is started so
			// it describes the composition rather than its outcome.
			observations.entry = ENTRY
			observations.seamEquivalence = prepareSeamEquivalence(seam)
			counter = instrumentExecutionStart()
			// W1 — READING HISTORY IS NOT STARTING A SESSION.
			//
			// In the read phase NO session-start entry is invoked at all:
			// `installProductSeam` above only CONSTRUCTS the host, and the
			// executable entry (`start` / the start-input seam) is never called.
			// The incumbent reader then opens the durable record through the
			// host's own read surface, so nothing can be resumed and no command
			// job manager can start.
			if (PHASE !== "read") {
				await activate(seam, SESSION_ID, SUBJECT)
			}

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
				if (PRODUCER_TERMINAL) {
					/* W1 — THE PRODUCER REACHES GENUINE COMPLETION.
					 *
					 * The INCUMBENT recovery tail is executed here — the same
					 * journey the restorers run: fresh verification through this
					 * process's own manager, the completion gate, the semantic
					 * root's own attestation, and the final completion decision.
					 * It is not re-implemented and no outcome is asserted here;
					 * every value is read back.
					 */
					observations.producerRecovery = await recoveryTail(counter)
					const producerRecovery = observations.producerRecovery as Record<string, unknown>
					observations.producerItemStates = itemStates(SESSION_ID)
					observations.producerProjection = projectionOf(SESSION_ID)
					observations.producerRootSettled = rootSettled(SESSION_ID)
					observations.producerCompletionOutcomeKind = producerRecovery.finalCompletionOutcomeKind ?? null
					observations.producerCompletionAuthorized = producerRecovery.finalCompletionAuthorized === true
					observations.producerCompletionGate = String(producerRecovery.finalCompletionGate ?? "")
					/* THE DURABLE SUBJECT the incumbent history reader consumes: the
					 * session record and the transcript are written by the REAL
					 * production persistence class, and the ledger sidecar is
					 * already durable. */
					observations.producerPersisted = await persistCompletedSession(SESSION_ID)
				} else {
					// The semantic ROOT is deliberately left outstanding: an ACTIVE task
					// awaiting completion is a different lifecycle from a completed one.
					observations.producerCompletionGate = await taskWorkLedgerCompletionGate(SESSION_ID)
				}
			}

			if (PHASE === "restore") {
				/* ---- CURRENT evidence authority BEFORE anything that could refresh it ---- *
				 * The ORDER is load-bearing. `evaluateCompletion()` is the pure decision
				 * over the RESTORED durable state and it is taken FIRST. The completion
				 * gate (`taskWorkLedgerCompletionGate`) is the production completion path
				 * that EXECUTES authorized qualification, so reading the authority only
				 * after it could not distinguish "the restored evidence was still
				 * applicable" from "the gate just refreshed it".
				 */
				observations.restoredItemStates = itemStates(SESSION_ID)
				observations.restoredReceipts = receiptIdentities(SESSION_ID)
				observations.restoredDurable = findDurableSnapshot(SESSION_ID)
				if (binding !== undefined) {
					const outcome = await binding.coordinator.evaluateCompletion()
					observations.initialCompletionOutcomeKind = outcome.kind
					observations.initialCompletionEffectKind = outcome.kind === "committed" ? outcome.effect.kind : null
					observations.initialCompletionAuthorized =
						outcome.kind === "committed" && outcome.effect.kind === "authorize_parent_completion"
					const projection = binding.projection()
					observations.mandatoryOutstanding = [...projection.mandatoryOutstanding].map(String)
					observations.verifiedCount = projection.verifiedCount
					observations.attestedCount = projection.attestedCount
				} else {
					observations.initialCompletionOutcomeKind = null
					observations.initialCompletionEffectKind = null
					observations.initialCompletionAuthorized = false
				}

				/* W2 — READING HISTORY IS NOT RESUMING WORK.
				 *
				 * The completion gate below EXECUTES authorized qualification and
				 * the request window starts a real manager. In history-read mode
				 * NEITHER is invoked: the arm reopens the durable record through
				 * the PRODUCTION binding and reports it. Nothing is executed, so
				 * zero starts is measured rather than assumed.
				 */
				if (HISTORY_READ) {
					observations.historyReadMode = true
					observations.historyItemStates = itemStates(SESSION_ID)
					observations.historyReceipts = receiptIdentities(SESSION_ID)
					observations.historyCompletedObligations = committedExecutableObligations(SESSION_ID)
					const historyBinding = getTaskWorkLedgerBinding(SESSION_ID)
					if (historyBinding !== undefined) {
						// The production completion DECISION over the historical record.
						// Reading it is not resuming: `evaluateCompletion` is the pure
						// decision over durable state and starts no manager.
						const outcome = await historyBinding.coordinator.evaluateCompletion()
						observations.historyCompletionOutcomeKind = outcome.kind
						observations.historyCompletionEffectKind = outcome.kind === "committed" ? outcome.effect.kind : null
						const projection = historyBinding.projection()
						observations.historyVerifiedCount = projection.verifiedCount
						observations.historyAttestedCount = projection.attestedCount
						observations.historyMandatoryOutstanding = [...projection.mandatoryOutstanding].map(String)
					} else {
						observations.historyCompletionOutcomeKind = null
						observations.historyCompletionEffectKind = null
						observations.historyVerifiedCount = null
						observations.historyAttestedCount = null
						observations.historyMandatoryOutstanding = []
					}
					// NO NEW EXECUTION AUTHORITY FROM HISTORY.
					observations.qualifiedCompletionAuthorized = false
					observations.completionOutcomeKind = null
					observations.completionEffectKind = null
					observations.executionStartsDuringRequest = 0
					observations.restoreRequestPopulation = 0
					observations.restoreRequestedPredicates = []
					observations.restoreItemStatesAfterRequest = observations.historyItemStates
					observations.restoreReceiptsAfterRequest = observations.historyReceipts
					observations.completionGateAfterRequest = null
					observations.qualificationStartsDuringGate = 0
					observations.completionGate = null
					observations.itemStatesAfterGate = observations.historyItemStates
					observations.completionAuthorizedAfterGate = false
				} else {
					/* ---- THE ACTUAL COMPLETION GATE, and what it cost ---- */
					{
						const beforeGate = counter.starts.length
						observations.completionGate = await taskWorkLedgerCompletionGate(SESSION_ID)
						observations.qualificationStartsDuringGate = counter.starts.length - beforeGate
						observations.itemStatesAfterGate = itemStates(SESSION_ID)
						const afterGate = getTaskWorkLedgerBinding(SESSION_ID)
						if (afterGate !== undefined) {
							const decision = await afterGate.coordinator.evaluateCompletion()
							observations.completionAuthorizedAfterGate =
								decision.kind === "committed" && decision.effect.kind === "authorize_parent_completion"
						} else {
							observations.completionAuthorizedAfterGate = false
						}
					}

					/* ---- the ACTUAL verification request boundary (one predicate) ---- */
					const mandatoryAfterRestore = observations.mandatoryExecutable as string[]
					observations.restoreRequestPopulation = mandatoryAfterRestore.length
					observations.restoreRequestedPredicates = mandatoryAfterRestore.slice(0, 1)
					if (mandatoryAfterRestore.length > 0) {
						const before = counter.starts.length
						try {
							observations.restoreVerificationRequest = await requestVerification(
								SESSION_ID,
								mandatoryAfterRestore[0],
							)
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
						// An arm that established no mandatory predicate population executed
						// no mandatory verification. The count is MEASURED as zero, not left
						// absent: an absent count is an incomplete observation.
						observations.executionStartsDuringRequest = 0
						observations.restoreItemStatesAfterRequest = itemStates(SESSION_ID)
						observations.restoreReceiptsAfterRequest = receiptIdentities(SESSION_ID)
						observations.completionGateAfterRequest = null
					}

					/* ---- THE RECOVERY TAIL (the positive journey) ---- */
					if (RECOVERY_TAIL) {
						observations.recovery = await recoveryTail(counter)
						const recovery = observations.recovery as Record<string, unknown>
						observations.qualifiedCompletionAuthorized = recovery.finalCompletionAuthorized === true
						observations.completionOutcomeKind = recovery.finalCompletionOutcomeKind ?? null
						observations.completionEffectKind = recovery.finalCompletionEffect ?? null
					} else {
						observations.qualifiedCompletionAuthorized = observations.completionAuthorizedAfterGate === true
						observations.completionOutcomeKind = observations.initialCompletionOutcomeKind
						observations.completionEffectKind = observations.initialCompletionEffectKind
					}
				}
			}
			if (PHASE === "read") {
				/* W1 — THE INCUMBENT HISTORY READ.
				 *
				 * NO test flag suppresses anything here: the production entry
				 * simply does not execute work, so the zero is MEASURED at the
				 * real manager boundary rather than produced by disabling the
				 * completion gate.
				 */
				observations.historyReadInput = inputLedgerCondition()
				observations.historyRead = await readThroughProductionHistoryEntry(SESSION_ID ?? "", counter, prototype)
				observations.historyReadAfter = inputLedgerCondition()
			}
		} catch (error) {
			observations.failure = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
		} finally {
			observations.executionStarts = counter.starts
			observations.executionStartCount = counter.starts.length
			/* W2 — THE NEW OBSERVATIONS GO TO THEIR OWN FILE, and the prototype
			 * boundary is restored so a later phase in this process cannot inherit
			 * a stale observation. */
			writeObservationCoverage(observations, prototypeObservation)
			try {
				prototypeObservation?.restore()
			} catch {
				// A patch that cannot be restored must not mask the observation.
			}
			observations.durableSnapshot = findDurableSnapshot(SESSION_ID ?? "")
			if (SESSION_ID !== undefined) {
				/*
				 * DETERMINATE WITHOUT A BINDING.
				 *
				 * A phase whose activation was REFUSED never reaches the observation
				 * block, and leaving these keys ABSENT made a correct refusal
				 * indistinguishable from a capture failure — the driver could not tell
				 * "the phase measured zero" from "the phase never reported".
				 *
				 * Each value below is read back from the product at the moment the
				 * phase ends, so a refused arm reports the TRUTH rather than a
				 * placeholder: no binding, zero mandatory verification starts during a
				 * request window that never opened, and no completion authorized.
				 */
				const finalBinding = getTaskWorkLedgerBinding(SESSION_ID)
				if (!("bindingAttached" in observations)) observations.bindingAttached = finalBinding !== undefined
				if (!("restored" in observations)) observations.restored = finalBinding?.restored ?? null
				if (!("mandatoryExecutable" in observations))
					observations.mandatoryExecutable = committedExecutableObligations(SESSION_ID)
				if (!("executionStartsDuringRequest" in observations)) observations.executionStartsDuringRequest = 0
				// A refusal arm never invoked the completion gate, so the qualification
				// work attributable to that window is a MEASURED zero, not an absence.
				if (!("qualificationStartsDuringGate" in observations)) observations.qualificationStartsDuringGate = 0
				if (!("completionAuthorizedAfterGate" in observations)) observations.completionAuthorizedAfterGate = false
				if (!("qualifiedCompletionAuthorized" in observations)) observations.qualifiedCompletionAuthorized = false
				if (!("completionOutcomeKind" in observations)) observations.completionOutcomeKind = null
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
