/**
 * ACT-CLINEMM-HAA-02-05 — EXPLICIT INDETERMINATE OUTCOME PRESENTATION
 * (history-projection witness, T1–T8 at the persisted→projected seam).
 *
 * WHAT IS REAL (selected production seam, no replacement of a decisive boundary)
 * -----------------------------------------------------------------------------
 *   FileSessionService(isolatedDir)        production storage WRITER
 *   LocalRuntimeHost({ distinctId, sessionService })
 *                                          production storage-backed READER
 *   SdkTaskHistory.getClineMessages / getSessionStatus
 *                                          production history consumer
 *   sdkMessagesToClineMessages             production projection into ClineMessage rows
 *
 * WHAT IS SUBSTITUTED (peripheral, inert, confers no authority)
 * -------------------------------------------------------------
 *   - ../legacy-state-reader : no legacy (pre-SDK) task exists in this disposable fixture.
 *   - @/shared/services/Logger : log output silenced.
 *
 * NOT EXERCISED / OUT OF SCOPE
 * ----------------------------
 *   - No live turn, no command execution, no tool effect. Every fixture is synthetic,
 *     inert text written into a test-created disposable directory.
 *   - The webview renderer is qualified separately in
 *     apps/vscode/webview-ui/src/components/chat/__tests__/
 *     act-clinemm-haa-02-05.missing-historical-result-row.test.tsx.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM with SYNTHETIC_REAL persisted data in a
 * disposable directory.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { FileSessionService as FileSessionServiceType, LocalRuntimeHost as LocalRuntimeHostType } from "@cline/core"
import { FileSessionService, LocalRuntimeHost } from "@cline/core"
import type { MessageWithMetadata as SdkMessage } from "@cline/llms"
import type { ClineMessage } from "@shared/ExtensionMessage"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
}))

vi.mock("../legacy-state-reader", () => ({
	readTaskHistory: vi.fn(() => []),
	readUiMessages: vi.fn(() => []),
	readApiConversationHistory: vi.fn(() => []),
	deleteLegacyTask: vi.fn(() => false),
	taskDirPath: vi.fn((taskId: string, dataDir?: string) => `${dataDir ?? "default"}/tasks/${taskId}`),
}))

const { SdkTaskHistory } = await import("../sdk-task-history")

const PROMPT = "fixture task prompt"
const UNKNOWN_RESULT_MARKER = /no recorded result|outcome unknown/i

function taskMessage(text = PROMPT): SdkMessage {
	return { role: "user", content: `<user_input mode="act">${text}</user_input>` } as unknown as SdkMessage
}

function assistantToolUse(id: string, name: string, input: unknown): SdkMessage {
	return { role: "assistant", content: [{ type: "tool_use", id, name, input }] } as unknown as SdkMessage
}

function userToolResult(toolUseId: string, content: string, isError?: boolean): SdkMessage {
	return {
		role: "user",
		content: [
			{
				type: "tool_result",
				tool_use_id: toolUseId,
				content,
				...(isError === undefined ? {} : { is_error: isError }),
			},
		],
	} as unknown as SdkMessage
}

function commandUse(id: string, command: string): SdkMessage {
	return assistantToolUse(id, "run_commands", { commands: [command] })
}

function commandResult(id: string, output: string, isError?: boolean): SdkMessage {
	return userToolResult(id, output, isError)
}

type HistoryStatus = "idle" | "running" | "pending" | "completed" | "failed" | "cancelled"

interface ReadbackObservation {
	sessionId: string
	status: string | undefined
	rows: ClineMessage[]
	persistedFileMessages: unknown[]
}

interface FixtureHarness {
	root: string
	writeSession: (spec: { sessionId: string; status: HistoryStatus; messages: SdkMessage[] }) => Promise<void>
	observe: (sessionId: string) => Promise<ReadbackObservation>
	dispose: () => Promise<void>
}

function createHarness(): FixtureHarness {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cline-haa0205-"))
	const sessionsDir = path.join(root, "sessions")
	fs.mkdirSync(sessionsDir, { recursive: true })

	const service: FileSessionServiceType = new FileSessionService(sessionsDir)
	const host: LocalRuntimeHostType = new LocalRuntimeHost({
		distinctId: "haa0205-witness",
		sessionService: service as never,
	})

	const sdkHost = {
		get: (sessionId: string) => host.getSession(sessionId),
		readMessages: (sessionId: string) => host.readSessionMessages(sessionId),
		listHistory: () => host.listSessions(),
		subscribe: () => () => {},
		dispose: () => Promise.resolve(),
	}

	const history = new SdkTaskHistory({
		mcpHub: { getServers: () => [] } as never,
		sessions: { getActiveSession: () => ({ sdkHost }) } as never,
		legacyExtensionStorageDir: path.join(root, "legacy-storage"),
	})

	const writeSession: FixtureHarness["writeSession"] = async ({ sessionId, status, messages }) => {
		await service.createRootSessionWithArtifacts({
			sessionId,
			source: "cli",
			pid: process.pid,
			interactive: false,
			provider: "anthropic",
			model: "claude-test",
			cwd: root,
			workspaceRoot: root,
			enableTools: true,
			enableSpawn: false,
			enableTeams: false,
			prompt: PROMPT,
			status,
		})
		await service.persistSessionMessages(sessionId, messages as never)
	}

	const readFromDisk = async (sessionId: string): Promise<unknown[]> => {
		const sessions = await service.listSessions()
		const row = sessions.find((s) => s.sessionId === sessionId)
		if (!row?.messagesPath || !fs.existsSync(row.messagesPath)) return []
		const parsed = JSON.parse(fs.readFileSync(row.messagesPath, "utf8")) as { messages?: unknown[] } | unknown[]
		return Array.isArray(parsed) ? parsed : (parsed.messages ?? [])
	}

	const observe = async (sessionId: string): Promise<ReadbackObservation> => {
		const status = await history.getSessionStatus(sessionId)
		const rows = await history.getClineMessages(sessionId)
		return { sessionId, status: status as string | undefined, rows, persistedFileMessages: await readFromDisk(sessionId) }
	}

	return {
		root,
		writeSession,
		observe,
		dispose: async () => {
			await history.dispose().catch(() => undefined)
			await host.dispose().catch(() => undefined)
			fs.rmSync(root, { recursive: true, force: true })
		},
	}
}

function rowTexts(rows: ClineMessage[]): string[] {
	return rows.map((row) => `${row.say ?? row.ask ?? "?"}:${row.text ?? ""}`)
}

function sayRows(rows: ClineMessage[], kind: string): ClineMessage[] {
	return rows.filter((row) => row.say === kind)
}

function resultNotRecorded(row: ClineMessage): boolean {
	return (row as unknown as { resultNotRecorded?: unknown }).resultNotRecorded === true
}

describe("ACT-CLINEMM-HAA-02-05 missing historical result presentation (projection seam)", () => {
	let harness: FixtureHarness

	beforeEach(() => {
		harness = createHarness()
	})

	afterEach(async () => {
		await harness.dispose()
	})

	it("T1: historical matched result projects its ordinary result with no missing-result annotation", async () => {
		const sessionId = "haa0205-t1"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-alpha", "echo alpha"), commandResult("call-alpha", "ALPHA-OBSERVED")],
		})

		const observation = await harness.observe(sessionId)
		expect(observation.status).toBe("completed")

		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toBe("echo alpha\nOutput:\nALPHA-OBSERVED")
		expect(commands[0].commandCompleted).toBe(true)
		expect(resultNotRecorded(commands[0])).toBe(false)
		expect(commands[0].text ?? "").not.toMatch(UNKNOWN_RESULT_MARKER)
		expect(rowTexts(observation.rows)).toEqual([
			"task:fixture task prompt",
			"command:echo alpha\nOutput:\nALPHA-OBSERVED",
			"completion_result:",
		])
	})

	it("T2: same status, no matching recorded result -> fact-limited marker, no invented output or error", async () => {
		const sessionId = "haa0205-t2"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-delta", "echo delta")],
		})

		const observation = await harness.observe(sessionId)
		expect(observation.status).toBe("completed")

		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toBe("echo delta")
		expect(commands[0].text).not.toContain("Output:")
		expect(commands[0].text ?? "").not.toMatch(UNKNOWN_RESULT_MARKER)
		expect(commands[0].commandCompleted).toBe(true)
		expect(commands[0].partial).toBe(false)
		expect(resultNotRecorded(commands[0])).toBe(true)
		expect(sayRows(observation.rows, "error")).toHaveLength(0)
		expect(rowTexts(observation.rows)).toEqual(["task:fixture task prompt", "completion_result:", "command:echo delta"])
		const persisted = JSON.stringify(observation.persistedFileMessages)
		expect(persisted).not.toContain("resultNotRecorded")
		expect(persisted).not.toMatch(UNKNOWN_RESULT_MARKER)
	})

	it("T3: an attributable EMPTY result is an observed result and is not marked missing", async () => {
		const sessionId = "haa0205-t3"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-empty", "echo empty"), commandResult("call-empty", "")],
		})

		const observation = await harness.observe(sessionId)
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toBe("echo empty")
		expect(resultNotRecorded(commands[0])).toBe(false)
	})

	it("T4: an attributable reported error keeps its error presentation and is not marked missing", async () => {
		const sessionId = "haa0205-t4"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-err", "echo boom"), commandResult("call-err", "BOOM-FAILED", true)],
		})

		const observation = await harness.observe(sessionId)
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toBe("echo boom\nOutput:\nError: BOOM-FAILED")
		expect(resultNotRecorded(commands[0])).toBe(false)
	})

	it("T5: persisted non-terminal status does not change the fact-limited marker", async () => {
		const sessionId = "haa0205-t5"
		await harness.writeSession({
			sessionId,
			status: "running",
			messages: [taskMessage(), commandUse("call-delta", "echo delta")],
		})

		const observation = await harness.observe(sessionId)
		expect(observation.status).toBe("running")
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(resultNotRecorded(commands[0])).toBe(true)
		expect(commands[0].text).toBe("echo delta")
		expect(commands[0].partial).toBe(false)
		expect(commands[0].commandCompleted).toBe(true)
	})

	it("T6: unknown/unavailable record invents no occurrence-specific annotation", async () => {
		const observation = await harness.observe("haa0205-unwritten-session")
		expect(observation.status).toBeUndefined()
		expect(sayRows(observation.rows, "command")).toHaveLength(0)
		expect(sayRows(observation.rows, "tool")).toHaveLength(0)
		expect(observation.rows.filter(resultNotRecorded)).toHaveLength(0)
		expect(rowTexts(observation.rows)).toEqual(["completion_result:"])
	})

	it("T7: two distinct occurrences are attributed independently (one known, one absent)", async () => {
		const sessionId = "haa0205-t7"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [
				taskMessage(),
				commandUse("call-alpha", "echo alpha"),
				commandResult("call-alpha", "ALPHA-OBSERVED"),
				commandUse("call-delta", "echo delta"),
			],
		})

		const observation = await harness.observe(sessionId)
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(2)
		const alpha = commands.find((row) => row.text?.includes("echo alpha"))
		const delta = commands.find((row) => row.text?.includes("echo delta"))
		expect(alpha).toBeDefined()
		expect(delta).toBeDefined()
		expect(alpha?.text).toContain("ALPHA-OBSERVED")
		expect(resultNotRecorded(alpha as ClineMessage)).toBe(false)
		expect(delta?.text).toBe("echo delta")
		expect(resultNotRecorded(delta as ClineMessage)).toBe(true)
		expect(commands.filter(resultNotRecorded)).toHaveLength(1)
	})

	it("T8: control/status/content conservation across the marker", async () => {
		const matchedId = "haa0205-t8-matched"
		const missingId = "haa0205-t8-missing"
		await harness.writeSession({
			sessionId: matchedId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-alpha", "echo alpha"), commandResult("call-alpha", "ALPHA-OBSERVED")],
		})
		await harness.writeSession({
			sessionId: missingId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-delta", "echo delta")],
		})

		const matched = await harness.observe(matchedId)
		const missing = await harness.observe(missingId)

		expect(matched.status).toBe("completed")
		expect(missing.status).toBe("completed")
		// The trailing completion_result ask row is conserved in both cases. For a
		// matched transcript it stays LAST; for an unmatched occurrence the
		// pending tool use flushes AFTER it (established by HAA-02-02 R3), which
		// this ACT does not change.
		expect(matched.rows[matched.rows.length - 1]).toMatchObject({ type: "ask", ask: "completion_result", text: "" })
		const missingCompletionAsks = missing.rows.filter((row) => row.type === "ask" && row.ask === "completion_result")
		expect(missingCompletionAsks).toHaveLength(1)
		expect(missingCompletionAsks[0].text).toBe("")
		expect(sayRows(matched.rows, "command")[0].text).toBe("echo alpha\nOutput:\nALPHA-OBSERVED")
		expect(sayRows(missing.rows, "command")[0].text).toBe("echo delta")
		expect(sayRows(missing.rows, "error")).toHaveLength(0)
		expect(missing.rows.map((row) => row.say ?? row.ask)).toEqual(["task", "completion_result", "command"])
		expect(JSON.stringify(missing.persistedFileMessages)).not.toContain("resultNotRecorded")
	})
})
