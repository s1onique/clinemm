/**
 * ACT-CLINEMM-HAA-02-05-C1 — PRESENTATION TRANSPORT (P1-T, host publication +
 * wire boundary).
 *
 * WHAT IS REAL (selected production seam, no replacement of a decisive boundary)
 * -----------------------------------------------------------------------------
 *   FileSessionService(isolatedDir)        production storage WRITER
 *   LocalRuntimeHost({ distinctId, sessionService })
 *                                          production storage-backed READER
 *   SdkTaskHistory.getClineMessages        production history consumer
 *   sdkMessagesToClineMessages             production projection (T0)
 *   subscribeToState / sendStateUpdate     production host publication (T1/T2):
 *                                          the REAL `JSON.stringify(state)` into
 *                                          the gRPC `State.stateJson` frame
 *   State.encode / State.decode            production wire codec (T2)
 *
 * WHAT IS SUBSTITUTED (peripheral, inert, confers no authority)
 * -------------------------------------------------------------
 *   - ../legacy-state-reader : no legacy (pre-SDK) task in this disposable fixture.
 *   - @/shared/services/Logger, @/services/telemetry : log/telemetry sinks silenced.
 *   - the controller object handed to `subscribeToState` supplies ONLY the
 *     already-projected ExtensionState (no live task, no live turn).
 *
 * NOT EXERCISED / OUT OF SCOPE
 * ----------------------------
 *   - No live extension host, no VS Code webview panel, no live turn/effect.
 *   - The webview ingress + renderer half consumes the EXACT wire bytes this
 *     test records (env `HAA0205C1_TRANSPORT_ARTIFACT_PATH`) in
 *     apps/vscode/webview-ui/src/components/chat/__tests__/
 *     act-clinemm-haa-02-05-c1.transport-ingress.test.tsx.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM with SYNTHETIC_REAL persisted data.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { FileSessionService as FileSessionServiceType, LocalRuntimeHost as LocalRuntimeHostType } from "@cline/core"
import { FileSessionService, LocalRuntimeHost } from "@cline/core"
import type { MessageWithMetadata as SdkMessage } from "@cline/llms"
import type { ClineMessage, ExtensionState } from "@shared/ExtensionMessage"
import { State } from "@shared/proto/cline/state"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: vi.fn() },
}))

vi.mock("../legacy-state-reader", () => ({
	readTaskHistory: vi.fn(() => []),
	readUiMessages: vi.fn(() => []),
	readApiConversationHistory: vi.fn(() => []),
	deleteLegacyTask: vi.fn(() => false),
	taskDirPath: vi.fn((taskId: string, dataDir?: string) => `${dataDir ?? "default"}/tasks/${taskId}`),
}))

const { SdkTaskHistory } = await import("../sdk-task-history")
const { subscribeToState, sendStateUpdate } = await import("@/core/controller/state/subscribeToState")

const PROMPT = "c1 transport fixture prompt"

function taskMessage(text = PROMPT): SdkMessage {
	return { role: "user", content: `<user_input mode="act">${text}</user_input>` } as unknown as SdkMessage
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

interface FixtureHarness {
	root: string
	writeSession: (spec: { sessionId: string; messages: SdkMessage[] }) => Promise<void>
	rows: (sessionId: string) => Promise<ClineMessage[]>
	dispose: () => Promise<void>
}

function createHarness(): FixtureHarness {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "cline-haa0205c1-transport-"))
	const sessionsDir = path.join(root, "sessions")
	fs.mkdirSync(sessionsDir, { recursive: true })

	const service: FileSessionServiceType = new FileSessionService(sessionsDir)
	const host: LocalRuntimeHostType = new LocalRuntimeHost({
		distinctId: "haa0205c1-transport-witness",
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

	return {
		root,
		writeSession: async ({ sessionId, messages }) => {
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
				status: "completed",
			})
			await service.persistSessionMessages(sessionId, messages as never)
		},
		rows: (sessionId: string) => history.getClineMessages(sessionId),
		dispose: async () => {
			await history.dispose().catch(() => undefined)
			await host.dispose().catch(() => undefined)
			fs.rmSync(root, { recursive: true, force: true })
		},
	}
}

/** One published host state frame as the webview receives it. */
interface PublishedFrame {
	/** The exact `State.stateJson` string carried on the wire. */
	stateJson: string
	/** The bytes of the encoded `State` proto message that carried it. */
	wireBase64: string
	/** The decoded-and-parsed state the webview sees after ingress. */
	ingested: ExtensionState
}

