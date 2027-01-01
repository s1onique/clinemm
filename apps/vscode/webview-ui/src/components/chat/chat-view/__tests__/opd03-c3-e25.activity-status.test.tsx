/**
 * ACT-CLINEMM-OPD-03-C3 — E25: the RENDERED activity status across
 * finalization and terminal failure.
 *
 * THE INVARIANT (I06/I07/I12)
 * ---------------------------
 * Operator-visible activity must be TRUE:
 *
 *   - "Finalizing results…" is shown only for the genuine nonterminal
 *     `finalizing` phase (authorized continuation in flight) — never for a
 *     committed terminal outcome, and never as a permanent spinner;
 *   - the terminal failure presents "Stopped"-class plain language, NOT
 *     "Working" (activity after recovery ended) and NOT "Recovering";
 *   - neither surface offers Resume without independent actionable authority;
 *   - an internal diagnostic identity stays diagnostic-only.
 *
 * WHAT IS REAL
 * ------------
 *   The REAL webview components `TaskHeaderTelemetry` and `ActionButtons`,
 *   rendered in jsdom from ONE committed publication.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (jsdom) + REAL_PRODUCTION_SEAM components.
 */

import type { TaskHeaderTelemetryStrip, TurnState } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import TaskHeaderTelemetry from "../../task-header/TaskHeaderTelemetry"
import { ActionButtons } from "../components/layout/ActionButtons"
import type { ChatState, MessageHandlers } from "../types/chatTypes"

vi.mock("@vscode/webview-ui-toolkit/react", () => ({
	VSCodeButton: ({ children, disabled, onClick }: { children?: ReactNode; disabled?: boolean; onClick?: () => void }) => (
		<button disabled={disabled} onClick={onClick} type="button">
			{children}
		</button>
	),
}))

interface BridgeState {
	turnState: TurnState | undefined
	blockedRecovery: unknown
	stateVersion: number
}

const bridge = vi.hoisted(() => ({
	state: { turnState: undefined, blockedRecovery: undefined, stateVersion: 1 } as BridgeState,
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		turnState: bridge.state.turnState,
		taskHeaderPresentation: undefined,
		blockedRecovery: bridge.state.blockedRecovery,
		stateVersion: bridge.state.stateVersion,
		_ptadPushId: undefined,
		foregroundCommandRunning: false,
		backgroundCommandRunning: false,
	}),
}))

function telemetry(): TaskHeaderTelemetryStrip {
	return { startedAt: 1_700_000_000_000, toolCalls: 3, recoveryBudgetFailures: 0 }
}

function makeChatState(): ChatState {
	const draft = { revision: 1, text: "", activeQuote: null, images: [] as string[], files: [] as string[] }
	return {
		inputValue: draft.text,
		activeQuote: draft.activeQuote,
		selectedImages: draft.images,
		selectedFiles: draft.files,
		setInputValue: vi.fn(),
		setActiveQuote: vi.fn(),
		setSelectedImages: vi.fn(),
		setSelectedFiles: vi.fn(),
		getDraftSnapshot: vi.fn(() => draft),
		consumeDraftSnapshot: vi.fn(),
		setSendingDisabled: vi.fn(),
	} as unknown as ChatState
}

function renderSurfaces(turnState: TurnState) {
	bridge.state.stateVersion = 1
	bridge.state.turnState = turnState
	bridge.state.blockedRecovery = undefined
	const task = { ts: 1, type: "ask", ask: "resume_task", text: "Task paused", partial: false }
	return render(
		<>
			<TaskHeaderTelemetry taskHeaderPresentation={undefined} telemetry={telemetry()} turnState={turnState} />
			<ActionButtons
				chatState={makeChatState()}
				messageHandlers={{ executeButtonAction: vi.fn().mockResolvedValue(true) } as unknown as MessageHandlers}
				messages={[task as never]}
				mode="act"
				task={task as never}
			/>
		</>,
	)
}

function headerLabel(): string {
	return screen.getByTestId("task-header-state").textContent ?? ""
}

beforeEach(() => {
	bridge.state = { turnState: undefined, blockedRecovery: undefined, stateVersion: 1 }
})

describe("ACT-CLINEMM-OPD-03-C3 E25 — rendered activity status", () => {
	it("`finalizing` presents the genuine finalization wording — not Working, not Paused, not a success claim", () => {
		renderSurfaces({ phase: "finalizing", seq: 81 } as unknown as TurnState)
		const label = headerLabel()
		expect(label).toContain("Finalizing results")
		expect(label).not.toContain("Working")
		expect(label).not.toContain("Paused")
		expect(label).not.toContain("Complete")
		// finalization offers no Resume: the admitted continuation is in flight
		expect(document.querySelector("[data-pause-reason]")).toBeNull()
		expect(screen.queryByText(/resume/i)).toBeNull()
	})

	it("a committed terminal failure presents plain-language non-success — never a permanent recovery spinner", () => {
		renderSurfaces({
			phase: "terminal_non_success",
			seq: 82,
			terminalOutcome: {
				kind: "terminal_non_success",
				disposition: "internal_execution_error",
				cause: "no_matching_applied_terminal",
			},
		} as unknown as TurnState)
		const label = headerLabel()
		expect(label).toContain("Stopped")
		// no spinner vocabulary after recovery ended
		expect(label).not.toContain("Recovering")
		expect(label).not.toContain("Working")
		expect(label).not.toContain("Finalizing")
		// no Resume affordance on a terminal outcome
		expect(document.querySelector("[data-pause-reason]")).toBeNull()
		expect(screen.queryByText(/resume/i)).toBeNull()
	})

	it("the internal diagnostic identity stays OFF the primary surface", () => {
		renderSurfaces({
			phase: "terminal_non_success",
			seq: 83,
			terminalOutcome: {
				kind: "terminal_non_success",
				disposition: "internal_execution_error",
				cause: "kernel_execution_failure",
			},
		} as unknown as TurnState)
		const label = headerLabel()
		expect(label).not.toContain("kernel_execution_failure")
		expect(label).not.toContain("internal_execution_error")
	})

	it("CONTROL — the actionable pause still renders its own panel, so the absences above are discrimination", () => {
		renderSurfaces({
			phase: "resumable",
			seq: 84,
			pauseReason: {
				cause: "mode_switch",
				diagnosis: { kind: "caused", cause: "mode_switch" },
				seq: 84,
				writerId: "mode-coordinator-mode-switch-resumable",
			},
		} as unknown as TurnState)
		expect(document.querySelector("[data-pause-reason]")).not.toBeNull()
		expect(headerLabel()).toContain("Paused")
	})
})
