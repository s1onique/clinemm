/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W2) — the UNAVAILABLE
 * MEASUREMENT composition regression.
 *
 * WHAT IS QUALIFIED HERE. The CORRECTION-01 review found that the renderer
 * generated its stacked segments from the raw counts WITHOUT asking whether
 * the host had authorized a determinate measurement. The host refused the
 * measurement (an unavailable settlement, an unavailable authority), yet the
 * renderer could still draw a fully filled track — a determinate bar over
 * accounting the host had already rejected.
 *
 * The earlier R-05 test could not see this: its malformed fixture ALSO had an
 * unavailable VERIFIED count, which independently emptied the segment list, so
 * the segment gate passed for the wrong reason.
 *
 * These tests compose the REAL production projection
 * (`deriveTwlProgress`, the host's own function) with the REAL renderer
 * (`TaskHeaderTwlProgress`) over the exact malformed inputs the review
 * reproduced, and pin the honest outcome: NO segment, NO percentage, NO
 * value claim, and NO text describing inconsistent counts as a valid
 * settlement.
 */
import { render, screen } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { describe, expect, it, vi } from "vitest"
import type { TWLProjectionJson } from "../../../../../src/sdk/task-work-ledger/elm-bridge"
// The HOST's own production projection — the same function the extension
// publishes the wire value with. It is imported by path so the test composes
// the real producer with the real renderer.
import { deriveTwlProgress } from "../../../../../src/sdk/task-work-ledger/progress-projection"
import TaskHeaderTwlProgress from "./TaskHeaderTwlProgress"

vi.mock("@/components/ui/tooltip", () => ({
	Tooltip: ({ children }: PropsWithChildren) => <>{children}</>,
	TooltipContent: ({ children }: PropsWithChildren) => <div>{children}</div>,
	TooltipTrigger: ({ children }: PropsWithChildren) => <>{children}</>,
}))

/** A well-formed kernel projection, used as the base of every counterexample. */
function baseProjection(overrides: Partial<TWLProjectionJson> = {}): TWLProjectionJson {
	return {
		schemaVersion: 1,
		sessionId: "session-a",
		taskId: "task-a",
		revision: 7,
		activeObjective: "deliver the report",
		verifiedCount: 1,
		attestedCount: 1,
		withdrawnCount: 0,
		decomposedCount: 0,
		totalCount: 4,
		roundsUsed: 1,
		roundLimit: 8,
		completionPolicy: "host_verification_only",
		outstandingCount: 2,
		blockedCount: 0,
		currentItem: "child",
		currentCheckpoint: null,
		suspended: false,
		terminal: null,
		mandatoryOutstanding: ["a", "b"],
		...overrides,
	}
}

/**
 * The host refuses the measurement, so the renderer must draw NOTHING
 * determinate over it.
 */
function expectNoDeterminateFill() {
	// NO segment is rendered at all — the track stays empty.
	expect(screen.getByTestId("twl-progress-track").children.length).toBe(0)
	expect(screen.queryByTestId("twl-progress-segment-verified")).toBeNull()
	expect(screen.queryByTestId("twl-progress-segment-outstanding")).toBeNull()
	// NO percentage is claimed: the compact row has no percentage label.
	expect(screen.queryByTestId("twl-progress-percent")).toBeNull()
	expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL —")
	// NO `aria-valuenow` value claim is published.
	const bar = screen.getByTestId("twl-progress")
	expect(bar.getAttribute("aria-valuenow")).toBeNull()
	expect(bar.getAttribute("aria-valuetext")).toContain("unavailable")
	// And the text does NOT describe the inconsistent counts as a settlement.
	expect(screen.getByTestId("twl-progress-details").textContent).not.toMatch(/\d+ of \d+ obligations settled/)
}

describe("ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 / unavailable measurement composition", () => {
	it("R-12: an OVER-FULL settlement produces NO determinate fill (never a 150% bar)", () => {
		// 3 verified against a total of 2: the host refuses the measurement...
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 3, attestedCount: 0, withdrawnCount: 0, outstandingCount: 0, totalCount: 2 }),
		)
		expect(progress.settlement.status).toBe("unavailable")
		// ...so the renderer must not draw a determinate bar over it.
		render(<TaskHeaderTwlProgress progress={progress} />)
		expectNoDeterminateFill()
	})

	it("R-12: a NON-CONSERVING ledger produces NO determinate fill", () => {
		const progress = deriveTwlProgress(
			baseProjection({ verifiedCount: 1, attestedCount: 1, withdrawnCount: 0, outstandingCount: 1, totalCount: 4 }),
		)
		expect(progress.settlement.status).toBe("unavailable")
		render(<TaskHeaderTwlProgress progress={progress} />)
		expectNoDeterminateFill()
	})

	it("R-12: a BLOCKED count that exceeds the outstanding count produces NO determinate fill", () => {
		const progress = deriveTwlProgress(
			baseProjection({
				verifiedCount: 1,
				attestedCount: 1,
				withdrawnCount: 0,
				outstandingCount: 1,
				blockedCount: 2,
				totalCount: 4,
			}),
		)
		expect(progress.settlement.status).toBe("unavailable")
		render(<TaskHeaderTwlProgress progress={progress} />)
		expectNoDeterminateFill()
	})

	it("R-12: an UNAVAILABLE AUTHORITY produces NO determinate fill, even with readable counts", () => {
		// A missing revision makes the committed model unreadable: the
		// authority is unavailable, so there is nothing to measure.
		const projection = baseProjection()
		delete (projection as Partial<TWLProjectionJson>).revision
		const progress = deriveTwlProgress(projection)
		expect(progress.authority).toBe("unavailable")
		expect(progress.settlement.status).toBe("unavailable")
		render(<TaskHeaderTwlProgress progress={progress} />)
		expectNoDeterminateFill()
	})

	it("R-12: the HONEST case still renders a determinate bar (the gate is not over-broad)", () => {
		const progress = deriveTwlProgress(baseProjection())
		expect(progress.settlement.status).toBe("known")
		render(<TaskHeaderTwlProgress progress={progress} />)
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 2/4")
		// The honest case renders the DISCRETE cells: one cell per
		// obligation (1 verified + 1 attested + 2 outstanding = 4 cells).
		const cells = Array.from(document.querySelectorAll(`[data-testid="twl-progress-cell"]`))
		expect(cells).toHaveLength(4)
		expect(document.querySelectorAll(`[data-twl-cell="verified"]`)).toHaveLength(1)
		expect(document.querySelectorAll(`[data-twl-cell="attested"]`)).toHaveLength(1)
	})
})
