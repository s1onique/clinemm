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
 * THE BAR IS AGGREGATE. The mockup's per-item track is reproduced as ONE
 * stacked bar over the whole obligation set: a verified segment, an
 * attested segment, a withdrawn segment, a blocked segment and the
 * remaining outstanding scope. No per-item infrastructure is introduced.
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

/** One segment of the aggregate stacked bar. */
interface Segment {
	readonly key: string
	readonly label: string
	readonly count: number
	/** The theme colour of the segment's fill. */
	readonly fill: string
	/** Optional reduced opacity — a subdued fill that stays DISTINCT. */
	readonly opacity?: number
}

/**
 * The stacked segments of the aggregate bar.
 *
 * Every segment is derived from the HOST'S OWN counts. When any count the
 * bar needs is unavailable, there are NO segments: an unknown measurement
 * must never render a determinate fill.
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
	// THE ACTIVE CLASSIFICATION. It is available ONLY when the host published
	// an authoritative current item while the ledger is still running; it
	// then accounts for exactly ONE obligation. Everything else in the
	// outstanding scope is ordinary outstanding work (muted grey). No
	// per-item infrastructure is introduced — the classification is read from
	// the projection the host already publishes.
	const activeCount = progress.phase === "active" && progress.currentItem !== null && remaining > 0 ? 1 : 0
	const segments: Segment[] = [
		{ key: "verified", label: "verified", count: verified, fill: "var(--vscode-charts-green)" },
		{ key: "attested", label: "attested", count: attested, fill: "var(--vscode-charts-blue)" },
		// Withdrawn is subdued, but it stays DISTINGUISHABLE from a successful
		// settlement (it is never green or blue).
		{ key: "withdrawn", label: "withdrawn", count: withdrawn, fill: "var(--vscode-charts-yellow)", opacity: 0.55 },
		{ key: "active", label: "active", count: activeCount, fill: "var(--vscode-charts-purple)" },
		{
			key: "outstanding",
			label: "outstanding",
			count: remaining - activeCount,
			fill: "var(--vscode-descriptionForeground)",
			opacity: 0.65,
		},
		{ key: "blocked", label: "blocked", count: blocked, fill: "var(--vscode-charts-red)" },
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
	const segments = hasMeasurement ? segmentsOf(progress) : []
	const label = settlementLabel(progress)
	const phaseLabel = progress.phase
	const disposition = dispositionLabel(progress)
	const quantum = quantumCompact(progress)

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
					{/* LEFT — the settled/total settlement. */}
					<span
						aria-hidden
						className="font-mono text-[0.7rem] opacity-80 truncate shrink-0"
						data-testid="twl-progress-summary">
						{percent === null ? "TWL —" : `TWL ${settled ?? "—"}/${total ?? "—"}`}
					</span>
					{/* CENTRE — the fluid-width segmented track. The TRACK is a
					    distinct theme colour from the FILLS, so an empty (unknown)
					    bar is visibly different from a zero-progress bar. The small
					    gaps between the segments are part of the approved design;
					    the segments FLEX-SHRINK so the gaps never push the fill
					    past the track. */}
					<span
						aria-hidden
						className="flex h-[7px] w-full flex-1 min-w-0 gap-[2px] overflow-hidden rounded-full bg-(--vscode-editorWidget-background, rgba(255,255,255,0.15))"
						data-testid="twl-progress-track">
						{segments.map((segment) => (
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
					{/* RIGHT — the AUTHORITATIVE current item. Nothing is invented
					    when the host published none. */}
					<span
						aria-hidden
						className="font-mono text-[0.7rem] opacity-80 truncate min-w-0 max-w-[10rem]"
						data-testid="twl-progress-current">
						{progress.currentItem ?? ""}
					</span>
					{/* RIGHT — the compact quantum indicator. It is reported
					    independently of the settlement, so a charged round can never
					    look like engineering progress. */}
					<span aria-hidden className="font-mono text-[0.7rem] opacity-80 shrink-0" data-testid="twl-progress-quantum">
						{quantum}
					</span>
				</span>
			</TooltipTrigger>
		</Tooltip>
	)
}

export default TaskHeaderTwlProgress
