/**
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A
 *
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
 *  - `recoveryFailures` is renamed to `recoveryBudgetFailures` on the
 *    wire. The display remains `↻ N`, but the tooltip and aria-label
 *    are corrected to "failures counted toward bounded-recovery episode
 *    limits" — faithful to the underlying `episodeFailures` counter,
 *    which is a bounded-recovery control-plane metric (only increments
 *    while the recovery second stage is `idle`).
 *  - The elapsed clock is REOPENABLE: a same-task continuation
 *    (`streaming` / `awaiting_approval`) on the same task identity
 *    clears `endedAt`, so the display resumes ticking after a
 *    completed/follow-up cycle, a resume, or a retry-after-error.
 *
 * ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01:
 *  - State label now reads the `taskHeaderPresentation` projection
 *    (preferred) when present, falling back to `turnState.phase` only
 *    when the projection is absent (Hub/Remote / pre-observation).
 *    The projection carries the host's three-source precedence
 *    (host-owned compaction override / canonical shadow /
 *    legacy absence fallback) so the TaskHeader no longer needs to
 *    independently interpret stale legacy `turnState.phase` in
 *    normal operation.
 *
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01 (TES-IMPL-01):
 *  - The cumulative `toolCalls` count now renders as a compact
 *    `🔧N · ✏️E · >_C · 👁R · 🔍S · 🔌M · ❓O` mechanism breakdown
 *    whenever the host-supplied `telemetry.mechanism` summary is on
 *    the wire. Each sub-glyph represents one closed mechanism
 *    bucket (edit / command / search / read / mcp / other) and is
 *    hidden when its bucket is zero. The display is mechanism-only:
 *    a native edit tool and a shell command that edits a file remain
 *    visually distinct (`✏️` vs `>_`). Icon order is stable so the
 *    user can scan a task header at a glance.
 *  - Every glyph has an explicit `aria-label` describing the count
 *    (`6 edit tool calls`) and a `title` tooltip. The icons are
 *    visual sugar; the semantics live in the screen-reader text.
 *  - When the host has not yet projected the `mechanism` summary
 *    (Hub/Remote hosts, pre-observation absence), the strip falls
 *    back to the existing flat `🔧 N` rendering — the legacy
 *    `toolCalls` count is still numerically conserved against the
 *    sum of mechanism buckets when both are present.
 *
 * Compact Task Header telemetry strip. Reads the canonical
 * `taskTelemetry` (host-owned), `taskHeaderPresentation` (host-owned),
 * and `turnState` (backend-owned, preserved for the projection-
 * absence fallback) and projects them as four compact values:
 *
 *   ⏱ elapsed task time   ● state   🔧 tool calls (×mechanism)   ↻ recovery
 *
 * Source of truth rules (all pinned by the parent ACT test matrix):
 *
 *   - Elapsed time: derived from `taskTelemetry.startedAt`. The
 *     webview's `setInterval(1000)` is PRESENTATION ONLY — never the
 *     authority. `endedAt` (if set) freezes the display at the
 *     canonical terminal timestamp (see THA28: terminal remount does
 *     not advance). A subsequent same-task continuation clears
 *     `endedAt`, so the clock resumes ticking while preserving
 *     `startedAt` and the cumulative counters.
 *   - State label: derived from `taskHeaderPresentation` (when
 *     present) via `taskHeaderPresentationStateLabel`. The projection
 *     carries the host's three-source precedence; the legacy
 *     `turnState.phase` is consulted ONLY when the projection is
 *     absent. NO message-tail inference. NO local duplicate
 *     `isWorking` state.
 *   - Tool count: cumulative `taskTelemetry.toolCalls` (incremented
 *     exactly once per canonical `tool-started` runtime event).
 *     When `telemetry.mechanism` is present, the count is decomposed
 *     into the per-mechanism breakdown; otherwise the flat count is
 *     rendered unchanged.
 *   - Recovery-budget-failure count: cumulative
 *     `taskTelemetry.recoveryBudgetFailures` (positive deltas of
 *     `RecoverySnapshot.episodeFailures` only). HIDDEN at zero per
 *     ACT plan §29.
 *   - Missing telemetry: render "—" (em-dash) rather than fabricating
 *     values from `clineMessages`.
 *
 * Accessible: every counter has a text label and aria-label;
 * tooltips describe semantics.
 */
import type {
	TaskHeaderPresentationProjection,
	TaskHeaderTelemetryStrip,
	ToolMechanismSummary,
	ToolOutcomeSummary,
	TurnState,
} from "@shared/ExtensionMessage"
import type { LucideIcon } from "lucide-react"
import { ClockIcon, Edit3Icon, EyeIcon, PlugIcon, SearchIcon, WrenchIcon } from "lucide-react"
import React, { useEffect, useState } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
	durationDisplayProjection,
	formatElapsed,
	isUsableMechanismProjection,
	isUsableOutcomeProjection,
	projectDurationForward,
	resolveElapsedDisplayMs,
	taskHeaderPresentationStateLabel,
} from "./taskHeaderTelemetryHelpers"
import { formatCacheDisclosure, type CacheTelemetryProjection } from "@shared/cacheTelemetryProjection"

