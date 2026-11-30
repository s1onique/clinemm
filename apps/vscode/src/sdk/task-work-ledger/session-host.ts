/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 AMENDMENT-01 (W5/W6) — production
 * integration for the Task Work Ledger.
 *
 * This module is the ONLY place the extension turns a TWL binding into something
 * the ordinary execution path can reach:
 *
 *   - `openTaskWorkLedgerBinding` opens (restores or initializes) exactly ONE
 *     ledger for a session and registers it under that session id;
 *   - `createTaskWorkLedgerTool` registers the single stable model-callable tool
 *     over the SDK's existing tool infrastructure;
 *   - `recordTaskWorkLedgerRound` feeds REAL runtime round observations into the
 *     compiled Elm kernel, which owns the quantum accounting;
 *   - `taskWorkLedgerSuffix` renders the bounded, append-only projection.
 *
 * The tool exposes PROPOSALS ONLY: inspect, propose a breakdown, select an
 * eligible objective, propose a checkpoint and next action, report a blocker and
 * request verification. Initialization, restoration, host observations, receipt
 * consumption, quantum accounting, withdrawal and terminal disposition are
 * HOST-ONLY and are not reachable from the model surface.
 */

import { type AgentTool, createTool } from "@cline/shared"
import { resolveSessionDataDir } from "@cline/shared/storage"
import { Logger } from "@/shared/services/Logger"
import type { TWLOpOutcome } from "./contracts"
import type { TWLItemSpecInput } from "./coordinator"
import type { TWLEffectJson, TWLProjectionJson, TWLWorkItemJson } from "./elm-bridge"
import { isTaskWorkLedgerEnabled } from "./projection"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding, type TWLSessionBindingOptions } from "./session-binding"
import { SidecarTWLSnapshotStore } from "./snapshot-store"

const registry = new Map<string, TaskWorkLedgerSessionBinding>()

/**
 * In-flight acquisitions, keyed by session id.
 *
 * `openTaskWorkLedgerBinding` is an async function, so two concurrent callers
 * for the same session would both observe an empty `registry` and both open a
 * coordinator — producing two writers for one sidecar (A4). This map makes
 * acquisition SINGLE-FLIGHT: the second caller awaits the first caller's
 * promise instead of starting a second open.
 */
const inFlight = new Map<string, Promise<TaskWorkLedgerSessionBinding | null>>()

/**
 * ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W1.B) — POSITIVE
 * ATTACHMENT AUTHORITY.
 *
 * The registry above records which sessions currently OWN a binding. It cannot
 * answer the question the completion gate actually needs, because the absence
 * of an entry has two completely different meanings:
 *
 *   - TWL was never required for this session (the incumbent semantics apply),
 *   - TWL WAS required (operator opt-in, or a durable ledger already exists)
 *     and the binding is not attached right now.
 *
 * Only the first may let completion proceed. This map records the DECISION the
 * existing attachment seam already made, so the gate never has to infer
 * "disabled" from a missing in-memory object.
 */
type TWLAttachmentRequirement = {
	readonly required: boolean
	readonly reason: string
}

const requirement = new Map<string, TWLAttachmentRequirement>()

/**
 * ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W2/W3/W4) — the
 * SCHEDULING state of one session.
 *
 * Two facts are retained per session, and nothing else:
 *
 *   - `charge` is the round charge of the CURRENT turn. It is a real promise so
 *     the runtime can establish EXACT accounting before it dispatches the next
 *     ordinary model request instead of racing a fire-and-forget observation.
 *   - `notice` is the committed-but-not-yet-consumed scheduling effect. It is
 *     consumed at most once, at the next ordinary model turn, and discarded as
 *     stale as soon as the ledger state has moved past the effect it describes.
 */
interface TWLSchedulingState {
	charge: Promise<TWLRoundDisposition | null> | null
	notice: TWLSchedulingNotice | null
}

interface TWLSchedulingNotice {
	readonly itemId: string
	readonly disposition: string
	/** The committed revision of the effect that produced this notice. */
	readonly revision: number
	readonly roundId: string
	readonly roundsUsed: number
	readonly roundLimit: number
}

const schedulingStates = new Map<string, TWLSchedulingState>()

function schedulingState(sessionId: string): TWLSchedulingState {
	const existing = schedulingStates.get(sessionId)
	if (existing) return existing
	const created: TWLSchedulingState = { charge: null, notice: null }
	schedulingStates.set(sessionId, created)
	return created
}

function clearSchedulingState(sessionId: string): void {
	schedulingStates.delete(sessionId)
	requirement.delete(sessionId)
}

/** The TWL binding attached to a session, or `undefined` when TWL is not active. */
export function getTaskWorkLedgerBinding(sessionId: string): TaskWorkLedgerSessionBinding | undefined {
	return registry.get(sessionId)
}

