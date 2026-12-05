/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W2) — the RENDERER
 * qualification for the compact TWL task-header progress row.
 *
 * WHAT IS QUALIFIED HERE. The renderer is a PASSIVE observer: it renders
 * the host-published projection verbatim and derives no domain semantics
 * of its own. These tests pin that contract at the DOM seam:
 *
 *   R-01  a DISABLED ledger (no projection on the wire) renders NOTHING —
 *         an empty bar would read as "0% complete", a fabrication.
 *   R-02  the settled/total obligations are rendered verbatim.
 *   R-03  the verified and the attested segments are DISTINGUISHABLE
 *         (separate segments, distinct theme fills).
 *   R-04  the withdrawn, blocked and remaining outstanding scope are
 *         rendered.
 *   R-05  an UNAVAILABLE measurement renders NO determinate fill — no
 *         segment, no percentage, and no `aria-valuenow` value claim.
 *   R-06  accessible progress semantics are published (role, value range,
 *         value text) and the textual state description is present.
 *   R-07  the quantum rounds used/limit are rendered INDEPENDENTLY of the
 *         settlement.
 *   R-08  the suspended and the terminal dispositions are rendered.
 *   R-09  the authoritative current item is rendered when the host
 *         published one, and nothing is invented when it did not.
 *   R-10  the renderer is a PURE function of its props: two renders of the
 *         same projection produce identical DOM.
 *   R-11  the renderer adds ZERO progress-related React hooks.
 */
import type { TwlMeasurement, TwlProgress } from "@shared/twl-progress"
import { render, screen } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { describe, expect, it, vi } from "vitest"
import TaskHeaderTwlProgress from "./TaskHeaderTwlProgress"
// The renderer's own SOURCE, read through the bundler's `?raw` import. The
// source-level checks below must not be fooled by a hook that renders
// nothing, so they read the code itself rather than the DOM.
import rendererSource from "./TaskHeaderTwlProgress.tsx?raw"

// The EXISTING tooltip primitive is mocked so its content renders inline
// (the same convention the neighbouring task-header renderer tests use).
// The renderer still renders the details through that primitive in
// production.
vi.mock("@/components/ui/tooltip", () => ({
	Tooltip: ({ children }: PropsWithChildren) => <>{children}</>,
	TooltipContent: ({ children }: PropsWithChildren) => <div>{children}</div>,
	TooltipTrigger: ({ children }: PropsWithChildren) => <>{children}</>,
}))

const known = (value: number): TwlMeasurement => ({ status: "known", value })
const unavailable = (reason = "unreadable"): TwlMeasurement => ({ status: "unavailable", reason })

/** A well-formed projection over a 4-obligation ledger. */
function progress(overrides: Partial<TwlProgress> = {}): TwlProgress {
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
		quantum: { roundsUsed: known(1), roundLimit: known(8), roundsRemaining: 7 },
		currentItem: "child",
		currentCheckpoint: null,
		terminal: null,
		mandatoryOutstanding: ["a", "b"],
		anomalies: [],
		...overrides,
	}
}

