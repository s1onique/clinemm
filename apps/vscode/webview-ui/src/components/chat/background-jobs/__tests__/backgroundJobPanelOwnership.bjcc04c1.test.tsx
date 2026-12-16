/**
 * ACT-CLINEMM-BJCC-04-C1 (W1/W3) — COMPONENT-LEVEL OWNERSHIP AND CONTROL WITNESSES.
 *
 * REAL `BackgroundJobPanel` + REAL selector. Only `useExtensionState` is
 * substituted (the incumbent discipline for NON-connected witnesses); the
 * connected host→webview chain has its own witness.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundJobPanel } from "../BackgroundJobPanel"

let jobStates: Record<string, string> = {}
let ownerSessionIds: Record<string, string> = {}
let activeSessionId: string | undefined = "session-a"

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		backgroundCommandJobStates: { ...jobStates },
		backgroundCommandJobOwnerSessionIds: { ...ownerSessionIds },
		backgroundCommandActiveSessionId: activeSessionId,
		queuedPrompts: [],
		turnState: { phase: "idle", seq: 1 },
		thinkingPresentation: undefined,
	}),
	__esModule: true,
}))

function commandRow(jobId: string): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: `sleep 600\nOutput:\n{"status":"running","jobId":"${jobId}","elapsedMs":1,"stdout":""}`,
		commandCompleted: false,
		commandExecutionDisposition: "backgrounded",
	}
}

beforeEach(() => {
	jobStates = {}
	ownerSessionIds = {}
	activeSessionId = "session-a"
})

describe("BJCC-04-C1 / W1 — operator controls follow ownership", () => {
	it("OWN_RUNNING_JOB_CANCEL_ALLOWED: Cancel dispatches the EXACT authorized identity", () => {
		jobStates = { cmd_own: "running" }
		ownerSessionIds = { cmd_own: "session-a" }
		const onCancel = vi.fn()
		render(<BackgroundJobPanel messages={[commandRow("cmd_own")]} onCancelCommand={onCancel} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		fireEvent.click(screen.getByTestId("background-job-cancel"))
		expect(onCancel).toHaveBeenCalledWith("cmd_own")
	})

	it("FOREIGN_UNAUTHORIZED_CANCEL_REJECTED: no row and no control for a foreign job", () => {
		jobStates = { cmd_foreign: "running" }
		ownerSessionIds = { cmd_foreign: "session-b" }
		const onCancel = vi.fn()
		const { container } = render(<BackgroundJobPanel messages={[commandRow("cmd_foreign")]} onCancelCommand={onCancel} />)
		// A foreign-only projection renders NOTHING: no row, no summary claim of
		// ownership, and no cancellation control.
		expect(container.firstChild).toBeNull()
		expect(screen.queryByTestId("background-job-id")).toBeNull()
		expect(screen.queryByTestId("background-job-cancel")).toBeNull()
		expect(onCancel).not.toHaveBeenCalled()
	})

	it("FOREIGN_ROW_CONSERVATION: the exclusion stays VISIBLE when the panel has other content", () => {
		jobStates = { cmd_foreign: "running", cmd_own: "running" }
		ownerSessionIds = { cmd_foreign: "session-b", cmd_own: "session-a" }
		render(<BackgroundJobPanel messages={[commandRow("cmd_own")]} onCancelCommand={vi.fn()} />)
		const toggle = screen.getByTestId("background-job-panel-toggle")
		expect(toggle.textContent).toContain("1 running")
		expect(toggle.textContent).toContain("1 from another session")
		fireEvent.click(toggle)
		expect(screen.getAllByTestId("background-job-id").map((n) => n.textContent)).toEqual(["cmd_own"])
	})

	it("TERMINAL_CANCEL_NOT_OFFERED: a terminal job exposes no cancellation request", () => {
		jobStates = { cmd_done: "exited" }
		ownerSessionIds = { cmd_done: "session-a" }
		const onCancel = vi.fn()
		render(<BackgroundJobPanel messages={[commandRow("cmd_done")]} onCancelCommand={onCancel} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		expect(screen.getByTestId("background-job-id").textContent).toBe("cmd_done")
		expect(screen.queryByTestId("background-job-cancel")).toBeNull()
		expect(onCancel).not.toHaveBeenCalled()
	})

	it("CANCEL_REQUEST_NO_OPTIMISTIC_SETTLEMENT: the pill keeps the HOST state after the request", () => {
		jobStates = { cmd_own: "running" }
		ownerSessionIds = { cmd_own: "session-a" }
		const onCancel = vi.fn()
		render(<BackgroundJobPanel messages={[commandRow("cmd_own")]} onCancelCommand={onCancel} />)
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		fireEvent.click(screen.getByTestId("background-job-cancel"))
		expect(onCancel).toHaveBeenCalledTimes(1)
		expect(screen.getByTestId("background-job-state").textContent).toBe("Running")
		expect(screen.getAllByTestId("background-job-cancel")).toHaveLength(1)
	})
})