/**
 * Open and attach exactly one TWL binding for a session.
 *
 * Returns `null` when the operator has not opted in AND `options.enabled` does
 * not force it — the caller then keeps the pre-existing execution path.
 *
 * A failure to open is NOT swallowed into a silent `null`: the caller must be
 * able to distinguish "not requested" from "requested but unavailable", because
 * only the former may fall back to the predecessor architecture.
 */
export async function openTaskWorkLedgerBinding(options: TWLSessionBindingOptions): Promise<TaskWorkLedgerSessionBinding | null> {
	const existing = registry.get(options.sessionId)
	if (existing) {
		return existing
	}
	const pending = inFlight.get(options.sessionId)
	if (pending) {
		return pending
	}
	const acquisition = (async () => {
		try {
			const binding = await openTaskWorkLedgerForSession(options)
			if (binding) {
				registry.set(options.sessionId, binding)
				Logger.log(
					`[TWL] ledger attached to session ${options.sessionId} (task=${options.taskId}, restored=${binding.restored})`,
				)
			}
			return binding
		} finally {
			inFlight.delete(options.sessionId)
		}
	})()
	inFlight.set(options.sessionId, acquisition)
	return acquisition
}

/*
 * ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W3) — the bridge between
 * the committed work ledger and the RUNTIME completion decision.
 *
 * This is not a second completion authority.
 *
 *   - The Elm kernel remains the sole transition authority. The gate does not
 *     decide that anything is complete; it asks the kernel, through
 *     `coordinator.evaluateCompletion()`, at the exact moment the runtime is
 *     about to declare the run complete.
 *   - The result can only HOLD. `hold_parent_completion` becomes a runtime
 *     reminder and the loop continues; `authorize_parent_completion` is the
 *     kernel's own terminal disposition, and the gate then answers `undefined`
 *     so the incumbent completion decision proceeds unchanged.
 *   - An absent binding (TWL disabled / not attached) answers `undefined`, so
 *     ordinary sessions keep the incumbent semantics byte-for-byte.
 *   - An AMBIGUOUS durable state, a refused evaluation, or a failed commit
 *     answers a HOLD: state that cannot be established must never authorize
 *     successful completion.
 */

/** Hard bound on the rendered hold text injected into the model turn. */
const TWL_COMPLETION_HOLD_MAX_CHARS = 600

function truncateHold(value: string): string {
	const normalized = value.replace(/\s+/g, " ").trim()
	return normalized.length <= TWL_COMPLETION_HOLD_MAX_CHARS
		? normalized
		: `${normalized.slice(0, TWL_COMPLETION_HOLD_MAX_CHARS - 3)}...`
}

/**
 * True when the committed ledger is ALREADY terminally completed.
 *
 * This reads a durable FACT (the kernel's own terminal disposition), it does not
 * compute a completion verdict. A completed ledger has nothing left to hold, and
 * re-evaluating it would be refused as `terminal_ledger_frozen`.
 */
function isTerminallyCompleted(binding: TaskWorkLedgerSessionBinding): boolean {
	const status = binding.coordinator.model().status
	return status.kind === "terminal" && status.disposition === "completed"
}

/**
 * Evaluate the ledger's completion authority for a session.
 *
 * Returns `undefined` when completion may proceed, or a bounded reminder text
 * that HOLDS completion.
 */
