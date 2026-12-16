/**
 * ACT-CLINEMM-BJCC-04 (W7) — component interaction witnesses for the
 * background-job panel.
 *
 * REAL component + REAL projection. Only `useExtensionState` is mocked, so the
 * host authority snapshot can be driven externally exactly as the wire would
 * deliver it (the same discipline the incumbent
 * `background-command-terminal-card-projection.bctcp01.test.tsx` uses).
 */
import type { ClineMessage, QueuedPrompt } from "@shared/ExtensionMessage"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundJobPanel } from "../BackgroundJobPanel"

let jobStates: Record<string, string> = {}
let queuedPrompts: QueuedPrompt[] = []
let turnState: { phase: string; seq: number } | undefined = { phase: "idle", seq: 1 }
let thinkingPresentation: { modelStreaming: boolean; source: "shadow"; seq: number } | undefined

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		backgroundCommandJobStates: { ...jobStates },
		queuedPrompts,
		turnState,
		thinkingPresentation,
	}),
	__esModule: true,
}))

function commandRow(jobId: string, command = "sleep 600"): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: `${command}\nOutput:\n{"status":"running","jobId":"${jobId}","elapsedMs":1,"stdout":""}`,
		commandCompleted: false,
		commandExecutionDisposition: "backgrounded",
	}
}

function wake(jobId: string): QueuedPrompt {
	return { id: `wake-${jobId}`, prompt: "terminal wake", delivery: "queue", attachmentCount: 0, jobId }
}

beforeEach(() => {
	jobStates = {}
	queuedPrompts = []
	turnState = { phase: "idle", seq: 1 }
	thinkingPresentation = undefined
})

