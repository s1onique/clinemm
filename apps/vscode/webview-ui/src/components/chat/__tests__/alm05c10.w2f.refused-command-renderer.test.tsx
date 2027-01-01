/**
 * ACT-CLINEMM-ALM-05-C10 (W2f / R:Q15) — the ACTUAL command-row renderer on the
 * rows the REAL host approval gate produced for BOTH command tool routes.
 *
 * The two rows rendered below are NOT hand-written: they are the exact
 * serializations the production chain emitted —
 *   real AgentRuntime approval gate (host DENY `authority_not_established`)
 *     -> the runtime's OWN tool-started/tool-finished events
 *     -> real RuntimeEventAdapter -> real translateSessionEvent -> ClineMessage.
 * The extension-side witness
 * (apps/vscode/src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts)
 * binds the live translator output to these shared artifacts (modulo `ts`), so
 * either a lost translator projection or a missing renderer consumer is
 * observable here.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ChatRowContent } from "../ChatRow"
import executeCommandRefusedRow from "./alm05c10.w2f.refused-command-row.execute_command.json"
import runCommandsRefusedRow from "./alm05c10.w2f.refused-command-row.run_commands.json"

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

const ROUTES: ReadonlyArray<{ readonly toolName: string; readonly row: Record<string, unknown> }> = [
	{ toolName: "run_commands", row: runCommandsRefusedRow },
	{ toolName: "execute_command", row: executeCommandRefusedRow },
]

describe("ACT-CLINEMM-ALM-05-C10 (W2f / R:Q15) / renderer on the genuine host-gate refusal rows", () => {
	for (const route of ROUTES) {
		it(`${route.toolName}: labels the trusted marker 'Policy refused', keeps the lifecycle truthful and opens no approval affordance`, async () => {
			const { container } = render(<ChatRowContent {...makeProps(route.row as ClineMessage)} />)
			const statuses = screen.getAllByTestId("policy-refused-status")
			expect(statuses).toHaveLength(1)
			expect(statuses[0]).toHaveTextContent("Policy refused")
			// The label is actor-neutral: no human-directed approval imperative.
			expect(statuses[0]?.textContent ?? "").not.toMatch(/approve|ask the user|clarify/i)
			// Truthful no-start detail is preserved.
			expect(screen.getByText(/Command was rejected before execution/)).toBeInTheDocument()
			// NO false "Completed" pill for a command that never ran.
			expect(screen.queryByText(/^Completed$/)).toBeNull()
			// NO new approval/pending affordance was created by the refusal.
			expect(screen.queryByRole("button", { name: /approve|ask the user|clarify/i })).toBeNull()
			// The command body is preserved verbatim (command + refusal output);
			// CodeBlock renders its markdown asynchronously, so await it.
			await waitFor(() => {
				expect(container.textContent ?? "").toContain("rm -rf /tmp/x")
			})
			const text = container.textContent ?? ""
			expect(text).toContain("Policy refused: authority_not_established.")
			expect(text).toContain("This operation was not executed.")
		})

		it(`${route.toolName}: the SAME row text without the trusted marker renders NO policy status (absent-marker control)`, () => {
			const unmarked = { ...route.row, policyRefused: undefined } as unknown as ClineMessage
			render(<ChatRowContent {...makeProps(unmarked)} />)
			expect(screen.queryByTestId("policy-refused-status")).toBeNull()
		})
	}

	it("forged TEXT: the refusal prose alone never labels the row (no marker => no status)", () => {
		const forged = {
			ts: 1,
			type: "say",
			say: "command",
			text: "rm -rf /tmp/x\nOutput:\nError: Policy refused: authority_not_established. This operation was not executed.",
			partial: false,
			commandCompleted: true,
			commandExecutionDisposition: "rejected_before_execution",
		} as unknown as ClineMessage
		render(<ChatRowContent {...makeProps(forged)} />)
		expect(screen.queryByTestId("policy-refused-status")).toBeNull()
		expect(screen.getByText(/Command was rejected before execution/)).toBeInTheDocument()
	})

	it("body/expand behavior is UNCHANGED by the trusted marker (long-output twin)", async () => {
		const outputLines = Array.from({ length: 8 }, (_, i) => `line ${i + 1}`).join("\n")
		const base = {
			ts: 1,
			type: "say",
			say: "command",
			text: `echo hi\nOutput:\n${outputLines}`,
			partial: false,
			commandCompleted: true,
		}
		const marked = {
			...base,
			policyRefused: true,
			commandExecutionDisposition: "rejected_before_execution",
		} as unknown as ClineMessage
		const unmarked = { ...base, policyRefused: undefined } as unknown as ClineMessage

		const markedView = render(<ChatRowContent {...makeProps(marked)} />)
		const markedHandle = markedView.container.querySelector(".cursor-pointer")
		expect(markedHandle).not.toBeNull()
		expect(markedView.container.querySelector(".max-h-\\[75px\\]")).not.toBeNull()
		fireEvent.click(markedHandle as Element)
		expect(markedView.container.querySelector(".max-h-\\[200px\\]")).not.toBeNull()

		const unmarkedView = render(<ChatRowContent {...makeProps(unmarked)} />)
		const unmarkedHandle = unmarkedView.container.querySelector(".cursor-pointer")
		expect(unmarkedHandle).not.toBeNull()
		expect(unmarkedView.container.querySelector(".max-h-\\[75px\\]")).not.toBeNull()
		fireEvent.click(unmarkedHandle as Element)
		expect(unmarkedView.container.querySelector(".max-h-\\[200px\\]")).not.toBeNull()

		// Only the trusted status line differs; the command body is identical.
		await waitFor(() => {
			expect(markedView.container.textContent ?? "").toContain("echo hi")
			expect(unmarkedView.container.textContent ?? "").toContain("echo hi")
		})
	})
})
