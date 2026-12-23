/**
 * ACT-CLINEMM-HAA-05-04-01-RECALL-FINAL-REQUEST-PROVENANCE-CONSERVATION-01
 *
 * THE REAL-ROUTE WITNESS: HAA-05-02 recall provenance observed at the FINAL
 * request after context preparation and hook composition.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. Benign local fixtures only (the existing
 * `myc-recall-provenance` stdio fixture + a deterministic ScriptedModel
 * double). No network, no live memory backend, no live model/provider, no
 * credentials.
 *
 * REAL SEAMS DRIVEN:
 *   - `runMycPrimeOnSessionStart` (acquisition + typed provenance record);
 *   - `buildAgentHooks` / `runPrimeBeforeModel` (the first `beforeModel`
 *     contribution and its metadata attachment);
 *   - the shipped SDK `AgentRuntime` (preparation identity minting,
 *     compaction pass, hook composition, final request construction);
 *   - the REAL sanitized provider-request capture writer
 *     (`recordProviderRequestCapture`) and the real observation
 *     (`observeRecallProvenanceAtFinalRequest`).
 */
import { createHash } from "node:crypto"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { observeRecallProvenanceAtFinalRequest, recordProviderRequestCapture } from "@cline/llms"
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeHooks,
	GatewayStreamRequest,
} from "@cline/shared"
import {
	MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY,
	MYC_RECALL_AUTHORIZATION,
	MYC_RECALL_PROVENANCE_METADATA_KEY,
	MYC_RECALL_SOURCE_CLASS,
} from "@cline/shared"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { StateManager } from "@/core/storage/StateManager"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "@/sdk/dogfood-feature-activation"
import { __resetPrimeInjectionStateForTests, buildAgentHooks } from "@/sdk/hooks-adapter"
import { __resetMycPrimeResultsForTests, runMycPrimeOnSessionStart } from "@/sdk/myc-prime-automation"
import { McpHub } from "@/services/mcp/McpHub"
import type { McpConnection } from "@/services/mcp/types"

const SESSION_ID = "haa0504f-session-001"
const BENIGN_WORKSPACE_SCOPE = "/tmp/clinemm-haa0504-benign-workspace"
const RECALL_FIXTURE = resolve(__dirname, "../../services/mcp/__fixtures__/myc-recall-provenance/server.mjs")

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

function createStateManager(): StateManager {
	return {
		getGlobalSettingsKey: (k: string) => (k === "hooksEnabled" ? false : undefined),
	} as unknown as StateManager
}

