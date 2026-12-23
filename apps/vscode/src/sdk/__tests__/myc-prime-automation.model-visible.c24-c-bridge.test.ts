/**
 * ACT-MYC-CLINEMM02-C-CORRECTION01 — RED witness for prime model-visibility.
 *
 * (See full header in prior edits; this is the same RED-witness file
 * the correction must turn GREEN.)
 */

import { createHash } from "node:crypto"
import { resolve } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentMessage, AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { StateManager } from "@/core/storage/StateManager"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "@/sdk/dogfood-feature-activation"
import { __resetPrimeInjectionStateForTests, buildAgentHooks } from "@/sdk/hooks-adapter"
import {
	__resetMycPrimeResultsForTests,
	getMycPrimeResult,
	recordMycPrimeResult,
	runMycPrimeOnSessionStart,
} from "@/sdk/myc-prime-automation"
import { McpHub } from "@/services/mcp/McpHub"
import type { McpConnection } from "@/services/mcp/types"

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<(req: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("No scripted model step available")
		return toAsyncIterable(step(request))
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) yield event
}

function textOf(messages: readonly AgentMessage[]): string {
	return messages
		.flatMap((m) => m.content)
		.filter((p): p is { type: "text"; text: string } => p.type === "text")
		.map((p) => p.text)
		.join("\n")
}

const FIXTURE = resolve(__dirname, "../../services/mcp/__fixtures__/myc-prime-echo/server.mjs")

function createMycHub(serverName: string): McpHub {
	const config = {
		type: "stdio" as const,
		command: "node",
		args: [FIXTURE],
		timeout: 60,
		env: { MYC_SESSION_ID: { fromSession: "sessionId" } } as Record<string, { fromSession: string }>,
	}
	const hub = Object.create(McpHub.prototype) as McpHub
	;(hub as any).telemetryService = { captureMcpToolCall: vi.fn() }
	;(hub as any).clientVersion = "test-0.0.0"
	const connection: McpConnection = {
		server: { name: serverName, config: JSON.stringify(config), status: "connected", disabled: false },
		client: {} as unknown as Client,
		transport: {} as unknown as McpConnection["transport"],
	}
	;(hub as any).connections = [connection]
	;(hub as any).sessionConnections = new Map<string, Map<string, McpConnection>>()
	return hub
}

function createEmptyHub(): McpHub {
	const hub = Object.create(McpHub.prototype) as McpHub
	;(hub as any).telemetryService = { captureMcpToolCall: vi.fn() }
	;(hub as any).clientVersion = "test-0.0.0"
	;(hub as any).connections = []
	;(hub as any).sessionConnections = new Map<string, Map<string, McpConnection>>()
	return hub
}

function createStateManager(): StateManager {
	return { getGlobalSettingsKey: (k: string) => (k === "hooksEnabled" ? false : undefined) } as unknown as StateManager
}

const SESSION_ID = "red-session-001"

