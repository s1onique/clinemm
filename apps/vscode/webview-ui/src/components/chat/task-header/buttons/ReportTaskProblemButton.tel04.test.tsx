/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W4).
 *
 * The RENDERER witnesses for the capture acknowledgement.
 *
 * WHAT IS QUALIFIED HERE
 * ----------------------
 *
 * The button is a PASSIVE renderer of the host's authoritative
 * acknowledgement. These witnesses pin that at the DOM seam:
 *
 *   A-01  a COMPLETE capture keeps the existing operator-facing
 *         phrasing, "Capture retained (id)".
 *   A-02  an INCOMPLETE capture renders the HOST's headline verbatim,
 *         including the gap count the host computed — the component
 *         never counts gaps itself.
 *   A-03  the FULL gap report is inspectable from the acknowledgement.
 *   A-04  a persistence FAILURE is reported as a failure with the
 *         host's reason, and never as a success.
 *   A-05  the component derives no loss classification: it renders the
 *         host's text unchanged.
 */
import { render, screen, waitFor } from "@testing-library/react"
import type { PropsWithChildren } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const reportTaskProblem = vi.fn()

vi.mock("@/services/grpc-client", () => ({
	UiServiceClient: {
		reportTaskProblem: (...args: unknown[]) => reportTaskProblem(...args),
	},
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		currentTaskItem: { id: "task-tel04-w4" },
		diagnosticStatus: undefined,
	}),
}))

// The EXISTING tooltip primitive is mocked so its content renders inline,
// the same convention the neighbouring task-header renderer tests use.
vi.mock("@/components/ui/tooltip", () => ({
	Tooltip: ({ children }: PropsWithChildren) => <>{children}</>,
	TooltipContent: ({ children }: PropsWithChildren) => <div data-testid="tooltip-content">{children}</div>,
	TooltipTrigger: ({ children }: PropsWithChildren) => <>{children}</>,
}))

// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W2.1): the
// acknowledgement is no longer rendered by the CAPTURE BUTTON itself —
// the compact indicator and the details panel are rendered by
// `IncidentCaptureStatus`, which `TaskHeader` places OUTSIDE the
// task-header title element (so the disclosure is independent of the
// header toggle).
//
// The composition is therefore rendered here exactly as `TaskHeader`
// renders it. The assertions of this predecessor suite are unchanged:
// they still require the HOST's statement to be rendered verbatim and
// still forbid the component from adding a loss classification.
import IncidentCaptureStatus from "../IncidentCaptureStatus"
import { resetIncidentCaptureAcknowledgements } from "../incidentCaptureAcknowledgementStore"
import ReportTaskProblemButton from "./ReportTaskProblemButton"

const TASK_ID = "task-tel04-w4"

const renderComposition = () =>
	render(
		<>
			<ReportTaskProblemButton />
			<IncidentCaptureStatus taskId={TASK_ID} />
		</>,
	)

const clickAndSettle = async () => {
	screen.getByRole("button", { name: "Report Task Problem" }).click()
}

// ACT-CLINEMM-TEL-05: the acknowledgement lives in the task-scoped
// store, so it is reset between witnesses (the store is bounded and
// session-scoped by design).
beforeEach(() => {
	resetIncidentCaptureAcknowledgements()
})

