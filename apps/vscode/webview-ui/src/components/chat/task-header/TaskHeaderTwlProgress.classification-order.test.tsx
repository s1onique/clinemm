/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (TEL-05 visual
 * correction) — the CLASSIFICATION ORDERING assertion.
 *
 * WHAT IS QUALIFIED HERE. ONE canonical presentation order governs BOTH the
 * discrete cells and the aggregate bands:
 *
 *   verified → attested → active → outstanding → blocked → withdrawn
 *
 * The ACTIVE classification belongs at the SETTLEMENT FRONTIER: it is drawn
 * directly after the settled dispositions and BEFORE ordinary outstanding
 * work, never after it. A reader must be able to see, at a glance, that the
 * active obligation is the one being settled at the frontier of the ledger.
 *
 * These assertions compose the REAL host projection (`deriveTwlProgress`)
 * with the REAL renderer, so the order is qualified at the DOM seam and
 * cannot drift from what the host publishes.
 */
import { render, screen } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { describe, expect, it, vi } from "vitest"
import type { TWLProjectionJson } from "../../../../../src/sdk/task-work-ledger/elm-bridge"
import { deriveTwlProgress } from "../../../../../src/sdk/task-work-ledger/progress-projection"
import TaskHeaderTwlProgress from "./TaskHeaderTwlProgress"

vi.mock("@/components/ui/tooltip", () => ({
	Tooltip: ({ children }: PropsWithChildren) => <>{children}</>,
	TooltipContent: ({ children }: PropsWithChildren) => <div>{children}</div>,
	TooltipTrigger: ({ children }: PropsWithChildren) => <>{children}</>,
}))

/**
 * A ledger that exercises EVERY classification at once: two verified, one
 * attested, one active (the current item), ordinary outstanding scope, one
 * blocked and one withdrawn obligation.
 */
function mixedProjection(): TWLProjectionJson {
	return {
		schemaVersion: 1,
		sessionId: "session-a",
		taskId: "task-a",
		revision: 7,
		activeObjective: "deliver the report",
		verifiedCount: 2,
		attestedCount: 1,
		withdrawnCount: 1,
		decomposedCount: 0,
		// The scope CONSERVES: settled (verified + attested = 3) +
		// withdrawn (1) + outstanding (3) === total (7).
		totalCount: 7,
		roundsUsed: 1,
		roundLimit: 8,
		completionPolicy: "host_verification_only",
		outstandingCount: 3,
		blockedCount: 1,
		currentItem: "child",
		currentCheckpoint: null,
		suspended: false,
		terminal: null,
		mandatoryOutstanding: ["a", "b", "c"],
	}
}

/**
 * A LARGE ledger over the SAME classification mix. It exceeds the discrete
 * cell cap, so the renderer degrades to the AGGREGATE bands — and the bands
 * must follow the SAME canonical order as the cells.
 */
function largeMixedProjection(): TWLProjectionJson {
	const projection = mixedProjection()
	// The scope still CONSERVES: settled (3) + withdrawn (1) + outstanding
	// (46) === total (50), and the total exceeds the discrete cell cap.
	projection.outstandingCount = 46
	projection.totalCount = 50
	projection.mandatoryOutstanding = ["a", "b", "c"]
	return projection
}

/** The classification of every rendered cell, in DOM order. */
function renderedCellKinds(): string[] {
	return Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="twl-progress-cell"]`)).map(
		(cell) => cell.getAttribute("data-twl-cell") ?? "",
	)
}

/** The classification of every rendered aggregate band, in DOM order. */
function renderedBandKinds(): string[] {
	return Array.from(document.querySelectorAll<HTMLElement>(`[data-testid^="twl-progress-segment-"]`)).map((band) =>
		(band.getAttribute("data-testid") ?? "").replace("twl-progress-segment-", ""),
	)
}

describe("ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 / classification ordering", () => {
	it("orders the DISCRETE cells as verified → attested → active → outstanding → blocked → withdrawn", () => {
		const progress = deriveTwlProgress(mixedProjection())
		expect(progress.settlement.status).toBe("known")
		render(<TaskHeaderTwlProgress progress={progress} />)

		expect(screen.getByTestId("twl-progress-track").getAttribute("data-twl-progress-mode")).toBe("cells")
		expect(renderedCellKinds()).toEqual([
			"verified",
			"verified",
			"attested",
			// THE ACTIVE CELL IS AT THE SETTLEMENT FRONTIER: directly after
			// the settled dispositions and BEFORE ordinary outstanding work.
			"active",
			"outstanding",
			"blocked",
			"withdrawn",
		])
	})

	it("orders the AGGREGATE bands by the SAME canonical order", () => {
		// A LARGE ledger degrades to the aggregate bands.
		const progress = deriveTwlProgress(largeMixedProjection())
		render(<TaskHeaderTwlProgress progress={progress} />)
		expect(screen.getByTestId("twl-progress-track").getAttribute("data-twl-progress-mode")).toBe("aggregate")
		expect(renderedBandKinds()).toEqual(["verified", "attested", "active", "outstanding", "blocked", "withdrawn"])
	})

	it("never draws the ACTIVE cell AFTER ordinary outstanding work", () => {
		const progress = deriveTwlProgress(mixedProjection())
		render(<TaskHeaderTwlProgress progress={progress} />)
		const kinds = renderedCellKinds()
		const activeIndex = kinds.indexOf("active")
		const firstOutstandingIndex = kinds.indexOf("outstanding")
		expect(activeIndex).toBeGreaterThan(-1)
		expect(firstOutstandingIndex).toBeGreaterThan(-1)
		// The active cell is at the frontier: it comes FIRST among the
		// unsettled scope, never after ordinary outstanding work.
		expect(activeIndex).toBeLessThan(firstOutstandingIndex)
		// And it comes after the settled dispositions.
		expect(activeIndex).toBeGreaterThan(kinds.lastIndexOf("attested"))
	})

	it("uses the SAME canonical order when the current item is absent (no active cell)", () => {
		const projection = mixedProjection()
		projection.currentItem = null
		const progress = deriveTwlProgress(projection)
		render(<TaskHeaderTwlProgress progress={progress} />)
		const kinds = renderedCellKinds()
		expect(kinds).not.toContain("active")
		// The remaining order is unchanged.
		expect(kinds.filter((kind, index) => kinds.indexOf(kind) === index)).toEqual([
			"verified",
			"attested",
			"outstanding",
			"blocked",
			"withdrawn",
		])
	})
})