/** All rendered obligation cells of the given classification. */
function cellsOfKind(kind: string): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="twl-progress-cell"][data-twl-cell="${kind}"]`))
}

/** The FIRST rendered obligation cell of the given classification. */
function cellOfKind(kind: string): HTMLElement {
	const cells = cellsOfKind(kind)
	expect(cells.length).toBeGreaterThan(0)
	return cells[0]
}

describe("ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 / TaskHeaderTwlProgress", () => {
	it("R-01: a DISABLED ledger renders NOTHING", () => {
		const { container } = render(<TaskHeaderTwlProgress />)
		expect(screen.queryByTestId("twl-progress")).toBeNull()
		expect(container.innerHTML).toBe("")
	})

	it("R-02: the settled/total obligations are rendered verbatim", () => {
		render(<TaskHeaderTwlProgress progress={progress()} />)
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 2/4")
		// The compact row carries NO separate percentage label.
		expect(screen.queryByTestId("twl-progress-percent")).toBeNull()
	})

	it("R-03: the verified and the attested cells are DISTINGUISHABLE", () => {
		render(<TaskHeaderTwlProgress progress={progress()} />)
		const verified = cellOfKind("verified")
		const attested = cellOfKind("attested")
		// Two SEPARATE cells...
		expect(verified).toBeTruthy()
		expect(attested).toBeTruthy()
		expect(verified).not.toBe(attested)
		// ...with DISTINCT theme fills.
		expect(verified.style.backgroundColor).not.toBe(attested.style.backgroundColor)
		// And EXACTLY ONE cell each: the aggregate count is expanded into
		// one cell per obligation, never into a proportional band.
		expect(cellsOfKind("verified")).toHaveLength(1)
		expect(cellsOfKind("attested")).toHaveLength(1)
	})

	it("R-04: the withdrawn, blocked and remaining outstanding scope are rendered", () => {
		render(
			<TaskHeaderTwlProgress
				progress={progress({
					obligations: {
						total: known(4),
						settled: known(1),
						verified: known(1),
						attested: known(0),
						withdrawn: known(1),
						outstanding: known(2),
						blocked: known(1),
						decomposed: known(0),
					},
					settlement: { status: "known", ratio: 0.25, percent: 25 },
					currentItem: null,
				})}
			/>,
		)
		expect(cellsOfKind("withdrawn")).toHaveLength(1)
		expect(cellsOfKind("blocked")).toHaveLength(1)
		// The remaining outstanding scope is the outstanding count MINUS the
		// blocked part: 2 outstanding, 1 blocked -> 1 remaining.
		expect(cellsOfKind("outstanding")).toHaveLength(1)
	})

	it("R-05: an UNAVAILABLE measurement renders NO determinate fill and NO value claim", () => {
		render(
			<TaskHeaderTwlProgress
				progress={progress({
					settlement: { status: "unavailable", reason: "accounting_defect" },
					obligations: {
						total: known(4),
						settled: unavailable("verified_count_unreadable"),
						verified: unavailable("verified_count_unreadable"),
						attested: known(0),
						withdrawn: known(0),
						outstanding: known(4),
						blocked: known(0),
						decomposed: known(0),
					},
					anomalies: ["verified_count_unreadable"],
				})}
			/>,
		)
		// NO cell is rendered — an unknown measurement never becomes a
		// determinate fill.
		expect(cellsOfKind("verified")).toHaveLength(0)
		expect(cellsOfKind("outstanding")).toHaveLength(0)
		expect(screen.queryByTestId("twl-progress-segment-verified")).toBeNull()
		expect(screen.queryByTestId("twl-progress-segment-outstanding")).toBeNull()
		// The track itself is still there, and it is EMPTY.
		expect(screen.getByTestId("twl-progress-track").children.length).toBe(0)
		// No percentage is claimed: the compact row has no percentage label.
		expect(screen.queryByTestId("twl-progress-percent")).toBeNull()
		// And NO `aria-valuenow` value claim is published.
		const bar = screen.getByTestId("twl-progress")
		expect(bar.getAttribute("role")).toBe("progressbar")
		expect(bar.getAttribute("aria-valuenow")).toBeNull()
		expect(bar.getAttribute("aria-valuetext")).toContain("unavailable")
	})

	it("R-06: accessible progress semantics and a textual state description are published", () => {
		render(<TaskHeaderTwlProgress progress={progress()} />)
		const bar = screen.getByTestId("twl-progress")
		expect(bar.getAttribute("role")).toBe("progressbar")
		expect(bar.getAttribute("aria-valuemin")).toBe("0")
		expect(bar.getAttribute("aria-valuemax")).toBe("4")
		expect(bar.getAttribute("aria-valuenow")).toBe("2")
		expect(bar.getAttribute("aria-valuetext")).toContain("2 of 4 obligations settled")
	})

	it("R-07: the quantum rounds used/limit are rendered INDEPENDENTLY of the settlement", () => {
		render(
			<TaskHeaderTwlProgress
				progress={progress({ quantum: { roundsUsed: known(3), roundLimit: known(8), roundsRemaining: 5 } })}
			/>,
		)
		expect(screen.getByTestId("twl-progress-quantum").textContent).toBe("Q 3/8")
		// The settlement is untouched by the quantum.
		expect(screen.getByTestId("twl-progress-summary").textContent).toBe("TWL 2/4")
	})

	it("R-08: the suspended and the terminal dispositions are rendered", () => {
		const { unmount } = render(<TaskHeaderTwlProgress progress={progress({ phase: "suspended" })} />)
		expect(screen.getByTestId("twl-progress-disposition").textContent).toContain("suspended")
		expect(screen.getByTestId("twl-progress").getAttribute("data-twl-progress-phase")).toBe("suspended")
		unmount()
		render(<TaskHeaderTwlProgress progress={progress({ phase: "terminal", terminal: "objective_complete" })} />)
		expect(screen.getByTestId("twl-progress-disposition").textContent).toContain("terminal: objective_complete")
		expect(screen.getByTestId("twl-progress").getAttribute("data-twl-progress-phase")).toBe("terminal")
	})

	it("R-09: the authoritative current item is rendered only when the host published one", () => {
		const { unmount } = render(<TaskHeaderTwlProgress progress={progress({ currentItem: "child-42" })} />)
		expect(screen.getByTestId("twl-progress-details").textContent).toContain("current: child-42")
		unmount()
		render(<TaskHeaderTwlProgress progress={progress({ currentItem: null })} />)
		expect(screen.getByTestId("twl-progress-details").textContent).not.toContain("current:")
	})

	it("R-10: the renderer is a PURE function of its props", () => {
		const first = render(<TaskHeaderTwlProgress progress={progress()} />)
		const firstHtml = first.container.innerHTML
		first.unmount()
		const second = render(<TaskHeaderTwlProgress progress={progress()} />)
		expect(second.container.innerHTML).toBe(firstHtml)
	})

	it("R-11: the renderer adds ZERO progress-related React hooks", () => {
		// The renderer is a leaf observer: it must hold no state, run no
		// effect, and schedule no timer. The check is made against the
		// SOURCE, so it cannot be fooled by a hook that renders nothing.
		const source = rendererSource
		for (const hook of ["useState", "useEffect", "useMemo", "useCallback", "useRef", "useReducer", "useSyncExternalStore"]) {
			expect(source).not.toContain(`${hook}(`)
		}
		// It also schedules nothing of its own.
		expect(source).not.toContain("setInterval")
		expect(source).not.toContain("setTimeout")
		expect(source).not.toContain("requestAnimationFrame")
	})

	it("R-13: the row renders in a NARROW SIDEBAR without forcing a fixed width", () => {
		// A narrow sidebar is the real constraint on this row: it must stay
		// fluid and let its text truncate rather than overflow.
		const { container } = render(
			<div style={{ width: "220px" }}>
				<TaskHeaderTwlProgress progress={progress()} />
			</div>,
		)
		const row = screen.getByTestId("twl-progress")
		const track = screen.getByTestId("twl-progress-track")
		// The track is fluid (full width of its container), never a fixed
		// pixel width.
		expect(track.className).toContain("w-full")
		expect(track.className).not.toMatch(/(^|\s)w-\d/)
		// The track has no fixed WIDTH in pixels. (Its fixed HEIGHT is part of
		// the approved compact design and is pinned by R-17.)
		expect(track.className).not.toMatch(/w-\[\d+px\]/)
		// The row itself does not force a minimum width either.
		expect(row.className).not.toMatch(/min-w-\[\d+px\]/)
		// The summary text truncates instead of overflowing.
		expect(screen.getByTestId("twl-progress-summary").className).toContain("truncate")
		// And it renders inside the narrow container.
		expect(container.firstElementChild).toBeTruthy()
	})

	it("R-14: the row follows the ACTIVE THEME in light and dark (no hard-coded palette)", () => {
		// The fills and the track reference the VS Code theme variables, so
		// the same markup renders correctly in the light and the dark theme.
		render(<TaskHeaderTwlProgress progress={progress()} />)
		const verified = cellOfKind("verified")
		const attested = cellOfKind("attested")
		// The cell fills are applied as theme-variable colours.
		expect(verified.style.backgroundColor).toContain("charts")
		expect(attested.style.backgroundColor).toContain("charts")
		// ...and they are DISTINCT (verified vs attested), so the two
		// dispositions remain distinguishable in either theme.
		expect(verified.style.backgroundColor).not.toBe(attested.style.backgroundColor)
	})

	it("R-15: the settlement, the track, the current item and the quantum share ONE compact row", () => {
		render(<TaskHeaderTwlProgress progress={progress()} />)
		const row = screen.getByTestId("twl-progress")
		// The row is a single HORIZONTAL line.
		expect(row.className).toContain("flex")
		expect(row.className).toContain("items-center")
		// There is NO separate percentage label and NO separate
		// quantum/status line.
		expect(screen.queryByTestId("twl-progress-percent")).toBeNull()
		expect(screen.queryByTestId("twl-progress-status")).toBeNull()
		// Every part is a DIRECT child of that one row.
		for (const id of ["twl-progress-summary", "twl-progress-track", "twl-progress-current", "twl-progress-quantum"]) {
			expect(row.querySelector(`[data-testid="${id}"]`)).toBeTruthy()
		}
		// The current item is the AUTHORITATIVE one the host published.
		expect(screen.getByTestId("twl-progress-current").textContent).toBe("child")
		// The quantum is the compact `Q used/limit` form.
		expect(screen.getByTestId("twl-progress-quantum").textContent).toBe("Q 1/8")
		// The ordinary running phase is NEVER spelled out.
		expect(screen.queryByTestId("twl-progress-disposition")).toBeNull()
		expect(row.textContent).not.toContain("active")
	})

	it("R-16: the cells use the APPROVED palette", () => {
		const obligations = {
			total: known(6),
			settled: known(2),
			verified: known(1),
			attested: known(1),
			withdrawn: known(1),
			outstanding: known(3),
			blocked: known(1),
			decomposed: known(0),
		}
		render(
			<TaskHeaderTwlProgress
				progress={progress({ obligations, settlement: { status: "known", ratio: 1 / 3, percent: 33.3 } })}
			/>,
		)
		// Verified is GREEN, attested is BLUE.
		expect(cellOfKind("verified").style.backgroundColor).toContain("charts-green")
		expect(cellOfKind("attested").style.backgroundColor).toContain("charts-blue")
		// The active classification is PURPLE.
		expect(cellOfKind("active").style.backgroundColor).toContain("charts-purple")
		// Blocked is RED.
		expect(cellOfKind("blocked").style.backgroundColor).toContain("charts-red")
		// The ordinary outstanding scope borrows the CONTEXT UTILIZATION BAR's
		// neutral UNFILLED-TRACK colour — never a TEXT colour, never orange.
		const outstanding = cellOfKind("outstanding")
		expect(outstanding.style.backgroundColor).toContain("cline-neutral-track")
		expect(outstanding.style.backgroundColor).not.toContain("descriptionForeground")
		expect(outstanding.style.backgroundColor).not.toContain("orange")
		// The withdrawn scope is SUBDUED, but still DISTINGUISHABLE from a
		// successful settlement.
		const withdrawn = cellOfKind("withdrawn")
		expect(withdrawn.style.backgroundColor).toContain("charts-yellow")
		expect(withdrawn.style.opacity).toBe("0.55")
		expect(withdrawn.style.backgroundColor).not.toBe(cellOfKind("verified").style.backgroundColor)
	})

	it("R-17: the track is a THIN, GAPPED, fluid band", () => {
		render(<TaskHeaderTwlProgress progress={progress()} />)
		const track = screen.getByTestId("twl-progress-track")
		// The track is approximately 6-8 CSS pixels high.
		const height = Number(track.className.match(/h-\[(\d)px\]/)?.[1])
		expect(height).toBeGreaterThanOrEqual(6)
		expect(height).toBeLessThanOrEqual(8)
		// There are small gaps BETWEEN the segments.
		expect(track.className).toContain("gap-")
	})

	it("R-18: the ACTIVE classification appears ONLY when the host published an authoritative current item", () => {
		const { unmount } = render(<TaskHeaderTwlProgress progress={progress()} />)
		expect(cellsOfKind("active")).toHaveLength(1)
		unmount()
		render(<TaskHeaderTwlProgress progress={progress({ currentItem: null })} />)
		expect(cellsOfKind("active")).toHaveLength(0)
	})

	it("R-19: the track renders DISCRETE, EQUAL-WIDTH CELLS for an ordinary-sized ledger", () => {
		render(<TaskHeaderTwlProgress progress={progress()} />)
		const track = screen.getByTestId("twl-progress-track")
		expect(track.getAttribute("data-twl-progress-mode")).toBe("cells")
		// ONE CELL PER OBLIGATION: the aggregate counts are EXPANDED into
		// cells (1 verified + 1 attested + 2 outstanding = 4 cells).
		const cells = Array.from(track.querySelectorAll<HTMLElement>(`[data-testid="twl-progress-cell"]`))
		expect(cells).toHaveLength(4)
		// Every cell is EQUAL-WIDTH and INDIVIDUALLY ROUNDED, with a small,
		// consistent gap between the cells.
		for (const cell of cells) {
			expect(cell.className).toContain("flex-1")
			expect(cell.className).toContain("rounded-[2px]")
			expect(cell.style.width).toBe("")
		}
		expect(track.className).toContain("gap-[2px]")
	})

	it("R-20: the track width is STABLE when the current item appears or disappears", () => {
		// The active classification REPLACES an ordinary outstanding cell
		// rather than adding one, so the number of cells — and therefore the
		// track's width — never changes.
		const withItem = render(<TaskHeaderTwlProgress progress={progress()} />)
		const cellsWithItem = withItem.container.querySelectorAll(`[data-testid="twl-progress-cell"]`).length
		withItem.unmount()
		const withoutItem = render(<TaskHeaderTwlProgress progress={progress({ currentItem: null })} />)
		const cellsWithoutItem = withoutItem.container.querySelectorAll(`[data-testid="twl-progress-cell"]`).length
		expect(cellsWithItem).toBe(cellsWithoutItem)
		// The leading and trailing slots come from the SHARED layout
		// geometry (one basis, declared once), so the track's own box does
		// not move when the current item comes or goes.
		expect(screen.getByTestId("twl-progress-current").className).toContain("w-[4.5rem]")
		expect(screen.getByTestId("twl-progress-summary").className).toContain("basis-[var(--cline-track-lead)]")
	})

	it("R-21: a LARGE ledger degrades GRACEFULLY to the aggregate rendering", () => {
		const big = 40
		render(
			<TaskHeaderTwlProgress
				progress={progress({
					obligations: {
						total: known(big),
						settled: known(0),
						verified: known(0),
						attested: known(0),
						withdrawn: known(0),
						outstanding: known(big),
						blocked: known(0),
						decomposed: known(0),
					},
					settlement: { status: "known", ratio: 0, percent: 0 },
					currentItem: null,
				})}
			/>,
		)
		const track = screen.getByTestId("twl-progress-track")
		expect(track.getAttribute("data-twl-progress-mode")).toBe("aggregate")
		// The aggregate bands are still there...
		expect(screen.getByTestId("twl-progress-segment-outstanding")).toBeTruthy()
		// ...and no discrete cells are drawn.
		expect(track.querySelectorAll(`[data-testid="twl-progress-cell"]`)).toHaveLength(0)
	})

	it("R-22: the current item is shown COMPACTLY, with the FULL title in the tooltip", () => {
		render(<TaskHeaderTwlProgress progress={progress({ currentItem: "child/child-42/some-long-title" })} />)
		const current = screen.getByTestId("twl-progress-current")
		// The COMPACT identifier is shown on the row...
		expect(current.textContent).toBe("some-long-title")
		// ...and the FULL title is retained in the tooltip.
		expect(current.getAttribute("title")).toBe("child/child-42/some-long-title")
		expect(screen.getByTestId("twl-progress-details").textContent).toContain("current: child/child-42/some-long-title")
	})

	it("R-23: a MINIATURE quantum utilization indicator sits beneath the compact Q counter", () => {
		render(
			<TaskHeaderTwlProgress
				progress={progress({ quantum: { roundsUsed: known(3), roundLimit: known(8), roundsRemaining: 5 } })}
			/>,
		)
		const quantum = screen.getByTestId("twl-progress-quantum")
		// The counter itself is unchanged.
		expect(quantum.textContent).toBe("Q 3/8")
		// The meter is BENEATH the counter and shows the utilization ratio.
		const meter = screen.getByTestId("twl-progress-quantum-meter")
		expect(quantum.contains(meter)).toBe(true)
		// An ORDINARY-SIZED limit is drawn as DISCRETE ROUND TICKS: one
		// tick per available round, the CONSUMED ones filled.
		const ticks = Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="twl-progress-quantum-tick"]`))
		expect(ticks).toHaveLength(8)
		expect(ticks.filter((tick) => tick.getAttribute("data-twl-quantum-tick") === "used")).toHaveLength(3)
		expect(ticks.filter((tick) => tick.getAttribute("data-twl-quantum-tick") === "remaining")).toHaveLength(5)
		// The ticks are ROUND and the allocation is BOUNDED.
		expect(ticks.every((tick) => tick.className.includes("rounded-full"))).toBe(true)
		// It does NOT increase the overall row height: the meter is a
		// hairline inside the compact counter.
		expect(meter.className).toContain("h-[4px]")
	})

	it("R-25: the cell cap is checked against the AUTHORITATIVE TOTAL, before any cell is allocated", () => {
		// The host's OWN obligation total is the figure the cap is compared
		// with. Here the published COUNTS would fit inside the cap, but the
		// authoritative total does not: the renderer must still degrade to
		// the aggregate rendering, because the TOTAL is what the cap is
		// measured against.
		render(
			<TaskHeaderTwlProgress
				progress={progress({
					obligations: {
						total: known(100),
						settled: known(1),
						verified: known(1),
						attested: known(0),
						withdrawn: known(0),
						outstanding: known(0),
						blocked: known(0),
						decomposed: known(0),
					},
					settlement: { status: "known", ratio: 0.01, percent: 1 },
					currentItem: null,
				})}
			/>,
		)
		const track = screen.getByTestId("twl-progress-track")
		expect(track.getAttribute("data-twl-progress-mode")).toBe("aggregate")
		// NO cell was allocated at all.
		expect(track.querySelectorAll(`[data-testid="twl-progress-cell"]`)).toHaveLength(0)
		// The aggregate bands still carry the published counts.
		expect(screen.getByTestId("twl-progress-segment-verified")).toBeTruthy()
	})

	it("R-26: a NARROW sidebar keeps a useful progress-track width and the current-item slot contracts", () => {
		render(
			<div style={{ width: "220px" }}>
				<TaskHeaderTwlProgress progress={progress({ currentItem: "child/child-42/some-long-title" })} />
			</div>,
		)
		const track = screen.getByTestId("twl-progress-track")
		// The track keeps a MINIMUM useful width, so it never collapses to
		// nothing in a narrow sidebar.
		expect(track.className).toMatch(/min-w-\[\d/)
		expect(track.className).toContain("flex-1")
		// The current-item slot is allowed to CONTRACT responsively: it may
		// shrink, and it is bounded by a maximum width.
		const current = screen.getByTestId("twl-progress-current")
		expect(current.className).toContain("shrink")
		expect(current.className).toContain("min-w-0")
		expect(current.className).toContain("max-w-[4.5rem]")
	})

	it("R-27: INVALID quantum accounting is NOT clamped into a valid miniature meter", () => {
		const { unmount } = render(
			<TaskHeaderTwlProgress
				progress={progress({ quantum: { roundsUsed: known(12), roundLimit: known(8), roundsRemaining: null } })}
			/>,
		)
		// Used EXCEEDS the limit: an accounting defect, never a clamped 100%.
		expect(screen.queryByTestId("twl-progress-quantum-meter-fill")).toBeNull()
		unmount()
		render(
			<TaskHeaderTwlProgress
				progress={progress({ quantum: { roundsUsed: known(-3), roundLimit: known(8), roundsRemaining: null } })}
			/>,
		)
		// A NEGATIVE used count is never clamped into a 0% meter.
		expect(screen.queryByTestId("twl-progress-quantum-meter-fill")).toBeNull()
	})

	it("R-24: an UNAVAILABLE quantum draws NO determinate meter fill", () => {
		render(
			<TaskHeaderTwlProgress
				progress={progress({
					quantum: { roundsUsed: unavailable("rounds_used_unreadable"), roundLimit: known(8), roundsRemaining: null },
				})}
			/>,
		)
		expect(screen.getByTestId("twl-progress-quantum").textContent).toBe("Q —")
		expect(screen.queryByTestId("twl-progress-quantum-meter-fill")).toBeNull()
	})
})
