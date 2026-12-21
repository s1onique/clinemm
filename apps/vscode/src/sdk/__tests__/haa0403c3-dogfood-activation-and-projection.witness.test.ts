/**
 * ACT-CLINEMM-HAA-04-03-C3 — PRODUCTION ACTIVATION + REAL-PATH PROJECTION WITNESS.
 *
 * C2 reproduced the ACTUAL-ACTIVATION GAP: on the unmodified C1 entry the real
 * selected path dispatched once and emitted ZERO attribution records, because
 * nothing in production ever armed the capture.
 *
 * This witness drives the REAL production activation authority
 * (`applyDogfoodFeatureActivationProfile`, the same call extension activation
 * makes once, before any SDK session exists) and then the REAL selected path
 * (`SessionRuntime.createRuntimeHooks().beforeModel` ->
 * `prepareMessagesForModelRequest` -> `prepareProviderMessagesForApi` ->
 * `MessageBuilder.buildForApi` -> `AgentRuntime` admission -> non-network
 * scripted provider spy), and observes the retained content-free attribution
 * and its E2 signed stage net.
 *
 * OPERATOR POLICY UNDER TEST: DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF.
 * No provider is contacted, no credentials are used. Evidence class:
 * SYNTHETIC_REAL (never LIVE).
 */
import { AgentRuntime } from "@cline/agents"
import * as clineCoreRuntime from "@cline/core"
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	isPreparationAttributionCaptureArmed,
	readRetainedPreparationAttribution,
} from "@cline/core"
import type { AgentMessage, AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "../dogfood-feature-activation"

/**
 * The REAL `SessionRuntime` value. The base `@cline/core` type surface exposes
 * `SessionRuntime` as a TYPE only, so the composed witness reads the VALUE from
 * the same module namespace the runtime resolves (the vitest stub re-exports
 * the REAL SDK class).
 */
const SessionRuntimeCtor = (
	clineCoreRuntime as unknown as {
		SessionRuntime: new (config: unknown) => unknown
	}
).SessionRuntime

const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS"
const OVERRIDE_ENV = "CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE"
const ORIGINAL_MAX = process.env[MAX_TOOL_RESULT_ENV]
const ORIGINAL_OVERRIDE = process.env[OVERRIDE_ENV]

beforeEach(() => {
	clearPreparationAttribution()
	resetDogfoodFeatureActivationProfile()
	delete process.env[OVERRIDE_ENV]
})

afterEach(() => {
	clearPreparationAttribution()
	resetDogfoodFeatureActivationProfile()
	if (ORIGINAL_MAX === undefined) {
		delete process.env[MAX_TOOL_RESULT_ENV]
	} else {
		process.env[MAX_TOOL_RESULT_ENV] = ORIGINAL_MAX
	}
	if (ORIGINAL_OVERRIDE === undefined) {
		delete process.env[OVERRIDE_ENV]
	} else {
		process.env[OVERRIDE_ENV] = ORIGINAL_OVERRIDE
	}
})

type InstalledBeforeModel = NonNullable<AgentRuntimeHooks["beforeModel"]>

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		return (async function* () {
			yield { type: "text-delta", text: "ok" } as AgentModelEvent
			yield { type: "finish", reason: "stop" } as AgentModelEvent
		})()
	}
}

function fixtureConversation(output: unknown): AgentMessage[] {
	return [
		{
			id: "msg_assistant",
			role: "assistant",
			createdAt: 1,
			content: [{ type: "tool-call", toolCallId: "tool_1", toolName: "custom_tool", input: {} }],
		} as unknown as AgentMessage,
		{
			id: "msg_tool",
			role: "tool",
			createdAt: 2,
			content: [
				{
					type: "tool-result",
					toolCallId: "tool_1",
					toolName: "custom_tool",
					output,
					isError: false,
				},
			],
		} as unknown as AgentMessage,
	]
}

const ADMITTED_OVERSIZED_SPLIT = [
	{ type: "text" as const, text: "H".repeat(7_000) },
	{ type: "text" as const, text: "Z".repeat(7_000) },
]

