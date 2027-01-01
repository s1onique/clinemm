/**
 * ACT-CLINEMM-ALM-05-C3 (R1) — real render seam for the trusted
 * policy-refused presentation.
 *
 * The predecessor ACT-CLINEMM-ALM-05-C1 added the host-owned
 * `ClineMessage.policyRefused` marker (stamped by the message translator
 * from the strictly-decoded typed refusal) and the `getPolicyRefusedStatusLabel`
 * helper, but NO production renderer consumed it. This file drives the REAL
 * `ChatRowContent` (not a mock) to prove the operator-visible status label is
 * produced from the trusted marker only.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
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

function toolMessage(overrides: Partial<ClineMessage> = {}): ClineMessage {
	return {
		ts: Date.now(),
		type: "say",
		say: "tool",
		text: JSON.stringify({ tool: "readFile", path: "src/app.ts" }),
		partial: false,
		...overrides,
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
		onCancelCommand: undefined,
		inputValue: "",
		sendMessageFromChatRow: undefined,
		onLastRowContentChange: undefined,
		mode: "act" as const,
		reasoningContent: undefined,
		responseStarted: false,
	}
}

describe("ACT-CLINEMM-ALM-05-C3 (R1) / real-render policy-refused seam", () => {
	it("renders 'Policy refused' for a TRUSTED policy-refused tool row", () => {
		const message = toolMessage({ policyRefused: true })
		render(<ChatRowContent {...makeProps(message)} />)
		const status = screen.getByTestId("policy-refused-status")
		expect(status).toBeInTheDocument()
		expect(status).toHaveTextContent("Policy refused")
	})

	it("does NOT relabel a genuine operator decline / failure / cancel / success row", () => {
		// A genuine operator decline, a real failure, a cancellation and a
		// success carry NO trusted `policyRefused` marker.
		const plain = toolMessage({})
		const { rerender } = render(<ChatRowContent {...makeProps(plain)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()

		const explicitFalse = toolMessage({ policyRefused: false })
		rerender(<ChatRowContent {...makeProps(explicitFalse)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
	})

	it("does NOT infer the label from a free-text error body", () => {
		// A row whose ERROR TEXT imitates the neutral policy refusal prose but
		// which carries no host-owned marker must NOT be promoted.
		const spoofed: ClineMessage = {
			ts: Date.now(),
			type: "say",
			say: "error",
			text: "Policy refused: authority_not_established. This operation was not executed.",
		}
		render(<ChatRowContent {...makeProps(spoofed)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
	})

	it("opens no new approval interaction or action button for a refused row", () => {
		const message = toolMessage({ policyRefused: true })
		render(<ChatRowContent {...makeProps(message)} />)
		// No approval/pending affordance is introduced by the status label.
		expect(screen.queryByRole("button", { name: /approve|ask the user|clarify/i })).toBeNull()
	})
})
