/**
 * ACT-CLINEMM-BJCC-06 (W4/W5/W6) — COMMAND CARD ↔ FOOTER CONSISTENCY WITNESSES.
 *
 * The live incident showed a card reading "Completed" while the panel reported
 * a running command, and a footer that said "1 finished in this task" for a
 * session with 24 terminal identities. These witnesses pin the PRESENTATION
 * contract that replaced both:
 *
 *   - the persistent heading "Background commands";
 *   - explicit command terminology with an explicit scope per count;
 *   - running / finished / unknown / pending-delivery are distinct clauses;
 *   - "finished" never implies success;
 *   - unknown outcomes stay unknown;
 *   - the card and the panel agree for the SAME authoritative job identity.
 *
 * Mock discipline: REAL `BackgroundJobPanel` (real pure selector) and REAL
 * `ChatRowContent` + `CommandOutputRow`. Only `useExtensionState` is mocked, so
 * the host snapshot is driven externally exactly as the wire delivers it.
 */
import type { ClineMessage, QueuedPrompt } from "@shared/ExtensionMessage"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ChatRowContent } from "../../ChatRow"
import { BackgroundJobPanel } from "../BackgroundJobPanel"

let jobStates: Record<string, string> = {}
let queuedPrompts: QueuedPrompt[] = []
let turnState: { phase: string; seq: number } | undefined = { phase: "idle", seq: 1 }

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		backgroundCommandJobStates: { ...jobStates },
		backgroundCommandJobOwnerSessionIds: {},
		backgroundCommandActiveSessionId: undefined,
		backgroundCommandRunning: Object.values(jobStates).some((state) => state === "running"),
		queuedPrompts,
		turnState,
		thinkingPresentation: undefined,
		mcpServers: [],
		clineMessages: [],
		vscodeTerminalExecutionMode: "backgroundExec",
		showFeatureTips: false,
		enableCheckpointsSetting: false,
		backgroundEditEnabled: false,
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

/** A backgrounded command row exactly as the producer stamps it. */
function commandRow(jobId: string, command = "bun run check-types"): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: `${command}\nOutput:\n{"status":"running","jobId":"${jobId}","elapsedMs":15001,"stdout":""}`,
		commandCompleted: false,
		commandExecutionDisposition: "backgrounded",
	}
}

/** An ordinary INLINE command row: terminal, no managed job identity. */
function inlineCommandRow(command = "git status --short"): ClineMessage {
	return {
		ts: 2,
		type: "say",
		say: "command",
		text: `${command}\nOutput:\nmodulo.ts`,
		commandCompleted: true,
		commandExecutionDisposition: "executed",
	}
}

