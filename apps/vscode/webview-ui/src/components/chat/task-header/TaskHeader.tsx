import type { CacheTelemetryProjection } from "@shared/cacheTelemetryProjection"
import type {
	ClineMessage,
	TaskHeaderPresentationProjection,
	TaskHeaderTelemetryStrip,
	TurnState,
} from "@shared/ExtensionMessage"
import type { TwlProgress } from "@shared/twl-progress"
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import React, { useCallback, useLayoutEffect, useMemo, useState } from "react"
import { CloudTaskBadge } from "@/components/cloud/CloudTaskBadge"
import Thumbnails from "@/components/common/Thumbnails"
import { getModeSpecificFields } from "@/components/settings/utils/providerUtils"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useNormalizedApiConfiguration } from "@/hooks/useNormalizedApiConfiguration"
import { useProviderUsageCostDisplay } from "@/hooks/useProviderUsageCostDisplay"
import { cn } from "@/lib/utils"
import { getEnvironmentColor } from "@/utils/environmentColors"
import AnalyzeIncidentButton from "./buttons/AnalyzeIncidentButton"
import CopyTaskButton from "./buttons/CopyTaskButton"
import DeleteTaskButton from "./buttons/DeleteTaskButton"
import NewTaskButton from "./buttons/NewTaskButton"
import OpenDiskConversationHistoryButton from "./buttons/OpenDiskConversationHistoryButton"
import ReportTaskProblemButton from "./buttons/ReportTaskProblemButton"
import ContextWindow from "./ContextWindow"
import { highlightText } from "./Highlights"
import IncidentCaptureStatus from "./IncidentCaptureStatus"
import TaskHeaderTelemetry from "./TaskHeaderTelemetry"
import TaskHeaderTwlProgress from "./TaskHeaderTwlProgress"
import TaskWorkingDirectoryBadge from "./TaskWorkingDirectoryBadge"

const IS_DEV = process.env.IS_DEV === "true"
interface TaskHeaderProps {
	task: ClineMessage
	tokensIn: number
	tokensOut: number
	doesModelSupportPromptCache: boolean
	cacheWrites?: number
	cacheReads?: number
	totalCost: number
	// ACT-CLINEMM-CONTEXT-ACCOUNTING-TRUTH01 (CORRECTION01): provider-normalized
	// context-input token count of the last request (uncached + cacheReads +
	// cacheWrites) — drives the ContextWindow occupancy bar. Distinct from
	// `lastApiReqTotalTokens` (input + output + cache), which is suitable only
	// for cost / activity telemetry.
	lastApiReqContextInputTokens?: number
	lastApiReqTotalTokens?: number
	// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	// (twenty-first-pass) — Boundary 5: the
	// runtime-published current working-context estimate
	// (W) from `ExtensionState.currentWorkingContext
	// Estimate`. Distinct from `lastApiReqContextInputTokens`.
	// When W is a number, the ContextWindow bar numerator
	// uses W. When W is `null` (runtime-cleared), the bar
	// is unavailable. When W is `undefined` (legacy path),
	// the bar falls back to P. See
	// `apps/vscode/webview-ui/src/components/chat/task-header/
	// ContextWindow.tsx` for the full precedence rules.
	currentWorkingContextEstimate?: number | null
	compactDisabled: boolean
	compactTask: () => Promise<boolean>
	onClose: () => void
	onSendMessage?: (command: string, files: string[], images: string[]) => void
	// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: host-owned task telemetry
	// (elapsed / tool / recovery) projected from the canonical
	// `taskTelemetry` state field. Optional for backward compatibility
	// with classic/legacy state — when absent the strip renders "—".
	taskTelemetry?: TaskHeaderTelemetryStrip
	// ACT-CLINEMM-TWL-HEADER-PROGRESS-01: the host-published TASK WORK
	// LEDGER progress projection for this task. EPHEMERAL derived data: the
	// TaskHeader renders it verbatim and reconstructs no domain semantics.
	// Absent means "no ledger for this task" and renders nothing.
	twlProgress?: TwlProgress
	// ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01:
	// host-owned TaskHeader state projection (three-source precedence:
	// host compaction override / canonical shadow / legacy fallback).
	// The TaskHeader state label consumes this projection in
	// preference to `turnState.phase`. Optional for backward
	// compatibility — when absent the strip falls back to the legacy
	// `turnState.phase` derivation.
	taskHeaderPresentation?: TaskHeaderPresentationProjection
	turnState?: TurnState
	/**
	 * ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
	 * + ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-DIAGNOSABILITY01:
	 * Effective diagnostic-knob state from the host (V / I / A / P / D).
	 * When at least one knob is ON, the indicator renders the active
	 * letters in canonical order (e.g. `"VIAPD"` for the dogfood
	 * initial render after D landed); when absent or all OFF (the
	 * public default), the indicator is hidden.
	 *
	 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the additive `t`
	 * knob reports the HOST-SUPPLIED live model-behavior flight-recorder
	 * state (the webview never recomputes it).
	 */
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01): the HOST-PROJECTED cache
	 * telemetry for this task.
	 *
	 * The webview renders this projection verbatim and never computes a
	 * cache-read share itself. Absent means "no cache observation for this
	 * task" and renders nothing — an absent projection is not a zero.
	 */
	cacheTelemetry?: CacheTelemetryProjection
	diagnosticKnobs?: {
		readonly v: boolean
		readonly i: boolean
		readonly a: boolean
		readonly p: boolean
		readonly d: boolean
		readonly t: boolean
	}
}