export async function taskWorkLedgerCompletionHold(sessionId: string | undefined): Promise<string | undefined> {
	if (!sessionId) return undefined
	const binding = registry.get(sessionId)
	if (!binding) {
		// ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W1.B).
		//
		// A missing in-memory binding is NOT evidence that TWL is disabled. Ask
		// the attachment seam what it DECIDED for this session:
		//
		//   - an acquisition is still in flight  → the answer is not established
		//     yet, so it cannot authorize success;
		//   - the attachment seam recorded that the ledger is REQUIRED (operator
		//     opt-in, or an already-initialized durable ledger) → the authority
		//     exists but is not attached, so it cannot authorize success either;
		//   - only positive evidence of "not required" keeps the incumbent
		//     semantics byte-for-byte.
		if (inFlight.has(sessionId)) {
			return truncateHold(
				"[TASK WORK LEDGER] Completion is HELD: this session's work ledger is still being attached. " +
					"Completion cannot be authorized until the ledger is established.",
			)
		}
		const decided = requirement.get(sessionId)
		if (decided?.required) {
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD: this session requires a work ledger (${decided.reason}) but no ledger is attached. ` +
					"An absent ledger is not a disabled ledger. Restore the ledger before claiming completion.",
			)
		}
		return undefined
	}
	if (isTerminallyCompleted(binding)) return undefined

	let outcome: TWLOpOutcome
	try {
		outcome = await binding.coordinator.evaluateCompletion()
	} catch (error) {
		return truncateHold(
			`[TASK WORK LEDGER] Completion cannot be authorized: the ledger could not be evaluated (${
				error instanceof Error ? error.message : String(error)
			}). Resolve the outstanding work or reconcile the ledger before claiming completion.`,
		)
	}

	switch (outcome.kind) {
		case "committed":
			// The kernel authorized parent completion and durably recorded the
			// terminal disposition. The incumbent decision proceeds unchanged.
			if (outcome.effect.kind === "authorize_parent_completion") return undefined
			return truncateHold(
				"[TASK WORK LEDGER] Completion is not authorized: the ledger committed a non-terminal effect. Continue the outstanding work.",
			)
		case "not_persisted": {
			const projection = outcome.projection
			const remaining =
				projection.mandatoryOutstanding.length > 0
					? ` Remaining mandatory work: ${projection.mandatoryOutstanding.join("; ")}.`
					: ""
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD (${outcome.effect.kind}). The durable ledger still owes work: ` +
					`verified=${projection.verifiedCount} outstanding=${projection.outstandingCount} blocked=${projection.blockedCount}.${remaining} ` +
					"Do not claim completion. Continue with the smallest real step, or record an explicit authorized disposition.",
			)
		}
		case "refused":
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD: the ledger refused evaluation (${outcome.violation}). Continue the outstanding work.`,
			)
		case "commit_failed":
			return truncateHold(
				`[TASK WORK LEDGER] Completion is HELD: the durable ledger state is ambiguous (${outcome.cause}). ` +
					"Ambiguous durable state cannot authorize successful completion.",
			)
	}
}

/**
 * The runtime completion gate for a session.
 *
 * Installed through `completionPolicy.completionGate` (the SAME decision seam as
 * the incumbent `completionGuard`), so the runtime — not this module — decides
 * what to do with the hold.
 */
export function taskWorkLedgerCompletionGate(sessionId?: string): Promise<string | undefined> {
	return taskWorkLedgerCompletionHold(sessionId)
}

export function disposeTaskWorkLedgerBinding(sessionId: string): void {
	clearSchedulingState(sessionId)
	const binding = registry.get(sessionId)
	if (!binding) return
	binding.dispose()
	registry.delete(sessionId)
}

/** The bounded model-facing suffix for a session, or `null` when TWL is not active. */
export function taskWorkLedgerSuffix(sessionId: string): string | null {
	return registry.get(sessionId)?.suffix() ?? null
}

export function taskWorkLedgerProjection(sessionId: string): TWLProjectionJson | null {
	return registry.get(sessionId)?.projection() ?? null
}

/**
 * Observers that receive the committed projection through the EXISTING host
 * state machinery (no independent React state machine, no second projector).
 *
 * A committed scheduling effect is only consumed if something downstream
 * actually sees the new projection; registering here keeps that single path.
 */
export type TWLProjectionObserver = (sessionId: string, projection: TWLProjectionJson) => void

const projectionObservers = new Set<TWLProjectionObserver>()

export function addTaskWorkLedgerProjectionObserver(observer: TWLProjectionObserver): () => void {
	projectionObservers.add(observer)
	return () => {
		projectionObservers.delete(observer)
	}
}

/** Publish a session's committed projection to every registered observer. */
export function publishTaskWorkLedgerProjection(sessionId: string): TWLProjectionJson | null {
	const projection = registry.get(sessionId)?.projection() ?? null
	if (projection === null) return null
	for (const observer of projectionObservers) {
		try {
			observer(sessionId, projection)
		} catch (error) {
			Logger.warn(`[TWL] projection observer failed for ${sessionId}: ${String(error)}`)
		}
	}
	return projection
}

export interface TWLStartedSessionAttachInput {
	/** The AUTHORITATIVE session identity allocated by the runtime. */
	readonly sessionId: string
	/** The user's task text (used only when the ledger must be initialized). */
	readonly objective: string | null
	readonly mode: "act" | "plan"
	readonly completionCondition?: string | null
	readonly sessionsDir?: string
	/** Authorized roots for host verification (the workspace). */
	readonly workspaceRoots?: readonly string[]
}

/**
 * A1 — attach the ledger at the AUTHORITATIVE identity boundary.
 *
 * `buildSessionConfig` runs before a new task has an id, so it cannot bind a
 * ledger for a brand-new task. This function is called after the runtime has
 * allocated the session id and before autonomous execution starts, which is the
 * correct boundary: a ledger is a durable record OF a session, so it cannot
 * precede that session's identity.
 *
 * Fails closed (throws) when TWL is requested or already initialized and the
 * ledger cannot be opened: the activation would otherwise continue with no
 * engineering authority at all.
 */
export async function attachTaskWorkLedgerForStartedSession(
	input: TWLStartedSessionAttachInput,
): Promise<TaskWorkLedgerSessionBinding | null> {
	const sessionId = input.sessionId.trim()
	if (sessionId.length === 0) return null
	const existing = registry.get(sessionId)
	if (existing) {
		requirement.set(sessionId, { required: true, reason: "attached" })
		return existing
	}
	if (input.mode !== "act") {
		// Positive evidence of "no execution quantum owns this session": PLAN
		// mode never charges rounds, so the completion authority is the
		// incumbent one.
		requirement.set(sessionId, { required: false, reason: "plan_mode_no_execution_quantum" })
		return null
	}

	const requested = isTaskWorkLedgerEnabled()
	const sessionsDir = input.sessionsDir ?? resolveSessionDataDir()
	const inspector = new SidecarTWLSnapshotStore(sessionsDir)
	let expected = false
	try {
		expected = inspector.read(sessionId) !== null || inspector.hasInitializationMarker?.(sessionId) === true
	} catch {
		expected = true
	}
	if (!requested && !expected) {
		requirement.set(sessionId, { required: false, reason: "twl_not_requested_and_no_durable_ledger" })
		return null
	}

	const objective = (input.objective ?? "").trim()
	if (!expected && objective.length === 0) {
		// ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W1.B).
		//
		// The ledger was REQUESTED but cannot be initialized (no objective to
		// initialize from). Returning `null` here used to be indistinguishable
		// from "TWL disabled", which let the completion gate fail open. The
		// requirement is recorded so the gate holds instead.
		requirement.set(sessionId, { required: true, reason: "requested_without_objective" })
		return null
	}

	try {
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective,
			completionCondition: input.completionCondition ?? null,
			sessionsDir,
			workspaceRoots: input.workspaceRoots,
			enabled: true,
		})
		requirement.set(sessionId, {
			required: true,
			reason: expected ? "durable_ledger_present" : "operator_opt_in",
		})
		return binding
	} catch (error) {
		// No silent fallback: an opted-in task and an already-initialized task
		// both have no authorized substitute for the ledger.
		throw new Error(
			`[TWL] refusing to execute session ${sessionId}: its work ledger is unavailable (${
				error instanceof Error ? error.message : String(error)
			})`,
		)
	}
}

export interface TWLRoundObservation {
	/**
	 * The runtime's OWN identity for this chargeable round.
	 *
	 * A duplicated or replayed identity is not charged twice; the kernel owns that
	 * check. Callers must not invent a fresh id per observation merely to make a
	 * replay look new.
	 */
	readonly roundId: string
	/**
	 * The item that owned the execution quantum when the round STARTED.
	 *
	 * A delayed observation must NOT be attributed to whatever item happens to be
	 * active when it arrives, so the owner is required and validated.
	 */
	readonly itemId: string
}

/**
 * What charging a round actually did.
 *
 * Returned (never swallowed) so the production boundary can CONSUME the
 * committed effect: a `yield_to_parent` is the scheduling boundary, and a caller
 * that discarded it would leave the quantum silently expired.
 */
export interface TWLRoundDisposition {
	readonly charged: boolean
	/**
	 * True only when this observation DURABLY advanced the item's quantum.
	 *
	 * A replayed/duplicate round identity is accepted by the kernel and produces
	 * no effect (`charged: true`, `quantumAdvanced: false`), so a caller can
	 * never mistake a replay for new quantum.
	 */
	readonly quantumAdvanced?: boolean
	readonly reason: string
	readonly effect?: TWLEffectJson
	readonly revision?: number
}

/**
 * Feed one REAL runtime round observation into the ledger.
 *
 * Returns `null` when no ledger is attached (TWL-disabled sessions are
 * untouched). A refused charge (no active item, quantum owned by another item,
 * terminal ledger, ambiguous durable state) is returned and NOT retried:
 * repeated stagnation must not authorize unlimited execution.
 */
export async function recordTaskWorkLedgerRound(
	sessionId: string,
	observation: TWLRoundObservation,
): Promise<TWLRoundDisposition | null> {
	const binding = registry.get(sessionId)
	if (!binding) return null
	const committed = binding.coordinator.model()
	if (committed.activeItemId === null) {
		// The quantum expired (or nothing was selected). The runtime keeps
		// scheduling authority; no round is charged to a fabricated item.
		return { charged: false, reason: "no_active_item" }
	}
	if (committed.activeItemId !== observation.itemId) {
		return {
			charged: false,
			reason: `quantum_owner_mismatch:${observation.itemId}!=${committed.activeItemId}`,
		}
	}
	const outcome = await binding.coordinator.recordRound(observation.itemId, observation.roundId)
	if (outcome.kind === "not_persisted") {
		// The kernel recognised the EXACT round identity already present in the
		// ledger: the observation was accepted, but it did NOT durably advance
		// the quantum. `quantumAdvanced` states that precisely, so no caller can
		// mistake a replay for new quantum.
		return {
			charged: true,
			quantumAdvanced: false,
			reason: outcome.effect.kind,
			effect: outcome.effect,
			revision: outcome.model.revision,
		}
	}
	if (outcome.kind === "committed") {
		// ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 (W3/W4).
		//
		// A COMMITTED `yield_to_parent` is the scheduling boundary: the quantum
		// expired and the item was returned to the parent as unfinished work.
		// The effect is retained so the runtime can CONSUME it at its next
		// ordinary model turn — a returned-and-discarded effect leaves the
		// quantum silently expired and the runtime executing under ownership the
		// ledger has withdrawn.
		//
		// Only a genuine COMMIT publishes. A refused charge or a failed
		// persistence acknowledgement publishes nothing, so a scheduling
		// transition is never advertised that the durable state did not take.
		if (outcome.effect.kind === "yield_to_parent") {
			const state = schedulingState(sessionId)
			state.notice = {
				itemId: outcome.effect.itemId,
				disposition: outcome.effect.disposition,
				revision: outcome.model.revision,
				roundId: observation.roundId,
				roundsUsed: outcome.model.quantum.roundsUsed,
				roundLimit: outcome.model.quantum.roundLimit,
			}
		}
		return {
			charged: true,
			quantumAdvanced: true,
			reason: outcome.effect.kind,
			effect: outcome.effect,
			revision: outcome.model.revision,
		}
	}
	return { charged: false, reason: describeOutcome(outcome) }
}

/**
 * Convert one canonical runtime event into a round observation.
 *
 * `turn-started` carries the runtime's own `iteration`, which IS its definition
 * of a chargeable round: one turn-started is one model round. The active item is
 * read from committed state at the same tick, so the observation is bound to the
 * quantum that actually owned the round.
 *
 * Returns the disposition so the caller can consume scheduling effects, and
 * RETAINS the in-flight charge so the next ordinary model turn can establish
 * exact accounting before it is dispatched.
 */
export function feedTaskWorkLedgerRuntimeRound(
	sessionId: string,
	iteration: number,
): TWLRoundDisposition | null | Promise<TWLRoundDisposition | null> {
	const binding = registry.get(sessionId)
	if (!binding) return null
	const active = binding.coordinator.model().activeItemId
	if (active === null) return { charged: false, reason: "no_active_item" }
	const state = schedulingState(sessionId)
	const pending = recordTaskWorkLedgerRound(sessionId, {
		roundId: `${sessionId}:turn:${iteration}`,
		itemId: active,
	})
	state.charge = pending
	void pending
		.catch(() => undefined)
		.then(() => {
			// Only the charge that is still CURRENT may be cleared; a later
			// turn's charge replaces it.
			if (state.charge === pending) state.charge = null
		})
	return pending
}

/** Hard bound on the rendered scheduling notice injected into the model turn. */
const TWL_SCHEDULING_NOTICE_MAX_CHARS = 900

function truncateNotice(value: string): string {
	const normalized = value.replace(/\s+/g, " ").trim()
	return normalized.length <= TWL_SCHEDULING_NOTICE_MAX_CHARS
		? normalized
		: `${normalized.slice(0, TWL_SCHEDULING_NOTICE_MAX_CHARS - 3)}...`
}

/**
 * Consume the committed scheduling effect at the runtime's next ordinary model
 * turn.
 *
 * SEMANTICS (W4):
 *
 *   - quantum expiry is NOT completion, NOT abandonment, NOT cancellation, and
 *     it does NOT withdraw engineering scope: the item stays outstanding;
 *   - the notice only INFORMS the model; ownership is not reassigned here and
 *     no work item is invented — the model proposes the next item through the
 *     existing `task_work_ledger` tool;
 *   - the notice is consumed AT MOST ONCE per committed transition, and is
 *     discarded as stale when the ledger state has moved past it (the model has
 *     already re-selected, or the committed revision no longer matches the
 *     effect). A stale effect therefore cannot change current ownership;
 *   - exact accounting first: the CURRENT turn's round charge is awaited before
 *     the notice is rendered, so the eighth chargeable round reaches the
 *     scheduling boundary deterministically instead of racing the dispatch.
 *
 * Returns `null` when there is nothing to consume (no ledger, no committed
 * effect, or a stale one). Never throws.
 */
export async function consumeTaskWorkLedgerSchedulingNotice(sessionId: string | undefined): Promise<string | null> {
	if (!sessionId) return null
	const binding = registry.get(sessionId)
	if (!binding) return null
	const state = schedulingStates.get(sessionId)
	if (!state) return null
	if (state.charge) {
		try {
			await state.charge
		} catch {
			// A failed charge publishes nothing; the durable state decides.
		}
	}
	const notice = state.notice
	if (!notice) return null
	// Consume once: the effect is not re-delivered on later turns.
	state.notice = null

	const model = binding.coordinator.model()
	if (model.status.kind === "terminal") return null
	if (model.activeItemId !== null) {
		// Ownership has already been assigned by an authorized proposal. The
		// expired-quantum effect is obsolete information and must not be
		// presented as the current state.
		return null
	}
	if (model.revision !== notice.revision) {
		// The ledger moved past the effect; the notice describes a superseded
		// snapshot.
		return null
	}

	const projection = binding.projection()
	const outstanding =
		projection.mandatoryOutstanding.length > 0
			? ` Outstanding mandatory work: ${projection.mandatoryOutstanding.join("; ")}.`
			: ""
	return truncateNotice(
		`[TASK WORK LEDGER] The execution quantum for "${notice.itemId}" expired ` +
			`(${notice.disposition}, ${notice.roundsUsed}/${notice.roundLimit} chargeable rounds). ` +
			"The item was returned to the parent as UNFINISHED work and remains outstanding: " +
			"expiry is not completion, not abandonment and not cancellation, and no scope was withdrawn." +
			outstanding +
			` Active execution item: none. Continue productive engineering work at revision ${model.revision}: ` +
			"select the next eligible item (the same item may receive another quantum) or report a real blocker " +
			`with \`${TASK_WORK_LEDGER_TOOL_NAME}\`.`,
	)
}