interface TaskHeaderTelemetryProps {
	telemetry: TaskHeaderTelemetryStrip | undefined
	taskHeaderPresentation: TaskHeaderPresentationProjection | undefined
	turnState: TurnState | undefined
	/**
	 * ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01
	 * + ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-DIAGNOSABILITY01:
	 * Effective diagnostic-knob state from the host. When present
	 * AND at least one knob is ON, the indicator renders the active
	 * letters (e.g. `"VIAPD"`) at the right of the row. When absent or
	 * all-OFF (the public default), the indicator is hidden entirely.
	 *
	 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the additive `t`
	 * knob reports the HOST-SUPPLIED live model-behavior flight-recorder
	 * state (the webview never recomputes it).
	 */
	diagnosticKnobs?:
		| {
				readonly v: boolean
				readonly i: boolean
				readonly a: boolean
				readonly p: boolean
				readonly d: boolean
				readonly t: boolean
		  }
		| undefined
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01): the HOST-PROJECTED cache
	 * telemetry.
	 *
	 * The webview RENDERS this projection; it never computes a cache-read
	 * share itself. When absent, the Cache section is not rendered at all —
	 * an absent projection is an absent observation, not a zero.
	 */
	cacheTelemetry?: CacheTelemetryProjection | undefined
}

const LIVE_TICK_MS = 1_000

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / W4):
 * the bound on the PRESENTATION-ONLY forward projection of the host's
 * duration snapshot.
 *
 * A snapshot older than this bound is NOT extrapolated - the host's last
 * published values are rendered verbatim. This keeps a stale snapshot
 * from turning into an unbounded extrapolation.
 */
const DURATION_PROJECTION_BOUND_MS = 5 * 60_000

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 — the semantic
 * disclosures for the duration split.
 *
 * These are the ACT's required tooltips, verbatim in substance. They
 * describe the SEMANTICS of each bucket so a user reading the header
 * knows exactly what the numbers mean — in particular that "elapsed"
 * alone cannot be used to compare execution performance.
 */
const ACTIVE_TOOLTIP =
	"Active: Time spent executing automatically, including inference, tools, retries and required dependencies."

const WAITING_TOOLTIP = "Waiting: Time during which automatic progression requires human input."

const UNKNOWN_TOOLTIP = "Unaccounted: Time that cannot be classified from authoritative runtime evidence."

const PARTIAL_TOOLTIP =
	"Partial coverage: some intervals could not be classified from authoritative runtime evidence. The known totals are reported; no duration was invented for the gap."

const UNAVAILABLE_TOOLTIP =
	"Task duration accounting unavailable: this task was recorded without authoritative active / waiting accounting."

const EPOCH_TOOLTIP =
	"Terminal tasks freeze these totals. A later continuation of the same task opens a new interval; time spent paused between a terminal state and that continuation is excluded from active and waiting totals."

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W4):
 * the disclosure for a STALE (expired) duration projection.
 *
 * When the host's snapshot is older than the projection bound, the
 * displayed split is an EXTRAPOLATION that has stopped advancing. The
 * value is presented with an explicit "estimated" marker so it is
 * never mistaken for a current measurement — and so the displayed value
 * never silently jumps back to the host's original snapshot.
 */
const STALE_TOOLTIP =
	"Estimated: this snapshot is older than the refresh window, so the split is a forward estimate that has stopped advancing. It will be replaced when the host publishes a fresh snapshot."

/**
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01 (TES-IMPL-01):
 *
 * Per-mechanism visual / a11y descriptor table. The order is the
 * canonical TaskHeader display order:
 *
 *   total → edit → command → read → search → mcp → other
 *
 * The `Icon` field is the lucide-react component (or `null` for
 * buckets that use an inline glyph); `glyph` is the inline text
 * fallback rendered for non-lucide buckets (`>_` command, `?` other);
 * `label` is the screen-reader / tooltip label fragment; `key` is the
 * canonical `ToolMechanismSummary` field name.
 */
interface MechanismDescriptor {
	key: keyof ToolMechanismSummary
	label: string
	Icon: LucideIcon | null
	glyph: string | null
}

const MECHANISM_DESCRIPTORS: readonly MechanismDescriptor[] = [
	{ key: "edit", label: "edit tool calls", Icon: Edit3Icon, glyph: null },
	{ key: "command", label: "command tool calls", Icon: null, glyph: ">_" },
	{ key: "read", label: "read tool calls", Icon: EyeIcon, glyph: null },
	{ key: "search", label: "search tool calls", Icon: SearchIcon, glyph: null },
	{ key: "mcp", label: "MCP tool calls", Icon: PlugIcon, glyph: null },
	{ key: "other", label: "unclassified tool calls", Icon: null, glyph: "?" },
] as const

/**
 * Render one compact mechanism chip. Glyph + count, with an
 * explicit `aria-label` describing the bucket so screen readers
 * hear `6 edit tool calls` rather than `pencil 6`.
 */
// =========================================================================
// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01 — myc chip hover/aria helpers
// =========================================================================
//
// Privacy-safe by construction: the helpers NEVER see raw error
// messages, query text, memory content, or session identifiers. They
// operate on the bounded enums + counts that arrive on the wire.
// `formatAutomaticPrimeSection` maps the bounded status to a single
// line of user-readable copy using the canonical verb map (ACT §10).
// `formatMycLastSection` is bounded to `{operation, outcome, latencyMs}`.
// `describeMycDegradation` aggregates the bounded status into a single
// short reason for the screen-reader aria-label (matches ACT §22's
// warning policy: prime error is always actionable; "skipped" is only
// actionable when paired with `attempted=true`).

