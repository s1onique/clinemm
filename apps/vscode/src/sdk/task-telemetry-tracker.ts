/**
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A
 *
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
 *  - `recoveryFailures` renamed to `recoveryBudgetFailures` on the
 *    wire (faithful to `episodeFailures`' actual bounded-recovery
 *    semantics, not "all recoverable failures").
 *  - Terminal freeze is now reopenable: `streaming` /
 *    `awaiting_approval` on the same task clears `endedAt` so a
 *    same-task follow-up resumes ticking. "First terminal wins"
 *    means "first terminal within the current stopped interval".
 *
 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
 *  - Adds a fourth cumulative metric: `runtimeErrorCount`, the number
 *    of structured ClineMM runtime error incidents attributable to
 *    the current visible task session (EPERM during process-tree
 *    termination, EACCES, ENOENT, spawn failure, helper IPC failure,
 *    bounded subprocess timeout, …). The webview renders this as a
 *    compact "⚠ N" glyph next to the existing recovery-interventions
 *    strip.
 *  - Monotonic within a task, resets only on new task identity,
 *    saturates at `Number.MAX_SAFE_INTEGER` (so a runaway burst can
 *    never wrap). The increment is a pure observer operation — no
 *    React coupling, no functional updater side effects, no log
 *    scraping.
 *
 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01-CORRECTION01:
 *  - Narrows the contract from "task-scoped" to "current visible
 *    task session". Concretely: `startTask(newId)` is destructive —
 *    the previous task's count is NOT retained, and a subsequent
 *    `startTask` to a previously-incident-bearing task starts at 0.
 *    This matches the existing pattern of every other counter on
 *    this tracker (`toolCalls`, `recoveryBudgetFailures`,
 *    `prevEpisodeFailures`, `mechanism`): they all reset on a new
 *    task identity and there is no per-id cache. The tracker is a
 *    single session-global instance owned by the SdkController for
 *    the controller's lifetime; durable task telemetry lives in
 *    `state.ts` / `taskHistory.json`, which currently does NOT
 *    project this counter. REC-06 (unit) and REC-BE-13 (composition)
 *    pin this contract.
 *
 * Host-owned task telemetry accumulator.
 *
 * Tracks four cumulative metrics for the **visible task** (the one the
 * TaskHeader renders):
 *
 *   1. Elapsed time — derived from `startedAt` (and frozen `endedAt`
 *      during a stopped interval; cleared on same-task continuation).
 *   2. Tool-call count — incremented exactly once per canonical
 *      `tool-started` runtime event.
 *   3. Recovery-budget-failure count — incremented by the positive
 *      delta clamp of `RecoverySnapshot.episodeFailures`. This is a
 *      bounded-recovery episode-budget metric, not a total of all
 *      recoverable tool failures; the wire name and tooltip reflect
 *      that. (NB: deliberately NOT named "control-plane" — control
 *      plane outcomes are a separate thing entirely: host DENY,
 *      user_rejected, runtime_skipped, runtime_aborted. This metric
 *      is a recovery-policy budget counter.)
 *   4. Runtime-error count — incremented by `recordRuntimeError()`
 *      exactly once per structured ClineMM runtime error incident
 *      attributable to the current task. Helper-recovery success does
 *      NOT subtract: an EPERM that was successfully resolved by the
 *      LaunchAgent fallback still counts as a runtime incident
 *      (the user-visible "this task hit a runtime error" fact).
 *      Expected control-flow errno (e.g. ESRCH from a
 *      `kill(-pgid, 0)` probe on an already-departed group) is
 *      filtered at the call site and never reaches the recorder.
 *
 * The tracker is a pure OBSERVER. It NEVER reads or modifies recovery
 * policy, tool-execution gating, or turn-phase transitions. It has no
 * outbound effect on the runtime — only an inbound read on the event
 * stream the host already subscribes to.
 *
 * Lifetime semantics:
 *
 *   - A new task identity resets all counters and re-stamps `startedAt`.
 *   - Follow-ups on the same visible task keep the original `startedAt`
 *     (and accumulate counters).
 *   - Webview reconnect / React remount does NOT reset: the tracker is
 *     host-owned and persists across `getStateToPostToWebview` calls.
 *   - The tracker's `get()` is a pure snapshot — no allocation, no
 *     React coupling.
 *
 * Terminal-phase freeze (CORRECTION02 reopenable):
 *
 *   - `error` / `resumable` / `completed` transitions on the
 *     `TurnStateTracker` call `observeTurnPhase` and freeze `endedAt`
 *     at the FIRST occurrence within the current stopped interval
 *     (idempotent).
 *   - `streaming` / `awaiting_approval` transitions on the SAME task
 *     clear `endedAt` so the clock resumes ticking. This covers
 *     `askResponse()` follow-ups, `reinitExistingTaskFromId()`
 *     resumes, and retry-after-error flows — all of which are
 *     same-task continuations.
 *   - `awaiting_followup` does NOT freeze — the agent is paused
 *     waiting for user input, but the same visible task continues once
 *     the user replies, so the elapsed clock keeps ticking to
 *     represent "task duration since creation".
 *
 * Privacy: emits nothing more than bounded integers and timestamps.
 */
import type { AgentRuntimeRecoverySnapshot, ToolRuntimeOutcome } from "@cline/shared"
import type {
	MycLastCall,
	MycOperationWire,
	MycOutcomeWire,
	MycPrimeStatusWire,
	MycTelemetrySummary,
	RuntimeErrorIncident,
	TaskDurationSnapshot,
	TaskHeaderTelemetryStrip,
	ToolMechanismSummary,
	ToolOutcomeSummary,
	TurnPhase,
} from "@shared/ExtensionMessage"
import type { TaskDurationPersistence } from "@shared/HistoryItem"
import { Logger } from "@/shared/services/Logger"
import type { MycPrimeStatus } from "./myc-prime-automation"
import { type MonotonicClock, TaskDurationAccountant } from "./task-duration-accounting"
import { recordMechanism as accumulateMechanism, emptyMechanismSummary } from "./tool-mechanism-classifier"

/**
 * Phases that freeze the elapsed clock. `awaiting_followup` is NOT in
 * this set — the same task continues when the user replies.
 */
const TERMINAL_PHASES = new Set(["error", "resumable", "completed"])

/**
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
 *
 * Phases that REOPEN the elapsed clock on the same task. These are
 * the active-task phases — when the agent is being driven again on
 * the same task identity, the previously frozen `endedAt` is cleared
 * so the clock resumes ticking while preserving `startedAt` and the
 * cumulative counters.
 */
const CONTINUATION_PHASES = new Set(["streaming", "awaiting_approval"])

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the closed set of
 * authoritative runtime phases. `observeTurnPhase` receives the phase
 * as a plain `string` (the pre-existing signature is kept for wire
 * compatibility with every existing caller and test), so the tracker
 * narrows it to the canonical `TurnPhase` union before handing it to
 * the duration accumulator.
 *
 * An unknown phase string is NOT classified — it is simply ignored by
 * the accumulator, so a future phase added upstream can never silently
 * become ACTIVE or WAITING.
 */
const TURN_PHASES: ReadonlySet<string> = new Set<TurnPhase>([
	"idle",
	"streaming",
	"awaiting_approval",
	"awaiting_followup",
	"compacting",
	"completed",
	"error",
	"resumable",
])

/**
 * Narrow an arbitrary phase string to the canonical `TurnPhase` union.
 */
export function isTurnPhase(phase: string): phase is TurnPhase {
	return TURN_PHASES.has(phase)
}