// ---------------------------------------------------------------------------
// Model-callable tool (bounded proposals only)
// ---------------------------------------------------------------------------

export const TASK_WORK_LEDGER_TOOL_NAME = "task_work_ledger"

export interface TaskWorkLedgerToolInput {
	operation: "inspect" | "propose_breakdown" | "select" | "checkpoint" | "report_blocker" | "request_verification"
	parentItemId?: string
	itemId?: string
	items?: TWLItemSpecInput[]
	checkpointId?: string
	summary?: string
	evidenceRefs?: string[]
	nextAction?: string | null
	blockers?: string[]
}

function readString(record: Record<string, unknown>, key: string): string {
	const value = record[key]
	if (typeof value !== "string" || value.trim().length === 0) {
		throw new Error(`${key} must be a non-empty string`)
	}
	return value
}

function readOptionalString(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key]
	if (value === undefined || value === null) return undefined
	if (typeof value !== "string") {
		throw new Error(`${key} must be a string when provided`)
	}
	return value
}

function readStringArray(record: Record<string, unknown>, key: string): string[] {
	const value = record[key]
	if (value === undefined) return []
	if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
		throw new Error(`${key} must be an array of strings`)
	}
	return value as string[]
}

function readItemSpecs(record: Record<string, unknown>): TWLItemSpecInput[] {
	const value = record.items
	if (!Array.isArray(value)) {
		throw new Error("items must be an array")
	}
	return value.map((entry) => {
		if (entry === null || typeof entry !== "object") {
			throw new Error("each item must be an object")
		}
		const spec = entry as Record<string, unknown>
		return {
			itemId: readString(spec, "itemId"),
			title: readString(spec, "title"),
			parentItemId: readOptionalString(spec, "parentItemId") ?? null,
			dependencies: readStringArray(spec, "dependencies"),
			verificationCondition: readOptionalString(spec, "verificationCondition") ?? null,
			nextAction: readOptionalString(spec, "nextAction") ?? null,
		}
	})
}

