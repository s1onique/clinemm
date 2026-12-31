/**
 * ACT-CLINEMM-OPD-01-C4 — OPERATOR UI RENDERING AND RESUME ACTION QUALIFICATION.
 *
 * COMPOSED RENDERED WITNESSES (real React components, real production selectors)
 * ------------------------------------------------------------------------------
 * Renders the TWO REAL operator surfaces of the pause diagnosis together, from
 * the SAME selected wire state:
 *
 *   - TaskHeader state label  -> real `TaskHeaderTelemetry` component, which
 *                                calls the real `taskHeaderPresentationStateLabel`
 *                                production selector.
 *   - Resume panel diagnosis  -> real `ActionButtons` component, which projects
 *                                `turnState.pauseReason` through the real shared
 *                                `pauseReasonPresentation` mapping.
 *
 * The ONLY boundary double is the host bridge (`useExtensionState`), replaced
 * by a controllable state holder exactly as the incumbent `ActionButtons.test.tsx`
 * / `TaskHeader.test.tsx` suites do. The diagnosis selector, the shared
 * formatter, the button selector, the button action creator and the
 * `executeButtonAction` message handler are NOT stubbed.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (jsdom). Not LIVE.
 */
import type {
	ClineMessage,
	TaskHeaderPresentationProjection,
	TaskHeaderTelemetryStrip,
	TurnState,
} from "@shared/ExtensionMessage"
import type { PauseReasonProjection } from "@shared/pause-reason"
import { act, fireEvent, render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import TaskHeaderTelemetry from "../../task-header/TaskHeaderTelemetry"
import { ActionButtons } from "../components/layout/ActionButtons"
import type { ChatState, MessageHandlers } from "../types/chatTypes"

// Render VSCodeButton as a native button so `disabled` is observable in the DOM.
vi.mock("@vscode/webview-ui-toolkit/react", () => ({
	VSCodeButton: ({ children, disabled, onClick }: { children?: ReactNode; disabled?: boolean; onClick?: () => void }) => (
		<button disabled={disabled} onClick={onClick} type="button">
			{children}
		</button>
	),
}))

interface BridgeState {
	turnState: TurnState | undefined
	taskHeaderPresentation: TaskHeaderPresentationProjection | undefined
	blockedRecovery: unknown
	stateVersion: number
}

const bridge = vi.hoisted(() => ({
	state: {
		turnState: undefined,
		taskHeaderPresentation: undefined,
		blockedRecovery: undefined,
		stateVersion: 1,
	} as BridgeState,
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		turnState: bridge.state.turnState,
		taskHeaderPresentation: bridge.state.taskHeaderPresentation,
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

function pauseTask(): ClineMessage {
	return { ts: 1, type: "ask", ask: "resume_task", text: "Task paused", partial: false }
}

interface RenderInput {
	readonly turnState: TurnState | undefined
	readonly taskHeaderPresentation?: TaskHeaderPresentationProjection
}

/**
 * Render BOTH real surfaces from ONE selected wire state. The header receives
 * the selected presentation projection the host publishes; the panel reads the
 * same selected state through the real host bridge.
 */
function renderSurfaces(input: RenderInput) {
	bridge.state.stateVersion = 1
	bridge.state.turnState = input.turnState
	bridge.state.taskHeaderPresentation = input.taskHeaderPresentation
	bridge.state.blockedRecovery = undefined

	const task = pauseTask()
	return render(
		<>
			<TaskHeaderTelemetry
				taskHeaderPresentation={input.taskHeaderPresentation}
				telemetry={telemetry()}
				turnState={input.turnState}
			/>
			<ActionButtons
				chatState={makeChatState()}
				messageHandlers={{ executeButtonAction: vi.fn().mockResolvedValue(true) } as unknown as MessageHandlers}
				messages={[task]}
				mode="act"
				task={task}
			/>
		</>,
	)
}

function headerLabel(): string {
	return screen.getByTestId("task-header-state").textContent ?? ""
}

function panelDiagnosis(): HTMLElement | null {
	return document.querySelector("[data-pause-reason]")
}

function stagnationDetail(): PauseReasonProjection["detail"] {
	return {
		stopReasonCode: "execution_stagnation_recovery_exhausted",
		finalUnproductiveRounds: 5,
		unproductiveRoundThreshold: 5,
		episodeRecoveryCharged: 2,
		episodeRecoveryLimit: 2,
		runRecoveryCharged: 4,
		runRecoveryLimit: 4,
	}
}

function resumableTurnState(seq: number, pauseReason?: PauseReasonProjection): TurnState {
	return pauseReason !== undefined ? { phase: "resumable", seq, pauseReason } : { phase: "resumable", seq }
}

beforeEach(() => {
	bridge.state = { turnState: undefined, blockedRecovery: undefined, stateVersion: 1 }
})

describe("ACT-CLINEMM-OPD-01-C4 — composed operator surfaces", () => {
	it("D1: an applied stagnation publication renders the stagnation label and bounded detail on BOTH surfaces, with the incumbent Resume Task control", () => {
		const pauseReason: PauseReasonProjection = {
			cause: "execution_stagnation_exhausted",
			seq: 12,
			writerId: "session-event-turn-complete-interrupted-resumable",
			sourceOccurrence: "run-opd01c4-stagnation",
			detail: stagnationDetail(),
		}
		renderSurfaces({ turnState: resumableTurnState(12, pauseReason) })

		expect(headerLabel()).toContain("Paused due to stagnation")
		const panel = panelDiagnosis()
		expect(panel).not.toBeNull()
		expect(panel?.getAttribute("data-pause-reason")).toBe("execution_stagnation_exhausted")
		expect(panel?.textContent).toContain("Paused due to stagnation")
		expect(panel?.textContent).toContain("5 consecutive unproductive rounds (threshold 5)")
		expect(panel?.textContent).toContain("2/2 episode recovery attempts")
		expect(panel?.textContent).toContain("4/4 run recovery budget")

		expect(screen.getByRole("button", { name: "Resume Task" })).not.toBeDisabled()
	})

	it("D2: an accepted operator cancel renders the manual label on BOTH surfaces with no stagnation detail", () => {
		const pauseReason: PauseReasonProjection = {
			cause: "operator_interruption",
			seq: 14,
			writerId: "controller-cancel-task",
		}
		renderSurfaces({ turnState: resumableTurnState(14, pauseReason) })

		expect(headerLabel()).toContain("Paused manually")
		const panel = panelDiagnosis()
		expect(panel?.getAttribute("data-pause-reason")).toBe("operator_interruption")
		expect(panel?.textContent).toContain("Paused manually")
		expect(panel?.textContent).not.toMatch(/unproductive|recovery|stagnation/i)
		expect(screen.getByRole("button", { name: "Resume Task" })).not.toBeDisabled()
	})

	it("D3: an unknown interruption and a legacy resumable publication without a cause both render the explicit unavailable label, Resume Task still enabled", () => {
		const unavailable: PauseReasonProjection = {
			cause: "unavailable",
			seq: 16,
			writerId: "session-event-turn-complete-interrupted-resumable",
		}
		const first = renderSurfaces({ turnState: resumableTurnState(16, unavailable) })
		expect(headerLabel()).toContain("Paused — reason unavailable")
		expect(panelDiagnosis()?.textContent).toContain("Paused — reason unavailable")
		expect(panelDiagnosis()?.textContent).not.toMatch(/unproductive|recovery attempts/)
		expect(screen.getByRole("button", { name: "Resume Task" })).not.toBeDisabled()
		first.unmount()

		// Legacy/restored resumable publication with NO pauseReason field at all.
		renderSurfaces({ turnState: resumableTurnState(17) })
		expect(headerLabel()).toContain("Paused — reason unavailable")
		expect(panelDiagnosis()?.getAttribute("data-pause-reason")).toBe("unavailable")
		expect(panelDiagnosis()?.textContent).toContain("Paused — reason unavailable")
		expect(panelDiagnosis()?.textContent).not.toMatch(/unproductive|recovery attempts/)
		expect(screen.getByRole("button", { name: "Resume Task" })).not.toBeDisabled()
	})

	it("D4: a selected resumable presentation that disagrees with the reason publication seq yields the PRECISE integrity diagnosis on BOTH surfaces", () => {
		// Selected phase comes from the presentation projection at seq 21 while
		// the turnState (and its pauseReason) still belong to publication 20.
		//
		// ACT-CLINEMM-OPD-02 (W3 family 9): a sequence/identity mismatch now
		// renders the precise `publication_identity_mismatch` fault statement on
		// BOTH surfaces instead of the generic phrase. The NEGATIVE attribution
		// assertion is preserved: the stale stagnation detail is never borrowed.
		const staleReason: PauseReasonProjection = {
			cause: "execution_stagnation_exhausted",
			seq: 20,
			detail: stagnationDetail(),
		}
		renderSurfaces({
			turnState: resumableTurnState(20, staleReason),
			taskHeaderPresentation: { phase: "resumable", source: "shadow", seq: 21 },
		})

		expect(headerLabel()).toContain("Paused — diagnosis fault: publication identity mismatch")
		const panel = panelDiagnosis()
		expect(panel?.textContent ?? "").toContain("Paused — diagnosis fault: publication identity mismatch")
		expect(panel?.textContent ?? "").not.toMatch(/unproductive|recovery attempts/)
	})

	it("D4b: a coherent positive pair still displays the real reason on BOTH surfaces", () => {
		const reason: PauseReasonProjection = {
			cause: "operator_interruption",
			seq: 22,
			writerId: "controller-cancel-task",
		}
		renderSurfaces({
			turnState: resumableTurnState(22, reason),
			taskHeaderPresentation: { phase: "resumable", source: "legacy", seq: 22 },
		})

		expect(headerLabel()).toContain("Paused manually")
		expect(panelDiagnosis()?.textContent).toContain("Paused manually")
	})

	it("D5: a successor streaming state after a genuine pause renders no pause diagnosis on either surface", () => {
		const first = renderSurfaces({
			turnState: resumableTurnState(24, {
				cause: "execution_stagnation_exhausted",
				seq: 24,
				detail: stagnationDetail(),
			}),
		})
		expect(headerLabel()).toContain("Paused due to stagnation")
		expect(panelDiagnosis()).not.toBeNull()
		first.unmount()

		renderSurfaces({ turnState: { phase: "streaming", seq: 25 } })
		expect(headerLabel()).toContain("Working")
		expect(panelDiagnosis()).toBeNull()
	})

	it("D6: non-resumable phases never render a retained pause diagnosis", () => {
		for (const phase of ["streaming", "awaiting_approval", "awaiting_followup", "completed", "error", "idle"] as const) {
			const view = renderSurfaces({ turnState: { phase, seq: 30 } })
			expect(headerLabel()).not.toContain("Paused")
			expect(panelDiagnosis()).toBeNull()
			view.unmount()
		}
	})

	it("D7: partial bounded detail keeps valid authoritative siblings and never fabricates values", () => {
		const partial: PauseReasonProjection = {
			cause: "execution_stagnation_exhausted",
			seq: 40,
			detail: { runRecoveryCharged: 3, runRecoveryLimit: 4 },
		}
		renderSurfaces({ turnState: resumableTurnState(40, partial) })

		expect(headerLabel()).toContain("Paused due to stagnation")
		const text = panelDiagnosis()?.textContent ?? ""
		expect(text).toContain("Paused due to stagnation")
		expect(text).toContain("3/4 run recovery budget")
		expect(text).not.toMatch(/NaN|undefined|null|unproductive/)
	})

	it("D8: repeated renders and consecutive publications dispatch nothing and leave no cross-task diagnosis", () => {
		const chatState = makeChatState()
		const executeButtonAction = vi.fn().mockResolvedValue(true)
		const task = pauseTask()
		bridge.state.turnState = resumableTurnState(50, {
			cause: "operator_interruption",
			seq: 50,
			writerId: "controller-cancel-task",
		})

		const view = render(
			<ActionButtons
				chatState={chatState}
				messageHandlers={{ executeButtonAction } as unknown as MessageHandlers}
				messages={[task]}
				mode="act"
				task={task}
			/>,
		)

		for (const cause of ["execution_stagnation_exhausted", "unavailable"] as const) {
			bridge.state.turnState = resumableTurnState(51, { cause, seq: 51 })
			view.rerender(
				<ActionButtons
					chatState={chatState}
					messageHandlers={{ executeButtonAction } as unknown as MessageHandlers}
					messages={[task]}
					mode="act"
					task={task}
				/>,
			)
		}
		expect(panelDiagnosis()?.textContent).toContain("Paused — reason unavailable")
		expect(panelDiagnosis()?.textContent).not.toContain("Paused manually")
		expect(executeButtonAction).not.toHaveBeenCalled()
	})

	it("A1: one actual click of the enabled Resume Task executes the incumbent action exactly once with its original payload", async () => {
		const chatState = makeChatState()
		const executeButtonAction = vi.fn().mockResolvedValue(true)
		const task = pauseTask()
		bridge.state.turnState = resumableTurnState(60, {
			cause: "execution_stagnation_exhausted",
			seq: 60,
			detail: stagnationDetail(),
		})

		render(
			<ActionButtons
				chatState={chatState}
				messageHandlers={{ executeButtonAction } as unknown as MessageHandlers}
				messages={[task]}
				mode="act"
				task={task}
			/>,
		)

		await act(async () => {
			fireEvent.click(screen.getByRole("button", { name: "Resume Task" }))
			await Promise.resolve()
		})

		expect(executeButtonAction).toHaveBeenCalledTimes(1)
		expect(executeButtonAction).toHaveBeenCalledWith({ type: "proceed", draft: chatState.getDraftSnapshot() })
	})

	it("A2: the manual and unavailable causes produce the SAME incumbent action semantics", async () => {
		for (const cause of ["operator_interruption", "unavailable"] as const) {
			const chatState = makeChatState()
			const executeButtonAction = vi.fn().mockResolvedValue(true)
			const task = pauseTask()
			bridge.state.turnState = resumableTurnState(70, { cause, seq: 70 })

			const view = render(
				<ActionButtons
					chatState={chatState}
					messageHandlers={{ executeButtonAction } as unknown as MessageHandlers}
					messages={[task]}
					mode="act"
					task={task}
				/>,
			)

			await act(async () => {
				fireEvent.click(screen.getByRole("button", { name: "Resume Task" }))
				await Promise.resolve()
			})

			expect(executeButtonAction).toHaveBeenCalledTimes(1)
			expect(executeButtonAction).toHaveBeenCalledWith({ type: "proceed", draft: chatState.getDraftSnapshot() })
			view.unmount()
		}
	})

	it("A3: a disabled control and a non-resumable state dispatch no resume action", async () => {
		const chatState = makeChatState()
		const executeButtonAction = vi.fn().mockResolvedValue(true)
		const task = pauseTask()
		bridge.state.turnState = resumableTurnState(80, {
			cause: "operator_interruption",
			seq: 80,
		})

		const view = render(
			<ActionButtons
				chatState={chatState}
				messageHandlers={{ executeButtonAction, recoveryActionInFlight: true } as unknown as MessageHandlers}
				messages={[task]}
				mode="act"
				task={task}
			/>,
		)

		const disabled = screen.getByRole("button", { name: "Resume Task" })
		expect(disabled).toBeDisabled()
		await act(async () => {
			fireEvent.click(disabled)
			await Promise.resolve()
		})
		expect(executeButtonAction).not.toHaveBeenCalled()
		view.unmount()

		// Non-resumable state: no Resume Task control exists at all.
		bridge.state.turnState = { phase: "streaming", seq: 81 }
		render(
			<ActionButtons
				chatState={chatState}
				messageHandlers={{ executeButtonAction } as unknown as MessageHandlers}
				messages={[task]}
				mode="act"
				task={task}
			/>,
		)
		expect(screen.queryByRole("button", { name: "Resume Task" })).toBeNull()
		expect(executeButtonAction).not.toHaveBeenCalled()
	})

	it("A4: after the accepted resume publication the old diagnosis clears only because the host published a new phase", () => {
		bridge.state.turnState = resumableTurnState(90, {
			cause: "execution_stagnation_exhausted",
			seq: 90,
			detail: stagnationDetail(),
		})
		const task = pauseTask()
		const view = render(
			<ActionButtons
				chatState={makeChatState()}
				messageHandlers={{ executeButtonAction: vi.fn().mockResolvedValue(true) } as unknown as MessageHandlers}
				messages={[task]}
				mode="act"
				task={task}
			/>,
		)
		expect(panelDiagnosis()).not.toBeNull()

		// The host publishes the successor selected phase (no client-side forcing).
		bridge.state.turnState = { phase: "streaming", seq: 91 }
		view.rerender(
			<ActionButtons
				chatState={makeChatState()}
				messageHandlers={{ executeButtonAction: vi.fn().mockResolvedValue(true) } as unknown as MessageHandlers}
				messages={[task]}
				mode="act"
				task={task}
			/>,
		)
		expect(panelDiagnosis()).toBeNull()
	})
})