/**
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION01:
 *
 * The chosen authority for the bounded-recovery episode-budget UI
 * metric. Note that this is NOT the same as "every recoverable tool
 * failure observed during this task" — `episodeFailures` only
 * increments while the recovery second stage is `idle`. Once the
 * second stage is `armed` or `terminating`, additional recoverable
 * failures do not increment it (the bounded-continuation turn is
 * consumed but not counted). The wire field is therefore
 * `recoveryBudgetFailures` (see CORRECTION02).
 *
 * Why this single authority and not the other recovery counters:
 *
 * - `currentRepairAttempts` describes family-level pressure; it can
 *   be non-zero even when no individual tool call failed in this
 *   episode (a family may be in a long retry loop driven by
 *   transient downstream errors that the model eventually succeeds
 *   on). Including it in the same metric as `episodeFailures` would
 *   double-count the same recovery fact.
 *
 * - `circuitNoticeCount` is a bounded-recovery exhaustion notice — a
 *   LATER consequence of the same failure that already incremented
 *   `episodeFailures`, not an independent intervention.
 */
function readEpisodeFailures(recovery: AgentRuntimeRecoverySnapshot): number {
	return recovery.episodeFailures
}

/**
 * Monotone clamp on `episodeFailures`. A decrease (episode reset on a
 * new family) does not subtract; only forward jumps accumulate. This
 * keeps a task-lifetime cumulative count of the bounded-recovery
 * episode-budget counter across the lifetime of the visible task.
 */
function countRecoveryDelta(prev: number, next: number): number {
	if (next > prev) {
		return next - prev
	}
	return 0
}

/**
 * ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01 (host classifier, ACT §6):
 *
 * Maps a canonical myc tool name to its bounded wire operation
 * classification. Names follow the real MCP server's tool surface
 * (`myc_prime`, `myc_recall`, `myc_remember`, `myc_update`,
 * `myc_ready`, `myc_link`); anything else is bucketed as `"other"`
 * to keep the wire bounded.
 */
function classifyMycOperation(toolName: string): MycOperationWire {
	switch (toolName) {
		case "myc_prime":
			return "prime"
		case "myc_recall":
			return "recall"
		case "myc_remember":
			return "remember"
		case "myc_update":
			return "update"
		case "myc_ready":
			return "ready"
		case "myc_link":
			return "link"
		default:
			return "other"
	}
}

/**
 * Per ACT §6: only the canonical retrieval-like operations count
 * toward retrieval usefulness. Mutations (`remember`, `update`,
 * `link`) MUST NOT distort retrieval counts.
 */
function isRetrievalLikeOperation(op: MycOperationWire): boolean {
	return op === "prime" || op === "recall" || op === "ready"
}

/**
 * Canonical myc server names matched by the observer. Mirrors
 * `resolveMycServerName` from `apps/vscode/src/sdk/myc-prime-automation.ts`
 * so the tracker filter agrees with the prime helper. A recordMycToolCall
 * for any other serverName is silently ignored — the upstream
 * SdkController gate is the load-bearing filter (ACT §17), and this
 * guard is the redundant safety net so a future drift in the upstream
 * gate cannot poison the counter.
 */
const MYC_SERVER_NAMES: ReadonlySet<string> = new Set(["myc", "myc-mcp"])

