import type { SessionHistoryRecord } from "@cline/core"
import type { HistoryItem } from "@shared/HistoryItem"
import getFolderSize from "get-folder-size"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { McpHub } from "@/services/mcp/McpHub"
import type { TelemetryService } from "@/services/telemetry/TelemetryService"
import { deleteLegacyTask, readApiConversationHistory, readTaskHistory, readUiMessages } from "./legacy-state-reader"
import { sdkMessagesToClineMessages } from "./message-translator"
import type { SdkSessionLifecycle } from "./sdk-session-lifecycle"
import { type CloudHistorySource, SdkTaskHistory, sessionHistoryRecordToHistoryItem } from "./sdk-task-history"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	type EffectiveExecutionPolicy,
	peekSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	settleSessionExecutionPolicy,
} from "./task-work-ledger/activation-policy"
import type { VscodeSessionHost } from "./vscode-session-host"

vi.mock("@/core/storage/disk", () => ({
	GlobalFileNames: {
		apiConversationHistory: "api_conversation_history.json",
		contextHistory: "context_history.json",
		taskMetadata: "task_metadata.json",
		uiMessages: "ui_messages.json",
	},
}))

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		get: vi.fn(() => ({ globalStorageFsPath: "/tmp/cline" })),
	},
}))

vi.mock("@/utils/fs", () => ({
	fileExistsAtPath: vi.fn(() => Promise.resolve(false)),
}))

const legacyStateReaderMock = vi.hoisted(() => ({
	taskHistory: [] as HistoryItem[],
	taskHistoryByDataDir: new Map<string | undefined, HistoryItem[]>(),
	uiMessages: [] as unknown[],
	uiMessagesByDataDir: new Map<string | undefined, unknown[]>(),
	apiConversationHistory: [] as unknown[],
	apiConversationHistoryByDataDir: new Map<string | undefined, unknown[]>(),
}))

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
	},
}))

vi.mock("./legacy-state-reader", () => ({
	readTaskHistory: vi.fn(
		(dataDir?: string) => legacyStateReaderMock.taskHistoryByDataDir.get(dataDir) ?? legacyStateReaderMock.taskHistory,
	),
	deleteLegacyTask: vi.fn((taskId: string, dataDir?: string) => {
		const history = legacyStateReaderMock.taskHistoryByDataDir.get(dataDir) ?? legacyStateReaderMock.taskHistory
		const filteredHistory = history.filter((item) => item.id !== taskId)
		if (legacyStateReaderMock.taskHistoryByDataDir.has(dataDir)) {
			legacyStateReaderMock.taskHistoryByDataDir.set(dataDir, filteredHistory)
		} else {
			legacyStateReaderMock.taskHistory = filteredHistory
		}
		return filteredHistory.length !== history.length
	}),
	readUiMessages: vi.fn(
		(_taskId: string, dataDir?: string) =>
			legacyStateReaderMock.uiMessagesByDataDir.get(dataDir) ?? legacyStateReaderMock.uiMessages,
	),
	readApiConversationHistory: vi.fn(
		(_taskId: string, dataDir?: string) =>
			legacyStateReaderMock.apiConversationHistoryByDataDir.get(dataDir) ?? legacyStateReaderMock.apiConversationHistory,
	),
	taskDirPath: vi.fn((taskId: string, dataDir?: string) => `${dataDir ?? "default"}/tasks/${taskId}`),
}))

vi.mock("get-folder-size", () => ({
	default: {
		loose: vi.fn(),
	},
}))

