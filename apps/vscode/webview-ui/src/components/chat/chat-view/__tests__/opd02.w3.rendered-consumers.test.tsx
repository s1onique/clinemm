/**
 * ACT-CLINEMM-OPD-02 — W3 FAMILY 9 RENDERED CONSUMER WITNESS
 *
 * EXECUTES THE TWO REAL REACT COMPONENTS (not "two calls to one helper"):
 *   - TaskHeader state label -> real `TaskHeaderTelemetry` (real
 *     `taskHeaderPresentationStateLabel`).
 *   - Resume panel diagnosis  -> real `ActionButtons` (real shared
 *     `pauseReasonPresentation` through `selectSelectedPauseReason`).
 *
 * Renders both from ONE selected committed publication and asserts the NEW
 * typed pause diagnosis (`PauseReasonProjection.diagnosis`) is rendered
 * correctly on both surfaces, that a non-pause clears the diagnosis, and that
 * a sequence/identity mismatch NEVER renders a foreign reason.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (jsdom). NOT LIVE.
 */
import type {
	ClineMessage,
	TaskHeaderPresentationProjection,
	TaskHeaderTelemetryStrip,
	TurnState,
} from "@shared/ExtensionMessage"
import type { PauseReasonProjection } from "@shared/pause-reason"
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

function resumableTurnState(seq: number, pauseReason?: PauseReasonProjection): TurnState {
	return pauseReason !== undefined ? { phase: "resumable", seq, pauseReason } : { phase: "resumable", seq }
}

beforeEach(() => {
	bridge.state = { turnState: undefined, taskHeaderPresentation: undefined, blockedRecovery: undefined, stateVersion: 1 }
})

const GENERIC_LABEL = "Paused — reason unavailable"

describe("ACT-CLINEMM-OPD-02 W3 family 9 — rendered consumers", () => {
	it("R9a: a CURRENT typed cause renders its specific label on BOTH real surfaces from one publication", () => {
		const reason: PauseReasonProjection = {
			cause: "twl_work_plane_admission_denied",
			diagnosis: { kind: "caused", cause: "twl_work_plane_admission_denied" },
			seq: 31,
			writerId: "session-event-turn-complete-interrupted-resumable",
			sourceOccurrence: "run_w3_r4g",
		}
		renderSurfaces({ turnState: resumableTurnState(31, reason) })
		expect(headerLabel()).toContain("Paused — work-ledger work plane admission denied")
		const panel = panelDiagnosis()
		expect(panel).not.toBeNull()
		expect(panel?.getAttribute("data-pause-reason")).toBe("twl_work_plane_admission_denied")
		expect(panel?.textContent).toContain("Paused — work-ledger work plane admission denied")
		expect(panel?.textContent).not.toContain(GENERIC_LABEL)
	})

	it("R9b: an integrity fault renders its SPECIFIC fault statement on BOTH surfaces (never the generic phrase)", () => {
		const reason: PauseReasonProjection = {
			cause: "unavailable",
			diagnosis: { kind: "integrity_fault", fault: "no_matching_applied_terminal" },
			seq: 32,
			writerId: "session-event-turn-complete-interrupted-resumable",
		}
		renderSurfaces({ turnState: resumableTurnState(32, reason) })
		expect(headerLabel()).toContain("Paused — diagnosis fault: no matching applied terminal")
		const panel = panelDiagnosis()
		expect(panel?.textContent).toContain("Paused — diagnosis fault: no matching applied terminal")
		expect(panel?.textContent).not.toContain(GENERIC_LABEL)
	})

	it("R9c: a restored legacy task renders its provenance statement on BOTH surfaces (no retroactive attribution)", () => {
		const reason: PauseReasonProjection = {
			cause: "restored_legacy_interrupted_task",
			diagnosis: { kind: "restored_legacy_interrupted_task" },
			seq: 33,
			writerId: "task-control-resumable-ask",
		}
		renderSurfaces({ turnState: resumableTurnState(33, reason) })
		expect(headerLabel()).toContain("Paused — restored interrupted task (no recorded cause)")
		const panel = panelDiagnosis()
		expect(panel?.textContent).toContain("Paused — restored interrupted task (no recorded cause)")
	})

	it("R9d: a completion-barrier hold with a holdReason renders the hold label on BOTH surfaces", () => {
		const reason: PauseReasonProjection = {
			cause: "completion_barrier_hold",
			diagnosis: { kind: "caused", cause: "completion_barrier_hold", holdReason: "held_obligation" },
			seq: 34,
			writerId: "session-event-bcb-hold-resumable",
		}
		renderSurfaces({ turnState: resumableTurnState(34, reason) })
		expect(headerLabel()).toContain("Paused — completion barrier holding")
		expect(panelDiagnosis()?.textContent).toContain("Paused — completion barrier holding")
	})

	it("R9e: a non-pause phase clears the diagnosis on both surfaces (no stale reason inheritance)", () => {
		renderSurfaces({ turnState: { phase: "streaming", seq: 35 } })
		expect(headerLabel()).toContain("Working")
		expect(panelDiagnosis()).toBeNull()
	})

	it("R9f: a sequence/identity MISMATCH yields the PRECISE publication_identity_mismatch fault on both surfaces — never a foreign reason", () => {
		// The selected presentation is at seq 37 while the carried reason belongs
		// to publication 36: the foreign reason must NEVER be shown.
		const staleReason: PauseReasonProjection = {
			cause: "operator_cancellation",
			diagnosis: { kind: "caused", cause: "operator_cancellation" },
			seq: 36,
		}
		renderSurfaces({
			turnState: resumableTurnState(36, staleReason),
			taskHeaderPresentation: { phase: "resumable", source: "shadow", seq: 37 },
		})
		// NEGATIVE attribution: the foreign/stale reason is never rendered.
		expect(headerLabel()).not.toContain("Paused by the runtime operator cancellation")
		expect(panelDiagnosis()?.textContent ?? "").not.toContain("Paused by the runtime operator cancellation")
		// POSITIVE: the mismatch is a PRECISE integrity diagnosis on both surfaces.
		expect(headerLabel()).toContain("Paused — diagnosis fault: publication identity mismatch")
		expect(panelDiagnosis()?.textContent ?? "").toContain("Paused — diagnosis fault: publication identity mismatch")
		expect(headerLabel()).not.toContain(GENERIC_LABEL)
	})

	it("R9g: a coherent positive pair still renders the real cause on BOTH surfaces", () => {
		const reason: PauseReasonProjection = {
			cause: "mode_switch",
			diagnosis: { kind: "caused", cause: "mode_switch" },
			seq: 38,
			writerId: "mode-coordinator-mode-switch-resumable",
		}
		renderSurfaces({
			turnState: resumableTurnState(38, reason),
			taskHeaderPresentation: { phase: "resumable", source: "legacy", seq: 38 },
		})
		expect(headerLabel()).toContain("Paused for a mode switch")
		expect(panelDiagnosis()?.textContent).toContain("Paused for a mode switch")
	})
})
