/**
 * ACT-CLINEMM-ALM-05-C4 (W1) — actual component witness for the incumbent
 * `CodeAccordian` expansion-prop contract on the two per-tool switch bodies
 * named by C4-P1-01 (`editedExistingFile` fallback and `fileDeleted`), plus
 * conservation of the C3 trusted `Policy refused` presentation.
 *
 * The witness drives the REAL `ChatRowContent`. The observed property is the
 * actual child contract of `CodeAccordian`: its header button carries
 * `aria-label="Collapse code block"` when `isExpanded` is true and
 * `aria-label="Expand code block"` when `isExpanded` is false/absent. That
 * label is produced by `CodeAccordian` from the `isExpanded` prop that
 * `ChatRowContent` passes down, so dropping the prop changes the observed
 * label even when the row itself is expanded.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { ChatRowContent } from "../ChatRow"

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		mcpServers: [],
		clineMessages: [],
		vscodeTerminalExecutionMode: "vscodeTerminal",
		showFeatureTips: false,
		enableCheckpointsSetting: false,
		backgroundEditEnabled: false,
		turnState: { phase: "idle", seq: 0 },
		thinkingPresentation: undefined,
	}),
	__esModule: true,
}))

vi.mock("@/services/grpc-client", () => ({
	FileServiceClient: { openFile: vi.fn(), openFileRelativePath: vi.fn(), openIntegratedTerminal: vi.fn() },
	UiServiceClient: { scrollToSettings: vi.fn(), openUrl: vi.fn() },
}))

vi.mock("@/context/ClineAuthContext", () => ({
	useClineAuth: () => ({ clineUser: undefined }),
	useClineSignIn: () => ({ isLoginLoading: false, authStatusMessage: undefined, handleSignIn: vi.fn() }),
	__esModule: true,
}))

function toolMessage(tool: Record<string, unknown>, overrides: Partial<ClineMessage> = {}): ClineMessage {
	return {
		ts: Date.now(),
		type: "say",
		say: "tool",
		text: JSON.stringify(tool),
		partial: false,
		...overrides,
	}
}

function makeProps(message: ClineMessage, isExpanded: boolean) {
	return {
		message,
		isExpanded,
		onToggleExpand: vi.fn(),
		lastModifiedMessage: message,
		isLast: true,
		onSetQuote: vi.fn(),
		onCancelCommand: undefined,
		inputValue: "",
		sendMessageFromChatRow: undefined,
		onLastRowContentChange: undefined,
		mode: "act" as const,
		reasoningContent: undefined,
		responseStarted: false,
	}
}

const fileDeletedRow = () => toolMessage({ tool: "fileDeleted", path: "src/removed.ts", content: "-const gone = 1" })

const editedExistingFileFallbackRow = () =>
	toolMessage({
		tool: "editedExistingFile",
		path: "src/edited.ts",
		content: "*** Begin Patch\n*** Update File: src/edited.ts\n@@\n-old\n+new\n*** End Patch",
	})

describe("ACT-CLINEMM-ALM-05-C4 (W1) / incumbent CodeAccordian expansion contract", () => {
	it("fileDeleted row conveys isExpanded to its CodeAccordian in both states", () => {
		const message = fileDeletedRow()
		const { rerender } = render(<ChatRowContent {...makeProps(message, true)} />)
		expect(screen.getByRole("button", { name: "Collapse code block" })).toBeInTheDocument()

		rerender(<ChatRowContent {...makeProps(message, false)} />)
		expect(screen.getByRole("button", { name: "Expand code block" })).toBeInTheDocument()
	})

	it("editedExistingFile fallback CodeAccordian conveys isExpanded in both states", () => {
		const message = editedExistingFileFallbackRow()
		const { rerender } = render(<ChatRowContent {...makeProps(message, true)} />)
		expect(screen.getByRole("button", { name: "Collapse code block" })).toBeInTheDocument()

		rerender(<ChatRowContent {...makeProps(message, false)} />)
		expect(screen.getByRole("button", { name: "Expand code block" })).toBeInTheDocument()
	})

	it("keeps the ordinary row expansion control wired for both rows", () => {
		const deleted = fileDeletedRow()
		const props = makeProps(deleted, true)
		const { unmount } = render(<ChatRowContent {...props} />)
		fireEvent.click(screen.getByRole("button", { name: "Collapse code block" }))
		expect(props.onToggleExpand).toHaveBeenCalledTimes(1)
		unmount()

		const edited = editedExistingFileFallbackRow()
		const editedProps = makeProps(edited, true)
		render(<ChatRowContent {...editedProps} />)
		fireEvent.click(screen.getByRole("button", { name: "Collapse code block" }))
		expect(editedProps.onToggleExpand).toHaveBeenCalledTimes(1)
	})
})

describe("ACT-CLINEMM-ALM-05-C4 (W1) / C3 trusted-refusal presentation conserved", () => {
	it("renders Policy refused from the trusted marker and keeps the expansion contract", () => {
		const message = toolMessage(
			{ tool: "fileDeleted", path: "src/removed.ts", content: "-const gone = 1" },
			{ policyRefused: true },
		)
		render(<ChatRowContent {...makeProps(message, false)} />)

		expect(screen.getByTestId("policy-refused-status")).toHaveTextContent("Policy refused")
		// The trusted status line neither drops nor relocates the incumbent
		// expansion prop: the collapsed row still reports the collapsed state.
		expect(screen.getByRole("button", { name: "Expand code block" })).toBeInTheDocument()
		// No approval / pending affordance is introduced by the status label.
		expect(screen.queryByRole("button", { name: /approve|ask the user|clarify/i })).toBeNull()
	})

	it("does not relabel an unmarked row and does not promote spoofed free text", () => {
		const plain = fileDeletedRow()
		const { rerender, unmount } = render(<ChatRowContent {...makeProps(plain, true)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()

		const explicitFalse: ClineMessage = { ...fileDeletedRow(), policyRefused: false }
		rerender(<ChatRowContent {...makeProps(explicitFalse, true)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
		// The error row is a distinct incumbent render branch; mount it fresh.
		unmount()

		const spoofed: ClineMessage = {
			ts: Date.now(),
			type: "say",
			say: "error",
			text: "Policy refused: authority_not_established. This operation was not executed.",
		}
		render(<ChatRowContent {...makeProps(spoofed, true)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
	})
})