describe("SdkTaskHistory", () => {
	beforeEach(() => {
		legacyStateReaderMock.taskHistory = []
		legacyStateReaderMock.taskHistoryByDataDir.clear()
		legacyStateReaderMock.uiMessages = []
		legacyStateReaderMock.uiMessagesByDataDir.clear()
		legacyStateReaderMock.apiConversationHistory = []
		legacyStateReaderMock.apiConversationHistoryByDataDir.clear()
		vi.clearAllMocks()
		vi.mocked(getFolderSize.loose).mockReset()
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("maps SDK session history records to legacy history items", () => {
		const result = sessionHistoryRecordToHistoryItem(
			makeSessionRecord("task-1", {
				metadata: {
					title: "Build feature",
					tokensIn: 10,
					tokensOut: 20,
					totalCost: 0.01,
					isFavorited: true,
				},
				model: "claude-test",
				cwd: "/repo",
			}),
		)

		expect(result).toMatchObject({
			id: "task-1",
			task: "Build feature",
			tokensIn: 10,
			tokensOut: 20,
			totalCost: 0.01,
			isFavorited: true,
			modelId: "claude-test",
			apiProvider: "anthropic",
			cwdOnTaskInitialization: "/repo",
		})
		expect(result.ts).toBeGreaterThan(0)
	})

	it("converts SDK persisted conversation messages to Cline messages", () => {
		const result = sdkMessagesToClineMessages([
			{ role: "user", content: "Build the feature" },
			{ role: "assistant", content: [{ type: "text", text: "Done" }] },
			{ role: "user", content: "Follow up" },
		])

		expect(result).toMatchObject([
			{ type: "say", say: "task", text: "Build the feature", partial: false },
			// Mid-transcript turns are never retagged into the inferred completion row:
			// history carries no per-turn outcome, so an earlier turn's text stays plain.
			{ type: "say", say: "text", text: "Done", partial: false },
			{ type: "say", say: "user_feedback", text: "Follow up", partial: false },
			// A trailing ask:"completion_result" is appended so a reopened task
			// shows the completion/resume affordance instead of a stuck spinner.
			{ type: "ask", ask: "completion_result", partial: false },
		])
	})

	it("includes persisted SDK message metrics for task header pricing", () => {
		const result = sdkMessagesToClineMessages([
			{ role: "user", content: "Build the feature" },
			{
				role: "assistant",
				content: [{ type: "text", text: "Done" }],
				metrics: {
					inputTokens: 120,
					outputTokens: 30,
					cacheReadTokens: 20,
					cacheWriteTokens: 10,
					cost: 0.0123,
				},
			},
		])

		const metricsMessage = result.find((message) => message.type === "say" && message.say === "api_req_started")
		expect(metricsMessage).toBeDefined()
		expect(JSON.parse(metricsMessage?.text ?? "{}")).toMatchObject({
			tokensIn: 90,
			tokensOut: 30,
			cacheReads: 20,
			cacheWrites: 10,
			cost: 0.0123,
		})
	})

	it("renders persisted SDK tool calls as structured tool rows instead of raw tool result JSON", () => {
		const rawToolResult = JSON.stringify({
			query: "edit:/Users/maxpaulus/c/c2/README.md",
			result: "Edited /Users/maxpaulus/c/c2/README.md",
			success: true,
		})

		const result = sdkMessagesToClineMessages([
			{ role: "user", content: "add a joke" },
			{
				role: "assistant",
				content: [
					{
						type: "tool_use",
						id: "toolu_1",
						name: "editor",
						input: {
							path: "/Users/maxpaulus/c/c2/README.md",
							old_text: "## License",
							new_text: "## A Note from Cline\n\n> Why do programmers prefer dark mode?",
						},
					},
				],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						tool_use_id: "toolu_1",
						name: "editor",
						content: rawToolResult,
					},
				],
			},
			{ role: "assistant", content: [{ type: "text", text: "Done!" }] },
		])

		// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: persisted
		// transcripts have no canonical-completion signal — the prior
		// assistant text "Done!" is NOT retagged to a `say:"completion_result"`
		// row on history replay. (The trailing `ask:"completion_result"`
		// webview-affordance row remains — that's a UI marker, not a terminal
		// authority signal; it tells the webview to render the "Start New
		// Task" button rather than a "Thinking..." spinner.)
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "task", text: "add a joke", partial: false }))
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "tool", partial: false }))
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Done!", partial: false }))
		expect(result.filter((m) => m.say === "completion_result")).toHaveLength(0)
		expect(result.map((message) => message.text).join("\n")).not.toContain(rawToolResult)
		expect(JSON.parse(result[1].text ?? "{}")).toMatchObject({
			tool: "editedExistingFile",
			path: "/Users/maxpaulus/c/c2/README.md",
		})
	})

	it("does NOT retag only the final turn's text (no canonical completion signal in persisted transcripts)", async () => {
		const { history, readMessages } = makeHistory([makeSessionRecord("task-1")])
		readMessages.mockResolvedValueOnce([
			{ role: "user", content: '<user_input mode="plan">plan the feature</user_input>' },
			{ role: "assistant", content: [{ type: "text", text: "Here is the plan." }] },
			{ role: "user", content: '<user_input mode="act">looks good, do it</user_input>' },
			{ role: "assistant", content: [{ type: "text", text: "Implemented." }] },
		] as never)

		const result = await history.getClineMessages("task-1")

		// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: persisted
		// transcripts have no canonical-completion signal — neither the final
		// "Implemented." text nor any other assistant text is retagged to a
		// `say:"completion_result"` row on history replay. (The trailing
		// `ask:"completion_result"` webview-affordance row remains — that's a
		// UI marker for the "Start New Task" button, not a terminal authority
		// signal.)
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "task", text: "plan the feature" }))
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Here is the plan." }))
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "user_feedback", text: "looks good, do it" }))
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Implemented." }))
		expect(result.filter((m) => m.say === "completion_result")).toHaveLength(0)
	})

	it("does NOT retag the final turn's text as plan_completion_result when the last turn ran in plan mode", async () => {
		// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: persisted
		// transcripts have no canonical-completion signal — the session
		// record's `status` field tells us the run ended cleanly, but it does
		// not tell us the agent declared completion via `submit_and_exit`.
		// Without an authoritative final-response event, the prior assistant
		// text is NOT promoted to `plan_completion_result` on history replay.
		// The plan text remains in conversation history as a normal
		// `say:"text"` row; no green/plan "done" box is synthesized.
		const { history, readMessages } = makeHistory([makeSessionRecord("task-1")])
		readMessages.mockResolvedValueOnce([
			{ role: "user", content: '<user_input mode="act">build it</user_input>' },
			{ role: "assistant", content: [{ type: "text", text: "Built." }] },
			{ role: "user", content: '<user_input mode="plan">now plan the next phase</user_input>' },
			{ role: "assistant", content: [{ type: "text", text: "Phase two plan." }] },
		] as never)

		const result = await history.getClineMessages("task-1")

		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Phase two plan." }))
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Built." }))
		expect(result.filter((m) => m.say === "plan_completion_result" || m.say === "completion_result")).toHaveLength(0)
	})

	it("hides the plan -> act auto-continuation prompt when rehydrating from history", async () => {
		// Live, the canned continuation is sent with fireAndForgetSend and never echoed
		// as user_feedback; reopening the task from history must not resurface it.
		const { history, readMessages } = makeHistory([makeSessionRecord("task-1")])
		readMessages.mockResolvedValueOnce([
			{ role: "user", content: '<user_input mode="plan">plan the feature</user_input>' },
			{ role: "assistant", content: [{ type: "text", text: "Here is the plan." }] },
			{
				role: "user",
				content:
					'<user_input mode="act"><mode_notice>The user switched from plan mode to act mode before sending this message.</mode_notice>The user approved switching to act mode. Continue with the approved plan now.</user_input>',
			},
			{ role: "assistant", content: [{ type: "text", text: "Implemented." }] },
		] as never)

		const result = await history.getClineMessages("task-1")

		expect(result.filter((m) => m.say === "user_feedback")).toHaveLength(0)
		expect(result.map((m) => m.text).join("\n")).not.toContain("The user approved switching to act mode")
		// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: the prior
		// "Implemented." text is NOT retagged as completion_result. Persisted
		// transcripts have no canonical-completion signal.
		expect(result.filter((m) => m.say === "completion_result")).toHaveLength(0)
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Implemented." }))
	})

	it("hides [TASK RESUMPTION] prompts when rehydrating from history", async () => {
		const { history, readMessages } = makeHistory([makeSessionRecord("task-1")])
		readMessages.mockResolvedValueOnce([
			{ role: "user", content: '<user_input mode="act">build the feature</user_input>' },
			{ role: "assistant", content: [{ type: "text", text: "Partway done." }] },
			{
				role: "user",
				content: '<user_input mode="act">[TASK RESUMPTION] Please continue where you left off.</user_input>',
			},
			{ role: "assistant", content: [{ type: "text", text: "Finished." }] },
		] as never)

		const result = await history.getClineMessages("task-1")

		expect(result.filter((m) => m.say === "user_feedback")).toHaveLength(0)
		expect(result.map((m) => m.text).join("\n")).not.toContain("[TASK RESUMPTION]")
		// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: the prior
		// "Finished." text is NOT retagged as completion_result.
		expect(result.filter((m) => m.say === "completion_result")).toHaveLength(0)
		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Finished." }))
	})

	it("does NOT retag the terminal text of a session whose record says it completed (no canonical completion signal in history)", async () => {
		// "completed" is written by the runtime host when the session is released
		// after a clean final turn. The session record's status tells us the
		// run ended cleanly, but it does NOT tell us the agent declared
		// completion via `submit_and_exit`. Persisted transcripts carry no
		// canonical completion-tool observation, so the prior assistant text
		// is not promoted to `completion_result` on history replay.
		// (Live path: the completion tool `content_end` is the only authority
		// source for a terminal response row.)
		const { history, readMessages } = makeHistory([makeSessionRecord("task-1", { status: "completed" })])
		readMessages.mockResolvedValueOnce([
			{ role: "user", content: "first request" },
			{ role: "assistant", content: [{ type: "text", text: "Final answer." }] },
		] as never)

		const result = await history.getClineMessages("task-1")

		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Final answer." }))
		expect(result.filter((m) => m.say === "completion_result")).toHaveLength(0)
	})

	it("does not retag the terminal text of a session that did not end cleanly", async () => {
		// "failed"/"cancelled" runs ended on a dangling response. Non-terminal statuses at
		// rest mean the process died without recording an outcome — "idle" is also the state
		// after an aborted turn (markTurnIdle runs for every finish reason), so it cannot be
		// trusted as a clean ending.
		for (const status of ["failed", "cancelled", "running", "pending", "idle"] as const) {
			const { history, readMessages } = makeHistory([makeSessionRecord("task-1", { status })])
			readMessages.mockResolvedValueOnce([
				{ role: "user", content: "first request" },
				{ role: "assistant", content: [{ type: "text", text: "First answer." }] },
				{ role: "user", content: "second request" },
				{ role: "assistant", content: [{ type: "text", text: "Dangling partial answer" }] },
			] as never)

			const result = await history.getClineMessages("task-1")

			expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Dangling partial answer" }))
			expect(result.filter((m) => m.say === "completion_result" || m.say === "plan_completion_result")).toHaveLength(0)
		}
	})

	it("does not retag the terminal text when no session record exists (unknown outcome)", async () => {
		const { history, readMessages } = makeHistory([])
		readMessages.mockResolvedValueOnce([
			{ role: "user", content: "do the thing" },
			{ role: "assistant", content: [{ type: "text", text: "Answer of unknown outcome" }] },
		] as never)

		const result = await history.getClineMessages("task-without-record")

		expect(result).toContainEqual(expect.objectContaining({ type: "say", say: "text", text: "Answer of unknown outcome" }))
		expect(result.filter((m) => m.say === "completion_result" || m.say === "plan_completion_result")).toHaveLength(0)
	})

	it("does not retag a transcript that ends on a dangling tool call", () => {
		const result = sdkMessagesToClineMessages([
			{ role: "user", content: "do the thing" },
			{
				role: "assistant",
				content: [
					{ type: "text", text: "Reading the file first." },
					{ type: "tool_use", id: "toolu_dangling", name: "read_files", input: { path: "/a.ts" } },
				],
			},
		])

		// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: a final turn
		// that ends on a tool call after text has NO canonical terminal response.
		// Prior text is intermediate content (reading/investigating), not a final
		// answer. The transcript replays as a normal assistant text row followed by
		// a tool_use row — NO completion_result is synthesized. This matches the
		// live path's corrected contract: the user sees truthful intermediate
		// content in history rather than a deceptive relabeling.
		expect(result.filter((m) => m.say === "completion_result")).toHaveLength(0)
		expect(result.filter((m) => m.say === "text" && m.text === "Reading the file first.")).toHaveLength(1)
	})

	it("hides subagent sessions from task history", async () => {
		const rootTask = makeSessionRecord("root")
		const subagent = makeSessionRecord("root__agent", {
			source: "subagent",
			isSubagent: true,
			prompt: "Inspect the SDK adapter",
		})
		const { history } = makeHistory([rootTask, subagent])

		const result = await history.listHistory()

		expect(result.map((item) => item.sessionId)).toEqual(["root"])
	})

	it("finds a task from SDK history", async () => {
		const record = makeSessionRecord("task-1")
		const { history } = makeHistory([record])

		await expect(history.findHistoryItem("task-1")).resolves.toMatchObject({
			id: "task-1",
			task: "task-1",
		})
	})

	it("backfills SDK task size from the session artifact directory", async () => {
		vi.mocked(getFolderSize.loose).mockResolvedValue(4096 as never)
		const { history, updateSession } = makeHistory([
			makeSessionRecord("task-1", {
				metadata: { title: "Build feature" },
				messagesPath: "/tmp/cline/sessions/task-1/task-1.messages.json",
			}),
		])

		await expect(history.findHistoryItem("task-1")).resolves.toMatchObject({
			id: "task-1",
			size: 4096,
		})

		expect(getFolderSize.loose).toHaveBeenCalledWith("/tmp/cline/sessions/task-1", { bigint: false })
		expect(updateSession).toHaveBeenCalledWith(
			"task-1",
			expect.objectContaining({
				metadata: expect.objectContaining({
					title: "Build feature",
					size: 4096,
				}),
			}),
		)
	})

	it("caches zero-byte SDK task size from the session artifact directory", async () => {
		vi.mocked(getFolderSize.loose).mockResolvedValue(0 as never)
		const { history, updateSession } = makeHistory([
			makeSessionRecord("task-1", {
				messagesPath: "/tmp/cline/sessions/task-1/task-1.messages.json",
			}),
		])

		await expect(history.findHistoryItem("task-1")).resolves.toMatchObject({
			id: "task-1",
			size: 0,
		})
		await expect(history.findHistoryItem("task-1")).resolves.toMatchObject({
			id: "task-1",
			size: 0,
		})

		expect(getFolderSize.loose).toHaveBeenCalledTimes(1)
		expect(updateSession).toHaveBeenCalledTimes(1)
		expect(updateSession).toHaveBeenCalledWith(
			"task-1",
			expect.objectContaining({
				metadata: expect.objectContaining({ size: 0 }),
			}),
		)
	})

	it("keeps existing SDK task size metadata without measuring artifacts", async () => {
		const { history, updateSession } = makeHistory([makeSessionRecord("task-1", { metadata: { size: 2048 } })])

		await expect(history.findHistoryItem("task-1")).resolves.toMatchObject({
			id: "task-1",
			size: 2048,
		})

		expect(getFolderSize.loose).not.toHaveBeenCalled()
		expect(updateSession).not.toHaveBeenCalled()
	})

	it("returns undefined when a task is missing from SDK history", async () => {
		const { history } = makeHistory([])

		await expect(history.findHistoryItem("missing-task")).resolves.toBeUndefined()
	})

	it("updates SDK session metadata for task history changes", async () => {
		const existing = makeSessionRecord("task-1", {
			metadata: { existing: true },
		})
		const { history, getSession, listHistory, updateSession } = makeHistory([existing])
		const updatedItem = makeHistoryItem("task-1", {
			task: "new title",
			tokensIn: 5,
			totalCost: 0.02,
		})

		await history.updateTaskHistoryItem(updatedItem)

		expect(getSession).toHaveBeenCalledWith("task-1")
		expect(listHistory).not.toHaveBeenCalled()
		expect(updateSession).toHaveBeenCalledWith(
			"task-1",
			expect.objectContaining({
				prompt: "new title",
				title: "new title",
				metadata: expect.objectContaining({
					existing: true,
					title: "new title",
					tokensIn: 5,
					totalCost: 0.02,
				}),
			}),
		)
	})

	it("keeps cached SDK task size when updating history without measuring artifacts", async () => {
		vi.mocked(getFolderSize.loose).mockResolvedValue(8192 as never)
		const existing = makeSessionRecord("task-1", {
			metadata: { size: 1024 },
			messagesPath: "/tmp/cline/sessions/task-1/task-1.messages.json",
		})
		const { history, updateSession } = makeHistory([existing])

		await history.updateTaskHistoryItem(makeHistoryItem("task-1"))

		expect(getFolderSize.loose).not.toHaveBeenCalled()
		expect(updateSession).toHaveBeenCalledWith(
			"task-1",
			expect.objectContaining({
				metadata: expect.objectContaining({ size: 1024 }),
			}),
		)
	})

	it("does not cache unavailable artifact size as zero", async () => {
		vi.mocked(getFolderSize.loose).mockRejectedValue(new Error("unreadable"))
		const existing = makeSessionRecord("task-1", {
			messagesPath: "/tmp/cline/sessions/task-1/task-1.messages.json",
		})
		const { history, updateSession } = makeHistory([existing])

		const result = await history.findHistoryItem("task-1")

		expect(result?.size).toBeUndefined()
		expect(getFolderSize.loose).toHaveBeenCalledTimes(1)
		expect(updateSession).not.toHaveBeenCalled()
	})

	it("deletes SDK sessions", async () => {
		const { history, deleteSession } = makeHistory([makeSessionRecord("task-1")])

		await history.deleteTaskFromState("task-1")

		expect(deleteSession).toHaveBeenCalledWith("task-1")
		expect(deleteLegacyTask).not.toHaveBeenCalled()
	})

	it("releases the session's execution-policy decision at session deletion", async () => {
		// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (W1/W2): session deletion is
		// the terminal lifecycle event that OWNS an activation's execution-policy
		// decision, so it is the seam that releases it. There is no capacity
		// eviction to fall back on.
		const policy = resolveEffectiveExecutionPolicy({ providerId: "minimax", modelId: "MiniMax-M3.1-Flash" })
		const otherSessionId = "task-2"
		bindSessionExecutionPolicy("task-1", policy)
		bindSessionExecutionPolicy(otherSessionId, policy)
		try {
			const { history } = makeHistory([makeSessionRecord("task-1")])

			await history.deleteTaskFromState("task-1")

			expect(peekSessionExecutionPolicy("task-1")).toBeUndefined()
			// Release is scoped to the deleted session.
			expect(peekSessionExecutionPolicy(otherSessionId)).toBe(policy)
		} finally {
			clearSessionExecutionPolicy("task-1")
			clearSessionExecutionPolicy(otherSessionId)
		}
	})

	it("conserve the settled decision when local session deletion FAILS", async () => {
		// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (A).
		//
		// Release is only legitimate AFTER the session is actually gone. A settled
		// decision is an ESTABLISHED execution authority that
		// `bindSessionExecutionPolicy` promises to conserve, so a deletion that
		// REJECTS must leave the authority exactly where it was: the session still
		// exists on disk, so it can still be resumed, and that resumption must not
		// re-decide.
		const settled = settledOffPolicy()
		expect(bindSessionExecutionPolicy("task-1", settled)).toBe(settled)
		expect(settleSessionExecutionPolicy("task-1")).toBe(settled)
		try {
			const { history, deleteSession } = makeHistory([makeSessionRecord("task-1")])
			deleteSession.mockRejectedValueOnce(new Error("session store is unwritable"))

			await expect(history.deleteTaskFromState("task-1")).rejects.toThrow("session store is unwritable")

			// The authority survives its OWN failed deletion...
			expect(peekSessionExecutionPolicy("task-1")).toBe(settled)
			// ...and is still conserving, not re-deciding.
			expect(bindSessionExecutionPolicy("task-1", minimaxDefaultPolicy())).toBe(settled)
		} finally {
			clearSessionExecutionPolicy("task-1")
		}
	})

	it("conserve the settled decision when cloud session deletion FAILS", async () => {
		// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (A): the cloud branch is a
		// terminal deletion path too, so it must release only on success.
		const settled = settledOffPolicy()
		expect(bindSessionExecutionPolicy("ses-cloud", settled)).toBe(settled)
		expect(settleSessionExecutionPolicy("ses-cloud")).toBe(settled)
		const cloud = {
			isCloudSessionId: (id: string) => id.startsWith("ses-"),
			list: vi.fn(async () => [makeSessionRecord("ses-cloud")]),
			find: vi.fn(async () => undefined),
			delete: vi.fn(async () => {
				throw new Error("control plane unavailable")
			}),
		}
		try {
			const { history } = makeHistory([makeSessionRecord("ses-cloud")], undefined, undefined, cloud)

			await expect(history.deleteTaskFromState("ses-cloud")).rejects.toThrow("control plane unavailable")

			expect(peekSessionExecutionPolicy("ses-cloud")).toBe(settled)
		} finally {
			clearSessionExecutionPolicy("ses-cloud")
		}
	})

	it("release the settled decision once deletion actually succeeds", async () => {
		// The GREEN half of the ordering property: success still releases, and the
		// release stays scoped to the deleted session (per-session isolation).
		const settled = settledOffPolicy()
		const neighbour = "task-2"
		bindSessionExecutionPolicy("task-1", settled)
		settleSessionExecutionPolicy("task-1")
		bindSessionExecutionPolicy(neighbour, settled)
		settleSessionExecutionPolicy(neighbour)
		try {
			const { history, deleteSession } = makeHistory([makeSessionRecord("task-1")])

			await history.deleteTaskFromState("task-1")

			expect(peekSessionExecutionPolicy("task-1")).toBeUndefined()
			expect(peekSessionExecutionPolicy(neighbour)).toBe(settled)

			// Idempotency: a repeated deletion of an already-gone session is a no-op
			// for the release and never reaches into the neighbour's decision.
			deleteSession.mockResolvedValueOnce(undefined as never)
			await history.deleteTaskFromState("task-1")
			expect(peekSessionExecutionPolicy("task-1")).toBeUndefined()
			expect(peekSessionExecutionPolicy(neighbour)).toBe(settled)
		} finally {
			clearSessionExecutionPolicy("task-1")
			clearSessionExecutionPolicy(neighbour)
		}
	})

	it("deletes legacy task records when deleting history", async () => {
		legacyStateReaderMock.taskHistory = [makeHistoryItem("legacy-task", { task: "legacy prompt" })]
		const { history, deleteSession } = makeHistory([])

		const result = await history.deleteTaskFromState("legacy-task")

		expect(deleteSession).toHaveBeenCalledWith("legacy-task")
		expect(deleteLegacyTask).toHaveBeenCalledWith("legacy-task", undefined)
		expect(result.some((item) => item.id === "legacy-task")).toBe(false)
	})

	it("deletes legacy task records when deleting all history", async () => {
		legacyStateReaderMock.taskHistory = [
			makeHistoryItem("legacy-task", { task: "legacy prompt" }),
			makeHistoryItem("favorite-legacy-task", { task: "favorite legacy prompt", isFavorited: true }),
		]
		const { history, deleteSession } = makeHistory([makeSessionRecord("sdk-task")])

		const deletedCount = await history.deleteAllTaskHistory({ preserveFavorites: true })

		expect(deletedCount).toBe(2)
		expect(deleteSession).toHaveBeenCalledWith("sdk-task")
		expect(deleteSession).toHaveBeenCalledWith("legacy-task")
		expect(deleteLegacyTask).toHaveBeenCalledWith("legacy-task", undefined)
		expect(deleteLegacyTask).not.toHaveBeenCalledWith("favorite-legacy-task", undefined)
		await expect(history.findHistoryItem("legacy-task")).resolves.toBeUndefined()
		await expect(history.findHistoryItem("favorite-legacy-task")).resolves.toMatchObject({ id: "favorite-legacy-task" })
	})

	it("never deletes cloud sessions when deleting all history", async () => {
		const cloudRecord = makeSessionRecord("ses-cloud", { metadata: { executionTarget: "cloud" } })
		const cloud = {
			isCloudSessionId: (id: string) => id.startsWith("ses-"),
			list: vi.fn(async () => [cloudRecord]),
			find: vi.fn(async (id: string) => (id === cloudRecord.sessionId ? cloudRecord : undefined)),
			delete: vi.fn(async () => {}),
		}
		const { history, deleteSession } = makeHistory([makeSessionRecord("sdk-task")], undefined, undefined, cloud)

		await expect(history.deleteAllTaskHistory()).resolves.toBe(1)
		await expect(history.deleteAllTaskHistory({ preserveFavorites: true })).resolves.toBe(0)

		expect(deleteSession).toHaveBeenCalledWith("sdk-task")
		expect(cloud.delete).not.toHaveBeenCalled()
	})

	it("identifies legacy tasks without migrating them", async () => {
		legacyStateReaderMock.taskHistory = [makeHistoryItem("legacy-task", { task: "legacy prompt" })]
		const telemetry = makeTelemetry()
		const { history, startSession } = makeHistory([], telemetry)

		await expect(history.isLegacyTask("legacy-task")).resolves.toBe(true)

		expect(startSession).not.toHaveBeenCalled()
		expect(telemetry.captureLegacyTaskMigration).not.toHaveBeenCalled()
	})

	it("reads legacy task UI messages without migrating", async () => {
		legacyStateReaderMock.taskHistory = [makeHistoryItem("legacy-task", { task: "legacy prompt" })]
		legacyStateReaderMock.uiMessages = [{ ts: 1, type: "say", say: "task", text: "legacy prompt" }]
		const { history, startSession } = makeHistory([])

		const messages = await history.getClineMessages("legacy-task")

		expect(readUiMessages).toHaveBeenCalledWith("legacy-task", undefined)
		expect(messages).toEqual(legacyStateReaderMock.uiMessages)
		expect(startSession).not.toHaveBeenCalled()
	})

	it("adds a tool warning to legacy initial messages when resuming", async () => {
		legacyStateReaderMock.taskHistory = [makeHistoryItem("legacy-task", { task: "legacy prompt" })]
		legacyStateReaderMock.apiConversationHistory = [
			{ role: "user", content: "legacy prompt" },
			{ role: "assistant", content: "legacy answer" },
		]
		const { history } = makeHistory([])

		const messages = await history.getLegacyResumeInitialMessages("legacy-task")

		expect(readApiConversationHistory).toHaveBeenCalledWith("legacy-task", undefined)
		expect(messages).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ role: "user", content: "legacy prompt" }),
				expect.objectContaining({ role: "assistant", content: "legacy answer" }),
				expect.objectContaining({ role: "user", content: expect.stringContaining("tool names may have changed") }),
			]),
		)
	})

	it("uses pretty legacy UI messages plus resumed SDK messages when both stores exist", async () => {
		legacyStateReaderMock.taskHistory = [makeHistoryItem("legacy-task", { task: "legacy prompt" })]
		legacyStateReaderMock.uiMessages = [{ ts: 1, type: "say", say: "task", text: "old legacy UI" }]
		legacyStateReaderMock.apiConversationHistory = [{ role: "user", content: "old legacy API" }]
		const { history, readMessages } = makeHistory([makeSessionRecord("legacy-task", { metadata: { legacyTask: true } })])
		readMessages.mockResolvedValueOnce([
			{ role: "user", content: "raw legacy prompt with <task>tags</task>" },
			{
				role: "user",
				content:
					"Warning: this is a legacy conversation, which means tool names may have changed. Please use the most up-to-date tools you are aware of.",
			},
			{ role: "assistant", content: "new SDK answer" },
		] as never)
		const fallbackMessages = [
			{
				role: "user",
				content: [
					{
						type: "text",
						text: "Warning: this is a legacy conversation, which means tool names may have changed. Please use the most up-to-date tools you are aware of.",
					},
					{ type: "text", text: "new SDK history" },
				],
			},
		]

		const clineMessages = await history.getClineMessages("legacy-task")
		const resumeMessages = await history.getLegacyResumeInitialMessages("legacy-task", fallbackMessages)

		expect(readUiMessages).toHaveBeenCalledWith("legacy-task", undefined)
		expect(readApiConversationHistory).not.toHaveBeenCalled()
		expect(readMessages).toHaveBeenCalledWith("legacy-task")
		expect(clineMessages).toEqual([
			{ ts: 1, type: "say", say: "task", text: "old legacy UI" },
			expect.objectContaining({ text: "new SDK answer" }),
			expect.objectContaining({ type: "ask", ask: "completion_result" }),
		])
		expect(resumeMessages).toEqual(fallbackMessages)
	})

	it("emits backlog telemetry when legacy tasks are still pending migration", async () => {
		legacyStateReaderMock.taskHistory = [makeHistoryItem("legacy-task", { task: "legacy prompt" })]
		const telemetry = makeTelemetry()
		const { history } = makeHistory(
			[
				makeSessionRecord("sdk-task"),
				makeSessionRecord("migrated", {
					metadata: { migratedFromLegacyTask: true },
				}),
				// Resumed legacy sessions carry legacyTask metadata (stamped by
				// historyItemToSessionMetadata) and count as migrated too.
				makeSessionRecord("resumed-legacy", {
					metadata: { legacyTask: true },
				}),
			],
			telemetry,
		)

		await history.listHistory({ hydrate: false })

		expect(telemetry.captureLegacyTaskMigrationBacklog).toHaveBeenCalledWith({
			pendingLegacyTaskCount: 1,
			migratedSdkTaskCount: 2,
			visibleSdkTaskCount: 3,
			visibleTaskCount: 4,
		})
	})

	it("includes legacy tasks from VS Code extension storage", async () => {
		legacyStateReaderMock.taskHistory = [makeHistoryItem("cline-dir-task", { task: "~/.cline task" })]
		legacyStateReaderMock.taskHistoryByDataDir.set("/legacy/globalStorage", [
			makeHistoryItem("extension-storage-task", {
				task: "extension storage task",
			}),
		])
		const { history } = makeHistory([], undefined, "/legacy/globalStorage")

		const result = await history.listHistory({ hydrate: false })

		expect(readTaskHistory).toHaveBeenCalledWith(undefined)
		expect(readTaskHistory).toHaveBeenCalledWith("/legacy/globalStorage")
		expect(result.map((item) => item.sessionId)).toEqual(["cline-dir-task", "extension-storage-task"])
	})

	it("identifies legacy tasks from VS Code extension storage without migrating them", async () => {
		legacyStateReaderMock.taskHistoryByDataDir.set("/legacy/globalStorage", [
			makeHistoryItem("extension-storage-task", {
				task: "extension storage prompt",
				cwdOnTaskInitialization: "/legacy/repo",
			}),
		])
		const { history, startSession } = makeHistory([], undefined, "/legacy/globalStorage")

		await expect(history.isLegacyTask("extension-storage-task")).resolves.toBe(true)

		expect(startSession).not.toHaveBeenCalled()
	})

	it("updates usage for an existing SDK task", async () => {
		vi.spyOn(Date, "now").mockReturnValue(123_456)
		const { history, updateSession } = makeHistory([
			makeSessionRecord("task-1", {
				metadata: {
					tokensIn: 10,
					tokensOut: 20,
					totalCost: 0.01,
				},
			}),
		])

		await history.updateTaskUsage("task-1", {
			tokensIn: 100,
			tokensOut: 200,
			totalCost: 0.03,
		})

		expect(updateSession).toHaveBeenCalledWith(
			"task-1",
			expect.objectContaining({
				metadata: expect.objectContaining({
					tokensIn: 110,
					tokensOut: 220,
					totalCost: 0.04,
				}),
			}),
		)
	})

	it("patches cached history record in place without re-listing from host", async () => {
		const { history, listHistory } = makeHistory([
			makeSessionRecord("task-1", { updatedAt: "2026-01-01T00:00:00.000Z" }),
			makeSessionRecord("task-2", { updatedAt: "2026-01-02T00:00:00.000Z" }),
		])

		// Populate cache
		await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(1)

		// Update task-1
		await history.updateTaskHistoryItem(makeHistoryItem("task-1", { task: "new title" }))

		// Read again — should use cache, not re-list from host
		const result = await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(1)

		// Cached record should reflect the updated prompt and metadata
		const updated = result.find((r) => r.sessionId === "task-1")
		expect(updated?.prompt).toBe("new title")
		expect(updated?.metadata).toEqual(expect.objectContaining({ title: "new title" }))
		// updatedAt should be bumped, not the original "2026-01-01T00:00:00.000Z"
		expect(updated?.updatedAt).not.toBe("2026-01-01T00:00:00.000Z")
	})

	it("re-sorts cached history after patching so the updated record bubbles up", async () => {
		const { history } = makeHistory([
			makeSessionRecord("task-1", { updatedAt: "2026-01-01T00:00:00.000Z" }),
			makeSessionRecord("task-2", { updatedAt: "2026-01-02T00:00:00.000Z" }),
		])

		// Populate cache — task-2 (newer) should be first
		const initial = await history.listHistory({ hydrate: false })
		expect(initial[0].sessionId).toBe("task-2")
		expect(initial[1].sessionId).toBe("task-1")

		// Update task-1 with a timestamp newer than task-2
		await history.updateTaskHistoryItem(
			makeHistoryItem("task-1", { task: "updated", ts: Date.parse("2026-01-03T00:00:00.000Z") }),
		)

		// task-1 should now be first due to re-sort
		const result = await history.listHistory({ hydrate: false })
		expect(result[0].sessionId).toBe("task-1")
	})

	it("patches cache in place on per-turn usage updates", async () => {
		const { history, listHistory } = makeHistory([
			makeSessionRecord("task-1", {
				metadata: { tokensIn: 10, tokensOut: 20, totalCost: 0.01 },
			}),
		])

		// Populate cache
		await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(1)

		// Per-turn usage update (the streaming hot path)
		await history.updateTaskUsage("task-1", {
			tokensIn: 100,
			tokensOut: 200,
			totalCost: 0.03,
		})

		// Read again — should use cache, not re-list from host
		const result = await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(1)

		const updated = result.find((r) => r.sessionId === "task-1")
		expect(updated?.metadata).toEqual(
			expect.objectContaining({
				tokensIn: 110,
				tokensOut: 220,
				totalCost: 0.04,
			}),
		)
	})

	it("bumps cached updatedAt to the write time, not a stale HistoryItem.ts", async () => {
		// Simulates toggleTaskFavorite(), which reuses an existing HistoryItem
		// (with its original, possibly old, `ts`) to flip just `isFavorited`. The
		// persistence adapter always stamps `updatedAt` with the wall-clock write
		// time (nowIso()), so the cache patch must do the same rather than
		// deriving `updatedAt` from the stale `item.ts` — otherwise the cached
		// ordering would diverge from what's on disk until the TTL expires.
		const { history } = makeHistory([
			makeSessionRecord("task-1", { updatedAt: "2020-01-01T00:00:00.000Z" }),
			makeSessionRecord("task-2", { updatedAt: "2026-01-02T00:00:00.000Z" }),
		])

		const initial = await history.listHistory({ hydrate: false })
		expect(initial[0].sessionId).toBe("task-2")

		// Reuse task-1's original (stale) ts, as toggleTaskFavorite() does.
		await history.updateTaskHistoryItem(makeHistoryItem("task-1", { ts: Date.parse("2020-01-01T00:00:00.000Z") }))

		const result = await history.listHistory({ hydrate: false })
		const updated = result.find((r) => r.sessionId === "task-1")
		// updatedAt must reflect the write time, not the stale 2020 timestamp.
		expect(updated?.updatedAt).not.toBe("2020-01-01T00:00:00.000Z")
		expect(result[0].sessionId).toBe("task-1")
	})

	it("invalidates cache when updating a session not present in it", async () => {
		const { history, listHistory } = makeHistory([makeSessionRecord("task-1")])

		// Populate cache with just task-1
		await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(1)

		// Update task-2, which is NOT in the cache
		await history.updateTaskHistoryItem(makeHistoryItem("task-2", { task: "new" }))

		// Next read should re-list from host (cache was invalidated)
		await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(2)
	})

	it("invalidates rather than patches the cache when the underlying write didn't land", async () => {
		// host.update() resolves { updated: false } when the session was deleted
		// out from under the write, or an optimistic-concurrency retry was
		// exhausted by a racing writer. Patching the cache in that case would show
		// a fake "updated" record until the TTL expires.
		const { history, listHistory, updateSession } = makeHistory([
			makeSessionRecord("task-1", { prompt: "original", updatedAt: "2026-01-01T00:00:00.000Z" }),
		])

		// Populate cache
		await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(1)

		updateSession.mockResolvedValueOnce({ updated: false })
		await history.updateTaskHistoryItem(makeHistoryItem("task-1", { task: "should not stick" }))

		// Next read should re-list from host (cache was invalidated, not patched)
		const result = await history.listHistory({ hydrate: false })
		expect(listHistory).toHaveBeenCalledTimes(2)
		// The mock's underlying store was never touched since update() bailed early,
		// so the re-listed record still shows the original prompt/updatedAt.
		const record = result.find((r) => r.sessionId === "task-1")
		expect(record?.prompt).toBe("original")
		expect(record?.updatedAt).toBe("2026-01-01T00:00:00.000Z")
	})
})