function sha256Hex(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

/**
 * The bounded adapter-shaped message projection of the ACTUAL final request
 * messages. Text parts are preserved verbatim; the real capture writer and
 * the real observation run on the result.
 */
function adapterShapedProjection(messages: readonly AgentMessage[]): unknown {
	return {
		messages: messages.map((message) => ({
			role: message.role,
			content: message.content
				.filter((part): part is { type: "text"; text: string } => part.type === "text")
				.map((part) => ({ type: "text", text: part.text })),
		})),
	}
}

function readCaptureRecords(dir: string): Array<Record<string, unknown>> {
	return readdirSync(dir)
		.filter((file) => file.endsWith(".provider-request.json"))
		.sort()
		.map((file) => JSON.parse(readFileSync(join(dir, file), "utf8")) as Record<string, unknown>)
}

/** A real GatewayStreamRequest carrying the ACTUAL final request metadata. */
function gatewayRequestOf(request: AgentModelRequest): GatewayStreamRequest {
	const options = request.options as { metadata?: Record<string, unknown> } | undefined
	return {
		providerId: "test-provider",
		modelId: "test-model",
		messages: request.messages,
		...(options?.metadata ? { metadata: options.metadata } : {}),
	} as unknown as GatewayStreamRequest
}

describe("HAA-05-04 — recall provenance at the observed final request", () => {
	const savedMode = process.env.CLINE_CAPTURE_PROVIDER_REQUEST
	const savedDir = process.env.CLINE_CAPTURE_DIR
	let captureDirs: string[] = []

	beforeEach(() => {
		__resetMycPrimeResultsForTests()
		__resetPrimeInjectionStateForTests()
		delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST
		delete process.env.CLINE_CAPTURE_DIR
		captureDirs = []
	})

	afterEach(() => {
		__resetMycPrimeResultsForTests()
		__resetPrimeInjectionStateForTests()
		resetDogfoodFeatureActivationProfile()
		if (savedMode === undefined) delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST
		else process.env.CLINE_CAPTURE_PROVIDER_REQUEST = savedMode
		if (savedDir === undefined) delete process.env.CLINE_CAPTURE_DIR
		else process.env.CLINE_CAPTURE_DIR = savedDir
		for (const dir of captureDirs) rmSync(dir, { recursive: true, force: true })
		captureDirs = []
	})

	function armCapture(dirName: string): string {
		const dir = mkdtempSync(join(tmpdir(), dirName))
		captureDirs.push(dir)
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary"
		process.env.CLINE_CAPTURE_DIR = dir
		return dir
	}

	it("F1: the recall is present in the ACTUALLY observed final request with verified revision and incumbent preparation identity", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as unknown as NodeJS.ProcessEnv)
		const hub = createRecallHub("myc")
		const result = await runMycPrimeOnSessionStart({
			sessionId: SESSION_ID,
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: hub,
		})
		expect(result.status).toBe("ok")
		const provenance = (result as unknown as { provenance?: Record<string, unknown> }).provenance!
		expect(provenance).toBeDefined()
		expect(provenance.availability).toBe("complete")
		expect(provenance.consumedContentSha256).toBe(sha256Hex(result.text!))

		const baseHooks = buildAgentHooks(createStateManager())
		const preparationIds: Array<string | undefined> = []
		const hooks = {
			...baseHooks,
			beforeModel: async (ctx: Parameters<NonNullable<AgentRuntimeHooks["beforeModel"]>>[0]) => {
				preparationIds.push((ctx as { preparationRequestId?: string }).preparationRequestId)
				return baseHooks.beforeModel?.(ctx)
			},
		} as AgentRuntimeHooks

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
			sessionId: SESSION_ID,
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
		expect(model.requests.length).toBe(2)

		// --- The ACTUALLY observed final request #1 (after preparation + hooks).
		const first = model.requests[0]!
		const firstText = textOf(first.messages)
		expect(firstText).toContain("hello")
		expect(firstText).toContain(result.text!)
		expect(firstText).toContain(`source_class="${MYC_RECALL_SOURCE_CLASS}"`)
		expect(firstText).toContain(`authorization="${MYC_RECALL_AUTHORIZATION}"`)
		const firstMetadata = (first.options as { metadata?: Record<string, unknown> } | undefined)?.metadata
		const attached = firstMetadata?.[MYC_RECALL_PROVENANCE_METADATA_KEY] as Record<string, unknown> | undefined
		expect(attached).toBeDefined()
		expect(attached!.recallId).toBe(provenance.recallId)
		expect(attached!.consumedContentSha256).toBe(provenance.consumedContentSha256)
		expect(attached!.sessionId).toBe(SESSION_ID)
		expect(attached!.availability).toBe("complete")
		const preparationId = firstMetadata?.[MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY]
		expect(typeof preparationId).toBe("string")
		expect(preparationId).toBe(preparationIds[0])

		// --- The REAL sanitized capture + observation at the final request.
		const dir = armCapture("haa0504-f1-")
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: gatewayRequestOf(first),
			payload: adapterShapedProjection(first.messages),
		})
		const [captured] = readCaptureRecords(dir)
		const recall = (captured ?? {}).recallProvenance as Record<string, unknown> | undefined
		expect(recall).toBeDefined()
		expect(recall!.presence).toBe("observed")
		expect(recall!.revisionVerified).toBe(true)
		expect(recall!.availability).toBe("complete")
		expect(recall!.observationStage).toBe("ai_sdk_prompt")
		expect(recall!.preparationRequestId).toBe(preparationId)
		expect(recall!.recallId).toBe(provenance.recallId)
		expect(recall!.consumedContentSha256).toBe(provenance.consumedContentSha256)
		expect(recall!.sourceClass).toBe(MYC_RECALL_SOURCE_CLASS)
		expect(recall!.authorization).toBe(MYC_RECALL_AUTHORIZATION)
		// Privacy: the observation never exports the raw recall text or a path.
		expect(JSON.stringify(recall)).not.toContain(result.text!)
		expect(JSON.stringify(recall)).not.toContain(BENIGN_WORKSPACE_SCOPE)

		// --- F2: the LATER request of the same run lacks the request-local
		// contribution AND its metadata; nothing is invented.
		const second = model.requests[1]!
		const secondMetadata = (second.options as { metadata?: Record<string, unknown> } | undefined)?.metadata
		expect(secondMetadata?.[MYC_RECALL_PROVENANCE_METADATA_KEY]).toBeUndefined()
		expect(textOf(second.messages)).not.toContain(result.text!)
		const dir2 = armCapture("haa0504-f2-")
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: gatewayRequestOf(second),
			payload: adapterShapedProjection(second.messages),
		})
		const [capturedSecond] = readCaptureRecords(dir2)
		expect("recallProvenance" in (capturedSecond ?? {})).toBe(false)
		// Retained metadata on a representation WITHOUT the contribution is
		// never reported as consumed recall (no complete claim).
		expect(
			observeRecallProvenanceAtFinalRequest({
				request: gatewayRequestOf(first),
				stage: "ai_sdk_prompt",
				payload: adapterShapedProjection(second.messages),
			}),
		).toMatchObject({ presence: "absent", availability: "unavailable", revisionVerified: false })
	})

	it("F3: the feature-OFF path (stable profile and explicit operator disable) conserves the incumbent envelope, requests and capture record", async () => {
		// Stable profile: the incumbent off path.
		resetDogfoodFeatureActivationProfile()
		applyDogfoodFeatureActivationProfile({} as unknown as NodeJS.ProcessEnv)
		const stable = await runMycPrimeOnSessionStart({
			sessionId: SESSION_ID,
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: createRecallHub("myc"),
		})
		expect((stable as unknown as { provenance?: unknown }).provenance).toBeUndefined()
		__resetPrimeInjectionStateForTests()
		const hooks = buildAgentHooks(createStateManager())
		const model = new ScriptedModel([
			() =>
				[
					{ type: "text-delta", text: "ok" },
					{ type: "finish", reason: "stop" },
				] as Iterable<AgentModelEvent>,
		])
		const runtime = new AgentRuntime({
			model,
			conversationId: SESSION_ID,
			sessionId: SESSION_ID,
			hooks: hooks as any,
		})
		await runtime.run("hello")
		expect(model.requests.length).toBe(1)
		const first = model.requests[0]!
		const firstText = textOf(first.messages)
		expect(firstText).toContain("hello")
		expect(firstText).not.toContain("source_class=")
		const firstMetadata = (first.options as { metadata?: Record<string, unknown> } | undefined)?.metadata
		expect(firstMetadata?.[MYC_RECALL_PROVENANCE_METADATA_KEY]).toBeUndefined()
		const dir = armCapture("haa0504-f3-")
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: gatewayRequestOf(first),
			payload: adapterShapedProjection(first.messages),
		})
		const [captured] = readCaptureRecords(dir)
		expect("recallProvenance" in (captured ?? {})).toBe(false)
		expect((captured ?? {}).instructionProvenance).toBeDefined()
		expect((captured ?? {}).summary).toBeDefined()

		// Dogfood profile with an EXPLICIT operator disable: the override wins.
		__resetPrimeInjectionStateForTests()
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_MYC_RECALL_PROVENANCE: "0",
		} as unknown as NodeJS.ProcessEnv)
		const disabled = await runMycPrimeOnSessionStart({
			sessionId: "haa0504f-disabled-session",
			cwd: BENIGN_WORKSPACE_SCOPE,
			mcpHub: createRecallHub("myc"),
		})
		expect((disabled as unknown as { provenance?: unknown }).provenance).toBeUndefined()
	})
})
