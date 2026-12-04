/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 — the TWL task-header
 * progress row.
 *
 * WHAT THIS IS. A PASSIVE, AUTHORITATIVE OBSERVER of execution state. It
 * renders the host-published TWL progress projection and nothing else.
 *
 * WHAT THIS IS NOT. It holds no TWL state of its own: no `useState`, no
 * `useEffect`, no timer, no interval, no subscription, no cache, and NO NEW
 * PROGRESS-RELATED REACT HOOKS of any kind. It computes nothing about the
 * ledger — it never re-derives what "settled" or "outstanding" means, never
 * counts items, never reads the chat transcript and never reconstructs a
 * scope. The host already decided every one of those facts and published
 * them; this component only displays them.
 *
 * Removing this renderer leaves TWL execution semantics completely
 * unchanged: it is a leaf component with no host-side wiring of its own.
 * The component is therefore a pure function of its props: two renders with
 * the same projection produce the same DOM.
 *
 * ABSENCE IS NOT ZERO. When no projection is published (TWL is not in use
 * for this task, or the host has not published one yet) the component
 * renders NOTHING. An empty bar would read as "0% complete", which is a
 * fabricated measurement; silence is the honest answer.
 *
 * THE TRACK SHOWS DISCRETE CELLS. The native dogfood screenshots showed a
 * continuous aggregate band, which reads as a smooth PROGRESS GRADIENT rather
 * than as a set of obligations. For an ORDINARY-SIZED ledger the track is
 * therefore rendered as DISCRETE, EQUAL-WIDTH CELLS — one cell per
 * obligation — separated by small, consistent gaps and individually rounded.
 *
 * THE CELLS ARE AN EXPANSION OF THE HOST'S OWN AGGREGATE COUNTS, NOT A NEW
 * IDENTITY INFRASTRUCTURE. The host publishes COUNTS (verified, attested,
 * withdrawn, blocked, outstanding); the renderer lays those counts out as
 * cells. It never invents an item identity, never enumerates items, and
 * never persists or derives per-item state: the cells are a PICTURE of the
 * published counts, and the counts remain the only source of truth.
 *
 * A LEDGER TOO LARGE TO DRAW degrades gracefully to the AGGREGATE rendering
 * (continuous bands), because a thousand one-pixel cells are not a picture
 * of anything.
 */
import type { TwlMeasurement, TwlProgress } from "@shared/twl-progress"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

interface TaskHeaderTwlProgressProps {
	/**
	 * The host-published projection, or `undefined` when there is none.
	 */
	readonly progress?: TwlProgress | undefined
}

/** The numeric value of a measurement, or `null` when it is unavailable. */
function countValue(measurement: TwlMeasurement): number | null {
	return measurement.status === "known" ? measurement.value : null
}

/**
 * The MAXIMUM number of obligations that are drawn as DISCRETE cells.
 *
 * Beyond this the track degrades to the AGGREGATE rendering (continuous
 * bands): a hundred one-pixel cells are not a picture of anything.
 */
const MAX_DISCRETE_CELLS = 24

/** The classification of one drawn cell. */
type CellKind = "verified" | "attested" | "withdrawn" | "blocked" | "outstanding" | "active"

/**
 * The theme fill of each classification.
 *
 * The four DISPOSITIONS keep their established, mutually distinct hues
 * (verified green, attested blue, withdrawn yellow, blocked red). The
 * outstanding scope is a MUTED NEUTRAL, because outstanding work is the
 * absence of a disposition — it must never read as a successful one. The
 * active classification is purple and is drawn ONLY where the authoritative
 * invariants support it.
 */
const CELL_FILLS: Record<CellKind, string> = {
	verified: "var(--vscode-charts-green)",
	attested: "var(--vscode-charts-blue)",
	withdrawn: "var(--vscode-charts-yellow)",
	blocked: "var(--vscode-charts-red)",
	outstanding: "var(--vscode-descriptionForeground)",
	active: "var(--vscode-charts-purple)",
}

/**
 * One drawn cell — a CLASSIFICATION, never an item identity.
 *
 * The renderer has no per-item infrastructure: a cell says WHICH BUCKET an
 * obligation is in, and nothing about WHICH obligation it is.
 */
interface Cell {
	readonly kind: CellKind
	readonly fill: string
	/** Optional reduced opacity — a subdued fill that stays DISTINCT. */
	readonly opacity?: number
}