function describeMycDegradation(m: NonNullable<TaskHeaderTelemetryStrip["myc"]>): string {
	const reasons: string[] = []
	if (m.callsFailed > 0) {
		reasons.push(`${m.callsFailed} failed operation${m.callsFailed === 1 ? "" : "s"}`)
	}
	if (m.automaticPrime.attempted && m.automaticPrime.status === "error") {
		reasons.push("automatic prime failed")
	} else if (m.automaticPrime.attempted && m.automaticPrime.status === "skipped") {
		reasons.push("automatic prime skipped")
	}
	return reasons.length > 0 ? reasons.join("; ") : "degraded"
}

function formatAutomaticPrimeSection(m: NonNullable<TaskHeaderTelemetryStrip["myc"]>): string {
	const status = m.automaticPrime.status
	let line: string
	switch (status) {
		case "ok":
			line = "✓ acquired"
			break
		case "empty":
			line = "✓ acquired (empty)"
			break
		case "error":
			line = "⚠ failed"
			break
		case "skipped":
			line = "— skipped"
			break
		case "idle":
		default:
			line = "— not yet attempted"
			break
	}
	return `Automatic prime\n${line}`
}

function formatMycLastSection(m: NonNullable<TaskHeaderTelemetryStrip["myc"]>): string {
	if (!m.last) return ""
	const op = m.last.operation
	const outcome = m.last.outcome
	// CORRECTION02 (reviewer P1-C fix): the `Last` section uses the
	// bounded outcome enum directly (`success` / `empty` / `error`),
	// NOT the aggregate "useful" label. `usefulRetrievals` is a
	// task-aggregate counter shown in the separate Retrieval section.
	// Using "useful" here conflated the per-call semantic with the
	// aggregate counter. Wire-enum values render verbatim.
	const outcomeLabel = outcome
	const latency = typeof m.last.latencyMs === "number" ? ` · ${m.last.latencyMs} ms` : ""
	return `Last\n${op} · ${outcomeLabel}${latency}`
}

/**
 * Plain-text variant for the structured JSX Tooltip body (no `\n`
 * separators — each piece is its own block). Same bounded sources
 * as the title-string variants above.
 */
function formatAutomaticPrimeSectionPlain(m: NonNullable<TaskHeaderTelemetryStrip["myc"]>): string {
	const status = m.automaticPrime.status
	switch (status) {
		case "ok":
			return "✓ acquired"
		case "empty":
			return "✓ acquired (empty)"
		case "error":
			return "⚠ failed"
		case "skipped":
			return "— skipped"
		case "idle":
		default:
			return "— not yet attempted"
	}
}

function formatMycLastSectionPlain(m: NonNullable<TaskHeaderTelemetryStrip["myc"]>): string {
	if (!m.last) return ""
	const op = m.last.operation
	const outcome = m.last.outcome
	// CORRECTION02: see `formatMycLastSection` above. Bounded
	// outcome verbatim, not "useful".
	const outcomeLabel = outcome
	const latency = typeof m.last.latencyMs === "number" ? ` · ${m.last.latencyMs} ms` : ""
	return `${op} · ${outcomeLabel}${latency}`
}

function MechanismChip({ descriptor, count }: { descriptor: MechanismDescriptor; count: number }) {
	const testId = `task-header-mechanism-${descriptor.key}`
	const ariaLabel = `${count} ${descriptor.label}`
	if (descriptor.Icon) {
		const Icon = descriptor.Icon
		return (
			<span aria-label={ariaLabel} className="inline-flex items-center gap-0.5" data-testid={testId} title={ariaLabel}>
				<Icon aria-hidden="true" className="h-3 w-3" />
				<span className="font-mono">{count}</span>
			</span>
		)
	}
	return (
		<span
			aria-label={ariaLabel}
			className="inline-flex items-center gap-0.5 font-mono"
			data-testid={testId}
			title={ariaLabel}>
			<span aria-hidden className="text-[0.7rem]">
				{descriptor.glyph}
			</span>
			<span>{count}</span>
		</span>
	)
}

/**
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01 (TES-OUT-01):
 *
 * Per-outcome visual / a11y descriptor table. The order is the canonical
 * TaskHeader display order:
 *
 *   succeeded → failed → pending → unknown
 *
 * The `label` is the screen-reader / tooltip label fragment. The labels
 * describe the RUNTIME TOOL OUTCOME and never claim that a shell command,
 * a test suite, or a build passed — the runtime outcome of a `run_commands`
 * invocation says nothing about the subprocess exit status.
 */
interface OutcomeDescriptor {
	key: keyof ToolOutcomeSummary
	label: string
	glyph: string
}

const OUTCOME_DESCRIPTORS: readonly OutcomeDescriptor[] = [
	{ key: "succeeded", label: "tool calls that completed successfully at runtime", glyph: "✓" },
	{ key: "failed", label: "tool calls that failed at runtime", glyph: "✕" },
	{ key: "pending", label: "tool calls still awaiting a runtime outcome", glyph: "…" },
	{ key: "unknown", label: "tool calls with no classifiable runtime outcome", glyph: "?" },
] as const

/**
 * Render one compact runtime-outcome chip. The glyph is decorative; the
 * accessible name carries the meaning.
 */