function makeHistoryItem(id: string, overrides: Partial<HistoryItem> = {}): HistoryItem {
	return {
		id,
		ts: 1,
		task: id,
		tokensIn: 0,
		tokensOut: 0,
		totalCost: 0,
		...overrides,
	}
}

/** The incumbent policy: both switches explicitly OFF through the environment. */
function settledOffPolicy(): EffectiveExecutionPolicy {
	return {
		taskWorkLedger: { enabled: false, source: "environment" },
		semanticAttestation: { enabled: false, source: "environment" },
		executableQualification: { enabled: false, source: "environment" },
		executableQualificationDemonstration: { enabled: false, source: "environment" },
		providerId: "anthropic",
		modelId: "claude-sonnet-4-6",
	}
}

/** A model-default policy: both switches ON, so it is distinguishable from the incumbent. */
function minimaxDefaultPolicy(): EffectiveExecutionPolicy {
	return resolveEffectiveExecutionPolicy({ providerId: "minimax", modelId: "MiniMax-M3.1-Flash" })
}

function makeSessionRecord(id: string, overrides: Partial<SessionHistoryRecord> = {}): SessionHistoryRecord {
	return {
		sessionId: id,
		source: "vscode",
		pid: 1,
		startedAt: "2026-01-01T00:00:00.000Z",
		endedAt: null,
		exitCode: null,
		status: "completed",
		interactive: true,
		provider: "anthropic",
		model: "claude-test",
		cwd: "/repo",
		workspaceRoot: "/repo",
		enableTools: true,
		enableSpawn: true,
		enableTeams: false,
		isSubagent: false,
		prompt: id,
		metadata: {},
		updatedAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	}
}

