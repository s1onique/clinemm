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
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerRuntimeObservations,
	isGenuineInitialLedgerState,
	selectUniqueInitialTarget,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"
import { createVscodeExtraTools } from "../vscode-runtime-builder"

const OBJECTIVE = "IWAD-01-C8/C14: real-seam F4 receiving observation witness."
const INSPECT_OPERATION_ID = "repo-identity-1"
const EXPECTED_OWNER = "root"
const KERNEL_PATH = resolveTaskWorkLedgerKernelPath()

// The independent declared ordered runtime roster (frozen BEFORE any run).
// C14 retains the SIX C8/C11 positive baseline rows in their exact original
// order and appends the declared F4B refusal/at-most-once and F4C binding-negative
// rows. Never derived from captured output.
const DECLARED_ROSTER: readonly string[] = [
	"R-F4A-P1",
	"R-F4A-P2",
	"R-F4C-bind",
	"R-F4D-owned",
	"R-N1",
	"R-N2",
	// F4B — refusal and latch/replay
	"R-F4B-refusal",
	"R-F4B-repeat-same-round",
	"R-F4B-repeat-next-round",
	"R-F4B-positive-replay",
	// F4C — independent identity / stale-foreign / cancel
	"R-F4C-independent-bindings",
	"R-F4C-stale-foreign",
	"R-F4C-cancel",
]

// C14 — SEPARATELY DECLARED invalid qualification receipt controls. These are
// MATHEMATICAL / QUALIFICATION controls with explicitly synthetic receipt inputs
// over a REAL committed before-state projection. They are NOT production
// commits and are never presented as runtime evidence.
const DECLARED_SYNTHETIC_ROSTER: readonly string[] = [
	"R-F4CQ-absent-binding",
	"R-F4CQ-foreign-binding",
	"R-F4CQ-stale-binding",
	"R-F4CQ-wrong-proposed",
	"R-F4CQ-outcome-owner-mismatch",
	"R-F4CQ-readback-owner-mismatch",
	"R-F4CQ-readback-revision-mismatch",
	"R-F4CQ-refused-vs-committed",
]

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

type EvidenceClass = "SYNTHETIC_REAL_PRODUCTION_SEAM" | "SYNTHETIC_RECEIVING_CONTROL" | "SYNTHETIC_INVALID_RECEIPT"

interface ReturnedOutcome {
	readonly requestedItemId: string
	readonly returnedKind: string
	readonly returnedViolation: string | null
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
	readonly evidenceClass: EvidenceClass
	readonly caseLabel: string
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
	/**
	 * C14 — the latch state BEFORE this row's consideration, observed from the
	 * actual production activation boundary (fresh activation => false; a repeated
	 * boundary after a prior consideration => true). It is the `AllocState.attempted`
	 * input the compiled C7 oracle consumes — never hardcoded false for replays.
	 */
	readonly latchBefore: boolean
	/**
	 * C14 — the latch state AFTER this row's consideration, established from
	 * observed behaviour (attempt invocation, or zero new attempts on a repeated
	 * delivery while genuine eligibility and activation are conserved). Never
	 * inferred from a successful commit.
	 */
	readonly latchAfter: boolean
	readonly latchBasis: string
	/** C15 — the latch fields are justified BEHAVIOURAL INFERENCE, never a private host read. */
	readonly latchInferenceClass: string
	/** C15 — true when THIS consideration produced NO receiving (e.g. a later turn). */
	readonly receivingAbsentForConsideration: boolean
	/**
	 * C14 — attempts attributable to THIS row's consideration boundary (for a
	 * replay: the delta across the repeated delivery; for a subsequent turn: the
	 * attempts on that turn; otherwise the attempts of the consideration).
	 */
	readonly initialAllocationAttemptsThisConsideration: number
	readonly initialAllocationCommitsThisConsideration: number
	readonly modelSelectProposals: number
	readonly modelBreakdownProposals: number
	readonly ownerAtProviderDispatch: Array<string | null>
	readonly revisionAtProviderDispatch: number[]
	readonly committedActiveItemId: string | null
	readonly chargedRoundIds: string[]
	readonly ownerlessRounds: number
	readonly ownerlessRoundObservations: number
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
	/** C14 — bounded scenario observations (replay, companion, foreign probe, premises). */
	readonly extraObservations: Record<string, unknown>
}

/**
 * C14 — a SEPARATELY DECLARED invalid qualification receipt control row. It is a
 * mathematical control over a REAL committed before-state projection with an
 * explicitly SYNTHETIC receipt. Never a production commit.
 */
interface SyntheticReceiptControlRow {
	readonly rowId: string
	readonly evidenceClass: "SYNTHETIC_INVALID_RECEIPT"
	readonly caseLabel: string
	readonly controlKind: string
	readonly effectiveIwad: boolean
	readonly beforeStateGenuineInitial: boolean
	readonly selectedCandidate: string | null
	readonly beforeStateProjection: C9SnapshotProjection
	readonly expectedBinding: ObservedBinding
	readonly syntheticReceipt: {
		readonly bind: ObservedBinding
		readonly proposed: string
		readonly disposition: "committed" | "refused"
		readonly outcomeOwner: string | null
		readonly outcomeRevision: number
		readonly readbackOwner: string | null
		readonly readbackRevision: number
	}
	readonly syntheticBasis: string
}

const observedRows: RuntimeRow[] = []
const observedSyntheticRows: SyntheticReceiptControlRow[] = []

