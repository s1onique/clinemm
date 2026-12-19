/**
 * ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 (W1/W2/W3/W4).
 *
 * DISCRIMINATOR: at the boundary the ORDINARY fresh task actually uses, does the
 * EFFECTIVE production hook bag deliver the mandatory `[TWL ACTIVE OBJECTIVE]`
 * instruction for the item that owns the quantum?
 *
 * Frozen live evidence (LIVE_SESSION `1796080848682_2jbcm`, RUN_ID `run_GHyaweae`,
 * MODEL `qwen3.8-flash-next-q2_0`): 74 correlated AI SDK prompt summaries, of
 * which 18 final user messages are the SAME 355-byte incumbent operator
 * checkpoint (recurring every four iterations), maximum final user message 363
 * bytes, and NO final user message large enough to carry the active-objective
 * instruction - which still recurs across the compaction boundary between
 * iterations 39 and 40.
 *
 * THE BOUNDARY THIS SUITE HOLDS:
 *
 *   SdkTaskStartCoordinator.initTask
 *     -> REAL SdkSessionConfigBuilder.build      <-- ordinary fresh-task seam
 *       -> REAL buildSessionConfig               <-- composes the TWL hook
 *         -> REAL buildAgentHooks                <-- the INCUMBENT hook bag
 *           -> the EFFECTIVE `config.hooks`      <-- what the runtime invokes
 *
 * `buildSessionConfig` composes an active-objective-aware `beforeModel` and the
 * builder then REASSIGNS `config.hooks` to a freshly constructed incumbent bag.
 * The instruction renderer therefore has no production consumer: the hook that
 * carries it is never the hook the runtime invokes. The previously qualified
 * connected witness drives `buildSessionConfig` DIRECTLY, which is exactly why
 * it could not observe this.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (the real factory, the real builder, the
 * real incumbent hook bag, the real host-owned ledger binding and the real
 * request projection). NOT a live installed-extension observation.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import * as LlmsModels from "@cline/llms"
import type { AgentBeforeModelContext, AgentMessage, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
	const providerSettingsManager = {
		getFilePath: vi.fn((): string | undefined => undefined),
		getLastUsedProviderSettings: vi.fn((): unknown => undefined),
		getProviderSettings: vi.fn((_providerId?: string): unknown => undefined),
		saveProviderSettings: vi.fn(),
	}
	return {
		getDistinctId: vi.fn(() => "test-distinct-id"),
		getProviderSettingsManager: vi.fn(() => providerSettingsManager),
		providerSettingsManager,
		stateManager: {
			getApiConfiguration: vi.fn(
				(): Record<string, unknown> => ({
					actModeApiProvider: "anthropic",
					actModeApiModelId: "claude-sonnet-4-6",
					apiKey: "test-key",
				}),
			),
			getGlobalSettingsKey: vi.fn((_key: string): unknown => undefined),
			getInstanceSecret: vi.fn((): unknown => undefined),
			setGlobalStateBatch: vi.fn(),
			setGlobalState: vi.fn(),
			setSecret: vi.fn(),
		},
	}
})

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => mocks.stateManager },
}))

vi.mock("@/services/logging/distinctId", () => ({
	getDistinctId: mocks.getDistinctId,
}))

vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: mocks.getProviderSettingsManager,
}))

vi.mock("@shared/services/Logger", () => ({
	Logger: { debug: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

// The base vitest config aliases `@cline/core` to the SDK test stub, and the
// stub does not re-export the execution-progress classifier the session factory
// instantiates when it builds the recovery configuration. This witness never
// drives recovery, so a structurally-shaped, never-invoked classifier is
// supplied here instead of widening the shared stub (which would change the
// outcome of unrelated suites).
vi.mock("@cline/core", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	createHostExecutionProgressClassifier: () => ({
		classify: () => ({ kind: "progress", reason: "witness_never_invokes_recovery" }),
	}),
}))

import { buildSessionConfig } from "../cline-session-factory"
import { buildAgentHooks } from "../hooks-adapter"
import { SdkSessionConfigBuilder } from "../sdk-session-config-builder"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const SESSION_ID = "1796080848682_2jbcm"
const OBJECTIVE = "Adversarially falsify the ten highest-risk findings in the Keycloak deployment and report which survive."
const ACTIVE_OBJECTIVE_MARKER = "[TWL ACTIVE OBJECTIVE]"
const CHECKPOINT_TEXT = "CHECKPOINT: summarise the work so far, then continue with the next real step."
const CHECKPOINT_INTERVAL = 4

let tempDir = ""
let workspace = ""
let sessionsDir = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	TWL: process.env.CLINEMM_TASK_WORK_LEDGER,
	ATTEST: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-live-request-delivery-"))
	workspace = path.join(tempDir, "workspace")
	sessionsDir = path.join(tempDir, "sessions")
	fs.mkdirSync(workspace, { recursive: true })
	fs.mkdirSync(sessionsDir, { recursive: true })

	process.env.HOME = tempDir
	process.env.CLINE_DIR = path.join(tempDir, ".cline")
	process.env.CLINE_DATA_DIR = path.join(tempDir, "data")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"

	vi.clearAllMocks()
	LlmsModels.resetRegistry()
	mocks.stateManager.getApiConfiguration.mockReturnValue({
		actModeApiProvider: "anthropic",
		actModeApiModelId: "claude-sonnet-4-6",
		apiKey: "test-key",
	})
	mocks.stateManager.getGlobalSettingsKey.mockImplementation((key: string): unknown => {
		switch (key) {
			case "subagentsEnabled":
			case "useAutoCondense":
				return false
			case "hooksEnabled":
				return true
			case "beforeModelCheckpointEnabled":
				return true
			case "beforeModelCheckpointText":
				return CHECKPOINT_TEXT
			case "beforeModelCheckpointInterval":
				return CHECKPOINT_INTERVAL
			default:
				return undefined
		}
	})
	mocks.providerSettingsManager.getFilePath.mockReturnValue(path.join(tempDir, "settings", "providers.json"))
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_ID)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
	if (envSnapshot.TWL === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.TWL
	if (envSnapshot.ATTEST === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.ATTEST
	fs.rmSync(tempDir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

type Hooks = { beforeModel?: (ctx: AgentBeforeModelContext) => Promise<unknown> }

function userMessage(text: string): AgentMessage {
	return { id: `u-${text}`, role: "user", content: [{ type: "text", text }], createdAt: 1 }
}

function makeContext(sessionId: string, iteration = 1): AgentBeforeModelContext {
	const messages = [userMessage(OBJECTIVE)]
	const request = {
		messages,
		systemPrompt: "SYSTEM PROMPT",
		tools: [{ name: "read_file", description: "read", inputSchema: { type: "object" } }],
		options: {},
	} as unknown as AgentModelRequest
	return {
		snapshot: {
			agentId: "agent-1",
			sessionId,
			conversationId: "conv-1",
			runId: "run-1",
			status: "running",
			iteration,
			messages,
			pendingToolCalls: [],
			usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
		},
		request,
	} as unknown as AgentBeforeModelContext
}

function textsOf(result: unknown): string[] {
	const messages = (result as { messages?: readonly AgentMessage[] } | undefined)?.messages ?? []
	return messages.flatMap((message) =>
		message.content.filter((part) => part.type === "text").map((part) => (part as { text: string }).text),
	)
}

/**
 * Attach a REAL host-owned ledger at the AUTHORITATIVE identity boundary and
 * give one child ownership of the quantum - exactly what the live session did.
 */
