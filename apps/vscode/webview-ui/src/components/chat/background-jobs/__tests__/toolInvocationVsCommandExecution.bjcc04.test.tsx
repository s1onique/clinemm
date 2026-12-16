/**
 * ACT-CLINEMM-BJCC-04 (W2/W7) — REGRESSION WITNESS for the original incident:
 * a TOOL INVOCATION was presented as "Completed" while the background command
 * it had launched was still RUNNING.
 *
 * The preserved distinction:
 *
 *   TOOL_INVOCATION_COMPLETED     — the command-LAUNCH tool call returned.
 *   BACKGROUND_COMMAND_RUNNING    — the launched CommandJob is still alive.
 *
 * A successful launch does NOT imply the launched command completed, and an
 * execution outcome must never be overwritten by unrelated tool-invocation
 * status.
 *
 * Mock discipline: REAL ChatRowContent + REAL CommandOutputRow. Only
 * `useExtensionState` is mocked so the host per-job projection can be driven
 * externally (mirrors the incumbent BCTCP01 card test).
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ChatRowContent } from "../../ChatRow"

let liveJobStates: Record<string, string> = {}

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		mcpServers: [],
		clineMessages: [],
		vscodeTerminalExecutionMode: "backgroundExec",
		showFeatureTips: false,
		enableCheckpointsSetting: false,
		turnState: { phase: "idle", seq: 0 },
		thinkingPresentation: undefined,
		backgroundEditEnabled: false,
		backgroundCommandRunning: Object.values(liveJobStates).some((s) => s === "running"),
		backgroundCommandJobStates: { ...liveJobStates },
	}),
	__esModule: true,
}))

vi.mock("@/services/grpc-client", () => ({
	FileServiceClient: { openFile: vi.fn(), openIntegratedTerminal: vi.fn() },
	UiServiceClient: { scrollToSettings: vi.fn() },
}))

vi.mock("@/components/chat/chat-view/utils/messageUtils", () => ({
	canRestoreWorkspaceFromMessage: () => false,
}))

function commandRow(jobId: string, commandCompleted: boolean): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: `sleep 600\nOutput:\n{"status":"running","jobId":"${jobId}","elapsedMs":1234,"stdout":""}`,
		commandCompleted,
		commandExecutionDisposition: "backgrounded",
	}
}

function makeProps(message: ClineMessage) {
	return {
		message,
		isExpanded: true,
		onToggleExpand: vi.fn(),
		lastModifiedMessage: message,
		isLast: true,
		onSetQuote: vi.fn(),
		onCancelCommand: vi.fn(),
		inputValue: "",
		sendMessageFromChatRow: undefined,
		onLastRowContentChange: undefined,
	}
}

beforeEach(() => {
	liveJobStates = {}
})

describe("ACT-CLINEMM-BJCC-04 / W2 — invocation outcome vs command execution state", () => {
	it("W2-01 TOOL INVOCATION COMPLETED + BACKGROUND COMMAND RUNNING: the card must NOT read Completed", () => {
		const jobId = "cmd_w2running"
		liveJobStates = { [jobId]: "running" }
		render(<ChatRowContent {...(makeProps(commandRow(jobId, true)) as never)} />)
		// The launch tool call has returned (commandCompleted: true) and the host
		// says the launched job is STILL RUNNING. Presenting "Completed" would be
		// the original incident.
		expect(screen.queryByText("Completed")).toBeNull()
		expect(screen.getByText("Running in background")).toBeTruthy()
	})

	it("W2-02 the running command keeps its Cancel affordance while the invocation is complete", () => {
		const jobId = "cmd_w2cancel"
		liveJobStates = { [jobId]: "running" }
		render(<ChatRowContent {...(makeProps(commandRow(jobId, true)) as never)} />)
		expect(screen.getByRole("button", { name: /cancel/i })).toBeTruthy()
	})

	it("W2-03 a host-terminal outcome replaces the execution state truthfully", () => {
		const jobId = "cmd_w2cancelled"
		liveJobStates = { [jobId]: "cancelled" }
		render(<ChatRowContent {...(makeProps(commandRow(jobId, true)) as never)} />)
		// The exact terminal reason is presented, and the row is no longer
		// presented as a live/background command.
		expect(screen.getByText("Cancelled")).toBeTruthy()
		expect(screen.queryByText("Running in background")).toBeNull()
		expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull()
	})

	it("W2-04 a containment failure is presented as a non-success outcome", () => {
		const jobId = "cmd_w2cf"
		liveJobStates = { [jobId]: "containment_failed" }
		render(<ChatRowContent {...(makeProps(commandRow(jobId, true)) as never)} />)
		expect(screen.getByText(/Containment failed|Run failed/)).toBeTruthy()
		expect(screen.queryByText("Completed")).toBeNull()
	})
})