/**
 * Publish the projected rows through the REAL host publication seam and the
 * REAL wire codec:
 *
 *   subscribeToState(controller, ...)        host subscription registration
 *     -> sendStateUpdate(state)              real JSON.stringify(state)
 *     -> responseStream({ stateJson })       real frame shape
 *     -> State.encode(...).finish()          real proto codec
 *     -> State.decode(...)                   real proto codec
 *     -> JSON.parse(decoded.stateJson)       the webview's own ingress expression
 */
async function publish(rows: ClineMessage[]): Promise<PublishedFrame> {
	const state = { clineMessages: rows } as unknown as ExtensionState
	let frame: { stateJson?: string } | undefined
	const responseStream = async (response: { stateJson?: string }) => {
		frame = response
	}
	await subscribeToState({ getStateToPostToWebview: async () => state } as never, {} as never, responseStream as never)
	// The initial state sent by the subscription is the first frame; a subsequent
	// push exercises the update publication path too.
	if (!frame?.stateJson) throw new Error("subscribeToState did not publish the initial state frame")
	await sendStateUpdate(state)
	if (!frame?.stateJson) throw new Error("sendStateUpdate did not publish a state frame")

	const stateJson = frame.stateJson
	const encoded = State.encode({ stateJson }).finish()
	const decoded = State.decode(encoded)
	const ingested = JSON.parse(decoded.stateJson) as ExtensionState
	return { stateJson, wireBase64: Buffer.from(encoded).toString("base64"), ingested }
}

function resultNotRecorded(row: ClineMessage): boolean {
	return (row as unknown as { resultNotRecorded?: unknown }).resultNotRecorded === true
}

const REPO_ROOT = path.resolve(__dirname, "../../../../..")

function gitHead(): string {
	return execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim()
}