function cardProps(message: ClineMessage) {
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

function wake(jobId: string): QueuedPrompt {
	return { id: `wake-${jobId}`, prompt: "terminal wake", delivery: "queue", attachmentCount: 0, jobId }
}

function summaryText(): string {
	return screen.getByTestId("background-job-panel-summary").textContent ?? ""
}

beforeEach(() => {
	jobStates = {}
	queuedPrompts = []
	turnState = { phase: "idle", seq: 1 }
})

describe("ACT-CLINEMM-BJCC-06 / W6 — persistent footer heading and explicit counts", () => {
	it("W6-01 one background command running: persistent heading + running command clause + card agreement", () => {
		const jobId = "cmd_bjcc06running"
		jobStates = { [jobId]: "running" }
		const row = commandRow(jobId)
		render(
			<>
				<BackgroundJobPanel messages={[row]} />
				<ChatRowContent {...(cardProps(row) as never)} />
			</>,
		)
		// The surface names itself, independently of the counts.
		expect(screen.getByTestId("background-job-panel-heading").textContent).toBe("Background commands")
		expect(summaryText()).toContain("1 running command in this session")
		// The card presents the MANAGED execution state, not the launch.
		expect(screen.getByText("Running in background")).toBeTruthy()
		expect(screen.queryByText("Completed")).toBeNull()
		// Exact identity agreement between card and panel.
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		expect(screen.getByTestId("background-job-id").textContent).toBe(jobId)
		expect(screen.getByRole("button", { name: "cancel" })).toBeTruthy()
	})

	it("W6-02 one background command becoming terminal: same rendered row updates and the footer stops claiming it runs", () => {
		const jobId = "cmd_bjcc06terminal"
		jobStates = { [jobId]: "running" }
		const row = commandRow(jobId)
		const panel = render(<BackgroundJobPanel messages={[row]} />)
		expect(summaryText()).toContain("1 running command in this session")

		jobStates = { [jobId]: "exited" }
		panel.rerender(<BackgroundJobPanel messages={[row]} />)
		expect(summaryText()).toContain("1 finished command in this task")
		expect(summaryText()).not.toContain("running")

		// The same card flips to its truthful terminal presentation and loses
		// the Cancel affordance.
		const card = render(<ChatRowContent {...(cardProps(row) as never)} />)
		expect(screen.getByText("Exited — exit code unavailable")).toBeTruthy()
		expect(screen.queryByText("Completed")).toBeNull()
		expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull()
		card.unmount()
	})

	it("W6-03 multiple mixed terminal outcomes: one finished clause, outcome labels kept distinct, none reads Completed", () => {
		jobStates = {
			cmd_mixexited: "exited",
			cmd_mixcancelled: "cancelled",
			cmd_mixcontainment: "containment_failed",
		}
		const messages = [commandRow("cmd_mixexited"), commandRow("cmd_mixcancelled"), commandRow("cmd_mixcontainment")]
		render(<BackgroundJobPanel messages={messages} />)
		expect(summaryText()).toContain("3 finished commands in this task")
		// "finished" is the boundary, never the outcome.
		expect(summaryText()).not.toContain("success")

		for (const message of messages) {
			const card = render(<ChatRowContent {...(cardProps(message) as never)} />)
			expect(screen.queryByText("Completed")).toBeNull()
			card.unmount()
		}
	})

	it("W6-04 unknown execution outcome: kept visibly unknown, never counted as finished", () => {
		const jobId = "cmd_bjcc06unknown"
		jobStates = { [jobId]: "unrecognised_host_state" }
		const row = commandRow(jobId)
		render(
			<>
				<BackgroundJobPanel messages={[row]} />
				<ChatRowContent {...(cardProps(row) as never)} />
			</>,
		)
		expect(summaryText()).toContain("1 command with unknown outcome")
		expect(summaryText()).not.toContain("finished")
		expect(screen.getByText("Execution status unavailable")).toBeTruthy()
		expect(screen.queryByText("Completed")).toBeNull()
	})

	it("W6-05 task completed with retained terminal rows: rows stay listed and the footer does not restate task completion", () => {
		turnState = { phase: "completed", seq: 9 }
		jobStates = { cmd_retained: "exited" }
		const row = commandRow("cmd_retained")
		render(<BackgroundJobPanel messages={[row]} />)
		// The terminal command row is RETAINED and still counted.
		expect(summaryText()).toContain("1 finished command in this task")
		// The command surface never restates the authoritative TASK completion.
		expect(summaryText()).not.toContain("Completed")
		expect(screen.getByTestId("background-job-panel-heading").textContent).toBe("Background commands")
	})

	it("W6-06 an ordinary INLINE command is not part of the background-command population", () => {
		const jobId = "cmd_bjcc06onlybg"
		jobStates = { [jobId]: "running" }
		const background = commandRow(jobId)
		const inline = inlineCommandRow()
		render(<BackgroundJobPanel messages={[background, inline]} />)
		// The background population is exactly the managed job: the inline row
		// contributes no identity and no count.
		expect(summaryText()).toContain("1 running command in this session")
		expect(summaryText()).not.toContain("finished")
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		expect(screen.getAllByTestId("background-job-id").map((node) => node.textContent)).toEqual([jobId])
	})

	it("W6-07 the SAME managed job is represented consistently in the command card and in the footer rows", () => {
		const jobId = "cmd_bjcc06samejob"
		jobStates = { [jobId]: "running" }
		const row = commandRow(jobId)
		render(
			<>
				<BackgroundJobPanel messages={[row]} onCancelCommand={vi.fn()} />
				<ChatRowContent {...(cardProps(row) as never)} />
			</>,
		)
		// The panel row publishes the EXACT host identity and offers its own
		// Cancel affordance for that same identity ...
		fireEvent.click(screen.getByTestId("background-job-panel-toggle"))
		expect(screen.getByTestId("background-job-id").textContent).toBe(jobId)
		expect(screen.getByTestId("background-job-cancel").getAttribute("aria-label")).toContain(jobId)
		// ... the card carries the same managed state and its own Cancel control,
		// whose request path resolves the identity from the command payload.
		expect(screen.getByText("Running in background")).toBeTruthy()
		expect(screen.getByRole("button", { name: "cancel" })).toBeTruthy()
		expect(screen.getByTestId("background-job-state").textContent).toBe("Running")
	})

	it("W6-08 a queued terminal wake is never presented as a running command", () => {
		const jobId = "cmd_bjcc06wake"
		jobStates = { [jobId]: "exited" }
		queuedPrompts = [wake(jobId)]
		render(<BackgroundJobPanel messages={[commandRow(jobId)]} />)
		expect(summaryText()).toContain("1 finished command in this task")
		expect(summaryText()).toContain("1 pending delivery entry")
		expect(summaryText()).not.toContain("running")
	})
})