function readOptionalRevision(record: Record<string, unknown>): number | undefined {
	const value = record.expectedRevision
	if (value === undefined || value === null) return undefined
	if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
		throw new Error("expectedRevision must be a positive integer when provided")
	}
	return value
}

/** Hard bound on how many items one inspection may return. */
const TWL_INSPECT_ITEM_LIMIT = 40

interface TWLInspectedItem {
	readonly itemId: string
	readonly title: string
	readonly state: string
	readonly parentItemId: string | null
	/** Prerequisites that are still not dispositioned. */
	readonly unresolvedPrerequisites: string[]
	readonly checkpoint: string | null
	readonly nextAction: string | null
}

/**
 * Bounded, TARGETED inspection.
 *
 * Enough to choose the next item — identity, title, state, unresolved
 * prerequisites, checkpoint and next action — without dumping the canonical
 * ledger or any internal coordinator state.
 */
function inspectItems(model: { items: TWLWorkItemJson[] }, itemId: string | undefined): TWLInspectedItem[] {
	const byId = new Map(model.items.map((item) => [item.itemId, item]))
	const isDispositioned = (id: string): boolean => {
		const item = byId.get(id)
		return item !== undefined && (item.state === "verified" || item.state === "withdrawn")
	}
	const project = (item: TWLWorkItemJson): TWLInspectedItem => ({
		itemId: item.itemId,
		title: truncateText(item.title, 160),
		state: item.state,
		parentItemId: item.parentItemId,
		unresolvedPrerequisites: [...item.dependencies, ...item.blockers].filter(
			(prerequisite) => prerequisite !== item.itemId && !isDispositioned(prerequisite),
		),
		checkpoint: item.checkpoint === null ? null : truncateText(item.checkpoint.summary, 200),
		nextAction: item.nextAction === null ? null : truncateText(item.nextAction, 200),
	})

	if (itemId !== undefined) {
		const requested = byId.get(itemId)
		if (!requested) return []
		const children = model.items.filter((item) => item.parentItemId === itemId)
		return [project(requested), ...children.slice(0, TWL_INSPECT_ITEM_LIMIT - 1).map(project)]
	}
	return model.items
		.filter((item) => item.state !== "verified" && item.state !== "withdrawn")
		.slice(0, TWL_INSPECT_ITEM_LIMIT)
		.map(project)
}

