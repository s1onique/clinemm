/**
 * ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 (W3/W4).
 *
 * THE PRIMARY PRODUCTION LIFECYCLE WITNESS.
 *
 * REAL production classes (no substitutes):
 *   - `buildSessionConfig` (the VS Code session factory seam SdkController uses:
 *     TWL attachment decision, the `beforeModel` scheduling composition, the
 *     ledger completion gate, compaction settings);
 *   - `DefaultRuntimeBuilder` (real tool/completion-policy composition);
 *   - `SessionRuntime` (the real SDK session orchestrator);
 *   - `AgentRuntime` (the real agent loop, approval + control plane);
 *   - `LocalRuntimeHost` (the real host: startSession / runTurn / subscribe /
 *     stopSession / restoreSession / dispose);
 *   - `FileSessionService` (real durable session store);
 *   - the real `task_work_ledger` tool, the real `editor` tool, the real
 *     `taskWorkLedgerCompletionGate`, the real compiled Elm kernel, the real
 *     durable TWL sidecar;
 *   - `compactSessionMessages` (the production compaction primitive the manual
 *     `/compact` coordinator drives);
 *   - `feedTaskWorkLedgerRuntimeRound` (the production round-charging function
 *     the canonical runtime-event subscription calls on `turn-started`).
 *
 * Test substitutes ONLY where the ACT authorizes them:
 *   - model transport (scripted, driven from the ORDINARY information in each
 *     model request — the tool results and the injected ledger notice — never
 *     from an out-of-band coordinator mirror);
 *   - the runtime event subscriber (the shadow wiring layer is omitted; the
 *     host's own canonical `subscribeRuntimeEvents` is the event source).
 *
 * Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
 */

import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// ---------------------------------------------------------------------------
// Production host dependencies that have no VS Code runtime here.
// ---------------------------------------------------------------------------

const hoisted = vi.hoisted(() => {
	const stateManagerMock = {
		getApiConfiguration: vi.fn(() => ({
			actModeApiProvider: "anthropic",
			actModeApiModelId: "claude-sonnet-4-6",
			planModeApiProvider: "anthropic",
			planModeApiModelId: "claude-sonnet-4-6",
			apiKey: "test-key-placeholder",
		})),
		getGlobalSettingsKey: vi.fn((key: string): unknown => {
			if (key === "subagentsEnabled" || key === "useAutoCondense") return false
			return undefined
		}),
		setGlobalStateBatch: vi.fn(),
		setGlobalState: vi.fn(),
		setSecret: vi.fn(),
	}
	const inertTelemetry = new Proxy({}, { get: () => () => undefined }) as Record<string, unknown>
	return { stateManagerMock, inertTelemetry }
})

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => hoisted.stateManagerMock },
}))
vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "twl-final-closure-01" }))
vi.mock("../sandbox-policy", () => ({ resolveExperimentalSandboxMode: vi.fn(() => undefined) }))
vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, getSandboxBackend: vi.fn(async () => undefined) }
})
vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: () => ({
		getFilePath: () => path.join(os.tmpdir(), "twl-final-providers.json"),
		getLastUsedProviderSettings: () => undefined,
		getProviderSettings: () => undefined,
	}),
}))
vi.mock("@/services/telemetry/TelemetryService", async () => {
	const actual = await vi.importActual<Record<string, unknown>>("@/services/telemetry/TelemetryService")
	// Telemetry requires the VS Code extension host. It is observation only, so an
	// inert implementation is qualified here (it carries no authority).
	return { ...actual, TelemetryService: { create: async () => hoisted.inertTelemetry } }
})
vi.mock("@/services/telemetry", async () => {
	const actual = await vi.importActual<Record<string, unknown>>("@/services/telemetry")
	return {
		...actual,
		TelemetryService: { ...(actual.TelemetryService as object), create: async () => hoisted.inertTelemetry },
		getTelemetryService: async () => hoisted.inertTelemetry,
	}
})
vi.mock("@shared/services/Logger", () => ({
	Logger: {
		debug: vi.fn(),
		log: vi.fn(),
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
	},
}))

import { AgentRuntime } from "@cline/agents"
import { createEditorExecutor, createEditorTool, DefaultRuntimeBuilder } from "@cline/core"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { SessionRuntime } from "@cline-internal/core/runtime/orchestration/session-runtime-orchestrator"
import { FileSessionService } from "@cline-internal/core/session/services/file-session-service"
import { buildSessionConfig } from "../cline-session-factory"
import { compactSessionMessages } from "../sdk-compaction"

// ---------------------------------------------------------------------------
// Scripted model transport.
//
// ONE decision function. Every decision is taken from what the model can
// actually see in the request: the tool results it just received (which carry
// the ledger's engineering revision and item states) and any injected ledger
// notice. No coordinator object is consulted.
// ---------------------------------------------------------------------------