function makeTelemetry(): TelemetryService {
	return {
		safeCapture: vi.fn((fn: () => void) => fn()),
		captureLegacyTaskMigration: vi.fn(),
		captureLegacyTaskMigrationBacklog: vi.fn(),
	} as unknown as TelemetryService
}

function makeHistory(
	records: SessionHistoryRecord[],
	telemetry?: TelemetryService,
	legacyExtensionStorageDir?: string,
	cloud?: CloudHistorySource,
) {
	let currentRecords = records
	const updateSession = vi.fn(
		async (
			sessionId: string,
			updates: {
				prompt?: string | null
				metadata?: Record<string, unknown> | null
				title?: string | null
			},
		) => {
			currentRecords = currentRecords.map((record) =>
				record.sessionId === sessionId
					? {
							...record,
							prompt: updates.prompt ?? record.prompt,
							metadata: updates.metadata ?? record.metadata,
						}
					: record,
			)
			return { updated: true }
		},
	)
	const deleteSession = vi.fn(async (sessionId: string) => {
		const exists = currentRecords.some((record) => record.sessionId === sessionId)
		if (!exists) {
			throw new Error(`Session not found: ${sessionId}`)
		}
		currentRecords = currentRecords.filter((record) => record.sessionId !== sessionId)
		return true
	})
	const getSession = vi.fn(async (sessionId: string) => currentRecords.find((record) => record.sessionId === sessionId))
	const listHistory = vi.fn(async () => currentRecords)
	const readMessages = vi.fn(async () => [])
	const startSession = vi.fn(async (input: { config: { sessionId?: string } }) => {
		currentRecords = [makeSessionRecord(input.config.sessionId ?? "started"), ...currentRecords]
		return { sessionId: input.config.sessionId }
	})
	const host = {
		get: getSession,
		listHistory,
		readMessages,
		start: startSession,
		update: updateSession,
		delete: deleteSession,
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: `SdkTaskHistory` subscribes to the
		// host's runtime events so out-of-band session mutations invalidate
		// the cached history. The stub must expose the method the production
		// code calls.
		subscribe: vi.fn(() => () => undefined),
	} as unknown as VscodeSessionHost
	const sessions = {
		getActiveSession: () => ({ sdkHost: host }),
	} as unknown as SdkSessionLifecycle
	const history = new SdkTaskHistory({
		mcpHub: {} as McpHub,
		sessions,
		telemetry,
		legacyExtensionStorageDir,
		cloud,
	})

	return {
		history,
		getSession,
		listHistory,
		updateSession,
		deleteSession,
		readMessages,
		startSession,
	}
}