describe("BJCC-04 / W1 — panel rendering", () => {
	it("renders nothing when the host publishes no background facts", () => {
		const { container } = render(<BackgroundJobPanel messages={[]} />)
		expect(container.firstChild).toBeNull()
	})

	it("collapsed summary states running + task-scoped terminal + pending delivery counts", () => {
		jobStates = { cmd_a: "running", cmd_b: "exited" }
		queuedPrompts = [wake("cmd_b")]
		render(<BackgroundJobPanel messages={[commandRow("cmd_a"), commandRow("cmd_b")]} />)
		const toggle = screen.getByTestId("background-job-panel-toggle")
		expect(toggle.textContent).toContain("1 running command in this session")
		expect(toggle.textContent).toContain("1 finished command in this task")
		expect(toggle.textContent).toContain("1 pending delivery")
	})

	it("expands to rows and keeps running jobs ahead of terminal jobs", () => {
		jobStates = { cmd_done: "exited", cmd_live: "running" }
		render(<BackgroundJobPanel messages={[commandRow("cmd_done"), commandRow("cmd_live")]} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		const ids = screen.getAllByTestId("background-job-id").map((node) => node.textContent)
		expect(ids[0]).toBe("cmd_live")
		expect(ids).toContain("cmd_done")
	})

	it("renders textual state for mixed terminal outcomes", () => {
		jobStates = { cmd_ok: "exited", cmd_stop: "cancelled", cmd_cf: "containment_failed" }
		render(<BackgroundJobPanel messages={[commandRow("cmd_ok"), commandRow("cmd_stop"), commandRow("cmd_cf")]} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		const states = screen.getAllByTestId("background-job-state").map((node) => node.textContent)
		expect(states).toContain("Exited — exit code unavailable")
		expect(states).toContain("Cancelled")
		expect(states).toContain("Containment failed — execution shutdown unconfirmed")
	})
})

describe("BJCC-04 / W4 — operator controls", () => {
	it("CANCEL dispatches the EXACT authorized job identity and does not optimistically settle", () => {
		jobStates = { cmd_live: "running" }
		const onCancel = vi.fn()
		render(<BackgroundJobPanel messages={[commandRow("cmd_live")]} onCancelCommand={onCancel} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		fireEvent.click(screen.getByTestId("background-job-cancel"))
		expect(onCancel).toHaveBeenCalledWith("cmd_live")
		// No local mutation of execution truth: the pill still reads the HOST state.
		expect(screen.getByTestId("background-job-state").textContent).toBe("Running")
	})

	it("CANCEL is NOT offered for a terminal job (no invalid cancellation request)", () => {
		jobStates = { cmd_done: "exited" }
		const onCancel = vi.fn()
		render(<BackgroundJobPanel messages={[commandRow("cmd_done")]} onCancelCommand={onCancel} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		expect(screen.queryByTestId("background-job-cancel")).toBeNull()
		expect(onCancel).not.toHaveBeenCalled()
	})

	it("INSPECT reveals bounded detail without any settlement action", () => {
		jobStates = { cmd_done: "cancelled" }
		render(<BackgroundJobPanel messages={[commandRow("cmd_done")]} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		fireEvent.click(screen.getByTestId("background-job-row-toggle"))
		const detail = screen.getByTestId("background-job-detail")
		expect(detail.textContent).toContain("Exit code unavailable")
		expect(detail.textContent).toContain("Elapsed")
		// BJCC-04-C1 (W2): elapsed time now comes from the host's OWN reported
		// `elapsedMs` in the structured command envelope, and says so. It is never
		// computed from a timer and it is never fabricated.
		// BJCC-05 (W3.6): the value is labelled as measured AT PUBLICATION and is
		// explicitly NOT a final execution duration.
		expect(detail.textContent).toContain("measured at publication")
		expect(detail.textContent).toContain("not a final duration")
		// Inspection exposes NO consume/settle/complete affordance.
		expect(screen.queryByRole("button", { name: /consume|settle|complete/i })).toBeNull()
	})
})

describe("BJCC-04 / W6 — no foreign rows leak into the active projection", () => {
	it("a terminal job from another task/session is not rendered", () => {
		jobStates = { cmd_foreign: "containment_failed", cmd_mine: "exited" }
		render(<BackgroundJobPanel messages={[commandRow("cmd_mine")]} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		const ids = screen.getAllByTestId("background-job-id").map((node) => node.textContent)
		expect(ids).toEqual(["cmd_mine"])
	})

	it("a task change removes the previous task's terminal rows", () => {
		jobStates = { cmd_old: "exited", cmd_new: "exited" }
		const { rerender } = render(<BackgroundJobPanel messages={[commandRow("cmd_old")]} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		expect(screen.getAllByTestId("background-job-id").map((n) => n.textContent)).toEqual(["cmd_old"])
		rerender(<BackgroundJobPanel messages={[commandRow("cmd_new")]} />)
		expect(screen.getAllByTestId("background-job-id").map((n) => n.textContent)).toEqual(["cmd_new"])
	})
})

describe("BJCC-04 / W3 + W5 — activity and grouping rendered from the projection", () => {
	it("NINE QUEUED TERMINAL WAKES render the truthful grouped line", () => {
		jobStates = { cmd_x: "exited" }
		queuedPrompts = Array.from({ length: 9 }, (_, i) => wake(`cmd_w${i}`))
		turnState = { phase: "completed", seq: 9 }
		render(<BackgroundJobPanel messages={[commandRow("cmd_x")]} />)
		const toggle = screen.getByTestId("background-job-panel-toggle")
		expect(toggle.textContent).toContain("9 pending delivery")
		// A completion with undelivered background results is NOT presented as Completed.
		expect(screen.getByTestId("background-job-activity").textContent).not.toContain("Completed")
		expect(screen.getByTestId("background-job-activity").textContent).toContain("Background results pending")
	})

	it("GENERATING plus running jobs shows both facts distinctly", () => {
		jobStates = { cmd_live: "running" }
		turnState = { phase: "streaming", seq: 2 }
		thinkingPresentation = { modelStreaming: true, source: "shadow", seq: 2 }
		render(<BackgroundJobPanel messages={[commandRow("cmd_live")]} />)
		const activity = screen.getByTestId("background-job-activity")
		expect(activity.textContent).toContain("Generating")
		expect(activity.textContent).toContain("1 background command running")
	})
})
