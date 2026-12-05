/**
 * ACT-CLINEMM-TEL-05 (P1 correction) — the QUANTUM TICK GEOMETRY.
 *
 * THE DEFECT THIS PINS. The miniature quantum meter is a FIXED-WIDTH strip
 * (`2.25rem` = 36px at the default root font size) that clips its overflow
 * (`overflow-hidden`). The discrete round ticks used to be NON-SHRINKING 3px
 * items separated by 1px gaps, and the allocation cap was 12 ticks:
 *
 *   required width of N rigid ticks = 3N + (N - 1) pixels
 *
 *   N =  8 → 31px  (fits)
 *   N =  9 → 35px  (fits)
 *   N = 10 → 39px  (DOES NOT FIT)
 *   N = 12 → 47px  (DOES NOT FIT)
 *
 * A flexbox gap consumes space INDEPENDENTLY of the items it separates, so at
 * the 12-tick cap the strip silently CLIPPED the tail of the row — and
 * because the strip was right-aligned (`justify-end`), the clipping happened
 * at the LEADING edge, where the CONSUMED rounds are drawn. A clipped meter
 * is a misread measurement.
 *
 * THE CORRECTION. The ticks are FLEXIBLE (`flex-1`, `min-w-0`, `shrink`), so
 * the row squeezes them to fit instead of letting the strip clip them, and the
 * strip fills LEFT TO RIGHT (`justify-start`) in both the discrete and the
 * continuous rendering.
 */
import type { TwlMeasurement, TwlProgress } from "@shared/twl-progress"
import { render, screen } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { describe, expect, it, vi } from "vitest"
import { MAX_QUANTUM_TICKS, QUANTUM_METER_WIDTH_PX, quantumTicksFit, quantumTicksRequiredWidthPx } from "./progressTrackLayout"
import TaskHeaderTwlProgress from "./TaskHeaderTwlProgress"

vi.mock("@/components/ui/tooltip", () => ({
	Tooltip: ({ children }: PropsWithChildren) => <>{children}</>,
	TooltipContent: ({ children }: PropsWithChildren) => <div>{children}</div>,
	TooltipTrigger: ({ children }: PropsWithChildren) => <>{children}</>,
}))

const known = (value: number): TwlMeasurement => ({ status: "known", value })

/** A well-formed projection with the given quantum accounting. */
function progress(roundsUsed: number, roundLimit: number): TwlProgress {
	return {
		sessionId: "session-a",
		taskId: "task-a",
		revision: 7,
		schemaVersion: 1,
		authority: "available",
		phase: "active",
		obligations: {
			total: known(4),
			settled: known(2),
			verified: known(1),
			attested: known(1),
			withdrawn: known(0),
			outstanding: known(2),
			blocked: known(0),
			decomposed: known(0),
		},
		settlement: { status: "known", ratio: 0.5, percent: 50 },
		quantum: { roundsUsed: known(roundsUsed), roundLimit: known(roundLimit), roundsRemaining: roundLimit - roundsUsed },
		currentItem: "child",
		currentCheckpoint: null,
		terminal: null,
		mandatoryOutstanding: ["a", "b"],
		anomalies: [],
	}
}

/** Every rendered discrete round tick, in DOM order. */
function ticks(): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="twl-progress-quantum-tick"]`))
}

describe("ACT-CLINEMM-TEL-05 / quantum tick geometry", () => {
	it("states the arithmetic that makes rigid ticks unfit for the strip", () => {
		// The RIGID width of the tick allocations the renderer permits.
		expect(quantumTicksRequiredWidthPx(8)).toBe(31)
		expect(quantumTicksRequiredWidthPx(9)).toBe(35)
		expect(quantumTicksRequiredWidthPx(10)).toBe(39)
		expect(quantumTicksRequiredWidthPx(12)).toBe(47)
		// The strip is 36px wide, so the 10- and 12-tick allocations do NOT
		// fit at a rigid 3px per tick. This is the defect.
		expect(quantumTicksRequiredWidthPx(10)).toBeGreaterThan(QUANTUM_METER_WIDTH_PX)
		expect(quantumTicksRequiredWidthPx(MAX_QUANTUM_TICKS)).toBeGreaterThan(QUANTUM_METER_WIDTH_PX)
		// The FLEXIBLE allocation fits at EVERY permitted limit: the only
		// irreducible cost is the gaps between the ticks.
		for (let limit = 1; limit <= MAX_QUANTUM_TICKS; limit++) {
			expect(quantumTicksFit(limit)).toBe(true)
		}
	})

	it("draws FLEXIBLE ticks that are never clipped by the strip", () => {
		render(<TaskHeaderTwlProgress progress={progress(4, 12)} />)
		const rendered = ticks()
		expect(rendered).toHaveLength(12)
		for (const tick of rendered) {
			// The tick is FLEXIBLE: it may shrink, and it may be squeezed to
			// zero rather than forcing the strip to overflow.
			expect(tick.className).toContain("flex-1")
			expect(tick.className).toContain("min-w-0")
			expect(tick.className).toContain("shrink")
			// It is NOT non-shrinking — that was the defect.
			expect(tick.className).not.toContain("shrink-0")
		}
	})

	it("fills the meter LEFT TO RIGHT, so the consumed rounds are at the leading edge", () => {
		render(<TaskHeaderTwlProgress progress={progress(4, 12)} />)
		const meter = screen.getByTestId("twl-progress-quantum-meter")
		expect(meter.className).toContain("justify-start")
		expect(meter.className).not.toContain("justify-end")
		// The CONSUMED rounds are the leading ones.
		const rendered = ticks()
		expect(rendered.filter((tick) => tick.getAttribute("data-twl-quantum-tick") === "used")).toHaveLength(4)
		expect(rendered[0].getAttribute("data-twl-quantum-tick")).toBe("used")
		expect(rendered[rendered.length - 1].getAttribute("data-twl-quantum-tick")).toBe("remaining")
	})

	it("keeps the LEFT TO RIGHT fill direction in the CONTINUOUS fallback", () => {
		// A limit ABOVE the discrete cap falls back to the continuous fill.
		render(<TaskHeaderTwlProgress progress={progress(25, 100)} />)
		const meter = screen.getByTestId("twl-progress-quantum-meter")
		expect(meter.className).toContain("justify-start")
		expect(meter.className).not.toContain("justify-end")
		const fill = screen.getByTestId("twl-progress-quantum-meter-fill")
		expect(fill.style.width).toBe("25%")
	})
})