/**
 * The DISCRETE cells of the track — one per obligation.
 *
 * The cells are an EXPANSION of the host's own aggregate counts: the host
 * publishes how many obligations are verified, attested, withdrawn, blocked
 * and outstanding, and the renderer lays those counts out as cells. It
 * never invents an identity, never enumerates items and never derives a
 * per-item state.
 *
 * `null` means NO DETERMINATE RENDERING IS POSSIBLE: an unavailable
 * measurement must never draw a cell.
 */
function cellsOf(progress: TwlProgress): readonly Cell[] | null {
	const { obligations } = progress
	const total = countValue(obligations.total)
	const verified = countValue(obligations.verified)
	const attested = countValue(obligations.attested)
	const withdrawn = countValue(obligations.withdrawn)
	const blocked = countValue(obligations.blocked)
	const outstanding = countValue(obligations.outstanding)
	if (total === null || total <= 0) return null
	if (verified === null || attested === null || withdrawn === null || blocked === null || outstanding === null) {
		return null
	}
	// THE CAP IS CHECKED AGAINST THE AUTHORITATIVE TOTAL BEFORE ANY CELL IS
	// ALLOCATED. The total is the host's own count of obligations, so it is
	// the only figure the cap may be compared with; deriving a separate
	// "would this be too many cells" count first would duplicate the
	// ledger's arithmetic in the renderer. A ledger that is too large to
	// draw therefore never allocates a single cell: it degrades to the
	// aggregate rendering instead.
	if (total > MAX_DISCRETE_CELLS) return null
	const remaining = Math.max(0, outstanding - blocked)
	// THE ACTIVE CLASSIFICATION. It is available ONLY where the authoritative
	// invariants support it: the ledger is still running, the host published
	// an authoritative current item, and there is outstanding scope for that
	// item to occupy. It accounts for exactly ONE obligation, and it
	// REPLACES an ordinary outstanding cell rather than adding a cell — so
	// the track's width never changes when the current item comes or goes.
	const activeCount = progress.phase === "active" && progress.currentItem !== null && remaining > 0 ? 1 : 0
	// THE CELL COUNT IS COMPUTED BEFORE THE CELLS ARE ALLOCATED, so an
	// over-budget ledger is rejected without ever materialising thousands of
	// DOM nodes. The count is derived from the SAME published counts the
	// cells would carry; it is not a second source of truth.
	const cellCount = verified + attested + withdrawn + blocked + remaining
	if (cellCount > MAX_DISCRETE_CELLS) return null
	const cells: Cell[] = []
	const push = (kind: CellKind, count: number, opacity?: number) => {
		for (let index = 0; index < count; index++) {
			cells.push(opacity === undefined ? { kind, fill: CELL_FILLS[kind] } : { kind, fill: CELL_FILLS[kind], opacity })
		}
	}
	push("verified", verified)
	push("attested", attested)
	// Withdrawn is subdued, but it stays DISTINGUISHABLE from a successful
	// settlement (it is never green or blue).
	push("withdrawn", withdrawn, 0.55)
	push("blocked", blocked)
	// The ordinary outstanding scope is a MUTED NEUTRAL.
	push("outstanding", remaining - activeCount, 0.4)
	push("active", activeCount)
	return cells
}

/** One band of the AGGREGATE rendering, used for ledgers too large to draw. */
interface Segment {
	readonly key: string
	readonly count: number
	readonly fill: string
	readonly opacity?: number
}

/**
 * The AGGREGATE bands — the graceful degradation for a large ledger.
 *
 * The same authoritative counts, laid out as proportional bands instead of
 * discrete cells.
 */
function segmentsOf(progress: TwlProgress): readonly Segment[] {
	const { obligations } = progress
	const total = countValue(obligations.total)
	const verified = countValue(obligations.verified)
	const attested = countValue(obligations.attested)
	const withdrawn = countValue(obligations.withdrawn)
	const blocked = countValue(obligations.blocked)
	const outstanding = countValue(obligations.outstanding)
	if (total === null || total <= 0) return []
	if (verified === null || attested === null || withdrawn === null || blocked === null || outstanding === null) {
		return []
	}
	const remaining = Math.max(0, outstanding - blocked)
	const activeCount = progress.phase === "active" && progress.currentItem !== null && remaining > 0 ? 1 : 0
	const segments: Segment[] = [
		{ key: "verified", count: verified, fill: CELL_FILLS.verified },
		{ key: "attested", count: attested, fill: CELL_FILLS.attested },
		{ key: "withdrawn", count: withdrawn, fill: CELL_FILLS.withdrawn, opacity: 0.55 },
		{ key: "active", count: activeCount, fill: CELL_FILLS.active },
		{ key: "outstanding", count: remaining - activeCount, fill: CELL_FILLS.outstanding, opacity: 0.4 },
		{ key: "blocked", count: blocked, fill: CELL_FILLS.blocked },
	]
	return segments.filter((segment) => segment.count > 0)
}

