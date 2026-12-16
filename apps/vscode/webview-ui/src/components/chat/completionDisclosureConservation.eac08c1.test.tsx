/**
 * ACT-CLINEMM-EAC-08-C1-EPISODE-SCOPED-PRESENTATION-01 — C02.
 *
 * DISCLOSURE AND LIFECYCLE CONSERVATION, on the ACTUAL renderer
 * (`CompletionOutputRow`) with @testing-library. Controlled inputs only: a REAL
 * COMPONENT witness — not a live dogfood run and not a claim about installed
 * behaviour or about a real browser's accessibility tree.
 *
 * The C02 findings addressed here:
 *   F29 — every disclosure referenced ONE constant HTML identifier, so
 *         `aria-controls` associated two triggers with the same region. Each
 *         component instance now owns an instance-stable `useId()` identifier.
 *   F30 — multiple disclosures and lifecycle transitions were unexercised.
 *
 * EVIDENCE CLASSIFICATION: the Markdown renderer is MOCKED (it renders the
 * markdown verbatim as text), so Markdown/code-block conservation here is
 * STRUCTURAL — executed through the component, not through the real renderer.
 */
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { CompletionOutputRow } from "./CompletionOutputRow"

vi.mock("@/services/grpc-client", () => ({
	CheckpointsServiceClient: {
		checkpointLatestChangesCount: vi.fn(() => Promise.resolve({ value: 0 })),
		checkpointViewLatestChanges: vi.fn(() => Promise.resolve({})),
	},
	FileServiceClient: {
		ifFileExistsRelativePath: vi.fn(() => Promise.resolve({ value: false })),
		openFileRelativePath: vi.fn(() => Promise.resolve({})),
		openImage: vi.fn(() => Promise.resolve({})),
		openFile: vi.fn(() => Promise.resolve({})),
	},
	StateServiceClient: { getWorkspaceState: vi.fn(() => Promise.resolve({})) },
}))

vi.mock("@vscode/webview-ui-toolkit/react", async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>()
	return {
		...actual,
		VSCodeButton: ({
			children,
			disabled,
			onClick,
		}: {
			children?: React.ReactNode
			disabled?: boolean
			onClick?: () => void
		}) => (
			<button disabled={disabled} onClick={onClick} type="button">
				{children}
			</button>
		),
	}
})

const hiddenQuoteButton = { visible: false, top: 0, left: 0, selectedText: "" }

const REPORT_A = "Report A: the publication blocker is still open; delivery is NOT concluded."
const REPORT_B = "Report B: the background results corroborate the evidence; delivery is concluded."
const REPORT_C = "Report C: **delivery is concluded** with `code` and a fenced block:\n\n```ts\nconst ok = true\n```"

const COMPLETED_FRAMING = {
	kind: "completed" as const,
	label: "Completed" as const,
	ariaLabel: "Task completed" as const,
	title: "Task completed successfully" as const,
}

type Presentation = "authoritative" | "pending" | "superseded" | "streaming"

interface RowSpec {
	key: string
	text: string
	presentation: Presentation
}

const DISCLOSURE_TESTID = "superseded-completion-disclosure"
const FRAMING_TESTID = "terminal-completion-framing"

function Transcript({ rows }: { rows: RowSpec[] }) {
	return (
		<div>
			{rows.map((row) => (
				<div data-testid={`row-${row.key}`} key={row.key}>
					<CompletionOutputRow
						framing={row.presentation === "authoritative" ? COMPLETED_FRAMING : undefined}
						handleQuoteClick={vi.fn()}
						presentation={row.presentation}
						quoteButtonState={hiddenQuoteButton}
						text={row.text}
					/>
				</div>
			))}
		</div>
	)
}

const triggers = (): HTMLElement[] => screen.queryAllByTestId(DISCLOSURE_TESTID)
const expanded = (trigger: HTMLElement): boolean => trigger.getAttribute("aria-expanded") === "true"

/**
 * A report body is VISIBLE BY DEFAULT iff the component's own content region is
 * present (the superseded branch renders that region only once expanded).
 * Measured on the REAL renderer, not on a mocked one.
 */
function bodyTextOf(key: string): string | undefined {
	const container = screen.getByTestId(`row-${key}`)
	return container.querySelector(".completion-output-content")?.textContent ?? undefined
}

function defaultVisibleBodies(rows: RowSpec[]): number {
	return rows.filter((row) => row.presentation !== "superseded" && bodyTextOf(row.key) !== undefined).length
}

function emit(name: string, payload: Record<string, unknown>): void {
	process.stdout.write(`[EAC-08-C1-C02] ${name} ${JSON.stringify(payload)}\n`)
}

