/**
 * ACT-CLINEMM-HAA-02-02 — PERSISTED TRANSCRIPT READBACK CORRESPONDENCE.
 *
 * WHAT IS REAL (selected production seam, no replacement of a decisive boundary)
 * -----------------------------------------------------------------------------
 *   FileSessionService(isolatedDir)        production storage WRITER:
 *                                            createRootSessionWithArtifacts (session row + artifacts)
 *                                            persistSessionMessages (messages.json through the real writer)
 *   LocalRuntimeHost({ distinctId, sessionService })
 *                                          production storage-backed READER:
 *                                            getSession -> getRow -> listSessions (persisted row)
 *                                            readSessionMessages -> readPersistedMessagesFile (disk)
 *   SdkTaskHistory.getClineMessages / getSessionStatus
 *                                          production history consumer (the selected HISTORY route)
 *   sdkMessagesToClineMessages             production projection into ClineMessage rows
 *
 * WHAT IS SUBSTITUTED (peripheral, inert, confers no authority)
 * -------------------------------------------------------------
 *   - ../legacy-state-reader : no legacy (pre-SDK) task exists in this disposable fixture;
 *                              legacy reads answer empty so no real user data dir is touched.
 *   - @/shared/services/Logger : log output silenced.
 *
 * NOT EXERCISED / OUT OF SCOPE
 * ----------------------------
 *   - SdkSessionHistoryLoader.loadInitialMessages is a distinct restoration path
 *     (it prefers in-memory live messages) and is NOT reached here.
 *   - No live turn, no command execution, no tool effect. Every fixture is synthetic,
 *     inert text written into a test-created disposable directory.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM with SYNTHETIC_REAL persisted data in a
 * disposable directory. WRITER_READER_ROUNDTRIP for the tested fixtures because the
 * persisted bytes are produced by the production writer, not hand-seeded.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { FileSessionService as FileSessionServiceType, LocalRuntimeHost as LocalRuntimeHostType } from "@cline/core"
import type { MessageWithMetadata as SdkMessage } from "@cline/llms"
import { FileSessionService, LocalRuntimeHost } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@shared/ExtensionMessage"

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

const legacyStateReader = await import("../legacy-state-reader")
const { SdkTaskHistory } = await import("../sdk-task-history")

/* ------------------------------------------------------------------ *
 * SYNTHETIC TRANSCRIPT FIXTURES (exactly the persisted S1 shapes)
 * ------------------------------------------------------------------ */

const PROMPT = "fixture task prompt"

function taskMessage(text = PROMPT): SdkMessage {
	return {
		role: "user",
		content: `<user_input mode="act">${text}</user_input>`,
	} as unknown as SdkMessage
}