/**
 * The textual state description.
 *
 * Built from the projection's OWN fields — the counts are already decided
 * by the host, so this only phrases them. An unavailable measurement is
 * phrased as unavailable, never as a zero.
 */
function settlementLabel(progress: TwlProgress): string {
	const { obligations } = progress
	const settled = countValue(obligations.settled)
	const total = countValue(obligations.total)
	const outstanding = countValue(obligations.outstanding)
	// A settlement is only DESCRIBED as a settlement when the host authorized
	// one. Inconsistent counts (an over-full settlement, a non-conserving
	// ledger) are never phrased as a valid settlement — the anomaly list
	// reports them, and the text says the measurement is unavailable.
	const authorized = progress.authority === "available" && progress.settlement.status === "known"
	const parts = [
		!authorized || settled === null || total === null
			? "obligation settlement unavailable"
			: `${settled} of ${total} obligations settled`,
		outstanding === null ? "outstanding unavailable" : `${outstanding} outstanding`,
	]
	const blocked = countValue(obligations.blocked)
	if (blocked !== null && blocked > 0) {
		parts.push(`${blocked} blocked`)
	}
	const withdrawn = countValue(obligations.withdrawn)
	if (withdrawn !== null && withdrawn > 0) {
		parts.push(`${withdrawn} withdrawn`)
	}
	return parts.join(", ")
}

/**
 * The QUANTUM description — SCHEDULING accounting, reported independently
 * of the engineering settlement. A charged round never moves the settlement.
 */
function quantumLabel(progress: TwlProgress): string {
	const used = countValue(progress.quantum.roundsUsed)
	const limit = countValue(progress.quantum.roundLimit)
	if (used === null || limit === null) {
		return "rounds unavailable"
	}
	return `round ${used} of ${limit}`
}

/**
 * The COMPACT quantum indicator of the row: `Q used/limit`.
 *
 * It is the same measurement the detailed label phrases, in the compact form
 * the approved layout requires. An unavailable measurement is shown as `Q —`,
 * never as a fabricated zero.
 */
function quantumCompact(progress: TwlProgress): string {
	const used = countValue(progress.quantum.roundsUsed)
	const limit = countValue(progress.quantum.roundLimit)
	if (used === null || limit === null) {
		return "Q —"
	}
	return `Q ${used}/${limit}`
}

/**
 * The COMPACT identifier of the current item.
 *
 * The host publishes the current item as a TITLE. The row shows a COMPACT
 * form of that very title, derived from the published string alone — no
 * identity is invented, no index is assigned, and no per-item state is
 * maintained. The FULL title stays in the tooltip.
 */
function compactItemLabel(title: string): string {
	const trimmed = title.trim()
	if (trimmed.length === 0) return ""
	const segments = trimmed.split("/")
	const last = segments[segments.length - 1]?.trim() ?? trimmed
	if (last.length === 0) return trimmed
	return last.length > 16 ? `${last.slice(0, 15)}…` : last
}

/**
 * The QUANTUM utilization ratio — the SCHEDULING budget consumed.
 *
 * `null` when the measurement is unavailable: an unknown ratio never draws
 * a determinate fill.
 *
 * INVALID QUANTUM ACCOUNTING IS NEVER CLAMPED INTO A VALID METER. A used
 * count below zero, or one that EXCEEDS the published limit, is an
 * accounting defect, not a ratio: clamping it into `[0, 1]` would draw a
 * miniature meter that reads as a legitimate budget measurement. Such a
 * projection gets NO determinate fill — the same honest treatment as an
 * unavailable measurement.
 */
function quantumUtilization(progress: TwlProgress): number | null {
	const used = countValue(progress.quantum.roundsUsed)
	const limit = countValue(progress.quantum.roundLimit)
	if (used === null || limit === null || limit <= 0) return null
	if (used < 0 || used > limit) return null
	return used / limit
}

/**
 * The DISPOSITION description — the ledger's own lifecycle phase.
 *
 * The ORDINARY running phase is NOT described: "active" is the absence of a
 * disposition, so printing it would be redundant text on a compact row. The
 * SUSPENDED and TERMINAL dispositions are returned, because they are
 * exceptional states a reader must be told about.
 */
