/**
 * ACT-CLINEMM-ALM-05-C6 (W2a / Q01) — the ACTUAL renderer on the GENUINELY
 * produced row.
 *
 * The row rendered here is NOT hand-written and NOT a synthetic refusal: it is
 * the exact serialization the production chain emitted for a GENUINE evaluated
 * host decision —
 *   real Learn/Elm authority gate -> AgentRuntime (executor never started)
 *     -> runtime-emitted tool-finished event -> real RuntimeEventAdapter
 *     -> real translateSessionEvent -> this ClineMessage.
 * The extension-side witness
 * (apps/vscode/src/sdk/__tests__/alm05c6.q01-real-host-decision.test.ts) binds
 * the live translator output to this shared artifact (modulo `ts`), so either
 * a lost translator projection or a missing renderer consumer is observable.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ChatRowContent } from "../ChatRow"
import genuineRefusedRow from "./alm05c6.genuine-host-decision-refused-row.json"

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

const genuineRow = (): ClineMessage => genuineRefusedRow as ClineMessage

describe("ACT-CLINEMM-ALM-05-C6 (W2a) / renderer on the genuine host-decision row", () => {
	it("renders exactly one neutral 'Policy refused' status with truthful no-start, no false Completed and no approval affordance", () => {
		render(<ChatRowContent {...makeProps(genuineRow())} />)
		const statuses = screen.getAllByTestId("policy-refused-status")
		expect(statuses).toHaveLength(1)
		expect(statuses[0]).toHaveTextContent("Policy refused")
		// The refusal guidance is actor-neutral: it names no human/approval action.
		expect(statuses[0]?.textContent ?? "").not.toMatch(/approve|ask the user|clarify/i)
		// Truthful no-start detail is preserved.
		expect(screen.getByText(/Command was rejected before execution/)).toBeInTheDocument()
		// No false "Completed" pill for a command that never ran.
		expect(screen.queryByText(/^Completed$/)).toBeNull()
		// No new approval/pending affordance was created by the refusal.
		expect(screen.queryByRole("button", { name: /approve|ask the user|clarify/i })).toBeNull()
	})

	it("control: the SAME row text without the trusted marker renders NO policy status", () => {
		const unmarked = { ...genuineRow(), policyRefused: undefined } as unknown as ClineMessage
		render(<ChatRowContent {...makeProps(unmarked)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
	})
})