async function attachLedgerWithActiveChild(sessionId: string, opts: { select?: boolean } = {}): Promise<void> {
	const selectChild = opts.select ?? true

	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const tool = createTaskWorkLedgerTool(binding) as any
	const call = async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
		const output = (await tool.execute(input)) as Array<Record<string, unknown>>
		return output[0]
	}
	const revision = (await call({ operation: "inspect" })).revision as number
	await call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: revision,
		items: [
			{
				itemId: "r1-image-pin",
				title: "Adjudicate R1 (manual Helm upgrade reverts to the stock image)",
				parentItemId: "root",
				verificationCondition: ".helm/values.yaml pins the image digest",
				nextAction: "Inspect the Helm image defaults",
			},
			{
				itemId: "r2-carrier-timeouts",
				title: "Adjudicate R2 (synchronous carrier calls exhaust the request cap)",
				parentItemId: "root",
				verificationCondition: "Every sender call site carries an explicit timeout",
				nextAction: "Trace the sender call chains",
			},
		],
	})
	const selectRevision = (await call({ operation: "inspect" })).revision as number
	if (selectChild) {
		await call({
			operation: "select",
			itemId: "r2-carrier-timeouts",
			expectedRevision: selectRevision,
		})
	}
}

/**
 * Attach a REAL host-owned ledger and make the UNBROKEN ROOT own the quantum -
 * the exact shape the frozen session `1796092790835_86ckd` ran for 32 rounds
 * with zero children. No breakdown is proposed: the ledger stays undecomposed.
 */
