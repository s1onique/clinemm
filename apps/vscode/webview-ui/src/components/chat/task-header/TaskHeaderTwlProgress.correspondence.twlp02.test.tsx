/**
 * ACT-CLINEMM-TWLP-02 (W1/W2/W3) — PROGRESS PROJECTION CORRESPONDENCE.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. The `TWLProjectionJson` values below were
 * emitted by the REAL compiled Elm kernel through the REAL production
 * coordinator/publication seam (`openTaskWorkLedgerBinding` +
 * `taskWorkLedgerProgressForSession`) for a synthetic 3-obligation ledger.
 * They are NOT a live screenshot reproduction.
 *
 * WHAT IS EXERCISED HERE. The REAL production projection and renderer:
 *
 *   deriveTwlProgress(projection)        [host — progress-projection.ts]
 *     -> TaskHeaderTwlProgress           [webview — the real component]
 *
 * THE BOUNDED INVARIANT. For one committed revision with a meaningful
 * projection: the textual numerator/denominator are S/N, and the discrete
 * graphical track must express the SAME domain — exactly N segments, S of
 * them settled — with no phantom extra obligation.
 *
 * THE DEFECT THIS PINS. The kernel counts a settled obligation whose
 * qualification applicability was withdrawn in BOTH `verified` and
 * `outstanding` (`Domain.effectivelyOutstanding`). The renderer used to build
 * `verified + attested + withdrawn + outstanding` cells, so the overlapping
 * obligation was drawn TWICE — once settled and once outstanding — producing
 * N+1 segments while the label still read S/N.
 */
import type { TwlProgress } from "@shared/twl-progress"
import { render, screen } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { describe, expect, it, vi } from "vitest"
import { deriveTwlProgress } from "../../../../../src/sdk/task-work-ledger/progress-projection"
import TaskHeaderTwlProgress from "./TaskHeaderTwlProgress"

vi.mock("@/components/ui/tooltip", () => ({
	Tooltip: ({ children }: PropsWithChildren) => <>{children}</>,
	TooltipContent: ({ children }: PropsWithChildren) => <div>{children}</div>,
	TooltipTrigger: ({ children }: PropsWithChildren) => <>{children}</>,
}))

/** The production projection shape (`TWLProjectionJson`). */
interface Projection {
	schemaVersion: number
	sessionId: string
	taskId: string
	revision: number
	activeObjective: string
	verifiedCount: number | null
	attestedCount: number | null
	withdrawnCount: number | null
	decomposedCount: number | null
	totalCount: number | null
	roundsUsed: number
	roundLimit: number
	completionPolicy: string
	outstandingCount: number | null
	blockedCount: number | null
	currentItem: string | null
	currentCheckpoint: string | null
	suspended: boolean
	terminal: string | null
	mandatoryOutstanding: string[]
}

/** A real kernel-emitted projection shape; overrides express ledger states. */
function projection(overrides: Partial<Projection> = {}): Projection {
	return {
		schemaVersion: 3,
		sessionId: "session-a",
		taskId: "task-a",
		revision: 7,
		activeObjective: "deliver the report",
		verifiedCount: 0,
		attestedCount: 0,
		withdrawnCount: 0,
		decomposedCount: 0,
		totalCount: 3,
		roundsUsed: 0,
		roundLimit: 8,
		completionPolicy: "host_verification_only",
		outstandingCount: 3,
		blockedCount: 0,
		currentItem: null,
		currentCheckpoint: null,
		suspended: false,
		terminal: null,
		mandatoryOutstanding: [],
		...overrides,
	}
}

/**
 * CASE A — the captured revision-126 semantic shape, emitted by the real
 * kernel: root in_progress, one awaiting_verification, one verified, three
 * total, no withdrawals/omissions, outstanding = 2.
 */
const CASE_A = projection({
	revision: 7,
	verifiedCount: 1,
	totalCount: 3,
	outstandingCount: 2,
	mandatoryOutstanding: ["root", "extension-typecheck"],
})

/**
 * CASE B — the same three obligations after the verified obligation's
 * qualification applicability was withdrawn: the kernel counts it in BOTH
 * `verified` and `outstanding`, so outstanding = 3 while total = 3.
 */
const CASE_B = projection({
	revision: 8,
	verifiedCount: 1,
	totalCount: 3,
	outstandingCount: 3,
	mandatoryOutstanding: ["root", "extension-typecheck", "repository-hygiene"],
})

