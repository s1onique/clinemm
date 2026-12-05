/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W1/W2)
 *
 * The UI witnesses for the canonical incident capture.
 *
 *   U01  pointer activation of the capture-details disclosure opens the
 *        details and does NOT collapse the task header;
 *   U02  Enter activation opens the details independently;
 *   U03  Space activation opens the details independently;
 *   U04  collapsing the details never initiates a capture and never
 *        toggles the task header;
 *   U05  a completed acknowledgement survives a header collapse/reopen;
 *   U06  a capture requested before the header collapsed is still
 *        acknowledged when the header reopens;
 *   U07  a response for task A never appears under task B;
 *   U08  an out-of-order response never overwrites a newer capture;
 *   U09  a twenty-gap report stays compact in the toolbar;
 *   U10  an unknown/failed host status never claims persistence;
 *   U11  a complete retained capture shows the compact label;
 *   U12  the disclosure exposes an accurate expanded state.
 *
 * The witnesses drive the REAL `TaskHeader`, which renders the REAL
 * `ReportTaskProblemButton` and the REAL `IncidentCaptureStatus`. The
 * disclosure is activated as a pointer and with the keyboard, so the
 * ancestor task-header toggle is exercised exactly as in production.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const reportTaskProblem = vi.fn()

vi.mock("@/services/grpc-client", () => ({
	UiServiceClient: {
		reportTaskProblem: (...args: unknown[]) => reportTaskProblem(...args),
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

vi.mock("../buttons/CopyTaskButton", () => ({ default: () => null }))
vi.mock("../buttons/DeleteTaskButton", () => ({ default: () => null }))
vi.mock("../buttons/NewTaskButton", () => ({ default: () => null }))
vi.mock("../buttons/OpenDiskConversationHistoryButton", () => ({ default: () => null }))
vi.mock("../ContextWindow", () => ({ default: () => null }))
vi.mock("../TaskHeaderTelemetry", () => ({ default: () => null }))
vi.mock("../TaskHeaderTwlProgress", () => ({ default: () => null }))
vi.mock("../TaskWorkingDirectoryBadge", () => ({ default: () => null }))
vi.mock("../Highlights", () => ({ highlightText: (text: string) => text }))

import {
	beginIncidentCapture,
	getIncidentCaptureAcknowledgement,
	isIncidentCaptureDisclosureOpen,
	resetIncidentCaptureAcknowledgements,
	setIncidentCaptureDisclosureOpen,
	settleIncidentCapture,
} from "../incidentCaptureAcknowledgementStore"
import TaskHeader from "../TaskHeader"

const TASK_A = "task-a"
const TASK_B = "task-b"

const partialCaptureMessage = (gaps: number, incidentId = "manual-incident-gaps"): string =>
	[
		`Capture retained with ${gaps} gap${gaps === 1 ? "" : "s"} (${incidentId}). Persisted (1500 bytes).`,
		"",
		"background_owner_correlation: ENABLED_NO_EVENTS; identity scope TASK_SCOPED; 0 of 0 retained records; reason: no_identity; no record loss established.",
		"background_job_liveness_authority: ENABLED_NO_EVENTS; identity scope TASK_SCOPED; 0 of 256 retained records; reason: no_identity; no record loss established.",
	].join("\n")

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

function renderHeader() {
	return render(<TaskHeader {...headerProps} />)
}

async function capture() {
	fireEvent.click(screen.getByRole("button", { name: "Report Task Problem" }))
}

beforeEach(() => {
	reportTaskProblem.mockReset()
	mockState.currentTaskItem = { id: TASK_A }
	mockState.expandTaskHeader = true
	mockState.setExpandTaskHeader = vi.fn()
	resetIncidentCaptureAcknowledgements()
})

describe("TEL-05 U01-U04 — the capture-details disclosure is INDEPENDENT", () => {
	it("U01 pointer activation opens the details and leaves the task header unchanged", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: partialCaptureMessage(2),
		})
		renderHeader()
		await capture()
		const disclosure = await screen.findByTestId("report-task-problem-status")
		expect(disclosure.getAttribute("aria-expanded")).toBe("false")

		fireEvent.click(disclosure)

		await waitFor(() => expect(disclosure.getAttribute("aria-expanded")).toBe("true"))
		// The task header toggle was NOT invoked: the disclosure is not a
		// descendant activation of the header control.
		expect(mockState.setExpandTaskHeader).not.toHaveBeenCalled()
		expect(screen.getByTestId("report-task-problem-details-panel")).toBeTruthy()
	})

	it("U02 Enter activation opens the details independently", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: partialCaptureMessage(2),
		})
		renderHeader()
		await capture()
		const disclosure = await screen.findByTestId("report-task-problem-status")
		fireEvent.keyDown(disclosure, { key: "Enter" })
		await waitFor(() => expect(disclosure.getAttribute("aria-expanded")).toBe("true"))
		expect(mockState.setExpandTaskHeader).not.toHaveBeenCalled()
	})

	it("U03 Space activation opens the details independently", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: partialCaptureMessage(2),
		})
		renderHeader()
		await capture()
		const disclosure = await screen.findByTestId("report-task-problem-status")
		fireEvent.keyDown(disclosure, { key: " " })
		await waitFor(() => expect(disclosure.getAttribute("aria-expanded")).toBe("true"))
		expect(mockState.setExpandTaskHeader).not.toHaveBeenCalled()
	})

	it("U04 collapsing the details never initiates a capture and never toggles the header", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: partialCaptureMessage(2),
		})
		renderHeader()
		await capture()
		const disclosure = await screen.findByTestId("report-task-problem-status")
		fireEvent.click(disclosure)
		await waitFor(() => expect(disclosure.getAttribute("aria-expanded")).toBe("true"))
		expect(reportTaskProblem).toHaveBeenCalledTimes(1)

		fireEvent.click(disclosure)
		await waitFor(() => expect(disclosure.getAttribute("aria-expanded")).toBe("false"))
		expect(reportTaskProblem).toHaveBeenCalledTimes(1)
		expect(mockState.setExpandTaskHeader).not.toHaveBeenCalled()
	})
})

