import { captureActionableApprovalRequestIdFromState } from "@shared/approval-response-emission"
import type { ClineMessage, TurnPhase } from "@shared/ExtensionMessage"
import {
	isPostTerminalAuthorityDiagnosticEnabled,
	recordPostTerminalAuthoritySnapshot,
} from "@shared/post-terminal-authority-diagnostic"
import { EmptyRequest, StringRequest } from "@shared/proto/cline/common"
import { AskResponseRequest, NewTaskRequest } from "@shared/proto/cline/task"
import { IntentEvent } from "@shared/proto/cline/ui"
import { useCallback, useRef, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { SlashServiceClient, TaskServiceClient, UiServiceClient } from "@/services/grpc-client"
import { buttonsForPhase, getTurnStateMessage } from "../shared/buttonConfig"
import { turnAllowsFollowup } from "../shared/turnStateSelectors"
import type { ButtonActionInvocation, ChatState, MessageHandlers } from "../types/chatTypes"

function formatDraftText(text: string, activeQuote: string | null): string {
	if (!activeQuote) {
		return text
	}
	return `[context] \n>  ${activeQuote} \n[/context] \n\n ${text}`
}

// `/compact` and its aliases `/smol` and `/newtask` run a real SDK manual
// compaction via the condense RPC. Sending the literal text to the model would
// make it improvise a fake summary instead of compacting the context window
// (CLINE-2503). `/newtask` aliases compaction because condensing achieves its
// goal (continue working with a fresh, summarized context) without the legacy
// new_task tool.
function isCompactionCommand(text: string): boolean {
	return text === "/compact" || text === "/smol" || text === "/newtask"
}

// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION01:
// Local helper for the follow-up routing capture. Defined at module scope so
// the closure-captured `chatState` and `turnState` references stay stable
// across re-renders. The capture is OPT-IN.
function captureFollowupRoute(args: {
	route: string
	canSubmit: boolean
	hasPendingResponse: boolean
	hasPendingUserMessage: boolean
	turnStateSeq: number | undefined
	turnStatePhase: TurnPhase | undefined
	turnStateAnchorTs: number | undefined
	wireStateVersion: number | undefined
	wirePtadPushId: number | undefined
}) {
	if (!isPostTerminalAuthorityDiagnosticEnabled("webview")) {
		return
	}
	recordPostTerminalAuthoritySnapshot({
		origin: "webview",
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C2-CORRECTION01-REPLICA-TRUTH:
		// `captureKind: "followup-route"` disambiguates this decision from
		// input-section / action-buttons / webview-replica captures. Every
		// follow-up attempt (allowed AND blocked) emits exactly one record
		// so the per-attempt coverage gate can be enforced.
		captureKind: "followup-route",
		// Correlation-domain fix: stamp the wire-side
		// ExtensionState.stateVersion (same counter as the push boundary),
		// NOT turnState.seq. The turnState.seq is preserved as `legacySeq`.
		stateVersion: args.wireStateVersion ?? 0,
		_ptadPushId: args.wirePtadPushId,
		capturedAt: Date.now(),
		legacyPhase: args.turnStatePhase,
		legacySeq: args.turnStateSeq,
		legacyAnchorTs: args.turnStateAnchorTs,
		followupCanSubmit: args.canSubmit,
		followupRoute: args.route,
		pendingResponsePresent: args.hasPendingResponse,
		pendingUserMessagePresent: args.hasPendingUserMessage,
	})
}

/**
 * Custom hook for managing message handlers
 * Handles sending messages, button clicks, and task management
 */
export function useMessageHandlers(messages: ClineMessage[], chatState: ChatState): MessageHandlers {
	// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork reads
	// `backgroundCommandRunning` / `turnState` / the wire version + ptad push
	// id; upstream reads `cloudSessionsEnabled` / `cloudTaskTarget` in a
	// SECOND `useExtensionState()` call. One destructuring carrying the union
	// of both sides — the naive merge redeclared `backgroundCommandRunning`
	// and `turnState`.
	const {
		backgroundCommandRunning,
		turnState,
		stateVersion: wireStateVersion,
		_ptadPushId: wirePtadPushId,
		cloudSessionsEnabled,
		cloudTaskTarget,
	} = useExtensionState()
	const {
		setInputValue,
		activeQuote,
		setActiveQuote,
		setSelectedImages,
		setSelectedFiles,
		sendingDisabled,
		setSendingDisabled,
		enableButtons,
		setEnableButtons,
		pendingUserMessage,
		setPendingUserMessage,
		pendingResponse,
		setPendingResponse,
		clineAsk,
		lastMessage,
	} = chatState
	const cancelInFlightRef = useRef(false)
	const pendingResponseIdRef = useRef(0)
	// The first recovery action for an authoritative turn sequence owns that
	// sequence until the backend advances it. A ref makes competing click
	// handlers observe the claim before React can render the mirrored UI state.
	const recoveryClaimRef = useRef<number | undefined>(undefined)
	const [claimedRecoverySeq, setClaimedRecoverySeq] = useState<number | undefined>(undefined)
	// Recovery is available exactly when the footer offers Retry, so the composer,
	// the footer buttons and the embedded retry controls share one decision. Most
	// provider failures reach the error phase without an anchor message, so the
	// anchor only refines the button set (mistake_limit_reached shows Proceed).
	const recoverySeq =
		turnState?.phase === "error" &&
		buttonsForPhase(turnState, getTurnStateMessage(messages, turnState)).primaryAction === "retry"
			? turnState.seq
			: undefined
	const errorRecoveryAvailable = recoverySeq !== undefined
	const recoveryActionInFlight = recoverySeq !== undefined && claimedRecoverySeq === recoverySeq
	const claimErrorRecovery = useCallback(() => {
		if (recoverySeq === undefined) {
			return true
		}
		if (recoveryClaimRef.current === recoverySeq) {
			return false
		}
		recoveryClaimRef.current = recoverySeq
		setClaimedRecoverySeq(recoverySeq)
		return true
	}, [recoverySeq])
	const releaseErrorRecoveryClaim = useCallback(() => {
		if (recoverySeq !== undefined && recoveryClaimRef.current === recoverySeq) {
			recoveryClaimRef.current = undefined
			setClaimedRecoverySeq(undefined)
		}
	}, [recoverySeq])

	// Manual compaction does not take part in the recovery claim, so it is
	// unavailable while Retry / Start New Task are offered. The header button
	// and the typed /compact command both go through this gate.
	const compactTask = useCallback(async () => {
		if (errorRecoveryAvailable) {
			return false
		}
		await SlashServiceClient.condense(StringRequest.create({ value: "compact" }))
		return true
	}, [errorRecoveryAvailable])

	// Handle sending a message
	const handleSendMessage = useCallback(
		async (text: string, images: string[], files: string[]) => {
			const recoveryDraft = recoverySeq === undefined ? undefined : chatState.getDraftSnapshot()
			const submittedText = recoveryDraft?.text ?? text
			const submittedImages = recoveryDraft?.images ?? images
			const submittedFiles = recoveryDraft?.files ?? files
			const submittedQuote = recoveryDraft?.activeQuote ?? activeQuote
			let messageToSend = submittedText.trim()
			const hasContent = messageToSend || submittedImages.length > 0 || submittedFiles.length > 0

			// Prepend the active quote if it exists
			if (submittedQuote && hasContent) {
				messageToSend = formatDraftText(messageToSend, submittedQuote)
			}

			// Intercept the built-in slash commands when an active task exists.
			// ACT-CLINEMM-NEWTASK-DISTILLATION-HANDOFF-ARCHITECTURE01: /newtask
			// now honors the documented product contract (fresh task + distilled
			// context) by routing to TaskServiceClient.handoffWithContext, which
			// generates the handoff on the host and creates a fresh task via
			// controller.initTask. /compact and /smol still share the condense
			// RPC's same-task compaction contract (CLINE-2503).
			if (messages.length > 0 && messageToSend === "/newtask") {
				// Clear the input before awaiting the RPC — handoff resolves only
				// after the host generates the summary and creates the new task,
				// and the typed command lingering in the field the whole time
				// reads as if the send didn't register.
				setInputValue("")
				setActiveQuote(null)
				await TaskServiceClient.handoffWithContext(EmptyRequest.create({})).catch((err) =>
					console.error("Failed to handoff with context:", err),
				)
				if ("disableAutoScrollRef" in chatState) {
					;(chatState as any).disableAutoScrollRef.current = false
				}
				return
			}
			// Intercept the built-in compaction commands when an active task exists.
			// With no active task there is nothing to compact, so fall through to
			// normal new-task handling.
			//
			// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's own
			// `messageToSend === "/compact" || messageToSend === "/smol"` header
			// was superseded by upstream's `isCompactionCommand(...)` predicate
			// (which also covers the localised aliases). Keeping both nested
			// headers left the outer one unterminated.
			if (messages.length > 0 && isCompactionCommand(messageToSend)) {
				// While Retry / Start New Task are offered the command is neither
				// compacted nor sent to the model as text; the draft stays put.
				if (errorRecoveryAvailable) {
					return
				}
				// Clear the input before awaiting the RPC — condense resolves only
				// after compaction finishes, and the typed command lingering in the
				// field the whole time reads as if the send didn't register.
				setInputValue("")
				setActiveQuote(null)
				await compactTask().catch((err) => console.error("Failed to compact task:", err))
				if ("disableAutoScrollRef" in chatState) {
					;(chatState as any).disableAutoScrollRef.current = false
				}
				return
			}

			if (hasContent) {
				console.log("[ChatView] handleSendMessage - Sending message:", messageToSend)
				let messageSent = false
				const trackPromptSubmitted = (hasActiveTask: boolean) => {
					UiServiceClient.trackIntent(
						IntentEvent.create({
							action: "prompt_submitted",
							source: "chat_submit",
							hasText: messageToSend.length > 0,
							hasImages: submittedImages.length > 0,
							hasFiles: submittedFiles.length > 0,
							hasActiveTask,
							textLength: messageToSend.length,
						}),
					).catch((error) => console.error("Failed to track prompt submit:", error))
				}
				const clearSentMessageState = () => {
					setInputValue("")
					setActiveQuote(null)
					setSendingDisabled(true)
					setSelectedImages([])
					setSelectedFiles([])
					setEnableButtons(false)
				}
				const restorePendingMessageState = () => {
					setInputValue(text)
					setActiveQuote(activeQuote)
					setSendingDisabled(sendingDisabled)
					setSelectedImages(images)
					setSelectedFiles(files)
					setEnableButtons(enableButtons)
				}
				const beginPendingResponse = (pendingMessage?: ClineMessage) => {
					const id = ++pendingResponseIdRef.current
					// A follow-up submitted during an active stream is queued/steering feedback.
					// The authoritative streaming UI is already current, so forcing a loader could
					// duplicate it alongside content that is still visibly streaming.
					if (turnState?.phase !== "streaming") {
						setPendingResponse({
							id,
							turnStateSeq: turnState?.seq,
							messageCount: messages.length,
						})
					}
					const optimisticMessage = pendingMessage
						? {
								afterTs: Math.max(0, ...messages.map((message) => message.ts)),
								message: pendingMessage,
							}
						: undefined
					if (optimisticMessage) {
						setPendingUserMessage(optimisticMessage)
					}
					return { id, optimisticMessage }
				}
				const rollbackPendingResponse = (
					id: number,
					optimisticMessage: ReturnType<typeof beginPendingResponse>["optimisticMessage"],
				) => {
					setPendingResponse((current) => (current?.id === id ? undefined : current))
					if (optimisticMessage) {
						setPendingUserMessage((current) => (current === optimisticMessage ? undefined : current))
					}
				}
				const sendAskResponseWithPendingState = async (
					request: ReturnType<typeof AskResponseRequest.create>,
					options: { showPendingMessage?: boolean } = {},
				) => {
					trackPromptSubmitted(true)
					clearSentMessageState()
					const { id, optimisticMessage } = beginPendingResponse(
						options.showPendingMessage
							? {
									ts: Date.now(),
									type: "say",
									say: "user_feedback",
									text: request.text ?? "",
									images: request.images,
									files: request.files,
									partial: false,
								}
							: undefined,
					)
					try {
						await TaskServiceClient.askResponse(request)
					} catch (error) {
						rollbackPendingResponse(id, optimisticMessage)
						restorePendingMessageState()
						throw error
					}
				}
				const sendErrorRecoveryResponse = async () => {
					if (!recoveryDraft || !claimErrorRecovery()) {
						return false
					}
					const request = AskResponseRequest.create({
						responseType: "messageResponse",
						text: messageToSend,
						images: submittedImages,
						files: submittedFiles,
					})
					trackPromptSubmitted(true)
					const { id, optimisticMessage } = beginPendingResponse({
						ts: Date.now(),
						type: "say",
						say: "user_feedback",
						text: request.text ?? "",
						images: request.images,
						files: request.files,
						partial: false,
					})
					try {
						await TaskServiceClient.askResponse(request)
						chatState.consumeDraftSnapshot(recoveryDraft)
						return true
					} catch (error) {
						rollbackPendingResponse(id, optimisticMessage)
						releaseErrorRecoveryClaim()
						throw error
					}
				}

				if (recoveryDraft) {
					if (await sendErrorRecoveryResponse()) {
						if ("disableAutoScrollRef" in chatState) {
							;(chatState as any).disableAutoScrollRef.current = false
						}
					}
					return
				}

				if (messages.length === 0) {
					// Cloud selected means cloud requested, even without a repository: the
					// extension refuses an incomplete cloud request rather than running the
					// task locally behind a Cloud label.
					const runInCloud = !!cloudSessionsEnabled && cloudTaskTarget?.target === "cloud"
					const request = NewTaskRequest.create({
						text: messageToSend,
						images,
						// Local file paths cannot be read from a cloud sandbox; the composer
						// refuses a cloud send while files are attached.
						files: runInCloud ? [] : files,
						...(runInCloud
							? {
									executionTarget: "cloud",
									cloudRepoUrl: cloudTaskTarget.repoUrl,
									cloudBranch: cloudTaskTarget.branch,
								}
							: {}),
					})
					clearSentMessageState()
					trackPromptSubmitted(false)
					const { id, optimisticMessage } = beginPendingResponse({
						ts: Date.now(),
						type: "say",
						say: "task",
						text: messageToSend,
						images,
						files,
						partial: false,
					})
					try {
						await TaskServiceClient.newTask(request)
					} catch (error) {
						rollbackPendingResponse(id, optimisticMessage)
						restorePendingMessageState()
						throw error
					}
					messageSent = true
				} else if (turnState?.phase === "awaiting_approval") {
					// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2: this rejection-with-feedback
					// answers the ACTIONABLE approval row (the turn-state anchored
					// ask, not the tail row); capture its occurrence identity at
					// emission.
					const approvalRequestId = captureActionableApprovalRequestIdFromState(messages, turnState)
					await sendAskResponseWithPendingState(
						AskResponseRequest.create({
							responseType: "noButtonClicked",
							text: messageToSend,
							images,
							files,
							...(approvalRequestId ? { approvalRequestId } : {}),
						}),
					)
					messageSent = true
				} else if (clineAsk) {
					// For resume_task and resume_completed_task, use yesButtonClicked to match Resume button behavior
					// This ensures Enter key and Resume button work identically
					if (clineAsk === "resume_task" || clineAsk === "resume_completed_task") {
						// Resuming a task opened from history rebuilds the SDK session before the
						// extension echoes say:user_feedback, so without an optimistic bubble the
						// user's message would not appear until the (slow) resume finishes — the
						// chat would show only the Thinking loader in the meantime.
						await sendAskResponseWithPendingState(
							AskResponseRequest.create({
								responseType: "yesButtonClicked",
								text: messageToSend,
								images,
								files,
							}),
							{ showPendingMessage: turnState?.phase !== "streaming" },
						)
						messageSent = true
					} else {
						// All other ask types use messageResponse
						switch (clineAsk) {
							case "followup":
							case "plan_mode_respond":
							case "tool":
							case "browser_action_launch":
							case "command":
							case "command_output":
							case "use_mcp_server":
							case "use_subagents":
							case "completion_result":
							case "mistake_limit_reached":
							case "api_req_failed":
							case "new_task":
							case "condense":
							case "report_bug": {
								// Most askResponse sends need a temporary webview-only user bubble because the
								// extension will not echo the user's message until later. Active follow-up
								// questions are the exception: they are backed by the SDK's pending ask_question
								// resolver. When the user types a freeform answer instead of clicking one of the
								// option buttons, that resolver consumes the response before normal follow-up
								// routing and immediately appends the real say:user_feedback row. If we also add
								// an optimistic pending row here, the chat shows the same answer twice.
								const showPendingMessage = clineAsk !== "followup" && turnState?.phase !== "streaming"

								await sendAskResponseWithPendingState(
									AskResponseRequest.create({
										responseType: "messageResponse",
										text: messageToSend,
										images,
										files,
									}),
									{ showPendingMessage },
								)
								messageSent = true
								break
							}
						}
					}
				} else if (messages.length > 0) {
					// No clineAsk set, but there is an existing conversation. Route this to the
					// active session as a follow-up when the authoritative turnState says the
					// conversation is continuable — phases "completed" / "awaiting_followup" (the
					// agent finished or is waiting for the user) or "streaming" (interrupt with
					// feedback). The SDK does not emit a trailing ask:"completion_result", so
					// clineAsk is undefined even when the user can keep talking; turnState is
					// the source of truth.
					//
					// The previous `lastMessage.partial` / `api_req_started` fallback was
					// prose-derived state that has been removed: turnState is always present
					// in the state payload (the SdkController includes `turnState: tracker.get()`
					// in every webview state push), so a `undefined` turnState is a
					// missing-canonical-state condition, not a license to parse messages. The
					// phase rule is centralised in `shared/turnStateSelectors.ts`.
					// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION02:
					// Capture the follow-up routing decision at the BOUNDARY (before
					// branching) so C2 records show what happened when the follow-up
					// failed too. This is critical for distinguishing Case G (terminal
					// event vs follow-up transition gap) from Case I (chat reducer
					// stuck).
					if (turnAllowsFollowup(turnState)) {
						// Continue the conversation / interrupt with feedback.
						captureFollowupRoute({
							route: "clineAsk.turnAllowsFollowup.allowed",
							canSubmit: true,
							hasPendingResponse: pendingResponse !== undefined,
							hasPendingUserMessage: pendingUserMessage !== undefined,
							turnStateSeq: turnState?.seq,
							turnStatePhase: turnState?.phase,
							turnStateAnchorTs: turnState?.anchorTs,
							wireStateVersion,
							wirePtadPushId,
						})
						await sendAskResponseWithPendingState(
							AskResponseRequest.create({
								responseType: "messageResponse",
								text: messageToSend,
								images,
								files,
							}),
							{
								showPendingMessage: turnState?.phase === "completed" || turnState?.phase === "awaiting_followup",
							},
						)
						messageSent = true
					} else {
						// Capture the BLOCKED path. The route name carries the phase
						// that rejected the follow-up so C2 can attribute the failure.
						const blockingPhase = turnState?.phase ?? "unknown"
						captureFollowupRoute({
							route: `clineAsk.turnAllowsFollowup.blocked:${blockingPhase}`,
							canSubmit: false,
							hasPendingResponse: pendingResponse !== undefined,
							hasPendingUserMessage: pendingUserMessage !== undefined,
							turnStateSeq: turnState?.seq,
							turnStatePhase: turnState?.phase,
							turnStateAnchorTs: turnState?.anchorTs,
							wireStateVersion,
							wirePtadPushId,
						})
					}
				}

				// Every send path clears the draft before its RPC. Do not clear it again
				// here: the RPC can take a while (a cloud task provisions its sandbox
				// first) and the user may have typed a new draft in the meantime.
				if (messageSent) {
					// Reset auto-scroll
					if ("disableAutoScrollRef" in chatState) {
						;(chatState as any).disableAutoScrollRef.current = false
					}
				}
			}
		},
		[
			messages,
			clineAsk,
			turnState,
			activeQuote,
			recoverySeq,
			errorRecoveryAvailable,
			compactTask,
			claimErrorRecovery,
			releaseErrorRecoveryClaim,
			setInputValue,
			setActiveQuote,
			sendingDisabled,
			setSendingDisabled,
			setSelectedImages,
			setSelectedFiles,
			enableButtons,
			setEnableButtons,
			setPendingUserMessage,
			setPendingResponse,
			chatState,
			cloudSessionsEnabled,
			cloudTaskTarget,
		],
	)

	const clearTask = useCallback(
		async (source: "chat_new_task" | "navbar") => {
			UiServiceClient.trackIntent(
				IntentEvent.create({
					action: "new_task_clicked",
					source,
					hasActiveTask: messages.length > 0,
				}),
			).catch((error) => console.error("Failed to track new task click:", error))
			// Drop any unconfirmed optimistic message: if it lingered past an explicit
			// New Task, withPendingUserMessage would re-inject the old task (and its
			// attachments) into the freshly cleared transcript, leaving the chat stuck
			// on the previous task (#12924).
			setPendingUserMessage(undefined)
			setPendingResponse(undefined)
			await TaskServiceClient.clearTask(EmptyRequest.create({}))
		},
		[messages.length, setPendingUserMessage, setPendingResponse],
	)

	// Start a new task
	const startNewTask = useCallback(
		async (source: "chat_new_task" | "navbar" = "chat_new_task") => {
			if (!claimErrorRecovery()) {
				return false
			}
			// Quotes refer to rows in the task being closed. Keep independent draft
			// text and attachments, but do not carry stale task context forward.
			setActiveQuote(null)
			try {
				await clearTask(source)
			} catch (error) {
				releaseErrorRecoveryClaim()
				throw error
			}
			return true
		},
		[claimErrorRecovery, clearTask, releaseErrorRecoveryClaim, setActiveQuote],
	)

	// Execute button action based on type
	// Clear input state helper
	//
	// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's `clearInputState` helper
	// was dropped by the naive merge (upstream inlines the same three
	// assignments at each call site). The helper is restored so the fork's
	// `executeButtonAction` branch that calls it still resolves.
	const clearInputState = useCallback(() => {
		setInputValue("")
		setActiveQuote(null)
		setSelectedImages([])
		setSelectedFiles([])
	}, [setInputValue, setActiveQuote, setSelectedImages, setSelectedFiles])

	const executeButtonAction = useCallback(
		async (invocation: ButtonActionInvocation) => {
			switch (invocation.type) {
				case "retry": {
					if (!claimErrorRecovery()) {
						return false
					}
					// For API retry (api_req_failed), always send simple approval without content
					try {
						await TaskServiceClient.askResponse(
							AskResponseRequest.create({
								responseType: "yesButtonClicked",
							}),
						)
					} catch (error) {
						releaseErrorRecoveryClaim()
						throw error
					}
					break
				}
				case "approve":
				case "reject":
				case "proceed": {
					const { draft } = invocation
					const trimmedText = draft.text.trim()
					const hasContent = trimmedText.length > 0 || draft.images.length > 0 || draft.files.length > 0
					const text = hasContent ? formatDraftText(trimmedText, draft.activeQuote) : undefined
					const responseType = invocation.type === "reject" ? "noButtonClicked" : "yesButtonClicked"
					// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2: capture the actionable
					// approval occurrence identity AT EMISSION (the turn-state
					// anchored ask row the user's decision belongs to — never a
					// trailing unrelated transcript row), BEFORE any await. Never
					// derived from the then-current slot after awaiting.
					const approvalRequestId = captureActionableApprovalRequestIdFromState(messages, turnState)
					await TaskServiceClient.askResponse(
						AskResponseRequest.create({
							...(hasContent ? { responseType, text, images: draft.images, files: draft.files } : { responseType }),
							...(approvalRequestId ? { approvalRequestId } : {}),
						}),
					)
					chatState.consumeDraftSnapshot(draft)
					break
				}

				case "proceed_while_running":
					// Detach the running foreground terminal command: the agent
					// receives the partial output plus a log file path for the
					// rest, and the command keeps running in the terminal.
					await TaskServiceClient.proceedWhileRunningCommand(EmptyRequest.create({})).catch((err) =>
						console.error("Failed to proceed while running:", err),
					)
					break

				// ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01: Dismiss is
				// the advisory-secondary action. It sends `noButtonClicked` for
				// the mistake_limit_reached ask; the SdkInteractionCoordinator
				// translates that into `action: "continue"` (advisory) — the
				// session is NOT cleared and the task remains resumable.
				case "dismiss":
					if (clineAsk === "mistake_limit_reached") {
						await TaskServiceClient.askResponse(
							AskResponseRequest.create({
								responseType: "noButtonClicked",
							}),
						)
					}
					clearInputState()
					break

				case "new_task":
					if (clineAsk === "new_task") {
						// Reset context from the old task before the first await. A quote
						// selected while New Task is in flight belongs to the new draft.
						setActiveQuote(null)
						await TaskServiceClient.newTask(
							NewTaskRequest.create({
								text: lastMessage?.text,
								images: [],
								files: [],
							}),
						)
					} else {
						if (!(await startNewTask())) {
							return false
						}
					}
					break

				case "cancel": {
					if (cancelInFlightRef.current) {
						return false
					}
					cancelInFlightRef.current = true
					setSendingDisabled(true)
					setEnableButtons(false)
					try {
						if (backgroundCommandRunning) {
							// ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
							// The streaming-cancel button has no jobId in scope — it is
							// not bound to any specific backgrounded CommandJob. The
							// `cancelBackgroundCommand` RPC is `StringRequest`-typed and
							// the backend treats an empty `value` as "no jobId supplied"
							// (session-wide cancel fallback). Empty `StringRequest` is
							// therefore the correct shape here: it preserves the
							// jobId-targeted cancellation seam without fabricating an
							// identity this caller cannot know.
							await TaskServiceClient.cancelBackgroundCommand(StringRequest.create({ value: "" })).catch((err) =>
								console.error("Failed to cancel background command:", err),
							)
						}
						await TaskServiceClient.cancelTask(EmptyRequest.create({}))
					} finally {
						cancelInFlightRef.current = false
						// Clear any pending state that might interfere with resume
						setSendingDisabled(false)
						setEnableButtons(true)
					}
					break
				}

				case "utility":
					switch (clineAsk) {
						case "condense":
							await SlashServiceClient.condense(StringRequest.create({ value: lastMessage?.text })).catch((err) =>
								console.error(err),
							)
							break
						case "report_bug":
							await SlashServiceClient.reportBug(StringRequest.create({ value: lastMessage?.text })).catch((err) =>
								console.error(err),
							)
							break
					}
					break
			}

			if ("disableAutoScrollRef" in chatState) {
				;(chatState as any).disableAutoScrollRef.current = false
			}
			return true
		},
		[
			clineAsk,
			lastMessage,
			messages,
			turnState,
			startNewTask,
			chatState,
			backgroundCommandRunning,
			claimErrorRecovery,
			releaseErrorRecoveryClaim,
			setActiveQuote,
			setSendingDisabled,
			setEnableButtons,
		],
	)
	const retryFailedRequest = useCallback(() => executeButtonAction({ type: "retry" }), [executeButtonAction])

	// Handle task close button click
	const handleTaskCloseButtonClick = useCallback(() => {
		startNewTask()
	}, [startNewTask])

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
	 * Cancel a single background command by its jobId, WITHOUT
	 * also cancelling the entire task. Wired from the card-level
	 * `onCancelCommand(jobId)` callback on a backgrounded command
	 * row. Routes through the existing `cancelBackgroundCommand`
	 * gRPC handler with the jobId argument (added by this ACT's
	 * proto extension; the RPC is `StringRequest`-typed).
	 *
	 * Invariant: this dispatcher MUST NOT fabricate a jobId.
	 * The card-level cancel button is bound to a specific
	 * backgrounded CommandJob and always supplies a real id.
	 * If a caller invokes this without a jobId, the request is
	 * meaningless — we log and skip rather than emit an empty
	 * StringRequest that the backend would (legitimately)
	 * interpret as a session-wide cancel.
	 *
	 * This is the bounded dispatcher — it does NOT touch the
	 * task-cancel path, the existing `executeButtonAction("cancel")`
	 * streaming-cancel button, or the global abort button.
	 */
	const cancelBackgroundCommandByJobId = useCallback(async (jobId?: string) => {
		if (!jobId) {
			console.warn("cancelBackgroundCommandByJobId called without jobId; skipping (no identity to cancel)")
			return
		}
		try {
			const request = StringRequest.create({ value: jobId })
			await TaskServiceClient.cancelBackgroundCommand(request).catch((err) => {
				console.error("Failed to cancel background command:", err)
			})
		} catch (err) {
			console.error("Failed to dispatch cancelBackgroundCommand:", err)
		}
	}, [])

	return {
		errorRecoveryAvailable,
		recoveryActionInFlight,
		compactTask,
		handleSendMessage,
		executeButtonAction,
		handleTaskCloseButtonClick,
		retryFailedRequest,
		startNewTask,
		cancelBackgroundCommandByJobId,
	}
}