const C14_CORPUS_SCHEMA = "iwad01c14.runtime.corpus.v1"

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
	const syntheticRoster = observedSyntheticRows.map((row) => row.rowId)
	if (JSON.stringify(syntheticRoster) !== JSON.stringify(DECLARED_SYNTHETIC_ROSTER)) {
		throw new Error(
			`refusing to export a corpus whose synthetic roster ${JSON.stringify(syntheticRoster)} does not match ${JSON.stringify(DECLARED_SYNTHETIC_ROSTER)}`,
		)
	}
	const document = {
		schema: C14_CORPUS_SCHEMA,
		declaredRoster: DECLARED_ROSTER,
		rows: observedRows,
		declaredSyntheticRoster: DECLARED_SYNTHETIC_ROSTER,
		syntheticRows: observedSyntheticRows,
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
	readonly evidenceClass?: EvidenceClass
	readonly caseLabel?: string
	readonly latchBefore?: boolean
	readonly latchBasis?: string
	readonly refusalControl?: boolean
	readonly preCancel?: boolean
	readonly restoreActivation?: boolean
	readonly considerationAttemptScope?: "total" | "replay-delta" | "after-first-turn"
	readonly replayFeed?: boolean
	readonly foreignProbeSessionId?: string
	readonly companionSessionId?: string
	readonly refusalPremise?: unknown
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

	const attachInput = {
		sessionId: opts.sessionId,
		objective: OBJECTIVE,
		mode: "act" as const,
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [repoRoot],
	}
	let binding = await attachTaskWorkLedgerForStartedSession(attachInput)
	if (!binding) throw new Error("the witness requires an attached TWL binding")
	attachedSessions.add(opts.sessionId)

	// C14 — REAL restore activation: dispose the fresh binding and re-attach over
	// the SAME durable sidecar. The kernel restores the revision-1 snapshot with
	// the `restore_snapshot` transition identity and suspended=true.
	if (opts.restoreActivation) {
		disposeTaskWorkLedgerBinding(opts.sessionId)
		const restored = await attachTaskWorkLedgerForStartedSession(attachInput)
		if (!restored) throw new Error("the witness requires a restored TWL binding")
		binding = restored
		attachedSessions.add(opts.sessionId)
	}

	// C14 — a SECOND, distinct attached session (independent binding).
	let companionBinding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>> | null = null
	let companionBefore: string | null = null
	if (opts.companionSessionId) {
		companionBinding = await attachTaskWorkLedgerForStartedSession({
			sessionId: opts.companionSessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [repoRoot],
		})
		if (!companionBinding) throw new Error("the witness requires the companion TWL binding")
		attachedSessions.add(opts.companionSessionId)
		companionBefore = JSON.stringify(companionBinding.coordinator.model())
	}

	// C14 — REAL cancellation/terminal transition before the turn.
	if (opts.preCancel) {
		const cancelled = await binding.coordinator.cancel("operator cancelled")
		if (cancelled.kind !== "committed") throw new Error("preCancel cancel must commit")
	}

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
	// C14 — the runtime's own turn identity at the moment a host-owned attempt is
	// invoked (recorded by a direct runtime listener registered BEFORE the
	// canonical subscription). This is the receiving call's own turn context,
	// independent of the expected binding captured later.
	let currentTurn: { runId: string | null; round: number | null } = { runId: null, round: null }
	interface AttemptContext {
		readonly requestedItemId: string
		readonly runId: string | null
		readonly round: number | null
		readonly hostOwned: boolean
	}
	const attemptContexts: AttemptContext[] = []
	const attemptsByTurn: Record<string, number> = {}
	// C15 — PER-TURN receiving observations. A later canonical turn's no-attempt
	// consideration must be distinguishable from the FIRST turn's original receipt.
	const returnedByTurn: Record<string, ReturnedOutcome | null> = {}
	const readbackByTurn: Record<string, IndependentReadback | null> = {}
	const commitsByTurn: Record<string, number> = {}
	// C15 — actual canonical turn-start identities observed at the canonical seam,
	// in order (independently observed, never derived from the allocation receipt).
	const canonicalTurnIdentities: Array<{ runId: string | null; round: number | null }> = []
	// C15 — the ACTUAL pre-state at each canonical turn consideration (captured by
	// the raw listener BEFORE the production round feed for that turn runs).
	const turnPreStates: Record<string, C9SnapshotProjection> = {}
	const turnPreGenuine: Record<string, boolean> = {}
	const turnPreSelected: Record<string, string | null> = {}
	const turnKey = (t: { runId: string | null; round: number | null }): string => `${t.runId ?? ""}#${t.round ?? ""}`
	// C15 — a NAMED observer wrapper, so its identity can be PROVEN stable across
	// the run AND the replay. (C14 restored `selectItem` BEFORE the replay, which
	// made a selection made during the replay unobservable.)
	const selectionObserverWrapper = (itemId: string, options?: { runtimeOwnedScheduling?: boolean }) => {
		const hostOwned = options?.runtimeOwnedScheduling === true
		// C15 — the invocation-time turn key, captured BEFORE any await so that the
		// async outcome handler attributes the result to THIS invocation's turn.
		const key = turnKey(currentTurn)
		if (hostOwned) {
			// The attempt is counted at INVOCATION (before the outcome is known),
			// so a kernel refusal still records a real attempt.
			hostAllocationAttempts += 1
			attemptContexts.push({ requestedItemId: itemId, runId: currentTurn.runId, round: currentTurn.round, hostOwned })
			attemptsByTurn[key] = (attemptsByTurn[key] ?? 0) + 1
			commitsByTurn[key] = (commitsByTurn[key] ?? 0) + 0
			if (opts.refusalControl) {
				// C14 — TEST-ONLY SYNTHETIC REFUSAL RECEIVING CONTROL at the existing
				// transparent selectItem DI wrapper. The real incumbent response
				// SHAPE is returned over the CURRENT committed snapshot (ownerless,
				// unchanged revision) and the production kernel is NOT called: no
				// committed state is mutated and no fake commit is produced.
				const snapshot = binding.coordinator.model()
				returnedOutcome = {
					requestedItemId: itemId,
					returnedKind: "refused",
					returnedViolation: "synthetic_receiving_control_refusal_at_selectItem_DI_wrapper",
					returnedEffectKind: null,
					returnedOwner: snapshot.activeItemId ?? null,
					returnedRevision: snapshot.revision,
					returnedTransitionId: snapshot.lastTransitionId ?? null,
				}
				independentReadback = {
					owner: snapshot.activeItemId,
					revision: snapshot.revision,
					transitionId: snapshot.lastTransitionId ?? null,
				}
				// C15 — per-turn receiving record for THIS latent consideration's turn.
				returnedByTurn[key] = returnedOutcome
				readbackByTurn[key] = independentReadback
				return Promise.resolve({
					kind: "refused",
					violation: "synthetic_receiving_control_refusal_at_selectItem_DI_wrapper",
					model: snapshot,
					projection: binding.coordinator.operatorProjection(),
				})
			}
		}
		const outcome = originalSelectItem(itemId, options)
		if (hostOwned) {
			void outcome.then(
				(result: {
					kind: string
					violation?: string
					effect?: { kind?: string }
					model?: { activeItemId?: string | null; revision?: number; lastTransitionId?: string | null }
				}) => {
					if (result.kind === "committed") {
						hostAllocationCommits += 1
						commitsByTurn[key] = (commitsByTurn[key] ?? 0) + 1
					}
					returnedOutcome = {
						requestedItemId: itemId,
						returnedKind: result.kind,
						returnedViolation: typeof result.violation === "string" ? result.violation : null,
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
					// C15 — per-turn receiving record for THIS consideration's turn.
					returnedByTurn[key] = returnedOutcome
					readbackByTurn[key] = independentReadback
				},
				() => undefined,
			)
		}
		return outcome
	}
	// C15 — install the NAMED transparent observer on the production method. It is
	// restored in the OUTER finally that covers the run, the settle AND the replay.
	// biome-ignore lint/suspicious/noExplicitAny: install the transparent observer on the production method
	;(coordinator as any).selectItem = selectionObserverWrapper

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
	let turnStartedDeliveries = 0
	let canonicalTurnStartedObserved = 0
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
				if (canonicalTurnStartedObserved === 0 && canonicalRound === null && typeof event.iteration === "number") {
					canonicalRound = event.iteration
				}
				canonicalTurnStartedObserved += 1
				if (canonicalRunId === null && typeof event.snapshot?.runId === "string") canonicalRunId = event.snapshot.runId
				// C15 — record EVERY canonical turn-start identity (in order), so a
				// LATER turn's identity is an actual observed identity (not the pinned
				// first round). `event.iteration` is the runtime's own turn ordinal.
				canonicalTurnIdentities.push({
					runId: typeof event.snapshot?.runId === "string" ? event.snapshot.runId : canonicalRunId,
					round: typeof event.iteration === "number" ? event.iteration : null,
				})
			}
			observedEvents.push(event)
		},
	} as never

	let runtimeOutcome: "returned" | "threw" = "returned"
	let unexpectedError: string | null = null
	let unsubscribe: () => void = () => undefined
	let rawOff: () => void = () => undefined
	// C15 — the transparent observer MUST stay installed across the run, the
	// settle AND the replay. (C14 restored `selectItem` BEFORE the replay, which
	// made a selection made during the replay unobservable.) The exact production
	// method is restored in the OUTER finally below, which covers run + settle +
	// replay even on an exception.
	let replayObservation: Record<string, unknown> | null = null
	try {
		try {
			const { AgentRuntime } = await import("@cline/agents")
			// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
			const runtime = new (AgentRuntime as any)({
				model,
				tools: [ledgerTool, inspectGitTool],
				hooks,
				sessionId: opts.sessionId,
			})
			// C14 — direct raw runtime listener registered BEFORE the canonical
			// subscription, so the receiving call's turn identity is captured at the
			// moment a host-owned attempt is invoked (independent of the expected
			// binding captured later at the canonical seam).
			// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
			rawOff = (runtime as any).subscribe((event: AgentRuntimeEvent) => {
				const e = event as AgentRuntimeEvent & { iteration?: number; snapshot?: { runId?: string } }
				if (e.type === "run-started" && typeof e.snapshot?.runId === "string") {
					currentTurn = { runId: e.snapshot.runId, round: null }
				}
				if (e.type === "turn-started") {
					const runId = typeof e.snapshot?.runId === "string" ? e.snapshot.runId : currentTurn.runId
					const round = typeof e.iteration === "number" ? e.iteration : null
					currentTurn = { runId, round }
					turnStartedDeliveries += 1
					// C15 — the ACTUAL pre-state at THIS canonical turn's consideration,
					// captured BEFORE the production round feed for this turn runs. (The
					// raw listener is registered before the canonical subscription.)
					const tk = turnKey({ runId, round })
					try {
						const preModel = binding.coordinator.model()
						turnPreStates[tk] = c9Project(preModel)
						turnPreGenuine[tk] = isGenuineInitialLedgerState(preModel)
						const decision = selectUniqueInitialTarget(preModel)
						turnPreSelected[tk] = decision.kind === "unique" ? decision.itemId : null
					} catch {
						// A turn whose pre-state cannot be read contributes no stage pre-state.
					}
				}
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
			rawOff()
		}

		await settleAfterRun(opts.sessionId, binding)

		// C14/C15 — REPLAY: re-deliver the SAME activation/run/round identity through
		// the ACTUAL production round-feed function the canonical `turn-started`
		// subscription calls (`feedTaskWorkLedgerRuntimeRound`). The repeated
		// delivery is measured as a delta across the actual call, WITH THE OBSERVER
		// STILL INSTALLED.
		if (opts.replayFeed) {
			// C15 — PROVE the observation window is active BEFORE measuring: the
			// installed production method IS our named wrapper (actual method
			// identity), and that wrapper has already observed a legitimate invocation
			// (the genuine first attempt). No production retry is invented.
			const observerInstalledAtReplayStart =
				// biome-ignore lint/suspicious/noExplicitAny: observe the installed method identity
				(coordinator as any).selectItem === selectionObserverWrapper
			const wrapperObservedLegitimateInvocation = hostAllocationAttempts > 0
			const beforeAttempts = hostAllocationAttempts
			const beforeCommits = hostAllocationCommits
			const beforeCharged = JSON.stringify(binding.coordinator.model().items.map((entry) => [...entry.chargedRoundIds]))
			const beforeStateProjectionAtReplay = c9Project(binding.coordinator.model())
			const replayIdentity = { runId: canonicalRunId, round: canonicalRound }
			const disposition = await Promise.resolve(
				feedTaskWorkLedgerRuntimeRound(opts.sessionId, replayIdentity.round ?? 1, replayIdentity.runId ?? undefined),
			)
			await settleAfterRun(opts.sessionId, binding)
			const observerInstalledAtReplayEnd =
				// biome-ignore lint/suspicious/noExplicitAny: observe the installed method identity
				(coordinator as any).selectItem === selectionObserverWrapper
			const afterCharged = JSON.stringify(binding.coordinator.model().items.map((entry) => [...entry.chargedRoundIds]))
			replayObservation = {
				observerInstalledAtReplayStart,
				observerInstalledAtReplayEnd,
				wrapperObservedLegitimateInvocation,
				stateBeforeReplay: beforeStateProjectionAtReplay,
				stateAfterReplay: c9Project(binding.coordinator.model()),
				replayIdentity,
				disposition:
					disposition === null
						? null
						: {
								charged: disposition.charged,
								quantumAdvanced: disposition.quantumAdvanced ?? null,
								reason: disposition.reason ?? null,
							},
				attemptsDelta: hostAllocationAttempts - beforeAttempts,
				commitsDelta: hostAllocationCommits - beforeCommits,
				chargedRoundsBefore: JSON.parse(beforeCharged) as unknown,
				chargedRoundsAfter: JSON.parse(afterCharged) as unknown,
			}
		}
	} finally {
		// C15 — restore the EXACT production method, covering run + settle + replay.
		// biome-ignore lint/suspicious/noExplicitAny: restore the production method
		;(coordinator as any).selectItem = originalSelectItem
	}

	const committed = binding.coordinator.model()
	const rootItem = committed.items.find((entry) => entry.itemId === EXPECTED_OWNER)
	const observations = getTaskWorkLedgerRuntimeObservations(opts.sessionId)
	const roundIdentity = rootItem?.chargedRoundIds[0] ? parseRoundIdentity(rootItem.chargedRoundIds[0]) : null
	// Explicit alias: the outcome is assigned inside the observer callback, so TS
	// control-flow would otherwise narrow the captured local to `null`.
	const receivingOutcome = returnedOutcome as ReturnedOutcome | null

	// C14 — an independent companion binding (second session) observed before AND
	// after this session's turn: its ledger must be structurally untouched.
	let companionObservation: Record<string, unknown> | null = null
	if (companionBinding && opts.companionSessionId) {
		const after = companionBinding.coordinator.model()
		const companionRoot = after.items.find((entry) => entry.itemId === EXPECTED_OWNER)
		companionObservation = {
			sessionId: opts.companionSessionId,
			taskId: after.taskId ?? null,
			activation: companionBinding.coordinator.engineeringRevisionValue(),
			lastTransitionId: after.lastTransitionId ?? null,
			revisionBefore: (JSON.parse(companionBefore ?? "{}") as { revision?: number }).revision ?? null,
			revisionAfter: after.revision,
			stateUnchanged: companionBefore === JSON.stringify(after),
			activeItemIdAfter: after.activeItemId,
			chargedRoundIdsAfter: companionRoot?.chargedRoundIds ?? [],
			ownerlessRounds: getTaskWorkLedgerRuntimeObservations(opts.companionSessionId)?.ownerlessRounds ?? null,
		}
	}

	// C14 — an executable FOREIGN-SESSION registry boundary negative: the actual
	// production round-feed function keyed by a never-attached session identity
	// must reject the delivery and leave the attached session's state untouched.
	let foreignProbe: Record<string, unknown> | null = null
	if (opts.foreignProbeSessionId) {
		const beforeForeign = JSON.stringify(binding.coordinator.model())
		const foreignFeedResult = await Promise.resolve(
			feedTaskWorkLedgerRuntimeRound(opts.foreignProbeSessionId, 1, "run_FOREIGN_IDENTITY_MISMATCH"),
		)
		const afterForeign = JSON.stringify(binding.coordinator.model())
		foreignProbe = {
			foreignSessionId: opts.foreignProbeSessionId,
			resultIsNull: foreignFeedResult === null,
			result: foreignFeedResult === null ? null : (foreignFeedResult as unknown),
			attachedSessionStateUnchanged: beforeForeign === afterForeign,
			attachedSessionActiveItemId: binding.coordinator.model().activeItemId,
			attachedSessionRevision: binding.coordinator.model().revision,
		}
	}

	// C14/C15 — attempt attribution for THIS row's consideration boundary.
	const scope = opts.considerationAttemptScope ?? "total"
	// C15 — the ACTUAL canonical turn identity this row's consideration models. For
	// a NEXT-round consideration ("after-first-turn") it is the ACTUAL later
	// canonical turn identity — never the pinned first round. Otherwise it is the
	// canonical first-turn identity.
	const firstCanonicalTurn = canonicalTurnIdentities.length > 0 ? canonicalTurnIdentities[0]! : null
	const lastCanonicalTurn =
		canonicalTurnIdentities.length > 0 ? canonicalTurnIdentities[canonicalTurnIdentities.length - 1]! : null
	const consideredCanonicalTurn = scope === "after-first-turn" ? lastCanonicalTurn : firstCanonicalTurn
	const consideredTurnKey = consideredCanonicalTurn ? turnKey(consideredCanonicalTurn) : null
	// C15 — a NEXT-round consideration had NO host attempt on THAT turn (observer
	// active), so it carries NO receiving evidence on this consideration.
	const receivingAbsentForConsideration = scope === "after-first-turn"
	let attemptsThisConsideration: number
	let commitsThisConsideration: number
	if (scope === "replay-delta") {
		attemptsThisConsideration = Number((replayObservation?.attemptsDelta as number | undefined) ?? 0)
		commitsThisConsideration = Number((replayObservation?.commitsDelta as number | undefined) ?? 0)
	} else if (scope === "after-first-turn") {
		attemptsThisConsideration = consideredTurnKey !== null ? (attemptsByTurn[consideredTurnKey] ?? 0) : 0
		commitsThisConsideration = consideredTurnKey !== null ? (commitsByTurn[consideredTurnKey] ?? 0) : 0
	} else {
		attemptsThisConsideration = hostAllocationAttempts
		commitsThisConsideration = hostAllocationCommits
	}
	// C15 — the latch fields are JUSTIFIED BEHAVIOURAL INFERENCE, not a private
	// direct read of host state: `latchBefore` is the historical premise supplied
	// by the scenario (the frozen host sets `initialAllocationAttempted = true`
	// BEFORE the await at session-host.ts:6143, and a refusal never retries);
	// `latchAfter` is the inference that the latch is now set, established from the
	// observed consideration (a real attempt invocation, or zero new attempts while
	// genuine eligibility and activation are conserved). Never derived from commit
	// counts or oracle output.
	const latchInferenceClass = "BEHAVIORAL_INFERENCE_NOT_PRIVATE_HOST_READ"
	const latchBefore = opts.latchBefore === true
	const latchAfter = latchBefore || attemptsThisConsideration > 0
	const latchBasis =
		opts.latchBasis ??
		(latchBefore
			? "pre_latched_boundary_conserved_observed"
			: attemptsThisConsideration > 0
				? "host_initial_consideration_attempt_observed_at_invocation"
				: "no_attempt_observed_on_this_consideration")

	// C14 — RECEIVING binding. The authoritative returned transition identity plus
	// the production charged-round identity (positive rows), or — when the attempt
	// was refused/non-committing — the ACTUAL attempt's own turn context captured
	// at the call (session from the returned snapshot transition identity). The
	// EXPECTED binding is never substituted.
	const firstAttemptContext = attemptContexts.length > 0 ? attemptContexts[0]! : null
	const attemptReceiving: ObservedBinding | null =
		receivingOutcome && firstAttemptContext
			? {
					sessionId: receivingOutcome.returnedTransitionId
						? (receivingOutcome.returnedTransitionId.split(":")[0] ?? null)
						: opts.sessionId,
					taskId,
					activation: activationEngineeringRevision,
					runId: firstAttemptContext.runId,
					round: firstAttemptContext.round,
				}
			: null
	const receivingBindingComputed: ObservedBinding | null =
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
				: attemptReceiving
	// C15 — a NEXT-round consideration had NO receiving; its receiving binding is
	// ABSENT (never the original first-turn receipt).
	const receivingBinding: ObservedBinding | null = receivingAbsentForConsideration ? null : receivingBindingComputed

	// C15 — STAGE-SPECIFIC before projection for the modelled consideration. For a
	// NEXT-round consideration this is the ACTUAL pre-state captured at that
	// canonical turn (not the pre-run image).
	const stagePreProjection =
		receivingAbsentForConsideration && consideredTurnKey !== null ? (turnPreStates[consideredTurnKey] ?? null) : null
	const rowBeforeStateProjection = stagePreProjection ?? beforeStateProjection
	const rowBeforeStateGenuineInitial =
		receivingAbsentForConsideration && consideredTurnKey !== null
			? (turnPreGenuine[consideredTurnKey] ?? beforeStateGenuineInitial)
			: beforeStateGenuineInitial
	const rowSelectedCandidate =
		receivingAbsentForConsideration && consideredTurnKey !== null
			? (turnPreSelected[consideredTurnKey] ?? null)
			: initialDecision.kind === "unique"
				? initialDecision.itemId
				: null

	const extraObservations: Record<string, unknown> = {
		attemptContexts,
		attemptsByTurn,
		returnedByTurn,
		readbackByTurn,
		commitsByTurn,
		canonicalTurnIdentities,
		turnPreStates,
		turnPreGenuine,
		turnPreSelected,
		turnStartedDeliveries,
		canonicalTurnStartedObserved,
		observedEventTypes: observedEvents.map((entry) => entry.type),
		replay: replayObservation,
		companion: companionObservation,
		foreignProbe,
		refusalPremise: opts.refusalPremise ?? null,
	}

	const row: RuntimeRow = {
		rowId: opts.rowId,
		evidenceClass: opts.evidenceClass ?? "SYNTHETIC_REAL_PRODUCTION_SEAM",
		caseLabel: opts.caseLabel ?? `${opts.rowId}: real production seam observation`,
		variant: opts.variant,
		iwadRequested: opts.iwadOn,
		effectiveIwad,
		beforeStateGenuineInitial: rowBeforeStateGenuineInitial,
		selectedCandidate: rowSelectedCandidate,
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
		latchBefore,
		latchAfter,
		latchBasis,
		latchInferenceClass,
		receivingAbsentForConsideration,
		initialAllocationAttemptsThisConsideration: attemptsThisConsideration,
		initialAllocationCommitsThisConsideration: commitsThisConsideration,
		modelSelectProposals,
		modelBreakdownProposals,
		ownerAtProviderDispatch,
		revisionAtProviderDispatch,
		committedActiveItemId: committed.activeItemId,
		chargedRoundIds: rootItem?.chargedRoundIds ?? [],
		ownerlessRounds: observations?.ownerlessRounds ?? 0,
		ownerlessRoundObservations: observations?.ownerlessRoundObservations ?? 0,
		admissions,
		inspectGitExecutorEntries,
		runtimeOutcome,
		unexpectedError,
		beforeStateProjection: rowBeforeStateProjection,
		// INDEPENDENT EXPECTED binding: real attach identity + the runtime's OWN
		// canonical run/round observed at the canonical seam. For a NEXT-round
		// consideration (C15) this is the ACTUAL later canonical turn identity.
		expectedBinding: {
			sessionId: opts.sessionId,
			taskId,
			activation: activationEngineeringRevision,
			runId: consideredCanonicalTurn ? consideredCanonicalTurn.runId : canonicalRunId,
			round: consideredCanonicalTurn ? consideredCanonicalTurn.round : canonicalRound,
		},
		receivingBinding,
		extraObservations,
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

// ---------------------------------------------------------------------------
// C14 — REAL KERNEL REFUSAL PREMISE (incumbent C5 R8b shape) + selection
// constraint. An unresolved-dependency candidate is REFUSED by the real kernel
// and commits nothing; the frozen selector EXCLUDES such a candidate, which is
// why a real IWAD refusal at the unique-candidate seam is not naturally
// representable. Both facts are observed, not assumed.
// ---------------------------------------------------------------------------
async function realKernelRefusalPremise(): Promise<Record<string, unknown>> {
	const probeSession = "SESSION-IWAD01C14-PREMISE-REFUSAL"
	const ledger = await TaskWorkLedgerCoordinator.open({
		sessionId: probeSession,
		taskId: probeSession,
		objective: "IWAD-01-C14 premise: real kernel refusal over an unresolved dependency.",
		completionCondition: null,
		roundLimit: 8,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
		items: [
			{ itemId: "spec-a", parentItemId: "root", title: "spec a", dependencies: ["spec-b"] },
			{ itemId: "spec-b", parentItemId: "root", title: "spec b" },
		],
	})
	try {
		const before = ledger.model()
		const decision = selectUniqueInitialTarget(before)
		const outcome = await ledger.selectItem("spec-a")
		const after = ledger.model()
		return {
			evidenceClass: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			operation: "coordinator.selectItem(spec-a) over an unresolved dependency",
			beforeRevision: before.revision,
			beforeActiveItemId: before.activeItemId,
			beforeGenuineInitial: isGenuineInitialLedgerState(before),
			selectionConstraint: decision,
			outcomeKind: outcome.kind,
			violation: outcome.kind === "refused" ? outcome.violation : null,
			afterRevision: after.revision,
			afterActiveItemId: after.activeItemId,
			afterGenuineInitial: isGenuineInitialLedgerState(after),
			afterLastTransitionId: after.lastTransitionId ?? null,
		}
	} finally {
		ledger.dispose()
	}
}

// ---------------------------------------------------------------------------
// C14 F4B — refusal and latch/replay.
// ---------------------------------------------------------------------------

describe("IWAD-01-C14 F4B — refusal and latch/at-most-once", () => {
	it("R-F4B-refusal: real IWAD unique initial attempt refused (test-only synthetic refusal receiving control at the transparent selectItem DI wrapper); no commit/owner/credit", async () => {
		const premise = await realKernelRefusalPremise()
		expect(premise.outcomeKind).toBe("refused")
		expect(premise.afterRevision).toBe(1)
		expect(premise.afterActiveItemId).toBeNull()
		expect(premise.afterGenuineInitial).toBe(true)
		expect(premise.selectionConstraint).toEqual({ kind: "ambiguous", eligible: 2 })

		const row = await drive({
			rowId: "R-F4B-refusal",
			sessionId: "SESSION-IWAD01C14-R-F4B-refusal",
			iwadOn: true,
			variant: "inspect_git_only",
			evidenceClass: "SYNTHETIC_RECEIVING_CONTROL",
			caseLabel:
				"F4B refusal: real IWAD unique initial consideration with a test-only synthetic non-committing refusal at the transparent selectItem DI wrapper; real kernel refusal premise over an unresolved dependency recorded separately",
			refusalControl: true,
			latchBasis: "host_initial_consideration_attempt_invoked_and_refused__latch_set_by_host_consideration_no_commit",
			refusalPremise: premise,
		})
		console.log("[IWAD01-C14][R-F4B-refusal]", JSON.stringify(row, null, 2))

		expect(row.effectiveIwad).toBe(true)
		expect(row.beforeStateGenuineInitial).toBe(true)
		expect(row.selectedCandidate).toBe(EXPECTED_OWNER)
		expect(row.hostAllocationAttempts).toBe(1)
		expect(row.initialAllocationAttemptsThisConsideration).toBe(1)
		expect(row.hostAllocationCommitsAtFirstDispatch).toBe(0)
		expect(row.hostAllocationCommitsAfterRun).toBe(0)
		expect(row.initialAllocationCommitsThisConsideration).toBe(0)
		expect(row.returnedOutcome?.requestedItemId).toBe(EXPECTED_OWNER)
		expect(row.returnedOutcome?.returnedKind).toBe("refused")
		expect(row.returnedOutcome?.returnedViolation).toContain("synthetic_receiving_control_refusal")
		expect(row.returnedOutcome?.returnedOwner).toBeNull()
		expect(row.independentReadback?.owner).toBeNull()
		expect(row.independentReadback?.revision).toBe(1)
		expect(row.committedActiveItemId).toBeNull()
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.ownerlessRounds).toBeGreaterThanOrEqual(1)
		expect(row.ownerAtProviderDispatch[0]).toBeNull()
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(true)
		expect(row.inspectGitExecutorEntries).toBe(0)
		expect(row.latchBefore).toBe(false)
		expect(row.latchAfter).toBe(true)
		expect(row.receivingBinding?.sessionId).toBe("SESSION-IWAD01C14-R-F4B-refusal")
		expect(row.receivingBinding?.runId).not.toBeNull()
		expect(row.receivingBinding?.round).toBe(1)
		expect(row.runtimeOutcome).toBe("returned")
	})

	it("R-F4B-repeat-same-round: re-delivering the same activation/run/round identity through the production round feed makes NO second INITIAL attempt, new credit or duplicate round charge", async () => {
		const row = await drive({
			rowId: "R-F4B-repeat-same-round",
			sessionId: "SESSION-IWAD01C14-R-F4B-repeat-same-round",
			iwadOn: true,
			variant: "inspect_git_only",
			evidenceClass: "SYNTHETIC_RECEIVING_CONTROL",
			caseLabel:
				"F4B repeat-same-round: same activation/run/round identity re-delivered through the production round feed after refusal; latch conserved, zero new attempts/credit",
			refusalControl: true,
			replayFeed: true,
			considerationAttemptScope: "replay-delta",
			latchBefore: true,
			latchBasis:
				"latch_previously_set_by_first_refused_consideration__repeated_delivery_zero_new_attempts_while_genuine_eligible_and_enabled_conserved",
		})
		console.log("[IWAD01-C14][R-F4B-repeat-same-round]", JSON.stringify(row, null, 2))

		const replay = row.extraObservations.replay as {
			disposition: { charged: boolean; quantumAdvanced: boolean | null; reason: string } | null
			attemptsDelta: number
			commitsDelta: number
			chargedRoundsBefore: unknown
			chargedRoundsAfter: unknown
			observerInstalledAtReplayStart: boolean
			observerInstalledAtReplayEnd: boolean
			wrapperObservedLegitimateInvocation: boolean
		} | null
		expect(replay).not.toBeNull()
		// C15 — the observation window is PROVEN active across the replay: the
		// installed method IS the named observer wrapper, which already observed the
		// legitimate first attempt. So the zero delta is a MEASURED zero, not blindness.
		expect(replay?.observerInstalledAtReplayStart).toBe(true)
		expect(replay?.observerInstalledAtReplayEnd).toBe(true)
		expect(replay?.wrapperObservedLegitimateInvocation).toBe(true)
		expect(row.hostAllocationAttempts).toBe(1)
		expect(row.initialAllocationAttemptsThisConsideration).toBe(0)
		expect(row.hostAllocationCommitsAfterRun).toBe(0)
		expect(row.initialAllocationCommitsThisConsideration).toBe(0)
		expect(replay?.attemptsDelta).toBe(0)
		expect(replay?.commitsDelta).toBe(0)
		expect(replay?.disposition?.quantumAdvanced).not.toBe(true)
		expect(JSON.stringify(replay?.chargedRoundsAfter)).toBe(JSON.stringify(replay?.chargedRoundsBefore))
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.committedActiveItemId).toBeNull()
		expect(row.ownerlessRounds).toBe(2)
		expect(row.ownerlessRoundObservations).toBe(3)
		expect(row.latchBefore).toBe(true)
		expect(row.latchAfter).toBe(true)
		expect(row.runtimeOutcome).toBe("returned")
	})

	it("R-F4B-repeat-next-round: the same activation's subsequent turn does NOT retry the refused initial allocation, even though the initial image remains eligible", async () => {
		const row = await drive({
			rowId: "R-F4B-repeat-next-round",
			sessionId: "SESSION-IWAD01C14-R-F4B-repeat-next-round",
			iwadOn: true,
			variant: "inspect_git_only",
			evidenceClass: "SYNTHETIC_RECEIVING_CONTROL",
			caseLabel:
				"F4B repeat-next-round: same activation subsequent turn after refusal; latch remains considered, zero new initial attempts/credit",
			refusalControl: true,
			considerationAttemptScope: "after-first-turn",
			latchBefore: true,
			latchBasis:
				"latch_set_by_turn1_refused_attempt__subsequent_turn_zero_new_attempts_while_genuine_eligible_and_enabled_conserved",
		})
		console.log("[IWAD01-C14][R-F4B-repeat-next-round]", JSON.stringify(row, null, 2))

		const attemptsByTurn = row.extraObservations.attemptsByTurn as Record<string, number>
		expect(Object.values(attemptsByTurn).reduce((a, b) => a + b, 0)).toBe(1)
		// C15 — NEXT-round IDENTITY: the modelled consideration is the ACTUAL later
		// canonical turn (not the pinned first round), with NO receiving on that
		// consideration and the original first-turn receipt no longer substituted.
		const canonicalTurns = row.extraObservations.canonicalTurnIdentities as Array<{
			runId: string | null
			round: number | null
		}>
		expect(canonicalTurns.length).toBeGreaterThanOrEqual(2)
		const firstTurn = canonicalTurns[0]!
		const nextTurn = canonicalTurns[canonicalTurns.length - 1]!
		expect(nextTurn.round).not.toBe(firstTurn.round)
		expect(row.receivingAbsentForConsideration).toBe(true)
		expect(row.receivingBinding).toBeNull()
		expect(row.expectedBinding?.runId).toBe(nextTurn.runId)
		expect(row.expectedBinding?.round).toBe(nextTurn.round)
		expect(row.latchInferenceClass).toBe("BEHAVIORAL_INFERENCE_NOT_PRIVATE_HOST_READ")
		// Initial genuine enabled opportunity + actual first attempt preserved.
		expect(row.effectiveIwad).toBe(true)
		expect(row.beforeStateGenuineInitial).toBe(true)
		expect(row.selectedCandidate).toBe(EXPECTED_OWNER)
		expect(row.hostAllocationAttempts).toBe(1)
		expect(row.initialAllocationAttemptsThisConsideration).toBe(0)
		expect(row.initialAllocationCommitsThisConsideration).toBe(0)
		expect(row.hostAllocationCommitsAfterRun).toBe(0)
		expect(row.ownerAtProviderDispatch).toHaveLength(2)
		expect(row.ownerAtProviderDispatch[0]).toBeNull()
		expect(row.ownerAtProviderDispatch[1]).toBeNull()
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.ownerlessRounds).toBe(2)
		expect(row.latchBefore).toBe(true)
		expect(row.latchAfter).toBe(true)
		expect(row.runtimeOutcome).toBe("returned")
	})

	it("R-F4B-positive-replay: ONE committed allocation only; replaying the same round identity adds no attempt/credit and no duplicate charge", async () => {
		const row = await drive({
			rowId: "R-F4B-positive-replay",
			sessionId: "SESSION-IWAD01C14-R-F4B-positive-replay",
			iwadOn: true,
			variant: "inspect_git_only",
			replayFeed: true,
			caseLabel:
				"F4B positive replay: committed initial allocation conserved; the same round identity re-delivered with no duplicate charge and no second attempt",
		})
		console.log("[IWAD01-C14][R-F4B-positive-replay]", JSON.stringify(row, null, 2))

		const replay = row.extraObservations.replay as {
			disposition: { charged: boolean; quantumAdvanced: boolean | null; reason: string } | null
			attemptsDelta: number
			commitsDelta: number
			chargedRoundsBefore: unknown
			chargedRoundsAfter: unknown
			observerInstalledAtReplayStart: boolean
			observerInstalledAtReplayEnd: boolean
			wrapperObservedLegitimateInvocation: boolean
		} | null
		expect(replay).not.toBeNull()
		// C15 — observation window PROVEN active across the positive replay too.
		expect(replay?.observerInstalledAtReplayStart).toBe(true)
		expect(replay?.observerInstalledAtReplayEnd).toBe(true)
		expect(replay?.wrapperObservedLegitimateInvocation).toBe(true)
		expect(row.effectiveIwad).toBe(true)
		expect(row.beforeStateGenuineInitial).toBe(true)
		expect(row.hostAllocationAttempts).toBe(1)
		expect(row.hostAllocationCommitsAfterRun).toBe(1)
		expect(row.initialAllocationAttemptsThisConsideration).toBe(1)
		expect(row.initialAllocationCommitsThisConsideration).toBe(1)
		expect(replay?.attemptsDelta).toBe(0)
		expect(replay?.commitsDelta).toBe(0)
		expect(replay?.disposition?.quantumAdvanced).not.toBe(true)
		expect(JSON.stringify(replay?.chargedRoundsAfter)).toBe(JSON.stringify(replay?.chargedRoundsBefore))
		expect(row.chargedRoundIds).toHaveLength(2)
		expect(row.committedActiveItemId).toBe(EXPECTED_OWNER)
		expect(row.latchBefore).toBe(false)
		expect(row.latchAfter).toBe(true)
		expect(row.ownerlessRounds).toBe(0)
		expect(row.runtimeOutcome).toBe("returned")
	})
})