describe("TEL-05 U05-U08 — the acknowledgement LIFETIME and subject binding", () => {
	it("U05 a completed acknowledgement survives a header collapse and reopen", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: partialCaptureMessage(2),
		})
		const first = renderHeader()
		await capture()
		await screen.findByTestId("report-task-problem-status")

		// The header collapses: the toolbar (and the component that owns
		// the capture action) unmounts.
		first.unmount()
		mockState.expandTaskHeader = false
		renderHeader()

		// The acknowledgement is CONSERVED: it is held by the task-scoped
		// store, not by the unmounted component.
		await waitFor(() => expect(screen.getByTestId("report-task-problem-status")).toBeTruthy())
		expect(screen.getByTestId("report-task-problem-details-panel").textContent ?? "").toContain("manual-incident-gaps")
	})

	it("U06 a capture requested before the collapse is still acknowledged", async () => {
		let resolveCapture: ((value: unknown) => void) | undefined
		reportTaskProblem.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveCapture = resolve
				}),
		)
		const first = renderHeader()
		await capture()
		await screen.findByTestId("report-task-problem-status")

		// The header collapses while the request is in flight.
		first.unmount()
		mockState.expandTaskHeader = false
		renderHeader()

		resolveCapture?.({
			status: "partial_capture",
			incidentId: "manual-incident-late",
			message: partialCaptureMessage(1, "manual-incident-late"),
		})

		await waitFor(() =>
			expect(screen.getByTestId("report-task-problem-details-panel").textContent ?? "").toContain("manual-incident-late"),
		)
	})

	it("U07 a response for task A never appears under task B", async () => {
		let resolveCapture: ((value: unknown) => void) | undefined
		reportTaskProblem.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveCapture = resolve
				}),
		)
		const { rerender } = renderHeader()
		await capture()

		// The operator switches to task B before the response arrives.
		mockState.currentTaskItem = { id: TASK_B }
		rerender(<TaskHeader {...headerProps} />)
		resolveCapture?.({
			status: "partial_capture",
			incidentId: "manual-incident-a",
			message: partialCaptureMessage(2),
		})

		await waitFor(() => expect(screen.queryByTestId("report-task-problem-status")).toBeNull())

		// Returning to task A restores A's acknowledgement.
		mockState.currentTaskItem = { id: TASK_A }
		rerender(<TaskHeader {...headerProps} />)
		await waitFor(() => expect(screen.getByTestId("report-task-problem-status")).toBeTruthy())
	})

	it("U08 an out-of-order response never overwrites the newer capture", async () => {
		const resolvers: ((value: unknown) => void)[] = []
		reportTaskProblem.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolvers.push(resolve)
				}),
		)
		const first = renderHeader()
		await capture()
		await screen.findByTestId("report-task-problem-status")

		// The header collapses while the first request is in flight and
		// reopens, so a SECOND capture for the same task can start while
		// the first request is still outstanding.
		first.unmount()
		renderHeader()
		fireEvent.click(screen.getByRole("button", { name: "Report Task Problem" }))
		await waitFor(() => expect(resolvers.length).toBe(2))

		// The NEWER request settles first.
		resolvers[1]({
			status: "partial_capture",
			incidentId: "manual-incident-new",
			message: partialCaptureMessage(1, "manual-incident-new"),
		})
		await waitFor(() =>
			expect(screen.getByTestId("report-task-problem-details-panel").textContent ?? "").toContain("manual-incident-new"),
		)

		// The OLDER request settles afterwards and must be ignored.
		resolvers[0]({
			status: "partial_capture",
			incidentId: "manual-incident-old",
			message: partialCaptureMessage(9, "manual-incident-old"),
		})
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(screen.getByTestId("report-task-problem-details-panel").textContent ?? "").not.toContain("manual-incident-old")
	})
})