async function attachLedgerWithActiveRoot(sessionId: string): Promise<void> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const tool = createTaskWorkLedgerTool(binding) as any
	const call = async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
		const output = (await tool.execute(input)) as Array<Record<string, unknown>>
		return output[0]
	}
	await call({ operation: "select", itemId: "root", expectedRevision: (await call({ operation: "inspect" })).revision })
	if (binding.coordinator.model().items.some((item) => item.parentItemId !== null)) {
		throw new Error("witness requires an UNDECOMPOSED ledger")
	}
}

/**
 * Drive the runtime's turn-finished events so the checkpoint reaches a milestone.
 */
function advanceCompletedTurns(hooks: Hooks, turns: number): void {
	const onEvent = (hooks as unknown as { onEvent?: (event: unknown) => void }).onEvent
	for (let index = 0; index < turns; index += 1) {
		onEvent?.({ type: "turn-finished", toolCallCount: 1 })
	}
}

/**
 * The ORDINARY fresh-task session configuration: `SdkTaskStartCoordinator.initTask`
 * calls `sessionConfigBuilder.build(...)`. The id is allocated by the runtime
 * later, so the input carries no session id - exactly the live shape.
 */
async function buildEffectiveHooksViaOrdinarySeam(): Promise<Hooks> {
	const builder = new SdkSessionConfigBuilder({
		stateManager: mocks.stateManager as never,
		emitHookMessage: vi.fn(),
	})
	const config = (await builder.build({
		cwd: workspace,
		mode: "act",
		prompt: OBJECTIVE,
	} as never)) as { hooks: Hooks }
	return config.hooks
}

// ---------------------------------------------------------------------------
// W1/W4 - RED at the real production seam
// ---------------------------------------------------------------------------

