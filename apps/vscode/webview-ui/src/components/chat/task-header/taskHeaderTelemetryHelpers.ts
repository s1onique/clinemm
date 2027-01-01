/**
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A
 *
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION01:
 *   - `awaiting_followup` is now `live: true` — the elapsed clock
 *     keeps ticking while the agent is paused for user input
 *     (the same visible task continues when the user replies).
 *   - The "live" matrix matches the `TERMINAL_PHASES` set on the
 *     host-side tracker (and its inverse): only `error`,
 *     `resumable`, `completed` are terminal; everything else is
 *     live OR idle.
 *
 * ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01:
 *   - Added `taskHeaderPresentationStateLabel` as the new preferred
 *     entry point. It reads the canonical `taskHeaderPresentation`
 *     projection (host-published, three-source precedence: host
 *     compaction override / canonical shadow / legacy fallback) and
 *     falls back to the legacy `turnState.phase` derivation only
 *     when the projection is absent (Hub/Remote / pre-observation).
 *   - `taskHeaderStateLabel(turnState)` is retained for backward
 *     compatibility with the existing test matrix and stories
 *     snapshots. It is a strict pure projection of `turnState.phase`
 *     and is NOT the recommended entry point for new consumers —
 *     `taskHeaderPresentationStateLabel` is.
 *   - `stateLabel` is unchanged: it remains the pure
 *     `TurnPhase → StateLabelProjection` mapping and is the
 *     cumulative foundation both entry points build on.
 *
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01:
 *   - Added `isUsableMechanismProjection(mechanism, toolCalls)` as the
 *     wire-boundary validator. The webview trusts the per-mechanism
 *     projection ONLY when this returns true. Otherwise it falls
 *     back to the legacy flat `🔧 N` rendering. The validator is
 *     semantically equivalent to the SDK-side check
 *     (`apps/vscode/src/sdk/tool-mechanism-classifier.ts`
 *     `isUsableMechanismProjection`); both are pinned by their
 *     respective test suites. Mirroring is necessary because the
 *     webview bundle cannot import from the host-side classifier
 *     (`apps/vscode/src/sdk/` is host-only code). The wire type
 *     `ToolMechanismSummary` itself is the same canonical shape on
 *     both sides — defined once in `apps/vscode/src/shared/ExtensionMessage.ts`.
 *
 * Pure helpers for the Task Header telemetry strip:
 *   - `formatElapsed`: deterministic elapsed-time formatter
 *     (mm:ss / h:mm:ss / d hh:mm) with the canonical epoch as
 *     authoritative source.
 *   - `stateLabel`: pure projection from `TurnPhase` to the user-facing
 *     label + icon glyph.
 *   - `taskHeaderStateLabel`: convenience selector that reads the
 *     canonical TurnPhase (NOT a message-tail fallback).
 *   - `taskHeaderPresentationStateLabel`: the preferred entry point
 *     for new consumers. Reads `taskHeaderPresentation` (when
 *     present) and falls back to `turnState.phase` derivation if the
 *     projection is absent.
 *   - `isUsableMechanismProjection`: wire-boundary validator. Pure.
 *
 * No React. No DOM. No chat-derived inference.
 */
import type {
	TaskDurationSnapshot,
	TaskDurationWaitingReason,
	TaskHeaderPresentationProjection,
	ToolMechanismSummary,
	ToolOutcomeSummary,
	TurnPhase,
	TurnState,
} from "@shared/ExtensionMessage"
import { pauseReasonPresentation } from "@shared/pause-reason"
// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: the SHARED pure label
// mapping. The webview and the MCP control seam both read it, so there
// is exactly ONE phase -> label vocabulary. It is aliased because this
// module already exports a DIFFERENT function named
// `taskHeaderStateLabel` (the legacy TurnState convenience selector).
import { taskHeaderPhaseLabel } from "@shared/task-header-state-label"
// ACT-CLINEMM-OPD-01-C4-C1 — the SELECTED-PUBLICATION coherence rule lives in an
// adjacent pure webview presentation module (it was a C4 addition to the
// formally source-bound `@shared/pause-reason`, which is restored byte-exact).
import { selectSelectedPauseReason } from "../pause-reason-selection"