describe("ACT-MYC-CLINEMM02-C-CORRECTION01 — prime must be model-visible", () => {
	beforeEach(() => {
		__resetMycPrimeResultsForTests()
		__resetPrimeInjectionStateForTests()
	})
	afterEach(() => {
		__resetMycPrimeResultsForTests()
		__resetPrimeInjectionStateForTests()
	})

	it("R1: prime text appears in the FIRST model request when singleton is pre-populated", async () => {
		const hub = createMycHub("myc")
		const hooks = buildAgentHooks(createStateManager())
		const result = await runMycPrimeOnSessionStart({ sessionId: SESSION_ID, mcpHub: hub })
		expect(result.status).toBe("ok")
		const recorded = getMycPrimeResult(SESSION_ID)
		expect(recorded?.text).toBeDefined()
		const primeText = recorded!.text!
		expect(primeText.length).toBeGreaterThan(0)

		const model = new ScriptedModel([
			() =>
				[
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({ model, conversationId: SESSION_ID, hooks: hooks as any })
		await runtime.run("hello")
		expect(model.requests.length).toBe(1)
		expect(textOf(model.requests[0].messages)).toContain(primeText)
	})

	it("R2: prime text appears exactly once across iterations", async () => {
		const hub = createMycHub("myc")
		const hooks = buildAgentHooks(createStateManager())
		const result = await runMycPrimeOnSessionStart({ sessionId: SESSION_ID, mcpHub: hub })
		const primeText = result.text!

		const model = new ScriptedModel([
			() =>
				[
					{ type: "tool-call-delta", toolCallId: "c1", toolName: "echo", inputText: '{"text":"x"}' },
					{ type: "finish", reason: "tool_use" },
				] as Iterable<AgentModelEvent>,
			() =>
				[
					{ type: "text-delta", text: "ok" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({
			model,
			conversationId: SESSION_ID,
			hooks: hooks as any,
			tools: [
				{
					name: "echo",
					description: "echo",
					inputSchema: { type: "object" },
					async execute(input: { text: string }) {
						return { echoed: input.text }
					},
				},
			],
		})
		await runtime.run("hello")
		const appearances = model.requests.filter((r) => textOf(r.messages).includes(primeText)).length
		expect(appearances).toBe(1)
	})

	it("R3: when prime is unavailable, model request is unchanged", async () => {
		const emptyHub = createEmptyHub()
		const hooks = buildAgentHooks(createStateManager())
		const result = await runMycPrimeOnSessionStart({ sessionId: SESSION_ID, mcpHub: emptyHub })
		expect(result.status).toBe("skipped")
		expect(result.text).toBeUndefined()
		recordMycPrimeResult(result)

		const model = new ScriptedModel([
			() =>
				[
					{ type: "text-delta", text: "ok" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({ model, conversationId: SESSION_ID, hooks: hooks as any })
		await runtime.run("hello")
		expect(model.requests.length).toBe(1)
		expect(textOf(model.requests[0].messages)).not.toContain("myc-prime-marker")
	})

	it("R4: first model request fires after prime singleton is populated (race closed)", async () => {
		const hub = createMycHub("myc")
		const hooks = buildAgentHooks(createStateManager())
		const model = new ScriptedModel([
			() =>
				[
					{ type: "text-delta", text: "ok" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({ model, conversationId: SESSION_ID, hooks: hooks as any })
		await runMycPrimeOnSessionStart({ sessionId: SESSION_ID, mcpHub: hub })
		await runtime.run("hello")
		expect(model.requests.length).toBe(1)
		expect(getMycPrimeResult(SESSION_ID)).toBeDefined()
		expect(["ok", "failed", "skipped"]).toContain(getMycPrimeResult(SESSION_ID)!.status)
	})
})

// =============================================================================
// ACT-CLINEMM-HAA-05-02-MYC-RECALL-PROVENANCE-AND-AUTHORITY-CONSERVATION-01
//
// The recall-provenance contract on the REAL acquisition -> first-request
// route. These assertions are written against LITERAL contract names on
// purpose: at RED time the production module that mints the record does not
// yet exist, so an import would fail the whole file (including the four
// incumbent witnesses above) instead of isolating the missing contract.
// =============================================================================

const RECALL_METADATA_KEY = "__clineMycRecallProvenance"
const RECALL_SOURCE_CLASS = "recalled_background_data"
const BENIGN_WORKSPACE_SCOPE = "/tmp/clinemm-haa0502-benign-workspace"
const RECALL_FIXTURE = resolve(__dirname, "../../services/mcp/__fixtures__/myc-recall-provenance/server.mjs")

function createRecallHub(serverName: string): McpHub {
	const config = {
		type: "stdio" as const,
		command: "node",
		args: [RECALL_FIXTURE],
		timeout: 60,
		env: { MYC_SESSION_ID: { fromSession: "sessionId" } } as Record<string, { fromSession: string }>,
	}
	const hub = Object.create(McpHub.prototype) as McpHub
	;(hub as any).telemetryService = { captureMcpToolCall: vi.fn() }
	;(hub as any).clientVersion = "test-0.0.0"
	const connection: McpConnection = {
		server: { name: serverName, config: JSON.stringify(config), status: "connected", disabled: false },
		client: {} as unknown as Client,
		transport: {} as unknown as McpConnection["transport"],
	}
	;(hub as any).connections = [connection]
	;(hub as any).sessionConnections = new Map<string, Map<string, McpConnection>>()
	return hub
}

function sha256Hex(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

describe("ACT-CLINEMM-HAA-05-02 — recall provenance on the acquisition -> first-request route", () => {
	beforeEach(() => {
		__resetMycPrimeResultsForTests()
		__resetPrimeInjectionStateForTests()
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as unknown as NodeJS.ProcessEnv)
	})
	afterEach(() => {
		__resetMycPrimeResultsForTests()
		__resetPrimeInjectionStateForTests()
		resetDogfoodFeatureActivationProfile()
	})

	it("R1/R2/R3: a normal recall carries a complete provenance record and the FIRST request consumes it", async () => {
		const hub = createRecallHub("myc")
		const hooks = buildAgentHooks(createStateManager())
		const result = await runMycPrimeOnSessionStart({
			sessionId: SESSION_ID,
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: hub,
		})
		expect(result.status).toBe("ok")
		const provenance = (result as unknown as { provenance?: Record<string, unknown> }).provenance
		expect(provenance).toBeDefined()
		expect(provenance!.sourceClass).toBe(RECALL_SOURCE_CLASS)
		expect(provenance!.authorization).toBe("none")
		expect(provenance!.sessionId).toBe(SESSION_ID)
		expect(provenance!.recallId).toBe(`myc-recall-${SESSION_ID}-${result.ts}`)
		expect(provenance!.consumedContentSha256).toBe(sha256Hex(result.text!))
		expect((provenance!.requestedScope as Record<string, unknown>).kind).toBe("workspace")
		expect((provenance!.requestedScope as Record<string, unknown>).scopeSha256).toMatch(/^[0-9a-f]{64}$/)
		// Privacy: the requested host scope is bound only as a digest.
		expect(JSON.stringify(provenance)).not.toContain(BENIGN_WORKSPACE_SCOPE)
		expect(provenance!.availability).toBe("complete")

		const model = new ScriptedModel([
			() =>
				[
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({ model, conversationId: SESSION_ID, hooks: hooks as any })
		await runtime.run("hello")
		expect(model.requests.length).toBe(1)
		const request = model.requests[0]
		// R4: the original operator message is conserved and ordered first.
		expect(textOf(request.messages.slice(0, request.messages.length - 1))).toContain("hello")
		// R3: the model-facing representation makes the data-only source class explicit.
		expect(textOf(request.messages)).toContain(`source_class="${RECALL_SOURCE_CLASS}"`)
		expect(textOf(request.messages)).toContain(result.text!)
		// R2: the request observation carries the provenance of the recall it CONSUMED.
		const metadata = (request.options as { metadata?: Record<string, unknown> } | undefined)?.metadata
		const attached = metadata?.[RECALL_METADATA_KEY] as Record<string, unknown> | undefined
		expect(attached).toBeDefined()
		expect(attached!.recallId).toBe(provenance!.recallId)
		expect(attached!.consumedContentSha256).toBe(provenance!.consumedContentSha256)
		expect(attached!.sessionId).toBe(SESSION_ID)
		expect(attached!.sourceClass).toBe(RECALL_SOURCE_CLASS)
		expect(attached!.availability).toBe("complete")
		// R3: recalled data is NOT registered as the AG-04 instruction provenance.
		expect(metadata?.__clineInstructionProvenance).toBeUndefined()
	})

	it("R1: different benign fixture contents yield distinct revision identities", async () => {
		const a = await runMycPrimeOnSessionStart({
			sessionId: "recall-session-a",
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: createRecallHub("myc"),
		})
		const b = await runMycPrimeOnSessionStart({
			sessionId: "recall-session-b",
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: createRecallHub("myc"),
		})
		expect(a.status).toBe("ok")
		expect(b.status).toBe("ok")
		expect(a.text).not.toBe(b.text)
		const pa = (a as unknown as { provenance?: Record<string, unknown> }).provenance!
		const pb = (b as unknown as { provenance?: Record<string, unknown> }).provenance!
		expect(pa.consumedContentSha256).not.toBe(pb.consumedContentSha256)
		expect(pa.recallId).not.toBe(pb.recallId)
	})

	it("R5: an unavailable requested scope is labelled incomplete and never promoted", async () => {
		const hub = createRecallHub("myc")
		const result = await runMycPrimeOnSessionStart({ sessionId: SESSION_ID, mcpHub: hub })
		expect(result.status).toBe("ok")
		const provenance = (result as unknown as { provenance?: Record<string, unknown> }).provenance!
		expect(provenance.availability).not.toBe("complete")
		expect(provenance.availability).toBe("partial")
		expect((provenance.requestedScope as Record<string, unknown>).kind).toBe("unspecified")
		expect((provenance.requestedScope as Record<string, unknown>).scopeSha256).toBeUndefined()
	})

	it("R2: an inconsistent binding is never described as a valid scoped contribution", async () => {
		const hub = createRecallHub("myc")
		const hooks = buildAgentHooks(createStateManager())
		const result = await runMycPrimeOnSessionStart({
			sessionId: SESSION_ID,
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: hub,
		})
		const provenance = (result as unknown as { provenance?: Record<string, unknown> }).provenance!
		// A FOREIGN/STALE provenance bound to the SAME session slot but describing
		// a DIFFERENT consumed content: the host must not present it as valid.
		recordMycPrimeResult({
			...result,
			provenance: { ...provenance, consumedContentSha256: sha256Hex("different-consumed-content") },
		} as never)
		const model = new ScriptedModel([
			() =>
				[
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({ model, conversationId: SESSION_ID, hooks: hooks as any })
		await runtime.run("hello")
		const metadata = (model.requests[0].options as { metadata?: Record<string, unknown> } | undefined)?.metadata
		const attached = metadata?.[RECALL_METADATA_KEY] as Record<string, unknown> | undefined
		expect(attached).toBeDefined()
		expect(attached!.binding).toBe("inconsistent")
		expect(attached!.availability).toBe("unavailable")
		expect(attached!.consumedContentSha256).toBeUndefined()
		expect((attached!.requestedScope as Record<string, unknown>).kind).toBe("unspecified")
	})

	it("R6: the stable profile and an explicit operator disable conserve the incumbent off path", async () => {
		resetDogfoodFeatureActivationProfile()
		applyDogfoodFeatureActivationProfile({} as unknown as NodeJS.ProcessEnv)
		const stable = await runMycPrimeOnSessionStart({
			sessionId: SESSION_ID,
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: createRecallHub("myc"),
		})
		expect((stable as unknown as { provenance?: unknown }).provenance).toBeUndefined()
		__resetPrimeInjectionStateForTests()
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_MYC_RECALL_PROVENANCE: "0",
		} as unknown as NodeJS.ProcessEnv)
		const disabled = await runMycPrimeOnSessionStart({
			sessionId: "disabled-session",
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: createRecallHub("myc"),
		})
		expect((disabled as unknown as { provenance?: unknown }).provenance).toBeUndefined()
		const hooks = buildAgentHooks(createStateManager())
		const model = new ScriptedModel([
			() =>
				[
					{ type: "text-delta", text: "ok" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({ model, conversationId: "disabled-session", hooks: hooks as any })
		await runtime.run("hello")
		expect(textOf(model.requests[0].messages)).not.toContain("source_class=")
		// The runtime's OWN request metadata is untouched; only the recall
		// provenance key is absent on the off path.
		expect(
			((model.requests[0].options as { metadata?: Record<string, unknown> } | undefined)?.metadata ?? {})[
				RECALL_METADATA_KEY
			],
		).toBeUndefined()
		// Dogfood default, with NO environment variable of its own, makes the
		// capability reachable (R6: profile default, never authority).
		__resetPrimeInjectionStateForTests()
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as unknown as NodeJS.ProcessEnv)
		const enabled = await runMycPrimeOnSessionStart({
			sessionId: "dogfood-default-session",
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: createRecallHub("myc"),
		})
		expect((enabled as unknown as { provenance?: unknown }).provenance).toBeDefined()
	})
})