describe("TEL-05 U09-U12 — the compact presentation is truthful", () => {
	it("U09 a twenty-gap report stays compact in the toolbar", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-many",
			message: partialCaptureMessage(20),
			// ACT-CLINEMM-TEL-05-CORRECTION-01: the host supplies the
			// STRUCTURED gap count. The compact label is derived from it,
			// never parsed out of the human-readable report.
			gapCount: 20,
		})
		renderHeader()
		await capture()
		const status = await screen.findByTestId("report-task-problem-status")
		// The toolbar control is a COMPACT chip, not the full report.
		const label = screen.getByTestId("report-task-problem-status-label").textContent ?? ""
		expect(label.length).toBeLessThan(40)
		// The label states the host's own count of twenty gaps.
		expect(label).toBe("20 gaps")
		expect(status).toBeTruthy()
	})

	it("U10 an unknown host status never claims persistence", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "some_future_status",
			incidentId: "manual-incident-unknown",
			message: "host said something unexpected",
		})
		renderHeader()
		await capture()
		const label = await screen.findByTestId("report-task-problem-status-label")
		expect(label.textContent ?? "").not.toContain("Captured")
	})

	it("U11 a complete retained capture shows the compact label", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "persisted",
			incidentId: "manual-incident-ok",
			message: "Incident manual-incident-ok captured and persisted (10 bytes).",
		})
		renderHeader()
		await capture()
		await waitFor(() => expect(screen.getByTestId("report-task-problem-status-label").textContent).toContain("Captured"))
	})

	it("U12 the disclosure exposes an accurate expanded state", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: partialCaptureMessage(2),
		})
		renderHeader()
		await capture()
		const disclosure = await screen.findByTestId("report-task-problem-status")
		expect(disclosure.getAttribute("aria-expanded")).toBe("false")
		fireEvent.click(disclosure)
		await waitFor(() => expect(disclosure.getAttribute("aria-expanded")).toBe("true"))
	})
})