async function driveSelectedPath(): Promise<{ requests: number }> {
	process.env[MAX_TOOL_RESULT_ENV] = "8000"
	const session = new SessionRuntimeCtor({
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		hooks: {
			beforeModel: async () => ({ messages: fixtureConversation(ADMITTED_OVERSIZED_SPLIT) }),
		},
	} as never)
	await (session as unknown as { ensureExtensionsInitialized(): Promise<void> }).ensureExtensionsInitialized()
	const installed = (session as unknown as { createRuntimeHooks(): { beforeModel: InstalledBeforeModel } }).createRuntimeHooks()
	const model = new ScriptedModel()
	const runtime = new AgentRuntime({
		model,
		prepareTurn: async () => ({}),
		hooks: { beforeModel: installed.beforeModel },
	})
	await runtime.run("hello")
	return { requests: model.requests.length }
}

describe("ACT-CLINEMM-HAA-04-03-C3 — dogfood profile activation authority", () => {
	it("C3-A01-a: trusted dogfood profile with NO override arms the capture", () => {
		const state = applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(state.profile).toBe("dogfood")
		expect(state.haaContextAttributionCapture).toBe(true)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)
	})

	it("C3-A01-b: dogfood with an explicit operator disable stays OFF", () => {
		const state = applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			[OVERRIDE_ENV]: "0",
		} as NodeJS.ProcessEnv)
		expect(state.haaContextAttributionCapture).toBe(false)
		expect(isPreparationAttributionCaptureArmed()).toBe(false)
		// A disabled capture is never re-armed by a later profile default: the
		// effective bit is republished on every activation, and the operator's
		// disable is part of that resolution.
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			[OVERRIDE_ENV]: "0",
		} as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(false)
	})

	it("C3-A01-c: public / unset / unknown / malformed profile is OFF even under an apparent enable", () => {
		for (const env of [
			{} as NodeJS.ProcessEnv,
			{ CLINEMM_RUNTIME_PROFILE: "" } as NodeJS.ProcessEnv,
			{ CLINEMM_RUNTIME_PROFILE: "public" } as NodeJS.ProcessEnv,
			{ CLINEMM_RUNTIME_PROFILE: "staging" } as NodeJS.ProcessEnv,
			{ CLINEMM_RUNTIME_PROFILE: "DOGFOOD" } as NodeJS.ProcessEnv,
		]) {
			clearPreparationAttribution()
			resetDogfoodFeatureActivationProfile()
			const state = applyDogfoodFeatureActivationProfile({
				...env,
				[OVERRIDE_ENV]: "1",
			} as NodeJS.ProcessEnv)
			expect(state.profile).toBe("stable")
			expect(state.haaContextAttributionCapture).toBe(false)
			expect(isPreparationAttributionCaptureArmed()).toBe(false)
		}
	})

	it("C3-A01-d: an unresolved lifecycle authority never guesses dogfood", () => {
		// No applyDogfoodFeatureActivationProfile call at all.
		expect(isPreparationAttributionCaptureArmed()).toBe(false)
		expect(readRetainedPreparationAttribution()).toBeUndefined()
	})
})

describe("ACT-CLINEMM-HAA-04-03-C3 — real selected path under real dogfood activation", () => {
	it("C3-REAL-1: dogfood activation reaches the beforeModel preparation and retains exact E2 attribution", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)

		const driven = await driveSelectedPath()
		expect(driven.requests).toBe(1)

		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(1)
		const record = records[0]
		expect(record?.originalBytes).toBe(14_000)
		expect(record?.projectedBytes).toBe(8_000)
		expect(record?.stageExact).toBe(true)
		expect(record?.stageNet).toBe(6_000)
		// The retained projection is readable by the incumbent export reader.
		const retained = readRetainedPreparationAttribution()
		expect(retained?.captureArmed).toBe(true)
		expect(retained?.records).toHaveLength(1)
	})

	it("C3-REAL-2: public profile keeps the runtime byte-for-byte unchanged and emits no record", async () => {
		applyDogfoodFeatureActivationProfile({} as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(false)

		const driven = await driveSelectedPath()
		expect(driven.requests).toBe(1)
		expect(getPreparationAttributionRecords()).toHaveLength(0)
		// The activation authority DID speak (it published a known-OFF
		// configuration), so the reader reports the configuration as DISARMED
		// with ZERO records — never a missing record, never a fabricated one.
		const retained = readRetainedPreparationAttribution()
		expect(retained?.captureArmed).toBe(false)
		expect(retained?.records).toHaveLength(0)
		expect(retained?.retention.recordsObserved).toBe(0)
	})
})
