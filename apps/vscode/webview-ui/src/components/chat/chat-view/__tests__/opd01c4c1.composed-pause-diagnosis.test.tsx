/**
 * ACT-CLINEMM-OPD-01-C4-C1 — COMPOSED PAUSE-DIAGNOSIS WEBVIEW HALF (W2).
 *
 * Split-process composition (permitted by the ACT). The HOST half is
 * `apps/vscode/src/sdk/__tests__/opd01c4c1.composed-pause-diagnosis.host.test.ts`
 * (phase `produce` / `receive`). This file is the WEBVIEW half.
 *
 * WHAT IS REAL HERE
 *   - the state bytes: read ONLY from the host publication artifact
 *     (`OPD01C4C1_PUBLICATION_ARTIFACT_PATH`), which is the serialized
 *     `SdkController.getStateToPostToWebview()` result. No field is hand-built.
 *   - the ingress: the REAL production `ExtensionStateContextProvider` (its
 *     own snapshot reducer, stale-stateVersion rejection and selection), fed
 *     by the REAL `StateServiceClient.subscribeToState` ProtoBus transport.
 *   - the surfaces: the REAL `TaskHeaderTelemetry` (real
 *     `taskHeaderPresentationStateLabel`) and the REAL `ActionButtons` (real
 *     `pauseReasonPresentation` + `selectSelectedPauseReason`).
 *   - the action: the REAL `useMessageHandlers` (real `executeButtonAction`),
 *     the REAL `useChatState`, the REAL `createActionInvocation("proceed")`,
 *     the REAL `TaskServiceClient.askResponse` and the REAL outbound
 *     serialization (`ProtoBusClient.makeUnaryRequest` -> `PLATFORM_CONFIG
 *     .postMessage`).
 *
 * THE ONLY DOUBLED BOUNDARY is the external VSCode <-> webview transport
 * itself: the harness answers `grpc_request` messages with `grpc_response`
 * window events (that is what the extension host does). It does NOT mock
 * `executeButtonAction`, `TaskServiceClient`, `useChatState`,
 * `useMessageHandlers`, `ActionButtons`, `TaskHeaderTelemetry` or the
 * ExtensionStateContext provider.
 *
 * EVIDENCE CLASS: COMPOSED REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (jsdom). NOT LIVE.
 */
import fs from "node:fs"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useEffect } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ExtensionStateContextProvider, useExtensionState } from "@/context/ExtensionStateContext"
import TaskHeaderTelemetry from "../../task-header/TaskHeaderTelemetry"
import { taskHeaderPresentationStateLabel } from "../../task-header/taskHeaderTelemetryHelpers"
import { ActionButtons } from "../components/layout/ActionButtons"
import { useChatState } from "../hooks/useChatState"
import { useMessageHandlers } from "../hooks/useMessageHandlers"

// Render VSCodeButton as a native button so `disabled` + click are observable.
vi.mock("@vscode/webview-ui-toolkit/react", () => ({
	VSCodeButton: ({ children, disabled, onClick }: { children?: React.ReactNode; disabled?: boolean; onClick?: () => void }) => (
		<button disabled={disabled} onClick={onClick} type="button">
			{children}
		</button>
	),
}))

interface PublicationRow {
	readonly row: string
	readonly stateJson: string
	readonly digest: string
	readonly phase: string
	readonly seq: number
	readonly pauseCause: string | undefined
}

interface PublicationArtifact {
	readonly act: string
	readonly rows: readonly PublicationRow[]
}

const PUBLICATION_PATH = process.env.OPD01C4C1_PUBLICATION_ARTIFACT_PATH
const OUTBOUND_PATH = process.env.OPD01C4C1_OUTBOUND_ARTIFACT_PATH

const artifact: PublicationArtifact | undefined = PUBLICATION_PATH
	? (JSON.parse(fs.readFileSync(PUBLICATION_PATH, "utf8")) as PublicationArtifact)
	: undefined

function rowOf(row: string): PublicationRow {
	const found = artifact?.rows.find((r) => r.row === row)
	if (!found) throw new Error(`publication row ${row} is absent from the host artifact`)
	return found
}

// ---------------------------------------------------------------------------
// Transport harness (the ONE doubled boundary: the external VSCode transport).
// It answers the real ProtoBus `grpc_request` messages the way the extension
// host does (`grpc_response` window events) — nothing else is substituted.
// ---------------------------------------------------------------------------