type HostStartSessionInput = Parameters<LocalRuntimeHost["startSession"]>[0]
type LocalRuntimeOptions = NonNullable<HostStartSessionInput["localRuntime"]>
type HostExtraTools = NonNullable<LocalRuntimeOptions["extraTools"]>
type HostRuntimeBuilder = NonNullable<ConstructorParameters<typeof LocalRuntimeHost>[0]["runtimeBuilder"]>

interface LedgerView {
	revision: number
	activeItemId: string | null
	policy: string
	items: Record<string, { state: string; assurance: string }>
	outstanding: string[]
	attestationAvailable: Record<string, boolean>
}

function normalizeToolOutput(output: unknown): Record<string, unknown> | null {
	const materialized = Array.isArray(output) ? output[0] : output
	if (materialized === null || typeof materialized !== "object") return null
	return materialized as Record<string, unknown>
}

function toLedgerView(parsed: Record<string, unknown> | null): LedgerView | null {
	if (!parsed) return null
	const projection = parsed.projection as { revision?: number; completionPolicy?: string } | undefined
	const rawItems = parsed.items
	if (!projection || !Array.isArray(rawItems)) return null
	const items: LedgerView["items"] = {}
	const attestationAvailable: Record<string, boolean> = {}
	const outstanding: string[] = []
	for (const entry of rawItems as Array<Record<string, unknown>>) {
		const itemId = String(entry.itemId)
		items[itemId] = { state: String(entry.state), assurance: String(entry.assurance) }
		attestationAvailable[itemId] = entry.attestationAvailable === true
		if (entry.state !== "verified" && entry.state !== "attested" && entry.state !== "withdrawn") outstanding.push(itemId)
	}
	return {
		revision: Number(parsed.engineeringRevision ?? projection.revision ?? 0),
		activeItemId: (parsed.activeItemId as string | null) ?? null,
		policy: String(projection.completionPolicy),
		items,
		outstanding,
		attestationAvailable,
	}
}

function readLedgerView(request: AgentModelRequest): LedgerView | null {
	const outcome = readLedgerOutcome(request)
	return outcome?.kind === "snapshot" ? outcome.view : null
}

type LedgerOutcome = { kind: "snapshot"; view: LedgerView } | { kind: "settlement"; revision: number; disposition: string }

/**
 * The model's OWN view of the ledger: the most recent ledger tool result.
 *
 * `inspect` returns a snapshot (items + states); every mutation returns a
 * settlement (its disposition and the new engineering revision). A settlement
 * carries no item list, so the model must `inspect` again before deciding —
 * which is exactly what a real model has to do.
 */
function readLedgerOutcome(request: AgentModelRequest): LedgerOutcome | null {
	for (let index = request.messages.length - 1; index >= 0; index -= 1) {
		const message = request.messages[index] as {
			role: string
			content?: Array<{ type?: string; toolName?: string; output?: unknown }>
		}
		if (message.role !== "tool" || !Array.isArray(message.content)) continue
		for (const part of message.content) {
			if (part?.type !== "tool-result" || part.toolName !== TASK_WORK_LEDGER_TOOL_NAME) continue
			const parsed = normalizeToolOutput(part.output)
			if (!parsed) continue
			const view = toLedgerView(parsed)
			if (view) return { kind: "snapshot", view }
			if (typeof parsed.disposition === "string") {
				return {
					kind: "settlement",
					revision: Number(parsed.engineeringRevision ?? parsed.revision ?? 0),
					disposition: parsed.disposition,
				}
			}
		}
	}
	return null
}