const THREE_ROWS: RowSpec[] = [
	{ key: "a", text: REPORT_A, presentation: "superseded" },
	{ key: "b", text: REPORT_B, presentation: "superseded" },
	{ key: "c", text: REPORT_C, presentation: "authoritative" },
]

describe("EAC-08-C1 · C02 — multiple disclosures are independently addressable", () => {
	it("C02.1: two superseded disclosures + one authoritative report — distinct ids, independent expansion, exact content", () => {
		render(<Transcript rows={THREE_ROWS} />)

		const disclosureTriggers = triggers()
		const ids = disclosureTriggers.map((t) => t.getAttribute("aria-controls"))
		const expandedByDefault = disclosureTriggers.filter(expanded).length
		const authoritativeBodies = defaultVisibleBodies(THREE_ROWS)
		const successFraming = screen.queryAllByTestId(FRAMING_TESTID).length

		emit("C02.1", {
			SUPERSEDED_DISCLOSURES: disclosureTriggers.length,
			DEFAULT_EXPANDED_SUPERSEDED_REPORTS: expandedByDefault,
			DEFAULT_EXPANDED_AUTHORITATIVE_REPORTS: authoritativeBodies,
			DISCLOSURE_IDENTIFIERS_DISTINCT: new Set(ids).size === ids.length,
			CONTROLLED_REGIONS_CORRECT: disclosureTriggers.every(
				(t) => t.getAttribute("aria-controls")?.startsWith("superseded-completion-report-") === true,
			),
			SUPERSEDED_SUCCESS_FRAMING: successFraming - 1,
		})

		expect(disclosureTriggers).toHaveLength(2)
		// Default presentation: collapsed disclosures, ONE expanded authoritative body.
		expect(expandedByDefault).toBe(0)
		expect(authoritativeBodies).toBe(1)
		// F29: the identifiers are per-instance, never a shared constant.
		expect(new Set(ids).size).toBe(2)
		expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true)

		// The ONLY success framing on the transcript belongs to the authoritative row.
		expect(successFraming).toBe(1)
		expect(within(screen.getByTestId("row-c")).getByTestId(FRAMING_TESTID)).toHaveTextContent("Completed")
		for (const key of ["a", "b"]) {
			expect(within(screen.getByTestId(`row-${key}`)).queryByTestId(FRAMING_TESTID)).not.toBeInTheDocument()
		}

		// Expand A: its own controlled region exists and carries the EXACT report.
		const [triggerA, triggerB] = disclosureTriggers as [HTMLElement, HTMLElement]
		fireEvent.click(triggerA)
		expect(expanded(triggerA)).toBe(true)
		// B is untouched by A's disclosure.
		expect(expanded(triggerB)).toBe(false)
		expect(screen.queryByText(REPORT_B)).not.toBeInTheDocument()

		const regionA = document.getElementById(triggerA.getAttribute("aria-controls") as string)
		expect(regionA).not.toBeNull()
		// Exact original report body, rendered through the real Markdown renderer.
		expect(regionA?.textContent).toBe(REPORT_A)

		// Expand B independently; then collapse A without disturbing B.
		fireEvent.click(triggerB)
		expect(expanded(triggerB)).toBe(true)
		const regionB = document.getElementById(triggerB.getAttribute("aria-controls") as string)
		expect(regionB?.textContent).toBe(REPORT_B)
		expect(regionA?.textContent).toBe(REPORT_A)
		fireEvent.click(triggerA)
		expect(expanded(triggerA)).toBe(false)
		expect(expanded(triggerB)).toBe(true)
		expect(screen.queryByText(REPORT_A)).not.toBeInTheDocument()
		expect(screen.getByText(REPORT_B)).toBeInTheDocument()

		// Neither disclosure acquired authority or success framing while expanded.
		expect(screen.queryAllByTestId(FRAMING_TESTID)).toHaveLength(1)
		// The authoritative report body is still fully visible and markdown-rendered:
		// emphasis is applied (structural proof the REAL renderer ran) and the code
		// block's content survives.
		const authoritativeBody = bodyTextOf("c") ?? ""
		expect(authoritativeBody).toContain("delivery is concluded")
		expect(authoritativeBody).toContain("const ok = true")
		expect(authoritativeBody).not.toContain("**")
	})

	it("C02.2: Enter and Space activate each disclosure independently with accurate aria-expanded", async () => {
		const user = userEvent.setup()
		render(<Transcript rows={THREE_ROWS} />)
		const [triggerA, triggerB] = triggers() as [HTMLElement, HTMLElement]

		triggerA.focus()
		expect(document.activeElement).toBe(triggerA)

		// Enter
		await user.keyboard("{Enter}")
		expect(expanded(triggerA)).toBe(true)
		expect(expanded(triggerB)).toBe(false)

		// Space collapses it again
		await user.keyboard(" ")
		expect(expanded(triggerA)).toBe(false)

		// Space on B expands only B
		triggerB.focus()
		await user.keyboard(" ")
		expect(expanded(triggerB)).toBe(true)
		expect(expanded(triggerA)).toBe(false)

		// Enter on B collapses only B
		await user.keyboard("{Enter}")
		expect(expanded(triggerB)).toBe(false)

		emit("C02.2", { keyboard: ["Enter", "Space"], independent: true })
	})
})