function truncateText(value: string, limit: number): string {
	const normalized = value.replace(/\s+/g, " ").trim()
	return normalized.length <= limit ? normalized : `${normalized.slice(0, Math.max(0, limit - 3))}...`
}

/**
 * The one stable model-callable work-ledger tool.
 *
 * Deliberately NOT registered through the command-policy adapter: every
 * operation is a bounded proposal against durable engineering state, it cannot
 * mutate the workspace and it cannot publish a verdict. Anything that needs
 * approval (edits, commands) continues to go through its own authority.
 */
export function createTaskWorkLedgerTool(binding: TaskWorkLedgerSessionBinding): AgentTool {
	return createTool({
		name: TASK_WORK_LEDGER_TOOL_NAME,
		description:
			"Propose work-ledger operations for this task. The ledger is the durable record of what the task still owes; " +
			"it is owned by the host, and this tool can only PROPOSE. Operations: " +
			'"inspect" reads the current outstanding work; ' +
			'"propose_breakdown" adds child items under a parent item (bounded, acyclic, additive); ' +
			'"select" makes one eligible item the active execution target; ' +
			'"checkpoint" records a real checkpoint summary plus the next action (never invent one); ' +
			'"report_blocker" records explicit prerequisites the item waits on; ' +
			'"request_verification" asks the HOST to verify the item against its ORIGINAL, authorized condition. ' +
			"This tool cannot verify an item, cannot inject a verdict, cannot withdraw or cancel work, and cannot " +
			"substitute evidence for a completion condition.",
		inputSchema: {
			type: "object",
			properties: {
				operation: {
					type: "string",
					enum: ["inspect", "propose_breakdown", "select", "checkpoint", "report_blocker", "request_verification"],
				},
				expectedRevision: {
					type: "number",
					description:
						"The committed ledger revision this proposal was formed against. REQUIRED for every mutation; a stale value is refused rather than rebased. `inspect` returns the current revision.",
				},
				parentItemId: { type: "string", description: "Parent item for propose_breakdown." },
				itemId: {
					type: "string",
					description: "Target item for select / checkpoint / report_blocker / request_verification.",
				},
				items: {
					type: "array",
					description: "Child item specs for propose_breakdown.",
					items: {
						type: "object",
						properties: {
							itemId: { type: "string" },
							title: { type: "string" },
							parentItemId: { type: "string" },
							dependencies: { type: "array", items: { type: "string" } },
							verificationCondition: {
								type: "string",
								description:
									"Machine-checkable conditions: 'exists:<path>' or 'structure:<path>:<marker>|<marker>'. Any other text is treated as semantic and cannot be machine-verified.",
							},
							nextAction: { type: "string" },
						},
						required: ["itemId", "title"],
					},
				},
				checkpointId: { type: "string", description: "Stable checkpoint identity for checkpoint." },
				summary: { type: "string", description: "What was actually established. Required for checkpoint." },
				evidenceRefs: { type: "array", items: { type: "string" } },
				nextAction: { type: "string", description: "The real next action; omit when there is none." },
				blockers: {
					type: "array",
					items: { type: "string" },
					description: "Explicit prerequisites for report_blocker.",
				},
			},
			required: ["operation"],
		},
		timeoutMs: 10_000,
		retryable: false,
		maxRetries: 0,
		execute: async (input: unknown) => {
			if (input === null || typeof input !== "object") {
				return [{ ok: false, error: "task_work_ledger input must be an object" }]
			}
			const record = input as Record<string, unknown>
			try {
				return [await runLedgerProposal(binding, record)]
			} catch (error) {
				return [{ ok: false, error: error instanceof Error ? error.message : String(error) }]
			}
		},
	})
}