// ---------------------------------------------------------------------------
// C14 F4C — independent identity, stale/foreign and cancelled controls.
// ---------------------------------------------------------------------------

describe("IWAD-01-C14 F4C — independent bindings / stale-foreign / cancel", () => {
	it("R-F4C-independent-bindings: two distinct attached sessions; A commits and charges its OWN binding while B's ledger is untouched and the identities differ", async () => {
		const row = await drive({
			rowId: "R-F4C-independent-bindings",
			sessionId: "SESSION-IWAD01C14-R-F4C-INDEPENDENT-A",
			companionSessionId: "SESSION-IWAD01C14-R-F4C-INDEPENDENT-B",
			iwadOn: true,
			variant: "inspect_git_only",
			caseLabel:
				"F4C independent bindings: two distinct attached sessions/activations; A's attempt/transition/charge is bound to A and cannot allocate or credit B",
		})
		console.log("[IWAD01-C14][R-F4C-independent-bindings]", JSON.stringify(row, null, 2))

		const companion = row.extraObservations.companion as {
			sessionId: string
			taskId: string | null
			activation: number
			lastTransitionId: string | null
			revisionBefore: number | null
			revisionAfter: number
			stateUnchanged: boolean
			activeItemIdAfter: string | null
			chargedRoundIdsAfter: string[]
		} | null
		expect(companion).not.toBeNull()
		expect(row.effectiveIwad).toBe(true)
		expect(row.beforeStateGenuineInitial).toBe(true)
		expect(row.selectedCandidate).toBe(EXPECTED_OWNER)
		expect(row.hostAllocationAttempts).toBe(1)
		expect(row.hostAllocationCommitsAfterRun).toBe(1)
		expect(row.committedActiveItemId).toBe(EXPECTED_OWNER)
		expect(row.chargedRoundIds).toHaveLength(2)
		expect(row.expectedBinding?.sessionId).toBe("SESSION-IWAD01C14-R-F4C-INDEPENDENT-A")
		expect(row.receivingBinding?.sessionId).toBe("SESSION-IWAD01C14-R-F4C-INDEPENDENT-A")
		expect(row.returnedOutcome?.returnedTransitionId?.startsWith("SESSION-IWAD01C14-R-F4C-INDEPENDENT-A:")).toBe(true)
		expect(companion?.sessionId).toBe("SESSION-IWAD01C14-R-F4C-INDEPENDENT-B")
		expect(companion?.sessionId).not.toBe(row.bindingIdentity.sessionId)
		expect(companion?.stateUnchanged).toBe(true)
		expect(companion?.revisionAfter).toBe(1)
		expect(companion?.activeItemIdAfter).toBeNull()
		expect(companion?.chargedRoundIdsAfter).toEqual([])
		expect(companion?.lastTransitionId).toBe("SESSION-IWAD01C14-R-F4C-INDEPENDENT-B:1:initialize")
		expect(companion?.taskId).toBe(companion?.sessionId)
		expect(companion?.activation).toBe(1)
		expect(row.runtimeOutcome).toBe("returned")
	})

	it("R-F4C-stale-foreign: a genuine RESTORED revision-1 snapshot (stale restore_snapshot activation identity, suspended) refuses IWAD, and a foreign-session feed is rejected at the registry guard", async () => {
		const row = await drive({
			rowId: "R-F4C-stale-foreign",
			sessionId: "SESSION-IWAD01C14-R-F4C-stale-foreign",
			iwadOn: true,
			variant: "inspect_git_only",
			restoreActivation: true,
			foreignProbeSessionId: "SESSION-IWAD01C14-FOREIGN-NEVER-ATTACHED",
			caseLabel:
				"F4C stale/foreign: real restored revision-1 snapshot has restore_snapshot identity (not initialize) and is suspended; foreign-session feed rejected at the registry boundary",
			latchBasis: "stale_non_genuine_restore_image__host_returns_before_latch__zero_attempts_observed",
		})
		console.log("[IWAD01-C14][R-F4C-stale-foreign]", JSON.stringify(row, null, 2))

		const foreignProbe = row.extraObservations.foreignProbe as {
			foreignSessionId: string
			resultIsNull: boolean
			attachedSessionStateUnchanged: boolean
			attachedSessionActiveItemId: string | null
			attachedSessionRevision: number
		} | null
		expect(row.effectiveIwad).toBe(true)
		expect(row.beforeStateGenuineInitial).toBe(false)
		expect(row.beforeStateProjection?.lastTransitionId).toBe("SESSION-IWAD01C14-R-F4C-stale-foreign:1:restore_snapshot")
		expect(row.beforeStateProjection?.suspended).toBe(true)
		expect(row.beforeStateProjection?.revision).toBe(1)
		expect(row.selectedCandidate).toBe(EXPECTED_OWNER)
		expect(row.hostAllocationAttempts).toBe(0)
		expect(row.hostAllocationCommitsAfterRun).toBe(0)
		expect(row.returnedOutcome).toBeNull()
		expect(row.committedActiveItemId).toBeNull()
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.latchBefore).toBe(false)
		expect(row.latchAfter).toBe(false)
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(true)
		expect(row.inspectGitExecutorEntries).toBe(0)
		expect(foreignProbe).not.toBeNull()
		expect(foreignProbe?.foreignSessionId).toBe("SESSION-IWAD01C14-FOREIGN-NEVER-ATTACHED")
		expect(foreignProbe?.resultIsNull).toBe(true)
		expect(foreignProbe?.attachedSessionStateUnchanged).toBe(true)
		expect(foreignProbe?.attachedSessionActiveItemId).toBeNull()
		expect(foreignProbe?.attachedSessionRevision).toBe(1)
		expect(row.runtimeOutcome).toBe("returned")
	})

	it("R-F4C-cancel: a real kernel cancel to TERMINAL before the turn makes the ledger non-genuine; IWAD claims no owner, makes no attempt and leaks no charge", async () => {
		const row = await drive({
			rowId: "R-F4C-cancel",
			sessionId: "SESSION-IWAD01C14-R-F4C-cancel",
			iwadOn: true,
			variant: "inspect_git_only",
			preCancel: true,
			caseLabel:
				"F4C cancel: real kernel cancel to terminal before the turn; IWAD makes no attempt, claims no owner and leaks no charge",
			latchBasis: "terminal_state_non_genuine__host_returns_before_latch__zero_attempts_and_no_charge_observed",
		})
		console.log("[IWAD01-C14][R-F4C-cancel]", JSON.stringify(row, null, 2))

		expect(row.effectiveIwad).toBe(true)
		expect(row.beforeStateGenuineInitial).toBe(false)
		expect(row.beforeStateProjection?.statusKind).toBe("terminal")
		expect(row.beforeStateProjection?.activeItemId).toBeNull()
		expect(row.beforeStateProjection?.lastTransitionId).toBe("SESSION-IWAD01C14-R-F4C-cancel:2:cancel")
		expect(row.hostAllocationAttempts).toBe(0)
		expect(row.hostAllocationCommitsAfterRun).toBe(0)
		expect(row.returnedOutcome).toBeNull()
		expect(row.committedActiveItemId).toBeNull()
		expect(row.chargedRoundIds).toHaveLength(0)
		expect(row.latchBefore).toBe(false)
		expect(row.latchAfter).toBe(false)
		const gitAdmission = row.admissions.find((entry) => entry.toolName === "inspect_git")
		expect(gitAdmission?.skipped).toBe(true)
		expect(row.inspectGitExecutorEntries).toBe(0)
		expect(row.ownerlessRounds).toBeGreaterThanOrEqual(1)
		expect(row.runtimeOutcome).toBe("returned")
	})
})

