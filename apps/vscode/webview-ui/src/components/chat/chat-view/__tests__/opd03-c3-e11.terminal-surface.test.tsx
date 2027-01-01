/**
 * ACT-CLINEMM-OPD-03-C3 — E11 / M24: the RENDERED surfaces for a terminal
 * non-success.
 *
 * THE INVARIANT (I06/I07/I11)
 * ---------------------------
 * A terminal non-success must be TRUTHFUL on both operator surfaces and must
 * not offer an action the operator cannot truthfully take:
 *
 *   - the primary header states a non-success disposition in PLAIN LANGUAGE —
 *     not "Working" (active), not "Paused" (which advertises an actionable
 *     Resume) and not "Complete" (which asserts success);
 *   - the action panel offers NO Resume affordance for the terminated
 *     occurrence;
 *   - an internal diagnostic identity (a fault token, an internal enum, a run
 *     identity) NEVER leaks into a primary surface.
 *
 * WHAT IS REAL
 * ------------
 *   The REAL webview React components: `TaskHeaderTelemetry` (the real state
 *   label projection) and `ActionButtons` (the real resume panel), rendered in
 *   jsdom from ONE committed publication.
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

/**
 * A committed TERMINAL NON-SUCCESS. The `terminalOutcome` carries the internal
 * disposition/cause identity — which must stay DIAGNOSTIC-ONLY and never reach
 * a primary surface.
 */
const TERMINAL_NON_SUCCESS = {
	phase: "terminal_non_success",
	seq: 71,
	terminalOutcome: {
		kind: "terminal_non_success",
		disposition: "internal_execution_error",
		cause: "no_matching_applied_terminal",
		occurrence: "run_opd03_c3_e11_occurrence",
	},
} as unknown as TurnState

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

function pausePanel(): HTMLElement | null {
	return document.querySelector("[data-pause-reason]")
}

beforeEach(() => {
	bridge.state = { turnState: undefined, blockedRecovery: undefined, stateVersion: 1 }
})

describe("ACT-CLINEMM-OPD-03-C3 E11/M24 — rendered terminal non-success", () => {
	it("the header states a truthful non-success, and asserts NO success, NO activity and NO pause", () => {
		renderSurfaces(TERMINAL_NON_SUCCESS)
		const label = headerLabel()

		// truthful non-success wording (plain language)
		expect(label).toContain("Stopped")
		// never a success claim
		expect(label).not.toContain("Complete")
		// never activity
		expect(label).not.toContain("Working")
		// never a pause: "Paused" advertises an actionable Resume the operator
		// cannot truthfully take for a terminated occurrence.
		expect(label).not.toContain("Paused")
	})

	it("the action panel offers NO Resume affordance for the terminated occurrence", () => {
		renderSurfaces(TERMINAL_NON_SUCCESS)
		expect(pausePanel(), "a terminal non-success must not present the actionable pause panel").toBeNull()
		expect(screen.queryByText(/resume/i), "no resume affordance may be offered").toBeNull()
	})

	it("NO internal diagnostic identity leaks into the primary header (I11: diagnostic-only)", () => {
		renderSurfaces(TERMINAL_NON_SUCCESS)
		const label = headerLabel()
		expect(label).not.toContain("no_matching_applied_terminal")
		expect(label).not.toContain("internal_execution_error")
		expect(label).not.toContain("diagnosis fault")
		expect(label).not.toContain("run_opd03_c3_e11_occurrence")
	})

	it("CONTROL — a genuinely actionable pause really does render its own panel (the null above is discrimination, not a dead harness)", () => {
		renderSurfaces({
			phase: "resumable",
			seq: 72,
			pauseReason: {
				cause: "mode_switch",
				diagnosis: { kind: "caused", cause: "mode_switch" },
				seq: 72,
				writerId: "mode-coordinator-mode-switch-resumable",
			},
		} as unknown as TurnState)
		const panel = pausePanel()
		expect(panel).not.toBeNull()
		expect(panel?.getAttribute("data-pause-reason")).toBe("mode_switch")
		expect(headerLabel()).toContain("Paused")
	})
})