describe("TEL-04 W4 — the acknowledgement renders the HOST's statement", () => {
	it("A-01 a COMPLETE capture keeps the existing phrasing", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "persisted",
			incidentId: "manual-incident-complete",
			message: "Incident manual-incident-complete captured and persisted (900 bytes).",
		})
		renderComposition()
		await clickAndSettle()
		await waitFor(() =>
			expect(screen.getByTestId("report-task-problem-acknowledgement").textContent).toContain(
				"Capture retained (manual-incident-complete)",
			),
		)
	})

	it("A-02 an INCOMPLETE capture renders the HOST's gap count verbatim", async () => {
		const hostGapReport = [
			"Capture retained with 3 gaps (manual-incident-gaps). Persisted (1500 bytes).",
			"",
			"reconciliation_timeline: ENABLED_NO_EVENTS; identity scope EXACT_SUBJECT; 0 of 0 retained records; reason: unknown; no record loss established.",
			"phase_writers: ENABLED_NO_EVENTS; identity scope TASK_SCOPED; 0 of 0 retained records; reason: no_identity; no record loss established.",
			"continuation_summary: ENABLED_NO_EVENTS; identity scope TASK_SCOPED; 0 of 0 retained records; reason: no_identity; no record loss established.",
		].join("\n")
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: hostGapReport,
		})
		renderComposition()
		await clickAndSettle()
		// The headline IS the host's first line: the count is never
		// recomputed by the component.
		await waitFor(() =>
			expect(screen.getByTestId("report-task-problem-acknowledgement").textContent).toContain(
				"Capture retained with 3 gaps (manual-incident-gaps)",
			),
		)
	})

	it("A-03 the FULL gap report is inspectable from the acknowledgement", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-gaps",
			message: [
				"Capture retained with 1 gap (manual-incident-gaps). Persisted (12 bytes).",
				"",
				"phase_writers: ENABLED_NO_EVENTS; identity scope TASK_SCOPED; 0 of 2 retained records; reason: no_identity; no record loss established.",
			].join("\n"),
		})
		renderComposition()
		await clickAndSettle()
		await waitFor(() => expect(screen.getByTestId("report-task-problem-gap-report")).toBeTruthy())
		const report = screen.getByTestId("report-task-problem-gap-report").textContent ?? ""
		expect(report).toContain("phase_writers")
		expect(report).toContain("reason: no_identity")
		expect(report).toContain("no record loss established")
	})

	it("A-04 a persistence FAILURE is never rendered as a success", async () => {
		reportTaskProblem.mockResolvedValueOnce({
			status: "persistence_failed",
			incidentId: "manual-incident-failed",
			message: "the durable store refused the snapshot",
		})
		renderComposition()
		await clickAndSettle()
		await waitFor(() => {
			const text = screen.getByTestId("report-task-problem-acknowledgement").textContent ?? ""
			expect(text).toContain("Capture failed:")
			expect(text).toContain("the durable store refused the snapshot")
			expect(text).not.toContain("Capture retained")
		})
	})

	it("A-05 the component adds no loss classification of its own", async () => {
		// The host states NO record loss. The component must not add one.
		reportTaskProblem.mockResolvedValueOnce({
			status: "partial_capture",
			incidentId: "manual-incident-x",
			message: [
				"Capture retained with 1 gap (manual-incident-x). Persisted (1 bytes).",
				"",
				"phase_writers: ENABLED_NO_EVENTS; identity scope TASK_SCOPED; 0 of 1 retained records; reason: no_identity; no record loss established.",
			].join("\n"),
		})
		renderComposition()
		await clickAndSettle()
		await waitFor(() => expect(screen.getByTestId("report-task-problem-gap-report")).toBeTruthy())
		const report = screen.getByTestId("report-task-problem-gap-report").textContent ?? ""
		expect(report).not.toContain("record loss established;")
	})
})

describe("TEL-04 CORRECTION-01 W2 — EVERY capture response status has its own truthful wording", () => {
	const acknowledges = async (response: { status: string; incidentId: string; message: string }): Promise<string> => {
		reportTaskProblem.mockResolvedValueOnce(response)
		renderComposition()
		await clickAndSettle()
		await waitFor(() => expect(screen.getByTestId("report-task-problem-acknowledgement")).toBeTruthy())
		return screen.getByTestId("report-task-problem-acknowledgement").textContent ?? ""
	}

	it("S-01 `persisted` is the ONLY status that claims a retained capture", async () => {
		const text = await acknowledges({
			status: "persisted",
			incidentId: "manual-incident-ok",
			message: "Incident manual-incident-ok captured and persisted (10 bytes).",
		})
		expect(text).toContain("Capture retained (manual-incident-ok)")
	})

	it("S-02 `partial_capture` renders the host headline, never a bare success", async () => {
		const text = await acknowledges({
			status: "partial_capture",
			incidentId: "manual-incident-partial",
			message: "Capture retained with 2 gaps (manual-incident-partial). Persisted (5 bytes).",
		})
		expect(text).toContain("Capture retained with 2 gaps (manual-incident-partial).")
	})

	it("S-03 `persistence_failed` is a failure, never a success", async () => {
		const text = await acknowledges({
			status: "persistence_failed",
			incidentId: "manual-incident-fail",
			message: "the durable store refused the snapshot",
		})
		expect(text).toContain("Capture failed:")
		expect(text).not.toContain("Capture retained")
	})

	it("S-04 `snapshot_acquired` is NOT durable and never claims retention", async () => {
		const text = await acknowledges({
			status: "snapshot_acquired",
			incidentId: "manual-incident-memory",
			message: "Incident manual-incident-memory sealed in memory.",
		})
		expect(text).toContain("Capture NOT durable:")
		expect(text).not.toContain("Capture retained")
	})

	it("S-05 `capture_initiated` is NOT retention", async () => {
		const text = await acknowledges({
			status: "capture_initiated",
			incidentId: "manual-incident-started",
			message: "capture initiated",
		})
		expect(text).toContain("Capture started but not retained:")
		expect(text).not.toContain("Capture retained")
	})

	it("S-06 an UNRECOGNIZED status is never a success", async () => {
		const text = await acknowledges({
			status: "some_future_status",
			incidentId: "manual-incident-unknown",
			message: "host said something unexpected",
		})
		expect(text).toContain("Capture outcome unrecognized (some_future_status):")
		expect(text).not.toContain("Capture retained")
	})
})