// ---------------------------------------------------------------------------
// C14 R-F4CQ — separately declared invalid qualification receipt controls
// (SYNTHETIC_INVALID_RECEIPT over a REAL committed before-state projection).
// ---------------------------------------------------------------------------

describe("IWAD-01-C14 R-F4CQ — invalid qualification receipt controls (SYNTHETIC_INVALID_RECEIPT)", () => {
	it("declares every invalid-receipt control over a REAL committed before-state projection; the receipt inputs are explicitly synthetic", async () => {
		const sessionId = "SESSION-IWAD01C14-R-F4CQ-SOURCE"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [repoRoot],
		})
		if (!binding) throw new Error("the synthetic control source requires a real attached TWL binding")
		attachedSessions.add(sessionId)
		const before = binding.coordinator.model()
		const projection = c9Project(before)
		const activation = binding.coordinator.engineeringRevisionValue()
		const taskId = before.taskId ?? null
		const expected: ObservedBinding = {
			sessionId,
			taskId,
			activation,
			runId: "run_SYNTHETIC_QUALIFICATION_CONTROL",
			round: 1,
		}
		expect(selectUniqueInitialTarget(before)).toEqual({ kind: "unique", itemId: EXPECTED_OWNER })
		const genuine = isGenuineInitialLedgerState(before)
		expect(genuine).toBe(true)
		expect(projection.activeItemId).toBeNull()

		const absent: ObservedBinding = { sessionId: "", taskId: "", activation: 0, runId: "", round: 0 }
		const foreign: ObservedBinding = {
			sessionId: "SESSION-FOREIGN-QUALIFICATION-CONTROL",
			taskId,
			activation,
			runId: expected.runId,
			round: 1,
		}
		const stale: ObservedBinding = {
			sessionId,
			taskId,
			activation,
			runId: "run_STALE_PREVIOUS_ACTIVATION",
			round: 1,
		}
		const trusted = {
			proposed: EXPECTED_OWNER,
			disposition: "committed" as const,
			outcomeOwner: EXPECTED_OWNER,
			outcomeRevision: 2,
			readbackOwner: EXPECTED_OWNER,
			readbackRevision: 2,
		}
		const mk = (
			rowId: string,
			caseLabel: string,
			controlKind: string,
			syntheticReceipt: SyntheticReceiptControlRow["syntheticReceipt"],
			syntheticBasis: string,
		): SyntheticReceiptControlRow => ({
			rowId,
			evidenceClass: "SYNTHETIC_INVALID_RECEIPT",
			caseLabel,
			controlKind,
			effectiveIwad: true,
			beforeStateGenuineInitial: genuine,
			selectedCandidate: EXPECTED_OWNER,
			beforeStateProjection: projection,
			expectedBinding: expected,
			syntheticReceipt,
			syntheticBasis,
		})
		const rows: SyntheticReceiptControlRow[] = [
			mk(
				"R-F4CQ-absent-binding",
				"invalid receipt control: ABSENT binding",
				"absent_binding",
				{ bind: absent, ...trusted },
				"SYNTHETIC: receipt BindId empty/inert; must never substantiate this session's allocation",
			),
			mk(
				"R-F4CQ-foreign-binding",
				"invalid receipt control: FOREIGN session binding",
				"foreign_binding",
				{ bind: foreign, ...trusted },
				"SYNTHETIC: receipt bound to a foreign sessionId; must never credit this session",
			),
			mk(
				"R-F4CQ-stale-binding",
				"invalid receipt control: STALE activation/run binding",
				"stale_binding",
				{ bind: stale, ...trusted },
				"SYNTHETIC: receipt bound to a stale run identity; must never credit this activation",
			),
			mk(
				"R-F4CQ-wrong-proposed",
				"invalid receipt control: WRONG proposed candidate",
				"wrong_proposed",
				{
					bind: expected,
					proposed: "not-the-selected-candidate",
					disposition: "committed",
					outcomeOwner: "not-the-selected-candidate",
					outcomeRevision: 2,
					readbackOwner: "not-the-selected-candidate",
					readbackRevision: 2,
				},
				"SYNTHETIC: committed receipt for a DIFFERENT candidate than the uniquely selected one",
			),
			mk(
				"R-F4CQ-outcome-owner-mismatch",
				"invalid receipt control: OUTCOME owner mismatch",
				"outcome_owner_mismatch",
				{
					bind: expected,
					proposed: EXPECTED_OWNER,
					disposition: "committed",
					outcomeOwner: "wrong-owner",
					outcomeRevision: 2,
					readbackOwner: EXPECTED_OWNER,
					readbackRevision: 2,
				},
				"SYNTHETIC: returned outcome owner differs from proposed/readback; no credit",
			),
			mk(
				"R-F4CQ-readback-owner-mismatch",
				"invalid receipt control: INDEPENDENT READBACK owner mismatch",
				"readback_owner_mismatch",
				{
					bind: expected,
					proposed: EXPECTED_OWNER,
					disposition: "committed",
					outcomeOwner: EXPECTED_OWNER,
					outcomeRevision: 2,
					readbackOwner: "wrong-readback-owner",
					readbackRevision: 2,
				},
				"SYNTHETIC: independent readback owner disagrees with outcome owner; no credit",
			),
			mk(
				"R-F4CQ-readback-revision-mismatch",
				"invalid receipt control: INDEPENDENT READBACK revision mismatch",
				"readback_revision_mismatch",
				{
					bind: expected,
					proposed: EXPECTED_OWNER,
					disposition: "committed",
					outcomeOwner: EXPECTED_OWNER,
					outcomeRevision: 2,
					readbackOwner: EXPECTED_OWNER,
					readbackRevision: 3,
				},
				"SYNTHETIC: outcome revision and independent readback revision disagree; no credit",
			),
			mk(
				"R-F4CQ-refused-vs-committed",
				"invalid receipt control: REFUSED disposition claiming committed authority",
				"refused_vs_committed",
				{
					bind: expected,
					proposed: EXPECTED_OWNER,
					disposition: "refused",
					outcomeOwner: EXPECTED_OWNER,
					outcomeRevision: 2,
					readbackOwner: EXPECTED_OWNER,
					readbackRevision: 2,
				},
				"SYNTHETIC: refused disposition must never establish a committed owner even if fields claim one",
			),
		]
		for (const control of rows) observedSyntheticRows.push(control)
		expect(observedSyntheticRows.map((entry) => entry.rowId)).toEqual([...DECLARED_SYNTHETIC_ROSTER])
	})
})