async function runLedgerProposal(binding: TaskWorkLedgerSessionBinding, record: Record<string, unknown>): Promise<unknown> {
	const operation = readString(record, "operation")
	const coordinator = binding.coordinator
	const committedRevision = coordinator.committedRevision()
	// Proposals are checked against the ENGINEERING revision: round charging is an
	// accounting observation that advances the durable revision but does not
	// change what the task owes, and the model cannot observe a charge that
	// commits in the same turn before its tool call runs.
	const engineeringRevision = coordinator.engineeringRevisionValue()
	const expectedRevision = readOptionalRevision(record)

	// Every MUTATION proposal must carry the revision it was formed against.
	// A stale proposal is REFUSED, never silently rebased onto current state.
	if (operation !== "inspect") {
		if (expectedRevision === undefined) {
			return {
				ok: false,
				operation,
				disposition: "refused",
				reason: "expectedRevision is required for mutation proposals",
				revision: committedRevision,
				engineeringRevision,
			}
		}
		if (expectedRevision !== engineeringRevision) {
			return {
				ok: false,
				operation,
				disposition: "stale_proposal",
				reason: `proposal formed at revision ${expectedRevision}, engineering revision is ${engineeringRevision}`,
				revision: committedRevision,
				engineeringRevision,
			}
		}
	}

	const settle = (pending: Promise<TWLOpOutcome>) =>
		settlement(operation, pending, () => coordinator.engineeringRevisionValue())

	switch (operation) {
		case "inspect":
			return {
				ok: true,
				operation,
				revision: committedRevision,
				engineeringRevision,
				activeItemId: coordinator.model().activeItemId,
				projection: binding.projection(),
				items: inspectItems(coordinator.model(), readOptionalString(record, "itemId")),
			}
		case "propose_breakdown": {
			const parentItemId = readOptionalString(record, "parentItemId") ?? "root"
			const items = readItemSpecs(record)
			return await settle(coordinator.proposeBreakdown(parentItemId, items))
		}
		case "select": {
			const itemId = readString(record, "itemId")
			return await settle(coordinator.selectItem(itemId))
		}
		case "checkpoint": {
			const itemId = readString(record, "itemId")
			const checkpointId = readString(record, "checkpointId")
			const summary = readString(record, "summary")
			const evidenceRefs = readStringArray(record, "evidenceRefs")
			const nextAction = readOptionalString(record, "nextAction") ?? null
			return await settle(coordinator.checkpoint(itemId, checkpointId, summary, evidenceRefs, nextAction))
		}
		case "report_blocker": {
			const itemId = readString(record, "itemId")
			const blockers = readStringArray(record, "blockers")
			return await settle(coordinator.block(itemId, blockers))
		}
		case "request_verification": {
			const itemId = readString(record, "itemId")
			return await settle(binding.verifyItem(itemId))
		}
		default:
			return {
				ok: false,
				disposition: "refused",
				reason: `unsupported operation: ${operation}`,
				revision: committedRevision,
			}
	}
}