const BUTTON_CLASS = "max-h-3 border-0 font-bold bg-transparent hover:opacity-100 text-foreground"

/**
 * Whether the header may show the task's cost. A cloud task is billed by the
 * cloud service, so its cost is shown only when the sandbox reported usage;
 * the local provider's cost display setting does not apply to it, and an
 * unknown cloud charge must not render as a confirmed $0.0000.
 */
export function isTaskCostAvailable(input: {
	isCloudTask: boolean
	cloudUsageAvailable: boolean | undefined
	localCostAvailable: boolean
}): boolean {
	if (input.isCloudTask) {
		return input.cloudUsageAvailable === true
	}
	return input.localCostAvailable
}

const TaskHeader: React.FC<TaskHeaderProps> = ({
	task,
	tokensIn,
	tokensOut,
	cacheWrites,
	cacheReads,
	totalCost,
	lastApiReqContextInputTokens,
	lastApiReqTotalTokens,
	// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	// (twenty-first-pass): Boundary 5 — W propagates
	// from ChatView -> TaskSection -> TaskHeader ->
	// ContextWindow.
	currentWorkingContextEstimate,
	compactDisabled,
	compactTask,
	onClose,
	onSendMessage,
	taskTelemetry: taskTelemetryProp,
	twlProgress: twlProgressProp,
	taskHeaderPresentation: taskHeaderPresentationProp,
	turnState: turnStateProp,
	diagnosticKnobs: diagnosticKnobsProp,
	cacheTelemetry,
}) => {
	const {
		apiConfiguration,
		currentTaskItem,
		mode,
		expandTaskHeader: isTaskExpanded,
		setExpandTaskHeader: setIsTaskExpanded,
		environment,
		workspaceRoots,
		platform,
		turnState: turnStateFromContext,
		taskTelemetry: taskTelemetryFromContext,
		twlProgress: twlProgressFromContext,
		taskHeaderPresentation: taskHeaderPresentationFromContext,
		diagnosticKnobs: diagnosticKnobsFromContext,
		currentCloudTask,
	} = useExtensionState()

	// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: prefer the prop if provided
	// (enables pure component testing), otherwise read the canonical
	// host-owned projection from the extension state.
	const turnState = turnStateProp ?? turnStateFromContext
	const taskTelemetry = taskTelemetryProp ?? taskTelemetryFromContext
	// ACT-CLINEMM-TWL-HEADER-PROGRESS-01: same preference pattern for the
	// host-published TWL progress projection — the prop wins (so the
	// component is testable in isolation), otherwise the canonical state
	// field is read. Either way the value is HOST-PUBLISHED; the webview
	// never derives a part of it.
	const twlProgress = twlProgressProp ?? twlProgressFromContext
	// ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01: same
	// preference pattern for the new TaskHeader presentation projection.
	const taskHeaderPresentation = taskHeaderPresentationProp ?? taskHeaderPresentationFromContext
	// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
	// Effective diagnostic-knob state. Host-owned; projected via
	// `useExtensionState()` (which extends the wire `ExtensionState`
	// type). The TaskHeader telemetry strip renders the active
	// letters when at least one knob is ON; in public (all OFF) the
	// indicator is hidden.
	const diagnosticKnobs = diagnosticKnobsProp ?? diagnosticKnobsFromContext

	const [isHighlightedTextExpanded, setIsHighlightedTextExpanded] = useState(false)
	const [isTextOverflowing, setIsTextOverflowing] = useState(false)
	const highlightedTextRef = React.useRef<HTMLDivElement>(null)

	const highlightedText = useMemo(() => highlightText(task.text, false), [task.text])

	// Check if text overflows the container (i.e., needs clamping)
	useLayoutEffect(() => {
		const el = highlightedTextRef.current
		if (el && isTaskExpanded && !isHighlightedTextExpanded) {
			// Check if content height exceeds the max-height
			setIsTextOverflowing(el.scrollHeight > el.clientHeight)
		}
	}, [task.text, isTaskExpanded, isHighlightedTextExpanded])

	// Handle click outside to collapse
	React.useEffect(() => {
		if (!isHighlightedTextExpanded) {
			return
		}

		const handleClickOutside = (event: MouseEvent) => {
			if (highlightedTextRef.current && !highlightedTextRef.current.contains(event.target as Node)) {
				setIsHighlightedTextExpanded(false)
			}
		}

		document.addEventListener("mousedown", handleClickOutside)
		return () => document.removeEventListener("mousedown", handleClickOutside)
	}, [isHighlightedTextExpanded])

	// Simplified computed values
	const { selectedModelInfo } = useNormalizedApiConfiguration(mode)
	const modeFields = getModeSpecificFields(apiConfiguration, mode)

	// Local providers report no cost; the openai-compatible provider can
	// report cost only when the user has supplied both prices. For every
	// other provider, the SDK is the source of truth for whether to render
	// per-task cost: any `metadata.usageCostDisplay` other than "show" —
	// "hide", or "subscription" for flat-rate providers like ClinePass and
	// ChatGPT Plus/Pro where the computed figure would be an API-rate
	// estimate rather than a real charge — suppresses the cost here. This
	// mirrors the CLI's `shouldShowCliUsageCost` consumer and removes the
	// previous extension-side hard-coded "openai-codex" check.
	//
	// ACT-CLINEMM-COST-DISPLAY-TRUTH01: the gate now also filters out
	// `"subscription"` billing modes (e.g. ClinePass), whose
	// token-derived reference prices are NOT the user's actual per-task
	// spend. The webview must only render the price-tag when the SDK
	// confirms the provider is genuinely metered (i.e. `=== "show"`).
	const usageCostDisplay = useProviderUsageCostDisplay(modeFields.apiProvider)
	const isCostAvailable = isTaskCostAvailable({
		isCloudTask: !!currentCloudTask,
		cloudUsageAvailable: currentTaskItem?.cloudUsageAvailable,
		localCostAvailable:
			!!(
				totalCost &&
				modeFields.apiProvider === "openai" &&
				modeFields.openAiModelInfo?.inputPrice &&
				modeFields.openAiModelInfo?.outputPrice
			) ||
			(modeFields.apiProvider !== "vscode-lm" &&
				modeFields.apiProvider !== "ollama" &&
				modeFields.apiProvider !== "lmstudio" &&
				usageCostDisplay === "show"),
	})

	// Event handlers
	const toggleTaskExpanded = useCallback(() => setIsTaskExpanded(!isTaskExpanded), [setIsTaskExpanded, isTaskExpanded])

	const environmentBorderColor = getEnvironmentColor(environment, "border")

	return (
		<div className="py-2 px-4 flex flex-col gap-2">
			{/* Task Header */}
			<div
				className={cn(
					"relative overflow-hidden cursor-pointer rounded-sm flex flex-col gap-1.5 z-10 pt-2 pb-2 px-2 hover:opacity-100 bg-(--vscode-toolbar-hoverBackground)/65",
					{
						"opacity-100 border-1": isTaskExpanded, // No hover effects when expanded, add border
						"hover:bg-toolbar-hover border-1": !isTaskExpanded, // Hover effects only when collapsed
					},
				)}
				style={{
					borderColor: environmentBorderColor,
				}}>
				{/* Task Title */}
				<div
					aria-label={isTaskExpanded ? "Collapse task header" : "Expand task header"}
					className="flex justify-between items-start cursor-pointer"
					onClick={toggleTaskExpanded}
					onKeyDown={(e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault()
							e.stopPropagation()
							toggleTaskExpanded()
						}
					}}
					tabIndex={0}>
					<div className="flex flex-wrap gap-y-1 items-center grow min-w-0">
						{/* ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: compact telemetry strip
						(elapsed / state / tool count / recovery interventions).
						Always visible in both collapsed and expanded states so the
						user has a stable, faithful lifecycle surface. Renders "-"
						when the host has no canonical telemetry on the wire. */}
						<div className="flex items-center justify-between gap-2 mt-0.5">
							<TaskHeaderTelemetry
								cacheTelemetry={cacheTelemetry}
								diagnosticKnobs={diagnosticKnobs}
								taskHeaderPresentation={taskHeaderPresentation}
								telemetry={taskTelemetry}
								turnState={turnState}
							/>
						</div>
						<div className="flex justify-between items-center">
							{isTaskExpanded ? <ChevronDownIcon size="16" /> : <ChevronRightIcon size="16" />}
							{isTaskExpanded && (
								<div className="mt-1 flex justify-end cursor-pointer opacity-80 gap-2 mx-2">
									<CopyTaskButton className={BUTTON_CLASS} taskText={task.text} />
									{/* ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
									    The ONE-CLICK "Report Task Problem" action. It is
									    always discoverable in the expanded task header, so
									    the user can reach it while the task is `Paused`. */}
									<ReportTaskProblemButton className={BUTTON_CLASS} />
									{/* ACT-CLINEMM-TDP-04-UI: the operator "Analyze Incident…"
									    action, immediately to the RIGHT of the bug button and
									    BEFORE Delete. It analyzes an explicitly selected
									    HISTORICAL incident (native Open dialog) and is
									    independent of the active task. The bug button above
									    is unchanged: one-click capture, no chooser. */}
									<AnalyzeIncidentButton className={BUTTON_CLASS} />
									<DeleteTaskButton
										className={BUTTON_CLASS}
										taskId={currentTaskItem?.id}
										taskSize={currentTaskItem?.size}
									/>
									{/* Only visible in development mode */}
									{IS_DEV && (
										<OpenDiskConversationHistoryButton
											className={BUTTON_CLASS}
											taskId={currentTaskItem?.id}
										/>
									)}
								</div>
							)}
						</div>
						{!isTaskExpanded && (
							<div className="select-none whitespace-nowrap overflow-hidden text-ellipsis grow basis-0 min-w-16">
								<span className="ph-no-capture text-base">{highlightedText}</span>
							</div>
						)}
						<div className="inline-flex flex-wrap gap-y-1 items-center justify-end select-none ml-auto min-w-0">
							{currentCloudTask ? (
								<CloudTaskBadge cloudTask={currentCloudTask} />
							) : (
								<TaskWorkingDirectoryBadge
									platform={platform}
									taskCwd={currentTaskItem?.cwdOnTaskInitialization}
									workspaceRoots={workspaceRoots}
								/>
							)}
							{isCostAvailable && (
								<div
									className="mx-1 px-1 py-0.25 rounded-full inline-flex shrink-0 text-badge-background bg-badge-foreground/80 items-center"
									id="price-tag">
									<span className="text-xs sm:text-sm">${totalCost?.toFixed(4)}</span>
								</div>
							)}
						</div>
						<NewTaskButton className={cn(BUTTON_CLASS, "shrink-0 mt-1")} onClick={onClose} />
					</div>
				</div>

				{/* ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W2.1/W2.2).

				    The compact incident-state indicator and the capture-details
				    panel live OUTSIDE the task-header title element above, which
				    carries the ancestor `onClick={toggleTaskExpanded}` and the
				    ancestor `onKeyDown` handler.

				    The predecessor rendered the capture-gap disclosure INSIDE that
				    ancestor, so activating it bubbled into the header toggle: the
				    header collapsed, the disclosure subtree was unmounted with it,
				    and the operator saw a disclosure that never expanded. Placing
				    the control outside the ancestor makes the disclosure
				    structurally independent — no event-propagation exceptions are
				    needed to keep the header intact.

				    It also survives the header lifecycle, because the
				    acknowledgement is held by the task-scoped store rather than by
				    this component's local state. */}
				<IncidentCaptureStatus taskId={currentTaskItem?.id} />

				{/* Expand/Collapse Task Details */}
				{isTaskExpanded && (
					<div className="flex flex-col break-words" key={`task-details-${currentTaskItem?.id}`}>
						<div
							className={cn(
								"ph-no-capture whitespace-pre-wrap break-words px-0.5 text-sm mt-1 relative",
								"max-h-[4.5rem] overflow-hidden",
								{
									"max-h-[25vh] overflow-y-auto scroll-smooth": isHighlightedTextExpanded,
									"cursor-pointer": isTextOverflowing,
								},
							)}
							onClick={() => isTextOverflowing && setIsHighlightedTextExpanded(true)}
							ref={highlightedTextRef}
							style={
								!isHighlightedTextExpanded && isTextOverflowing
									? {
											WebkitMaskImage: "linear-gradient(to bottom, black 60%, transparent 100%)",
											maskImage: "linear-gradient(to bottom, black 60%, transparent 100%)",
										}
									: undefined
							}>
							{highlightedText}
						</div>

						{((task.images && task.images.length > 0) || (task.files && task.files.length > 0)) && (
							<Thumbnails files={task.files ?? []} images={task.images ?? []} />
						)}

						<ContextWindow
							cacheReads={cacheReads}
							cacheWrites={cacheWrites}
							compactDisabled={compactDisabled}
							compactTask={compactTask}
							contextWindow={selectedModelInfo?.contextWindow}
							// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
							// (twenty-first-pass): Boundary 5 — pass W
							// (runtime-published currentWorkingContext
							// Estimate) to ContextWindow so the bar
							// numerator uses W (when defined) instead
							// of P (lastApiReqContextInputTokens).
							currentWorkingContextEstimate={currentWorkingContextEstimate}
							lastApiReqContextInputTokens={lastApiReqContextInputTokens}
							lastApiReqTotalTokens={lastApiReqTotalTokens}
							onSendMessage={onSendMessage}
							tokensIn={tokensIn}
							tokensOut={tokensOut}
							useAutoCondense={false} // Disable auto-condense configuration in UI for now
						/>

						{/* ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01: the
						    TASK WORK LEDGER progress row, placed IMMEDIATELY BELOW
						    the context utilization bar.

						    It is a PASSIVE observer: it renders the host-published
						    projection verbatim and reconstructs no domain
						    semantics. When there is no ledger for this task it
						    renders NOTHING — an empty bar would read as "0%
						    complete", which is a fabricated measurement. */}
						<TaskHeaderTwlProgress progress={twlProgress} />
					</div>
				)}
			</div>
		</div>
	)
}

export default TaskHeader