function published(p: Projection): TwlProgress {
	// The REAL host projection, from REAL kernel-shaped output.
	return deriveTwlProgress(p as never)
}

function allCells(): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="twl-progress-cell"]`))
}

function cellsOfKind(kind: string): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="twl-progress-cell"][data-twl-cell="${kind}"]`))
}

function settledCells(): HTMLElement[] {
	return allCells().filter((cell) => ["verified", "attested"].includes(cell.getAttribute("data-twl-cell") ?? ""))
}

/** Assert label, accessible value and the discrete segment domain agree. */
function expectCorrespondence(p: Projection, settled: number, total: number): void {
	render(<TaskHeaderTwlProgress progress={published(p)} />)
	expect(screen.getByTestId("twl-progress-summary").textContent).toBe(`TWL ${settled}/${total}`)
	const bar = screen.getByTestId("twl-progress")
	expect(bar.getAttribute("aria-valuenow")).toBe(String(settled))
	expect(bar.getAttribute("aria-valuemax")).toBe(String(total))
	expect(allCells()).toHaveLength(total)
	expect(settledCells()).toHaveLength(settled)
}

describe("ACT-CLINEMM-TWLP-02 / progress projection correspondence", () => {
	it("CASE A (captured 1 settled / 3 eligible): label and graphic agree on one-third with 3 segments", () => {
		expectCorrespondence(CASE_A, 1, 3)
	})

	it("CASE B (overlap after applicability withdrawal): the graphic still expresses exactly 3 obligations — no phantom fourth segment", () => {
		const progress = published(CASE_B)
		expect(progress.settlement.status).toBe("known")
		// The kernel's scope count is preserved in the descriptive text — the
		// correction changes the GRAPHIC domain, not the kernel's accounting.
		render(<TaskHeaderTwlProgress progress={progress} />)
		expect(screen.getByTestId("twl-progress-details").textContent).toContain("1 of 3 obligations settled, 3 outstanding")
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 1/3")
		const bar = screen.getByTestId("twl-progress")
		expect(bar.getAttribute("aria-valuenow")).toBe("1")
		expect(bar.getAttribute("aria-valuemax")).toBe("3")
		// THE INVARIANT: the discrete track expresses the SAME domain N=3,
		// with S=1 settled. The overlapping (settled-and-outstanding)
		// obligation is drawn ONCE, never as a phantom fourth cell.
		expect(allCells()).toHaveLength(3)
		expect(settledCells()).toHaveLength(1)
	})

	it("W3 1 settled / 3 eligible (no overlap): one-third, 3 segments", () => {
		expectCorrespondence(projection({ totalCount: 3, verifiedCount: 1, outstandingCount: 2 }), 1, 3)
	})

	it("W3 1 settled / 4 eligible: one-quarter, 4 segments", () => {
		expectCorrespondence(projection({ totalCount: 4, verifiedCount: 1, outstandingCount: 3 }), 1, 4)
	})

	it("W3 1 settled / 4 eligible WITH overlap: still 4 segments", () => {
		expectCorrespondence(projection({ totalCount: 4, verifiedCount: 1, outstandingCount: 4 }), 1, 4)
	})

	it("W3 0/N: correct zero indication, N segments", () => {
		expectCorrespondence(projection({ totalCount: 3, verifiedCount: 0, outstandingCount: 3 }), 0, 3)
	})

	it("W3 N/N: correct full indication, N segments all settled", () => {
		expectCorrespondence(projection({ totalCount: 3, verifiedCount: 3, outstandingCount: 0 }), 3, 3)
		expect(cellsOfKind("verified")).toHaveLength(3)
	})

	it("W3 mixed verified and attested: 2 settled, distinct kinds, 4 segments", () => {
		expectCorrespondence(projection({ totalCount: 4, verifiedCount: 1, attestedCount: 1, outstandingCount: 2 }), 2, 4)
		expect(cellsOfKind("verified")).toHaveLength(1)
		expect(cellsOfKind("attested")).toHaveLength(1)
	})

	it("W3 unavailable count: NO determinate fill and NO value claim, never a fabricated fraction", () => {
		render(<TaskHeaderTwlProgress progress={published(projection({ verifiedCount: null }))} />)
		expect(allCells()).toHaveLength(0)
		const bar = screen.getByTestId("twl-progress")
		expect(bar.getAttribute("aria-valuenow")).toBeNull()
		expect(bar.getAttribute("aria-valuetext")).toContain("unavailable")
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL —")
	})

	it("W3 N=0: honest empty/unavailable policy, no NaN and no fabricated fraction", () => {
		render(<TaskHeaderTwlProgress progress={published(projection({ totalCount: 0, outstandingCount: 0 }))} />)
		expect(allCells()).toHaveLength(0)
		const bar = screen.getByTestId("twl-progress")
		expect(bar.getAttribute("aria-valuenow")).toBeNull()
		expect(bar.getAttribute("aria-valuetext")).toContain("unavailable")
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL —")
		expect(screen.getByTestId("twl-progress-summary").textContent).not.toContain("NaN")
	})

	it("W3 withdrawn and blocked and awaiting/root states: established domain semantics conserved", () => {
		// 1 verified + 1 withdrawn + 1 blocked + 1 outstanding = 4 total;
		// the active classification replaces the remaining outstanding cell.
		render(
			<TaskHeaderTwlProgress
				progress={published(
					projection({
						totalCount: 4,
						verifiedCount: 1,
						withdrawnCount: 1,
						blockedCount: 1,
						outstandingCount: 2,
						currentItem: "root",
					}),
				)}
			/>,
		)
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 1/4")
		expect(allCells()).toHaveLength(4)
		expect(cellsOfKind("verified")).toHaveLength(1)
		expect(cellsOfKind("withdrawn")).toHaveLength(1)
		expect(cellsOfKind("blocked")).toHaveLength(1)
		expect(cellsOfKind("active")).toHaveLength(1)
		expect(cellsOfKind("outstanding")).toHaveLength(0)
	})

	it("W3 domain contraction: text and graphic update coherently 4 -> 3", () => {
		const first = render(
			<TaskHeaderTwlProgress
				progress={published(projection({ revision: 9, totalCount: 4, verifiedCount: 1, outstandingCount: 3 }))}
			/>,
		)
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 1/4")
		expect(allCells()).toHaveLength(4)
		first.unmount()
		render(
			<TaskHeaderTwlProgress
				progress={published(projection({ revision: 10, totalCount: 3, verifiedCount: 1, outstandingCount: 2 }))}
			/>,
		)
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 1/3")
		expect(allCells()).toHaveLength(3)
	})

	it("W3 quantum-only advance: ledger fraction and segments unchanged", () => {
		const first = render(
			<TaskHeaderTwlProgress
				progress={published(projection({ revision: 11, verifiedCount: 1, outstandingCount: 2, roundsUsed: 1 }))}
			/>,
		)
		const summaryBefore = screen.getByTestId("twl-progress-summary").textContent
		const cellsBefore = allCells().length
		first.unmount()
		render(
			<TaskHeaderTwlProgress
				progress={published(projection({ revision: 12, verifiedCount: 1, outstandingCount: 2, roundsUsed: 2 }))}
			/>,
		)
		expect(screen.getByTestId("twl-progress-quantum").textContent).toBe("Q 2/8")
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe(summaryBefore)
		expect(allCells()).toHaveLength(cellsBefore)
	})

	it("W3 aggregate (large ledger) WITH overlap: proportional bands stay within the total domain", () => {
		// total=30 (> MAX_DISCRETE_CELLS) with 1 verified overlapping into
		// outstanding=30 -> the aggregate bands still sum to 100% of total.
		render(
			<TaskHeaderTwlProgress
				progress={published(projection({ totalCount: 30, verifiedCount: 1, outstandingCount: 30 }))}
			/>,
		)
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 1/30")
		expect(screen.getByTestId("twl-progress-track").getAttribute("data-twl-progress-mode")).toBe("aggregate")
		const verified = screen.getByTestId("twl-progress-segment-verified")
		const outstanding = screen.getByTestId("twl-progress-segment-outstanding")
		const widthOf = (el: HTMLElement) => Number.parseFloat(el.style.width)
		expect(widthOf(verified)).toBeCloseTo((1 / 30) * 100, 6)
		expect(widthOf(outstanding)).toBeCloseTo((29 / 30) * 100, 6)
		expect(widthOf(verified) + widthOf(outstanding)).toBeCloseTo(100, 6)
	})
})