function assistantToolUse(id: string, name: string, input: unknown): SdkMessage {
	return {
		role: "assistant",
		content: [{ type: "tool_use", id, name, input }],
	} as unknown as SdkMessage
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

/* ------------------------------------------------------------------ *
 * FIXTURE HARNESS — real writer, real reader, real history, real projection
 * ------------------------------------------------------------------ */

type HistoryStatus = "idle" | "running" | "pending" | "completed" | "failed" | "cancelled"

interface ReadbackObservation {
	sessionId: string
	status: Awaited<ReturnType<InstanceType<typeof SdkTaskHistory>["getSessionStatus"]>>
	rows: ClineMessage[]
	persistedFileMessages: unknown[]
}

interface FixtureHarness {
	root: string
	sessionsDir: string
	service: FileSessionServiceType
	host: LocalRuntimeHostType
	history: InstanceType<typeof SdkTaskHistory>
	lastActiveHistoryHostListHistoryCalls: () => number
	readFromDisk: (sessionId: string) => Promise<unknown[]>
	writeSession: (spec: {
		sessionId: string
		status: HistoryStatus
		messages: SdkMessage[]
	}) => Promise<void>
	observe: (sessionId: string) => Promise<ReadbackObservation>
	dispose: () => Promise<void>
}

function createHarness(): FixtureHarness {
	// Disposable, isolated directory created by the test. No ambient user state.
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cline-haa0202-"))
	const sessionsDir = path.join(root, "sessions")
	fs.mkdirSync(sessionsDir, { recursive: true })

	const service = new FileSessionService(sessionsDir)
	const host = new LocalRuntimeHost({
		distinctId: "haa0202-witness",
		sessionService: service as never,
	})

	let listHistoryCalls = 0

	// Thin, inert host bridge: get/readMessages delegate to the REAL
	// LocalRuntimeHost persisted-row/disk methods. `listHistory` exists only
	// because getActiveHistoryHost requires the property; it is asserted unused.
	const sdkHost = {
		get: (sessionId: string) => host.getSession(sessionId),
		readMessages: (sessionId: string) => host.readSessionMessages(sessionId),
		listHistory: () => {
			listHistoryCalls += 1
			return host.listSessions()
		},
		subscribe: () => () => {},
		dispose: () => Promise.resolve(),
	}

	const history = new SdkTaskHistory({
		mcpHub: { getServers: () => [] } as never,
		sessions: { getActiveSession: () => ({ sdkHost }) } as never,
		legacyExtensionStorageDir: path.join(root, "legacy-storage"),
	})

	const writeSession: FixtureHarness["writeSession"] = async ({ sessionId, status, messages }) => {
		// REAL production writer: row + manifest + initial messages artifact.
		const artifacts = await service.createRootSessionWithArtifacts({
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
		// REAL production writer: persist the synthetic transcript bytes.
		await service.persistSessionMessages(sessionId, messages as never)
		const onDisk = fs.readFileSync(artifacts.messagesPath, "utf8")
		const parsed = JSON.parse(onDisk) as { messages?: unknown[] } | unknown[]
		const fileMessages = Array.isArray(parsed) ? parsed : (parsed.messages ?? [])
		if (fileMessages.length !== messages.length) {
			throw new Error("production writer did not persist the expected number of messages")
		}
	}

	const readFromDisk = async (sessionId: string): Promise<unknown[]> => {
		const sessions = await service.listSessions()
		const row = sessions.find((s) => s.sessionId === sessionId)
		if (!row?.messagesPath || !fs.existsSync(row.messagesPath)) return []
		const parsed = JSON.parse(fs.readFileSync(row.messagesPath, "utf8")) as
			| { messages?: unknown[] }
			| unknown[]
		return Array.isArray(parsed) ? parsed : (parsed.messages ?? [])
	}

	const observe = async (sessionId: string): Promise<ReadbackObservation> => {
		const status = await history.getSessionStatus(sessionId)
		const rows = await history.getClineMessages(sessionId)
		return {
			sessionId,
			status,
			rows,
			persistedFileMessages: await readFromDisk(sessionId),
		}
	}

	return {
		root,
		sessionsDir,
		service,
		host,
		history,
		lastActiveHistoryHostListHistoryCalls: () => listHistoryCalls,
		readFromDisk,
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

function askRows(rows: ClineMessage[], kind: string): ClineMessage[] {
	return rows.filter((row) => row.ask === kind)
}

/* ------------------------------------------------------------------ *
 * W2 — ONE BOUNDED WITNESS SUITE
 * ------------------------------------------------------------------ */

describe("ACT-CLINEMM-HAA-02-02 persisted transcript readback correspondence", () => {
	let harness: FixtureHarness

	beforeEach(() => {
		harness = createHarness()
		vi.mocked(legacyStateReader.readTaskHistory).mockClear()
	})

	afterEach(async () => {
		await harness.dispose()
	})

	it("R1: completed session with a matched call/result reads back the attributable result from disk", async () => {
		const sessionId = "haa0202-r1"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [
				taskMessage(),
				commandUse("call-alpha", "echo alpha"),
				commandResult("call-alpha", "ALPHA-OBSERVED"),
			],
		})

		const observation = await harness.observe(sessionId)

		// Persisted input identity actually on disk (real writer output).
		expect(observation.persistedFileMessages).toHaveLength(3)
		const persistedText = JSON.stringify(observation.persistedFileMessages)
		expect(persistedText).toContain('"id":"call-alpha"')
		expect(persistedText).toContain('"tool_use_id":"call-alpha"')
		expect(persistedText).toContain("ALPHA-OBSERVED")

		// Status observed through the production consumer's status source.
		expect(observation.status).toBe("completed")

		// Projection: attributable result preserved in a single say:"command" row.
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toContain("echo alpha")
		expect(commands[0].text).toContain("ALPHA-OBSERVED")
		expect(commands[0].partial).toBe(false)
		expect(commands[0].type).toBe("say")

		// Occurrence identity loss: ClineMessage carries no toolCallId field.
		expect("toolCallId" in (commands[0] as unknown as Record<string, unknown>)).toBe(false)

		// Exact observed projection: task row, command row, trailing completion ask row.
		expect(rowTexts(observation.rows)).toEqual([
			"task:fixture task prompt",
			"command:echo alpha\nOutput:\nALPHA-OBSERVED",
			"completion_result:",
		])

		// The history route never called the unused listHistory member.
		expect(harness.lastActiveHistoryHostListHistoryCalls()).toBe(0)
	})

	it("R2: same matched evidence under a non-completed status preserves the result; status is the discriminator", async () => {
		const sessionId = "haa0202-r2"
		await harness.writeSession({
			sessionId,
			status: "running",
			messages: [
				taskMessage(),
				commandUse("call-alpha", "echo alpha"),
				commandResult("call-alpha", "ALPHA-OBSERVED"),
			],
		})

		const observation = await harness.observe(sessionId)

		expect(observation.status).toBe("running")
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toContain("echo alpha")
		expect(commands[0].text).toContain("ALPHA-OBSERVED")
	})

	it("R3: non-completed session with a call and no matching result invents no result", async () => {
		const sessionId = "haa0202-r3"
		await harness.writeSession({
			sessionId,
			status: "running",
			messages: [taskMessage(), commandUse("call-delta", "echo delta")],
		})

		const observation = await harness.observe(sessionId)

		expect(observation.status).toBe("running")
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		// No fabricated output section: only the command text itself is projected.
		expect(commands[0].text).toBe("echo delta")
		expect(commands[0].text).not.toContain("Output:")
		// No error row invented either.
		expect(sayRows(observation.rows, "error")).toHaveLength(0)
		// Exact observed projection: the unmatched call flushes AFTER the trailing ask row.
		expect(rowTexts(observation.rows)).toEqual([
			"task:fixture task prompt",
			"completion_result:",
			"command:echo delta",
		])
	})

	it("R4: completed session with a call and no matching result keeps status independent of result presence", async () => {
		const sessionId = "haa0202-r4"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [taskMessage(), commandUse("call-delta", "echo delta")],
		})

		const observation = await harness.observe(sessionId)

		expect(observation.status).toBe("completed")
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).not.toContain("Output:")
		expect(sayRows(observation.rows, "error")).toHaveLength(0)
		// Exact observed projection equals R3's (status changed, result evidence unchanged).
		expect(rowTexts(observation.rows)).toEqual([
			"task:fixture task prompt",
			"completion_result:",
			"command:echo delta",
		])
	})

	it("R1/R2/R4 status independence: projection rows match when only the persisted status changes", async () => {
		const fixtures: Array<{ sessionId: string; status: HistoryStatus; messages: SdkMessage[] }> = [
			{
				sessionId: "haa0202-r1-cmp",
				status: "completed",
				messages: [
					taskMessage(),
					commandUse("call-alpha", "echo alpha"),
					commandResult("call-alpha", "ALPHA-OBSERVED"),
				],
			},
			{
				sessionId: "haa0202-r2-cmp",
				status: "running",
				messages: [
					taskMessage(),
					commandUse("call-alpha", "echo alpha"),
					commandResult("call-alpha", "ALPHA-OBSERVED"),
				],
			},
			{
				sessionId: "haa0202-r4-cmp",
				status: "completed",
				messages: [taskMessage(), commandUse("call-delta", "echo delta")],
			},
			{
				sessionId: "haa0202-r3-cmp",
				status: "running",
				messages: [taskMessage(), commandUse("call-delta", "echo delta")],
			},
		]

		for (const fixture of fixtures) {
			await harness.writeSession(fixture)
		}

		const r1 = await harness.observe("haa0202-r1-cmp")
		const r2 = await harness.observe("haa0202-r2-cmp")
		const r3 = await harness.observe("haa0202-r3-cmp")
		const r4 = await harness.observe("haa0202-r4-cmp")

		expect(r1.status).toBe("completed")
		expect(r2.status).toBe("running")
		expect(r3.status).toBe("running")
		expect(r4.status).toBe("completed")

		// Status is the ONLY difference between R1 and R2 (and between R3 and R4),
		// yet the projected rows are identical in shape and content.
		expect(rowTexts(r1.rows)).toEqual(rowTexts(r2.rows))
		expect(rowTexts(r3.rows)).toEqual(rowTexts(r4.rows))
	})

	it("R5: two distinct occurrences and one explicit error result keep correct association and count", async () => {
		const sessionId = "haa0202-r5"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [
				taskMessage(),
				commandUse("call-alpha", "echo alpha"),
				commandResult("call-alpha", "ALPHA-OBSERVED"),
				commandUse("call-beta", "echo beta"),
				commandResult("call-beta", "BETA-OBSERVED"),
				assistantToolUse("call-gamma", "read_files", { path: "gamma.txt" }),
				userToolResult("call-gamma", "GAMMA-DENIED", true),
			],
		})

		const observation = await harness.observe(sessionId)

		expect(observation.status).toBe("completed")

		// Persisted inputs: three distinct tool_use ids each linked by tool_use_id.
		const persistedText = JSON.stringify(observation.persistedFileMessages)
		expect(persistedText).toContain('"id":"call-alpha"')
		expect(persistedText).toContain('"id":"call-beta"')
		expect(persistedText).toContain('"id":"call-gamma"')
		expect(persistedText).toContain('"tool_use_id":"call-alpha"')
		expect(persistedText).toContain('"tool_use_id":"call-beta"')
		expect(persistedText).toContain('"tool_use_id":"call-gamma"')
		expect(persistedText).toContain('"is_error":true')

		// Command rows: exactly two, each containing its own command and own output.
		const commands = sayRows(observation.rows, "command")
		expect(commands).toHaveLength(2)
		const alphaRow = commands.find((row) => row.text?.includes("echo alpha"))
		const betaRow = commands.find((row) => row.text?.includes("echo beta"))
		expect(alphaRow).toBeDefined()
		expect(betaRow).toBeDefined()
		expect(alphaRow?.text).toContain("ALPHA-OBSERVED")
		expect(alphaRow?.text).not.toContain("BETA-OBSERVED")
		expect(betaRow?.text).toContain("BETA-OBSERVED")
		expect(betaRow?.text).not.toContain("ALPHA-OBSERVED")

		// Error result for the third occurrence is represented as an explicit error row.
		const errors = sayRows(observation.rows, "error")
		expect(errors).toHaveLength(1)
		expect(errors[0].text).toBe("GAMMA-DENIED")

		// Row categories in observed order: task, two commands, read tool, error, trailing ask.
		expect(observation.rows.map((row) => row.say ?? row.ask)).toEqual([
			"task",
			"command",
			"command",
			"tool",
			"error",
			"completion_result",
		])
		const toolRow = sayRows(observation.rows, "tool")[0]
		expect(toolRow.text).toContain('"tool":"readFile"')
		expect(toolRow.text).toContain('"path":"gamma.txt"')
	})

	it("bounded additional status subcase: failed/cancelled/idle/pending keep the same readback result", async () => {
		const statuses: HistoryStatus[] = ["failed", "cancelled", "idle", "pending"]
		for (const status of statuses) {
			const sessionId = `haa0202-status-${status}`
			await harness.writeSession({
				sessionId,
				status,
				messages: [
					taskMessage(),
					commandUse("call-alpha", "echo alpha"),
					commandResult("call-alpha", "ALPHA-OBSERVED"),
				],
			})
			const observation = await harness.observe(sessionId)
			expect(observation.status).toBe(status)
			const commands = sayRows(observation.rows, "command")
			expect(commands).toHaveLength(1)
			expect(commands[0].text).toContain("ALPHA-OBSERVED")
		}
	})

	it("missing record subcase: unknown session yields no transcript rows and undefined status", async () => {
		const observation = await harness.observe("haa0202-unwritten-session")
		expect(observation.status).toBeUndefined()
		expect(sayRows(observation.rows, "command")).toHaveLength(0)
		expect(sayRows(observation.rows, "tool")).toHaveLength(0)
		expect(observation.persistedFileMessages).toHaveLength(0)
		// Only the unconditional trailing ask row is projected for an empty transcript.
		expect(rowTexts(observation.rows)).toEqual(["completion_result:"])
	})

	it("storage-backed readback: deleting the persisted messages file removes the projected result", async () => {
		const sessionId = "haa0202-disk-proof"
		await harness.writeSession({
			sessionId,
			status: "completed",
			messages: [
				taskMessage(),
				commandUse("call-alpha", "echo alpha"),
				commandResult("call-alpha", "ALPHA-OBSERVED"),
			],
		})

		const before = await harness.observe(sessionId)
		expect(sayRows(before.rows, "command")).toHaveLength(1)

		const sessions = await harness.service.listSessions()
		const row = sessions.find((s) => s.sessionId === sessionId)
		if (!row?.messagesPath) {
			throw new Error("production writer did not record a messagesPath for the fixture session")
		}
		fs.rmSync(row.messagesPath, { force: true })

		const after = await harness.observe(sessionId)
		// The transcript rows come from the persisted file, not from an in-memory transcript.
		expect(sayRows(after.rows, "command")).toHaveLength(0)
		expect(sayRows(after.rows, "task")).toHaveLength(0)
		expect(rowTexts(after.rows)).toEqual(["completion_result:"])
		// Status is read from the persisted session row, which still exists.
		expect(after.status).toBe("completed")
	})
})
