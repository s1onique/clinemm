import { GeneratedMediaContent } from "@cline/ui"
import { COMMAND_OUTPUT_STRING } from "@shared/combineCommandSequences"
import {
	ClineApiReqInfo,
	ClineAskQuestion,
	ClineAskUseMcpServer,
	ClineMessage,
	ClinePlanModeResponse,
	ClineSayTool,
	COMPLETION_RESULT_CHANGES_FLAG,
} from "@shared/ExtensionMessage"
import { BooleanRequest, StringRequest } from "@shared/proto/cline/common"
import { Mode } from "@shared/storage/types"
import deepEqual from "fast-deep-equal"
import {
	BellIcon,
	ChevronDownIcon,
	ChevronRightIcon,
	FileCode2Icon,
	FilePlus2Icon,
	FoldVerticalIcon,
	ImageUpIcon,
	LightbulbIcon,
	Link2Icon,
	LoaderCircleIcon,
	PencilIcon,
	SearchIcon,
	SettingsIcon,
	SquareArrowOutUpRightIcon,
	SquareMinusIcon,
	TerminalIcon,
	TriangleAlertIcon,
} from "lucide-react"
import { MouseEvent, memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSize } from "react-use"
import { isOptionsAskActive } from "@/components/chat/chat-view/shared/buttonConfig"
import { canRestoreWorkspaceFromMessage, getPolicyRefusedStatusLabel } from "@/components/chat/chat-view/utils/messageUtils"
import { OptionsButtons } from "@/components/chat/OptionsButtons"
import { CloudProvisioningRow } from "@/components/cloud/CloudProvisioningRow"
import { WithCopyButton } from "@/components/common/CopyButton"
import Thumbnails from "@/components/common/Thumbnails"
import McpResponseDisplay from "@/components/mcp/chat-display/McpResponseDisplay"
import McpResourceRow from "@/components/mcp/configuration/tabs/installed/server-row/McpResourceRow"
import McpToolRow from "@/components/mcp/configuration/tabs/installed/server-row/McpToolRow"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { cn } from "@/lib/utils"
import { FileServiceClient, UiServiceClient } from "@/services/grpc-client"
import { findMatchingResourceOrTemplate } from "@/utils/mcp"
import CodeAccordian, { cleanPathPrefix } from "../common/CodeAccordian"
import { canonicalizeJobExecutionState } from "./background-jobs/backgroundJobPanelProjection"
import { CommandOutputContent, CommandOutputRow } from "./CommandOutputRow"
import CompactionRow from "./CompactionRow"
import { CompletionOutputRow } from "./CompletionOutputRow"
import { DiffEditRow } from "./DiffEditRow"
import ErrorRow from "./ErrorRow"
import { FeatureTip } from "./FeatureTip"
import HookMessage from "./HookMessage"
import { MarkdownRow } from "./MarkdownRow"
import NewTaskPreview from "./NewTaskPreview"
import PlanCompletionOutputRow from "./PlanCompletionOutputRow"
import QuoteButton from "./QuoteButton"
import ReportBugPreview from "./ReportBugPreview"
import { RequestStartRow } from "./RequestStartRow"
import SearchResultsDisplay from "./SearchResultsDisplay"
import SubagentStatusRow from "./SubagentStatusRow"
import { TerminalTelemetryFooter } from "./TerminalTelemetryFooter"
import { ThinkingRow } from "./ThinkingRow"
import { resolveCompletionReportPresentation, resolveTerminalReportFraming } from "./terminalReportFraming"
import UserMessage from "./UserMessage"

const HEADER_CLASSNAMES = "flex items-center gap-2.5 mb-3"

/**
 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
 * Cheap, conservative helper to extract a CommandJob jobId from a
 * say:"command" row's text. Mirrors the helper inside
 * `CommandOutputRow.tsx` (`extractJobIdFromOutput`) but operates on
 * the FULL message text (rather than the post-COMMAND_OUTPUT_STRING
 * output slice) — the chat-row needs the jobId BEFORE the row is
 * rendered, and the envelope may sit anywhere after the
 * COMMAND_OUTPUT_STRING marker.
 *
 * Returns `undefined` if the message text does not contain a
 * backgrounded-run envelope (the conservative default — non-background
 * rows are not projected).
 */
function extractJobIdFromCommandOutput(text: string): string | undefined {
	if (!text) return undefined
	const m = text.match(/"jobId"\s*:\s*"([^"]+)"/)
	return m?.[1]
}

interface ChatRowProps {
	message: ClineMessage
	isExpanded: boolean
	onToggleExpand: (ts: number, options?: { preserveAutoScroll?: boolean }) => void
	lastModifiedMessage?: ClineMessage
	isLast: boolean
	onHeightChange: (isTaller: boolean) => void
	onLastRowContentChange: () => void
	inputValue?: string
	sendMessageFromChatRow?: (text: string, images: string[], files: string[]) => void
	onSetQuote: (text: string) => void
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
	 * Cancel a backgrounded command. Receives the jobId extracted
	 * from the row's running envelope so the dispatcher can target
	 * a single job (multi-job sessions preserve independent
	 * cancellation targets — see BGCARD-05). The legacy
	 * `onCancelCommand()` no-argument signature is still supported
	 * for callers that want the session-wide cancel; the new
	 * jobId-aware signature is preferred.
	 */
	onCancelCommand?: (jobId?: string) => void
	mode?: Mode
	reasoningContent?: string
	responseStarted?: boolean
	retryFailedRequest?: () => Promise<boolean>
}

export interface QuoteButtonState {
	visible: boolean
	top: number
	left: number
	selectedText: string
}

interface ChatRowContentProps extends Omit<ChatRowProps, "onHeightChange" | "onLastRowContentChange"> {
	onLastRowContentChange?: () => void
}

export const ProgressIndicator = () => <LoaderCircleIcon className="size-2 mr-2 animate-spin" />
const InvisibleSpacer = () => <div aria-hidden className="h-px" />

const ChatRow = memo(
	(props: ChatRowProps) => {
		const { isLast, onHeightChange, message } = props
		// Store the previous height to compare with the current height
		// This allows us to detect changes without causing re-renders
		const prevHeightRef = useRef(0)

		// ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W3 L/F/G).
		//
		// Telemetry is published for THREE runtime outcomes, and only the
		// COMPLETED one lands on a `completion_result` row (which renders its own
		// footer inside `CompletionOutputRow`). The other two ride ordinary rows:
		//
		//   aborted -> the `ask:"resume_task"` row published by cancelTask
		//   failed  -> the `ask:"api_req_failed"` / `say:"error"` row
		//
		// Without this branch those footers would be published and persisted but
		// NEVER displayed, so display and copy/export would disagree. The row is
		// only excluded for `completion_result`, where rendering it here would show
		// the same footer twice.
		const isCompletionReportRow = message.ask === "completion_result" || message.say === "completion_result"
		const standaloneTelemetryReport = isCompletionReportRow ? undefined : message.terminalTelemetryReport

		const [chatrow, { height }] = useSize(
			<div className="relative pt-2.5 px-4">
				<ChatRowContent {...props} />
				<TerminalTelemetryFooter report={standaloneTelemetryReport} />
			</div>,
		)

		useEffect(() => {
			// used for partials command output etc.
			// NOTE: it's important we don't distinguish between partial or complete here since our scroll effects in chatview need to handle height change during partial -> complete
			const isInitialRender = prevHeightRef.current === 0 // prevents scrolling when new element is added since we already scroll for that
			// height starts off at Infinity
			if (isLast && height !== 0 && height !== Number.POSITIVE_INFINITY && height !== prevHeightRef.current) {
				if (!isInitialRender) {
					onHeightChange(height > prevHeightRef.current)
				}
				prevHeightRef.current = height
			}
		}, [height, isLast, onHeightChange])

		// we cannot return null as virtuoso does not support it so we use a separate visibleMessages array to filter out messages that should not be rendered
		return chatrow
	},
	// memo does shallow comparison of props, so we need to do deep comparison of arrays/objects whose properties might change
	deepEqual,
)