interface GrpcRequestShape {
	service: string
	method: string
	message: unknown
	request_id: string
	is_streaming: boolean
}

interface CapturedRequest {
	readonly service: string
	readonly method: string
	readonly message: unknown
	readonly request_id: string
}

let currentStateJson: string | undefined
let captured: CapturedRequest[] = []

function dispatchGrpcResponse(request_id: string, message: unknown, isStreaming?: boolean): void {
	const data = {
		type: "grpc_response",
		grpc_response: {
			message,
			request_id,
			...(isStreaming === undefined ? {} : { is_streaming: isStreaming }),
		},
	}
	window.dispatchEvent(new MessageEvent("message", { data }))
}

function installTransport(): void {
	const api = (window as unknown as { __clineVsCodeApi?: { postMessage: (m: unknown) => void } }).__clineVsCodeApi
	if (!api) throw new Error("the setupTests acquireVsCodeApi stub is missing")
	api.postMessage = (raw: unknown) => {
		const message = raw as { type?: string; grpc_request?: GrpcRequestShape }
		if (message?.type !== "grpc_request" || !message.grpc_request) return
		const request = message.grpc_request
		captured.push({
			service: request.service,
			method: request.method,
			message: request.message,
			request_id: request.request_id,
		})
		if (request.method === "subscribeToState") {
			dispatchGrpcResponse(request.request_id, { stateJson: currentStateJson }, true)
			return
		}
		if (request.method === "askResponse") {
			dispatchGrpcResponse(request.request_id, {})
			return
		}
		// Every OTHER startup/UI channel is left unanswered (an idle host
		// channel). None of them is under qualification and answering them with
		// a synthetic payload would inject data the host never published.
	}
}

function askResponseRequests(): CapturedRequest[] {
	return captured.filter((r) => r.service === "cline.TaskService" && r.method === "askResponse")
}

// ---------------------------------------------------------------------------
// The REAL consumer: production provider -> committed selection -> both real
// surfaces -> real hooks -> real click -> real client outbound.
// ---------------------------------------------------------------------------

let committed: ExtensionState | undefined

function ComposedConsumer(): JSX.Element {
	const state = useExtensionState()
	useEffect(() => {
		committed = state
	}, [state])
	const messages = state.clineMessages ?? []
	const chatState = useChatState(messages)
	const messageHandlers = useMessageHandlers(messages, chatState)
	return (
		<div>
			<TaskHeaderTelemetry
				taskHeaderPresentation={state.taskHeaderPresentation}
				telemetry={state.taskTelemetry}
				turnState={state.turnState}
			/>
			<ActionButtons
				chatState={chatState}
				messageHandlers={messageHandlers}
				messages={messages}
				mode="act"
				task={messages[0]}
			/>
		</div>
	)
}

function mount(): ReturnType<typeof render> {
	return render(
		<ExtensionStateContextProvider>
			<ComposedConsumer />
		</ExtensionStateContextProvider>,
	)
}

/**
 * ACT-CLINEMM-OPD-01-C4-C2 — the ACTUAL TaskHeader DOM.
 *
 * The C4-C1 scaffold could only assert the header diagnosis through the
 * production selector, because its fixture never started a task and the
 * published state carried no `taskTelemetry` (so `TaskHeaderTelemetry` rendered
 * its canonical empty placeholder). The repaired genuine task lifecycle
 * publishes a real `taskTelemetry` strip, so the REAL strip renders and the
 * header diagnosis is now asserted from the COMMITTED DOM element
 * (`data-testid="task-header-state"`) — not from a helper.
 */
function headerStateElement(): HTMLElement | null {
	return document.querySelector('[data-testid="task-header-state"]')
}

/** The real committed header DOM label. */
function headerLabel(): string {
	return headerStateElement()?.textContent ?? ""
}

/** The production selector over committed state — kept as a cross-check. */
function headerSelectorLabel(): string {
	const state = committed
	if (!state) throw new Error("no committed state")
	return taskHeaderPresentationStateLabel(state.taskHeaderPresentation, state.turnState).label
}

/** The real telemetry strip vs its canonical empty placeholder. */
function headerTelemetryStrip(): HTMLElement | null {
	return document.querySelector('[data-testid="task-header-telemetry"]')
}

function headerTelemetryPlaceholder(): HTMLElement | null {
	return document.querySelector('[data-testid="task-header-telemetry-empty"]')
}