/**
 * Report the ACTUAL disposition of a proposal.
 *
 * A refused or failed commit is reported as such — never as an optimistic
 * success — and the authoritative committed revision is always included.
 */
async function settlement(
	operation: string,
	pending: Promise<TWLOpOutcome>,
	engineeringRevision: () => number,
): Promise<unknown> {
	const outcome = await pending
	const revision = outcome.kind === "commit_failed" ? outcome.committedRevision : outcome.model.revision
	// The model forms its NEXT proposal against this value.
	const engineeringRevisionAfter = engineeringRevision()
	switch (outcome.kind) {
		case "committed":
			return {
				ok: true,
				operation,
				disposition: "committed",
				revision,
				engineeringRevision: engineeringRevisionAfter,
				effect: outcome.effect,
				projection: outcome.projection,
			}
		case "not_persisted":
			return {
				ok: true,
				operation,
				disposition: "no_effect",
				revision,
				engineeringRevision: engineeringRevisionAfter,
				effect: outcome.effect,
				projection: outcome.projection,
			}
		case "refused":
			return {
				ok: false,
				operation,
				disposition: "refused",
				reason: outcome.violation,
				revision,
				engineeringRevision: engineeringRevisionAfter,
				projection: outcome.projection,
			}
		case "commit_failed":
			return {
				ok: false,
				operation,
				disposition: "commit_failed",
				reason: outcome.cause,
				revision,
				engineeringRevision: engineeringRevisionAfter,
			}
	}
}

function describeOutcome(outcome: { kind: string; violation?: string; cause?: string }): string {
	if (outcome.kind === "refused") return `refused:${outcome.violation ?? "unknown"}`
	if (outcome.kind === "commit_failed") return `commit_failed:${outcome.cause ?? "unknown"}`
	return outcome.kind
}