function requestText(request: AgentModelRequest): string {
	return request.messages
		.map((message) => {
			const content = (message as { content?: Array<{ type?: string; text?: string }> }).content ?? []
			return content.map((part) => (part?.type === "text" ? String(part.text ?? "") : "")).join("\n")
		})
		.join("\n")
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly decide: (request: AgentModelRequest, call: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.decide(request, this.requests.length)
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

let toolCallSeq = 0
function callTool(toolName: string, input: unknown): AgentModelEvent[] {
	toolCallSeq += 1
	return [
		{ type: "tool-call-delta", toolCallId: `call-${toolCallSeq}`, toolName, inputText: JSON.stringify(input) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function stopWith(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

function sha256(value: string): string {
	return createHash("sha256").update(value).digest("hex")
}

import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

// ---------------------------------------------------------------------------
// The connected lifecycle scenario.
// ---------------------------------------------------------------------------

const SESSION_ID = "session-twl-final-closure-01"
const OBJECTIVE = "Ship the deterministic amount parser and document its rounding contract"
const MODULE_NAME = "amount-parser.ts"
const SEMANTIC_DOCS_CONDITION = "the module documentation explains why two decimal places are required"

const MODULE_SOURCE = `/** Parse a decimal amount string into integer minor units. */
export function parseAmount(raw: string): number {
\tconst trimmed = raw.trim()
\tconst match = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(trimmed)
\tif (!match) throw new RangeError(\`invalid amount: \${JSON.stringify(raw)}\`)
\tconst whole = Number(match[1])
\tconst fraction = Number((match[2] ?? "").padEnd(2, "0"))
\treturn whole * 100 + fraction
}
`

interface Harness {
	readonly host: LocalRuntimeHost
	readonly model: ScriptedModel
	readonly events: Array<{ sessionId: string; event: { type: string; iteration?: number } }>
	readonly roundPromises: Array<Promise<unknown>>
	readonly workspace: string
	readonly sessionsDir: string
	readonly hookTrace: Array<{ sessionId?: string; hasControl: boolean }>
}

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

let isolationDir = ""
let host: LocalRuntimeHost | undefined

async function settle(promises: Array<Promise<unknown>>): Promise<void> {
	await Promise.allSettled(promises)
	await new Promise((resolve) => setTimeout(resolve, 0))
	await Promise.allSettled(promises)
}

async function buildHarness(
	decide: (request: AgentModelRequest, call: number) => AgentModelEvent[],
	options: { readonly ledger?: boolean } = {},
): Promise<Harness> {
	const withLedger = options.ledger ?? true
	const workspace = path.join(isolationDir, "workspace")
	fs.mkdirSync(workspace, { recursive: true })
	const sessionsDir = path.join(isolationDir, "sessions")
	fs.mkdirSync(sessionsDir, { recursive: true })

	if (withLedger) {
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
	}

	const config = await buildSessionConfig({
		cwd: workspace,
		mode: "act",
		sessionId: SESSION_ID,
		prompt: OBJECTIVE,
	})
	// The production runtime builder registers the SAME two tools: the ledger
	// tool from the attached binding and the workspace editor.
	const twlBinding = withLedger ? getTaskWorkLedgerBinding(SESSION_ID) : null
	if (withLedger) expect(twlBinding).not.toBeNull()
	const extraTools: HostExtraTools = [
		...(twlBinding ? [createTaskWorkLedgerTool(twlBinding)] : []),
		createEditorTool(createEditorExecutor({ restrictToCwd: true }), { cwd: workspace }),
	] as HostExtraTools
	const baseBeforeModel = config.hooks?.beforeModel
	const hookTrace: Array<{ sessionId?: string; hasControl: boolean }> = []
	const startConfig = {
		...config,
		sessionId: SESSION_ID,
		cwd: workspace,
		extraTools,
		hooks: {
			...config.hooks,
			beforeModel: async (context: Parameters<NonNullable<typeof baseBeforeModel>>[0]) => {
				const result = await baseBeforeModel?.(context)
				hookTrace.push({ sessionId: context.snapshot?.sessionId, hasControl: result !== undefined })
				return result
			},
		},
	} as never

	const model = new ScriptedModel(decide)
	const createAgent: NonNullable<ConstructorParameters<typeof LocalRuntimeHost>[0]["createAgent"]> = (agentConfig) =>
		new SessionRuntime(agentConfig, {
			createAgentRuntimeImpl: (runtimeConfig) =>
				new AgentRuntime({
					...runtimeConfig,
					model,
					// The only other substitute: the simulated user approval
					// decision. The real approval/control-plane machinery still
					// runs; the VS Code approval UI is the thing being stood in
					// for (it has no VS Code here).
					requestToolApproval: async () => ({ approved: true }),
				}),
		})

	const created = new LocalRuntimeHost({
		distinctId: "twl-final-closure-01",
		sessionService: new FileSessionService(sessionsDir),
		runtimeBuilder: new DefaultRuntimeBuilder() as unknown as HostRuntimeBuilder,
		createAgent,
	})
	;(await created.startSession({
		source: "vscode",
		interactive: true,
		config: startConfig,
		// The production host threads the session hooks and the extra tools through
		// `localRuntime` into the runtime builder (`splitCoreSessionConfig`).
		localRuntime: { hooks: config.hooks as LocalRuntimeOptions["hooks"], extraTools },
	})) as never

	// The host subscription is POINT-IN-TIME (it attaches to the live sessions it
	// currently owns), so it is installed after the session exists — exactly as
	// the production host wires it.
	const events: Harness["events"] = []
	const roundPromises: Array<Promise<unknown>> = []
	created.subscribeRuntimeEvents((sessionId, event) => {
		const typed = event as { type: string; iteration?: number }
		events.push({ sessionId, event: typed })
		if (typed.type === "turn-started" && typeof typed.iteration === "number") {
			roundPromises.push(Promise.resolve(feedTaskWorkLedgerRuntimeRound(sessionId, typed.iteration)))
		}
	})
	host = created
	return { host: created, model, events, roundPromises, workspace, sessionsDir, hookTrace }
}
/**
 * The scripted agent policy.
 *
 * A pure function of the ORDINARY information in the model request: the last
 * tool result the runtime handed back (a ledger snapshot from `inspect`, or a
 * proposal settlement carrying the new engineering revision) plus the injected
 * ledger notice. It never reads the coordinator.
 *
 * Every mutation is followed by an `inspect`, so the model always decides from
 * a snapshot it actually received — the same loop a real model runs.
 */
describe("ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 / W4", () => {
	beforeEach(() => {
		isolationDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-final-closure-"))
		process.env.HOME = isolationDir
		process.env.CLINE_DIR = path.join(isolationDir, ".cline")
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		setHomeDir(isolationDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(async () => {
		disposeTaskWorkLedgerBinding(SESSION_ID)
		if (host) {
			try {
				await host.dispose()
			} catch {
				/* a never-started host is fine */
			}
			host = undefined
		}
		if (envSnapshot.HOME !== undefined) process.env.HOME = envSnapshot.HOME
		if (envSnapshot.CLINE_DIR !== undefined) process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
		else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
		if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
		setHomeDir(envSnapshot.HOME ?? os.homedir())
		setClineDir(envSnapshot.CLINE_DIR ?? path.join(envSnapshot.HOME ?? os.homedir(), ".cline"))
		if (isolationDir) fs.rmSync(isolationDir, { recursive: true, force: true })
	})

	it("runs ONE connected lifecycle over the same durable task: decompose, cross the eight-round quantum, continue, verify, attest and complete", async () => {
		const policy = makePolicy(path.join(isolationDir, "workspace"))
		const harness = await buildHarness((request, call) => policy.decide(request, call))

		// 1-6. Start the ordinary engineering task through the production session
		// factory, decompose through real tool dispatch, produce a real artifact,
		// cross the quantum, consume the scheduling effect and keep working.
		const result = await harness.host.runTurn({ sessionId: SESSION_ID, prompt: OBJECTIVE })
		await settle(harness.roundPromises)

		// 3. a REAL engineering artifact was produced by the real editor tool.
		expect(fs.existsSync(policy.modulePath)).toBe(true)
		expect(fs.readFileSync(policy.modulePath, "utf8")).toContain("throw new RangeError")

		const binding = getTaskWorkLedgerBinding(SESSION_ID)
		expect(binding).not.toBeNull()
		const ledger = (binding as NonNullable<typeof binding>).coordinator.model()

		// 2/14/15/16. the committed ledger reflects the whole lifecycle.
		expect(ledger.completionPolicy).toBe("semantic_attestation_authorized")
		expect(ledger.items.find((item) => item.itemId === "impl")?.state).toBe("verified")
		expect(ledger.items.find((item) => item.itemId === "docs")?.state).toBe("attested")
		expect(ledger.items.find((item) => item.itemId === "root")?.state).toBe("attested")
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")

		// 4/5/6. the eight-round quantum boundary was crossed with unfinished
		// obligations, and the committed scheduling effect was consumed in an
		// ORDINARY model request.
		const impl = ledger.items.find((item) => item.itemId === "impl")
		expect(impl?.chargedRoundIds.length).toBeGreaterThanOrEqual(8)
		expect(new Set(impl?.chargedRoundIds ?? []).size).toBe(impl?.chargedRoundIds.length)
		expect(policy.state.sawYieldNotice).toBe(true)
		expect(harness.events.some((entry) => entry.event.type === "turn-started")).toBe(true)

		// 17. the REAL runtime reached successful completion.
		expect(result).toBeDefined()
		expect((result as { finishReason?: string }).finishReason).toBe("completed")

		// 18. runtime status, committed ledger and the durable sidecar agree.
		const durable = new SidecarTWLSnapshotStore(harness.sessionsDir).read(SESSION_ID)
		expect(durable?.revision).toBe(ledger.revision)
		expect(durable?.status.kind).toBe("terminal")
		expect(durable?.status.disposition).toBe("completed")
		expect(durable?.items.find((item) => item.itemId === "root")?.state).toBe("attested")
		expect(durable?.items.find((item) => item.itemId === "impl")?.state).toBe("verified")

		// A model attestation is NOT host verification.
		const projection = (binding as NonNullable<typeof binding>).projection()
		expect(projection.verifiedCount).toBe(1)
		expect(projection.attestedCount).toBe(2)
	}, 120_000)
	it("conserves committed ledger authority across real compaction, interruption, disposal and a restore in a new host activation", async () => {
		let hostRef: LocalRuntimeHost | undefined
		const workspace = path.join(isolationDir, "workspace")
		const modulePath = path.join(workspace, MODULE_NAME)
		const state = { artifact: false, checkpoints: 0 }
		const harness = await buildHarness((request, _call) => {
			if (!state.artifact) {
				state.artifact = true
				return callTool("editor", { path: modulePath, new_text: MODULE_SOURCE })
			}
			const view = readLedgerView(request)
			if (!view) return callTool(TASK_WORK_LEDGER_TOOL_NAME, { operation: "inspect", itemId: "root" })
			if (!view.items.impl) {
				return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
					operation: "propose_breakdown",
					expectedRevision: view.revision,
					parentItemId: "root",
					items: [
						{
							itemId: "impl",
							title: "deliver the parser implementation",
							verificationCondition: `structure:${modulePath}:export function parseAmount|throw new RangeError`,
						},
						{
							itemId: "docs",
							title: "explain the rounding contract",
							verificationCondition: SEMANTIC_DOCS_CONDITION,
						},
					],
				})
			}
			if (view.activeItemId === null) {
				return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
					operation: "select",
					itemId: "impl",
					expectedRevision: view.revision,
				})
			}
			if (state.checkpoints < 2) {
				state.checkpoints += 1
				return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
					operation: "checkpoint",
					itemId: "impl",
					checkpointId: `cp-${state.checkpoints}`,
					summary: `parser drafted (checkpoint ${state.checkpoints})`,
					evidenceRefs: [modulePath],
					expectedRevision: view.revision,
				})
			}
			// 9. interrupt through the PRODUCTION lifecycle.
			void hostRef?.abort(SESSION_ID, "witness_interrupt")
			return stopWith("interrupted with obligations outstanding")
		})
		hostRef = harness.host

		await harness.host.runTurn({ sessionId: SESSION_ID, prompt: OBJECTIVE }).catch(() => undefined)
		await settle(harness.roundPromises)

		await settle(harness.roundPromises)
		const store = new SidecarTWLSnapshotStore(harness.sessionsDir)
		const durableBefore = store.read(SESSION_ID)
		expect(durableBefore).not.toBeNull()
		const beforeDigest = sha256(JSON.stringify(durableBefore))
		const before = durableBefore as NonNullable<typeof durableBefore>
		expect(before.status.kind).toBe("initialized")
		expect(before.items.find((item) => item.itemId === "impl")?.state).not.toBe("verified")
		expect(before.items.find((item) => item.itemId === "docs")?.state).not.toBe("attested")
		const beforeRounds = before.items.find((item) => item.itemId === "impl")?.chargedRoundIds ?? []
		expect(beforeRounds.length).toBeGreaterThan(0)

		// 7/8. REAL compaction with obligations outstanding must not mutate
		// committed ledger authority (the compaction primitive the manual
		// `/compact` coordinator drives).
		const messages = await harness.host.readSessionMessages(SESSION_ID)
		expect(messages.length).toBeGreaterThan(0)
		const config = await buildSessionConfig({ cwd: workspace, mode: "act", sessionId: SESSION_ID, prompt: OBJECTIVE })
		const compacted = await compactSessionMessages({
			config,
			messages,
		} as unknown as Parameters<typeof compactSessionMessages>[0])
		expect(compacted).toBeDefined()
		const afterCompaction = getTaskWorkLedgerBinding(SESSION_ID) as NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>
		// AUTHORITY INVARIANT: real compaction is a conversation operation. The
		// durable engineering record must be byte-identical afterwards.
		expect(sha256(JSON.stringify(store.read(SESSION_ID)))).toBe(beforeDigest)
		expect(sha256(JSON.stringify(afterCompaction.coordinator.model()))).toBe(beforeDigest)

		// 9/10. dispose the binding and the host through the production lifecycle,
		// then restore the SAME durable session in a NEW host activation.
		await harness.host.stopSession(SESSION_ID)
		disposeTaskWorkLedgerBinding(SESSION_ID)
		await harness.host.dispose()
		host = undefined

		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir: harness.sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(restored).not.toBeNull()
		const restoredBinding = restored as NonNullable<typeof restored>
		expect(restoredBinding.restored).toBe(true)
		// The durable ENGINEERING record is conserved exactly. A restore legitimately
		// marks the ledger suspended (an explicit resume is required), so that one
		// field is expected to differ — nothing else may.
		const restoredModel = restoredBinding.coordinator.model()
		expect(restoredModel.revision).toBe(before.revision)
		expect(restoredModel.suspended).toBe(true)
		// Interruption may clear execution ownership; it may never inventorize work.
		expect(restoredBinding.projection().mandatoryOutstanding.length).toBeGreaterThan(0)
		expect(restoredModel.status.kind).toBe(before.status.kind)
		for (const item of before.items) {
			const match = restoredModel.items.find((candidate) => candidate.itemId === item.itemId)
			expect(match?.state).toBe(item.state)
			expect(match?.chargedRoundIds).toEqual(item.chargedRoundIds)
			expect(match?.assuranceRequirement).toBe(item.assuranceRequirement)
		}
		expect(restoredModel.items.length).toBe(before.items.length)

		// 12. charge NEW rounds after the restore without collisions or
		// duplicate charging: a replayed identity must not double-charge.
		// A restored ledger is suspended: execution is resumed explicitly through the
		// production coordinator, then ownership is re-established.
		expect((await restoredBinding.coordinator.resume()).kind).toBe("committed")
		expect((await restoredBinding.coordinator.selectItem("impl")).kind).toBe("committed")
		const itemId = restoredBinding.coordinator.model().activeItemId
		expect(itemId).toBe("impl")
		const firstCharge = await feedTaskWorkLedgerRuntimeRound(SESSION_ID, 9001)
		const replayCharge = await feedTaskWorkLedgerRuntimeRound(SESSION_ID, 9001)
		expect(firstCharge?.charged).toBe(true)
		expect(firstCharge?.quantumAdvanced).toBe(true)
		expect(replayCharge?.charged).toBe(true)
		expect(replayCharge?.quantumAdvanced).toBe(false)
		const ids = restoredBinding.coordinator.model().items.find((item) => item.itemId === itemId)?.chargedRoundIds ?? []
		expect(new Set(ids).size).toBe(ids.length)

		// 11. the restored projection still names the outstanding work.
		expect(restoredBinding.projection().mandatoryOutstanding.length).toBeGreaterThan(0)
		disposeTaskWorkLedgerBinding(SESSION_ID)
	}, 120_000)

	/**
	 * ACT-CLINEMM-TWL-ACTIVE-OBJECTIVE-ADHERENCE-01 CORRECTION-01 (W2).
	 *
	 * ONE actual delivery witness, reusing THIS connected runtime: the real
	 * production session factory (`buildSessionConfig`), the real host-owned child
	 * selection, the real `beforeModel` hook, and the request object the model
	 * implementation actually receives (`ScriptedModel.requests`).
	 *
	 * BOUNDARY, STATED HONESTLY: `AgentModelRequest` is the PROVIDER-BOUND request —
	 * the last observable point before the transport serializes it. This test does
	 * not observe the HTTP/SSE wire bytes, so "reaches the provider" is proven and
	 * "reaches the wire" remains a live qualification obligation.
	 */
	it("delivers the active objective into the provider-bound request and follows the owner across a handoff", async () => {
		let hostRef: LocalRuntimeHost | undefined
		let modelCalls = 0
		const harness = await buildHarness((request) => {
			modelCalls += 1
			// BUDGET: the completion gate legitimately re-drives the turn while
			// obligations are outstanding, so this witness bounds itself instead of
			// waiting for a terminal ledger it does not need to establish.
			if (modelCalls > 12) {
				void hostRef?.abort(SESSION_ID, "witness_call_budget_exhausted")
				return stopWith("witness call budget exhausted")
			}
			const view = readLedgerView(request)
			if (!view) return callTool(TASK_WORK_LEDGER_TOOL_NAME, { operation: "inspect", itemId: "root" })
			if (!view.items.impl || !view.items.docs) {
				return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
					operation: "propose_breakdown",
					expectedRevision: view.revision,
					parentItemId: "root",
					items: [
						{
							itemId: "impl",
							title: "deliver the parser implementation",
							verificationCondition: `structure:${MODULE_NAME}:export function parseAmount`,
						},
						{
							itemId: "docs",
							title: "explain the rounding contract",
							verificationCondition: SEMANTIC_DOCS_CONDITION,
						},
					],
				})
			}
			if (view.activeItemId === null) {
				return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
					operation: "select",
					itemId: "impl",
					expectedRevision: view.revision,
				})
			}
			if (view.activeItemId === "impl") {
				// The OWNER CHANGES without the model being told to change it.
				return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
					operation: "select",
					itemId: "docs",
					expectedRevision: view.revision,
				})
			}
			void hostRef?.abort(SESSION_ID, "witness_owner_change_observed")
			return stopWith("owner change observed")
		})
		hostRef = harness.host

		const wallClockAbort = setTimeout(() => {
			void harness.host.abort(SESSION_ID, "witness_wall_clock_budget")
		}, 8000)
		try {
			await harness.host.runTurn({ sessionId: SESSION_ID, prompt: OBJECTIVE }).catch(() => undefined)
			await settle(harness.roundPromises)
		} finally {
			clearTimeout(wallClockAbort)
		}

		const requests = harness.model.requests
		expect(requests.length).toBeGreaterThanOrEqual(4)
		const textOf = requests.map((request) => requestText(request))

		// 4. The instruction reaches the PROVIDER-BOUND request.
		const instructed = textOf.filter((text) => text.includes("[TWL ACTIVE OBJECTIVE]"))
		expect(instructed.length).toBeGreaterThanOrEqual(2)

		// It is an APPEND: in every request that carries it, it is the last message,
		// so the cached prefix is untouched and the cost is cache-read, not a
		// displaced prefix.
		for (const request of requests) {
			const messages = request.messages as Array<{
				role: string
				content?: Array<{ type?: string; text?: string }>
			}>
			const lastMessage = messages[messages.length - 1]
			const lastText = (lastMessage?.content ?? [])
				.map((part) => (part?.type === "text" ? String(part.text ?? "") : ""))
				.join("\n")
			const anywhere = textOf[requests.indexOf(request)]
			if (anywhere.includes("[TWL ACTIVE OBJECTIVE]")) {
				expect(lastText).toContain("[TWL ACTIVE OBJECTIVE]")
				expect(lastMessage?.role).toBe("user")
			}
		}

		// 6. A HOST-OWNED OWNER CHANGE updates the instruction in a later request.
		const owners = textOf.map((text) => /Active item: ([^\s]+)/.exec(text)?.[1] ?? null)
		const firstImpl = owners.indexOf("impl")
		const firstDocs = owners.indexOf("docs")
		expect(firstImpl, `owners=${owners.join(",")}`).toBeGreaterThanOrEqual(0)
		expect(firstDocs, `owners=${owners.join(",")}`).toBeGreaterThan(firstImpl)
		// Before any selection the quantum is ownerless and nothing is injected.
		expect(owners.slice(0, firstImpl).every((owner) => owner === null)).toBe(true)

		// 5. The CURRENT mutation token survives into the request, and it is the
		// SAME token the model's most recent ledger result carried.
		for (let index = 0; index < requests.length; index += 1) {
			const text = textOf[index]
			if (!text.includes("[TWL ACTIVE OBJECTIVE]")) continue
			const match = /expectedRevision = (\d+)/.exec(text)
			expect(match).not.toBeNull()
			const outcome = readLedgerOutcome(requests[index])
			expect(outcome).not.toBeNull()
			const revisionInForce = outcome?.kind === "snapshot" ? outcome.view.revision : outcome?.revision
			expect(Number(match?.[1])).toBe(revisionInForce)
		}
	}, 120_000)

	/**
	 * 7. TWL-DISABLED BEHAVIOR IS UNCHANGED.
	 *
	 * BOUNDARY, STATED HONESTLY: this control executes the REAL composed
	 * `beforeModel` hook from the REAL production session factory
	 * (`buildSessionConfig`) but does NOT create a host. It is evidence about the
	 * factory hook, not about a second host loop — a fourth `LocalRuntimeHost` in
	 * one vitest worker exhausted the worker's memory (measured), so the connected
	 * host is used once, above, where it is actually required.
	 */
	it("leaves the request untouched when TWL is disabled and appends when it is enabled", async () => {
		const workspace = path.join(isolationDir, "workspace")
		fs.mkdirSync(workspace, { recursive: true })
		const request = {
			messages: [
				{ id: "system", role: "system", content: [{ type: "text", text: "SYSTEM" }] },
				{ id: "user-1", role: "user", content: [{ type: "text", text: OBJECTIVE }] },
			],
		}
		const context = { request, snapshot: { sessionId: SESSION_ID } }

		// DISABLED: the flag is off, so no ledger binding exists and the hook must
		// return the incumbent control untouched — byte-identical request.
		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		const disabledConfig = await buildSessionConfig({
			cwd: workspace,
			mode: "act",
			sessionId: SESSION_ID,
			prompt: OBJECTIVE,
		})
		const disabledHook = disabledConfig.hooks?.beforeModel
		expect(disabledHook).toBeDefined()
		const before = JSON.stringify(request)
		const disabledResult = await disabledHook?.(context as never)
		expect(disabledResult).toBeUndefined()
		expect(JSON.stringify(request)).toBe(before)
		expect(requestText(request as never)).not.toContain("[TWL ACTIVE OBJECTIVE]")

		// ENABLED, with a scoped item owning the quantum: the SAME hook appends.
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		const attached = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir: path.join(isolationDir, "sessions"),
			workspaceRoots: [workspace],
		})
		expect(attached).not.toBeNull()
		const binding = attached as NonNullable<typeof attached>
		const tool = createTaskWorkLedgerTool(binding)
		const call = async (input: Record<string, unknown>): Promise<Record<string, unknown>> =>
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			((await (tool as any).execute(input)) as Array<Record<string, unknown>>)[0]
		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [{ itemId: "impl", title: "deliver the parser", verificationCondition: "structure:a:b" }],
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		await call({
			operation: "select",
			itemId: "impl",
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})

		const enabledConfig = await buildSessionConfig({
			cwd: workspace,
			mode: "act",
			sessionId: SESSION_ID,
			prompt: OBJECTIVE,
		})
		const enabledResult = await enabledConfig.hooks?.beforeModel?.(context as never)
		expect(enabledResult).toBeDefined()
		const appended = enabledResult?.messages ?? []
		expect(appended).toHaveLength(request.messages.length + 1)
		const injected = appended[appended.length - 1] as {
			role: string
			content: Array<{ type: string; text: string }>
			metadata?: Record<string, unknown>
		}
		expect(injected.role).toBe("user")
		expect(injected.content[0].text).toContain("[TWL ACTIVE OBJECTIVE]")
		expect(injected.content[0].text).toContain("Active item: impl")
		expect(injected.content[0].text).toContain(`expectedRevision = ${binding.coordinator.engineeringRevisionValue()}`)
		expect(injected.metadata).toMatchObject({ userRunSpan: 0, taskWorkLedgerActiveObjective: true })
		// The prefix is untouched: the append never displaces the cached prefix.
		expect(JSON.stringify(appended.slice(0, request.messages.length))).toBe(JSON.stringify(request.messages))
	}, 120_000)
})
function makePolicy(workspace: string) {
	const modulePath = path.join(workspace, MODULE_NAME)
	const state = { checkpoints: 0, sawYieldNotice: false, artifactRequested: false }
	const policy = {
		state,
		modulePath,
		decide(request: AgentModelRequest, _call: number): AgentModelEvent[] {
			if (/execution quantum/i.test(requestText(request))) state.sawYieldNotice = true
			// 3. produce a REAL engineering artifact through the real editor tool,
			// exactly once (a repeated create would be refused by the editor).
			if (!state.artifactRequested) {
				state.artifactRequested = true
				return callTool("editor", { path: modulePath, new_text: MODULE_SOURCE })
			}
			const view = readLedgerView(request)
			if (!view) return callTool(TASK_WORK_LEDGER_TOOL_NAME, { operation: "inspect", itemId: "root" })
			const revision = view.revision
			const twl = (input: Record<string, unknown>) => callTool(TASK_WORK_LEDGER_TOOL_NAME, input)

			// 2. decompose through the ACTUAL model-callable tool.
			if (!view.items.impl || !view.items.docs) {
				return twl({
					operation: "propose_breakdown",
					expectedRevision: revision,
					parentItemId: "root",
					items: [
						{
							itemId: "impl",
							title: "deliver the parser implementation with the documented range contract",
							verificationCondition: `structure:${modulePath}:export function parseAmount|throw new RangeError`,
						},
						{
							itemId: "docs",
							title: "explain the parser's rounding contract",
							verificationCondition: SEMANTIC_DOCS_CONDITION,
						},
					],
				})
			}

			// 5/6. charge REAL rounds through real checkpoints while the item owns
			// the quantum, and cross the eight-round boundary with work outstanding.
			const implOutstanding = view.items.impl.state !== "verified" && view.items.impl.state !== "attested"
			if (implOutstanding && state.checkpoints < 7) {
				if (view.activeItemId === null) return twl({ operation: "select", itemId: "impl", expectedRevision: revision })
				state.checkpoints += 1
				return twl({
					operation: "checkpoint",
					itemId: "impl",
					checkpointId: `cp-${state.checkpoints}`,
					summary: `parser implementation drafted (checkpoint ${state.checkpoints})`,
					evidenceRefs: [modulePath],
					expectedRevision: revision,
				})
			}
			// 14. resolve the machine-verifiable obligation through the HOST predicate.
			if (implOutstanding) {
				return twl({ operation: "request_verification", itemId: "impl", expectedRevision: revision })
			}
			// 15. semantic obligation: attest ONLY once the host has been asked
			// (the item is `awaiting_verification`); no active selection needed.
			if (view.items.docs.state === "awaiting_verification") {
				return twl({
					operation: "attest_completion",
					itemId: "docs",
					account:
						"The module documentation states that minor units require exactly two decimal places and shows the padding rule.",
					evidenceRefs: [modulePath],
					limitations: ["the README is unchanged"],
					expectedRevision: revision,
				})
			}
			if (view.items.docs.state !== "attested") {
				return twl({ operation: "request_verification", itemId: "docs", expectedRevision: revision })
			}
			// 16. complete the semantic root WITHOUT operator withdrawal.
			if (view.items.root.state === "awaiting_verification") {
				return twl({
					operation: "attest_completion",
					itemId: "root",
					account:
						"The parser ships with its documented rounding contract; the machine-checkable implementation obligation and the semantic documentation obligation were both resolved.",
					evidenceRefs: [modulePath],
					expectedRevision: revision,
				})
			}
			if (view.items.root.state !== "attested") {
				return twl({ operation: "request_verification", itemId: "root", expectedRevision: revision })
			}
			return stopWith("implementation and documentation obligations resolved")
		},
	}
	return policy
}