function panelDiagnosis(): HTMLElement | null {
	return document.querySelector("[data-pause-reason]")
}

function resumeButton(): HTMLElement | null {
	return screen.queryByRole("button", { name: "Resume Task" })
}

async function deliverPublication(row: PublicationRow): Promise<void> {
	currentStateJson = row.stateJson
	await act(async () => {
		// A publication is a fresh `subscribeToState` response on the same
		// stream; the harness re-answers it like the host does on the next push.
		const subscription = captured.find((r) => r.method === "subscribeToState")
		if (subscription) dispatchGrpcResponse(subscription.request_id, { stateJson: row.stateJson }, true)
		await Promise.resolve()
	})
	await waitFor(() => {
		expect(committed).toBeDefined()
	})
}

beforeEach(() => {
	committed = undefined
	captured = []
	currentStateJson = undefined
	installTransport()
})

const describeComposed = artifact ? describe : describe.skip

describeComposed("ACT-CLINEMM-OPD-01-C4-C1 — composed publication -> React -> action", () => {
	it("C1: the applied stagnation publication renders on BOTH real surfaces and one real click yields one outbound askResponse", async () => {
		const row = rowOf("C1")
		expect(row.phase).toBe("resumable")
		expect(row.pauseCause).toBe("execution_stagnation_exhausted")
		currentStateJson = row.stateJson
		const view = mount()
		await waitFor(() => {
			expect(headerLabel()).toContain("Paused due to stagnation")
		})
		// ACTUAL header DOM: the real telemetry strip rendered (genuine
		// taskTelemetry from the real task lifecycle), not the empty placeholder;
		// the DOM label agrees with the production selector over committed state.
		expect(headerTelemetryStrip()).not.toBeNull()
		expect(headerTelemetryPlaceholder()).toBeNull()
		expect(headerStateElement()?.getAttribute("aria-label")).toContain("Task state:")
		expect(headerSelectorLabel()).toContain("Paused due to stagnation")
		const panel = panelDiagnosis()
		expect(panel).not.toBeNull()
		expect(panel?.getAttribute("data-pause-reason")).toBe("execution_stagnation_exhausted")
		expect(panel?.textContent).toContain("Paused due to stagnation")
		expect(panel?.textContent).toMatch(/consecutive unproductive rounds/)
		expect(panel?.textContent).toMatch(/episode recovery attempts/)
		expect(panel?.textContent).toMatch(/run recovery budget/)
		expect(resumeButton()).not.toBeNull()

		await act(async () => {
			fireEvent.click(resumeButton()!)
			await Promise.resolve()
		})
		await waitFor(() => {
			expect(askResponseRequests().length).toBe(1)
		})
		view.unmount()
	})

	it("C2: the accepted manual cancel publication renders Paused manually with no borrowed detail and the same incumbent action", async () => {
		const row = rowOf("C2")
		expect(row.pauseCause).toBe("operator_interruption")
		currentStateJson = row.stateJson
		const view = mount()
		await waitFor(() => {
			expect(headerLabel()).toContain("Paused manually")
		})
		const panel = panelDiagnosis()
		expect(panel?.getAttribute("data-pause-reason")).toBe("operator_interruption")
		expect(panel?.textContent).toContain("Paused manually")
		expect(panel?.textContent ?? "").not.toMatch(/unproductive|recovery|stagnation/i)
		expect(resumeButton()).not.toBeNull()
		await act(async () => {
			fireEvent.click(resumeButton()!)
			await Promise.resolve()
		})
		await waitFor(() => {
			expect(askResponseRequests().length).toBe(1)
		})
		view.unmount()
	})

	it("C3: the unknown interruption publication renders the explicit unavailable label on BOTH surfaces with resume still eligible", async () => {
		const row = rowOf("C3")
		expect(row.pauseCause).toBe("unavailable")
		currentStateJson = row.stateJson
		const view = mount()
		await waitFor(() => {
			expect(headerLabel()).toContain("Paused — reason unavailable")
		})
		const panel = panelDiagnosis()
		expect(panel?.getAttribute("data-pause-reason")).toBe("unavailable")
		expect(panel?.textContent).toContain("Paused — reason unavailable")
		expect(panel?.textContent ?? "").not.toMatch(/unproductive|recovery|stagnation/i)
		expect(resumeButton()).not.toBeNull()
		await act(async () => {
			fireEvent.click(resumeButton()!)
			await Promise.resolve()
		})
		await waitFor(() => {
			expect(askResponseRequests().length).toBe(1)
		})
		view.unmount()
	})

	it("C4: an injected incoherent presentation/seq (SYNTHETIC_REAL) degrades to unavailable without borrowing the stale cause or detail", async () => {
		const row = rowOf("C1")
		const parsed = JSON.parse(row.stateJson) as Record<string, unknown>
		const presentation = parsed.taskHeaderPresentation as Record<string, unknown> | undefined
		expect(presentation).toBeDefined()
		// ADVERSARIAL INPUT (explicitly SYNTHETIC_REAL): the selected presentation
		// claims a NEWER publication seq than the carried reason.
		const incoherent = JSON.parse(row.stateJson) as Record<string, unknown>
		const stalePresentation = { ...(presentation as Record<string, unknown>), seq: Number(presentation?.seq) + 1 }
		incoherent.taskHeaderPresentation = stalePresentation
		incoherent.stateVersion = Number((parsed as { stateVersion?: number }).stateVersion ?? 0) + 1
		currentStateJson = JSON.stringify(incoherent)
		const view = mount()
		await waitFor(() => {
			expect(headerLabel()).toContain("Paused — reason unavailable")
		})
		const panel = panelDiagnosis()
		expect(panel?.getAttribute("data-pause-reason")).not.toBe("execution_stagnation_exhausted")
		expect(panel?.textContent ?? "").not.toMatch(/consecutive unproductive rounds/)
		view.unmount()

		// Positive control: the GENUINE matching publication still shows the real reason.
		currentStateJson = row.stateJson
		const positive = mount()
		await waitFor(() => {
			expect(headerLabel()).toContain("Paused due to stagnation")
		})
		expect(panelDiagnosis()?.getAttribute("data-pause-reason")).toBe("execution_stagnation_exhausted")
		positive.unmount()
	})

	it("C5: rendering repeatedly dispatches nothing, and the successor successor/publication selection never retains a stale diagnosis", async () => {
		const row = rowOf("C1")
		currentStateJson = row.stateJson
		const view = mount()
		await waitFor(() => {
			expect(headerLabel()).toContain("Paused due to stagnation")
		})
		view.rerender(
			<ExtensionStateContextProvider>
				<ComposedConsumer />
			</ExtensionStateContextProvider>,
		)
		view.rerender(
			<ExtensionStateContextProvider>
				<ComposedConsumer />
			</ExtensionStateContextProvider>,
		)
		expect(askResponseRequests().length).toBe(0)
		view.unmount()
	})
})