describe("W1 - effective hook ownership at the ordinary fresh-task seam", () => {
	it("LIVE-RD-01: the EFFECTIVE hook bag delivers the active-objective instruction", async () => {
		const hooks = await buildEffectiveHooksViaOrdinarySeam()
		expect(typeof hooks.beforeModel).toBe("function")

		// The ledger is attached at the AUTHORITATIVE identity boundary, exactly
		// as `VscodeSessionHost` does once the runtime has allocated the id.
		await attachLedgerWithActiveChild(SESSION_ID)

		const result = await hooks.beforeModel?.(makeContext(SESSION_ID))
		const text = textsOf(result).join("\n")

		expect(text).toContain(ACTIVE_OBJECTIVE_MARKER)
		expect(text).toContain("r2-carrier-timeouts")
		expect(text).toContain("expectedRevision = ")
	})

	it("LIVE-RD-02: BOTH configuration seams deliver, exactly once each", async () => {
		await attachLedgerWithActiveChild(SESSION_ID)

		// (a) The factory path delivers it: renderer, registry binding and the
		//     `snapshot.sessionId` identity join are all sound. (In the RED run
		//     this passed while (b) failed, which localised the loss to hook-bag
		//     ownership - not to the ledger, the identity join or the renderer.)
		const factoryConfig = (await buildSessionConfig({
			cwd: workspace,
			mode: "act",
			prompt: OBJECTIVE,
		} as never)) as { hooks: Hooks }
		const factoryTexts = textsOf(await factoryConfig.hooks.beforeModel?.(makeContext(SESSION_ID)))
		expect(factoryTexts.filter((text) => text.includes(ACTIVE_OBJECTIVE_MARKER))).toHaveLength(1)

		// (b) The EFFECTIVE bag the runtime is actually handed delivers it too,
		//     and the builder's replacement of the factory bag does NOT produce a
		//     second copy: composition is applied to the effective bag once.
		const effectiveHooks = await buildEffectiveHooksViaOrdinarySeam()
		const effectiveTexts = textsOf(await effectiveHooks.beforeModel?.(makeContext(SESSION_ID)))
		expect(effectiveTexts.filter((text) => text.includes(ACTIVE_OBJECTIVE_MARKER))).toHaveLength(1)
	})

	it("LIVE-RD-03: the INCUMBENT checkpoint is delivered by the same bag (control)", async () => {
		// No ledger: TWL contributes nothing, so the incumbent request shape and
		// the incumbent checkpoint injection must be untouched.
		const hooks = await buildEffectiveHooksViaOrdinarySeam()
		advanceCompletedTurns(hooks, CHECKPOINT_INTERVAL)

		const result = await hooks.beforeModel?.(makeContext("SESSION-WITHOUT-TWL", 2))
		const texts = textsOf(result)

		// The live recurrence: ONE appended user-role checkpoint message.
		expect(texts.filter((text) => text === CHECKPOINT_TEXT)).toHaveLength(1)
		expect(texts.join("\n")).not.toContain(ACTIVE_OBJECTIVE_MARKER)
	})

	it("LIVE-RD-04: checkpoint and active objective coexist without replacement", async () => {
		const hooks = await buildEffectiveHooksViaOrdinarySeam()
		await attachLedgerWithActiveChild(SESSION_ID)
		advanceCompletedTurns(hooks, CHECKPOINT_INTERVAL)

		const result = await hooks.beforeModel?.(makeContext(SESSION_ID, 2))
		const texts = textsOf(result)

		// Both injections are present, each exactly once, and both are APPENDS
		// after the user's own message (the cache-preserving shape).
		expect(texts.filter((text) => text === CHECKPOINT_TEXT)).toHaveLength(1)
		expect(texts.filter((text) => text.includes(ACTIVE_OBJECTIVE_MARKER))).toHaveLength(1)
		expect(texts[0]).toBe(OBJECTIVE)
	})

	it("LIVE-RD-05: composition is idempotent - a second application never duplicates the instruction", async () => {
		await attachLedgerWithActiveChild(SESSION_ID)
		// The builder composes onto a bag the factory may already have composed;
		// composing the SAME effective bag twice must be a no-op, otherwise every
		// request would carry a duplicated instruction.
		const base = buildAgentHooks(mocks.stateManager as never)
		const once = composeTaskWorkLedgerBeforeModel(base)
		const twice = composeTaskWorkLedgerBeforeModel(once)

		expect(twice).toBe(once)
		const texts = textsOf(await twice.beforeModel?.(makeContext(SESSION_ID)))
		expect(texts.filter((text) => text.includes(ACTIVE_OBJECTIVE_MARKER))).toHaveLength(1)
		expect(texts[0]).toBe(OBJECTIVE)
	})

	it("LIVE-RD-06: a non-matching runtime identity yields no instruction (no cross-session leakage)", async () => {
		await attachLedgerWithActiveChild(SESSION_ID)
		const hooks = await buildEffectiveHooksViaOrdinarySeam()

		const result = await hooks.beforeModel?.(makeContext("1796000000000_other"))
		// The binding is keyed by the AUTHORITATIVE session identity, so another
		// session's request is left semantically unchanged - the instruction
		// cannot leak across sessions merely because TWL is enabled.
		expect(textsOf(result).join("\n")).not.toContain(ACTIVE_OBJECTIVE_MARKER)
		expect(result).toBeUndefined()
	})

	it("LIVE-RD-07: an OWNERLESS ledger states nothing (existing semantics retained)", async () => {
		// Breakdown recorded, nothing selected: the quantum has no owner, so the
		// active-objective instruction must produce no bytes.
		await attachLedgerWithActiveChild(SESSION_ID, { select: false })
		const hooks = await buildEffectiveHooksViaOrdinarySeam()

		const result = await hooks.beforeModel?.(makeContext(SESSION_ID))
		const texts = textsOf(result)
		expect(texts.join("\n")).not.toContain(ACTIVE_OBJECTIVE_MARKER)
		// Anything that IS appended is the pre-existing scheduling notice, never
		// a fabricated objective.
		for (const text of texts) expect(text).toContain("[TASK WORK LEDGER]")
	})

	it("LIVE-RD-08: the incumbent checkpoint's signature is ONE byte-identical user message per interval", async () => {
		// Live evidence: 18 identical 355-byte final user messages recurring every
		// four iterations. The only mechanism in the effective bag that appends an
		// identical user-role message on a fixed cadence is the operator
		// checkpoint (milestone = completed tool-using turns / interval, with a
		// deterministic message id). This holds that cadence.
		const hooks = await buildEffectiveHooksViaOrdinarySeam()
		const deliveries: Array<{ iteration: number; copies: number; text: string }> = []
		for (let iteration = 1; iteration <= 13; iteration += 1) {
			const result = await hooks.beforeModel?.(makeContext("SESSION-WITHOUT-TWL", iteration))
			const checkpointTexts = textsOf(result).filter((text) => text === CHECKPOINT_TEXT)
			if (checkpointTexts.length > 0) {
				deliveries.push({ iteration, copies: checkpointTexts.length, text: checkpointTexts[0] })
			}
			// The runtime finishes one tool-using turn per iteration.
			advanceCompletedTurns(hooks, 1)
		}

		expect(deliveries.length).toBeGreaterThanOrEqual(3)
		// Never more than ONE copy per request.
		expect(deliveries.every((delivery) => delivery.copies === 1)).toBe(true)
		// Recurring on the configured period, always with the SAME bytes.
		const steps = deliveries.slice(1).map((delivery, index) => delivery.iteration - deliveries[index].iteration)
		expect(new Set(steps)).toEqual(new Set([CHECKPOINT_INTERVAL]))
		expect(new Set(deliveries.map((delivery) => delivery.text)).size).toBe(1)
	})

	it("LIVE-RD-09: the EFFECTIVE bag tells an UNDECOMPOSED ROOT how to decompose (ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01)", async () => {
		// The frozen live shape: the root owns the quantum and no child exists.
		await attachLedgerWithActiveRoot(SESSION_ID)
		const hooks = await buildEffectiveHooksViaOrdinarySeam()

		const fetchSpy = vi.spyOn(globalThis, "fetch")
		const context = makeContext(SESSION_ID)
		const originalMessages = JSON.stringify(context.request.messages)
		const result = await hooks.beforeModel?.(context)
		// No extra model invocation: the seam is a pure message-list transform.
		expect(fetchSpy).not.toHaveBeenCalled()
		fetchSpy.mockRestore()

		const messages = (result as { messages?: readonly AgentMessage[] } | undefined)?.messages ?? []
		// The cached prefix is preserved byte-for-byte: the instruction is an APPEND.
		expect(JSON.stringify(messages.slice(0, context.request.messages.length))).toBe(originalMessages)
		// Nothing produced here is assistant content: no completion was generated.
		expect(messages.filter((message) => message.role === "assistant")).toHaveLength(0)

		const instructionTexts = textsOf(result).filter((text) => text.includes(ACTIVE_OBJECTIVE_MARKER))
		expect(instructionTexts).toHaveLength(1)
		const instruction = instructionTexts[0]

		// The defect the ACT eliminates: the instruction used to carry only
		// leaf-oriented focus guidance and never named `propose_breakdown`.
		// ACT-CLINEMM-TDP-00 (W1/W2 Q08): the EFFECTIVE production request carries
		// the amended OUTCOME-ORIENTED treatment, in place of the incumbent
		// wording, exactly once. The old baseline clause is ABSENT.
		expect(instruction).toContain(
			"If multiple independently actionable or verifiable obligations exist, propose a breakdown before broad execution.",
		)
		expect(instruction).toContain("Prefer verifiable outcomes over phases; settle each when qualified.")
		expect(instruction).toContain("Preserve objective, constraints and evidence.")
		expect(instruction).toContain("Execute atomic tasks directly.")
		expect(instruction).not.toContain("continuing broad execution")
		expect(instruction.split("[TWL ACTIVE OBJECTIVE]").length - 1).toBe(1)
		expect(instruction).toContain("propose_breakdown {operation, parentItemId, items, expectedRevision}")
		expect(instruction).toContain("machine-verifiable artifact conditions must cite authorized evidence locations")
		expect(instruction).not.toContain("finish it before starting anything else")
		expect(instruction.length).toBeLessThanOrEqual(1200)
	})

	it("LIVE-RD-10: the existing evidence authority is unchanged by the decomposition guidance", async () => {
		await attachLedgerWithActiveRoot(SESSION_ID)
		const hooks = await buildEffectiveHooksViaOrdinarySeam()
		// The model was just told to cite authorized evidence locations. That
		// statement grants NO new authority: a condition naming an artifact
		// outside the authorized roots is still refused at admission.
		const outside = path.join(os.tmpdir(), `twl-outside-${Date.now()}`, "artifact.txt")
		fs.mkdirSync(path.dirname(outside), { recursive: true })
		fs.writeFileSync(outside, "NEEDLE\n", "utf8")

		const binding = getTaskWorkLedgerBinding(SESSION_ID)
		if (!binding) throw new Error("witness requires the registered binding")
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const tool = createTaskWorkLedgerTool(binding) as any
		const call = async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
			const output = (await tool.execute(input)) as Array<Record<string, unknown>>
			return output[0]
		}
		const proposal = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{
					itemId: "outside-authority",
					title: "Artifact outside the host's observation authority",
					parentItemId: "root",
					verificationCondition: `exists:${outside}`,
				},
			],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(proposal.ok).toBe(false)
		expect(JSON.stringify(proposal)).toContain("artifact_outside_observation_authority")
		expect(binding.coordinator.model().items.some((item) => item.itemId === "outside-authority")).toBe(false)

		// And the request path is untouched by that refusal.
		await hooks.beforeModel?.(makeContext(SESSION_ID))
	})
})
