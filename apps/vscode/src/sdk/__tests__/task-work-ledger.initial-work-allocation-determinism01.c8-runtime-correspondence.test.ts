/**
 * ACT-CLINEMM-IWAD-01-C8 — REAL-SEAM F4 RECEIVING OBSERVATION WITNESS.
 *
 * Captures the ACTUAL runtime RECEIVING evidence that qualifies the C7 F4 model
 * trusted premise (`BoundAndMatching`): the real returned outcome from the
 * host-owned `coordinator.selectItem(..., { runtimeOwnedScheduling: true })`,
 * and an INDEPENDENT readback of the coordinator's committed state captured at
 * the actual receiving boundary BEFORE any round is charged.
 *
 * SEAM (SYNTHETIC_REAL_PRODUCTION_SEAM): real resolver -> real identity ->
 * SidecarTWLSnapshotStore / TaskWorkLedgerCoordinator -> compiled Elm kernel
 * (sole authority) -> real round feed -> production ensureInitialWorkAllocation
 * -> observed coordinator.selectItem; real AgentRuntime + beforeModel/beforeTool
 * admission; real inspect_git executor. ONLY the model transport is scripted.
 * No production code is modified; no test-added await sits between turn-start
 * and dispatch. The transparent selectItem observer forwards the real promise
 * verbatim and is restored in `finally`.
 *
 * Observed rows are emitted as JSON when `IWAD_C8_RUNTIME_OUT` is set, for the
 * compiled C7 oracle correspondence adapter. `DECLARED_ROSTER` is frozen BEFORE
 * any run and never derived from captured output.
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentRuntimeEvent, AgentRuntimeHooks, AgentTool } from "@cline/shared"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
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
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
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

const OBJECTIVE = "IWAD-01-C8: real-seam F4 receiving observation witness."
const INSPECT_OPERATION_ID = "repo-identity-1"
const EXPECTED_OWNER = "root"

// The independent declared ordered runtime roster (frozen BEFORE any run).
const DECLARED_ROSTER: readonly string[] = ["R-F4A-P1", "R-F4A-P2", "R-F4C-bind", "R-F4D-owned", "R-N1", "R-N2"]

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
	root = mkdtempSync(join(tmpdir(), "iwad01c8-runtime-"))
	sessionsDir = join(root, "sessions")
	const repoDir = join(root, "repository")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(repoDir, { recursive: true })
	repoRoot = realpathSync(repoDir)
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"

	for (const [rel, body] of Object.entries({
		"package.json": '{ "name": "iwad01c8-inert-fixture", "private": true }\n',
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

class ObservingScriptedModel implements AgentModel {
	private index = 0
	constructor(
		private readonly plan: (index: number) => AgentModelEvent[],
		private readonly onStreamEntry: (index: number) => void,
	) {}
	async stream(): Promise<AsyncIterable<AgentModelEvent>> {
		const index = this.index
		this.index += 1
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
// The structured F4 RECEIVING observation row.
// ---------------------------------------------------------------------------

type BatchVariant = "parallel_control_and_git" | "inspect_git_only"

interface ReturnedOutcome {
	readonly requestedItemId: string
	readonly returnedKind: string
	readonly returnedEffectKind: string | null
	readonly returnedOwner: string | null
	readonly returnedRevision: number | null
	readonly returnedTransitionId: string | null
}

interface IndependentReadback {
	readonly owner: string | null
	readonly revision: number | null
	readonly transitionId: string | null
}

interface RuntimeRow {
	readonly rowId: string
	readonly evidenceClass: "SYNTHETIC_REAL_PRODUCTION_SEAM"
	readonly variant: BatchVariant
	readonly iwadRequested: boolean
	readonly effectiveIwad: boolean
	readonly beforeStateGenuineInitial: boolean
	readonly selectedCandidate: string | null
	readonly bindingIdentity: {
		readonly sessionId: string
		readonly taskId: string | null
		readonly activation: number
		readonly runId: string | null
		readonly round: number | null
	}
	/** Actual returned outcome from the host-owned selectItem (null: no selection). */
	readonly returnedOutcome: ReturnedOutcome | null
	/** Independent committed readback at the receiving boundary before charging. */
	readonly independentReadback: IndependentReadback | null
	readonly hostAllocationCommitsAtFirstDispatch: number
	readonly hostAllocationCommitsAfterRun: number
	/** C11 (C10-2): ACTUAL host-owned selection attempts (invocations), not commits. */
	readonly hostAllocationAttempts: number
	readonly modelSelectProposals: number
	readonly modelBreakdownProposals: number
	readonly ownerAtProviderDispatch: Array<string | null>
	readonly revisionAtProviderDispatch: number[]
	readonly committedActiveItemId: string | null
	readonly chargedRoundIds: string[]
	readonly ownerlessRounds: number
	readonly admissions: Array<{ readonly toolName: string; readonly skipped: boolean; readonly ownerAtAdmission: string | null }>
	readonly inspectGitExecutorEntries: number
	readonly runtimeOutcome: "returned" | "threw"
	readonly unexpectedError: string | null
	/** C9 P1b — the REAL complete committed model before-state (never constructed). */
	readonly beforeStateProjection: C9SnapshotProjection | null
	/**
	 * C9 P1b — the INDEPENDENT EXPECTED binding: the real attach identity plus the
	 * runtime's OWN canonical `turn-started` run/round, observed BEFORE the host
	 * allocation is judged. Never derived from the allocation receipt.
	 */
	readonly expectedBinding: ObservedBinding | null
	/**
	 * C9 P1b — the ACTUAL RECEIVING binding: the authoritative returned
	 * transition identity + the production charged-round identity.
	 */
	readonly receivingBinding: ObservedBinding | null
}

