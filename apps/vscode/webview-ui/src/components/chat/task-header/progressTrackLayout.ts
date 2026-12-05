/**
 * SHARED LAYOUT GEOMETRY for the task-header progress tracks.
 *
 * The CONTEXT UTILIZATION BAR and the TASK WORK LEDGER bar are two separate
 * renderers, but they are STACKED in the same header column and are read as
 * one instrument. Their tracks therefore share ONE horizontal geometry: a
 * LEADING slot, a flexible TRACK slot and a TRAILING slot.
 *
 * Both renderers take these class names from here, so the two tracks begin
 * and end on the same edges BY CONSTRUCTION — not by one of them guessing the
 * width of the other's label, and not by unrelated fixed-width labels.
 *
 * The slot widths are declared once as CSS custom properties
 * (`--cline-track-lead` / `--cline-track-trail`, see `src/index.css`). Both
 * slots have the SAME basis and the SAME shrink behaviour in both rows, so a
 * narrow sidebar squeezes the two rows by the same amount and the two tracks
 * stay aligned at every width.
 */

/** The row shell both progress bars are laid out with. */
export const PROGRESS_TRACK_ROW_CLASS = "flex items-center gap-x-1.5 w-full min-w-0"

/**
 * The LEADING slot: the row's own summary. It has a shared basis and it
 * never forces the row wider than its container.
 */
export const PROGRESS_TRACK_LEAD_CLASS = "min-w-0 shrink grow-0 basis-[var(--cline-track-lead)] flex items-center gap-1.5"

/**
 * The TRAILING slot: the row's own right-hand readouts. It shares the same
 * basis discipline as the leading slot.
 */
export const PROGRESS_TRACK_TRAIL_CLASS =
	"min-w-0 shrink grow-0 basis-[var(--cline-track-trail)] flex items-center justify-end gap-1"

/**
 * THE QUANTUM METER GEOMETRY.
 *
 * The miniature quantum meter is a FIXED-WIDTH strip. Its DISCRETE round ticks
 * must therefore FIT inside that strip at EVERY allocation the renderer is
 * allowed to make — a tick that overflows is silently CLIPPED by the strip's
 * `overflow-hidden`, and a clipped tick is a misread measurement.
 *
 * The strip is `2.25rem` wide (36px at the default 16px root font size). The
 * ticks are 3px wide and are separated by 1px gaps, and a flexbox gap consumes
 * space INDEPENDENTLY of the items it separates. The RIGID width of N ticks is
 * therefore `3N + (N - 1)` pixels — 47px for the 12-tick allocation cap, which
 * does NOT fit a 36px strip.
 *
 * The ticks are consequently FLEXIBLE: they carry `flex-1`, `min-w-0` and
 * `shrink`, so the row SHRINKS them to whatever the strip can hold instead of
 * letting the strip clip them. `quantumTicksFit` states the same fact in
 * arithmetic form: the only IRREDUCIBLE cost of N ticks is the N-1 gaps
 * between them, and the strip can hold that for every allocation the renderer
 * permits.
 */
export const QUANTUM_METER_WIDTH_PX = 36
export const QUANTUM_TICK_WIDTH_PX = 3
export const QUANTUM_TICK_GAP_PX = 1

/**
 * The MAXIMUM number of ROUND TICKS the miniature meter may allocate.
 *
 * Beyond this bound the meter falls back to the CONTINUOUS fill, which stays
 * readable at any size.
 */
export const MAX_QUANTUM_TICKS = 12

/**
 * The quantum meter strip. It fills LEFT TO RIGHT: the consumed rounds are at
 * the leading (left) edge and the remaining ones follow, in both the discrete
 * and the continuous rendering. A right-aligned meter would read the
 * remaining budget backwards.
 */
export const QUANTUM_METER_CLASS =
	"mt-[1px] flex h-[4px] w-[2.25rem] items-center justify-start gap-[1px] overflow-hidden rounded-full bg-(--cline-neutral-track)"

/**
 * One discrete round tick. It is FLEXIBLE (`flex-1`, `min-w-0`, `shrink`) and
 * never `shrink-0`, so a full allocation is squeezed to fit rather than
 * clipped.
 */
export const QUANTUM_TICK_CLASS = "block h-[3px] w-[3px] max-w-[3px] min-w-0 flex-1 shrink rounded-full"

/**
 * The RIGID width N rigid ticks would need: the ticks themselves plus the
 * gaps between them.
 */
export function quantumTicksRequiredWidthPx(limit: number): number {
	if (limit <= 0) return 0
	return limit * QUANTUM_TICK_WIDTH_PX + (limit - 1) * QUANTUM_TICK_GAP_PX
}

/**
 * Whether N ticks FIT the meter strip.
 *
 * The ticks are flexible, so their own width is reducible; the ONLY
 * irreducible cost is the gaps. A tick allocation fits when its gaps fit.
 */
export function quantumTicksFit(limit: number): boolean {
	if (limit <= 0) return true
	return (limit - 1) * QUANTUM_TICK_GAP_PX <= QUANTUM_METER_WIDTH_PX
}

/**
 * THE NEUTRAL UNFILLED-TRACK COLOUR.
 *
 * This is the colour the CONTEXT UTILIZATION BAR paints its UNFILLED track
 * with (`--cline-neutral-track`, declared once in `src/index.css` as the
 * editor foreground at low alpha — the very neutral the bar's empty portion
 * uses). Ordinary OUTSTANDING obligations borrow it, so "not yet settled"
 * reads as "not yet filled" in both bars.
 *
 * It is deliberately NOT `--vscode-descriptionForeground`: that is a TEXT
 * colour, and a text colour is not a neutral-colour authority for a filled
 * region.
 */
export const NEUTRAL_UNFILLED_TRACK_FILL = "var(--cline-neutral-track)"
