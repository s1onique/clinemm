import type { ClineMessage, TaskHeaderTelemetryStrip, TurnState } from "@shared/ExtensionMessage"
// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the host-projected
// cache telemetry, passed through verbatim to the TaskHeader's Cache section.
import type { CacheTelemetryProjection } from "@shared/cacheTelemetryProjection"
import type { TwlProgress } from "@shared/twl-progress"
import React from "react"
import TaskHeader from "@/components/chat/task-header/TaskHeader"
import { MessageHandlers } from "../../types/chatTypes"

interface TaskSectionProps {
	task: ClineMessage
	apiMetrics: {
		totalTokensIn: number
		totalTokensOut: number
		totalCacheWrites?: number
		totalCacheReads?: number
		totalCost: number
	}
	// ACT-CLINEMM-CONTEXT-ACCOUNTING-TRUTH01 (CORRECTION01): provider-normalized
	// context-input token count of the last request (uncached + cacheReads +
	// cacheWrites) — drives the TaskHeader's context-window occupancy bar.
	// Distinct from `lastApiReqTotalTokens` (input + output + cache), which is
	// suitable only for cost / activity telemetry.
	lastApiReqContextInputTokens?: number
	lastApiReqTotalTokens?: number
	// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	// (twenty-first-pass) — Boundary 5: the runtime-published
	// current working-context estimate (W), passed through to
	// TaskHeader → ContextWindow. See ContextWindow.tsx for the
	// precedence rules.
	currentWorkingContextEstimate?: number | null
	selectedModelInfo: {
		supportsPromptCache: boolean
		supportsImages: boolean
	}
	messageHandlers: MessageHandlers
	// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: pass through the canonical
	// host-owned telemetry + TurnState so the TaskHeader can render
	// the truthful elapsed/tool/recovery strip without reaching into
	// chat history.
	taskTelemetry?: TaskHeaderTelemetryStrip
	// ACT-CLINEMM-TWL-HEADER-PROGRESS-01: the host-published TASK WORK
	// LEDGER progress projection. Ephemeral derived data; the TaskHeader
	// renders it verbatim and derives nothing from it.
	twlProgress?: TwlProgress
	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
	// host-projected cache telemetry for the current task. The TaskHeader
	// renders it VERBATIM; the webview computes no cache-read share itself.
	// Absent means "no cache observation for this task" and renders nothing.
	cacheTelemetry?: CacheTelemetryProjection
	turnState?: TurnState
}

/**
 * Task section shown when there's an active task
 * Includes the task header and manages task-specific UI
 */
export const TaskSection: React.FC<TaskSectionProps> = ({
	task,
	apiMetrics,
	lastApiReqContextInputTokens,
	lastApiReqTotalTokens,
	currentWorkingContextEstimate,
	selectedModelInfo,
	messageHandlers,
	taskTelemetry,
	twlProgress,
	cacheTelemetry,
	turnState,
}) => {
	return (
		<TaskHeader
			cacheReads={apiMetrics.totalCacheReads}
			cacheWrites={apiMetrics.totalCacheWrites}
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): pass
			// the HOST-PROJECTED cache telemetry through verbatim. The
			// TaskHeader renders the host's section string; the webview
			// establishes no second accounting authority.
			cacheTelemetry={cacheTelemetry}
			// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
			// (twenty-first-pass): Boundary 5 — pass W through
			// to TaskHeader so the ContextWindow component can
			// use it as the bar numerator (W-defined path).
			compactDisabled={messageHandlers.errorRecoveryAvailable}
			compactTask={messageHandlers.compactTask}
			currentWorkingContextEstimate={currentWorkingContextEstimate}
			doesModelSupportPromptCache={selectedModelInfo.supportsPromptCache}
			lastApiReqContextInputTokens={lastApiReqContextInputTokens}
			lastApiReqTotalTokens={lastApiReqTotalTokens}
			onClose={messageHandlers.handleTaskCloseButtonClick}
			onSendMessage={messageHandlers.handleSendMessage}
			task={task}
			taskTelemetry={taskTelemetry}
			tokensIn={apiMetrics.totalTokensIn}
			tokensOut={apiMetrics.totalTokensOut}
			totalCost={apiMetrics.totalCost}
			turnState={turnState}
			twlProgress={twlProgress}
		/>
	)
}