describe("ACT-CLINEMM-HAA-02-05-C1 presentation transport (host publication + wire)", () => {
	let harness: FixtureHarness

	beforeEach(() => {
		harness = createHarness()
	})

	afterEach(async () => {
		await harness.dispose()
	})

	it("X1: unmatched persisted occurrence carries the marker through host publication, the wire codec and ingress on the same row", async () => {
		const sessionId = "haa0205c1-x1"
		await harness.writeSession({ sessionId, messages: [taskMessage(), commandUse("call-x1", "echo x1")] })

		const projected = await harness.rows(sessionId)
		const projectedCommand = projected.find((row) => row.say === "command")
		expect(projectedCommand).toBeDefined()
		expect(resultNotRecorded(projectedCommand as ClineMessage)).toBe(true)

		const frame = await publish(projected)
		const commands = (frame.ingested.clineMessages ?? []).filter((row) => row.say === "command")
		expect(commands).toHaveLength(1)
		// Same row (same ts identity), still the same command text, marker survived.
		expect(commands[0].ts).toBe(projectedCommand?.ts)
		expect(commands[0].text).toBe("echo x1")
		expect(resultNotRecorded(commands[0])).toBe(true)
	})

	it("X2: an ordinary matched result does not gain the marker through transport", async () => {
		const sessionId = "haa0205c1-x2"
		await harness.writeSession({
			sessionId,
			messages: [taskMessage(), commandUse("call-x2", "echo x2"), commandResult("call-x2", "X2-OBSERVED")],
		})

		const projected = await harness.rows(sessionId)
		const frame = await publish(projected)
		const commands = (frame.ingested.clineMessages ?? []).filter((row) => row.say === "command")
		expect(commands).toHaveLength(1)
		expect(commands[0].text).toBe("echo x2\nOutput:\nX2-OBSERVED")
		expect(commands[0].commandCompleted).toBe(true)
		expect(resultNotRecorded(commands[0])).toBe(false)
	})

	it("X3: a row without the optional field stays unclassified across transport (absent, not a known result)", async () => {
		const sessionId = "haa0205c1-x3"
		await harness.writeSession({
			sessionId,
			messages: [taskMessage(), commandUse("call-x3", "echo x3"), commandResult("call-x3", "X3-OBSERVED")],
		})

		const projected = await harness.rows(sessionId)
		const frame = await publish(projected)
		const commands = (frame.ingested.clineMessages ?? []).filter((row) => row.say === "command")
		expect(commands).toHaveLength(1)
		// ABSENT means "not classified as missing", never "known to have a result".
		expect(Object.hasOwn(commands[0], "resultNotRecorded")).toBe(false)
		expect(resultNotRecorded(commands[0])).toBe(false)
		// Incumbent presentation inputs are conserved.
		expect(commands[0].partial).toBe(false)
		expect(commands[0].say).toBe("command")
	})

	it("X4: row content, order, status inputs and row shape are conserved by the transport", async () => {
		const sessionId = "haa0205c1-x4"
		await harness.writeSession({
			sessionId,
			messages: [
				taskMessage(),
				commandUse("call-x4-a", "echo x4a"),
				commandResult("call-x4-a", "X4-A-OBSERVED"),
				commandUse("call-x4-b", "echo x4b"),
			],
		})

		const projected = await harness.rows(sessionId)
		const frame = await publish(projected)
		const row = frame.ingested.clineMessages ?? []

		// Same number of rows, same order, same kinds and texts.
		expect(row.map((r) => `${r.type}:${r.say ?? r.ask ?? ""}`)).toEqual(
			projected.map((r) => `${r.type}:${r.say ?? r.ask ?? ""}`),
		)
		expect(row.map((r) => r.text ?? "")).toEqual(projected.map((r) => r.text ?? ""))
		expect(row.map((r) => r.ts)).toEqual(projected.map((r) => r.ts))

		// The ONLY difference on the annotated row is the presentation marker.
		const annotated = row.filter((r) => resultNotRecorded(r))
		expect(annotated).toHaveLength(1)
		expect(annotated[0].text).toBe("echo x4b")
		const projectedRow = projected.find((r) => r.ts === annotated[0].ts) as ClineMessage
		expect(Object.keys(annotated[0]).sort()).toEqual(Object.keys(projectedRow).sort())

		// No new control/authority field is carried by the transport.
		for (const r of row) {
			const keys = Object.keys(r)
			for (const forbidden of ["retry", "replay", "resume", "recover", "approval", "effectVerdict"]) {
				expect(keys).not.toContain(forbidden)
			}
		}

		// The ask:"completion_result" row is unchanged and carries no marker.
		const completionAsks = row.filter((r) => r.type === "ask" && r.ask === "completion_result")
		expect(completionAsks).toHaveLength(1)
		expect(resultNotRecorded(completionAsks[0])).toBe(false)
	})

	it("X4b: the annotation is not a public protocol/API field (internal presentation shape only)", () => {
		const proto = fs.readFileSync(path.join(REPO_ROOT, "apps/vscode/proto/cline/ui.proto"), "utf8")
		const start = proto.indexOf("message ClineMessage")
		const protoMessage = proto.slice(start, start + 4000)
		expect(start).toBeGreaterThan(-1)
		expect(protoMessage).not.toContain("result_not_recorded")
		expect(protoMessage).not.toContain("resultNotRecorded")
		const stateProto = fs.readFileSync(path.join(REPO_ROOT, "apps/vscode/proto/cline/state.proto"), "utf8")
		expect(stateProto).not.toContain("resultNotRecorded")
		const converter = fs.readFileSync(
			path.join(REPO_ROOT, "apps/vscode/src/shared/proto-conversions/cline-message.ts"),
			"utf8",
		)
		expect(converter).not.toContain("resultNotRecorded")
		// The marker rides inside the opaque JSON state payload (a plain string
		// field of the transport frame), not as a named wire field of its own.
		const encoded = State.encode({ stateJson: '{"clineMessages":[{"resultNotRecorded":true}]}' }).finish()
		expect(State.decode(encoded).stateJson).toBe('{"clineMessages":[{"resultNotRecorded":true}]}')
	})

	it("records the exact wire artifact for the webview ingress half", async () => {
		const sessionId = "haa0205c1-artifact"
		await harness.writeSession({
			sessionId,
			messages: [
				taskMessage(),
				commandUse("call-artifact", "echo artifact"),
				commandResult("call-artifact", "ARTIFACT-OBSERVED"),
				commandUse("call-artifact-missing", "echo artifact-missing"),
			],
		})

		const projected = await harness.rows(sessionId)
		const frame = await publish(projected)

		const out = process.env.HAA0205C1_TRANSPORT_ARTIFACT_PATH
		if (out) {
			fs.writeFileSync(
				out,
				JSON.stringify({ stateJson: frame.stateJson, wireBase64: frame.wireBase64, sourceHead: gitHead() }, null, 2),
			)
		}

		// Both annotations and their exact attribution are present in the bytes.
		const rows = (frame.ingested.clineMessages ?? []).filter((r) => r.say === "command")
		expect(rows.map((r) => r.text)).toEqual(["echo artifact\nOutput:\nARTIFACT-OBSERVED", "echo artifact-missing"])
		expect(rows.map((r) => resultNotRecorded(r))).toEqual([false, true])
	})
})
