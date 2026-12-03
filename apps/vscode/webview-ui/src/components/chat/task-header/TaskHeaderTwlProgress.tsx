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
	const segments: Segment[] = [
		{ key: "verified", label: "verified", count: verified, fill: "var(--vscode-charts-green)" },
		{ key: "attested", label: "attested", count: attested, fill: "var(--vscode-charts-blue)" },
		{ key: "withdrawn", label: "withdrawn", count: withdrawn, fill: "var(--vscode-charts-purple)" },
		{ key: "blocked", label: "blocked", count: blocked, fill: "var(--vscode-charts-red)" },
		{ key: "outstanding", label: "outstanding", count: remaining, fill: "var(--vscode-charts-orange)" },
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

/** The DISPOSITION description — the ledger's own lifecycle phase. */
function dispositionLabel(progress: TwlProgress): string {
	if (progress.terminal !== null) {
		return `terminal: ${progress.terminal}`
	}
	if (progress.phase === "suspended") {
		return "suspended"
	}
	return "active"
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
					<span>{dispositionLabel(progress)}</span>
					{progress.currentItem && <span>current: {progress.currentItem}</span>}
					{progress.anomalies.length > 0 && <span>accounting anomalies: {progress.anomalies.join(", ")}</span>}
				</div>
			</TooltipContent>
			<TooltipTrigger className="flex items-center min-w-0">
				<span
					{...progressBarProps}
					className="flex flex-col gap-1 w-full min-w-0"
					data-testid="twl-progress"
					data-twl-progress-phase={phaseLabel}>
					<div className="flex items-center justify-between gap-2 min-w-0">
						<span
							aria-hidden
							className="font-mono text-[0.7rem] opacity-80 truncate"
							data-testid="twl-progress-summary">
							{percent === null ? "TWL —" : `TWL ${settled ?? "—"}/${total ?? "—"}`}
						</span>
						<span aria-hidden className="font-mono text-[0.7rem] opacity-80" data-testid="twl-progress-percent">
							{percent === null ? "—" : `${percent}%`}
						</span>
					</div>
					{/* The AGGREGATE stacked bar. The TRACK is a distinct theme
					    colour from the FILLS, so an empty (unknown) bar is
				    visibly different from a zero-progress bar. */}
					<span
						aria-hidden
						className="flex h-1 w-full overflow-hidden rounded-full bg-(--vscode-editorWidget-background, rgba(255,255,255,0.15))"
						data-testid="twl-progress-track">
						{segments.map((segment) => (
							<span
								className="block h-full first:rounded-l-full last:rounded-r-full"
								data-testid={`twl-progress-segment-${segment.key}`}
								key={segment.key}
								style={{
									width: `${total === null || total <= 0 ? 0 : (segment.count / total) * 100}%`,
									backgroundColor: segment.fill,
								}}
							/>
						))}
					</span>
					{/* The QUANTUM is reported independently of the settlement,
					    so a charged round can never look like engineering
					    progress. */}
					<span aria-hidden className="font-mono text-[0.7rem] opacity-70" data-testid="twl-progress-quantum">
						{quantumLabel(progress)} · {dispositionLabel(progress)}
					</span>
				</span>
			</TooltipTrigger>
		</Tooltip>
	)
}

export default TaskHeaderTwlProgress