const observedRows: RuntimeRow[] = []

function writeRowsIfRequested(): void {
	const out = process.env.IWAD_C8_RUNTIME_OUT
	if (!out) return
	mkdirSync(dirname(out), { recursive: true })
	// P1a (C9): ONE strict typed JSON document per uniquely identified invocation,
	// created EXCLUSIVELY at a fresh path. A pre-existing output is rejected (never
	// appended, never overwritten) and the ordered roster is validated BEFORE the
	// write so a failed/incomplete run cannot be admitted as a corpus.
	const orderedRoster = observedRows.map((row) => row.rowId)
	if (JSON.stringify(orderedRoster) !== JSON.stringify(DECLARED_ROSTER)) {
		throw new Error(
			`refusing to export a corpus whose ordered roster ${JSON.stringify(orderedRoster)} does not match ${JSON.stringify(DECLARED_ROSTER)}`,
		)
	}
	const document = {
		schema: "iwad01c9.runtime.corpus.v1",
		declaredRoster: DECLARED_ROSTER,
		rows: observedRows,
	}
	writeFileSync(out, `${JSON.stringify(document, null, 2)}\n`, { encoding: "utf8", flag: "wx" })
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

// ---------------------------------------------------------------------------
// C9 P1b — REAL complete before-state projection + independent binding capture.
//
// The C7 model binds ownership against the COMPLETE model-defined snapshot
// (status / suspended / roundsUsed / exact initialized transition / per-item
// state, charge, yield, expiry, renewal, pending-request, deps, blockers), not
// against a classifier Boolean. The projection below is the real committed
// coordinator model captured at the before-state point; it is the exact input
// shape the C6/C7 oracle harness generator decodes into Dafny datatype literals.
// ---------------------------------------------------------------------------

interface C9ItemProjection {
	readonly itemId: string
	readonly parentItemId: string | null
	readonly state: string
	readonly charged: number
	readonly yieldCount: number
	readonly expiryCount: number | null
	readonly renewalCount: number | null
	readonly pendingRequestRevision: number | null
	readonly dependencies: readonly string[]
	readonly blockers: readonly string[]
}
interface C9SnapshotProjection {
	readonly sessionId: string
	readonly revision: number
	readonly statusKind: string
	readonly suspended: boolean
	readonly activeItemId: string | null
	readonly roundsUsed: number
	readonly lastTransitionId: string | null
	readonly items: readonly C9ItemProjection[]
}
function c9ProjectItem(item: TWLSnapshotJson["items"][number]): C9ItemProjection {
	const raw = item as unknown as Record<string, unknown>
	return {
		itemId: item.itemId,
		parentItemId: item.parentItemId ?? null,
		state: item.state,
		charged: item.chargedRoundIds.length,
		yieldCount: item.yieldCount,
		expiryCount: typeof raw.expiryCount === "number" ? raw.expiryCount : null,
		renewalCount: typeof raw.renewalCount === "number" ? raw.renewalCount : null,
		pendingRequestRevision: item.pendingRequestRevision ?? null,
		dependencies: [...item.dependencies],
		blockers: [...item.blockers],
	}
}
function c9Project(model: TWLSnapshotJson): C9SnapshotProjection {
	return {
		sessionId: model.sessionId,
		revision: model.revision,
		statusKind: model.status.kind,
		suspended: model.suspended,
		activeItemId: model.activeItemId,
		roundsUsed: model.quantum.roundsUsed,
		lastTransitionId: model.lastTransitionId ?? null,
		items: model.items.map(c9ProjectItem),
	}
}

/** A binding identity observed from a real production surface (never a guess). */
interface ObservedBinding {
	readonly sessionId: string
	readonly taskId: string | null
	readonly activation: number | null
	readonly runId: string | null
	readonly round: number | null
}

/** Parse the run id / turn ordinal from a production charged-round id. */
function parseRoundIdentity(roundId: string): { runId: string | null; round: number | null } {
	const parts = roundId.split(":")
	const runIdx = parts.indexOf("run")
	const turnIdx = parts.indexOf("turn")
	if (runIdx < 0 || runIdx + 1 >= parts.length) return { runId: null, round: null }
	const runId = parts[runIdx + 1]
	const round = turnIdx >= 0 && turnIdx + 1 < parts.length ? Number(parts[turnIdx + 1]) : null
	return { runId, round: Number.isFinite(round) ? round : null }
}

/**
 * Run ONE composed first turn and capture the F4 RECEIVING observation.
 * `preOwn` optionally pre-selects the owner (MODEL-driven) BEFORE the turn to
 * reach the already-owned F4D state the host IWAD path must conserve.
 */
async function drive(opts: {
	readonly rowId: string
	readonly sessionId: string
	readonly iwadOn: boolean
	readonly variant: BatchVariant
	readonly preOwn?: boolean
}): Promise<RuntimeRow> {
	applyDogfoodFeatureActivationProfile({
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION: opts.iwadOn ? "1" : "0",
		CLINEMM_TWL_WORK_PLANE_ADMISSION: "1",
		CLINEMM_REPOSITORY_INSPECTION: "1",
	})
	const effectiveIwad = resolveIwadInitialAllocationEnabled()
	void resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)
	void resolveRepositoryInspectionEnabled()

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
	const activationEngineeringRevision = binding.coordinator.engineeringRevisionValue()
	const taskId = initialModel.taskId ?? null

	if (opts.preOwn) {
		const pre = await binding.coordinator.selectItem(EXPECTED_OWNER)
		if (pre.kind !== "committed") throw new Error("preOwn selection must commit")
	}

	// The before-state the host-owned IWAD path actually judges: captured AFTER
	// any model-driven pre-ownership, so it reflects what the runtime turn sees.
	const beforeModel = binding.coordinator.model()
	const beforeStateGenuineInitial = isGenuineInitialLedgerState(beforeModel)
	const initialDecision = selectUniqueInitialTarget(beforeModel)
	// C9 P1b: the COMPLETE real committed before-state snapshot (never constructed).
	const beforeStateProjection = c9Project(beforeModel)

	const ledgerTool = createTaskWorkLedgerTool(binding)
	let modelSelectProposals = 0
	let modelBreakdownProposals = 0
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalLedgerExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown, ...rest: unknown[]) => {
		const operation = (input as { operation?: string } | null)?.operation
		if (operation === "select") modelSelectProposals += 1
		if (operation === "propose_breakdown") modelBreakdownProposals += 1
		return originalLedgerExecute(input, ...rest)
	}

	const extraTools = await createVscodeExtraTools(mcpHubStub, {
		cwd: repoRoot,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: createVscodeRepositoryInspectionHost({
			authority,
			workspaceRoot: repoRoot,
			resolveActiveOwner: () => ({ sessionId: opts.sessionId, taskId: "iwad01c8-task" }),
			resolveWorkspaceTrust: () => true,
		}),
	})
	const inspectGitTool = (extraTools as AgentTool[]).find((tool) => tool.name === "inspect_git")
	if (!inspectGitTool) throw new Error("the REAL inspect_git tool must be registered by the production projection")
	let inspectGitExecutorEntries = 0
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalInspectExecute = (inspectGitTool as any).execute.bind(inspectGitTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(inspectGitTool as any).execute = async (input: unknown, ...rest: unknown[]) => {
		inspectGitExecutorEntries += 1
		return originalInspectExecute(input, ...rest)
	}

	// Transparent host-owned selection observer — captures the REAL returned
	// outcome + an INDEPENDENT committed readback at the receiving boundary.
	const coordinator = binding.coordinator
	const originalSelectItem = coordinator.selectItem.bind(coordinator)
	let hostAllocationCommits = 0
	// C11 (C10-2): the ACTUAL host-owned selection ATTEMPT, observed separately
	// from a successful commit. A non-committing (kernel-refused) genuine attempt
	// increments this and leaves `hostAllocationCommits` unchanged, so `attempted`
	// is never inferred solely from a successful commit.
	let hostAllocationAttempts = 0
	let returnedOutcome: ReturnedOutcome | null = null
	let independentReadback: IndependentReadback | null = null
	// biome-ignore lint/suspicious/noExplicitAny: observation wrapper on the production method
	;(coordinator as any).selectItem = (itemId: string, options?: { runtimeOwnedScheduling?: boolean }) => {
		const hostOwned = options?.runtimeOwnedScheduling === true
		const outcome = originalSelectItem(itemId, options)
		if (hostOwned) {
			// The attempt is counted at INVOCATION (before the outcome is known),
			// so a kernel refusal still records a real attempt.
			hostAllocationAttempts += 1
			void outcome.then(
				(result: {
					kind: string
					effect?: { kind?: string }
					model?: { activeItemId?: string | null; revision?: number; lastTransitionId?: string | null }
				}) => {
					if (result.kind === "committed") hostAllocationCommits += 1
					returnedOutcome = {
						requestedItemId: itemId,
						returnedKind: result.kind,
						returnedEffectKind: result.effect?.kind ?? null,
						returnedOwner: result.model?.activeItemId ?? null,
						returnedRevision: typeof result.model?.revision === "number" ? result.model.revision : null,
						returnedTransitionId: result.model?.lastTransitionId ?? null,
					}
					const readback = binding.coordinator.model()
					independentReadback = {
						owner: readback.activeItemId,
						revision: readback.revision,
						transitionId: readback.lastTransitionId ?? null,
					}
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
					? parallelBatch("c8-first-ledger", "c8-first-git")
					: toolCall("c8-first-git", "inspect_git", () => ({ operationId: INSPECT_OPERATION_ID }))
			}
			return finish("done")
		},
		(index) => {
			ownerAtProviderDispatch.push(binding.coordinator.model().activeItemId)
			revisionAtProviderDispatch.push(binding.coordinator.model().revision)
			if (index === 0) hostAllocationCommitsAtFirstDispatch = hostAllocationCommits
		},
	)

	const baseHooks: AgentRuntimeHooks = { beforeTool: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))
	const admissions: RuntimeRow["admissions"] = []
	const observingBeforeTool = async (context: unknown) => {
		const toolName = (context as { toolCall?: { toolName?: string } }).toolCall?.toolName ?? ""
		const ownerAtAdmission = binding.coordinator.model().activeItemId
		const result = await productionHooks.beforeTool?.(context as never)
		admissions.push({ toolName, skipped: result?.skip === true, ownerAtAdmission })
		return result
	}
	const hooks = { ...productionHooks, beforeTool: observingBeforeTool }

	const observedEvents: AgentRuntimeEvent[] = []
	// C9 P1b: the runtime's OWN canonical turn-start identity, observed at the
	// canonical seam BEFORE the host-owned initial allocation is judged. This is
	// an INDEPENDENT expected binding, never copied from the allocation receipt.
	let canonicalRunId: string | null = null
	let canonicalRound: number | null = null
	const wiring = {
		observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
			const event = envelope.event as AgentRuntimeEvent & {
				iteration?: number
				snapshot?: { runId?: string }
			}
			if (event.type === "run-started" && typeof event.snapshot?.runId === "string") {
				canonicalRunId = event.snapshot.runId
			}
			if (event.type === "turn-started") {
				if (canonicalRound === null && typeof event.iteration === "number") canonicalRound = event.iteration
				if (canonicalRunId === null && typeof event.snapshot?.runId === "string") canonicalRunId = event.snapshot.runId
			}
			observedEvents.push(event)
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

	await settleAfterRun(opts.sessionId, binding)

	const committed = binding.coordinator.model()
	const rootItem = committed.items.find((entry) => entry.itemId === EXPECTED_OWNER)
	const observations = getTaskWorkLedgerRuntimeObservations(opts.sessionId)
	const roundIdentity = rootItem?.chargedRoundIds[0] ? parseRoundIdentity(rootItem.chargedRoundIds[0]) : null
	// Explicit alias: the outcome is assigned inside the observer callback, so TS
	// control-flow would otherwise narrow the captured local to `null`.
	const receivingOutcome = returnedOutcome as ReturnedOutcome | null

	const row: RuntimeRow = {
		rowId: opts.rowId,
		evidenceClass: "SYNTHETIC_REAL_PRODUCTION_SEAM",
		variant: opts.variant,
		iwadRequested: opts.iwadOn,
		effectiveIwad,
		beforeStateGenuineInitial,
		selectedCandidate: initialDecision.kind === "unique" ? initialDecision.itemId : null,
		bindingIdentity: {
			sessionId: opts.sessionId,
			taskId,
			activation: activationEngineeringRevision,
			runId: roundIdentity?.runId ?? null,
			round: roundIdentity?.round ?? null,
		},
		returnedOutcome,
		independentReadback,
		hostAllocationCommitsAtFirstDispatch,
		hostAllocationCommitsAfterRun: hostAllocationCommits,
		hostAllocationAttempts,
		modelSelectProposals,
		modelBreakdownProposals,
		ownerAtProviderDispatch,
		revisionAtProviderDispatch,
		committedActiveItemId: committed.activeItemId,
		chargedRoundIds: rootItem?.chargedRoundIds ?? [],
		ownerlessRounds: observations?.ownerlessRounds ?? 0,
		admissions,
		inspectGitExecutorEntries,
		runtimeOutcome,
		unexpectedError,
		beforeStateProjection,
		// INDEPENDENT EXPECTED binding: real attach identity + the runtime's OWN
		// canonical run/round observed at the canonical seam.
		expectedBinding: {
			sessionId: opts.sessionId,
			taskId,
			activation: activationEngineeringRevision,
			runId: canonicalRunId,
			round: canonicalRound,
		},
		// ACTUAL RECEIVING binding: the authoritative returned transition identity
		// (sessionId bound by the commit) + the production charged-round identity.
		receivingBinding:
			receivingOutcome?.returnedTransitionId && roundIdentity
				? {
						sessionId: receivingOutcome.returnedTransitionId.split(":")[0] ?? null,
						taskId,
						activation: activationEngineeringRevision,
						runId: roundIdentity.runId,
						round: roundIdentity.round,
					}
				: roundIdentity
					? {
							sessionId: opts.sessionId,
							taskId,
							activation: activationEngineeringRevision,
							runId: roundIdentity.runId,
							round: roundIdentity.round,
						}
					: null,
	}
	observedRows.push(row)
	void observedEvents
	return row
}

// ---------------------------------------------------------------------------
// Real F4A — enabled, matching committed selection with real receiving evidence.
// ---------------------------------------------------------------------------

describe("IWAD-01-C8 R-F4A — enabled: real committed selection, independent readback agrees, owner present at first dispatch", () => {
	it("R-F4A-P1 incident-shaped parallel batch: returned outcome == independent readback == committed owner, revision advanced by a real commit", async () => {
		const row = await drive({
			rowId: "R-F4A-P1",
			sessionId: "SESSION-IWAD01C8-R-F4A-P1",
			iwadOn: true,
			variant: "parallel_control_and_git",
		})
		console.log("[IWAD01-C8][R-F4A-P1]", JSON.stringify(row, null, 2))

		expect(row.effectiveIwad).toBe(true)
		expect(row.beforeStateGenuineInitial).toBe(true)
		expect(row.selectedCandidate).toBe(EXPECTED_OWNER)

		expect(row.returnedOutcome).not.toBeNull()
		expect(row.returnedOutcome?.requestedItemId).toBe(EXPECTED_OWNER)
		expect(row.returnedOutcome?.returnedKind).toBe("committed")
		expect(row.returnedOutcome?.returnedOwner).toBe(EXPECTED_OWNER)
		expect(row.returnedOutcome?.returnedRevision).toBe(2)

		expect(row.independentReadback).not.toBeNull()
		expect(row.independentReadback?.owner).toBe(EXPECTED_OWNER)
		expect(row.independentReadback?.revision).toBe(row.returnedOutcome?.returnedRevision)
		expect(row.independentReadback?.transitionId).toBe(row.returnedOutcome?.returnedTransitionId)

		// A FRESH commit happened: revision advanced from 1 to 2.
		expect(row.independentReadback?.revision).toBeGreaterThan(1)

		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(1)
		expect(row.hostAllocationCommitsAfterRun).toBe(1)
		expect(row.modelSelectProposals).toBe(0)
		expect(row.modelBreakdownProposals).toBe(0)

		expect(row.ownerAtProviderDispatch[0]).toBe(EXPECTED_OWNER)
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(false)
		expect(gitAdmission?.ownerAtAdmission).toBe(EXPECTED_OWNER)

		expect(row.inspectGitExecutorEntries).toBe(1)
		expect(row.chargedRoundIds.length).toBeGreaterThanOrEqual(1)
		expect(row.chargedRoundIds[0]).toContain(":turn:1")
		expect(row.ownerlessRounds).toBe(0)
		expect(row.runtimeOutcome).toBe("returned")
	})

	it("R-F4A-P2 inspect_git only: the same real receiving agreement", async () => {
		const row = await drive({
			rowId: "R-F4A-P2",
			sessionId: "SESSION-IWAD01C8-R-F4A-P2",
			iwadOn: true,
			variant: "inspect_git_only",
		})
		console.log("[IWAD01-C8][R-F4A-P2]", JSON.stringify(row, null, 2))

		expect(row.returnedOutcome?.returnedKind).toBe("committed")
		expect(row.returnedOutcome?.returnedOwner).toBe(EXPECTED_OWNER)
		expect(row.independentReadback?.owner).toBe(EXPECTED_OWNER)
		expect(row.independentReadback?.revision).toBe(row.returnedOutcome?.returnedRevision)
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(1)
		expect(row.ownerAtProviderDispatch[0]).toBe(EXPECTED_OWNER)
		expect(row.inspectGitExecutorEntries).toBe(1)
		expect(row.ownerlessRounds).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// Real F4C-bind — real bound identity; committed selection binds this session.
// ---------------------------------------------------------------------------

describe("IWAD-01-C8 R-F4C-bind — real bound identity / no cross-allocation", () => {
	it("the returned outcome's binding (session/task/activation/run/round) is real and the committed transition binds this session", async () => {
		const row = await drive({
			rowId: "R-F4C-bind",
			sessionId: "SESSION-IWAD01C8-R-F4C-bind",
			iwadOn: true,
			variant: "inspect_git_only",
		})
		console.log("[IWAD01-C8][R-F4C-bind]", JSON.stringify(row, null, 2))

		expect(row.bindingIdentity.sessionId).toBe("SESSION-IWAD01C8-R-F4C-bind")
		expect(row.bindingIdentity.taskId).not.toBeNull()
		expect(row.bindingIdentity.activation).toBeGreaterThanOrEqual(1)
		expect(row.bindingIdentity.runId).not.toBeNull()
		expect(row.bindingIdentity.round).toBe(1)

		expect(row.returnedOutcome?.returnedTransitionId?.startsWith("SESSION-IWAD01C8-R-F4C-bind:")).toBe(true)
		expect(row.independentReadback?.transitionId).toBe(row.returnedOutcome?.returnedTransitionId)
		expect(row.independentReadback?.owner).toBe(EXPECTED_OWNER)
	})
})

// ---------------------------------------------------------------------------
// Real F4D-owned — already-owned: IWAD conserves the owner, no new credit.
// ---------------------------------------------------------------------------

describe("IWAD-01-C8 R-F4D-owned — already owned: no IWAD reassignment or new credit", () => {
	it("a pre-owned task: the host-owned IWAD path makes NO new initial allocation, owner conserved", async () => {
		const row = await drive({
			rowId: "R-F4D-owned",
			sessionId: "SESSION-IWAD01C8-R-F4D-owned",
			iwadOn: true,
			variant: "inspect_git_only",
			preOwn: true,
		})
		console.log("[IWAD01-C8][R-F4D-owned]", JSON.stringify(row, null, 2))

		expect(row.beforeStateGenuineInitial).toBe(false)
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(0)
		expect(row.hostAllocationCommitsAfterRun).toBe(0)
		expect(row.returnedOutcome).toBeNull()
		expect(row.independentReadback).toBeNull()
		expect(row.committedActiveItemId).toBe(EXPECTED_OWNER)
		expect(row.ownerAtProviderDispatch[0]).toBe(EXPECTED_OWNER)
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// Real N1/N2 — disabled: no initial allocation, ownerless denial, zero executor.
// ---------------------------------------------------------------------------

describe("IWAD-01-C8 R-N1/N2 — disabled: no initial allocation, ownerless denial, zero executor", () => {
	it("R-N1 incident-shaped parallel batch with IWAD OFF", async () => {
		const row = await drive({
			rowId: "R-N1",
			sessionId: "SESSION-IWAD01C8-R-N1",
			iwadOn: false,
			variant: "parallel_control_and_git",
		})
		console.log("[IWAD01-C8][R-N1]", JSON.stringify(row, null, 2))

		expect(row.effectiveIwad).toBe(false)
		expect(row.returnedOutcome).toBeNull()
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(0)
		expect(row.ownerAtProviderDispatch[0]).toBeNull()
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(true)
		expect(row.inspectGitExecutorEntries).toBe(0)
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.ownerlessRounds).toBeGreaterThanOrEqual(1)
		expect(row.committedActiveItemId).toBeNull()
		void TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX
	})

	it("R-N2 inspect_git only with IWAD OFF", async () => {
		const row = await drive({
			rowId: "R-N2",
			sessionId: "SESSION-IWAD01C8-R-N2",
			iwadOn: false,
			variant: "inspect_git_only",
		})
		console.log("[IWAD01-C8][R-N2]", JSON.stringify(row, null, 2))

		expect(row.effectiveIwad).toBe(false)
		expect(row.returnedOutcome).toBeNull()
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(0)
		expect(row.ownerAtProviderDispatch[0]).toBeNull()
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(true)
		expect(row.inspectGitExecutorEntries).toBe(0)
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.ownerlessRounds).toBeGreaterThanOrEqual(1)
	})
})

afterAll(() => {
	writeRowsIfRequested()
})