function OutcomeChip({ descriptor, count }: { descriptor: OutcomeDescriptor; count: number }) {
	const testId = `task-header-outcome-${descriptor.key}`
	const ariaLabel = `${count} ${descriptor.label}`
	return (
		<span
			aria-label={ariaLabel}
			className="inline-flex items-center gap-0.5 font-mono"
			data-testid={testId}
			title={ariaLabel}>
			<span aria-hidden className="text-[0.7rem]">
				{descriptor.glyph}
			</span>
			<span>{count}</span>
		</span>
	)
}

const TaskHeaderTelemetry: React.FC<TaskHeaderTelemetryProps> = ({
	telemetry,
	taskHeaderPresentation,
	turnState,
	diagnosticKnobs,
	cacheTelemetry,
}) => {
	const state = taskHeaderPresentationStateLabel(taskHeaderPresentation, turnState)
	// Local presentation timer — DOES NOT mutate telemetry authority.
	// We re-read telemetry.startedAt/endedAt each tick so the value
	// remains a pure projection of canonical timestamps.
	const [now, setNow] = useState(() => Date.now())
	// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
	// W4): the wall-clock time the CURRENT duration snapshot was
	// received. It anchors the presentation-only forward projection so
	// the displayed split can progress between two host publications
	// without the webview accumulating anything of its own.
	//
	// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
	// W2) — the REPLACEMENT-SNAPSHOT ANCHOR DEFECT.
	//
	//   The pre-repair identity was the (taskId, elapsedMs, phase)
	//   TRIPLE. That triple does NOT identify a PUBLICATION: a
	//   REPLACEMENT publication can carry the SAME triple (a coverage
	//   downgrade, a waiting-reason change, or an elapsed that did not
	//   advance). When that happened the anchor was NOT reset, so the
	//   replacement snapshot was EXTRAPOLATED FROM THE PREVIOUS
	//   SNAPSHOT'S ANCHOR — the replacement was silently aged by the
	//   time that belonged to the previous publication.
	//
	//   The identity is now the HOST'S PUBLICATION IDENTITY when it is
	//   available (`duration.publicationId`): the host mints it from the
	//   EXISTING process-wide sequence whenever the published content
	//   changes, so a replacement always re-anchors and a mere
	//   re-render of the same publication keeps its anchor.
	//
	//   Without a publication identity (an older host, a Hub/Remote
	//   host), the fallback is the snapshot's FULL CONTENT identity, so
	//   a replacement is still distinguished from a re-render. The
	//   fallback is a pure function of the host's own values — it is
	//   NOT a webview-owned clock.
	const durationSnapshot = telemetry?.duration
	const durationSnapshotKey = durationSnapshot
		? durationSnapshot.publicationId !== undefined
			? `pub:${durationSnapshot.publicationId}`
			: [
					durationSnapshot.taskId,
					durationSnapshot.elapsedMs,
					durationSnapshot.activeMs,
					durationSnapshot.waitingMs,
					durationSnapshot.unknownMs,
					durationSnapshot.phase,
					durationSnapshot.waitingReason ?? "",
					durationSnapshot.coverage,
				].join("|")
		: undefined
	// The anchor is DERIVED DURING RENDER (React's documented
	// "adjusting state when props change" pattern) rather than in an
	// effect: an effect runs AFTER the render is committed, so a
	// replacement publication would be projected from the PREVIOUS
	// publication's anchor for one committed frame. Deriving it during
	// render makes it structurally impossible for a replacement snapshot
	// to be extrapolated from a stale anchor.
	const [durationAnchor, setDurationAnchor] = useState<{ key: string | undefined; publishedAt: number }>({
		key: undefined,
		publishedAt: 0,
	})
	if (durationAnchor.key !== durationSnapshotKey) {
		setDurationAnchor({ key: durationSnapshotKey, publishedAt: Date.now() })
	}
	const durationPublishedAt = durationSnapshotKey === undefined ? undefined : durationAnchor.publishedAt
	useEffect(() => {
		if (!state.live) {
			return
		}
		const handle = setInterval(() => setNow(Date.now()), LIVE_TICK_MS)
		return () => clearInterval(handle)
	}, [state.live])

	if (!telemetry) {
		// No authority on the wire — render the canonical placeholder.
		return (
			<div
				aria-label="Task header telemetry not yet available"
				className="flex items-center gap-3 text-xs text-muted-foreground"
				data-testid="task-header-telemetry-empty">
				<span aria-hidden>—</span>
			</div>
		)
	}

	const elapsedMs = resolveElapsedDisplayMs(telemetry.startedAt, telemetry.endedAt, now)
	const elapsedText = formatElapsed(elapsedMs)
	// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the HOST's
	// authoritative duration snapshot, projected for display. The webview
	// owns no accumulated duration — it renders the host's numbers and
	// never adds to them.
	//
	// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
	// W4): the PRESENTATION-ONLY forward projection. The webview owns
	// no accumulated duration: it projects the HOST's snapshot forward
	// for the ONE bucket the host says is open, bounded by
	// `DURATION_PROJECTION_BOUND_MS`, and never across a terminal
	// boundary. The host's next publication replaces the projection
	// entirely.
	//
	// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W4):
	// the projection is MONOTONE across the freshness boundary and
	// reports whether the snapshot has gone STALE. A stale projection is
	// presented with an explicit "estimated" marker, so the displayed
	// value never silently jumps back to the host's original snapshot.
	const durationProjectionResult = projectDurationForward(
		telemetry.duration,
		now,
		durationPublishedAt,
		DURATION_PROJECTION_BOUND_MS,
	)
	const projectedDuration = durationProjectionResult?.snapshot
	const durationIsStale = durationProjectionResult?.stale === true
	const durationProjection = durationDisplayProjection(projectedDuration)
	const durationTooltip = durationProjection
		? `${EPOCH_TOOLTIP}\n\n${ACTIVE_TOOLTIP}\n${WAITING_TOOLTIP}${
				durationProjection.unknownText ? `\n${UNKNOWN_TOOLTIP}` : ""
			}${durationIsStale ? `\n\n${STALE_TOOLTIP}` : ""}`
		: UNAVAILABLE_TOOLTIP
	const showRecovery = telemetry.recoveryBudgetFailures > 0
	// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01:
	// Per-mechanism cumulative counts from the host-supplied
	// projection. The webview trusts the projection ONLY when
	// `isUsableMechanismProjection` returns true — that validator
	// enforces:
	//   - the projection is present;
	//   - every field is a finite, non-negative integer;
	//   - the bucket sum equals `mechanism.total` (in-process
	//     conservation);
	//   - `mechanism.total === telemetry.toolCalls` (cross-field
	//     conservation against the older flat counter).
	// Otherwise we fall back to the existing flat `🔧 N` rendering
	// rather than display contradictory numbers (e.g. `aria: Tool
	// calls: 10` against `visible: 🔧9 ✏️3 >_3 ...`).
	const mechanism = telemetry.mechanism
	const hasMechanismProjection = isUsableMechanismProjection(mechanism, telemetry.toolCalls)
	// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01:
	// Bounded RUNTIME-OUTCOME projection. The webview trusts it ONLY
	// when `isUsableOutcomeProjection` returns true — the validator
	// enforces that the projection is present, that every field is a
	// finite non-negative integer, and that the four buckets sum to
	// the canonical `telemetry.toolCalls`. A malformed or
	// non-conserving projection falls back to the existing V1 display;
	// the webview NEVER silently repairs inconsistent counts.
	//
	// The outcome chips describe the RUNTIME tool outcome. They make no
	// claim about shell-command exit status, test results, or build
	// results — that authority is separate and out of scope here.
	const outcome = telemetry.outcome
	const hasOutcomeProjection = isUsableOutcomeProjection(outcome, telemetry.toolCalls)

	// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01
	// + ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-DIAGNOSABILITY01:
	// Compose the diagnostic-knob indicator from the host-supplied
	// `diagnosticKnobs` field. Empty string -> nothing to render
	// (the public default). Non-empty -> render the letters in the
	// canonical V → I → A → P → D → T order (matches the host resolver's
	// `formatEffectiveKnobLetters` output, mirrored here so the
	// webview can render without re-importing the host resolver).
	//
	// ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the `t` knob is
	// the HOST-SUPPLIED live recorder state (`isModelBehaviorTraceEnabled()`
	// on the host) — the webview NEVER recomputes it. The `T` letter is
	// therefore truthful even after a manual live toggle.
	const indicatorLetters = diagnosticKnobs
		? [
				diagnosticKnobs.v ? "V" : "",
				diagnosticKnobs.i ? "I" : "",
				diagnosticKnobs.a ? "A" : "",
				diagnosticKnobs.p ? "P" : "",
				diagnosticKnobs.d ? "D" : "",
				diagnosticKnobs.t ? "T" : "",
			].join("")
		: ""
	const tooltipBody = diagnosticKnobs
		? `V=${diagnosticKnobs.v ? "on" : "off"}, I=${diagnosticKnobs.i ? "on" : "off"}, A=${diagnosticKnobs.a ? "on" : "off"}, P=${diagnosticKnobs.p ? "on" : "off"}, D=${diagnosticKnobs.d ? "on" : "off"}, T=${diagnosticKnobs.t ? "on" : "off"}`
		: ""

	// ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01): the compact Cache section.
	//
	// The section is HOST-PROJECTED (`cacheTelemetry`), not computed in the
	// webview: the webview renders the host's section string verbatim and
	// never recomputes a share. The three truthfulness states are preserved
	// by the projection:
	//
	//   "Cache 85.7%"  — a complete, measured aggregate;
	//   "Cache 85.7%*" — a PARTIAL aggregate (the `*` marks it);
	//   "Cache —"      — the cache accounting is unavailable.
	//
	// The disclosure surface is the incumbent `title` tooltip on the same
	// chip, so no additional full-size dashboard and no persistent chart is
	// introduced. The presentation is NEUTRAL: no red/green cache-quality
	// threshold is applied, because a cache-read share is not a
	// model-independent quality signal.
	const cacheSection = cacheTelemetry?.section.text
	const cacheTooltip = cacheTelemetry ? formatCacheDisclosure(cacheTelemetry) : undefined


	return (
		<div
			aria-label="Task header runtime telemetry"
			className="flex items-center gap-3 text-xs"
			data-testid="task-header-telemetry">
			<span
				aria-label={`Elapsed task time: ${elapsedText}`}
				className="inline-flex items-center gap-1"
				data-testid="task-header-elapsed"
				title={`Task started at ${new Date(telemetry.startedAt).toISOString()}`}>
				<ClockIcon aria-hidden className="h-3 w-3" />
				<span className="font-mono">{elapsedText}</span>
			</span>
			{/*
			  ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the
			  authoritative ACTIVE / WAITING / UNKNOWN split.

			  The webview owns NO accumulated duration: it renders the
			  HOST's snapshot verbatim (the `duration` field on the
			  existing `taskTelemetry` wire strip). It never infers a
			  human wait from UI state, never persists a duration, and
			  never accumulates an interval.

			  When the host projects NO accounting (a legacy task, or a
			  host that has not implemented it) the strip renders
			  "—" with an explicit "unavailable" accessible name —
			  NEVER a fabricated zero.
			*/}
			{durationProjection ? (
				<span
					aria-label={`Task duration: ${durationProjection.elapsedText} elapsed, ${durationProjection.activeText} active, ${durationProjection.waitingText} waiting${durationProjection.unknownText ? `, ${durationProjection.unknownText} unaccounted` : ""}`}
					className="inline-flex items-center gap-1"
					data-testid="task-header-duration"
					title={durationTooltip}>
					<span aria-hidden className="font-mono">
						{durationProjection.elapsedText}
					</span>
					<span
						aria-label={`Active: ${durationProjection.activeText}`}
						className="font-mono text-[0.7rem]"
						data-testid="task-header-duration-active"
						title={ACTIVE_TOOLTIP}>
						⚡{durationProjection.activeText}
					</span>
					<span
						aria-label={`Waiting: ${durationProjection.waitingText}`}
						className="font-mono text-[0.7rem]"
						data-testid="task-header-duration-waiting"
						title={WAITING_TOOLTIP}>
						⏸{durationProjection.waitingText}
					</span>
					{durationProjection.unknownText ? (
						<span
							aria-label={`Unaccounted: ${durationProjection.unknownText}`}
							className="font-mono text-[0.7rem]"
							data-testid="task-header-duration-unknown"
							title={UNKNOWN_TOOLTIP}>
							?{durationProjection.unknownText}
						</span>
					) : null}
					{durationProjection.waitingReasonText ? (
						<span
							aria-label={`Waiting reason: ${durationProjection.waitingReasonText}`}
							className="text-[0.7rem] opacity-80"
							data-testid="task-header-duration-waiting-reason">
							{durationProjection.waitingReasonText}
						</span>
					) : null}
					{durationProjection.coverage === "partial" ? (
						<span
							aria-label="Duration coverage is partial: some intervals could not be classified"
							className="text-[0.7rem] opacity-80"
							data-testid="task-header-duration-partial"
							title={PARTIAL_TOOLTIP}>
							partial
						</span>
					) : null}
					{/*
					  ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01
					  (AMENDMENT-02 / W4): the STALE marker.

					  The host's snapshot is older than the projection bound, so
					  the displayed split is an EXTRAPOLATION that has stopped
					  advancing. It is marked explicitly so it is never
					  mistaken for a current measurement, and so the displayed
					  value never silently jumps back to the host's original
					  snapshot.
					*/}
					{durationIsStale ? (
						<span
							aria-label="Task duration is estimated: the host snapshot is older than the refresh window"
							className="text-[0.7rem] opacity-80"
							data-testid="task-header-duration-estimated"
							title={STALE_TOOLTIP}>
							estimated
						</span>
					) : null}
				</span>
			) : (
				<span
					aria-label="Task duration accounting unavailable"
					className="inline-flex items-center gap-1"
					data-testid="task-header-duration-unavailable"
					title={UNAVAILABLE_TOOLTIP}>
					<span aria-hidden className="font-mono">
						—
					</span>
				</span>
			)}
			<span
				aria-label={`Task state: ${state.label}`}
				className="inline-flex items-center gap-1"
				data-testid="task-header-state"
				title={`Task state: ${state.label}`}>
				<span aria-hidden>{state.glyph}</span>
				<span>{state.label}</span>
			</span>
			{cacheSection ? (
				<span
					aria-label={cacheTooltip}
					className="inline-flex items-center gap-1"
					data-testid="task-header-cache"
					title={cacheTooltip}>
					<span className="font-mono">{cacheSection}</span>
				</span>
			) : null}
			{hasMechanismProjection && mechanism ? (
				<span
					aria-label={`Tool calls: ${telemetry.toolCalls}`}
					className="inline-flex items-center gap-2"
					data-testid="task-header-tool-count"
					title="Cumulative tool invocations for this task, broken down by mechanism. Host DENY, user rejection, pre-exec block, and registry miss do not increment — no canonical tool-start occurs for those paths.">
					<span className="inline-flex items-center gap-0.5" data-testid="task-header-mechanism-total">
						<WrenchIcon aria-hidden className="h-3 w-3" />
						<span className="font-mono">{mechanism.total}</span>
					</span>
					{MECHANISM_DESCRIPTORS.filter((d) => mechanism[d.key] > 0).map((d) => (
						<MechanismChip count={mechanism[d.key]} descriptor={d} key={d.key} />
					))}
				</span>
			) : (
				<span
					aria-label={`Tool calls: ${telemetry.toolCalls}`}
					className="inline-flex items-center gap-1"
					data-testid="task-header-tool-count"
					title="Cumulative tool invocations for this task. Host DENY, user rejection, pre-exec block, and registry miss do not increment — no canonical tool-start occurs for those paths.">
					<WrenchIcon aria-hidden className="h-3 w-3" />
					<span className="font-mono">{telemetry.toolCalls}</span>
				</span>
			)}
			{/* ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01:
			    Bounded runtime-outcome chips rendered NEXT TO the existing
			    tool summary (never replacing it). Rendered ONLY when the
			    host-supplied projection passes the wire validator; a
			    missing / malformed / non-conserving projection leaves the
			    V1 display untouched. The zero-valued buckets are hidden
			    so a healthy task stays uncluttered, and the chips are
			    skipped entirely when every bucket is zero (nothing to
			    say). The accessible names describe the RUNTIME tool
			    outcome only — they never claim a shell command, a test
			    suite, or a build passed. */}
			{hasOutcomeProjection &&
			outcome &&
			(outcome.succeeded > 0 || outcome.failed > 0 || outcome.pending > 0 || outcome.unknown > 0) ? (
				<span
					aria-label={`Tool runtime outcomes: ${outcome.succeeded} succeeded, ${outcome.failed} failed, ${outcome.pending} pending, ${outcome.unknown} unknown`}
					className="inline-flex items-center gap-1"
					data-testid="task-header-tool-outcome"
					title="Runtime outcome of this task's tool invocations, as reported by the runtime. This describes the tool call itself — it does not report shell-command exit status, test results, or build results.">
					{OUTCOME_DESCRIPTORS.filter((d) => outcome[d.key] > 0).map((d) => (
						<OutcomeChip count={outcome[d.key]} descriptor={d} key={d.key} />
					))}
				</span>
			) : null}
			{showRecovery ? (
				<span
					aria-label={`Recovery budget failures: ${telemetry.recoveryBudgetFailures}`}
					className="inline-flex items-center gap-1"
					data-testid="task-header-recovery-count"
					title="Cumulative failures counted toward bounded-recovery episode limits (the recovery second-stage counter). Only grows while the recovery second stage is idle — armed / terminating state does not increment it.">
					<span aria-hidden>↻</span>
					<span className="font-mono">{telemetry.recoveryBudgetFailures}</span>
				</span>
			) : null}
			{/*
			  ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
			  Compact runtime-error counter. Normalized at the
			  webview seam (single `?? 0` boundary per the ACT
			  contract) so an absent wire field (Hub/Remote, older
			  host) renders the same as zero. Hidden at zero so
			  normal tasks stay uncluttered. The glyph is the
			  Unicode warning sign `⚠` (U+26A0) — already in
			  widespread VS Code / web typography, rendered as text
			  (no SVG / font dependency) so the same shape shows
			  up identically on every host.

			  Color uses the canonical VS Code errorForeground
			  token, mirroring the same convention the rest of the
			  task-header telemetry strip follows (no hard-coded
			  hex). The color does NOT convey meaning on its own —
			  the `aria-label` and `title` carry the full
			  semantics for screen readers and hover.

			  Counter remains NON-CLICKABLE in V1 (no error
			  details panel); cursor stays default.

			  ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01-CORRECTION01:
			  lifetime contract narrowed to "current visible task
			  session". The `title` attribute carries the explicit
			  reset semantics so users can hover to discover that
			  switching to a different task resets the count. The
			  `aria-label` stays concise to avoid screen-reader
			  noise.
			*/}
			{(() => {
				const count = telemetry.runtimeErrorCount ?? 0
				if (count <= 0) return null
				const label = `${count} runtime error${count === 1 ? "" : "s"} in this task`
				const title =
					`Cumulative structured ClineMM runtime error incidents in ` +
					`the current task session (V1: EPERM during process-tree termination). ` +
					`Resets to 0 when the task identity changes; the count is not carried ` +
					`over when returning to a previously-incident-bearing task.`
				return (
					<span
						aria-label={label}
						className="inline-flex items-center gap-1"
						data-testid="task-header-runtime-error-count"
						style={{ color: "var(--vscode-errorForeground)" }}
						title={title}>
						<span aria-hidden>⚠</span>
						<span className="font-mono">{count}</span>
					</span>
				)
			})()}
			{/*
			  ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
			  Live ownership gauge for ClineMM-owned CommandJobs. The
			  glyph is `⎇` (U+238F, "ALTERNATIVE KEY SYMBOL") — a
			  fork/branch hint that signals "process tree" without
			  overlapping the existing `>_` command glyph or the `⚠`
			  incident glyph. It is normalized at the webview seam
			  (single `?? 0` boundary per the ACT contract) so an
			  absent wire field (Hub/Remote, older host, pre-emit)
			  renders identically to zero. Hidden at zero so a quiet
			  task session stays uncluttered — the user only sees the
			  glyph when at least one background job is in flight.

			  The semantics are deliberately process-name agnostic:
			  the gauge counts ClineMM-OWNED CommandJobs (i.e. jobs
			  registered in the CommandJobManager's active map) — not
			  any specific executable. A `node`, `python`, `bash`, or
			  `perl` background job all contribute equally to the
			  same counter, mirroring the cleanup-path invariant
			  ("TERMINAL CommandJob ⇒ ZERO LIVE ClineMM-OWNED
			  DESCENDANTS").

			  ACT-CLINEMM-PGID-CONTAINMENT-PRODUCT-CONTRACT01:
			  The `title` tooltip MUST disclose that cleanup is
			  primary-PGID scoped — a process that calls setsid() or
			  moves to another PGID via setpgid()/setpgrp() is
			  OUTSIDE the guarantee and may outlive the job. The
			  aria-label stays concise for screen readers; the title
			  carries the full disclosure. The visible glyph (⎇)
			  is unchanged.

			  The glyph is non-clickable in V1 (no live-detail panel);
			  cursor stays default. Color follows the existing
			  telemetry-strip convention (no hard-coded hex) — the
			  `aria-label` and `title` carry the full semantics.
			*/}
			{(() => {
				const count = telemetry.activeCommandJobs ?? 0
				if (count <= 0) return null
				const label = `${count} active command job${count === 1 ? "" : "s"}`
				const title =
					`${count} active command job${count === 1 ? "" : "s"}. ` +
					`Cleanup is scoped to each job's primary process group; ` +
					`processes that leave that group may outlive the job. ` +
					`ClineMM does not kill processes by UID, executable name, ` +
					`command text, or age.`
				return (
					<span
						aria-label={label}
						className="inline-flex items-center gap-1"
						data-testid="task-header-active-owned-command-jobs"
						title={title}>
						<span aria-hidden>⎇</span>
						<span className="font-mono">{count}</span>
					</span>
				)
			})()}
			{/*
			  ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01:
			  User-visible myc operational telemetry chip. The host
			  projects `telemetry.myc` ONLY under
			  `CLINEMM_RUNTIME_PROFILE=dogfood` (see SdkController
			  `computeMycTelemetryProjection`), so this block is
			  inert in public — `myc` is `undefined` and the chip is
			  not rendered. Compact form: `myc S/T` (zero-call form:
			  `myc 0`). Degraded form: `⚠ myc S/T` when
			  `callsFailed > 0` OR `automaticPrime.status === "error"`.
			  Hover AND keyboard focus surface the structured detail
			  via the ClineMM Radix Tooltip primitive (NOT a native
			  `title` attribute — reviewer's P1-C accessibility fix).
			  The chip itself has no click handler. No custom icon, no
			  hard-coded color, no SVG — text + theme tokens only.
			*/}
			{telemetry.myc
				? (() => {
						const m = telemetry.myc
						const successful = m.callsSuccessful
						const total = m.callsTotal
						const failed = m.callsFailed
						const primeStatus = m.automaticPrime.status
						const isDegraded =
							failed > 0 || primeStatus === "error" || (primeStatus === "skipped" && m.automaticPrime.attempted)
						const compactLabel =
							total === 0 ? "myc 0" : total === 1 && successful === 1 ? "myc 1/1" : `myc ${successful}/${total}`
						const ariaBase =
							total === 0
								? "myc: no operations yet"
								: total === 1
									? "myc: 1 successful operation out of 1"
									: `myc: ${successful} successful operation${successful === 1 ? "" : "s"} out of ${total}`
						const ariaLabel = isDegraded ? `${ariaBase}; degraded — ${describeMycDegradation(m)}` : ariaBase

						const showCalls = total > 0 || m.automaticPrime.attempted
						const showRetrieval = m.retrievalCalls > 0
						const showPrime = m.automaticPrime.attempted
						const showLast = m.last !== undefined
						const anySection = showCalls || showRetrieval || showPrime || showLast

						return (
							<Tooltip>
								<TooltipTrigger
									aria-label={ariaLabel}
									className="inline-flex items-center gap-1"
									data-testid="task-header-myc-chip">
									{isDegraded ? <span aria-hidden>⚠</span> : null}
									<span aria-hidden className="font-mono">
										{compactLabel}
									</span>
								</TooltipTrigger>
								{anySection ? (
									<TooltipContent
										className="max-w-xs text-left"
										data-testid="task-header-myc-tooltip"
										side="bottom">
										{showCalls ? (
											<div data-testid="task-header-myc-section-calls">
												<div className="font-medium">Calls</div>
												<div>
													{total} total · {successful} successful
													{failed > 0 ? ` · ${failed} failed` : ""}
												</div>
											</div>
										) : null}
										{showRetrieval ? (
											<div className="mt-1.5" data-testid="task-header-myc-section-retrieval">
												<div className="font-medium">Retrieval</div>
												<div>
													{m.usefulRetrievals} useful / {m.retrievalCalls}
												</div>
											</div>
										) : null}
										{showPrime ? (
											<div className="mt-1.5" data-testid="task-header-myc-section-prime">
												<div className="font-medium">Automatic prime</div>
												<div>{formatAutomaticPrimeSectionPlain(m)}</div>
											</div>
										) : null}
										{showLast ? (
											<div className="mt-1.5" data-testid="task-header-myc-section-last">
												<div className="font-medium">Last</div>
												<div>{formatMycLastSectionPlain(m)}</div>
											</div>
										) : null}
									</TooltipContent>
								) : null}
							</Tooltip>
						)
					})()
				: null}
			{/* ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
			    Diagnostic-knob indicator. Rendered ONLY when at least one
			    knob is ON. In public the field is all-false and the
			    indicator stays hidden — the operator-facing contract is
			    that diagnostic letters are visible iff dogfood diagnostics
			    are active. The order is canonical V → I → A → P. The
			    tooltip enumerates the knobs so the user can hover to see
			    what each letter means. */}
			{indicatorLetters ? (
				<span
					aria-label={`Diagnostic knobs active: ${tooltipBody}`}
					className="inline-flex items-center gap-0.5 px-1 rounded-sm bg-badge-foreground/15 font-mono"
					data-testid="task-header-diagnostic-knobs"
					title={tooltipBody}>
					<span aria-hidden>{indicatorLetters}</span>
				</span>
			) : null}
		</div>
	)
}

export default TaskHeaderTelemetry