function dispositionLabel(progress: TwlProgress): string | null {
	if (progress.terminal !== null) {
		return `terminal: ${progress.terminal}`
	}
	if (progress.phase === "suspended") {
		return "suspended"
	}
	return null
}

const TaskHeaderTwlProgress = ({ progress }: TaskHeaderTwlProgressProps) => {
	if (!progress) {
		// No authoritative projection on the wire: render NOTHING rather than
		// a fabricated zero.
		return null
	}

	// THE HOST'S AUTHORIZATION. A determinate measurement is rendered ONLY when
	// the host authorized one: the authority is readable AND the settlement is
	// known. The host publishes a determinate ratio ONLY for readable,
	// conserving, non-negative accounting; anything else is an UNAVAILABLE
	// measurement, which must not render a determinate fill. The renderer may
	// NOT second-guess the host, but it MUST NOT draw a bar the host refused
	// to measure either.
	const hasMeasurement = progress.authority === "available" && progress.settlement.status === "known"
	const percent = hasMeasurement && progress.settlement.status === "known" ? progress.settlement.percent : null
	const settled = countValue(progress.obligations.settled)
	const total = countValue(progress.obligations.total)
	// THE DISCRETE CELLS. They are drawn only when the host authorized a
	// determinate measurement AND the ledger is small enough for cells to
	// mean anything; a LARGE ledger degrades to the aggregate bands.
	const cells = hasMeasurement ? cellsOf(progress) : null
	const useCells = cells !== null && cells.length <= MAX_DISCRETE_CELLS
	const segments = hasMeasurement && !useCells ? segmentsOf(progress) : []
	const label = settlementLabel(progress)
	const phaseLabel = progress.phase
	const disposition = dispositionLabel(progress)
	const quantum = quantumCompact(progress)
	const quantumUsed = quantumUtilization(progress)
	const currentItemTitle = progress.currentItem
	const currentItemCompact = currentItemTitle !== null ? compactItemLabel(currentItemTitle) : ""

	// ACCESSIBLE PROGRESS SEMANTICS. A determinate bar publishes its value
	// through `aria-valuenow`/`aria-valuemin`/`aria-valuemax`; an
	// UNAVAILABLE measurement publishes NO value claim at all (an
	// indeterminate progressbar), because claiming `0` would be a
	// fabrication.
	const progressBarProps =
		percent !== null && settled !== null && total !== null
			? {
					role: "progressbar" as const,
					"aria-label": "Task Work Ledger obligation settlement",
					"aria-valuemin": 0,
					"aria-valuemax": total,
					"aria-valuenow": settled,
					"aria-valuetext": `${label}. ${percent}% settled.`,
				}
			: {
					role: "progressbar" as const,
					"aria-label": "Task Work Ledger obligation settlement",
					"aria-valuetext": `${label}. The settlement ratio is unavailable.`,
				}

	return (
		<Tooltip>
			<TooltipContent className="max-w-xs" side="bottom">
				{/* The further detail lives in the EXISTING tooltip primitive. */}
				<div className="flex flex-col gap-0.5 text-xs" data-testid="twl-progress-details">
					<span>{label}</span>
					<span>
						verified {countValue(progress.obligations.verified) ?? "—"} · attested{" "}
						{countValue(progress.obligations.attested) ?? "—"} · withdrawn{" "}
						{countValue(progress.obligations.withdrawn) ?? "—"} · blocked{" "}
						{countValue(progress.obligations.blocked) ?? "—"} · outstanding{" "}
						{countValue(progress.obligations.outstanding) ?? "—"}
					</span>
					<span>{quantumLabel(progress)}</span>
					{disposition !== null && <span>{disposition}</span>}
					{progress.currentItem && <span>current: {progress.currentItem}</span>}
					{progress.anomalies.length > 0 && <span>accounting anomalies: {progress.anomalies.join(", ")}</span>}
				</div>
			</TooltipContent>
			{/* THE COMPACT ROW. Everything the approved design asks for lives on
			    ONE horizontal row: the settlement on the left, the segmented
			    track in the middle, and the current item plus the quantum on the
			    right. There is NO separate percentage label and NO separate
			    quantum/status line. */}
			<TooltipTrigger className="flex items-center min-w-0 w-full">
				<span
					{...progressBarProps}
					className="flex items-center gap-2 w-full min-w-0"
					data-testid="twl-progress"
					data-twl-progress-phase={phaseLabel}>
					{/* LEFT — the settled/total settlement. It occupies a FIXED
					    slot, so the track's width never depends on how many
					    digits the counts happen to have. The slot width also
					    matches the leading label group of the CONTEXT
					    UTILIZATION BAR above, so the two bars SHARE their
					    horizontal alignment. */}
					<span
						aria-hidden
						className="font-mono text-[0.7rem] opacity-80 truncate shrink-0 w-[4.75rem]"
						data-testid="twl-progress-summary">
						{percent === null ? "TWL —" : `TWL ${settled ?? "—"}/${total ?? "—"}`}
					</span>
					{/* CENTRE — the fluid-width obligation track. The TRACK is a
					    distinct theme colour from the FILLS, so an empty (unknown)
					    bar is visibly different from a zero-progress bar.

					    For an ORDINARY-SIZED ledger the track holds DISCRETE,
					    EQUAL-WIDTH CELLS — one per obligation — separated by a
					    small, consistent gap and individually rounded, so the
					    reader sees a SET of obligations rather than a smooth
					    gradient. A LARGE ledger degrades to the aggregate bands.

					    The track's width is INDEPENDENT of the current item: the
					    active classification REPLACES an ordinary outstanding
					    cell instead of adding one, so the track neither grows
					    nor shrinks when the current item appears or disappears. */}
					<span
						aria-hidden
						className="flex h-[7px] w-full flex-1 min-w-[3rem] items-stretch gap-[2px] overflow-hidden rounded-full bg-(--vscode-editorWidget-background, rgba(255,255,255,0.15))"
						data-testid="twl-progress-track"
						data-twl-progress-mode={useCells ? "cells" : "aggregate"}>
						{useCells
							? cells?.map((cell, index) => (
									<span
										className="block h-full min-w-0 flex-1 rounded-[2px]"
										data-testid="twl-progress-cell"
										data-twl-cell={cell.kind}
										data-twl-cell-index={index}
										key={`${cell.kind}-${index}`}
										style={{
											backgroundColor: cell.fill,
											opacity: cell.opacity,
										}}
									/>
								))
							: segments.map((segment) => (
									<span
										className="block h-full first:rounded-l-full last:rounded-r-full"
										data-testid={`twl-progress-segment-${segment.key}`}
										key={segment.key}
										style={{
											width: `${total === null || total <= 0 ? 0 : (segment.count / total) * 100}%`,
											minWidth: 0,
											flexShrink: 1,
											backgroundColor: segment.fill,
											opacity: segment.opacity,
										}}
									/>
								))}
					</span>
					{/* RIGHT — the exceptional disposition, when there is one. The
					    ordinary running phase is never spelled out. */}
					{disposition !== null && (
						<span
							aria-hidden
							className="font-mono text-[0.7rem] opacity-80 truncate shrink-0 max-w-[8rem]"
							data-testid="twl-progress-disposition">
							{disposition}
						</span>
					)}
					{/* RIGHT — the AUTHORITATIVE current item, shown COMPACTLY. The
					    full title stays in the tooltip. The slot has a FIXED
					    width, so the track's width is stable whether the current
					    item is present or absent. Nothing is invented when the
					    host published none. */}
					<span
						aria-hidden
						className="font-mono text-[0.7rem] opacity-80 truncate min-w-0 w-[7.5rem] max-w-[7.5rem] shrink overflow-hidden"
						data-testid="twl-progress-current"
						title={currentItemTitle ?? undefined}>
						{currentItemCompact}
					</span>
					{/* RIGHT — the compact quantum indicator, with a MINIATURE
					    utilization meter BENEATH the counter. The meter is
					    SCHEDULING accounting, reported independently of the
					    settlement, so a charged round can never look like
					    engineering progress. It is drawn ABSOLUTE and tight,
					    so the row's height does not grow. */}
					<span
						aria-hidden
						className="font-mono text-[0.7rem] opacity-80 shrink-0 flex flex-col items-end leading-none"
						data-testid="twl-progress-quantum">
						<span>{quantum}</span>
						<span
							className="mt-[1px] block h-[2px] w-[2.25rem] overflow-hidden rounded-full bg-(--vscode-editorWidget-background, rgba(255,255,255,0.15))"
							data-testid="twl-progress-quantum-meter">
							{quantumUsed !== null && (
								<span
									className="block h-full rounded-full"
									data-testid="twl-progress-quantum-meter-fill"
									style={{
										width: `${quantumUsed * 100}%`,
										backgroundColor: "var(--vscode-charts-orange)",
									}}
								/>
							)}
						</span>
					</span>
				</span>
			</TooltipTrigger>
		</Tooltip>
	)
}

export default TaskHeaderTwlProgress
