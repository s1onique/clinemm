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

	it("R-03: the verified and the attested segments are DISTINGUISHABLE", () => {
		render(<TaskHeaderTwlProgress progress={progress()} />)
		const verified = screen.getByTestId("twl-progress-segment-verified")
		const attested = screen.getByTestId("twl-progress-segment-attested")
		// Two SEPARATE segments...
		expect(verified).toBeTruthy()
		expect(attested).toBeTruthy()
		expect(verified).not.toBe(attested)
		// ...with DISTINCT theme fills.
		expect(verified.style.backgroundColor).not.toBe(attested.style.backgroundColor)
		expect(verified.style.width).toBe("25%")
		expect(attested.style.width).toBe("25%")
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
		expect(screen.getByTestId("twl-progress-segment-withdrawn").style.width).toBe("25%")
		expect(screen.getByTestId("twl-progress-segment-blocked").style.width).toBe("25%")
		// The remaining outstanding scope is the outstanding count MINUS the
		// blocked part: 2 outstanding, 1 blocked -> 1 remaining.
		expect(screen.getByTestId("twl-progress-segment-outstanding").style.width).toBe("25%")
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
		// NO segment is rendered — an unknown measurement never becomes a
		// determinate fill.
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
		const verified = screen.getByTestId("twl-progress-segment-verified")
		const attested = screen.getByTestId("twl-progress-segment-attested")
		// The segment fills are applied as theme-variable colours.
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

	it("R-16: the segments use the APPROVED palette", () => {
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
		expect(screen.getByTestId("twl-progress-segment-verified").style.backgroundColor).toContain("charts-green")
		expect(screen.getByTestId("twl-progress-segment-attested").style.backgroundColor).toContain("charts-blue")
		// The active classification is PURPLE.
		expect(screen.getByTestId("twl-progress-segment-active").style.backgroundColor).toContain("charts-purple")
		// Blocked is RED.
		expect(screen.getByTestId("twl-progress-segment-blocked").style.backgroundColor).toContain("charts-red")
		// The ordinary outstanding scope is MUTED GREY, never orange.
		const outstanding = screen.getByTestId("twl-progress-segment-outstanding")
		expect(outstanding.style.backgroundColor).toContain("descriptionForeground")
		expect(outstanding.style.backgroundColor).not.toContain("orange")
		// The withdrawn scope is SUBDUED, but still DISTINGUISHABLE from a
		// successful settlement.
		const withdrawn = screen.getByTestId("twl-progress-segment-withdrawn")
		expect(withdrawn.style.backgroundColor).toContain("charts-yellow")
		expect(withdrawn.style.opacity).toBe("0.55")
		expect(withdrawn.style.backgroundColor).not.toBe(
			screen.getByTestId("twl-progress-segment-verified").style.backgroundColor,
		)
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
		expect(screen.getByTestId("twl-progress-segment-active")).toBeTruthy()
		unmount()
		render(<TaskHeaderTwlProgress progress={progress({ currentItem: null })} />)
		expect(screen.queryByTestId("twl-progress-segment-active")).toBeNull()
	})
})
