/**
 * ACT-CLINEMM-IWAD-01-C3-COMPOSED-FIRST-TURN-WITNESS-ONLY-01
 *
 * THE MISSING COMPOSED FIRST-TURN P/N DISCRIMINATOR.
 *
 * WHAT THIS FILE ANSWERS
 * ----------------------
 *   On a FRESH task's first turn, does the ACTUAL composed runtime establish a
 *   committed owner BEFORE the first provider dispatch — so a first response
 *   proposing ordinary work-plane work (repository inspection) is ADMITTED and
 *   actually reaches its executor — when the effective IWAD capability is ON?
 *   And when it is OFF, does the SAME composition fail closed with
 *   `twl_work_plane_admission_denied: no item owns the execution quantum`?
 *
 * SEAM THAT IS REAL (SYNTHETIC_REAL_PRODUCTION_SEAM)
 * --------------------------------------------------
 *   applyDogfoodFeatureActivationProfile / resolve*Enabled   <-- real resolver
 *     -> attachTaskWorkLedgerForStartedSession               <-- real identity
 *        -> SidecarTWLSnapshotStore / TaskWorkLedgerCoordinator
 *           -> compiled Elm kernel                          <-- sole authority
 *   AgentRuntime (REAL) + composeTaskWorkLedgerBeforeModel
 *     + composeTaskWorkLedgerBeforeTool                      <-- real admission
 *   subscribeCanonicalRuntimeEventsToShadow                 <-- real event path
 *     -> feedTaskWorkLedgerRuntimeRound (production)         <-- real round feed
 *        -> ensureInitialWorkAllocation (IWAD, production)   <-- real commit
 *   createVscodeExtraTools -> REAL `inspect_git` tool -> REAL host adapter
 *     (`createVscodeRepositoryInspectionHost`) -> REAL read authority
 *
 * ONLY the model transport is scripted. No production code is modified; every
 * mutation is committed by the real kernel. No test-added await sits between
 * the runtime's `turn-started` and the provider dispatch: a test-added await
 * would conceal the exact ordering this witness measures.
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentRuntimeEvent, AgentRuntimeHooks, AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { createSessionCodeIntelligenceReadAuthority } from "../code-intelligence-session-authority"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveIwadInitialAllocationEnabled,
	resolveRepositoryInspectionEnabled,
	resolveTwlCapabilityEnabledFromProfile,
	TWL_WORK_PLANE_ADMISSION_FEATURE_ID,
} from "../dogfood-feature-activation"
import { createVscodeRepositoryInspectionHost } from "../repository-inspection-host"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	composeTaskWorkLedgerBeforeTool,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerRuntimeObservations,
	isGenuineInitialLedgerState,
	selectUniqueInitialTarget,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"
import { createVscodeExtraTools } from "../vscode-runtime-builder"

const OBJECTIVE = "IWAD-01-C3: establish the composed first-turn allocation discriminator."
const INSPECT_OPERATION_ID = "repo-identity-1"
/** The unique eligible initial candidate: the fresh ACT's own pending root. */
const EXPECTED_OWNER = "root"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

let root = ""
let sessionsDir = ""
let repoRoot = ""
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>
const attachedSessions = new Set<string>()

const mcpHubStub = { getServers: () => [] as never[] } as never

