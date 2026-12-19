/**
 * ACT-CLINEMM-HAA-02-05 — EXPLICIT INDETERMINATE OUTCOME PRESENTATION
 * (actual renderer witness, T1–T8 at the selected chat-row component).
 *
 * REAL components: ChatRowContent (ChatRow.tsx) and CommandOutputRow.tsx.
 *
 * MOCKED (inert, peripheral):
 *   - useExtensionState (shared webview context) — supplies an idle turn state
 *     and no background job projection; no chat-row/command-row mock.
 *   - grpc-client / messageUtils.canRestoreWorkspaceFromMessage — no RPC, no
 *     checkpoint restore in this fixture.
 *   - ../common/CodeBlock — renders the exact `source` string the row hands to
 *     the copy affordance, so the copyable command text is directly observable.
 *
 * SCOPE LIMIT: this observes rendered DOM text only. It is NOT a visual or
 * screen-reader accessibility audit.
 *
 * Fixture rows are the exact shapes produced by the production projection
 * (sdkMessagesToClineMessages) and asserted at the projection seam in
 * apps/vscode/src/sdk/__tests__/act-clinemm-haa-02-05.missing-historical-result-presentation.test.ts.
 */

import type { ClineMessage } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { ChatRowContent } from "../ChatRow"

const STATUS_TEXT = "No recorded result — outcome unknown"
const UNKNOWN_RESULT_MARKER = /no recorded result|outcome unknown/i

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		mcpServers: [],
		clineMessages: [],
		vscodeTerminalExecutionMode: "vscodeTerminal",
		showFeatureTips: false,
		enableCheckpointsSetting: false,
		turnState: { phase: "idle", seq: 0 },
		thinkingPresentation: undefined,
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

vi.mock("../../common/CodeBlock", () => ({
	default: ({ source }: { source: string }) => <pre data-testid="code-block">{source}</pre>,
	CODE_BLOCK_BG_COLOR: "transparent",
}))

function makeProps(message: ClineMessage, isLast = true) {
	return {
		message,
		isExpanded: true,
		onToggleExpand: vi.fn(),
		lastModifiedMessage: message,
		isLast,
		onSetQuote: vi.fn(),
		onCancelCommand: undefined,
		inputValue: "",
		sendMessageFromChatRow: undefined,
		onLastRowContentChange: undefined,
	}
}

/** Projection output for a matched historical command occurrence (T1). */
function matchedCommandRow(): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: "echo alpha\nOutput:\nALPHA-OBSERVED",
		partial: false,
		commandCompleted: true,
	}
}

/** Projection output for an unmatched historical command occurrence (T2). */
function unmatchedCommandRow(): ClineMessage {
	return {
		ts: 2,
		type: "say",
		say: "command",
		text: "echo delta",
		partial: false,
		commandCompleted: true,
		// Stamped by the persisted-history projection for an occurrence with
		// no attributable result. At the baseline commit this field did not
		// exist and no baseline code path read it (see implementation.md).
		resultNotRecorded: true,
	}
}

function allText(container: HTMLElement): string {
	return container.textContent ?? ""
}

describe("ACT-CLINEMM-HAA-02-05 missing historical result row (real renderer)", () => {
	it("T1: matched historical result renders its ordinary result and no unknown-outcome status", () => {
		const { container } = render(<ChatRowContent {...makeProps(matchedCommandRow())} />)
		expect(allText(container)).toContain("ALPHA-OBSERVED")
		expect(allText(container)).not.toMatch(UNKNOWN_RESULT_MARKER)
		expect(screen.getByText("Completed")).toBeTruthy()
		expect(screen.getAllByTestId("code-block")[0].textContent).toBe("```shell\necho alpha\n```")
	})

	it("T2: unmatched historical occurrence renders an explicit fact-limited status and no fabricated output", () => {
		const { container } = render(<ChatRowContent {...makeProps(unmatchedCommandRow())} />)
		const text = allText(container)
		// Explicit, fact-limited operator-visible status (not carried by color alone).
		expect(text).toMatch(UNKNOWN_RESULT_MARKER)
		expect(text).toContain(STATUS_TEXT)
		// The row must not claim completion for an occurrence with no recorded result.
		expect(text).not.toContain("Completed")
		// No fabricated output section: only the command code block is rendered.
		expect(screen.getAllByTestId("code-block")).toHaveLength(1)
		// Copyable command text is unchanged (annotation is not injected into it).
		expect(screen.getAllByTestId("code-block")[0].textContent).toBe("```shell\necho delta\n```")
	})

	it("T3: attributable EMPTY result renders as an observed result, not as missing", () => {
		const empty: ClineMessage = {
			ts: 3,
			type: "say",
			say: "command",
			text: "echo empty",
			partial: false,
			commandCompleted: true,
		}
		const { container } = render(<ChatRowContent {...makeProps(empty)} />)
		expect(allText(container)).not.toMatch(UNKNOWN_RESULT_MARKER)
		expect(screen.getByText("Completed")).toBeTruthy()
	})

	it("T4: attributable reported error keeps its error text and is not labelled outcome unknown", () => {
		const errored: ClineMessage = {
			ts: 4,
			type: "say",
			say: "command",
			text: "echo boom\nOutput:\nError: BOOM-FAILED",
			partial: false,
			commandCompleted: true,
		}
		const { container } = render(<ChatRowContent {...makeProps(errored)} />)
		const text = allText(container)
		expect(text).not.toMatch(UNKNOWN_RESULT_MARKER)
		expect(text).toContain("Error: BOOM-FAILED")
	})

	it("T5: a valid active/pending streaming row keeps pending presentation and gains no unknown-outcome status", () => {
		const pending: ClineMessage = {
			ts: 5,
			type: "say",
			say: "command",
			text: "sleep 600\n<<<COMMAND OUTPUT>>>",
			partial: true,
		}
		const { container } = render(<ChatRowContent {...makeProps(pending, true)} />)
		const text = allText(container)
		expect(text).toContain("Pending")
		expect(text).not.toMatch(UNKNOWN_RESULT_MARKER)
	})

	it("T7: two rows (one known result, one absent) carry per-occurrence status only on the absent one", () => {
		const { container } = render(
			<div>
				<ChatRowContent {...makeProps(matchedCommandRow(), false)} />
				<ChatRowContent {...makeProps(unmatchedCommandRow(), true)} />
			</div>,
		)
		const text = allText(container)
		expect(text).toContain("ALPHA-OBSERVED")
		expect(text.match(/No recorded result/g) ?? []).toHaveLength(1)
		expect(text).toContain(STATUS_TEXT)
		expect(screen.getAllByText("Completed")).toHaveLength(1)
	})

	it("T8: no new action affordance is added and existing command text/actions are conserved", () => {
		const { container } = render(<ChatRowContent {...makeProps(unmatchedCommandRow())} />)
		// No recovery/replay/retry/resume affordance is created by the status.
		expect(screen.queryByRole("button", { name: /retry|replay|resume|recover|start new task/i })).toBeNull()
		// The terminal-mode cancel affordance is unchanged (not rendered without backgroundExec).
		expect(screen.queryByRole("button", { name: /cancel|stop/i })).toBeNull()
		// Original command text used for copy/actions is intact.
		expect(screen.getAllByTestId("code-block")[0].textContent).toBe("```shell\necho delta\n```")
		expect(allText(container)).not.toContain("Output:")
	})
})
