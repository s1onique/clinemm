/**
 * ACT-CLINEMM-TDP-04-UI — Q01 UI placement and ingress.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL webview (jsdom). The witnesses drive the REAL
 * `TaskHeader`, which renders the REAL `ReportTaskProblemButton` (unchanged)
 * and the REAL `AnalyzeIncidentButton`; ONLY the gRPC client is mocked at the
 * webview -> host boundary. Nothing here is LIVE.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const reportTaskProblem = vi.fn()
const analyzeIncident = vi.fn()
const copyClicked = vi.fn()
const deleteClicked = vi.fn()

vi.mock("@/services/grpc-client", () => ({
	UiServiceClient: {
		reportTaskProblem: (...args: unknown[]) => reportTaskProblem(...args),
		analyzeIncident: (...args: unknown[]) => analyzeIncident(...args),
	},
}))

const mockState = vi.hoisted(() => ({
	currentTaskItem: { id: "task-a" } as { id: string } | undefined,
	expandTaskHeader: true,
	setExpandTaskHeader: vi.fn(),
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		apiConfiguration: { actModeApiProvider: "anthropic" },
		currentTaskItem: mockState.currentTaskItem,
		diagnosticStatus: undefined,
		expandTaskHeader: mockState.expandTaskHeader,
		setExpandTaskHeader: mockState.setExpandTaskHeader,
		environment: undefined,
		workspaceRoots: undefined,
		platform: "vscode",
		turnState: { phase: "idle", seq: 0 },
		taskTelemetry: undefined,
		taskHeaderPresentation: undefined,
		diagnosticKnobs: undefined,
	}),
}))

vi.mock("@/components/ui/tooltip", () => ({
	Tooltip: ({ children }: PropsWithChildren) => <>{children}</>,
	TooltipContent: ({ children }: PropsWithChildren) => <div data-testid="tooltip-content">{children}</div>,
	TooltipTrigger: ({ children }: PropsWithChildren) => <>{children}</>,
}))

vi.mock("@/hooks/useNormalizedApiConfiguration", () => ({
	useNormalizedApiConfiguration: () => ({ selectedModelInfo: undefined }),
}))

vi.mock("@/hooks/useProviderUsageCostDisplay", () => ({
	useProviderUsageCostDisplay: () => "hide",
}))

// The sibling toolbar buttons are replaced with identifiable controls so the
// PLACEMENT order in the rendered toolbar can be asserted.
vi.mock("../buttons/CopyTaskButton", () => ({
	default: ({ className }: { className?: string }) => (
		<button aria-label="Copy Task" className={className} onClick={() => copyClicked()} type="button">
			copy
		</button>
	),
}))
vi.mock("../buttons/DeleteTaskButton", () => ({
	default: ({ className }: { className?: string }) => (
		<button aria-label="Delete Task" className={className} onClick={() => deleteClicked()} type="button">
			delete
		</button>
	),
}))
vi.mock("../buttons/NewTaskButton", () => ({ default: () => null }))
vi.mock("../buttons/OpenDiskConversationHistoryButton", () => ({ default: () => null }))
vi.mock("../ContextWindow", () => ({ default: () => null }))
vi.mock("../TaskHeaderTelemetry", () => ({ default: () => null }))
vi.mock("../TaskHeaderTwlProgress", () => ({ default: () => null }))
vi.mock("../TaskWorkingDirectoryBadge", () => ({ default: () => null }))
vi.mock("../Highlights", () => ({ highlightText: (text: string) => text }))

import { resetIncidentCaptureAcknowledgements } from "../incidentCaptureAcknowledgementStore"
import TaskHeader from "../TaskHeader"

const headerProps = {
	task: { ts: 1, type: "say" as const, say: "task" as const, text: "task under test" },
	tokensIn: 0,
	tokensOut: 0,
	doesModelSupportPromptCache: false,
	totalCost: 0,
	compactDisabled: false,
	compactTask: async () => false,
	onClose: () => {},
}

const ANALYZE_LABEL = "Analyze Incident…"

function renderHeader() {
	return render(<TaskHeader {...headerProps} />)
}

beforeEach(() => {
	reportTaskProblem.mockReset()
	analyzeIncident.mockReset()
	analyzeIncident.mockResolvedValue({ status: "opened", reason: "" })
	copyClicked.mockReset()
	deleteClicked.mockReset()
	mockState.currentTaskItem = { id: "task-a" }
	mockState.expandTaskHeader = true
	mockState.setExpandTaskHeader = vi.fn()
	resetIncidentCaptureAcknowledgements()
})

describe("TDP-04-UI Q01 — placement and ingress", () => {
	it("analyze icon sits immediately after the unchanged bug button and before Delete, same style and accessible label", () => {
		renderHeader()

		const labels = screen
			.getAllByRole("button")
			.map((b) => b.getAttribute("aria-label"))
			.filter((l): l is string => l !== null)
		const analyzeIndex = labels.indexOf(ANALYZE_LABEL)
		const bugIndex = labels.indexOf("Report Task Problem")
		const deleteIndex = labels.indexOf("Delete Task")
		const copyIndex = labels.indexOf("Copy Task")

		expect(copyIndex).toBeGreaterThanOrEqual(0)
		expect(bugIndex).toBeGreaterThan(copyIndex)
		expect(analyzeIndex).toBe(bugIndex + 1)
		expect(deleteIndex).toBe(analyzeIndex + 1)

		// Same incumbent icon button styling as the bug button.
		const bugButton = screen.getByRole("button", { name: "Report Task Problem" })
		const analyzeButton = screen.getByRole("button", { name: ANALYZE_LABEL })
		expect(analyzeButton.className).toBe(bugButton.className)
		const tooltips = screen.getAllByTestId("tooltip-content").map((el) => el.textContent ?? "")
		// The bug tooltip is still the capture tooltip; the analyze tooltip is
		// the accessible "Analyze Incident…" label.
		expect(tooltips.some((t) => t.includes("Report Task Problem") || t.includes("Recording"))).toBe(true)
		expect(tooltips).toContain(ANALYZE_LABEL)
	})

	it("analyze click triggers exactly ONE narrow host intent and never capture/delete/parent collapse", async () => {
		renderHeader()

		fireEvent.click(screen.getByRole("button", { name: ANALYZE_LABEL }))

		await waitFor(() => expect(analyzeIncident).toHaveBeenCalledTimes(1))
		const request = analyzeIncident.mock.calls[0][0]
		// The intent carries NO path/ordinal/content.
		expect(JSON.stringify(request ?? {})).not.toContain("/")
		expect(reportTaskProblem).not.toHaveBeenCalled()
		expect(deleteClicked).not.toHaveBeenCalled()
		expect(copyClicked).not.toHaveBeenCalled()
		expect(mockState.setExpandTaskHeader).not.toHaveBeenCalled()
	})

	it("keyboard activation on the analyze button never toggles the task header", async () => {
		renderHeader()
		const analyzeButton = screen.getByRole("button", { name: ANALYZE_LABEL })

		fireEvent.keyDown(analyzeButton, { key: "Enter" })
		fireEvent.keyDown(analyzeButton, { key: " " })
		fireEvent.click(analyzeButton)

		await waitFor(() => expect(analyzeIncident).toHaveBeenCalledTimes(1))
		expect(mockState.setExpandTaskHeader).not.toHaveBeenCalled()
	})

	it("busy state recovers after the request settles, and the bug button still invokes only reportTaskProblem", async () => {
		let resolveAnalyze: ((value: unknown) => void) | undefined
		analyzeIncident.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveAnalyze = resolve
				}),
		)
		reportTaskProblem.mockResolvedValueOnce({
			status: "persisted",
			incidentId: "manual-incident-tdp04ui",
			message: "Incident manual-incident-tdp04ui captured and persisted (10 bytes).",
		})
		renderHeader()
		const analyzeButton = screen.getByRole("button", { name: ANALYZE_LABEL }) as HTMLButtonElement

		fireEvent.click(analyzeButton)
		await waitFor(() => expect(analyzeButton.disabled).toBe(true))
		// A second click while in flight sends nothing.
		fireEvent.click(analyzeButton)
		expect(analyzeIncident).toHaveBeenCalledTimes(1)

		resolveAnalyze?.({ status: "opened", reason: "" })
		await waitFor(() => expect(analyzeButton.disabled).toBe(false))

		// The bug button is unchanged: one-click capture only, no analysis.
		fireEvent.click(screen.getByRole("button", { name: "Report Task Problem" }))
		await waitFor(() => expect(reportTaskProblem).toHaveBeenCalledTimes(1))
		expect(analyzeIncident).toHaveBeenCalledTimes(1)
	})
})