// ===========================================================================
// U13 / U14 — the capture REQUEST LIFECYCLE
// ===========================================================================
describe("TEL-05 U13-U14 — the capture request lifecycle", () => {
	it("U13 the SAME mounted capture button is available again after its request settles", async () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): the button must become
		// available again as soon as ITS OWN request settles.
		//
		// No task switch, no header collapse and NO component remounting
		// occur in this witness: the very same mounted button must accept
		// a SECOND capture.
		reportTaskProblem.mockResolvedValueOnce({
			status: "persisted",
			incidentId: "manual-incident-first",
			message: "Incident manual-incident-first captured and persisted (10 bytes).",
		})
		renderHeader()
		const button = screen.getByRole("button", { name: "Report Task Problem" }) as HTMLButtonElement

		await capture()
		// While the request is in flight the button is busy.
		await waitFor(() => expect(button.disabled).toBe(true))
		// ...and it is AVAILABLE AGAIN once the request settles.
		await waitFor(() => expect(button.disabled).toBe(false))
		await waitFor(() => expect(screen.getByTestId("report-task-problem-status-label").textContent).toContain("Captured"))

		// The SAME mounted button accepts a SECOND capture.
		reportTaskProblem.mockResolvedValueOnce({
			status: "persisted",
			incidentId: "manual-incident-second",
			message: "Incident manual-incident-second captured and persisted (12 bytes).",
		})
		fireEvent.click(button)
		await waitFor(() => expect(reportTaskProblem).toHaveBeenCalledTimes(2))
		await waitFor(() =>
			expect(screen.getByTestId("report-task-problem-details-panel").textContent ?? "").toContain("manual-incident-second"),
		)
		// The second capture is the acknowledged one.
		expect(screen.getByTestId("report-task-problem-details-panel").textContent ?? "").not.toContain("manual-incident-first")
	})

	it("U13b the SAME mounted capture button is available again after a FAILED request", async () => {
		reportTaskProblem.mockRejectedValueOnce(new Error("rpc rejected"))
		renderHeader()
		const button = screen.getByRole("button", { name: "Report Task Problem" }) as HTMLButtonElement

		await capture()
		await waitFor(() => expect(button.disabled).toBe(true))
		await waitFor(() => expect(button.disabled).toBe(false))

		// The failure is ACKNOWLEDGED with an EXPLICIT compact label.
		await waitFor(() => expect(screen.getByTestId("report-task-problem-status-label").textContent).toBe("Capture failed"))
	})

	it("U14 a rejected capture RPC maps to an explicit compact failure label", async () => {
		reportTaskProblem.mockRejectedValueOnce(new Error("rpc rejected"))
		renderHeader()
		await capture()
		const label = await screen.findByTestId("report-task-problem-status-label")
		// The compact label states the FAILURE explicitly. It is never
		// the generic "Capture details", and it never claims a capture.
		expect(label.textContent).toBe("Capture failed")
		expect(label.textContent).not.toContain("Captured")
		expect(label.textContent).not.toContain("Capture details")
		// The details carry the same explicit failure.
		expect(screen.getByTestId("report-task-problem-details-panel").textContent ?? "").toContain("Capture failed")
	})

	it("U16 an OLDER response can neither clear nor overwrite a NEWER request's state", () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): THE REQUEST IDENTITY IS THE
		// AUTHORITY ON WHICH REQUEST IS CURRENT.
		//
		// Two requests for the SAME task overlap: the older one is still
		// outstanding when the newer one starts. The older response must
		// be a NO-OP — it may not clear the newer request's pending state
		// and it may not overwrite the newer acknowledgement.
		//
		// This is witnessed at the STORE level because that is where the
		// request identity lives. The component cannot produce two
		// overlapping requests for one task: its button is disabled while
		// its own request is in flight, so the overlap is only reachable
		// across a remount — and a remount rebuilds the local in-flight
		// state from scratch. The STORE is therefore the ONE place where
		// an older response could clear or overwrite a newer request.
		const taskId = "task-overlapping"
		const older = beginIncidentCapture(taskId)
		// The newer request supersedes the older one for this task.
		const newer = beginIncidentCapture(taskId)
		expect(newer.requestId).not.toBe(older.requestId)

		// The OLDER response arrives first.
		settleIncidentCapture(taskId, older.requestId, {
			status: "persisted",
			headline: "Capture retained (older)",
			details: "Capture retained (older)",
		})
		// It neither settled the newer request...
		expect(getIncidentCaptureAcknowledgement(taskId)?.state).toBe("pending")
		// ...nor overwrote it with its own outcome.
		expect(getIncidentCaptureAcknowledgement(taskId)?.headline).toBe("Capturing…")

		// The NEWER response is the one that settles the entry.
		settleIncidentCapture(taskId, newer.requestId, {
			status: "persisted",
			headline: "Capture retained (newer)",
			details: "Capture retained (newer)",
		})
		expect(getIncidentCaptureAcknowledgement(taskId)?.state).toBe("settled")
		expect(getIncidentCaptureAcknowledgement(taskId)?.headline).toBe("Capture retained (newer)")
	})

	it("U17 the capture is attributed to the task observed at CLICK time", () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): CLICK-TIME TASK IDENTITY.
		//
		// The task a capture belongs to is the one the operator was
		// LOOKING AT when they clicked. It is minted BEFORE the request is
		// sent, so a task switch while the request is outstanding cannot
		// re-attribute the capture to the new task.
		const older = beginIncidentCapture(TASK_A)
		// The operator switches to task B and captures there.
		const newer = beginIncidentCapture(TASK_B)
		expect(newer.requestId).not.toBe(older.requestId)

		// Task A's response settles task A's entry...
		settleIncidentCapture(TASK_A, older.requestId, {
			status: "persisted",
			headline: "Capture retained (task A)",
			details: "Capture retained (task A)",
		})
		// ...and task B's entry is untouched and still pending.
		expect(getIncidentCaptureAcknowledgement(TASK_A)?.headline).toBe("Capture retained (task A)")
		expect(getIncidentCaptureAcknowledgement(TASK_B)?.state).toBe("pending")

		settleIncidentCapture(TASK_B, newer.requestId, {
			status: "persisted",
			headline: "Capture retained (task B)",
			details: "Capture retained (task B)",
		})
		expect(getIncidentCaptureAcknowledgement(TASK_B)?.headline).toBe("Capture retained (task B)")
	})

	it("U15c the disclosure state is BOUNDED by the acknowledgements it belongs to", () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): THE PRESENTATION MEMORY
		// STAYS BOUNDED.
		//
		// The disclosure state exists FOR ONE acknowledgement. Opening it
		// for a task that holds no acknowledgement would be presentation
		// state with no subject — and, because such an entry has no
		// acknowledgement to be evicted WITH, it would never be
		// reclaimed. The disclosure set would then grow without bound.
		//
		// So the disclosure set is a SUBSET of the acknowledgement keys:
		// it is bounded by the same MAX_ENTRIES bound as the
		// acknowledgements themselves.
		const orphan = "task-without-acknowledgement"
		expect(getIncidentCaptureAcknowledgement(orphan)).toBeUndefined()
		setIncidentCaptureDisclosureOpen(orphan, true)
		// The orphan disclosure was NEVER retained: it has no subject.
		expect(isIncidentCaptureDisclosureOpen(orphan)).toBe(false)
	})

	it("U15 the disclosure-open state is evicted WITH its acknowledgement", () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): the disclosure state is
		// presentation state FOR ONE acknowledgement. When the
		// acknowledgement is evicted, the disclosure state goes with it.
		const oldest = "task-evicted-0"
		const { requestId } = beginIncidentCapture(oldest)
		settleIncidentCapture(oldest, requestId, {
			status: "persisted",
			headline: "Capture retained (manual-incident-evicted)",
			details: "Capture retained (manual-incident-evicted)",
		})
		setIncidentCaptureDisclosureOpen(oldest, true)
		expect(isIncidentCaptureDisclosureOpen(oldest)).toBe(true)

		// Fill the store past its bound so the OLDEST entry is evicted.
		for (let i = 1; i <= 25; i++) {
			const taskId = `task-evicted-${i}`
			const pending = beginIncidentCapture(taskId)
			settleIncidentCapture(taskId, pending.requestId, {
				status: "persisted",
				headline: `Capture retained (${taskId})`,
				details: `Capture retained (${taskId})`,
			})
		}
		// The acknowledgement is evicted...
		expect(getIncidentCaptureAcknowledgement(oldest)).toBeUndefined()
		// ...and its disclosure state went WITH it. A disclosure that
		// outlives its subject is presentation state with no subject.
		expect(isIncidentCaptureDisclosureOpen(oldest)).toBe(false)
	})

	it("U15b a PENDING request is evicted on the same terms, and its late response is ignored", () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): the PENDING-REQUEST
		// POLICY. A pending request is evicted oldest-first on exactly
		// the same terms as a settled one; its presentation is lost and
		// its late response is IGNORED.
		const oldest = "task-pending-0"
		const { requestId } = beginIncidentCapture(oldest)
		// It stays PENDING: the host has not answered yet.
		expect(getIncidentCaptureAcknowledgement(oldest)?.state).toBe("pending")

		for (let i = 1; i <= 25; i++) {
			const pending = beginIncidentCapture(`task-pending-${i}`)
			settleIncidentCapture(`task-pending-${i}`, pending.requestId, {
				status: "persisted",
				headline: "Capture retained",
				details: "Capture retained",
			})
		}
		// The pending entry was evicted like any other.
		expect(getIncidentCaptureAcknowledgement(oldest)).toBeUndefined()

		// Its LATE response is IGNORED: the entry no longer carries its
		// request identity, so the settle is a no-op and the operator is
		// never shown an acknowledgement for an evicted presentation.
		settleIncidentCapture(oldest, requestId, {
			status: "persisted",
			headline: "Capture retained (late)",
			details: "Capture retained (late)",
		})
		expect(getIncidentCaptureAcknowledgement(oldest)).toBeUndefined()
	})
})
