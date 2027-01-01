/**
 * ACT-CLINEMM-ALM-05-C5 (W1a.2 / W1b / Q15) — the ACTUAL command-row renderer
 * seam.
 *
 * The row under test is NOT hand-written: it is the real serialized
 * `ClineMessage` produced by the production `translateSessionEvent` (the same
 * translator the extension runs) and consumed by the real `ChatRowContent` /
 * `CommandOutputRow`. That composes the two seams end to end, so either a lost
 * translator projection or a missing renderer consumer is observable here.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ChatRowContent } from "../ChatRow"
// ACT-CLINEMM-ALM-05-C5: the row rendered below is the EXACT serialization the
// production translator emits, frozen in this shared artifact and BOUND by the
// extension-side witness
// (apps/vscode/src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts),
// which asserts the real translator output equals it (modulo `ts`). It is not a
// hand-copied expected value.
import translatedRefusedCommandRow from "./alm05c5.translated-refused-command-row.json"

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

/** The actual translator-produced refused command row (fixture-bound above). */
const refusedRow = (): ClineMessage => translatedRefusedCommandRow as ClineMessage

/** A plain adjacent control row — never the refused fixture. */
function commandRow(overrides: Partial<ClineMessage> = {}): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: "echo hi\nOutput:\nhi",
		partial: false,
		commandCompleted: true,
		...overrides,
	}
}

describe("ACT-CLINEMM-ALM-05-C5 (W1) / command-row policy-refused presentation", () => {
	it("renders exactly one neutral 'Policy refused' status for the actual translator-produced refused command row", () => {
		render(<ChatRowContent {...makeProps(refusedRow())} />)
		const statuses = screen.getAllByTestId("policy-refused-status")
		expect(statuses).toHaveLength(1)
		expect(statuses[0]).toHaveTextContent("Policy refused")
		// Truthful no-start detail is preserved.
		expect(screen.getByText(/Command was rejected before execution/)).toBeInTheDocument()
		// No false "Completed" pill for a command that never ran.
		expect(screen.queryByText(/^Completed$/)).toBeNull()
		// No new approval/pending affordance.
		expect(screen.queryByRole("button", { name: /approve|ask the user|clarify/i })).toBeNull()
	})

	it("control: a genuine operator-declined command shows NO policy status", () => {
		const row = commandRow({ text: "echo hi\nOutput:\nError: The user denied this operation." })
		render(<ChatRowContent {...makeProps(row)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
	})

	it("control: an ordinary successful command shows NO policy status and completes", () => {
		render(<ChatRowContent {...makeProps(commandRow())} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
		expect(screen.getByText(/^Completed$/)).toBeInTheDocument()
	})

	it("does NOT label a pre-execution rejection whose refusal prose is only free text", () => {
		const row = commandRow({
			text: "echo hi\nOutput:\nError: policy_refused: authority_not_established (executed:false)",
			commandExecutionDisposition: "rejected_before_execution",
		})
		render(<ChatRowContent {...makeProps(row)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
		expect(screen.getByText(/Command was rejected before execution/)).toBeInTheDocument()
	})
})