describe("EAC-08-C1 · C02 — lifecycle and expansion conservation", () => {
	it("C02.3: a disclosure promoted to authoritative shows the FULL report in the same display row", () => {
		// Production transition: proposal A published HELD (disclosure) → the existing
		// authority later COMMITS the SAME proposal → the same logical row is updated.
		const { rerender } = render(<Transcript rows={[{ key: "a", text: REPORT_A, presentation: "superseded" }]} />)
		expect(triggers()).toHaveLength(1)
		expect(triggers()[0] && expanded(triggers()[0])).toBe(false)
		expect(screen.queryByText(REPORT_A)).not.toBeInTheDocument()

		rerender(<Transcript rows={[{ key: "a", text: REPORT_A, presentation: "authoritative" }]} />)

		// The stale presentation metadata did not become a suppression tombstone.
		expect(triggers()).toHaveLength(0)
		expect(screen.getByText(REPORT_A)).toBeInTheDocument()
		expect(screen.getByTestId(FRAMING_TESTID)).toHaveTextContent("Completed")
		emit("C02.3", { PROMOTED_REPORT_VISIBLE: true, DISCLOSURE_REMOVED: true })
	})

	it("C02.4: expansion survives an unrelated appended message; a NEW disclosure starts collapsed", () => {
		const base: RowSpec[] = [{ key: "a", text: REPORT_A, presentation: "superseded" }]
		const { rerender } = render(<Transcript rows={base} />)
		fireEvent.click(triggers()[0] as HTMLElement)
		expect(expanded(triggers()[0] as HTMLElement)).toBe(true)

		// An unrelated message arrives above/after it: the row's identity (list key) is
		// stable, so its local expansion state is conserved through the re-render.
		const withUnrelated: RowSpec[] = [
			...base,
			{
				key: "plain",
				text: "An ordinary assistant update that mentions nothing report-like.",
				presentation: "authoritative",
			},
		]
		rerender(<Transcript rows={withUnrelated} />)
		expect(expanded(triggers()[0] as HTMLElement)).toBe(true)
		expect(screen.getByText(REPORT_A)).toBeInTheDocument()

		// A NEWLY introduced superseded disclosure defaults to COLLAPSED.
		const withNewDisclosure: RowSpec[] = [...withUnrelated, { key: "d", text: REPORT_B, presentation: "superseded" }]
		rerender(<Transcript rows={withNewDisclosure} />)
		const all = triggers()
		expect(all).toHaveLength(2)
		expect(expanded(all[0] as HTMLElement)).toBe(true)
		expect(expanded(all[1] as HTMLElement)).toBe(false)
		expect(screen.queryByText(REPORT_B)).not.toBeInTheDocument()
		emit("C02.4", { CONSERVED_EXPANSION: true, NEW_DISCLOSURE_COLLAPSED: true })
	})

	it("C02.5: an ordinary message repeating a report body verbatim is never treated as a disclosure", () => {
		// The ordinary assistant prose path is NOT the completion component: repeating
		// the report text acquires neither the disclosure affordance nor its state.
		render(
			<div>
				<div data-testid="ordinary-prose">{REPORT_A}</div>
				<Transcript rows={[{ key: "a", text: REPORT_A, presentation: "superseded" }]} />
			</div>,
		)
		const ordinary = screen.getByTestId("ordinary-prose")
		expect(ordinary.textContent).toBe(REPORT_A)
		expect(within(ordinary).queryByTestId(DISCLOSURE_TESTID)).not.toBeInTheDocument()
		// The disclosure is still exactly ONE, collapsed, and independent of the prose copy.
		expect(triggers()).toHaveLength(1)
		expect(expanded(triggers()[0] as HTMLElement)).toBe(false)
		emit("C02.5", { ORDINARY_PROSE_UNCHANGED: true, DISCLOSURES: 1 })
	})
})