const MS_PER_SECOND = 1_000
const MS_PER_MINUTE = 60 * MS_PER_SECOND
const MS_PER_HOUR = 60 * MS_PER_MINUTE
const MS_PER_DAY = 24 * MS_PER_HOUR

/**
 * Format an elapsed duration in milliseconds as a compact
 * deterministic string.
 *
 *   < 1 hour  -> "mm:ss"
 *   < 1 day   -> "h:mm:ss"
 *   >= 1 day  -> "d hh:mm"
 *
 * Negative or non-finite inputs fall back to "0:00" rather than NaN.
 */
export function formatElapsed(durationMs: number): string {
	if (!Number.isFinite(durationMs) || durationMs <= 0) {
		return "00:00"
	}
	const totalSeconds = Math.floor(durationMs / MS_PER_SECOND)
	const days = Math.floor(totalSeconds / (24 * 60 * 60))
	const remainderAfterDays = totalSeconds - days * 24 * 60 * 60
	const hours = Math.floor(remainderAfterDays / (60 * 60))
	const remainderAfterHours = remainderAfterDays - hours * 60 * 60
	const minutes = Math.floor(remainderAfterHours / 60)
	const seconds = remainderAfterHours - minutes * 60
	if (days > 0) {
		return `${days}d ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
	}
	if (hours > 0) {
		return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
	}
	return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

/**
 * Resolve the elapsed duration to display, given the canonical
 * `startedAt` / `endedAt` from `TaskHeaderTelemetry`. While the task
 * is live, `now - startedAt` ticks.
 *
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
 *
 * `endedAt` freezes the CURRENT stopped interval; once the host
 * clears `endedAt` for a same-task continuation (a user reply on a
 * `completed` task, a resume on a `resumable` task, a retry after
 * `error`), the clock resumes ticking. The display function below
 * is intentionally stateless and trusts whatever the host projects —
 * if `endedAt` is set, the value freezes at `endedAt - startedAt`;
 * if `endedAt` is undefined, the value ticks forward.
 *
 * A later remount of the webview does NOT advance the displayed
 * elapsed while `endedAt` is set (see THA28 — terminal remount does
 * not advance).
 */
export function resolveElapsedDisplayMs(startedAt: number, endedAt: number | undefined, now: number): number {
	if (!Number.isFinite(startedAt)) {
		return 0
	}
	if (endedAt !== undefined && Number.isFinite(endedAt) && endedAt >= startedAt) {
		return endedAt - startedAt
	}
	const delta = now - startedAt
	return Number.isFinite(delta) && delta > 0 ? delta : 0
}

export interface StateLabelProjection {
	/** Short user-visible label. */
	label: string
	/** Single-character glyph for the state badge (no icons import). */
	glyph: string
	/**
	 * True when the elapsed clock should keep ticking. The clock
	 * stops ticking ONLY when the task is genuinely terminal
	 * (`error` / `resumable` / `completed`). `awaiting_followup`
	 * keeps ticking — the same task continues when the user replies.
	 */
	live: boolean
}

/**
 * Pure projection from canonical `TurnPhase` to the user-visible
 * label + glyph. Mirrors the upstream ACT-CLINEMM-COMPLETION-CHANGESET-
 * UI-STATE-TRUTH01 vocabulary so the header state is consistent with
 * the composer / buttons.
 *
 * ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: the LABEL TEXT comes from
 * the SHARED pure mapping (`@shared/task-header-state-label`), so the
 * webview and the MCP control seam render the SAME label for the same
 * phase. This function keeps the webview-only `glyph` / `live` facets;
 * it does NOT own a second label vocabulary.
 */
export function stateLabel(phase: TurnPhase | undefined): StateLabelProjection {
	const label = taskHeaderPhaseLabel(phase)
	switch (phase) {
		case "idle":
			return { label: label ?? "Unknown", glyph: "○", live: false }
		case "streaming":
			return { label: label ?? "Unknown", glyph: "●", live: true }
		case "awaiting_approval":
			return { label: label ?? "Unknown", glyph: "?", live: true }
		case "awaiting_followup":
			// ACT-CLINEMM-AWAITING-FOLLOWUP-USER-ACTION-SEMANTICS01:
			// The agent has yielded; the user owns the next move. The
			// label must be user-owned action language, not passive
			// waiting. The runtime never emits awaiting_followup while
			// a question or approval is pending (awaiting_approval is a
			// distinct TurnPhase; stateLabel maps it to "Approval"), and
			// never while the agent is doing genuine active work
			// (streaming → "Working", compacting → "Compacting").
			// Elapsed clock keeps ticking (live: true) — the same task
			// continues when the user replies (CORRECTION01).
			return { label: label ?? "Unknown", glyph: "↳", live: true }
		case "compacting":
			// ACT-CLINEMM-COMPACTION-STATE-AUTHORITY01: an internal
			// SYSTEM TRANSITION owns the next progress step. This is
			// active work, so the clock keeps ticking and the label
			// must NOT be the human-wait "Waiting". The wording mirrors
			// the chat surface's existing "Compacting context" divider
			// vocabulary (CompactionRow) rather than inventing a new one.
			return { label: label ?? "Unknown", glyph: "⌄", live: true }
		case "completed":
			return { label: label ?? "Unknown", glyph: "✓", live: false }
		case "error":
			return { label: label ?? "Unknown", glyph: "!", live: false }
		case "resumable":
			return { label: label ?? "Unknown", glyph: "↻", live: false }
		case "finalizing":
			// ACT-CLINEMM-OPD-03-C3 W2b — ORDERED FINALIZATION. The owner's
			// retained result is being consumed by an ACTUAL admitted
			// continuation dispatch, so this is ACTIVE work: the clock keeps
			// ticking (live: true). It is NOT a terminal state (no outcome is
			// committed yet) and NOT a pause (no operator action is requested
			// or authorized). Without this case the projection would fall
			// through to the `default` branch and present "Unknown" while
			// finalization is genuinely in flight.
			return { label: label ?? "Unknown", glyph: "⋯", live: true }
		case "terminal_non_success":
			// ACT-CLINEMM-OPD-03-C1 — the task ENDED WITHOUT SUCCESS and is NOT
			// resumable. It is a TERMINAL state (the clock stops, `live: false`)
			// and the label is plain language, never "Paused" (which advertises
			// an actionable Resume the operator cannot truthfully take) and
			// never "Complete" (which asserts success).
			return { label: label ?? "Unknown", glyph: "■", live: false }
		default:
			return { label: "Unknown", glyph: "?", live: false }
	}
}

/**
 * Convenience selector that derives the header-state label directly
 * from a `TurnState`. Falls back to `undefined` rendering when no
 * canonical state is on the wire — the consumer MUST render "—"
 * rather than reconstructing from chat prose.
 */
export function taskHeaderStateLabel(turnState: TurnState | undefined): StateLabelProjection {
	return stateLabel(turnState?.phase)
}

/**
 * ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01:
 *
 * Preferred entry point for new TaskHeader consumers. Reads the
 * canonical `taskHeaderPresentation` projection (when present) and
 * falls back to the legacy `turnState.phase` derivation only when
 * the projection is absent (Hub/Remote / pre-observation absence).
 *
 * The projection carries the three-source precedence encoded by
 * `selectTaskHeaderPresentation`:
 *
 *   - host-owned compaction override (source: "host")
 *   - canonical @cline/agents TaskStateShadow (source: "shadow")
 *   - legacy absence fallback (source: "legacy")
 *
 * When the projection is present, the host has already resolved the
 * precedence — the consumer just translates `projection.phase`
 * through the existing `stateLabel` mapping. The legacy `turnState`
 * is consulted ONLY when the projection is undefined, preserving
 * byte-equivalent semantics for any consumer that has not yet
 * received the new wire field.
 *
 * The function is pure. No React. No DOM. No message-tail
 * inference. No chat-derived fallback.
 */
export function taskHeaderPresentationStateLabel(
	taskHeaderPresentation: TaskHeaderPresentationProjection | undefined,
	turnState: TurnState | undefined,
): StateLabelProjection {
	const phase = taskHeaderPresentation?.phase ?? turnState?.phase
	// ACT-CLINEMM-OPD-01 — THE AUTHORITATIVE PAUSE REASON on the TaskHeader.
	//
	// The header previously rendered ONLY the `resumable` phase label
	// ("Paused"), so an explicit operator pause, an applied execution-
	// stagnation stop and an interruption whose cause was never retained
	// looked identical. The label now comes from the SAME shared mapping the
	// resume panel uses (`pauseReasonPresentation`), and ONLY when the
	// resolved phase is `resumable` — completion, failure, in-flight work, a
	// pending approval and a background-work wait are never reclassified as
	// paused. An absent projection degrades explicitly to
	// "Paused — reason unavailable".
	//
	// When the projection is absent (Hub/Remote / pre-observation) the
	// legacy `turnState.phase` remains the phase source, exactly as before.
	if (phase === "resumable") {
		// ACT-CLINEMM-OPD-01-C1 — SELECTED-PUBLICATION CORRESPONDENCE.
		//
		// The phase may be selected from the TaskHeader presentation projection
		// while the pause reason is carried on the turnState. A shared formatter
		// alone cannot prove those inputs describe the SAME selected occurrence.
		// When a projection selected the phase, the reason is used ONLY if it
		// corresponds to that SAME publication (same stamped seq); on any
		// disagreement the selected phase is kept and the reason degrades
		// EXPLICITLY to `unavailable` rather than inferring a match.
		// ACT-CLINEMM-OPD-01-C4 — the SAME shared coherence projection the
		// resume panel uses, so the two surfaces can never disagree about
		// which selected publication a reason belongs to.
		const reason = selectSelectedPauseReason(turnState, taskHeaderPresentation)
		return { ...stateLabel(phase), label: pauseReasonPresentation(reason).label }
	}
	return stateLabel(phase)
}

/**
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01 / wire-boundary
 * validator (webview mirror).
 *
 * Mirrors the SDK-side `isUsableMechanismProjection` in
 * `apps/vscode/src/sdk/tool-mechanism-classifier.ts`. The webview
 * bundle cannot import host-side modules, so the same 4-condition
 * check lives here too — both pinned by their respective test suites.
 * The wire shape `ToolMechanismSummary` itself is the same canonical
 * type on both sides (`apps/vscode/src/shared/ExtensionMessage.ts`).
 *
 * Returns `true` only when ALL of the following hold:
 *
 *   - `mechanism` is not `undefined`;
 *   - every field is a finite, non-negative integer (rejects `NaN`,
 *     `Infinity`, negative values, malformed values);
 *   - the bucket sum equals `mechanism.total` (in-process conservation);
 *   - `mechanism.total === toolCalls` (cross-field conservation
 *     against the older flat counter).
 *
 * Returns `false` otherwise. The caller MUST fall back to the legacy
 * flat `🔧 N` rendering rather than displaying a possibly-stale or
 * contradictory projection.
 *
 * Pure. No I/O. No DOM. No React.
 */
export function isUsableMechanismProjection(mechanism: ToolMechanismSummary | undefined, toolCalls: number): boolean {
	if (mechanism === undefined) {
		return false
	}
	const fields: Array<keyof ToolMechanismSummary> = ["total", "edit", "command", "read", "search", "mcp", "other"]
	for (const key of fields) {
		const value = mechanism[key]
		if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
			return false
		}
	}
	const sum = mechanism.edit + mechanism.command + mechanism.read + mechanism.search + mechanism.mcp + mechanism.other
	if (mechanism.total !== sum) {
		return false
	}
	if (mechanism.total !== toolCalls) {
		return false
	}
	return true
}

/**
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01 / wire-boundary
 * validator (webview mirror).
 *
 * Mirrors the host-side validator in
 * `apps/vscode/src/sdk/task-telemetry-tracker.ts`. The webview bundle
 * cannot import host-side modules, so the same check lives here too — both
 * are pinned by their respective test suites. The wire shape
 * `ToolOutcomeSummary` itself is the same canonical type on both sides
 * (`apps/vscode/src/shared/ExtensionMessage.ts`).
 *
 * Returns `true` only when ALL of the following hold:
 *
 *   - `outcome` is not `undefined`;
 *   - every field is a finite, non-negative integer (rejects `NaN`,
 *     `Infinity`, negative values, fractional values, malformed values);
 *   - `succeeded + failed + pending + unknown === toolCalls` (cross-field
 *     conservation against the canonical flat counter).
 *
 * Returns `false` otherwise. The caller MUST fall back to the existing V1
 * mechanism display rather than displaying a possibly-stale or
 * contradictory projection. The webview NEVER silently repairs an
 * inconsistent projection.
 *
 * Pure. No I/O. No DOM. No React.
 */
export function isUsableOutcomeProjection(outcome: ToolOutcomeSummary | undefined, toolCalls: number): boolean {
	if (outcome === undefined) {
		return false
	}
	const fields: Array<keyof ToolOutcomeSummary> = ["succeeded", "failed", "pending", "unknown"]
	for (const key of fields) {
		const value = outcome[key]
		if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
			return false
		}
	}
	const sum = outcome.succeeded + outcome.failed + outcome.pending + outcome.unknown
	if (sum !== toolCalls) {
		return false
	}
	return true
}

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 — duration display
 * helpers.
 *
 * These are PURE presentation helpers. They NEVER accumulate duration,
 * never infer a human wait from UI state, and never persist anything.
 * The webview owns no accumulated duration: it renders the HOST's
 * authoritative snapshot and may only project that snapshot FORWARD for
 * display (a presentation tick), bounded by the host's terminal
 * authority.
 *
 * The wire shape `TaskDurationSnapshot` is the canonical one in
 * `apps/vscode/src/shared/ExtensionMessage.ts` — host and webview share
 * the same type.
 */

/**
 * Format a duration for the Task Header.
 *
 * The format is the compact, human-readable form the ACT specifies:
 *
 *   < 1 minute  -> "45s"
 *   < 1 hour    -> "12m 30s"
 *   >= 1 hour   -> "5h 21m"
 *   >= 1 day    -> "2d 3h"
 *
 * Negative or non-finite inputs fall back to "0s" rather than NaN.
 */
export function formatDuration(ms: number): string {
	if (!Number.isFinite(ms) || ms <= 0) {
		return "0s"
	}
	const totalSeconds = Math.floor(ms / MS_PER_SECOND)
	const days = Math.floor(totalSeconds / (24 * 60 * 60))
	const hours = Math.floor((totalSeconds - days * 24 * 60 * 60) / (60 * 60))
	const minutes = Math.floor((totalSeconds - days * 24 * 60 * 60 - hours * 60 * 60) / 60)
	const seconds = totalSeconds - days * 24 * 60 * 60 - hours * 60 * 60 - minutes * 60
	if (days > 0) {
		return `${days}d ${hours}h`
	}
	if (hours > 0) {
		return `${hours}h ${minutes}m`
	}
	if (minutes > 0) {
		return `${minutes}m ${seconds}s`
	}
	return `${seconds}s`
}

/**
 * A human-readable label for a waiting reason.
 */
export function waitingReasonLabel(reason: TaskDurationWaitingReason | undefined): string | undefined {
	switch (reason) {
		case "USER_INPUT":
			return "waiting for your reply"
		case "TOOL_APPROVAL":
			return "waiting for tool approval"
		case "USER_PAUSE":
			return "paused"
		case "RECOVERY_INTERVENTION":
			return "waiting for recovery intervention"
		case "OTHER_HUMAN_GATE":
			return "waiting on a human decision"
		default:
			return undefined
	}
}

/**
 * The presentation projection of a duration snapshot.
 *
 * `available` is false when the host projected NO duration accounting —
 * a legacy task, or a host that has not implemented it. In that case
 * the webview renders "unavailable" and NEVER fabricates a zero.
 */
export interface DurationDisplayProjection {
	available: boolean
	elapsedText: string
	activeText: string
	waitingText: string
	unknownText: string | undefined
	phase: "active" | "waiting" | "unknown" | "terminal"
	waitingReason: TaskDurationWaitingReason | undefined
	waitingReasonText: string | undefined
	coverage: "complete" | "partial"
	/** The proportional split of the elapsed time, for the compact bar. */
	activeRatio: number
	waitingRatio: number
	unknownRatio: number
}

/**
 * Project the host's authoritative duration snapshot for display.
 *
 * The webview NEVER owns accumulated duration: this function is a pure
 * mapping of the host's snapshot. It does not add anything.
 *
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / W4):
 * `projectDurationForward` is applied to the snapshot BEFORE this
 * mapping, so the displayed split can progress between two host
 * publications WITHOUT the webview accumulating anything of its own.
 */
export function durationDisplayProjection(duration: TaskDurationSnapshot | undefined): DurationDisplayProjection | undefined {
	if (!duration) {
		return undefined
	}
	const elapsed = Math.max(0, duration.elapsedMs)
	const active = Math.max(0, duration.activeMs)
	const waiting = Math.max(0, duration.waitingMs)
	const unknown = Math.max(0, duration.unknownMs)
	const denominator = elapsed > 0 ? elapsed : 1
	return {
		available: true,
		elapsedText: formatDuration(elapsed),
		activeText: formatDuration(active),
		waitingText: formatDuration(waiting),
		unknownText: unknown > 0 ? formatDuration(unknown) : undefined,
		phase: duration.phase,
		waitingReason: duration.waitingReason,
		waitingReasonText: waitingReasonLabel(duration.waitingReason),
		coverage: duration.coverage,
		activeRatio: active / denominator,
		waitingRatio: waiting / denominator,
		unknownRatio: unknown / denominator,
	}
}

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W4):
 * the PRESENTATION-ONLY forward projection of the host's snapshot.
 *
 * WHY A FORWARD PROJECTION IS NEEDED
 *
 *   The host publishes the duration snapshot through the EXISTING state
 *   mechanism. Between two publications the task can be sitting at a
 *   human-input gate for minutes with no other message traffic, so no
 *   state publication happens and the displayed split would FREEZE at
 *   its last published value - the header would claim the task has been
 *   waiting "0s" while the human thinks about the answer.
 *
 * WHAT IT IS NOT
 *
 *   It is NOT webview accumulation. The webview owns no clock, no
 *   interval ledger and no authoritative duration state:
 *
 *   - it projects EXACTLY ONE bucket - the bucket the HOST says is
 *     currently open ("active" / "waiting" / "unknown");
 *   - it projects only the time since the SNAPSHOT was published, and
 *     only forward - a snapshot that is older than the projection
 *     window is never extrapolated;
 *   - it NEVER crosses a terminal boundary: a "terminal" phase is
 *     frozen, so the projection adds nothing;
 *   - it NEVER changes the phase, the waiting reason or the coverage -
 *     those are the host's authority, not the webview's.
 *
 * THE BOUND
 *
 *   `maxProjectionMs` bounds the extrapolation. A snapshot that is
 *   older than the bound is NOT extrapolated at all (the host's last
 *   published values are shown verbatim), which keeps a stale snapshot
 *   from being turned into an unbounded extrapolation.
 *
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W4)
 * — the FRESHNESS BOUNDARY DEFECT.
 *
 *   The pre-repair projection STOPPED at the bound and returned the
 *   host's ORIGINAL snapshot verbatim. The displayed value therefore
 *   JUMPED BACKWARDS: at `bound - 1ms` the header showed
 *   `snapshot.elapsed + bound`, and one millisecond later it showed
 *   `snapshot.elapsed` again. A user watching a quiet human gate saw
 *   the wait counter run up and then snap back to zero.
 *
 *   The repair makes the projection MONOTONE across the boundary:
 *
 *   - inside the bound, the projection advances normally;
 *   - AT the bound, the projection is CLAMPED to the bound (the value
 *     keeps the last projected magnitude instead of snapping back);
 *   - BEYOND the bound, the projection is STOPS but the caller is told
 *     the snapshot is STALE, so the value can be presented as
 *     explicitly estimated rather than silently presented as current.
 *
 *   The `stale` flag is the "explicitly identify the value as estimated
 *   or stale" contract: the caller renders the value with a stale
 *   marker instead of pretending it is a fresh measurement.
 *
 * @param duration the host's snapshot
 * @param nowMs the CURRENT wall-clock reading
 * @param publishedAtMs the wall-clock time the snapshot was published
 * @param maxProjectionMs the bound on the forward projection
 */
export function projectDurationForward(
	duration: TaskDurationSnapshot | undefined,
	nowMs: number,
	publishedAtMs: number | undefined,
	maxProjectionMs: number,
): DurationProjection | undefined {
	if (!duration) {
		return undefined
	}
	// A terminal phase is FROZEN: the host's totals are the final word
	// and the projection adds nothing.
	if (duration.phase === "terminal") {
		return { snapshot: duration, stale: false }
	}
	if (publishedAtMs === undefined || !Number.isFinite(publishedAtMs) || !Number.isFinite(nowMs)) {
		return { snapshot: duration, stale: false }
	}
	const delta = nowMs - publishedAtMs
	// A snapshot from the FUTURE is not projected.
	if (delta <= 0) {
		return { snapshot: duration, stale: false }
	}
	// AMENDMENT-02 (W4): the projection is CLAMPED to the bound, so the
	// displayed value never jumps BACKWARDS at the freshness boundary.
	// Beyond the bound the snapshot is explicitly STALE: the caller
	// presents the value as estimated rather than as a current
	// measurement.
	const stale = delta > maxProjectionMs
	const deltaMs = Math.floor(stale ? maxProjectionMs : delta)
	const projected = applyOpenBucket(duration, deltaMs)
	return { snapshot: projected, stale }
}

/**
 * Apply `deltaMs` to the ONE bucket the host says is open.
 */
function applyOpenBucket(duration: TaskDurationSnapshot, deltaMs: number): TaskDurationSnapshot {
	switch (duration.phase) {
		case "active":
			return { ...duration, elapsedMs: duration.elapsedMs + deltaMs, activeMs: duration.activeMs + deltaMs }
		case "waiting":
			return { ...duration, elapsedMs: duration.elapsedMs + deltaMs, waitingMs: duration.waitingMs + deltaMs }
		case "unknown":
		default:
			return { ...duration, elapsedMs: duration.elapsedMs + deltaMs, unknownMs: duration.unknownMs + deltaMs }
	}
}

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W4):
 * the result of the presentation-only forward projection.
 *
 * `stale` is true when the host's snapshot is OLDER than the projection
 * bound: the projected value is an EXTRAPOLATION that has stopped
 * advancing, so the caller must present it as estimated rather than as
 * a current measurement.
 */
export interface DurationProjection {
	/** The projected snapshot to present. */
	snapshot: TaskDurationSnapshot
	/** True when the projection has stopped advancing (the snapshot is stale). */
	stale: boolean
}