// ---------------------------------------------------------------------------
// C15 — OBSERVER-LIFETIME SENSITIVITY CONTROL (measurement only).
//
// Demonstrates EXECUTABLY that the C14 defect made the replay observation blind:
// a counting wrapper installed on the production method observes a host-owned
// invocation, but once the method is RESTORED (exactly what C14 did before the
// replay) the SAME invocation is NOT observed. This is a measurement-sensitivity
// control on a throwaway session — NOT a production retry, NOT runtime evidence.
// ---------------------------------------------------------------------------
async function observerLifetimeSensitivity(): Promise<Record<string, unknown>> {
	const sensitivitySession = "SESSION-IWAD01C15-OBSERVER-LIFETIME-SENSITIVITY"
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: sensitivitySession,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [repoRoot],
	})
	if (!binding) throw new Error("the sensitivity control requires an attached TWL binding")
	attachedSessions.add(sensitivitySession)
	const coordinator = binding.coordinator
	const original = coordinator.selectItem.bind(coordinator)
	let observed = 0
	const wrapper = (itemId: string, options?: { runtimeOwnedScheduling?: boolean }) => {
		if (options?.runtimeOwnedScheduling === true) observed += 1
		return original(itemId, options)
	}
	// biome-ignore lint/suspicious/noExplicitAny: install the counting wrapper on the production method
	;(coordinator as any).selectItem = wrapper
	const installedIdentityIsWrapper =
		// biome-ignore lint/suspicious/noExplicitAny: observe the installed method identity
		(coordinator as any).selectItem === wrapper
	await Promise.resolve(coordinator.selectItem("root", { runtimeOwnedScheduling: true }))
	const observedWhileInstalled = observed
	// Restore EARLY (exactly the C14 defect) — the same invocation is now blind.
	// biome-ignore lint/suspicious/noExplicitAny: restore the production method
	;(coordinator as any).selectItem = original
	const beforeEarlyRestore = observed
	await Promise.resolve(coordinator.selectItem("root", { runtimeOwnedScheduling: true }))
	const observedAfterEarlyRestore = observed - beforeEarlyRestore
	const identityIsOriginalAfterRestore =
		// biome-ignore lint/suspicious/noExplicitAny: observe the installed method identity
		(coordinator as any).selectItem === original
	return { installedIdentityIsWrapper, observedWhileInstalled, observedAfterEarlyRestore, identityIsOriginalAfterRestore }
}

describe("IWAD-01-C15 observer-lifetime sensitivity control (measurement only)", () => {
	it("an installed observer counts a host-owned invocation, but an EARLY-RESTORED observer is blind to the same invocation", async () => {
		const result = await observerLifetimeSensitivity()
		console.log("[IWAD01-C15][observer-lifetime-sensitivity]", JSON.stringify(result, null, 2))
		expect(result.installedIdentityIsWrapper).toBe(true)
		expect(result.observedWhileInstalled).toBe(1)
		expect(result.observedAfterEarlyRestore).toBe(0)
		expect(result.identityIsOriginalAfterRestore).toBe(true)
	})
})

afterAll(() => {
	writeRowsIfRequested()
})