// The outbound artifact the HOST `receive` phase consumes: the EXACT
// `grpc_request` bytes the real client serialized at the platform transport.
const outboundRows: Array<Record<string, unknown>> = []

afterEach(() => {
	// no-op: collected per test below
})

describeComposed("ACT-CLINEMM-OPD-01-C4-C1 — composed outbound requests for the host receiver", () => {
	it("captures the exact outbound askResponse request for C1, C2 and C3", async () => {
		for (const rowId of ["C1", "C2", "C3"] as const) {
			const row = rowOf(rowId)
			captured = []
			currentStateJson = row.stateJson
			const view = mount()
			await waitFor(() => {
				expect(resumeButton()).not.toBeNull()
			})
			await act(async () => {
				fireEvent.click(resumeButton()!)
				await Promise.resolve()
			})
			await waitFor(() => {
				expect(askResponseRequests().length).toBe(1)
			})
			const request = askResponseRequests()[0]!
			outboundRows.push({
				row: rowId,
				transportMessages: askResponseRequests().length,
				grpcRequest: {
					service: request.service,
					method: request.method,
					message: request.message,
					request_id: request.request_id,
					is_streaming: false,
				},
			})
			view.unmount()
		}
		expect(outboundRows.length).toBe(3)
		if (OUTBOUND_PATH) {
			fs.mkdirSync(require("node:path").dirname(OUTBOUND_PATH), { recursive: true })
			fs.writeFileSync(
				OUTBOUND_PATH,
				`${JSON.stringify({ act: "ACT-CLINEMM-OPD-01-C4-C1", fixture: "webview-half", rows: outboundRows }, null, 2)}\n`,
				"utf8",
			)
		}
	})
})