const git = (args: string[]) =>
	execFileSync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${join(repoRoot, "no-hooks")}`, ...args], {
		cwd: repoRoot,
		encoding: "utf8",
	})

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "iwad01c3-first-turn-"))
	sessionsDir = join(root, "sessions")
	const repoDir = join(root, "repository")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(repoDir, { recursive: true })
	repoRoot = realpathSync(repoDir)
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"

	// A lawful, tiny, disposable repository fixture: the REAL `inspect_git`
	// executor needs a real repository to report finite facts about.
	for (const [rel, body] of Object.entries({
		"package.json": '{ "name": "iwad01c3-inert-fixture", "private": true }\n',
		".gitignore": "",
		"README.md": "# inert fixture\n",
	})) {
		const abs = join(repoRoot, rel)
		mkdirSync(dirname(abs), { recursive: true })
		writeFileSync(abs, body, "utf8")
	}
	git(["init", "-q", "-b", "main"])
	git(["add", "-A"])
	git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert"])
	git(["rev-parse", "HEAD"])

	authority = createSessionCodeIntelligenceReadAuthority(repoRoot)
	await authority.initialize()
})

afterEach(async () => {
	for (const sessionId of attachedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attachedSessions.clear()
	resetDogfoodFeatureActivationProfile()
	if (authority) await authority.dispose().catch(() => undefined)
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
})

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

/**
 * A deterministic model that observes the ledger at the ACTUAL `stream(request)`
 * entry — the boundary a provider dispatch happens at — and emits ordinary
 * tool-call proposals only. It never inspects or influences an admission
 * decision.
 */
class ObservingScriptedModel implements AgentModel {
	readonly observedAtStreamEntry: Array<{ owner: string | null; revision: number }> = []
	private index = 0
	constructor(
		private readonly plan: (index: number) => AgentModelEvent[],
		private readonly onStreamEntry: (index: number) => void,
	) {}
	async stream(): Promise<AsyncIterable<AgentModelEvent>> {
		const index = this.index
		this.index += 1
		// OBSERVATION ONLY, at the provider dispatch boundary itself.
		this.onStreamEntry(index)
		const events = this.plan(index)
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

/** The incident-shaped FIRST response: a parallel batch of control + work plane. */
function parallelBatch(ledgerInspectId: string, inspectGitId: string): AgentModelEvent[] {
	return [
		{
			type: "tool-call-delta",
			toolCallId: ledgerInspectId,
			toolName: TASK_WORK_LEDGER_TOOL_NAME,
			inputText: JSON.stringify({ operation: "inspect" }),
		},
		{
			type: "tool-call-delta",
			toolCallId: inspectGitId,
			toolName: "inspect_git",
			inputText: JSON.stringify({ operationId: INSPECT_OPERATION_ID }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finish(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

// ---------------------------------------------------------------------------
// The structured observation row.
// ---------------------------------------------------------------------------

type BatchVariant = "parallel_control_and_git" | "inspect_git_only"

interface ObservationRow {
	readonly variant: BatchVariant
	readonly iwadRequested: boolean
	readonly effective: {
		readonly iwad: boolean
		readonly workPlaneAdmission: boolean | undefined
		readonly repositoryInspection: boolean
	}
	readonly identity: {
		readonly sessionId: string
		readonly activationEngineeringRevision: number
		readonly initialRevision: number
		readonly committedRevisionAfter: number
	}
	readonly initialBoundary: {
		readonly genuine: boolean
		readonly decision: ReturnType<typeof selectUniqueInitialTarget>
		/** The committed facts `isGenuineInitialLedgerState` consults. */
		readonly snapshot: {
			readonly statusKind: string
			readonly suspended: boolean
			readonly activeItemId: string | null
			readonly roundsUsed: number
			readonly items: Array<{
				readonly itemId: string
				readonly state: string
				readonly charged: number
				readonly yieldCount: number
				readonly expiryCount: number | undefined
				readonly renewalCount: number | undefined
			}>
		}
	}
	/** Owner committed in the REAL ledger at `stream(request)` entry, per turn. */
	readonly ownerAtProviderDispatch: Array<string | null>
	readonly revisionAtProviderDispatch: number[]
	/** Host-owned `selectItem` commits observed at the production method entry. */
	readonly hostAllocationCommitsAtFirstDispatch: number
	readonly hostAllocationCommitsAfterRun: number
	/** MODEL-issued ledger proposals, counted at the real tool entry. */
	readonly modelSelectProposals: number
	readonly modelBreakdownProposals: number
	readonly modelCommittedSelections: number
	readonly committedActiveItemId: string | null
	readonly chargedRoundIds: string[]
	readonly ownerlessRounds: number
	readonly ownerlessRoundObservations: number
	readonly admissions: Array<{
		readonly toolName: string
		readonly skipped: boolean
		readonly reason: string
		readonly ownerAtAdmission: string | null
	}>
	readonly inspectGitExecutorEntries: number
	readonly inspectGitResults: Array<Record<string, unknown>>
	readonly turnStartedEvents: number
	readonly runtimeOutcome: "returned" | "threw"
	readonly unexpectedError: string | null
}

/**
 * Settle the fire-and-forget production round feed AFTER the run against an
 * observable production surface (committed revision / charge / observations).
 */
async function settleAfterRun(
	sessionId: string,
	binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>,
): Promise<void> {
	let previous = ""
	let quiet = 0
	for (let poll = 0; poll < 60; poll += 1) {
		await new Promise((resolve) => setTimeout(resolve, 5))
		const committed = binding.coordinator.model()
		const rootItem = committed.items.find((entry) => entry.itemId === EXPECTED_OWNER)
		const observations = getTaskWorkLedgerRuntimeObservations(sessionId)
		const signature = JSON.stringify({
			revision: committed.revision,
			active: committed.activeItemId,
			charged: rootItem?.chargedRoundIds.length ?? 0,
			ownerless: observations?.ownerlessRounds ?? null,
			ownerlessObservations: observations?.ownerlessRoundObservations ?? null,
		})
		if (signature === previous) {
			quiet += 1
			if (quiet >= 3) return
		} else {
			quiet = 0
			previous = signature
		}
	}
}

/**
 * Run ONE composed first turn.
 *
 * The ONLY things the caller varies are the EFFECTIVE activation of the IWAD
 * capability (resolved through the real production resolver) and the scripted
 * first-response shape.
 */
async function drive(opts: {
	readonly sessionId: string
	readonly iwadOn: boolean
	readonly variant: BatchVariant
}): Promise<ObservationRow> {
	// The REAL supported profile + explicit-override resolver, applied through the
	// production activation seam. No default assumption is relied upon.
	applyDogfoodFeatureActivationProfile({
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: opts.iwadOn ? "1" : "0",
		CLINEMM_TWL_WORK_PLANE_ADMISSION: "1",
		CLINEMM_REPOSITORY_INSPECTION: "1",
	})
	const effectiveIwad = resolveIwadInitialAllocationEnabled()
	const effectiveAdmission = resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)
	const effectiveRepositoryInspection = resolveRepositoryInspectionEnabled()

	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: opts.sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [repoRoot],
	})
	if (!binding) throw new Error("the witness requires an attached TWL binding")
	attachedSessions.add(opts.sessionId)

	const initialModel = binding.coordinator.model()
	const initialRevision = initialModel.revision
	const initialGenuine = isGenuineInitialLedgerState(initialModel)
	const initialDecision = selectUniqueInitialTarget(initialModel)
	const activationEngineeringRevision = binding.coordinator.engineeringRevisionValue()

	// --- observation counters (they never change a decision) ---
	const ledgerTool = createTaskWorkLedgerTool(binding)
	let modelSelectProposals = 0
	let modelBreakdownProposals = 0
	let modelCommittedSelections = 0
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalLedgerExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown, ...rest: unknown[]) => {
		const operation = (input as { operation?: string } | null)?.operation
		if (operation === "select") modelSelectProposals += 1
		if (operation === "propose_breakdown") modelBreakdownProposals += 1
		const output = await originalLedgerExecute(input, ...rest)
		const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
		if (operation === "select" && first?.disposition === "committed") modelCommittedSelections += 1
		return output
	}

	// The REAL registered `inspect_git` tool, through the REAL host adapter and
	// the REAL incumbent read authority. Its executor entry is observed
	// transparently and the production result is returned verbatim.
	const extraTools = await createVscodeExtraTools(mcpHubStub, {
		cwd: repoRoot,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: createVscodeRepositoryInspectionHost({
			authority,
			workspaceRoot: repoRoot,
			resolveActiveOwner: () => ({ sessionId: opts.sessionId, taskId: "iwad01c3-task" }),
			resolveWorkspaceTrust: () => true,
		}),
	})
	const inspectGitTool = (extraTools as AgentTool[]).find((tool) => tool.name === "inspect_git")
	if (!inspectGitTool) throw new Error("the REAL inspect_git tool must be registered by the production projection")
	let inspectGitExecutorEntries = 0
	const inspectGitResults: Array<Record<string, unknown>> = []
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalInspectExecute = (inspectGitTool as any).execute.bind(inspectGitTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(inspectGitTool as any).execute = async (input: unknown, ...rest: unknown[]) => {
		inspectGitExecutorEntries += 1
		const output = await originalInspectExecute(input, ...rest)
		if (output !== null && typeof output === "object") inspectGitResults.push(output as Record<string, unknown>)
		return output
	}

	// Host-owned allocation commits, observed at the PRODUCTION `selectItem`
	// entry. The wrapper forwards every argument and returns the real outcome.
	const coordinator = binding.coordinator
	const originalSelectItem = coordinator.selectItem.bind(coordinator)
	let hostAllocationCommits = 0
	// biome-ignore lint/suspicious/noExplicitAny: observation wrapper on the production method
	;(coordinator as any).selectItem = (itemId: string, options?: { runtimeOwnedScheduling?: boolean }) => {
		const hostOwned = options?.runtimeOwnedScheduling === true
		const outcome = originalSelectItem(itemId, options)
		if (hostOwned) {
			void outcome.then(
				(result: { kind: string }) => {
					if (result.kind === "committed") hostAllocationCommits += 1
				},
				() => undefined,
			)
		}
		return outcome
	}

	const ownerAtProviderDispatch: Array<string | null> = []
	const revisionAtProviderDispatch: number[] = []
	let hostAllocationCommitsAtFirstDispatch = -1
	const model = new ObservingScriptedModel(
		(index) => {
			if (index === 0) {
				return opts.variant === "parallel_control_and_git"
					? parallelBatch("c3-first-ledger", "c3-first-git")
					: toolCall("c3-first-git", "inspect_git", () => ({ operationId: INSPECT_OPERATION_ID }))
			}
			return finish("done")
		},
		(index) => {
			// AT `stream(request)` ENTRY — the actual provider dispatch boundary.
			ownerAtProviderDispatch.push(binding.coordinator.model().activeItemId)
			revisionAtProviderDispatch.push(binding.coordinator.model().revision)
			if (index === 0) hostAllocationCommitsAtFirstDispatch = hostAllocationCommits
		},
	)

	// The REAL production hook composition (the same composition the production
	// config seams apply), wrapped ONLY to OBSERVE the admission decision.
	const baseHooks: AgentRuntimeHooks = { beforeTool: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))
	const admissions: ObservationRow["admissions"] = []
	const observingBeforeTool = async (context: unknown) => {
		const toolName = (context as { toolCall?: { toolName?: string } }).toolCall?.toolName ?? ""
		const ownerAtAdmission = binding.coordinator.model().activeItemId
		const result = await productionHooks.beforeTool?.(context as never)
		admissions.push({
			toolName,
			skipped: result?.skip === true,
			reason: typeof result?.reason === "string" ? result.reason : "",
			ownerAtAdmission,
		})
		return result
	}
	const hooks = { ...productionHooks, beforeTool: observingBeforeTool }

	const observedEvents: AgentRuntimeEvent[] = []
	const wiring = {
		observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
			observedEvents.push(envelope.event)
		},
	} as never

	let runtimeOutcome: "returned" | "threw" = "returned"
	let unexpectedError: string | null = null
	let unsubscribe: () => void = () => undefined
	try {
		const { AgentRuntime } = await import("@cline/agents")
		// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
		const runtime = new (AgentRuntime as any)({
			model,
			tools: [ledgerTool, inspectGitTool],
			hooks,
			sessionId: opts.sessionId,
		})
		// The REAL production event path — this is what feeds the TWL round.
		unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
			{
				subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
					// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
					const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => listener(opts.sessionId, event))
					return typeof off === "function" ? off : () => undefined
				},
			},
			wiring,
			opts.sessionId,
		)
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		await (runtime as any).run(OBJECTIVE)
	} catch (error) {
		runtimeOutcome = "threw"
		unexpectedError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	} finally {
		unsubscribe()
		// biome-ignore lint/suspicious/noExplicitAny: restore the production method
		;(coordinator as any).selectItem = originalSelectItem
	}

	// The production round feed is fire-and-forget BY DESIGN and must stay so.
	// This settles AFTER the run against committed state; it is never placed
	// between `turn-started` and the provider dispatch.
	await settleAfterRun(opts.sessionId, binding)

	const committed = binding.coordinator.model()
	const rootItem = committed.items.find((entry) => entry.itemId === EXPECTED_OWNER)
	const observations = getTaskWorkLedgerRuntimeObservations(opts.sessionId)

	return {
		variant: opts.variant,
		iwadRequested: opts.iwadOn,
		effective: {
			iwad: effectiveIwad,
			workPlaneAdmission: effectiveAdmission,
			repositoryInspection: effectiveRepositoryInspection,
		},
		identity: {
			sessionId: opts.sessionId,
			activationEngineeringRevision,
			initialRevision,
			committedRevisionAfter: committed.revision,
		},
		initialBoundary: {
			genuine: initialGenuine,
			decision: initialDecision,
			snapshot: {
				statusKind: initialModel.status.kind,
				suspended: initialModel.suspended,
				activeItemId: initialModel.activeItemId,
				roundsUsed: initialModel.quantum.roundsUsed,
				items: initialModel.items.map((entry) => ({
					itemId: entry.itemId,
					state: entry.state,
					charged: entry.chargedRoundIds.length,
					yieldCount: entry.yieldCount,
					expiryCount: entry.expiryCount,
					renewalCount: entry.renewalCount,
				})),
			},
		},
		ownerAtProviderDispatch,
		revisionAtProviderDispatch,
		hostAllocationCommitsAtFirstDispatch,
		hostAllocationCommitsAfterRun: hostAllocationCommits,
		modelSelectProposals,
		modelBreakdownProposals,
		modelCommittedSelections,
		committedActiveItemId: committed.activeItemId,
		chargedRoundIds: rootItem?.chargedRoundIds ?? [],
		ownerlessRounds: observations?.ownerlessRounds ?? 0,
		ownerlessRoundObservations: observations?.ownerlessRoundObservations ?? 0,
		admissions,
		inspectGitExecutorEntries,
		inspectGitResults,
		turnStartedEvents: observedEvents.filter((event) => event.type === "turn-started").length,
		runtimeOutcome,
		unexpectedError,
	}
}

// ---------------------------------------------------------------------------
// P — the QUALIFIED POSITIVE composed first turn.
// ---------------------------------------------------------------------------

/**
 * THE RED PROBE — ISOLATED FROM THE DEFAULT SUITE, NOT WEAKENED.
 *
 * These two cases assert the QUALIFIED POSITIVE expectation (a committed unique
 * owner at the first provider dispatch, exactly one host initial-allocation
 * commit, no model-issued selection, and the real `inspect_git` executor
 * entered once with a lawful result). On the observed production composition
 * they FAIL: the fresh attached ledger's root item is `in_progress` while
 * `activeItemId` is `null`, so `isGenuineInitialLedgerState` — which requires
 * every item to be `pending` — is FALSE and the IWAD initial allocation never
 * runs. The exact observed behaviour is asserted (and PASSES) in the
 * `OBSERVED CHARACTERIZATION` block below; the failing expectation is retained
 * here, unchanged and runnable, via:
 *
 *   IWAD01C3_RED_PROBE=1 bun run --cwd apps/vscode test:vitest \
 *     src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts
 */
export const RED_PROBE_ENABLED = process.env.IWAD01C3_RED_PROBE === "1"

// ACT-CLINEMM-IWAD-01-C4 (W1): these two former RED positives are GREEN on the
// repaired predicate and now run in the NORMAL suite — the opt-in skip is
// removed. `RED_PROBE_ENABLED` is retained because the ablation harness uses it.
describe("IWAD-01-C3 P — effective IWAD ON: composed first turn establishes the owner BEFORE dispatch", () => {
	it("P1 incident-shaped parallel batch: task_work_ledger(inspect) + inspect_git admitted and executed under the committed owner", async () => {
		const row = await drive({
			sessionId: "SESSION-IWAD01C3-P1",
			iwadOn: true,
			variant: "parallel_control_and_git",
		})
		console.log("[IWAD01-C3][P1]", JSON.stringify(row, null, 2))

		// Effective activation, resolved by the REAL resolver.
		expect(row.effective.iwad).toBe(true)
		expect(row.effective.workPlaneAdmission).toBe(true)
		expect(row.effective.repositoryInspection).toBe(true)

		// The initial boundary is genuine and unambiguous.
		expect(row.initialBoundary.genuine).toBe(true)
		expect(row.initialBoundary.decision).toEqual({ kind: "unique", itemId: EXPECTED_OWNER })

		// MANDATORY: the committed unique owner is visible at the ACTUAL provider
		// dispatch boundary of the FIRST request.
		expect(row.ownerAtProviderDispatch[0]).toBe(EXPECTED_OWNER)
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(1)

		// No model-issued allocation negotiation occurred at all.
		expect(row.modelSelectProposals).toBe(0)
		expect(row.modelBreakdownProposals).toBe(0)
		expect(row.modelCommittedSelections).toBe(0)

		// The first round was charged to the committed owner.
		expect(row.chargedRoundIds.length).toBeGreaterThanOrEqual(1)
		expect(row.chargedRoundIds[0]).toContain(":turn:1")
		expect(row.ownerlessRounds).toBe(0)

		// The real work-plane call was ADMITTED at the real receiving boundary.
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission).toBeDefined()
		expect(gitAdmission?.skipped).toBe(false)
		expect(gitAdmission?.ownerAtAdmission).toBe(EXPECTED_OWNER)

		// ... and reached the REAL executor exactly once with a lawful result.
		expect(row.inspectGitExecutorEntries).toBe(1)
		expect(row.inspectGitResults[0]?.status).toBe("complete")
		expect(row.inspectGitResults[0]?.branch).toBe("main")
		expect(row.runtimeOutcome).toBe("returned")
		expect(row.unexpectedError).toBeNull()
	})

	it("P2 inspect_git only: the same composed first turn admits and executes the real repository inspection", async () => {
		const row = await drive({
			sessionId: "SESSION-IWAD01C3-P2",
			iwadOn: true,
			variant: "inspect_git_only",
		})
		console.log("[IWAD01-C3][P2]", JSON.stringify(row, null, 2))

		expect(row.effective.iwad).toBe(true)
		expect(row.effective.workPlaneAdmission).toBe(true)
		expect(row.effective.repositoryInspection).toBe(true)
		expect(row.initialBoundary.decision).toEqual({ kind: "unique", itemId: EXPECTED_OWNER })

		expect(row.ownerAtProviderDispatch[0]).toBe(EXPECTED_OWNER)
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(1)
		expect(row.modelSelectProposals).toBe(0)
		expect(row.modelBreakdownProposals).toBe(0)

		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(false)
		expect(row.inspectGitExecutorEntries).toBe(1)
		expect(row.inspectGitResults[0]?.status).toBe("complete")
		expect(row.ownerlessRounds).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// N — the DISABLED NEGATIVE composed first turn.
// ---------------------------------------------------------------------------

describe("IWAD-01-C3 N — effective IWAD OFF: the SAME composition fails closed with ownerless denial", () => {
	it("N1 incident-shaped parallel batch: zero initial allocation, inspect_git refused with the ownerless denial and ZERO executor entries", async () => {
		const row = await drive({
			sessionId: "SESSION-IWAD01C3-N1",
			iwadOn: false,
			variant: "parallel_control_and_git",
		})
		console.log("[IWAD01-C3][N1]", JSON.stringify(row, null, 2))

		// Effective activation: ONLY the IWAD bit differs.
		expect(row.effective.iwad).toBe(false)
		expect(row.effective.workPlaneAdmission).toBe(true)
		expect(row.effective.repositoryInspection).toBe(true)

		// The committed candidate set is still unambiguous; whether the IWAD
		// PRECONDITION holds is recorded in `row.initialBoundary.genuine` and
		// asserted in the OBSERVED CHARACTERIZATION block, not assumed here.
		expect(row.initialBoundary.decision).toEqual({ kind: "unique", itemId: EXPECTED_OWNER })

		// No owner existed at the first provider dispatch.
		expect(row.ownerAtProviderDispatch[0]).toBeNull()
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(0)

		// The work-plane call was REFUSED at the real admission boundary.
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission).toBeDefined()
		expect(gitAdmission?.skipped).toBe(true)
		expect(gitAdmission?.reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)).toBe(true)
		expect(gitAdmission?.reason).toContain("no item owns the execution quantum")
		expect(row.inspectGitExecutorEntries).toBe(0)
		expect(row.inspectGitResults).toHaveLength(0)

		// The control-plane inspect in the SAME batch is still allowed.
		const ledgerAdmission = row.admissions.find((entry) => entry.toolName === TASK_WORK_LEDGER_TOOL_NAME)
		expect(ledgerAdmission).toBeDefined()
		expect(ledgerAdmission?.skipped).toBe(false)

		// No round was charged and the round is accounted to nobody.
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.ownerlessRounds).toBeGreaterThanOrEqual(1)
		expect(row.committedActiveItemId).toBeNull()
		expect(row.runtimeOutcome).toBe("returned")
	})

	it("N2 inspect_git only: the same ownerless refusal with ZERO executor entries", async () => {
		const row = await drive({
			sessionId: "SESSION-IWAD01C3-N2",
			iwadOn: false,
			variant: "inspect_git_only",
		})
		console.log("[IWAD01-C3][N2]", JSON.stringify(row, null, 2))

		expect(row.effective.iwad).toBe(false)
		expect(row.effective.workPlaneAdmission).toBe(true)
		expect(row.effective.repositoryInspection).toBe(true)
		expect(row.ownerAtProviderDispatch[0]).toBeNull()
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(0)

		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(true)
		expect(gitAdmission?.reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)).toBe(true)
		expect(gitAdmission?.reason).toContain("no item owns the execution quantum")
		expect(row.inspectGitExecutorEntries).toBe(0)
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.ownerlessRounds).toBeGreaterThanOrEqual(1)
	})
})

// ---------------------------------------------------------------------------
// OBSERVED CHARACTERIZATION — what the composed production seam ACTUALLY did.
// ---------------------------------------------------------------------------

/**
 * These cases assert the behaviour that was ACTUALLY OBSERVED, not a
 * desired one. They PASS against the unmodified production source and are the
 * durable record of the composed first-turn RED:
 *
 *   a fresh production attach produces `status: initialized`, `suspended:
 *   false`, `activeItemId: null`, `roundsUsed: 0` and ONE root item whose
 *   committed state is ALREADY `in_progress`; `isGenuineInitialLedgerState`
 *   requires every item to be `pending`, so the IWAD initial-allocation
 *   precondition is FALSE even with the capability effectively ON; no
 *   allocation is committed; and the incident-shaped first response is refused
 *   with `twl_work_plane_admission_denied: no item owns the execution
 *   quantum` with ZERO real executor entries.
 */
describe("IWAD-01-C3 OBSERVED — the composed first turn characterized on the real seam", () => {
	const OBSERVED_PRECONDITION_FAILURE = {
		statusKind: "initialized",
		suspended: false,
		activeItemId: null,
		roundsUsed: 0,
		items: [
			{
				itemId: "root",
				state: "in_progress",
				charged: 0,
				yieldCount: 0,
				expiryCount: 0,
				renewalCount: 0,
			},
		],
	}
	const OWNERLESS_DENIAL = "twl_work_plane_admission_denied: no item owns the execution quantum"

	for (const variant of ["parallel_control_and_git", "inspect_git_only"] as BatchVariant[]) {
		it(`OBSERVED ${variant} with effective IWAD ON: the repaired predicate accepts the real initialization image, the host commits the owner and the real executor runs`, async () => {
			const row = await drive({
				sessionId: `SESSION-IWAD01C3-OBSERVED-ON-${variant}`,
				iwadOn: true,
				variant,
			})
			expect(row.effective.iwad).toBe(true)
			expect(row.effective.workPlaneAdmission).toBe(true)
			expect(row.effective.repositoryInspection).toBe(true)

			// ACT-CLINEMM-IWAD-01-C4 (W1): the committed fresh image is
			// UNCHANGED (root `in_progress`, ownerless, zero rounds) — what
			// changed is that the predicate now ACCEPTS it. The candidate set
			// stays unambiguous.
			expect(row.initialBoundary.snapshot).toEqual(OBSERVED_PRECONDITION_FAILURE)
			expect(row.initialBoundary.decision).toEqual({ kind: "unique", itemId: EXPECTED_OWNER })
			expect(row.initialBoundary.genuine).toBe(true)

			// The owner is committed through the KERNEL before the first
			// provider dispatch, and the attempt happens AT MOST ONCE.
			expect(row.ownerAtProviderDispatch[0]).toBe(EXPECTED_OWNER)
			expect(row.hostAllocationCommitsAtFirstDispatch).toBe(1)
			expect(row.hostAllocationCommitsAfterRun).toBe(1)
			expect(row.modelSelectProposals).toBe(0)
			expect(row.modelBreakdownProposals).toBe(0)
			expect(row.modelCommittedSelections).toBe(0)
			expect(row.committedActiveItemId).toBe(EXPECTED_OWNER)

			// ... the work-plane call is ADMITTED under that owner and reaches
			// the REAL registered executor exactly once.
			const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
			expect(gitAdmission?.skipped).toBe(false)
			expect(gitAdmission?.ownerAtAdmission).toBe(EXPECTED_OWNER)
			expect(row.inspectGitExecutorEntries).toBe(1)
			expect(row.inspectGitResults).toHaveLength(1)
			expect(row.inspectGitResults[0]?.status).toBe("complete")
			expect(row.inspectGitResults[0]?.authorityApplied).toBe(true)

			// No ownerless denial is present anywhere in the batch.
			expect(row.admissions.some((entry) => entry.reason.includes(OWNERLESS_DENIAL))).toBe(false)

			// The control-plane call in the same batch is still admitted.
			if (variant === "parallel_control_and_git") {
				const ledgerAdmission = row.admissions.find((entry) => entry.toolName === TASK_WORK_LEDGER_TOOL_NAME)
				expect(ledgerAdmission?.skipped).toBe(false)
			}

			// The charge is bound to the REAL owner: the first round is
			// charged at turn 1 and there is ZERO ownerless round.
			expect(row.chargedRoundIds.length).toBeGreaterThanOrEqual(1)
			expect(row.chargedRoundIds[0]).toContain(":turn:1")
			expect(row.ownerlessRounds).toBe(0)
			expect(row.runtimeOutcome).toBe("returned")
		})

		it(`OBSERVED ${variant} with effective IWAD OFF: the SAME fail-closed result`, async () => {
			const row = await drive({
				sessionId: `SESSION-IWAD01C3-OBSERVED-OFF-${variant}`,
				iwadOn: false,
				variant,
			})
			expect(row.effective.iwad).toBe(false)
			expect(row.effective.workPlaneAdmission).toBe(true)
			expect(row.effective.repositoryInspection).toBe(true)
			expect(row.initialBoundary.snapshot).toEqual(OBSERVED_PRECONDITION_FAILURE)
			expect(row.ownerAtProviderDispatch[0]).toBeNull()
			expect(row.hostAllocationCommitsAtFirstDispatch).toBe(0)
			const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
			expect(gitAdmission?.skipped).toBe(true)
			expect(gitAdmission?.reason).toContain(OWNERLESS_DENIAL)
			expect(row.inspectGitExecutorEntries).toBe(0)
			expect(row.chargedRoundIds).toHaveLength(0)
			expect(row.ownerlessRounds).toBeGreaterThanOrEqual(1)
		})
	}
})

// ---------------------------------------------------------------------------
// Q11 — OWNERSHIP DOES NOT CONFER UNRELATED AUTHORITY.
// ---------------------------------------------------------------------------

/**
 * ACT-CLINEMM-IWAD-01-C20 (Q11) — the missing adversarial half.
 *
 * The C3 P/N witnesses already prove that an OWNERLESS work-plane call is
 * refused with zero executor entries and that a lawful owned call is admitted
 * and reaches its executor. What they do NOT prove is the converse direction
 * of the same property: a LAWFUL COMMITTED OWNER does not confer the
 * repository-inspection PATH authority. This case establishes it on the SAME
 * incumbent fixture and the SAME real receiving boundary:
 *
 *   - the owner is committed by the REAL kernel transition (`selectItem`);
 *   - the ordinary work-plane admission AUTHORIZES the call under that owner
 *     (admission authorization is about ownership, not about paths);
 *   - the REAL `list_repository_files` receiving boundary nevertheless REFUSES
 *     an out-of-scope target (`out_of_scope`) and discloses ZERO entries — no
 *     unauthorized effect;
 *   - the LAWFUL OWNED positive is preserved: the same tool, under the same
 *     owner, returns a complete bounded inventory.
 */
describe("IWAD-01-C3 Q11 — a lawful committed owner does NOT confer the repository-inspection path authority", () => {
	it("refuses an out-of-scope target at the real receiving boundary even with a lawful committed owner, discloses nothing, and preserves the lawful owned positive", async () => {
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: "1",
			CLINEMM_TWL_WORK_PLANE_ADMISSION: "1",
			CLINEMM_REPOSITORY_INSPECTION: "1",
		})
		expect(resolveIwadInitialAllocationEnabled()).toBe(true)

		const sessionId = "SESSION-IWAD01C3-Q11"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [repoRoot],
		})
		if (!binding) throw new Error("the witness requires an attached TWL binding")
		attachedSessions.add(sessionId)

		// (1) A LAWFUL COMMITTED OWNER, established by the REAL kernel transition.
		const outcome = await binding.coordinator.selectItem(EXPECTED_OWNER)
		expect((outcome as { kind?: string }).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe(EXPECTED_OWNER)

		// (2) The ORDINARY work-plane admission authorizes the call under that
		//     owner: admission authority is ownership-scoped, never path-scoped.
		const admission = await Promise.resolve(
			// biome-ignore lint/suspicious/noExplicitAny: the real production composition
			(composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel({ beforeTool: async () => undefined })) as any)
				.beforeTool({
					snapshot: { sessionId },
					toolCall: { toolCallId: "q11-list", toolName: "list_repository_files" },
				}) as Promise<{ skip?: boolean; reason?: string } | undefined>,
		)
		expect(admission?.skip === true).toBe(false)

		// (3) The REAL receiving boundary, built by the production projection.
		const extraTools = await createVscodeExtraTools(mcpHubStub, {
			cwd: repoRoot,
			resolveWorkspaceTrust: () => true,
			repositoryInspectionHost: createVscodeRepositoryInspectionHost({
				authority,
				workspaceRoot: repoRoot,
				resolveActiveOwner: () => ({ sessionId, taskId: "iwad01c3-q11-task" }),
				resolveWorkspaceTrust: () => true,
			}),
		})
		const listTool = (extraTools as AgentTool[]).find((tool) => tool.name === "list_repository_files")
		if (!listTool) throw new Error("the REAL list_repository_files tool must be registered by the production projection")
		const toolContext = { agentId: "iwad01c3-q11", iteration: 1 } as never

		// An ABSOLUTE target outside the authorized root is REFUSED, with no
		// disclosure and no traversal.
		const absolute = (await listTool.execute(
			{ operationId: "q11-out-of-scope-absolute", directory: "/etc" },
			toolContext,
		)) as { status: string; reason?: string; entries?: unknown[]; entryCount?: number; authorityApplied?: boolean }
		expect(absolute.status).toBe("refused")
		expect(absolute.reason).toBe("out_of_scope")
		expect(absolute.entries).toEqual([])
		expect(absolute.entryCount).toBe(0)

		// A '..' escape is refused the same way.
		const escape = (await listTool.execute(
			{ operationId: "q11-out-of-scope-parent", directory: "../" },
			toolContext,
		)) as { status: string; reason?: string; entries?: unknown[] }
		expect(escape.status).toBe("refused")
		expect(escape.reason).toBe("out_of_scope")
		expect(escape.entries).toEqual([])

		// (4) The LAWFUL OWNED POSITIVE is preserved: the same tool under the
		//     same lawful owner returns a complete bounded inventory.
		const lawful = (await listTool.execute(
			{ operationId: "q11-lawful-owned" },
			toolContext,
		)) as { status: string; entries?: Array<{ name?: string }>; authorityApplied?: boolean }
		expect(lawful.status).toBe("complete")
		expect(lawful.authorityApplied).toBe(true)
		expect((lawful.entries ?? []).length).toBeGreaterThan(0)
		expect((lawful.entries ?? []).map((entry) => entry.name)).toContain("README.md")
	})
})