export class TaskTelemetryTracker {
	private currentTaskId: string | undefined
	private startedAt: number | undefined
	private endedAt: number | undefined
	// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the authoritative
	// ACTIVE / WAITING / UNKNOWN duration accumulator. It is driven by
	// the SAME authoritative `TurnPhase` transition stream the tracker
	// already observes (`observeTurnPhase`), so no second lifecycle
	// state machine is introduced. The clock is injectable so the
	// deterministic tests can drive an exact synthetic chronology.
	private readonly durationAccountant: TaskDurationAccountant
	// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
	// F5): the execution epoch of the LAST phase write the accounting
	// accepted.
	//
	// The epoch is the EXISTING conversation/replica fence
	// (`MessageIdMinter.epoch`) that every production phase writer
	// already stamps. The accounting does not invent a parallel epoch
	// counter: it binds to the authority the runtime already owns, so
	// a phase write from a SUPERSEDED epoch cannot reopen the
	// accounting.
	//
	// `undefined` means "no epoch constraint was supplied" - the
	// legacy untagged writer path and the test harnesses. It is NOT
	// epoch 0.
	private lastAccountedEpoch: number | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
	 * F5): the READ of the CURRENT conversation/replica epoch.
	 *
	 * The epoch fence (`MessageIdMinter.epoch`) is bumped by the host at
	 * every conversation/turn boundary. The accounting reads the CURRENT
	 * fence value so it can tell a write that belongs to a SUPERSEDED
	 * epoch from a write that belongs to the live one.
	 *
	 * This is NOT a second epoch counter: it is a READ of the EXISTING
	 * authority. When the provider is absent (the test harnesses and
	 * the partial controllers), the accounting has no epoch constraint
	 * and every write is accepted — the legacy behaviour.
	 */
	private readonly readCurrentEpoch: (() => number | undefined) | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * the CAPTURE ORDER reader.
	 *
	 * It mints the process-wide monotonic sequence that stamps every
	 * persistence capture. It reuses the EXISTING `MessageIdMinter`
	 * counter that already orders every other host-side observation —
	 * no parallel counter is introduced.
	 *
	 * When it is absent (the test harnesses and partial controllers) the
	 * capture order falls back to a LOCAL counter on the tracker, so the
	 * ordering authority is always present and always monotonic.
	 */
	private readonly readCaptureSeq: () => number
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * the LOCAL capture-order fallback. It is used only when no
	 * process-wide reader is supplied (the partial test harnesses).
	 *
	 * It is declared as `number | undefined` and initialized lazily so
	 * the counter is correct even for a tracker built without running
	 * the constructor.
	 */
	private localCaptureSeq: number | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * the next LOCAL capture order.
	 */
	private nextLocalCaptureSeq(): number {
		const next = (this.localCaptureSeq ?? 0) + 1
		this.localCaptureSeq = next
		return next
	}
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
	 * W2): the CONTENT SIGNATURE of the last published duration snapshot.
	 *
	 * The publication identity is minted ONLY when the snapshot's content
	 * changes. A re-render of the SAME publication (the host pushes the
	 * state again without the duration changing) keeps the previous
	 * identity, so the webview keeps the same anchor — the quiet-gate
	 * behaviour is preserved.
	 *
	 * A REPLACEMENT publication (any content change: a new elapsed value,
	 * a phase change, a coverage downgrade, a waiting-reason change)
	 * mints a NEW identity, so the webview re-anchors to the
	 * replacement instead of extrapolating it from the previous
	 * publication's anchor.
	 */
	private lastPublishedDurationSignature: string | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
	 * W2): the publication identity of the last published duration
	 * snapshot. It reuses the EXISTING process-wide `MessageIdMinter`
	 * sequence (the same reader as the persistence capture order) — no
	 * parallel counter is introduced.
	 */
	private lastPublishedDurationId: number | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
	 * W2): the publication identity for the CURRENT duration snapshot.
	 *
	 * Returns the previous identity when the content is unchanged, and a
	 * freshly minted one when the content changed. `undefined` when no
	 * duration snapshot is published at all.
	 */
	private resolveDurationPublicationId(duration: TaskDurationSnapshot | undefined): number | undefined {
		if (!duration) {
			return undefined
		}
		const signature = [
			duration.taskId,
			duration.elapsedMs,
			duration.activeMs,
			duration.waitingMs,
			duration.unknownMs,
			duration.phase,
			duration.waitingReason ?? "",
			duration.coverage,
		].join("|")
		if (signature === this.lastPublishedDurationSignature) {
			// The SAME publication: keep the identity (and therefore the
			// webview's anchor).
			return this.lastPublishedDurationId
		}
		this.lastPublishedDurationSignature = signature
		this.lastPublishedDurationId = this.readCaptureSeq()
		return this.lastPublishedDurationId
	}
	private toolCalls = 0
	private recoveryBudgetFailures = 0
	private prevEpisodeFailures = 0
	// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01:
	// bounded mechanism projection (edit / command / search / read / mcp /
	// other) derived from the canonical toolName of every `tool-started`
	// runtime event. `total` in this summary is conserved against the
	// `toolCalls` counter; see the TES-IMPL-01 contract.
	private mechanism: ToolMechanismSummary = emptyMechanismSummary()
	// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01 (TES-OUT-01):
	// bounded RUNTIME-OUTCOME projection (succeeded / failed / pending /
	// unknown) joined against the counted tool starts.
	//
	// `pendingToolCallIds` maps a counted tool start's canonical
	// `toolCallId` to the number of counted starts still awaiting a
	// terminal outcome for that id. A COUNT (not a boolean) is
	// deliberate: repeated starts that reuse one tool-call id MUST NOT
	// be collapsed into a single execution, and each terminal outcome
	// discharges exactly ONE pending start.
	//
	// A counted start WITHOUT a stable identity cannot be joined to any
	// terminal outcome (joining chronologically is forbidden), so it is
	// classified `unknown` at observation time and never joins the map.
	private pendingToolCallIds = new Map<string, number>()
	private outcomeSucceeded = 0
	private outcomeFailed = 0
	private outcomePending = 0
	private outcomeUnknown = 0
	// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: cumulative count of
	// structured ClineMM runtime error incidents attributable to the
	// current task. Saturates at `Number.MAX_SAFE_INTEGER` so a runaway
	// burst (e.g. a busy-loop helper-fallback race) cannot wrap to a
	// negative or lossy integer. The field is added to the wire strip
	// only when non-zero (see `get()`); the webview treats absence as
	// zero, so a Hub/Remote host that hasn't projected the field yet
	// still renders a clean header.
	private runtimeErrorCount = 0
	// ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
	// Live ownership gauge — number of ClineMM-owned command
	// containment units currently alive. Set by the host via
	// `recordActiveCommandJobs(n)` whenever the
	// CommandJobManager's active map changes. Saturates at MAX_SAFE
	// like the runtime-error counter; the wire emits only when > 0
	// (see `get()`).
	private activeCommandJobs = 0
	// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: per-task myc operational
	// telemetry state. All counters saturate at `MAX_SAFE_INTEGER` to
	// match the existing pattern. The webview projection is a single
	// `MycTelemetrySummary` field; the public profile never sees
	// `myc` because the host projects this field ONLY when the
	// extension is running under `CLINEMM_RUNTIME_PROFILE=dogfood`.
	// There is no telemetry emission, no PostHog, no OTEL — the
	// projection is a task-local operational instrument panel
	// only (ACT §25).
	private mycConfigured = false
	private mycCallsTotal = 0
	private mycCallsSuccessful = 0
	private mycCallsFailed = 0
	private mycRetrievalCalls = 0
	private mycUsefulRetrievals = 0
	private mycPrimeStatus: MycPrimeStatusWire = "idle"
	private mycPrimeAttempted = false
	private mycLast: MycLastCall | undefined

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01:
	 *
	 * The optional `clock` is the MONOTONIC clock source used for the
	 * ACTIVE / WAITING / UNKNOWN interval arithmetic. It is injectable
	 * so the deterministic production-seam tests can drive an exact
	 * synthetic chronology without sleeping.
	 *
	 * Production passes nothing — the accumulator then uses the host's
	 * monotonic time source (`performance.now()`), which is immune to
	 * wall-clock adjustments.
	 */
	constructor(clock?: MonotonicClock, readCurrentEpoch?: () => number | undefined, readCaptureSeq?: () => number) {
		this.durationAccountant = new TaskDurationAccountant(clock)
		this.readCurrentEpoch = readCurrentEpoch
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 /
		// W3): the capture order. The process-wide reader is preferred;
		// the local fallback keeps the ordering authority present and
		// monotonic even in the partial test harnesses.
		this.readCaptureSeq = readCaptureSeq ?? (() => this.nextLocalCaptureSeq())
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: restore a
	 * persisted duration accounting record for the CURRENT task
	 * identity.
	 *
	 * The record is the accumulated totals plus the phase the task was
	 * in — NOT a process-local monotonic timestamp, which is not
	 * transferable across processes. The interval spanning the restart
	 * is therefore NOT claimed: the restored accounting re-opens an
	 * interval in the recorded category from the CURRENT monotonic
	 * clock, so an unobservable gap is never silently classified.
	 *
	 * Restoring is idempotent: restoring the same record twice yields
	 * the same totals (the record REPLACES the totals, it does not
	 * add to them), so a duplicate recovery cannot double-count.
	 *
	 * A task identity that does not match the current one is ignored —
	 * the accounting is bound to the task identity.
	 *
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W2)
	 * — the RESTORE OWNERSHIP.
	 *
	 *   The restore is authorized EXACTLY ONCE, at task activation,
	 *   BEFORE the live accounting has begun. The live accounting starts
	 *   at the first authoritative phase transition; from that moment on
	 *   the live accounting holds a NEWER phase, a NEWER interval anchor
	 *   and NEWER totals than any persisted record, so a record applied
	 *   then is an OBSERVATION OF THE PAST and is explicitly REJECTED.
	 *
	 *   A rejected restore is a no-op: it does not alter any accumulated
	 *   total, does not change the lifecycle phase, does not reset an
	 *   open interval's anchor and does not freeze a live accounting.
	 */
	restoreDurationAccounting(
		taskId: string,
		record: TaskDurationPersistence | undefined,
		hasUnobservedHistory?: boolean,
	): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId !== taskId) {
			Logger.debug(`[TaskTelemetryTracker] restoreDurationAccounting for a different task id; ignored (taskId=${taskId})`)
			return this.get()
		}
		if (!record) {
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01
			// (CORRECTION-01 / W1): a task with NO accounting record but
			// a REAL history is a LEGACY task. Its history was never
			// observed by the accounting, so the coverage is declared
			// PARTIAL — the live part of a resumed session is measured
			// and the unobserved history is disclosed rather than
			// silently excluded from a "complete" claim.
			//
			// A task with NO history at all is genuinely new: it has no
			// unobserved history, so its coverage stays "complete".
			if (hasUnobservedHistory === true) {
				this.durationAccountant.markHistoricalCoveragePartial()
			}
			// A legacy task with no persisted accounting record: the
			// accounting stays absent. The UI renders "unavailable" —
			// never a fabricated zero.
			Logger.debug(`[TaskTelemetryTracker] restoreDurationAccounting with no persisted record; ignored (taskId=${taskId})`)
			return this.get()
		}
		if (this.durationAccountant.restoreRejected) {
			// The live accounting already began (or a record was already
			// applied). The record is an observation of the past and is
			// REJECTED as a whole.
			Logger.debug(
				`[TaskTelemetryTracker] rejecting a stale duration checkpoint for a task whose live accounting has already begun (taskId=${taskId})`,
			)
			return this.get()
		}
		this.durationAccountant.restore(record)
		return this.get()
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the persistence
	 * projection of the current duration accounting.
	 *
	 * Returns `undefined` when no task is active (nothing to persist).
	 */
	get durationPersistence(): TaskDurationPersistence | undefined {
		if (this.currentTaskId === undefined) {
			return undefined
		}
		return this.durationAccountant.persistenceProjection()
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / W2
	 * R2): the CLOSED-interval totals of the current accounting.
	 *
	 * The live snapshot includes the currently-open interval, which would
	 * MASK a rollback of the closed totals. This read-only accessor
	 * exposes the closed totals directly.
	 */
	get durationClosedTotals(): { activeMs: number; waitingMs: number; unknownMs: number } {
		return this.durationAccountant.closedTotals
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / W2
	 * R4): does an authoritative accounting EXIST for the current task?
	 *
	 * A legacy task (recorded before the accounting existed) has NO
	 * accounting. The accumulator holds zeros for it, but those zeros are
	 * the ABSENCE of a measurement. The tracker therefore withholds the
	 * `duration` wire field for such a task and the webview renders
	 * "unavailable" — never a fabricated complete zero.
	 */
	get hasDurationAccounting(): boolean {
		return this.currentTaskId !== undefined && this.durationAccountant.accountingAvailable
	}

	/**
	 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — READ-ONLY,
	 * SUBJECT-CHECKED task-timing capture for a terminal-report seam.
	 *
	 * WHY THIS EXISTS AND NOT `get()`. `get()` reads the duration BUT ALSO
	 * resolves/mints the header publication identity when the content signature
	 * changes. Invoking it from a terminal-reporting seam would introduce that
	 * unrelated header-publication side effect. This accessor projects the SAME
	 * incumbent OBS05 accountant snapshot and the SAME existing wall-clock
	 * anchor WITHOUT touching the publication identity.
	 *
	 * SUBJECT BINDING. It returns `undefined` when the tracker is bound to a
	 * DIFFERENT task identity (a stale / mismatched subject): the caller must
	 * then report the timing component unavailable rather than borrow another
	 * subject's snapshot. A blank subject or no active task also yields
	 * `undefined`.
	 *
	 * RETURNED VALUE. The snapshot is a fresh COPY taken at the capture
	 * boundary, so it is independent of any future accountant update (a
	 * cancelled/failed report keeps the accounting as of that boundary).
	 */
	captureTaskTimingForSubject(subjectTaskId: string):
		| {
				readonly subjectTaskId: string
				readonly taskStartedAtMs: number | undefined
				readonly duration: TaskDurationSnapshot | undefined
		  }
		| undefined {
		const subject = typeof subjectTaskId === "string" ? subjectTaskId.trim() : ""
		if (subject.length === 0) return undefined
		if (this.currentTaskId !== subject) return undefined
		const snapshot = this.durationAccountant.snapshot(subject)
		return {
			subjectTaskId: subject,
			taskStartedAtMs: this.startedAt,
			duration: snapshot === undefined ? undefined : { ...snapshot },
		}
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / F1):
	 * the persistence projection TOGETHER with the task identity it is
	 * bound to.
	 *
	 * The identity and the record MUST travel together. A consumer that
	 * derived the destination task id independently of the record could
	 * write an unbound accounting record into a DIFFERENT task's history
	 * slot — a cross-task misattribution. Returning the pair makes that
	 * structurally impossible.
	 *
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * the pair also carries the CAPTURE ORDER — the process-wide
	 * monotonic sequence minted at the moment the projection was read.
	 *
	 * The accumulated TOTALS are NOT an ordering token: a lifecycle
	 * change that does not accrue any time (active -> terminal, a
	 * complete -> partial coverage downgrade, a waiting-reason
	 * transition) produces an EQUAL total, so a totals comparison
	 * silently drops a legitimate newer checkpoint. The capture order is
	 * the authority that actually orders the observations, and it reuses
	 * the EXISTING `MessageIdMinter.nextSeq()` counter that already
	 * orders every other host-side observation. No parallel counter is
	 * introduced.
	 *
	 * Returns `undefined` when no task is active (nothing to persist).
	 */
	get boundDurationPersistence(): { taskId: string; record: TaskDurationPersistence; captureSeq: number } | undefined {
		if (this.currentTaskId === undefined) {
			return undefined
		}
		const record = this.durationAccountant.persistenceProjection()
		if (!record) {
			// AMENDMENT-01 (W2 / R4): no authoritative accounting exists
			// for this task (a legacy task). Nothing is persisted, so a
			// fabricated zero total is never written into the history
			// slot.
			return undefined
		}
		return { taskId: this.currentTaskId, record, captureSeq: this.readCaptureSeq() }
	}

	/**
	 * Start (or re-start) a task's telemetry window.
	 *
	 * - First call ever: stamp `startedAt = Date.now()` for the new task.
	 * - Same task identity as the prior window: do nothing — follow-ups
	 *   on the same visible task must keep accumulating against the
	 *   original start. The `recovery-snapshot` baseline is preserved so
	 *   intra-task recovery counters are NOT zeroed out.
	 * - Different task identity: full reset; stamp a fresh `startedAt`,
	 *   zero all counters, and reset the recovery baseline so the new
	 *   task's positive deltas are measured against its own zero.
	 */
	startTask(taskId: string, startedAt?: number): TaskHeaderTelemetryStrip | undefined {
		const now = startedAt ?? Date.now()
		if (this.currentTaskId === taskId) {
			return this.get()
		}
		this.currentTaskId = taskId
		this.startedAt = now
		this.endedAt = undefined
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: a NEW task
		// identity resets the duration accounting too — a task never
		// inherits another task's active / waiting totals.
		this.durationAccountant.reset()
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
		// W2): a NEW task identity starts a NEW publication generation, so
		// the previous task's publication identity is dropped. Without
		// this the new task's first publication could reuse the previous
		// task's identity and the webview would keep the previous task's
		// anchor.
		this.lastPublishedDurationSignature = undefined
		this.lastPublishedDurationId = undefined
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
		// F5): a NEW task identity starts a NEW execution context, so the
		// epoch fence restarts with it.
		this.lastAccountedEpoch = undefined
		this.toolCalls = 0
		this.recoveryBudgetFailures = 0
		this.prevEpisodeFailures = 0
		this.mechanism = emptyMechanismSummary()
		// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01:
		// reset the V2 outcome projection on a new task identity. The
		// same-task continuation path returns early above and therefore
		// preserves the cumulative projection (TESOUT-08).
		this.resetOutcomeProjection()
		// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: zero the
		// runtime-error counter on a new task identity. Same-task
		// continuation preserves it (the early-return above); only a
		// different task id resets it. This is the load-bearing
		// branch for TASK_ERROR_COUNTER_ISOLATION.
		//
		// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01-CORRECTION01:
		// this is also where the "current visible task session"
		// contract is enforced destructively. A subsequent
		// startTask() to a previously-incident-bearing task id will
		// start at 0 (no per-id cache). REC-06 + REC-BE-13 pin this.
		this.runtimeErrorCount = 0
		// ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
		// zero the live ownership gauge on a new task identity —
		// same-task continuation preserves it.
		this.activeCommandJobs = 0
		// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: zero the myc counters
		// on a new task identity. The `configured` bit is preserved
		// across `startTask` because the MCP server presence is a host
		// configuration fact, not a per-task fact; the next
		// observation will re-affirm it via `setMycConfigured(true)`
		// if the server is still present.
		this.mycCallsTotal = 0
		this.mycCallsSuccessful = 0
		this.mycCallsFailed = 0
		this.mycRetrievalCalls = 0
		this.mycUsefulRetrievals = 0
		this.mycPrimeStatus = "idle"
		this.mycPrimeAttempted = false
		this.mycLast = undefined
		return this.get()
	}

	/**
	 * Freeze the task at a terminal phase. Idempotent: the FIRST call
	 * after `startTask` stamps `endedAt`; later calls are no-ops.
	 *
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION01:
	 * `cancelTask()` may still call this directly to ensure the clock
	 * freezes at cancellation time even before the turn coordinator
	 * transitions to `resumable` (defensive; the turn-state subscription
	 * is the canonical observer).
	 *
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
	 * this primitive is still correct for the cancel-fence path, but
	 * for same-task continuation (user reply on a `completed` task)
	 * the canonical seam is now `observeTurnPhase("streaming")`,
	 * which clears `endedAt` instead of stamping it.
	 */
	endTask(endedAt?: number): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			return this.get()
		}
		if (this.endedAt === undefined) {
			this.endedAt = endedAt ?? Date.now()
		}
		return this.get()
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
	 *
	 * Canonical turn-phase observer. Called from the
	 * `TurnStateTracker.subscribe` hook whenever the UI phase changes.
	 *
	 *  - Terminal phases (`error` / `resumable` / `completed`) freeze
	 *    the elapsed clock at the FIRST occurrence within the current
	 *    stopped interval (idempotent).
	 *  - Active-task phases (`streaming` / `awaiting_approval`) clear
	 *    `endedAt` to reopen the clock — the same visible task is
	 *    being driven again (a user reply on a `completed` task, a
	 *    resume on a `resumable` task, a retry on an `error` task).
	 *    `startedAt` and the cumulative counters are preserved.
	 *  - The other non-terminal phases (`idle` / `awaiting_followup`)
	 *    leave `endedAt` alone. `idle` only appears when no task is
	 *    active (the tracker is already cleared); `awaiting_followup`
	 *    was deliberately not frozen in CORRECTION01 and likewise
	 *    should not unfreeze.
	 *
	 * "First terminal wins" therefore means: first terminal
	 * transition within the CURRENT stopped interval. A subsequent
	 * active-task transition reopens the interval, and a further
	 * terminal transition freezes again with the new anchorTs.
	 */
	observeTurnPhase(phase: string, anchorTs?: number, epoch?: number): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			return this.get()
		}
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
		// F5): the EXECUTION-EPOCH gate.
		//
		// A phase write that carries an epoch OLDER than the epoch the
		// accounting already accepted belongs to a SUPERSEDED execution
		// epoch. Such a write is a STALE event: it must not reopen the
		// accounting of a frozen epoch, and it must not roll the
		// accounting back.
		//
		// A write with NO epoch (`undefined`) carries no epoch
		// constraint and is accepted - the legacy untagged writer path
		// must keep working.
		//
		// The CURRENT fence value is the reference: a write whose epoch is
		// OLDER than the live fence belongs to a superseded execution
		// epoch, even if the accounting has not yet seen a newer write.
		const currentEpoch = this.readCurrentEpoch?.()
		if (epoch !== undefined && currentEpoch !== undefined && epoch < currentEpoch) {
			Logger.debug(
				`[TaskTelemetryTracker] ignoring a stale phase write for a superseded epoch (epoch=${epoch}, current=${currentEpoch}); the accounting is not reopened`,
			)
			return this.get()
		}
		if (epoch !== undefined && this.lastAccountedEpoch !== undefined && epoch < this.lastAccountedEpoch) {
			Logger.debug(
				`[TaskTelemetryTracker] ignoring a stale phase write for a superseded epoch (epoch=${epoch}, accounted=${this.lastAccountedEpoch}); the accounting is not reopened`,
			)
			return this.get()
		}
		if (epoch !== undefined) {
			this.lastAccountedEpoch = epoch
		}
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the SAME
		// authoritative transition that drives the wall-clock freeze also
		// drives the ACTIVE / WAITING / UNKNOWN classification. The
		// accumulator is phase-driven, so it introduces no second
		// lifecycle state machine and never infers a human wait from UI
		// state.
		//
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 /
		// W5): an UNRECOGNIZED phase does NOT silently continue the
		// previous classification. It closes the current interval and
		// opens an UNKNOWN one, so the time after it is reported as
		// unclassifiable rather than attributed to the previous category.
		if (isTurnPhase(phase)) {
			this.durationAccountant.observePhase(phase)
		} else {
			Logger.debug(
				`[TaskTelemetryTracker] unrecognized authoritative phase; the accounting continues as UNKNOWN (phase=${phase})`,
			)
			this.durationAccountant.observeUnclassifiedPhase()
		}
		if (TERMINAL_PHASES.has(phase)) {
			if (this.endedAt === undefined) {
				this.endedAt = anchorTs ?? Date.now()
			}
		} else if (CONTINUATION_PHASES.has(phase)) {
			// Same-task continuation: unfreeze the elapsed clock while
			// preserving startedAt and the cumulative counters.
			this.endedAt = undefined
		}
		return this.get()
	}

	/**
	 * Clear all telemetry (called when no task is active).
	 */
	clear(): TaskHeaderTelemetryStrip | undefined {
		this.currentTaskId = undefined
		this.startedAt = undefined
		this.endedAt = undefined
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: clearing the
		// telemetry window clears the duration accounting with it.
		this.durationAccountant.reset()
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
		// W2): the publication generation is cleared with it, so the next
		// task's first publication cannot reuse the previous task's
		// publication identity.
		this.lastPublishedDurationSignature = undefined
		this.lastPublishedDurationId = undefined
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
		// F5): a NEW task identity starts a NEW execution context, so the
		// epoch fence restarts with it.
		this.lastAccountedEpoch = undefined
		this.toolCalls = 0
		this.recoveryBudgetFailures = 0
		this.prevEpisodeFailures = 0
		this.mechanism = emptyMechanismSummary()
		// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01: wipe
		// the V2 outcome projection together with the rest of the strip.
		this.resetOutcomeProjection()
		this.runtimeErrorCount = 0
		// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: also wipe myc state on
		// clear (host is the single authority; webview rebuilds from
		// `get()`).
		this.mycConfigured = false
		this.mycCallsTotal = 0
		this.mycCallsSuccessful = 0
		this.mycCallsFailed = 0
		this.mycRetrievalCalls = 0
		this.mycUsefulRetrievals = 0
		this.mycPrimeStatus = "idle"
		this.mycPrimeAttempted = false
		this.mycLast = undefined
		return this.get()
	}

	/**
	 * Record a canonical `tool-started` runtime event.
	 *
	 * Idempotent across parallel siblings: two parallel tools count as
	 * two `tool-started` events, each incrementing the counter by one.
	 *
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01:
	 * This overload retains the legacy no-arg signature for backwards
	 * compatibility (existing tests assert `recordToolStarted()`
	 * directly). The production seam is
	 * `recordToolStartedWithName(toolName)` (wired from
	 * `SdkController.onToolStarted` once the runtime hands us the
	 * canonical `AgentContentStartEvent`); callers without a
	 * toolName still get the cumulative `toolCalls` increment and
	 * contribute to the `other` mechanism bucket so the projection
	 * stays conserved.
	 */
	recordToolStarted(): TaskHeaderTelemetryStrip | undefined {
		return this.recordToolStartedWithName(undefined)
	}

	/**
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01:
	 *
	 * Production seam: record a canonical `tool-started` runtime event
	 * with its `toolName` (the structured identity on the
	 * `AgentContentStartEvent`). Increments the cumulative
	 * `toolCalls` counter AND the matching mechanism bucket in the
	 * `mechanism` summary. Conservation holds:
	 *
	 *   mechanism.total === toolCalls === sum(mechanism buckets)
	 *
	 * If the tracker has no active task (`currentTaskId === undefined`)
	 * the call is logged and dropped — mirrors the pre-existing
	 * defensive behavior of `recordToolStarted()` so we never
	 * fabricate counts against an unowned task identity.
	 */
	recordToolStartedWithName(toolName: string | undefined): TaskHeaderTelemetryStrip | undefined {
		return this.recordToolStartedWithIdentity(toolName, undefined)
	}

	/**
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01 (TES-OUT-01):
	 *
	 * Production seam: record a canonical `tool-started` runtime event
	 * WITH its authoritative tool-call identity.
	 *
	 * `toolCallId` is the canonical `AgentToolCallPart.toolCallId` carried
	 * by the same runtime event the host already counts. It is the ONLY
	 * join key against the typed terminal `ToolRuntimeOutcome` — the
	 * tracker NEVER joins chronologically.
	 *
	 * Outcome classification at observation time:
	 *
	 *   - a start WITH a stable identity starts as `pending` (no terminal
	 *     outcome observed yet);
	 *   - a start WITHOUT a stable identity is classified `unknown`,
	 *     because its terminal status can never be safely attributed.
	 *
	 * The legacy no-argument `recordToolStarted()` behavior is preserved:
	 * it still increments `toolCalls` and the mechanism bucket, and its
	 * outcome lands in `unknown` (TESOUT-10).
	 */
	recordToolStartedWithIdentity(
		toolName: string | undefined,
		toolCallId: string | undefined,
	): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			Logger.debug("[TaskTelemetryTracker] recordToolStartedWithIdentity called before startTask; ignored")
			return this.get()
		}
		this.toolCalls += 1
		this.mechanism = accumulateMechanism(this.mechanism, toolName)
		if (typeof toolCallId === "string" && toolCallId.length > 0) {
			const current = this.pendingToolCallIds.get(toolCallId)
			this.pendingToolCallIds.set(toolCallId, (current ?? 0) + 1)
			this.outcomePending += 1
		} else {
			// No stable identity ⇒ the terminal outcome (if any) can never
			// be attributed to this start. Fail closed into `unknown`.
			this.outcomeUnknown += 1
		}
		return this.get()
	}

	/**
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01 (TES-OUT-01):
	 *
	 * Observe ONE authoritative terminal runtime outcome for a tool call.
	 *
	 * This is a READ-ONLY observer: it never influences tool execution and
	 * its return value is ignored by the runtime. The runtime callback is
	 * invoked by `AgentRuntime.notifyToolRuntimeOutcome` exactly once per
	 * tool invocation.
	 *
	 * Classification rules:
	 *
	 *   - `success` → the matched counted start becomes `succeeded`.
	 *   - `failure` → the matched counted start becomes `failed`.
	 *   - `control_plane` → NEITHER success NOR failure. The runtime
	 *     classifies control-plane terminals separately precisely so they
	 *     never masquerade as runtime failures. The matched counted start
	 *     becomes `unknown` (its terminal status cannot be safely
	 *     classified as a runtime success/failure).
	 *
	 * Join rules (fail closed):
	 *
	 *   - An outcome whose identity matches NO counted start is DROPPED.
	 *     It may belong to another session/task (foreign), or to a start
	 *     the host never observed. In neither case may the tracker invent
	 *     a start or discharge local pending work.
	 *   - A DUPLICATE terminal outcome for an already-discharged identity
	 *     finds no pending start and is therefore dropped (no double
	 *     counting).
	 *   - Repeated starts that reuse one identity are tracked as a COUNT,
	 *     so each terminal outcome discharges exactly ONE pending start
	 *     and per-invocation cardinality is preserved.
	 *
	 * The `outcome.toolCallId` is used when present; a `control_plane`
	 * outcome may omit it, in which case the caller's identity (the
	 * `AgentToolCallPart.toolCallId` carried by the hook context) is the
	 * authoritative fallback.
	 */
	recordToolRuntimeOutcome(outcome: ToolRuntimeOutcome, toolCallId?: string): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			Logger.debug("[TaskTelemetryTracker] recordToolRuntimeOutcome called before startTask; ignored")
			return this.get()
		}
		const identity =
			typeof toolCallId === "string" && toolCallId.length > 0
				? toolCallId
				: typeof outcome.toolCallId === "string" && outcome.toolCallId.length > 0
					? outcome.toolCallId
					: undefined
		if (identity === undefined) {
			// Fail closed: without an authoritative identity the outcome
			// cannot be joined to any counted start. Never join
			// chronologically and never fabricate a start.
			Logger.debug("[TaskTelemetryTracker] recordToolRuntimeOutcome without an identity; ignored")
			return this.get()
		}
		const pending = this.pendingToolCallIds.get(identity)
		if (pending === undefined || pending <= 0) {
			// Foreign / unmatched / duplicate terminal outcome. Drop it —
			// local pending work must not be discharged by a foreign fact.
			Logger.debug("[TaskTelemetryTracker] recordToolRuntimeOutcome for an unmatched identity; ignored")
			return this.get()
		}
		if (pending > 1) {
			this.pendingToolCallIds.set(identity, pending - 1)
		} else {
			this.pendingToolCallIds.delete(identity)
		}
		this.outcomePending -= 1
		switch (outcome.kind) {
			case "success":
				this.outcomeSucceeded += 1
				break
			case "failure":
				this.outcomeFailed += 1
				break
			case "control_plane":
				this.outcomeUnknown += 1
				break
		}
		return this.get()
	}

	/**
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01: reset the
	 * V2 outcome projection. Called on a new task identity and on
	 * `clear()`. Same-task continuation does NOT call this (the cumulative
	 * projection is preserved).
	 */
	private resetOutcomeProjection(): void {
		this.pendingToolCallIds.clear()
		this.outcomeSucceeded = 0
		this.outcomeFailed = 0
		this.outcomePending = 0
		this.outcomeUnknown = 0
	}

	/**
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01: bounded
	 * wire projection of the outcome counters. Returns a fresh object on
	 * every call so callers can mutate the result safely.
	 */
	private buildOutcomeSummary(): ToolOutcomeSummary {
		return {
			succeeded: this.outcomeSucceeded,
			failed: this.outcomeFailed,
			pending: this.outcomePending,
			unknown: this.outcomeUnknown,
		}
	}

	/**
	 * Observe a recovery snapshot from the runtime.
	 *
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION01:
	 * Only `episodeFailures` is folded into the cumulative counter.
	 * `currentRepairAttempts` and `circuitNoticeCount` are tracked on
	 * the runtime side but are NOT projected to the UI metric because
	 * they describe overlapping consequences of the same recoverable
	 * failure (family pressure / bounded-exhaustion notices), not
	 * independent interventions.
	 *
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
	 * `episodeFailures` is itself a bounded-recovery episode-budget
	 * metric — it only increments while the recovery second stage is
	 * `idle` and stops growing once it is `armed` or `terminating`.
	 * (Deliberately described as an "episode-budget metric", NOT a
	 * "control-plane metric": control-plane outcomes are
	 * host-policy / user / runtime / aborted categorical outcomes,
	 * which are explicitly excluded from this UI metric.)
	 * The wire field is therefore renamed from `recoveryFailures` to
	 * `recoveryBudgetFailures`, and the tooltip / metadata describe
	 * it as "failures counted toward bounded-recovery episode limits"
	 * rather than "recoverable tool failures observed", which would
	 * overclaim what the counter actually represents.
	 */
	observeRecovery(recovery: AgentRuntimeRecoverySnapshot): TaskHeaderTelemetryStrip | undefined {
		const next = readEpisodeFailures(recovery)
		if (this.currentTaskId === undefined) {
			this.prevEpisodeFailures = next
			return this.get()
		}
		this.recoveryBudgetFailures += countRecoveryDelta(this.prevEpisodeFailures, next)
		this.prevEpisodeFailures = next
		return this.get()
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
	 *
	 * Production seam: record one structured ClineMM runtime error
	 * incident attributable to the current task. Increments the
	 * cumulative `runtimeErrorCount` by exactly 1; saturates at
	 * `Number.MAX_SAFE_INTEGER` so a runaway burst (e.g. a busy-loop
	 * helper-fallback race) cannot wrap to a negative or lossy integer.
	 *
	 * Identity contract:
	 *
	 *   - Monotonic within a task. NEVER decremented.
	 *   - Resets to 0 ONLY on a new task identity (`startTask` with a
	 *     different id than the current one). It is NOT reset by
	 *     `endTask`, by `observeTurnPhase`, by helper recovery success,
	 *     by retry, by UI collapse/expand, or by webview reload.
	 *   - When the tracker has no active task (`currentTaskId ===
	 *     undefined`) the call is logged and dropped — mirrors the
	 *     pre-existing defensive behavior of `recordToolStarted()` so
	 *     we never fabricate counts against an unowned task identity.
	 *
	 * V1 cardinality rule:
	 *
	 *   "ONE RUNTIME INCIDENT → AT MOST ONE COUNT INCREMENT."
	 *
	 * Call sites are responsible for:
	 *
	 *   1. Filtering out expected control-flow errno (e.g. ESRCH from
	 *      a `kill(-pgid, 0)` probe on an already-departed group;
	 *      `DENY_LEADER_NOT_FOUND` from a helper "already gone"
	 *      response) BEFORE calling this method.
	 *   2. Filtering out ordinary nonzero command exits (the child
	 *      process itself decided to fail; the runtime behaved
	 *      correctly). A failing test or build is NOT a ClineMM
	 *      runtime error.
	 *   3. NOT calling this method multiple times for one logical
	 *      incident. The TERM→KILL escalation on the same process tree
	 *      that hit EPERM is ONE incident; calling twice here would
	 *      inflate the user-visible "⚠ N" counter.
	 *
	 * The structured payload (`errorClass`, `source`,
	 * `correlationId`) is captured for forensic / future-details-UI
	 * purposes but is NOT projected to the wire in V1 — the counter
	 * is the only thing the webview renders. Logging the full
	 * classification at INFO preserves future inspectability without
	 * expanding the wire surface.
	 */
	recordRuntimeError(incident: RuntimeErrorIncident): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			Logger.debug(
				`[TaskTelemetryTracker] recordRuntimeError called before startTask; ignored (class=${incident.errorClass}, source=${incident.source})`,
			)
			return this.get()
		}
		// Saturate at Number.MAX_SAFE_INTEGER rather than wrap. We
		// use `Math.min` against the next value so a burst that would
		// otherwise overflow stays bounded and the user-visible
		// counter remains accurate (e.g. ⚠ 9007199254740991 is still
		// "a very large number of incidents", not a wrap to a
		// negative or lossy integer).
		if (this.runtimeErrorCount < Number.MAX_SAFE_INTEGER) {
			this.runtimeErrorCount = Math.min(this.runtimeErrorCount + 1, Number.MAX_SAFE_INTEGER)
		}
		Logger.info(
			`[TaskTelemetryTracker] runtime error recorded (class=${incident.errorClass}, source=${incident.source}, correlationId=${incident.correlationId ?? "<none>"}, cumulative=${this.runtimeErrorCount})`,
		)
		return this.get()
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
	 *
	 * Read-only test seam that exposes the current cumulative count
	 * WITHOUT requiring a task identity. Returns 0 when no task is
	 * active. Mirrors the same defensive pattern as `recordToolStarted`
	 * (which returns `this.get()` rather than the raw count) so
	 * callers don't reach into private state.
	 */
	get currentRuntimeErrorCount(): number {
		return this.runtimeErrorCount
	}

	/**
	 * ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
	 *
	 * Update the live ownership gauge. Called by the host whenever
	 * the CommandJobManager's active map changes (i.e. on every
	 * `start()` and every `finalize()`). Saturates at
	 * `Number.MAX_SAFE_INTEGER` so a runaway burst cannot wrap.
	 *
	 * When no task is active the call is logged and dropped,
	 * mirroring the existing defensive pattern for runtime-error
	 * recording (the tracker never fabricates counts against an
	 * unowned task identity).
	 *
	 * @param count the new gauge value (must be >= 0; non-finite
	 * values are clamped to 0).
	 */
	recordActiveCommandJobs(count: number): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			Logger.debug(`[TaskTelemetryTracker] recordActiveCommandJobs called before startTask; ignored (count=${count})`)
			return this.get()
		}
		const safe = typeof count === "number" && Number.isFinite(count) && count >= 0 ? count : 0
		this.activeCommandJobs = Math.min(safe, Number.MAX_SAFE_INTEGER)
		return this.get()
	}

	/**
	 * Read-only test seam that exposes the current live ownership
	 * gauge WITHOUT requiring a task identity. Returns 0 when no
	 * task is active. Mirrors `currentRuntimeErrorCount`.
	 */
	get currentActiveOwnedCommandJobs(): number {
		return this.activeCommandJobs
	}

	// =========================================================================
	// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01 — per-task myc telemetry API
	// =========================================================================
	//
	// The wire projection is the single `MycTelemetrySummary` field on
	// `TaskHeaderTelemetryStrip`. The SdkController wires this API at:
	//
	//   - `setMycConfigured(boolean)`  — called from the host on
	//     `getStateToPostToWebview()` based on `resolveMycServerName`
	//     (the same canonical detection used by `myc-prime-automation`).
	//   - `recordMycToolCall(...)`     — called from the McpHub
	//     observer seam (`McpHub.callTool` completion), filtered to
	//     `serverName ∈ {myc, myc-mcp}` (matching the canonical
	//     detection). The prime-specific helper
	//     (`runMycPrimeOnSessionStart`) ALSO calls this exactly once
	//     per prime (no double-count: ACT §17).
	//   - `recordMycPrimeStatus(...)`  — called from the prime helper
	//     to record the bounded wire status mapped from the existing
	//     `MycPrimeResult.status`. Sets `attempted=true` after the
	//     first observation.
	//
	// No telemetry emission. No env vars. No protocol changes.
	// =========================================================================

	/**
	 * Mark the myc MCP server as configured (or cleared) for the
	 * current task. Idempotent. When no task is active the call is
	 * logged and dropped — the host never fabricates myc counts
	 * against an unowned task identity.
	 */
	setMycConfigured(configured: boolean): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			Logger.debug(`[TaskTelemetryTracker] setMycConfigured called before startTask; ignored (configured=${configured})`)
			return this.get()
		}
		this.mycConfigured = configured === true
		return this.get()
	}

	/**
	 * Per-call record. Counts ONE observed myc operation in the task.
	 *
	 * Cardinality invariant (ACT §17): each real MCP call to the
	 * myc server produces exactly one `recordMycToolCall` event.
	 * The prime-specific helper and the generic McpHub observer
	 * route to this same API; the SdkController wires both seams
	 * exactly once per call.
	 *
	 * Args:
	 *   serverName    — for the observation filter (canonical
	 *                   `myc` / `myc-mcp` only; the SdkController
	 *                   is the gate so non-myc servers never reach
	 *                   here).
	 *   toolName      — canonical MCP tool name (e.g. `myc_prime`).
	 *                   Used to bucket retrieval usefulness.
	 *   outcome       — bounded: `"success" | "empty" | "error"`.
	 *                   `"empty"` is protocol-successful AND
	 *                   retrieval-returned-no-rows.
	 *   latencyMs     — bounded optional latency.
	 *   resultUseful  — bounded optional boolean, ONLY consulted
	 *                   when the operation is retrieval-like AND
	 *                   the outcome was `"success"` or `"empty"`.
	 */
	recordMycToolCall(
		serverName: string,
		toolName: string,
		outcome: MycOutcomeWire,
		latencyMs?: number,
		resultUseful?: boolean,
	): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			Logger.debug(
				`[TaskTelemetryTracker] recordMycToolCall called before startTask; ignored (server=${serverName}, tool=${toolName})`,
			)
			return this.get()
		}
		// Redundant safety net (the SdkController upstream gate is
		// the load-bearing filter — ACT §17). A non-myc serverName
		// is silently ignored.
		if (!MYC_SERVER_NAMES.has(serverName)) {
			return this.get()
		}
		const op = classifyMycOperation(toolName)
		if (this.mycCallsTotal < Number.MAX_SAFE_INTEGER) {
			this.mycCallsTotal = Math.min(this.mycCallsTotal + 1, Number.MAX_SAFE_INTEGER)
		}
		if (outcome === "error") {
			if (this.mycCallsFailed < Number.MAX_SAFE_INTEGER) {
				this.mycCallsFailed = Math.min(this.mycCallsFailed + 1, Number.MAX_SAFE_INTEGER)
			}
		} else {
			// "success" or "empty" both count as successful per
			// result contract (a successful empty recall IS a
			// successful protocol operation).
			if (this.mycCallsSuccessful < Number.MAX_SAFE_INTEGER) {
				this.mycCallsSuccessful = Math.min(this.mycCallsSuccessful + 1, Number.MAX_SAFE_INTEGER)
			}
		}
		if (isRetrievalLikeOperation(op)) {
			if (this.mycRetrievalCalls < Number.MAX_SAFE_INTEGER) {
				this.mycRetrievalCalls = Math.min(this.mycRetrievalCalls + 1, Number.MAX_SAFE_INTEGER)
			}
			if (resultUseful === true) {
				if (this.mycUsefulRetrievals < Number.MAX_SAFE_INTEGER) {
					this.mycUsefulRetrievals = Math.min(this.mycUsefulRetrievals + 1, Number.MAX_SAFE_INTEGER)
				}
			}
		}
		const lastEntry: MycLastCall = {
			operation: op,
			outcome,
		}
		if (typeof latencyMs === "number" && Number.isFinite(latencyMs) && latencyMs >= 0) {
			lastEntry.latencyMs = latencyMs
		}
		this.mycLast = lastEntry
		return this.get()
	}

	/**
	 * Record the bounded automatic-prime observation. Maps from the
	 * existing `MycPrimeResult.status`:
	 *
	 *   "ok"      → "ok"
	 *   "failed"  → "error"
	 *   "skipped" → "skipped"
	 *   "pending" → "idle" (we never project a transient state —
	 *               ACT §22 warning policy applies only after the
	 *               attempt resolves).
	 *
	 * The first non-`"idle"` call sets `attempted=true`. Calling
	 * `recordMycToolCall(...)` for the prime is the cardinality
	 * owner; this method only updates the prime-specific status
	 * field. They are independent updates.
	 */
	recordMycPrimeStatus(status: MycPrimeStatus): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined) {
			Logger.debug(`[TaskTelemetryTracker] recordMycPrimeStatus called before startTask; ignored (status=${status})`)
			return this.get()
		}
		const mapped: MycPrimeStatusWire =
			status === "ok" ? "ok" : status === "failed" ? "error" : status === "skipped" ? "skipped" : "idle"
		this.mycPrimeStatus = mapped
		this.mycPrimeAttempted = true
		return this.get()
	}

	/**
	 * Build the bounded wire projection from the tracker's internal
	 * state. Pure function over internal fields — no side effects.
	 * Returns a fresh object on every call so callers can safely
	 * mutate the result without poisoning the tracker.
	 */
	private buildMycSummary(): MycTelemetrySummary {
		const summary: MycTelemetrySummary = {
			configured: this.mycConfigured,
			callsTotal: this.mycCallsTotal,
			callsSuccessful: this.mycCallsSuccessful,
			callsFailed: this.mycCallsFailed,
			retrievalCalls: this.mycRetrievalCalls,
			usefulRetrievals: this.mycUsefulRetrievals,
			automaticPrime: {
				attempted: this.mycPrimeAttempted,
				status: this.mycPrimeStatus,
			},
		}
		if (this.mycLast !== undefined) {
			summary.last = { ...this.mycLast }
		}
		return summary
	}

	/**
	 * Pure snapshot of the current telemetry state. Returns
	 * `undefined` when no task has ever been started.
	 *
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: `runtimeErrorCount`
	 * is emitted ONLY when > 0 (uses the same spread-conditional
	 * pattern as `endedAt`). The webview treats absence as zero, so a
	 * zero-task state (and a Hub/Remote host that hasn't projected
	 * the field) renders a clean header with no "⚠" glyph.
	 */
	get(): TaskHeaderTelemetryStrip | undefined {
		if (this.currentTaskId === undefined || this.startedAt === undefined) {
			return undefined
		}
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the
		// authoritative ACTIVE / WAITING / UNKNOWN duration split.
		// Optional on the wire: absent means "no authoritative
		// accounting available for this task" (legacy task, or a host
		// that has not projected it). The webview renders "unavailable"
		// for absence — never a fabricated zero.
		const duration = this.durationAccountant.snapshot(this.currentTaskId)
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
		// W2): the PUBLICATION IDENTITY. It is attached to the wire
		// snapshot so the webview can distinguish a REPLACEMENT
		// publication from a re-render of the same one, and therefore
		// re-anchor the presentation-only forward projection.
		const publicationId = this.resolveDurationPublicationId(duration)
		const publishedDuration =
			duration !== undefined && publicationId !== undefined ? { ...duration, publicationId } : duration
		return {
			startedAt: this.startedAt,
			...(this.endedAt !== undefined ? { endedAt: this.endedAt } : {}),
			toolCalls: this.toolCalls,
			recoveryBudgetFailures: this.recoveryBudgetFailures,
			// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01:
			// the per-mechanism cumulative projection. Webview renders
			// it as the compact `🔧N · ✏️E · >_C · 👁R · 🔍S · 🔌M · ❓O`
			// strip when present; Hub/Remote hosts that have not yet
			// received the new field simply omit it from the strip.
			mechanism: this.mechanism,
			// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01:
			// the bounded RUNTIME-OUTCOME projection. Always present when
			// a task is active (the four buckets sum to `toolCalls`).
			// Optional on the wire so Hub/Remote hosts that have not yet
			// projected the field simply omit it and the webview renders
			// the existing V1 mechanism display unchanged.
			outcome: this.buildOutcomeSummary(),
			...(publishedDuration !== undefined ? { duration: publishedDuration } : {}),
			// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: cumulative
			// structured runtime error incidents. Emitted only when > 0
			// so the wire strip stays minimal in the common (zero-error)
			// case and Hub/Remote hosts that haven't projected the field
			// still render cleanly (they simply omit it; the webview
			// normalizes absence to zero at the TaskHeader seam).
			...(this.runtimeErrorCount > 0 ? { runtimeErrorCount: this.runtimeErrorCount } : {}),
			// ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
			// live ownership gauge. Emitted only when > 0; webview
			// renders `⎇ N` in the telemetry strip when this field is
			// present. Conservation invariant: terminal task/job
			// implies activeCommandJobs === 0.
			...(this.activeCommandJobs > 0 ? { activeCommandJobs: this.activeCommandJobs } : {}),
			// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: myc operational
			// telemetry summary. Always present when a task is active
			// (matches `MycTelemetrySummary` semantics — zero
			// counters + idle prime status is a valid "no activity
			// yet" state). The SdkController's
			// `getStateToPostToWebview` projects `myc` only under
			// `CLINEMM_RUNTIME_PROFILE=dogfood`; Hub/Remote hosts that
			// haven't projected the field render nothing (the webview
			// tests for `myc !== undefined`).
			myc: this.buildMycSummary(),
		}
	}

	/**
	 * Current task identity (test hook).
	 */
	get currentTask(): string | undefined {
		return this.currentTaskId
	}
}
