/**
 * ACT-CLINEMM-HAA-02-05-C1 — ATTRIBUTION WINDOW CONSERVATION (P1-A)
 * (persisted→projected attribution witnesses Y1–Y5).
 *
 * WHAT IS REAL (selected production seam, no replacement of a decisive boundary)
 * -----------------------------------------------------------------------------
 *   FileSessionService(isolatedDir)        production storage WRITER
 *   LocalRuntimeHost({ distinctId, sessionService })
 *                                          production storage-backed READER
 *   SdkTaskHistory.getClineMessages / getSessionStatus
 *                                          production history consumer
 *   sdkMessagesToClineMessages             production projection into ClineMessage rows
 *                                          (pendingToolUses / flushUnmatchedToolUses)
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
 *   - No recovery mechanism, no retry/replay, no durable admission.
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

const PROMPT = "c1 attribution fixture prompt"

function taskMessage(text = PROMPT): SdkMessage {
	return { role: "user", content: `<user_input mode="act">${text}</user_input>` } as unknown as SdkMessage
}

function assistantText(text: string): SdkMessage {
	return { role: "assistant", content: text } as unknown as SdkMessage
}

function commandUse(id: string, command: string): SdkMessage {
	return {
		role: "assistant",
		content: [{ type: "tool_use", id, name: "run_commands", input: { commands: [command] } }],
	} as unknown as SdkMessage
}

function commandResult(toolUseId: string, content: string, isError?: boolean): SdkMessage {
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

type HistoryStatus = "idle" | "running" | "pending" | "completed" | "failed" | "cancelled"

interface FixtureHarness {
	root: string
	writeSession: (spec: { sessionId: string; status: HistoryStatus; messages: SdkMessage[] }) => Promise<void>
	rows: (sessionId: string) => Promise<ClineMessage[]>
	/** The exact bytes the production writer persisted for this session. */
	persistedMessages: (sessionId: string) => Promise<unknown[]>
	dispose: () => Promise<void>
}

function createHarness(): FixtureHarness {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cline-haa0205c1-"))
	const sessionsDir = path.join(root, "sessions")
	fs.mkdirSync(sessionsDir, { recursive: true })

	const service: FileSessionServiceType = new FileSessionService(sessionsDir)
	const host: LocalRuntimeHostType = new LocalRuntimeHost({
		distinctId: "haa0205c1-witness",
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

	const persistedMessages: FixtureHarness["persistedMessages"] = async (sessionId) => {
		const sessions = await service.listSessions()
		const row = sessions.find((s) => s.sessionId === sessionId)
		if (!row?.messagesPath || !fs.existsSync(row.messagesPath)) return []
		const parsed = JSON.parse(fs.readFileSync(row.messagesPath, "utf8")) as { messages?: unknown[] } | unknown[]
		return Array.isArray(parsed) ? parsed : (parsed.messages ?? [])
	}

	return {
		root,
		writeSession,
		rows: (sessionId: string) => history.getClineMessages(sessionId),
		persistedMessages,
		dispose: async () => {
			await history.dispose().catch(() => undefined)
			await host.dispose().catch(() => undefined)
			fs.rmSync(root, { recursive: true, force: true })
		},
	}
}

function resultNotRecorded(row: ClineMessage): boolean {
	return (row as unknown as { resultNotRecorded?: unknown }).resultNotRecorded === true
}

function commandRows(rows: ClineMessage[]): ClineMessage[] {
	return rows.filter((row) => row.say === "command")
}

function transcriptText(rows: ClineMessage[]): string {
	return rows.map((row) => row.text ?? "").join("\n")
}

describe("ACT-CLINEMM-HAA-02-05-C1 attribution across the flush window (Y1–Y5)", () => {
	let harness: FixtureHarness

	beforeEach(() => {
		harness = createHarness()
	})

	afterEach(async () => {
		await harness.dispose()
	})

	it("Y1: ordinary adjacent matched result carries no missing-result annotation", async () => {
		const sessionId = "haa0205c1-y1"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-y1", "echo y1"), commandResult("call-y1", "Y1-OBSERVED")],
		})

		const commands = commandRows(await harness.rows(sessionId))
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toBe("echo y1\nOutput:\nY1-OBSERVED")
		expect(resultNotRecorded(commands[0])).toBe(false)
	})

	it("Y2: unmatched occurrence with no matching result anywhere is annotated and keeps its row content", async () => {
		const sessionId = "haa0205c1-y2"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-y2", "echo y2")],
		})

		const rows = await harness.rows(sessionId)
		const commands = commandRows(rows)
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toBe("echo y2")
		expect(resultNotRecorded(commands[0])).toBe(true)
		expect(transcriptText(rows)).not.toContain("Output:")
	})

	it("Y3: a non-adjacent matching result after an earlier flush boundary is never asserted globally absent", async () => {
		const sessionId = "haa0205c1-y3"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [
				taskMessage(),
				commandUse("call-y3", "echo y3"),
				assistantText("interleaved assistant note"),
				commandResult("call-y3", "Y3-OBSERVED"),
			],
		})

		const rows = await harness.rows(sessionId)
		const commands = commandRows(rows)

		// The AVAILABLE persisted transcript records the matching result for this
		// exact occurrence identity (writer acceptance, observed on disk).
		const persisted = JSON.stringify(await harness.persistedMessages(sessionId))
		expect(persisted).toContain('"tool_use_id":"call-y3"')
		expect(persisted).toContain("Y3-OBSERVED")

		// Falsifier: an occurrence whose matching result IS recorded in the available
		// transcript must not receive a statement asserting no recorded result.
		expect(commands).toHaveLength(1)
		expect(resultNotRecorded(commands[0])).toBe(false)
	})

	it("Y4: two distinct occurrence identities are attributed independently of text similarity or order", async () => {
		const sessionId = "haa0205c1-y4"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [
				taskMessage(),
				commandUse("call-y4-first", "echo shared"),
				commandResult("call-y4-first", "Y4-FIRST-OBSERVED"),
				commandUse("call-y4-second", "echo shared"),
			],
		})

		const commands = commandRows(await harness.rows(sessionId))
		expect(commands).toHaveLength(2)
		// Identical command text, distinct occurrence identities.
		expect(commands[0].text).toBe("echo shared\nOutput:\nY4-FIRST-OBSERVED")
		expect(resultNotRecorded(commands[0])).toBe(false)
		expect(commands[1].text).toBe("echo shared")
		expect(resultNotRecorded(commands[1])).toBe(true)
	})

	it("Y5: an observed EMPTY result and a reported ERROR are observed results, never missing", async () => {
		const sessionId = "haa0205c1-y5"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [
				taskMessage(),
				commandUse("call-y5-empty", "echo y5-empty"),
				commandResult("call-y5-empty", ""),
				commandUse("call-y5-error", "echo y5-error"),
				commandResult("call-y5-error", "", true),
			],
		})

		const commands = commandRows(await harness.rows(sessionId))
		expect(commands).toHaveLength(2)
		expect(resultNotRecorded(commands[0])).toBe(false)
		expect(resultNotRecorded(commands[1])).toBe(false)
	})
})