export default ChatRow

export const ChatRowContent = memo(
	({
		message,
		isExpanded,
		onToggleExpand,
		lastModifiedMessage,
		isLast,
		inputValue,
		sendMessageFromChatRow,
		onSetQuote,
		onCancelCommand,
		onLastRowContentChange,
		mode,
		reasoningContent,
		responseStarted,
		retryFailedRequest,
	}: ChatRowContentProps) => {
		const {
			backgroundEditEnabled: backgroundEditSetting,
			mcpServers,
			vscodeTerminalExecutionMode,
			clineMessages,
			showFeatureTips,
			thinkingPresentation,
			// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
			// Per-job lifecycle projection. The chat-row consults this map
			// to override the historical `commandExecutionDisposition` flag
			// when the authoritative CommandJob has finalized.
			backgroundCommandJobStates,
			// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: upstream aliases the raw
			// flag as `checkpointsSetting`; the fork read the same field
			// under its plain name. One alias — the naive merge declared
			// `enableCheckpointsSetting` twice and `turnState` twice.
			enableCheckpointsSetting: checkpointsSetting,
			turnState,
			currentCloudTask,
		} = useExtensionState()
		// Cloud tasks edit files inside the sandbox: there is no local editor to
		// preview in, so diffs render inline, and no local workspace to checkpoint.
		const backgroundEditEnabled = backgroundEditSetting || !!currentCloudTask
		const enableCheckpointsSetting = checkpointsSetting && !currentCloudTask
		const [quoteButtonState, setQuoteButtonState] = useState<QuoteButtonState>({
			visible: false,
			top: 0,
			left: 0,
			selectedText: "",
		})
		const contentRef = useRef<HTMLDivElement>(null)

		// Command output expansion state (for all messages, but only used by command messages)
		const [isOutputFullyExpanded, setIsOutputFullyExpanded] = useState(false)
		const prevCommandExecutingRef = useRef<boolean>(false)

		const hasAutoExpandedRef = useRef(false)
		const hasAutoCollapsedRef = useRef(false)
		const prevIsLastRef = useRef(isLast)

		// Auto-expand completion output when it's the last message (runs once per message)
		useEffect(() => {
			const isCompletionResult = message.ask === "completion_result" || message.say === "completion_result"

			// Auto-expand if it's last and we haven't already auto-expanded
			if (isLast && isCompletionResult && !hasAutoExpandedRef.current) {
				hasAutoExpandedRef.current = true
				hasAutoCollapsedRef.current = false // Reset the auto-collapse flag when expanding
			}
		}, [isLast, message.ask, message.say])

		// Auto-collapse completion output ONCE when transitioning from last to not-last
		useEffect(() => {
			const isCompletionResult = message.ask === "completion_result" || message.say === "completion_result"
			const wasLast = prevIsLastRef.current

			// Only auto-collapse if transitioning from last to not-last, and we haven't already auto-collapsed
			if (wasLast && !isLast && isCompletionResult && !hasAutoCollapsedRef.current) {
				hasAutoCollapsedRef.current = true
				hasAutoExpandedRef.current = false // Reset the auto-expand flag when collapsing
			}

			prevIsLastRef.current = isLast
		}, [isLast, message.ask, message.say])

		const [cost, _apiReqCancelReason, apiReqStreamingFailedMessage] = useMemo(() => {
			if (message.text != null && message.say === "api_req_started") {
				const info: ClineApiReqInfo = JSON.parse(message.text)
				return [info.cost, info.cancelReason, info.streamingFailedMessage]
			}
			return [undefined, undefined, undefined]
		}, [message.text, message.say])

		// when resuming task last won't be api_req_failed but a resume_task message so api_req_started will show loading spinner. that's why we just remove the last api_req_started that failed without streaming anything
		const apiRequestFailedMessage =
			isLast && lastModifiedMessage?.ask === "api_req_failed" ? lastModifiedMessage?.text : undefined

		const type = message.type === "ask" ? message.ask : message.say

		const isCommandMessage = type === "command"
		// Check if command has output to determine if it's actually executing
		const commandHasOutput = message.text?.includes(COMMAND_OUTPUT_STRING) ?? false
		// ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
		// A command is "backgrounded" when the lifecycle disposition
		// stamped by the message-translator says so. This is the
		// single authoritative signal that the underlying CommandJob
		// is still alive — the row is NOT terminal, the Cancel
		// affordance MUST remain available, and the status pill MUST
		// read "Backgrounded" (NOT "Completed").
		const historicalIsCommandBackgrounded = isCommandMessage && message.commandExecutionDisposition === "backgrounded"
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
		// Live override. The historical `commandExecutionDisposition`
		// was stamped ONCE by the message-translator at content_end
		// and is never re-stamped (see BGCL-09). After the underlying
		// CommandJob reaches terminality, the per-job projection
		// `backgroundCommandJobStates[jobId]` says so — we override
		// the historical flag so the row flips to terminal / hides
		// the Cancel affordance. The historical `clineMessages` entry
		// is NOT mutated (CPJ-CTL-01); only this render-projection
		// is.
		const backgroundedJobId = isCommandMessage ? extractJobIdFromCommandOutput(message.text ?? "") : undefined
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
		// (correction01): the projection value is one of
		// `"running"` / `"exited"` / `"cancelled"` /
		// `"deadline_exceeded"` / `"spawn_failed"` /
		// `"containment_failed"` / `"terminal"` / undefined.
		// Only the literal string `"running"` means the job is
		// still in flight; EVERY OTHER value (including the
		// legacy `"terminal"`) means the job has settled.
		const liveProjectionValue = backgroundedJobId !== undefined ? backgroundCommandJobStates?.[backgroundedJobId] : undefined
		// ACT-CLINEMM-BJCC-06 (W3): the host state is CANONICALISED into the same
		// closed vocabulary the background panel uses. A state this webview build
		// does not recognise must stay visibly unknown — without this, the raw
		// string had no CommandStatusMap entry and the row fell through to the
		// "Completed" default, presenting an unknown execution outcome as success.
		const liveProjectionState =
			liveProjectionValue !== undefined ? canonicalizeJobExecutionState(liveProjectionValue) : undefined
		const liveProjectionTerminal = liveProjectionState !== undefined && liveProjectionState !== "running"
		// Pass through the exact terminal reason for the renderer
		// to surface on the pill (Cancelled / Deadline exceeded /
		// Spawn failed / Containment failed / Completed / etc.).
		// Only forward when the row is actually terminal — the
		// renderer treats the prop as authoritative, so a
		// stray "running" value must NOT leak through.
		const liveProjectionTerminalValue = liveProjectionTerminal ? liveProjectionState : undefined
		const isCommandBackgrounded = historicalIsCommandBackgrounded && !liveProjectionTerminal
		// A command is executing if it has output but hasn't completed yet
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
		// When the live projection says terminal, the row is no longer
		// executing — the underlying job has settled. We override
		// `isCommandExecuting` to false so the Cancel button hides
		// (CommandOutputRow.showCancelButton is OR'd over all three
		// flags: isCommandExecuting || isCommandPending || isCommandBackgrounded).
		const isCommandExecuting = isCommandMessage && !message.commandCompleted && commandHasOutput && !liveProjectionTerminal
		// A command is pending if it hasn't started (no output) and hasn't completed
		const isCommandPending =
			isCommandMessage && isLast && !message.commandCompleted && !commandHasOutput && !liveProjectionTerminal
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
		// When the live projection says terminal, the row's pill must
		// read "Completed" (the natural terminal lifecycle surface) —
		// not "Skipped" (the getCommandStatusText default when no
		// flag matches) and not "Backgrounded" (the stale historical
		// marker). We override `isCommandCompleted` to true so the
		// pill text + the Cancel-hiding predicate BOTH pick up the
		// terminal state. Historical `message.commandCompleted: false`
		// is preserved verbatim (CPJ-CTL-01).
		const isCommandCompleted = isCommandMessage && (message.commandCompleted === true || liveProjectionTerminal)

		const isMcpServerResponding = isLast && lastModifiedMessage?.say === "mcp_server_request_started"

		const handleToggle = useCallback(() => {
			onToggleExpand(message.ts)
		}, [onToggleExpand, message.ts])

		// --- Quote Button Logic ---
		// MOVE handleQuoteClick INSIDE ChatRowContent
		const handleQuoteClick = useCallback(() => {
			onSetQuote(quoteButtonState.selectedText)
			window.getSelection()?.removeAllRanges() // Clear the browser selection
			setQuoteButtonState({ visible: false, top: 0, left: 0, selectedText: "" })
		}, [onSetQuote, quoteButtonState.selectedText]) // <-- Use onSetQuote from props

		const handleMouseUp = useCallback((event: MouseEvent<HTMLDivElement>) => {
			// Get the target element immediately, before the timeout
			const targetElement = event.target as Element
			const isClickOnButton = !!targetElement.closest(".quote-button-class")

			// Delay the selection check slightly
			setTimeout(() => {
				// Now, check the selection state *after* the browser has likely updated it
				const selection = window.getSelection()
				const selectedText = selection?.toString().trim() ?? ""

				let shouldShowButton = false
				let buttonTop = 0
				let buttonLeft = 0
				let textToQuote = ""

				// Condition 1: Check if there's a valid, non-collapsed selection within bounds
				// Ensure contentRef.current still exists in case component unmounted during timeout
				if (selectedText && contentRef.current && selection && selection.rangeCount > 0 && !selection.isCollapsed) {
					const range = selection.getRangeAt(0)
					const rangeRect = range.getBoundingClientRect()
					// Re-check ref inside timeout and ensure containerRect is valid
					const containerRect = contentRef.current?.getBoundingClientRect()

					if (containerRect) {
						// Check if containerRect was successfully obtained
						const tolerance = 5 // Allow for a small pixel overflow (e.g., for margins)
						const isSelectionWithin =
							rangeRect.top >= containerRect.top &&
							rangeRect.left >= containerRect.left &&
							rangeRect.bottom <= containerRect.bottom + tolerance && // Added tolerance
							rangeRect.right <= containerRect.right

						if (isSelectionWithin) {
							shouldShowButton = true // Mark that we should show the button
							const buttonHeight = 30
							// Calculate the raw top position relative to the container, placing it above the selection
							const calculatedTop = rangeRect.top - containerRect.top - buttonHeight - 5 // Subtract button height and a small margin
							// Allow the button to potentially have a negative top value
							buttonTop = calculatedTop
							buttonLeft = Math.max(0, rangeRect.left - containerRect.left) // Still prevent going left of container
							textToQuote = selectedText
						}
					}
				}

				// Decision: Set the state based on whether we should show or hide
				if (shouldShowButton) {
					// Scenario A: Valid selection exists -> Show button
					setQuoteButtonState({
						visible: true,
						top: buttonTop,
						left: buttonLeft,
						selectedText: textToQuote,
					})
				} else if (!isClickOnButton) {
					// Scenario B: No valid selection AND click was NOT on button -> Hide button
					setQuoteButtonState({ visible: false, top: 0, left: 0, selectedText: "" })
				}
				// Scenario C (Click WAS on button): Do nothing here, handleQuoteClick takes over.
			}, 0) // Delay of 0ms pushes execution after current event cycle
		}, []) // Dependencies remain empty

		const [icon, title] = useMemo(() => {
			switch (type) {
				case "error":
					return [
						<span className="codicon codicon-error text-error mb-[-1.5px]" />,
						<span className="text-error font-bold">Error</span>,
					]
				// ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01: the
				// `mistake_limit_reached` ask is an advisory, not an error.
				// The chat row header must NOT use destructive styling
				// (text-error, error icon). Use a neutral info icon and
				// informational wording so the user understands the notice
				// is non-blocking.
				case "mistake_limit_reached":
					return [
						<span aria-hidden="true" className="codicon codicon-info text-foreground mb-[-1.5px]" />,
						<span className="text-foreground font-bold">Advisory: repeated protocol errors</span>,
					]
				case "command": {
					// ACT-CLINEMM-REJECTED-COMMAND-PRESENTATION-TRUTH01:
					// Distinguish a row that never reached the executor
					// (input-validation / policy / control-plane skip) from
					// one that genuinely executed or is awaiting approval.
					// The hardcoded approval-language heading is reserved
					// for actions that actually awaited user authorization.
					// Rejection before execution is a request-lifecycle event
					// and must NOT borrow approval wording.
					if (message.commandExecutionDisposition === "rejected_before_execution") {
						return [
							<TerminalIcon className="text-foreground size-2" />,
							<span className="font-bold text-foreground">Command was rejected before execution:</span>,
						]
					}
					return [
						<TerminalIcon className="text-foreground size-2" />,
						<span className="font-bold text-foreground">Cline wants to execute this command:</span>,
					]
				}
				case "use_mcp_server":
					const mcpServerUse = JSON.parse(message.text || "{}") as ClineAskUseMcpServer
					return [
						isMcpServerResponding ? (
							<ProgressIndicator />
						) : (
							<span className="codicon codicon-server text-foreground mb-[-1.5px]" />
						),
						<span className="ph-no-capture font-bold text-foreground break-words">
							Cline wants to {mcpServerUse.type === "use_mcp_tool" ? "use a tool" : "access a resource"} on the{" "}
							<code className="break-all">{mcpServerUse.serverName}</code> MCP server:
						</span>,
					]
				case "api_req_started":
					// API request rows no longer render the request payload/cost accordion.
					// Thinking/reasoning is handled directly in the api_req_started renderer below.
					return [null, null]
				case "followup":
					return [
						<span className="codicon codicon-question text-foreground mb-[-1.5px]" />,
						<span className="font-bold text-foreground">Cline has a question:</span>,
					]
				default:
					return [null, null]
			}
		}, [type, isMcpServerResponding, message.text])

		const tool = useMemo(() => {
			if (message.ask === "tool" || message.say === "tool") {
				return JSON.parse(message.text || "{}") as ClineSayTool
			}
			return null
		}, [message.ask, message.say, message.text])

		const conditionalRulesInfo = useMemo(() => {
			if (message.say !== "conditional_rules_applied" || !message.text) return null
			try {
				const parsed = JSON.parse(message.text) as unknown
				if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as any).rules)) {
					return null
				}
				return parsed as {
					rules: Array<{ name: string; matchedConditions: Record<string, string[]> }>
				}
			} catch {
				return null
			}
		}, [message.say, message.text])

		// Helper function to check if file is an image
		const isImageFile = (filePath: string): boolean => {
			const imageExtensions = [".png", ".jpg", ".jpeg", ".webp"]
			const extension = filePath.toLowerCase().split(".").pop()
			return extension ? imageExtensions.includes(`.${extension}`) : false
		}

		if (conditionalRulesInfo) {
			const names = conditionalRulesInfo.rules.map((r: { name: string }) => r.name).join(", ")
			return (
				<div className={HEADER_CLASSNAMES}>
					<span style={{ fontWeight: "bold" }}>Conditional rules applied:</span>
					<span className="ph-no-capture break-words whitespace-pre-wrap">{names}</span>
				</div>
			)
		}

		if (tool) {
			// ACT-CLINEMM-ALM-05-C3 (R1): consume the host-owned TRUSTED
			// `policyRefused` marker on the actual production tool-result row.
			// The classification comes ONLY from the marker the translator
			// stamped from the strictly-decoded typed refusal (through
			// `getPolicyRefusedStatusLabel`); it is never inferred from the
			// free-text error body, output or model text. Absent marker (a
			// genuine operator decline, a tool failure, a cancellation, a
			// success) leaves the incumbent presentation untouched.
			const policyRefusedLabel = getPolicyRefusedStatusLabel(message)
			const colorMap = {
				red: "var(--vscode-errorForeground)",
				yellow: "var(--vscode-editorWarning-foreground)",
				green: "var(--vscode-charts-green)",
			}
			const toolIcon = (name: string, color?: string, rotation?: number, title?: string) => (
				<span
					className={`codicon codicon-${name} ph-no-capture`}
					style={{
						color: color ? colorMap[color as keyof typeof colorMap] || color : "var(--vscode-foreground)",
						marginBottom: "-1.5px",
						transform: rotation ? `rotate(${rotation}deg)` : undefined,
					}}
					title={title}
				/>
			)

			// ACT-CLINEMM-ALM-05-C3 (R1): the incumbent per-tool body is
			// UNCHANGED. The only added behaviour is that a row carrying the
			// host-owned trusted `policyRefused` marker also renders the
			// "Policy refused" status label (below). A genuine operator
			// decline, a tool failure, a cancellation and a success carry no
			// marker and render exactly as before — no relabel, no new action.
			const renderToolRow = () => {
				switch (tool.tool) {
					case "editedExistingFile":
						const content = tool?.content || ""
						const isApplyingPatch = content?.startsWith("%%bash") && !content.endsWith("*** End Patch\nEOF")
						const editToolTitle = isApplyingPatch
							? "Cline is creating patches to edit this file:"
							: "Cline wants to edit this file:"
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<PencilIcon className="size-2" />
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This file is outside of your workspace")}
									<span style={{ fontWeight: "bold" }}>{editToolTitle}</span>
								</div>
								{backgroundEditEnabled && tool.path && (tool.diff || tool.content) ? (
									<DiffEditRow
										canOpenFile={!currentCloudTask}
										isLoading={message.partial}
										patch={tool.diff || tool.content!}
										path={tool.path}
										startLineNumbers={tool.startLineNumbers}
									/>
								) : (
									<CodeAccordian
										// isLoading={message.partial}
										code={tool.content}
										isExpanded={isExpanded}
										onToggleExpand={handleToggle}
										path={tool.path!}
									/>
								)}
							</div>
						)
					case "fileDeleted":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<SquareMinusIcon className="size-2" />
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This file is outside of your workspace")}
									<span style={{ fontWeight: "bold" }}>Cline wants to delete this file:</span>
								</div>
								<CodeAccordian
									// isLoading={message.partial}
									code={tool.content}
									isExpanded={isExpanded}
									onToggleExpand={handleToggle}
									path={tool.path!}
								/>
							</div>
						)
					case "newFileCreated":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<FilePlus2Icon className="size-2" />
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This file is outside of your workspace")}
									<span className="font-bold">Cline wants to create a new file:</span>
								</div>
								{backgroundEditEnabled && tool.path && tool.content ? (
									<DiffEditRow
										canOpenFile={!currentCloudTask}
										patch={tool.content}
										path={tool.path}
										startLineNumbers={tool.startLineNumbers}
									/>
								) : (
									<CodeAccordian
										code={tool.content!}
										isExpanded={isExpanded}
										isLoading={message.partial}
										onToggleExpand={handleToggle}
										path={tool.path!}
									/>
								)}
							</div>
						)
					case "readFile":
						const isImage = isImageFile(tool.path || "")
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									{isImage ? <ImageUpIcon className="size-2" /> : <FileCode2Icon className="size-2" />}
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This file is outside of your workspace")}
									<span className="font-bold">Cline wants to read this file:</span>
								</div>
								<div className="bg-code rounded-sm overflow-hidden border border-editor-group-border">
									<div
										className={cn(
											"text-description flex items-center cursor-pointer select-none py-2 px-2.5",
											{
												"cursor-default select-text": isImage,
											},
										)}
										onClick={() => {
											if (!isImage) {
												FileServiceClient.openFile(StringRequest.create({ value: tool.content })).catch(
													(err) => console.error("Failed to open file:", err),
												)
											}
										}}>
										{tool.path?.startsWith(".") && <span>.</span>}
										{tool.path && !tool.path.startsWith(".") && <span>/</span>}
										<span className="ph-no-capture whitespace-nowrap overflow-hidden text-ellipsis mr-2 text-left [direction: rtl]">
											{`${cleanPathPrefix(tool.path ?? "")}\u200E`}
											{tool.readLineStart != null ? (
												<span className="opacity-80">
													{" "}
													({tool.readLineStart}
													{tool.readLineEnd != null ? `-${tool.readLineEnd}` : "+"})
												</span>
											) : null}
										</span>
										<div className="grow" />
										{!isImage && <SquareArrowOutUpRightIcon className="size-2" />}
									</div>
								</div>
							</div>
						)
					case "listFilesTopLevel":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									{toolIcon("folder-opened")}
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This is outside of your workspace")}
									<span style={{ fontWeight: "bold" }}>
										{message.type === "ask"
											? "Cline wants to view the top level files in this directory:"
											: "Cline viewed the top level files in this directory:"}
									</span>
								</div>
								<CodeAccordian
									code={tool.content!}
									isExpanded={isExpanded}
									language="shell-session"
									onToggleExpand={handleToggle}
									path={tool.path!}
								/>
							</div>
						)
					case "listFilesRecursive":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									{toolIcon("folder-opened")}
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This is outside of your workspace")}
									<span style={{ fontWeight: "bold" }}>
										{message.type === "ask"
											? "Cline wants to recursively view all files in this directory:"
											: "Cline recursively viewed all files in this directory:"}
									</span>
								</div>
								<CodeAccordian
									code={tool.content!}
									isExpanded={isExpanded}
									language="shell-session"
									onToggleExpand={handleToggle}
									path={tool.path!}
								/>
							</div>
						)
					case "listCodeDefinitionNames":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									{toolIcon("file-code")}
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This file is outside of your workspace")}
									<span style={{ fontWeight: "bold" }}>
										{message.type === "ask"
											? "Cline wants to view source code definition names used in this directory:"
											: "Cline viewed source code definition names used in this directory:"}
									</span>
								</div>
								<CodeAccordian
									code={tool.content!}
									isExpanded={isExpanded}
									onToggleExpand={handleToggle}
									path={tool.path!}
								/>
							</div>
						)
					case "searchFiles":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									{toolIcon("search")}
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This is outside of your workspace")}
									<span className="font-bold">
										Cline wants to search this directory for <code className="break-all">{tool.regex}</code>:
									</span>
								</div>
								<SearchResultsDisplay
									content={tool.content!}
									filePattern={tool.filePattern}
									isExpanded={isExpanded}
									onToggleExpand={handleToggle}
									path={tool.path!}
								/>
							</div>
						)
					case "summarizeTask":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<FoldVerticalIcon className="size-2" />
									<span className="font-bold">Cline is condensing the conversation:</span>
								</div>
								<div className="bg-code overflow-hidden border border-editor-group-border rounded-[3px]">
									<div
										aria-label={isExpanded ? "Collapse summary" : "Expand summary"}
										className="text-description py-2 px-2.5 cursor-pointer select-none"
										onClick={handleToggle}
										onKeyDown={(e) => {
											if (e.key === "Enter" || e.key === " ") {
												e.preventDefault()
												e.stopPropagation()
												handleToggle()
											}
										}}>
										{isExpanded ? (
											<div>
												<div className="flex items-center mb-2">
													<span className="font-bold mr-1">Summary:</span>
													<div className="grow" />
													<ChevronDownIcon className="my-0.5 shrink-0 size-4" />
												</div>
												<span className="ph-no-capture break-words whitespace-pre-wrap">
													{tool.content}
												</span>
											</div>
										) : (
											<div className="flex items-center">
												<span className="ph-no-capture whitespace-nowrap overflow-hidden text-ellipsis text-left flex-1 mr-2 [direction:rtl]">
													{`${tool.content}\u200E`}
												</span>
												<ChevronRightIcon className="my-0.5 shrink-0 size-4" />
											</div>
										)}
									</div>
								</div>
							</div>
						)
					case "webFetch":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<Link2Icon className="size-2" />
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This URL is external")}
									<span className="font-bold">
										{message.type === "ask"
											? "Cline wants to fetch content from this URL:"
											: "Cline fetched content from this URL:"}
									</span>
								</div>
								<div
									className="bg-code rounded-xs overflow-hidden border border-editor-group-border py-2 px-2.5 cursor-pointer select-none"
									onClick={() => {
										// Open the URL in the default browser using gRPC
										if (tool.path) {
											UiServiceClient.openUrl(StringRequest.create({ value: tool.path })).catch((err) => {
												console.error("Failed to open URL:", err)
											})
										}
									}}>
									<span className="ph-no-capture whitespace-nowrap overflow-hidden text-ellipsis mr-2 [direction:rtl] text-left text-link underline">
										{`${tool.path}\u200E`}
									</span>
								</div>
							</div>
						)
					case "webSearch":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<SearchIcon className="size-2 rotate-90" />
									{tool.operationIsLocatedInWorkspace === false &&
										toolIcon("sign-out", "yellow", -90, "This search is external")}
									<span className="font-bold">
										{message.type === "ask"
											? "Cline wants to search the web for:"
											: "Cline searched the web for:"}
									</span>
								</div>
								<div className="bg-code border border-editor-group-border overflow-hidden rounded-xs select-text py-[9px] px-2.5">
									<span className="ph-no-capture whitespace-nowrap overflow-hidden text-ellipsis mr-2 text-left [direction:rtl]">
										{`${tool.path}\u200E`}
									</span>
								</div>
							</div>
						)
					case "useSkill":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<LightbulbIcon className="size-2" />
									<span className="font-bold">Cline loaded the skill:</span>
								</div>
								<div className="bg-code border border-editor-group-border overflow-hidden rounded-xs py-[9px] px-2.5">
									<span className="ph-no-capture font-medium">{tool.path}</span>
								</div>
							</div>
						)
					default:
						return <InvisibleSpacer />
				}
			}

			const toolRow = renderToolRow()
			if (!policyRefusedLabel) {
				return toolRow
			}
			// Trusted policy refusal: surface the classification as its own
			// neutral status line, preserving the (unchanged) tool detail.
			// This opens no approval interaction and adds no action button.
			return (
				<div>
					<div className={HEADER_CLASSNAMES} data-testid="policy-refused-status">
						<span className="font-bold text-foreground">{policyRefusedLabel}</span>
					</div>
					{toolRow}
				</div>
			)
		}

		// Reset output expansion state when command stops (completes or is cancelled)
		useEffect(() => {
			// If command was executing and now isn't, clean up
			if (isCommandMessage && prevCommandExecutingRef.current && !isCommandExecuting) {
				setIsOutputFullyExpanded(false)
			}

			// Update ref for next render
			prevCommandExecutingRef.current = isCommandExecuting
		}, [isCommandMessage, isCommandExecuting])

		// Auto-expand when command starts executing (only if running > 500ms)
		useEffect(() => {
			if (isCommandMessage && isCommandExecuting && !isExpanded) {
				// Wait 500ms before auto-expanding to avoid animating fast commands
				const timer = setTimeout(() => {
					// Expand after 500ms
					onToggleExpand(message.ts, { preserveAutoScroll: true })
				}, 500)

				return () => clearTimeout(timer)
			}
		}, [isCommandMessage, isCommandExecuting, isExpanded, onToggleExpand, message.ts])

		if (message.ask === "command" || message.say === "command") {
			// ACT-CLINEMM-REJECTED-COMMAND-PRESENTATION-TRUTH01: §20 — a
			// rejected-before-execution row must NOT be classified as
			// "Completed" downstream; the pill belongs to the lifecycle,
			// not just `commandCompleted:true`. Surface the disposition
			// to CommandOutputRow so the status pill matches.
			const isCommandRejected = message.commandExecutionDisposition === "rejected_before_execution"
			// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
			// (correction01): surface the exact terminal reason to
			// the renderer when the live projection says the row is
			// terminal. We pass the projection value (not a derived
			// "Completed" boolean) so the row pill renders "Cancelled"
			// / "Deadline exceeded" / etc. instead of collapsing every
			// terminal into "Completed".
			const liveProjectionTerminalReason = liveProjectionTerminalValue
			// ACT-CLINEMM-ALM-05-C5 (W1): consume the host-owned TRUSTED
			// `policyRefused` marker on the actual COMMAND row, through the
			// same helper the generic tool route uses. The classification
			// comes ONLY from the marker the translator stamped from the
			// strictly-decoded typed refusal; it is never inferred from the
			// command text, the error body, the output or the
			// `rejected_before_execution` disposition alone. An absent marker
			// (a genuine operator decline, a tool failure, a cancellation, a
			// success) leaves the incumbent command presentation untouched.
			const policyRefusedLabel = getPolicyRefusedStatusLabel(message)
			const commandRow = (
				<CommandOutputRow
					icon={icon}
					isBackgroundExec={vscodeTerminalExecutionMode === "backgroundExec"}
					isCommandBackgrounded={isCommandBackgrounded}
					isCommandCompleted={isCommandCompleted && !isCommandRejected}
					isCommandExecuting={isCommandExecuting}
					isCommandPending={isCommandPending}
					isCommandRejected={isCommandRejected}
					// ACT-CLINEMM-HAA-02-05: PRESENTATION-ONLY evidence marker
					// from the persisted-history projection. It is passed
					// straight through and never feeds a control, an action
					// handler, a completion/approval predicate or a prompt.
					isOutputFullyExpanded={isOutputFullyExpanded}
					isResultNotRecorded={message.resultNotRecorded === true}
					liveProjectionTerminalReason={liveProjectionTerminalReason}
					message={message}
					onCancelCommand={onCancelCommand}
					onOutputChange={onLastRowContentChange}
					setIsOutputFullyExpanded={setIsOutputFullyExpanded}
					title={title}
				/>
			)
			if (!policyRefusedLabel) {
				return commandRow
			}
			// Trusted policy refusal: surface the classification as its own
			// neutral status line, preserving the (unchanged) command body and
			// the existing no-start detail. This opens no approval interaction,
			// adds no action button and does not change the lifecycle pill.
			return (
				<div>
					<div className={HEADER_CLASSNAMES} data-testid="policy-refused-status">
						<span className="font-bold text-foreground">{policyRefusedLabel}</span>
					</div>
					{commandRow}
				</div>
			)
		}

		if (message.ask === "use_subagents" || message.say === "use_subagents") {
			return <SubagentStatusRow isLast={isLast} lastModifiedMessage={lastModifiedMessage} message={message} />
		}

		if (message.ask === "use_mcp_server" || message.say === "use_mcp_server") {
			const useMcpServer = JSON.parse(message.text || "{}") as ClineAskUseMcpServer
			const server = mcpServers.find((server) => server.name === useMcpServer.serverName)
			return (
				<div>
					<div className={HEADER_CLASSNAMES}>
						{icon}
						{title}
					</div>

					<div className="bg-code rounded-xs py-2 px-2.5 mt-2">
						{useMcpServer.type === "access_mcp_resource" && (
							<McpResourceRow
								item={{
									...(findMatchingResourceOrTemplate(
										useMcpServer.uri || "",
										server?.resources,
										server?.resourceTemplates,
									) || {
										name: "",
										mimeType: "",
										description: "",
									}),
									uri: useMcpServer.uri || "",
								}}
							/>
						)}

						{useMcpServer.type === "use_mcp_tool" && (
							<div>
								<div onClick={(e) => e.stopPropagation()}>
									<McpToolRow
										serverName={useMcpServer.serverName}
										tool={{
											name: useMcpServer.toolName || "",
											description:
												server?.tools?.find((tool) => tool.name === useMcpServer.toolName)?.description ||
												"",
											autoApprove:
												server?.tools?.find((tool) => tool.name === useMcpServer.toolName)?.autoApprove ||
												false,
										}}
									/>
								</div>
								{useMcpServer.arguments && useMcpServer.arguments !== "{}" && (
									<div className="mt-2">
										<div className="mb-1 opacity-80 uppercase">Arguments</div>
										<CodeAccordian
											code={useMcpServer.arguments}
											isExpanded={true}
											language="json"
											onToggleExpand={handleToggle}
										/>
									</div>
								)}
							</div>
						)}
					</div>
				</div>
			)
		}

		switch (message.type) {
			case "say":
				switch (message.say) {
					case "api_req_started":
						return (
							<RequestStartRow
								apiReqStreamingFailedMessage={apiReqStreamingFailedMessage}
								apiRequestFailedMessage={apiRequestFailedMessage}
								clineMessages={clineMessages}
								cost={cost}
								handleToggle={handleToggle}
								isExpanded={isExpanded}
								message={message}
								mode={mode}
								reasoningContent={reasoningContent}
								responseStarted={responseStarted}
								retryFailedRequest={retryFailedRequest}
							/>
						)
					case "api_req_finished":
						return <InvisibleSpacer /> // we should never see this message type
					case "mcp_server_response":
						return <McpResponseDisplay responseText={message.text || ""} />
					case "mcp_notification":
						return (
							<div className="flex items-start gap-2 py-2.5 px-3 bg-quote rounded-sm text-base text-foreground opacity-90 mb-2">
								<BellIcon className="mt-0.5 size-2 text-notification-foreground shrink-0" />
								<div className="break-words flex-1">
									<span className="font-medium">MCP Notification: </span>
									<span className="ph-no-capture">{message.text}</span>
								</div>
							</div>
						)
					case "text": {
						// ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01:
						//
						// A SUPERSEDED completion proposal is still a completion PROPOSAL
						// in the presenter's model: the completion authority's commit seam
						// demotes it off the authoritative completion identity (EAC-06 /
						// EAC-07 behaviour, conserved) but stamps the PRESENTATION-ONLY
						// `supersededCompletionReport` classification on it. The operator
						// keeps access to the earlier reasoning without a second
						// full-length terminal report.
						//
						// That flag is the trusted structural association with a specific
						// completion proposal — it is only ever stamped by the authority
						// commit seam or by the EAC-07 provenance reader — so this is a
						// bounded presentation grouping, never text-based suppression.
						// Rows without the flag keep the ordinary prose presentation
						// verbatim, and the report body itself is preserved untouched.
						if (message.supersededCompletionReport === true) {
							return (
								<CompletionOutputRow
									handleQuoteClick={handleQuoteClick}
									presentation="superseded"
									quoteButtonState={quoteButtonState}
									text={message.text || ""}
								/>
							)
						}
						const hasText = !!message.text?.trim()
						return (
							<WithCopyButton
								onMouseUp={handleMouseUp}
								position="bottom-right"
								ref={contentRef}
								textToCopy={message.text}>
								{hasText && (
									<div className="flex items-center">
										<div className={cn("flex-1 min-w-0 pl-1")}>
											<MarkdownRow markdown={message.text} showCursor={false} />
										</div>
									</div>
								)}
								{!!message.images?.length && (
									<Thumbnails className={hasText ? "mt-2" : undefined} files={[]} images={message.images} />
								)}
								{!!message.media?.length && (
									<div className={cn("flex flex-col gap-2", hasText && "mt-2")}>
										{message.media.map((media) => (
											<GeneratedMediaContent
												className="max-h-96 max-w-full rounded-sm"
												key={media.id}
												media={media}
											/>
										))}
									</div>
								)}
								{quoteButtonState.visible && (
									<QuoteButton
										left={quoteButtonState.left}
										onClick={handleQuoteClick}
										top={quoteButtonState.top}
									/>
								)}
							</WithCopyButton>
						)
					}
					case "reasoning": {
						// ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION04 +
						// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-WEBVIEW-SHADOW-PROJECTION-CUTOVER01:
						//
						// The previous shape keyed the streaming shimmer
						// entirely on `message.partial === true`
						// (`isReasoningStreaming`). When the model finished
						// but the SDK never finalized this reasoning row
						// (i.e. `partial` stayed `true`), the in-list
						// "Thinking..." shimmer kept animating while the
						// assistant's final text report was already
						// visible — exactly the LIVE02 dogfood bug.
						//
						// Migration (E7.1): the canonical authority is the
						// backend-projected `thinkingPresentation.modelStreaming`
						// field. When the projection is present
						// (LOCAL with qualified shadow, or legacy fallback
						// for Hub/Remote) the shimmer requires BOTH the
						// message-tail precondition AND the canonical
						// modelStreaming flag. Once the backend posts any
						// non-streaming phase, the shimmer disappears.
						//
						// Defensive fallback: when `thinkingPresentation`
						// is missing (legacy transports without the wire
						// field), fall back to the legacy `turnState.phase`
						// gate so pre-E7.1 webview clients continue to work.
						const messageTailStreaming = message.partial === true
						const canonicalModelStreaming = thinkingPresentation?.modelStreaming ?? turnState?.phase === "streaming"
						const isReasoningStreaming = messageTailStreaming && canonicalModelStreaming
						const hasReasoningText = !!message.text?.trim()
						// Show feature tips throughout the entire thinking/reasoning phase
						const _showFeatureTip = isReasoningStreaming
						return (
							<div>
								<ThinkingRow
									isExpanded={(isReasoningStreaming && hasReasoningText) || isExpanded}
									isStreaming={isReasoningStreaming}
									isVisible={true}
									onToggle={isReasoningStreaming ? undefined : handleToggle}
									reasoningContent={message.text}
									showChevron={!isReasoningStreaming || hasReasoningText}
									showTitle={true}
									title={isReasoningStreaming ? "Thinking..." : "Thinking"}
								/>
								{isReasoningStreaming && showFeatureTips === true && <FeatureTip />}
							</div>
						)
					}
					case "user_feedback":
						return (
							<UserMessage
								canRestoreWorkspace={
									!currentCloudTask && canRestoreWorkspaceFromMessage(clineMessages, message.ts)
								}
								files={message.files}
								// Edit-and-regenerate rebuilds the conversation as a local session, which
								// a cloud task cannot use; without a timestamp the row is read-only.
								images={message.images}
								messageTs={currentCloudTask ? undefined : message.ts}
								sendMessageFromChatRow={sendMessageFromChatRow}
								text={message.text}
							/>
						)
					case "user_feedback_diff":
						const tool = JSON.parse(message.text || "{}") as ClineSayTool
						return (
							<div className="w-full -mt-2.5">
								<CodeAccordian
									diff={tool.diff!}
									isExpanded={isExpanded}
									isFeedback={true}
									onToggleExpand={handleToggle}
								/>
							</div>
						)
					case "error":
						return <ErrorRow errorType="error" message={message} retryFailedRequest={retryFailedRequest} />
					case "diff_error":
						return <ErrorRow errorType="diff_error" message={message} />
					case "clineignore_error":
						return <ErrorRow errorType="clineignore_error" message={message} />
					case "load_mcp_documentation":
						return (
							<div className="text-foreground flex items-center opacity-70 text-[12px] py-1 px-0">
								<i className="codicon codicon-book mr-1.5" />
								Loading MCP documentation
							</div>
						)
					case "completion_result": {
						// Strip the legacy HAS_CHANGES sentinel that pre-SDK versions
						// persisted on completion message text.
						const hasLegacyChangesFlag = message.text?.endsWith(COMPLETION_RESULT_CHANGES_FLAG) ?? false
						const text = hasLegacyChangesFlag
							? message.text?.slice(0, -COMPLETION_RESULT_CHANGES_FLAG.length)
							: message.text

						// ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01: the
						// "Completed" badge is gated on the runtime-authority
						// turn phase + message shape. See `terminalReportFraming.ts`
						// for the decision matrix.
						const framing = resolveTerminalReportFraming({ message, turnState, mode })
						// ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01:
						// the SHARED presentation classification. On the historical path a
						// superseded proposal arrives as a `completion_result` row carrying
						// the presentation-only flag, so the SAME predicate as the live
						// path decides the collapsed disclosure — live and restored
						// therefore converge on one default presentation.
						const presentation = resolveCompletionReportPresentation({
							message,
							turnState,
							mode,
							supersededCompletionReport: message.supersededCompletionReport,
						})

						return (
							<CompletionOutputRow
								contextAccountingReport={message.contextAccountingReport}
								filesystemPermissionReport={message.filesystemPermissionReport}
								framing={framing}
								handleQuoteClick={handleQuoteClick}
								presentation={presentation}
								quoteButtonState={quoteButtonState}
								showViewChanges={isLast && message.partial !== true && enableCheckpointsSetting}
								// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01: the
								// host-owned filesystem permission section. It is a
								// SEPARATE field from the model's text, so the
								// model can neither omit nor fabricate it.
								skillExposureReport={message.skillExposureReport}
								telemetryReport={message.terminalTelemetryReport}
								text={text || ""}
							/>
						)
					}
					case "plan_completion_result":
						// Turn-final plan-mode response inferred at turn end (SDK path)
						return <PlanCompletionOutputRow text={message.text || ""} />
					case "shell_integration_warning":
						return (
							<div className="flex flex-col bg-warning/20 p-2 rounded-xs border border-error">
								<div className="flex items-center mb-1">
									<TriangleAlertIcon className="mr-2 size-2 stroke-3 text-error" />
									<span className="font-medium text-foreground">Shell Integration Unavailable</span>
								</div>
								<div className="text-foreground opacity-80">
									Cline may have trouble viewing the command's output. Please update VSCode (
									<code>CMD/CTRL + Shift + P</code> → "Update") and make sure you're using a supported shell:
									zsh, bash, fish, or PowerShell (<code>CMD/CTRL + Shift + P</code> → "Terminal: Select Default
									Profile").
									<a
										className="px-1"
										href="https://github.com/cline/cline/wiki/Troubleshooting-%E2%80%90-Shell-Integration-Unavailable">
										Still having trouble?
									</a>
								</div>
							</div>
						)
					case "hook_status":
						return <HookMessage CommandOutput={CommandOutputContent} message={message} />
					case "hook_output_stream":
						// hook_output_stream messages are combined with hook_status messages, so we don't render them separately
						return <InvisibleSpacer />
					case "subagent":
						return <SubagentStatusRow isLast={isLast} lastModifiedMessage={lastModifiedMessage} message={message} />
					case "shell_integration_warning_with_suggestion":
						const isBackgroundModeEnabled = vscodeTerminalExecutionMode === "backgroundExec"
						return (
							<div className="p-2 bg-link/10 border border-link/30 rounded-xs">
								<div className="flex items-center mb-1">
									<LightbulbIcon className="mr-1.5 size-2 text-link" />
									<span className="font-medium text-foreground">Shell integration issues</span>
								</div>
								<div className="text-foreground opacity-90 mb-2">
									Since you're experiencing repeated shell integration issues, we recommend switching to
									Background Terminal mode for better reliability.
								</div>
								<button
									className={cn(
										"bg-button-background text-button-foreground border-0 rounded-xs py-1.5 px-3 text-[12px] flex items-center gap-1.5 cursor-pointer hover:bg-button-hover",
										{
											"cursor-default opacity-80 bg-success": isBackgroundModeEnabled,
										},
									)}
									disabled={isBackgroundModeEnabled}
									onClick={async () => {
										try {
											// Enable background terminal execution mode
											await UiServiceClient.setTerminalExecutionMode(BooleanRequest.create({ value: true }))
										} catch (error) {
											console.error("Failed to enable background terminal:", error)
										}
									}}>
									<SettingsIcon className="size-2" />
									{isBackgroundModeEnabled
										? "Background Terminal Enabled"
										: "Enable Background Terminal (Recommended)"}
								</button>
							</div>
						)
					case "compaction":
						return <CompactionRow message={message} />
					case "cloud_provisioning":
						return <CloudProvisioningRow active={lastModifiedMessage?.ts === message.ts} message={message} />
					default:
						return (
							<div>
								{title && (
									<div className={HEADER_CLASSNAMES}>
										{icon}
										{title}
									</div>
								)}
								<div className="pt-1">
									<MarkdownRow markdown={message.text} />
								</div>
							</div>
						)
				}
			case "ask":
				switch (message.ask) {
					case "mistake_limit_reached":
						return (
							<ErrorRow
								errorType="mistake_limit_reached"
								message={message}
								retryFailedRequest={retryFailedRequest}
							/>
						)
					case "completion_result":
						if (message.text) {
							const hasChanges = message.text.endsWith(COMPLETION_RESULT_CHANGES_FLAG) ?? false
							const text = hasChanges ? message.text.slice(0, -COMPLETION_RESULT_CHANGES_FLAG.length) : message.text
							// ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01:
							// legacy ask: completion_result path. Legacy tasks reach
							// terminal completed only via this branch (no SDK translator),
							// so the framing helper resolves to { kind: "completed" }
							// when the runtime phase is completed and the message text is
							// non-empty — same authority used for the say path.
							const framing = resolveTerminalReportFraming({ message, turnState, mode })
							return (
								<CompletionOutputRow
									contextAccountingReport={message.contextAccountingReport}
									framing={framing}
									handleQuoteClick={handleQuoteClick}
									quoteButtonState={quoteButtonState}
									// ACT-CLINEMM-MPS-04-C3 (I4d): the LEGACY terminal
									// path must receive the optional host section
									// too. Legacy tasks reach the terminal row only
									// via this branch, so without this the report
									// would be stamped but never rendered or copied
									// here.
									skillExposureReport={message.skillExposureReport}
									text={text || ""}
								/>
							)
						}
						// Virtuoso cannot handle zero-height items; render a spacer instead of null
						return <InvisibleSpacer />
					case "followup":
						let question: string | undefined
						let options: string[] | undefined
						let selected: string | undefined
						try {
							const parsedMessage = JSON.parse(message.text || "{}") as ClineAskQuestion
							question = parsedMessage.question
							options = parsedMessage.options
							selected = parsedMessage.selected
						} catch (_e) {
							// legacy messages would pass question directly
							question = message.text
						}

						return (
							<div>
								{title && (
									<div className={HEADER_CLASSNAMES}>
										{icon}
										{title}
									</div>
								)}
								<WithCopyButton
									className="pt-1"
									onMouseUp={handleMouseUp}
									position="bottom-right"
									ref={contentRef}
									textToCopy={question}>
									<MarkdownRow markdown={question} />
									{quoteButtonState.visible && (
										<QuoteButton
											left={quoteButtonState.left}
											onClick={() => {
												handleQuoteClick()
											}}
											top={quoteButtonState.top}
										/>
									)}
								</WithCopyButton>
								<div className="pt-3">
									<OptionsButtons
										inputValue={inputValue}
										isActive={isOptionsAskActive(message, turnState, isLast, lastModifiedMessage)}
										options={options}
										selected={selected}
									/>
								</div>
							</div>
						)
					case "new_task":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<FilePlus2Icon className="size-2" />
									<span className="text-foreground font-bold">Cline wants to start a new task:</span>
								</div>
								<NewTaskPreview context={message.text || ""} />
							</div>
						)
					case "condense":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<FilePlus2Icon className="size-2" />
									<span className="text-foreground font-bold">Cline wants to condense your conversation:</span>
								</div>
								<NewTaskPreview context={message.text || ""} />
							</div>
						)
					case "report_bug":
						return (
							<div>
								<div className={HEADER_CLASSNAMES}>
									<FilePlus2Icon className="size-2" />
									<span className="text-foreground font-bold">Cline wants to create a Github issue:</span>
								</div>
								<ReportBugPreview data={message.text || ""} />
							</div>
						)
					case "plan_mode_respond": {
						let response: string | undefined
						let options: string[] | undefined
						let selected: string | undefined
						try {
							const parsedMessage = JSON.parse(message.text || "{}") as ClinePlanModeResponse
							response = parsedMessage.response
							options = parsedMessage.options
							selected = parsedMessage.selected
						} catch (_e) {
							// legacy messages would pass response directly
							response = message.text
						}
						return (
							<div>
								<PlanCompletionOutputRow text={response || message.text || ""} />
								<OptionsButtons
									inputValue={inputValue}
									isActive={isOptionsAskActive(message, turnState, isLast, lastModifiedMessage)}
									options={options}
									selected={selected}
								/>
							</div>
						)
					}
					default:
						return <InvisibleSpacer />
				}
		}
	},
)
