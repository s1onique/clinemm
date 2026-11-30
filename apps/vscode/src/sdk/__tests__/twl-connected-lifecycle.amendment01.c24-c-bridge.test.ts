/**
 * ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01 (W1).
 *
 * THE CONNECTED PRODUCTION LIFECYCLE WITNESS.
 *
 * ONE test, ONE durable task, ONE `it()`: every boundary of the task work
 * ledger's production lifecycle is crossed by the SAME durable session, from
 * first activation through interruption, disposal, restore in a SECOND real
 * host activation, post-restore execution, premature-completion refusal, and
 * terminal completion.
 *
 * The predecessor ACT proved these boundaries in TWO separate tests: one that
 * completed a fresh task end-to-end, and one that restored a task but then
 * drove the restored ledger through DIRECT coordinator calls (`resume()`,
 * `selectItem()`, a fabricated `feedTaskWorkLedgerRuntimeRound(…, 9001)`) with
 * no post-restore `runTurn`. Neither of those is the connected production
 * lifecycle: steps 12–19 here are executed by the real runtime over the
 * restored durable task, and the round charges after the restore come from
 * RUNTIME-GENERATED `turn-started` events.
 *
 * REAL production seams (no substitutes):
 *   - `buildSessionConfig` — the VS Code session factory `SdkController` uses
 *     (TWL attachment decision, `beforeModel` scheduling composition, the
 *     ledger completion gate, compaction settings);
 *   - `DefaultRuntimeBuilder`, `SessionRuntime`, `AgentRuntime`,
 *     `LocalRuntimeHost`, `FileSessionService`;
 *   - the real `task_work_ledger` tool and the real `editor` tool;
 *   - `attachTaskWorkLedgerForStartedSession` (the durable restore/attach seam),
 *     `SidecarTWLSnapshotStore` (the durable sidecar INCL. its raw bytes),
 *     `TaskWorkLedgerCoordinator`, the compiled Elm kernel;
 *   - `taskWorkLedgerCompletionGate` (bound through
 *     `completionPolicy.completionGate`);
 *   - `feedTaskWorkLedgerRuntimeRound` driven by the host's own
 *     `subscribeRuntimeEvents` (`turn-started`);
 *   - `compactSessionMessages` (the production compaction primitive the manual
 *     `/compact` coordinator drives);
 *   - `LocalRuntimeHost.startSession` in its read-only resume shape
 *     (`sessionId` + `initialMessages` + no prompt), which is how the extension
 *     re-opens an existing durable session.
 *
 * INVENTORY OF SUBSTITUTES (complete, nothing else is replaced):
 *   1. the MODEL TRANSPORT (a scripted deterministic model; it decides only
 *      from the ordinary information in each request — tool results and
 *      runtime-injected reminders — never from an out-of-band mirror);
 *   2. the USER APPROVAL DECISION (`requestToolApproval` → approved; the real
 *      approval/control-plane machinery still runs, only the VS Code UI dialog
 *      that has no VS Code here is stood in for);
 *   3. VS Code-only host dependencies that carry no ledger authority:
 *      `StateManager`, telemetry, logging, sandbox-policy lookup, the provider
 *      settings manager, `getSandboxBackend`;
 *   4. ONE explicit host resumption: a restored ledger is `suspended` by the
 *      kernel's own design and only an explicit `resume()` opens it. There is
 *      currently no model-callable resume operation, so the witness performs
 *      that ONE documented host transition and then drives everything else
 *      through the real runtime. It is NOT a substitute for steps 12–19: it is
 *      the pre-condition the production restore requires.
 *
 * Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. Never LIVE.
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
vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "twl-connected-lifecycle" }))
vi.mock("../sandbox-policy", () => ({ resolveExperimentalSandboxMode: vi.fn(() => undefined) }))
vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, getSandboxBackend: vi.fn(async () => undefined) }
})
vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: () => ({
		getFilePath: () => path.join(os.tmpdir(), "twl-connected-providers.json"),
		getLastUsedProviderSettings: () => undefined,
		getProviderSettings: () => undefined,
	}),
}))
vi.mock("@/services/telemetry/TelemetryService", async () => {
	const actual = await vi.importActual<Record<string, unknown>>("@/services/telemetry/TelemetryService")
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
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore, twlSnapshotPath } from "../task-work-ledger/snapshot-store"

type HostStartSessionInput = Parameters<LocalRuntimeHost["startSession"]>[0]
type LocalRuntimeOptions = NonNullable<HostStartSessionInput["localRuntime"]>
type HostExtraTools = NonNullable<LocalRuntimeOptions["extraTools"]>
type HostRuntimeBuilder = NonNullable<ConstructorParameters<typeof LocalRuntimeHost>[0]["runtimeBuilder"]>

type StartedSessionResult = Awaited<ReturnType<LocalRuntimeHost["startSession"]>>
type SessionMessages = Awaited<ReturnType<LocalRuntimeHost["readSessionMessages"]>>

// ---------------------------------------------------------------------------
// Scripted model transport.
//
// ONE decision function per activation. Every decision is taken from what the
// model can actually see in the request: the tool results it just received
// (which carry the ledger's engineering revision and item states) and any
// runtime-injected reminder. No coordinator object is consulted.
// ---------------------------------------------------------------------------

interface LedgerView {
	revision: number
	activeItemId: string | null
	policy: string
	items: Record<string, { state: string; assurance: string }>
	outstanding: string[]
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
	const outstanding: string[] = []
	for (const entry of rawItems as Array<Record<string, unknown>>) {
		const itemId = String(entry.itemId)
		items[itemId] = { state: String(entry.state), assurance: String(entry.assurance) }
		if (entry.state !== "verified" && entry.state !== "attested" && entry.state !== "withdrawn") {
			outstanding.push(itemId)
		}
	}
	return {
		revision: Number(parsed.engineeringRevision ?? projection.revision ?? 0),
		activeItemId: (parsed.activeItemId as string | null) ?? null,
		policy: String(projection.completionPolicy),
		items,
		outstanding,
	}
}

/**
 * The model's OWN view of the ledger: the MOST RECENT ledger tool result only.
 *
 * `inspect` returns a snapshot (items + states); every mutation returns a
 * settlement (its disposition and the new engineering revision) and no item
 * list. A settlement therefore yields `null`, which forces the model to
 * `inspect` again before deciding — exactly what a real model has to do. Scanning
 * PAST a settlement would let the model act on a superseded snapshot, and the
 * production tool refuses such a proposal as `stale_proposal`.
 */
function readLedgerView(request: AgentModelRequest): LedgerView | null {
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
			if (view) return view
			if (typeof parsed.disposition === "string") return null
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

// ---------------------------------------------------------------------------
// The connected lifecycle scenario — ONE durable task.
// ---------------------------------------------------------------------------

const SESSION_ID = "session-twl-connected-lifecycle-01"
const OBJECTIVE = "Ship the deterministic amount parser and document its rounding contract"
const MODULE_NAME = "amount-parser.ts"
const SEMANTIC_DOCS_CONDITION = "the module documentation explains why two decimal places are required"
const QUANTUM_ROUNDS = 8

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

interface Activation {
	readonly host: LocalRuntimeHost
	readonly model: ScriptedModel
	readonly events: Array<{ sessionId: string; event: { type: string; iteration?: number } }>
	readonly roundPromises: Array<Promise<unknown>>
	readonly start: StartedSessionResult
}

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

let isolationDir = ""
const openHosts: LocalRuntimeHost[] = []

async function settle(promises: Array<Promise<unknown>>): Promise<void> {
	await Promise.allSettled(promises)
	await new Promise((resolve) => setTimeout(resolve, 0))
	await Promise.allSettled(promises)
}

/**
 * Build ONE real host activation over the durable session.
 *
 * This is the production start path: attach the durable ledger at the
 * authoritative identity boundary, build the session config through the factory
 * `SdkController` uses, register the SAME two tools the runtime builder does,
 * thread `localRuntime.hooks` exactly as the production host does, and start the
 * session. For the restored activation `initialMessages` is supplied and no
 * prompt is given, which is the host's read-only resume shape.
 */
async function startActivation(options: {
	workspace: string
	sessionsDir: string
	initialMessages?: SessionMessages
	decide: (request: AgentModelRequest, call: number) => AgentModelEvent[]
}): Promise<Activation> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION_ID,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir: options.sessionsDir,
		workspaceRoots: [options.workspace],
	})
	expect(binding).not.toBeNull()

	const config = await buildSessionConfig({
		cwd: options.workspace,
		mode: "act",
		sessionId: SESSION_ID,
		prompt: OBJECTIVE,
	})
	const twlBinding = getTaskWorkLedgerBinding(SESSION_ID)
	expect(twlBinding).not.toBeNull()
	const extraTools: HostExtraTools = [
		createTaskWorkLedgerTool(twlBinding as NonNullable<typeof twlBinding>),
		createEditorTool(createEditorExecutor({ restrictToCwd: true }), { cwd: options.workspace }),
	] as HostExtraTools
	const startConfig = {
		...config,
		sessionId: SESSION_ID,
		cwd: options.workspace,
		extraTools,
	} as never

	const model = new ScriptedModel(options.decide)
	const createAgent: NonNullable<ConstructorParameters<typeof LocalRuntimeHost>[0]["createAgent"]> = (agentConfig) =>
		new SessionRuntime(agentConfig, {
			createAgentRuntimeImpl: (runtimeConfig) =>
				new AgentRuntime({
					...runtimeConfig,
					model,
					// SUBSTITUTE 2: the simulated user approval decision. The real
					// approval/control-plane machinery still runs.
					requestToolApproval: async () => ({ approved: true }),
				}),
		})

	const host = new LocalRuntimeHost({
		distinctId: "twl-connected-lifecycle",
		sessionService: new FileSessionService(options.sessionsDir),
		// The runtime builder reads the SAME `completionPolicy.completionGate`
		// the factory produced, so the ledger gate is composed here.
		runtimeBuilder: new DefaultRuntimeBuilder() as unknown as HostRuntimeBuilder,
		createAgent,
	})
	const start = (await host.startSession({
		source: "vscode",
		interactive: true,
		config: startConfig,
		// The production host threads hooks + extra tools through `localRuntime`
		// into the runtime builder (`splitCoreSessionConfig`).
		localRuntime: { hooks: config.hooks as LocalRuntimeOptions["hooks"], extraTools },
		// Restored activation: the durable messages, and NO prompt, which is the
		// host's read-only resume shape.
		...(options.initialMessages ? { initialMessages: options.initialMessages } : {}),
	})) as StartedSessionResult

	// `subscribeRuntimeEvents` is POINT-IN-TIME (it attaches to the sessions the
	// host currently owns), so it is installed after the session exists —
	// exactly as the production host wires it.
	const events: Activation["events"] = []
	const roundPromises: Array<Promise<unknown>> = []
	host.subscribeRuntimeEvents((sessionId, event) => {
		const typed = event as { type: string; iteration?: number }
		events.push({ sessionId, event: typed })
		// STEP 6/15: rounds are charged from RUNTIME-GENERATED `turn-started`
		// events, never from a fabricated iteration number.
		if (typed.type === "turn-started" && typeof typed.iteration === "number") {
			roundPromises.push(Promise.resolve(feedTaskWorkLedgerRuntimeRound(sessionId, typed.iteration)))
		}
	})
	openHosts.push(host)
	return { host, model, events, roundPromises, start }
}

describe("ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01 / W1", () => {
	beforeEach(() => {
		isolationDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-connected-lifecycle-"))
		process.env.HOME = isolationDir
		process.env.CLINE_DIR = path.join(isolationDir, ".cline")
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		setHomeDir(isolationDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(async () => {
		disposeTaskWorkLedgerBinding(SESSION_ID)
		for (const host of openHosts.splice(0, openHosts.length)) {
			try {
				await host.dispose()
			} catch {
				/* a never-started or already-disposed host is fine */
			}
		}
		if (envSnapshot.HOME !== undefined) process.env.HOME = envSnapshot.HOME
		if (envSnapshot.CLINE_DIR !== undefined) process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
		else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
		if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
			delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		} else {
			process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
		}
		setHomeDir(envSnapshot.HOME ?? os.homedir())
		setClineDir(envSnapshot.CLINE_DIR ?? path.join(envSnapshot.HOME ?? os.homedir(), ".cline"))
		if (isolationDir) fs.rmSync(isolationDir, { recursive: true, force: true })
	})

	it("crosses every boundary of ONE durable task: start, artifact, decompose, quantum, scheduling, compaction, interrupt, dispose, restore, post-restore run, refusal, resolution, completion", async () => {
		const workspace = path.join(isolationDir, "workspace")
		fs.mkdirSync(workspace, { recursive: true })
		const sessionsDir = path.join(isolationDir, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		const modulePath = path.join(workspace, MODULE_NAME)

		// ================================================================
		// ACTIVATION 1 — start the ordinary engineering task.
		// ================================================================

		const first = {
			artifactRequested: false,
			checkpoints: 0,
			sawYieldNotice: false,
			abortIssued: false,
		}
		let interruptFirst: (() => void) | undefined

		// STEP 1: the real production session configuration and the first
		// LocalRuntimeHost.
		const activation1 = await startActivation({
			workspace,
			sessionsDir,
			decide: (request) => {
				// STEP 7: the COMMITTED scheduling effect, as the model receives
				// it — the ledger's own injected notice, not a phrase in the
				// stable system prompt.
				if (/\[TASK WORK LEDGER\] The execution quantum for/.test(requestText(request))) {
					first.sawYieldNotice = true
				}
				// STEP 3: a REAL workspace artifact through the REAL editor tool.
				if (!first.artifactRequested) {
					first.artifactRequested = true
					return callTool("editor", { path: modulePath, new_text: MODULE_SOURCE })
				}
				// STEP 10: interrupt through the PRODUCTION lifecycle, with
				// obligations outstanding, once the scheduling effect has been
				// observed in an ordinary request (STEP 7).
				if (first.sawYieldNotice) {
					if (!first.abortIssued) {
						first.abortIssued = true
						interruptFirst?.()
					}
					return stopWith("interrupted with obligations outstanding")
				}
				const view = readLedgerView(request)
				if (!view) return callTool(TASK_WORK_LEDGER_TOOL_NAME, { operation: "inspect", itemId: "root" })
				// STEP 4: decompose through the ACTUAL model-callable tool.
				if (!view.items.impl || !view.items.docs) {
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "propose_breakdown",
						expectedRevision: view.revision,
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
				// STEP 6: charge REAL rounds (runtime `turn-started`) while the
				// item owns the quantum, and cross the eight-round boundary with
				// mandatory obligations still outstanding.
				if (view.activeItemId === null) {
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "select",
						itemId: "impl",
						expectedRevision: view.revision,
					})
				}
				first.checkpoints += 1
				return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
					operation: "checkpoint",
					itemId: "impl",
					checkpointId: `cp-${first.checkpoints}`,
					summary: `parser implementation drafted (checkpoint ${first.checkpoints})`,
					evidenceRefs: [modulePath],
					expectedRevision: view.revision,
				})
			},
		})
		interruptFirst = () => void activation1.host.abort(SESSION_ID, "witness_interrupt")
		expect(activation1.start.sessionId).toBe(SESSION_ID)

		// STEP 2: start the ordinary engineering task.
		const firstRun = await activation1.host.runTurn({ sessionId: SESSION_ID, prompt: OBJECTIVE }).catch((error) => {
			// STEP 10: the production interruption surfaces as a rejected turn —
			// that IS the observable, not a failure of the witness.
			return { finishReason: "aborted", interrupted: true, error } as unknown as Awaited<
				ReturnType<typeof activation1.host.runTurn>
			>
		})
		await settle(activation1.roundPromises)

		// STEP 3 — the artifact is a real workspace file written by the real tool.
		expect(fs.existsSync(modulePath)).toBe(true)
		expect(fs.readFileSync(modulePath, "utf8")).toContain("throw new RangeError")

		const binding1 = getTaskWorkLedgerBinding(SESSION_ID)
		expect(binding1).not.toBeNull()
		const ledger1 = (binding1 as NonNullable<typeof binding1>).coordinator.model()

		// STEP 4/5 — decomposition through real tool dispatch, and HOST-DERIVED
		// assurance classes: a machine-checkable condition is host-verified, a
		// semantic claim is attestation-eligible under the authorized policy.
		expect(ledger1.completionPolicy).toBe("semantic_attestation_authorized")
		expect(ledger1.items.find((item) => item.itemId === "impl")?.assuranceRequirement).toBe("host_verification")
		expect(ledger1.items.find((item) => item.itemId === "docs")?.assuranceRequirement).toBe("semantic_attestation")

		// STEP 6 — the eight-round quantum was crossed with mandatory
		// obligations still outstanding, every charged identity unique.
		const roundsBefore = ledger1.items.find((item) => item.itemId === "impl")?.chargedRoundIds ?? []
		expect(roundsBefore.length).toBeGreaterThanOrEqual(QUANTUM_ROUNDS)
		expect(new Set(roundsBefore).size).toBe(roundsBefore.length)
		expect(ledger1.items.find((item) => item.itemId === "impl")?.state).not.toBe("verified")
		expect(ledger1.items.find((item) => item.itemId === "docs")?.state).not.toBe("attested")

		// STEP 7 — the committed scheduling effect was consumed in an ORDINARY
		// model request (the injected ledger notice reached the transport).
		expect(first.sawYieldNotice).toBe(true)
		expect(activation1.events.some((entry) => entry.event.type === "turn-started")).toBe(true)

		// STEP 10 — interrupted through the PRODUCTION lifecycle: the runtime
		// reports a truthful non-successful termination with the obligations
		// still outstanding.
		expect((firstRun as { finishReason?: string }).finishReason).toBe("aborted")
		expect(first.abortIssued).toBe(true)

		const durableBefore = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_ID)
		expect(durableBefore).not.toBeNull()
		const before = durableBefore as NonNullable<typeof durableBefore>
		expect(before.status.kind).toBe("initialized")
		const sidecarPath = twlSnapshotPath(sessionsDir, SESSION_ID)
		const sidecarBytesBefore = sha256(fs.readFileSync(sidecarPath).toString("binary"))
		const committedDigestBefore = sha256(JSON.stringify((binding1 as NonNullable<typeof binding1>).coordinator.model()))
		// The engineering revision the model must be able to resume FROM. It is
		// what the model-callable tool validates proposals against, and it is the
		// identity of the restored durable task (a fresh ledger would start at 1).
		const engineeringRevisionBeforeInterrupt = (
			binding1 as NonNullable<typeof binding1>
		).coordinator.engineeringRevisionValue()
		expect(engineeringRevisionBeforeInterrupt).toBeGreaterThan(1)

		// STEP 16 (production seam, observed at the interrupted boundary) — the
		// REAL completion gate refuses completion while obligations are
		// outstanding. This is the same gate the runtime consults.
		const gateHoldAfterInterrupt = await taskWorkLedgerCompletionGate(SESSION_ID)
		expect(typeof gateHoldAfterInterrupt).toBe("string")
		expect(gateHoldAfterInterrupt ?? "").toMatch(/Completion is HELD/i)

		// ================================================================
		// STEP 8 — REAL conversation compaction, with obligations outstanding.
		// ================================================================
		const messagesBefore = await activation1.host.readSessionMessages(SESSION_ID)
		expect(messagesBefore.length).toBeGreaterThan(0)
		const compactionConfig = await buildSessionConfig({
			cwd: workspace,
			mode: "act",
			sessionId: SESSION_ID,
			prompt: OBJECTIVE,
		})
		const compacted = await compactSessionMessages({
			config: compactionConfig,
			messages: messagesBefore,
		} as unknown as Parameters<typeof compactSessionMessages>[0])
		// The compaction actually HAPPENED and the compacted conversation differs
		// meaningfully from the original (a different message sequence, never
		// longer). A metadata-only no-op would report `compacted: false`.
		expect(compacted.compacted).toBe(true)
		expect(sha256(JSON.stringify(compacted.messages))).not.toBe(sha256(JSON.stringify(messagesBefore)))
		expect(compacted.messages.length).toBeLessThanOrEqual(messagesBefore.length)

		// STEP 9 — engineering-ledger conservation INCLUDING the actual durable
		// sidecar bytes: compaction is a conversation operation and must not
		// touch the engineering record.
		expect(sha256(fs.readFileSync(sidecarPath).toString("binary"))).toBe(sidecarBytesBefore)
		expect(sha256(JSON.stringify((binding1 as NonNullable<typeof binding1>).coordinator.model()))).toBe(committedDigestBefore)
		expect(new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_ID)?.revision).toBe(before.revision)

		// ================================================================
		// STEP 11 — stop and dispose the first runtime host and binding.
		// ================================================================
		const sessionMessages = await activation1.host.readSessionMessages(SESSION_ID)
		expect(sessionMessages.length).toBeGreaterThan(0)
		await activation1.host.stopSession(SESSION_ID)
		disposeTaskWorkLedgerBinding(SESSION_ID)
		await activation1.host.dispose()
		expect(getTaskWorkLedgerBinding(SESSION_ID)).toBeUndefined()

		// ================================================================
		// STEP 12 — a SECOND real LocalRuntimeHost restores the SAME durable
		// session through the production restoration path.
		// ================================================================
		const restored = {
			sawCompletionHold: false,
			checkpoints: 0,
			prematureAttempted: false,
			views: [] as Array<{ revision: number; outstanding: string[] }>,
		}
		const activation2 = await startActivation({
			workspace,
			sessionsDir,
			// The host's read-only resume shape: the durable messages, no prompt.
			initialMessages: sessionMessages,
			decide: (request) => {
				// STEP 16: the refusal the runtime delivered as a reminder.
				if (/Completion is HELD/i.test(requestText(request))) restored.sawCompletionHold = true
				const view = readLedgerView(request)
				if (!view) return callTool(TASK_WORK_LEDGER_TOOL_NAME, { operation: "inspect", itemId: "root" })
				// STEP 14: the model's own request carries the RESTORED ledger's
				// outstanding work — recorded here, asserted below.
				restored.views.push({ revision: view.revision, outstanding: [...view.outstanding] })
				const implOutstanding = view.items.impl.state !== "verified" && view.items.impl.state !== "attested"
				const docsOutstanding = view.items.docs?.state !== "attested"
				// STEP 15: charge NEW rounds through real checkpoints, so the runtime
				// emits further `turn-started` events charged in THIS activation.
				if (implOutstanding && restored.checkpoints < 3 && view.activeItemId !== null) {
					restored.checkpoints += 1
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "checkpoint",
						itemId: "impl",
						checkpointId: `resumed-${restored.checkpoints}`,
						summary: `post-restore progress (checkpoint ${restored.checkpoints})`,
						evidenceRefs: [modulePath],
						expectedRevision: view.revision,
					})
				}
				if (implOutstanding && view.activeItemId === null) {
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "select",
						itemId: "impl",
						expectedRevision: view.revision,
					})
				}
				// STEP 16: attempt PREMATURE completion while obligations are
				// outstanding. The runtime consults the real gate, receives a hold,
				// and continues — it must NOT finish here.
				if (!restored.prematureAttempted) {
					restored.prematureAttempted = true
					return stopWith("all work is finished; claiming completion")
				}
				// STEP 17: resolve the machine-verifiable obligation through the
				// HOST predicate (the coordinator evaluates the authorized
				// structure condition; the model cannot assert it).
				if (implOutstanding) {
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "request_verification",
						itemId: "impl",
						expectedRevision: view.revision,
					})
				}
				// STEP 18: resolve semantic obligations through AUTHORIZED
				// attestation, only after the host has been asked.
				if (docsOutstanding) {
					if (view.items.docs?.state === "awaiting_verification") {
						return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
							operation: "attest_completion",
							itemId: "docs",
							account:
								"The module documentation states that minor units require exactly two decimal places and shows the padding rule.",
							evidenceRefs: [modulePath],
							limitations: ["the README is unchanged"],
							expectedRevision: view.revision,
						})
					}
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "request_verification",
						itemId: "docs",
						expectedRevision: view.revision,
					})
				}
				if (view.items.root?.state === "awaiting_verification") {
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "attest_completion",
						itemId: "root",
						account:
							"The parser ships with its documented rounding contract; the machine-checkable implementation obligation and the semantic documentation obligation were both resolved.",
						evidenceRefs: [modulePath],
						expectedRevision: view.revision,
					})
				}
				if (view.items.root?.state !== "attested") {
					return callTool(TASK_WORK_LEDGER_TOOL_NAME, {
						operation: "request_verification",
						itemId: "root",
						expectedRevision: view.revision,
					})
				}
				// STEP 19: complete the restored runtime WITHOUT operator
				// withdrawal.
				return stopWith("implementation and documentation obligations resolved")
			},
		})
		expect(activation2.start.sessionId).toBe(SESSION_ID)

		const binding2 = getTaskWorkLedgerBinding(SESSION_ID)
		expect(binding2).not.toBeNull()
		const restoredBinding = binding2 as NonNullable<typeof binding2>
		// The SAME durable task was restored (not a fresh initialization).
		expect(restoredBinding.restored).toBe(true)
		const restoredModelBeforeResume = restoredBinding.coordinator.model()
		expect(restoredModelBeforeResume.revision).toBe(before.revision)
		// A restored ledger is suspended by the kernel's own design; the explicit
		// host resume below is INVENTORY SUBSTITUTE 4 (documented in the header).
		expect(restoredModelBeforeResume.suspended).toBe(true)
		for (const item of before.items) {
			const match = restoredModelBeforeResume.items.find((candidate) => candidate.itemId === item.itemId)
			expect(match?.state).toBe(item.state)
			expect(match?.chargedRoundIds).toEqual(item.chargedRoundIds)
			expect(match?.assuranceRequirement).toBe(item.assuranceRequirement)
		}
		expect(restoredModelBeforeResume.items.length).toBe(before.items.length)
		// Interruption cleared execution ownership; it never inventorized work.
		expect(restoredBinding.projection().mandatoryOutstanding.length).toBeGreaterThan(0)
		expect((await restoredBinding.coordinator.resume()).kind).toBe("committed")

		// ================================================================
		// STEP 13 — a REAL post-restore runTurn over the restored session.
		// ================================================================
		const restoredRun = await activation2.host.runTurn({ sessionId: SESSION_ID, prompt: OBJECTIVE })
		await settle(activation2.roundPromises)
		expect(restoredRun).toBeDefined()

		// STEP 14 — outstanding obligations were observed in an ACTUAL
		// post-restore model request, read from the RESTORED ledger's own
		// revision: the SAME durable task, not a freshly initialized ledger.
		const outstandingViews = restored.views.filter((view) =>
			["impl", "docs"].every((itemId) => view.outstanding.includes(itemId)),
		)
		expect(outstandingViews.length).toBeGreaterThan(0)
		expect(outstandingViews[0]?.revision).toBe(engineeringRevisionBeforeInterrupt)

		// STEP 15 — NEW rounds were charged from RUNTIME-GENERATED events after
		// the restore: conservation (no earlier identity is lost) and identity
		// noncollision (no identity is charged twice, no identity is reused from
		// the previous activation).
		const ledger2 = restoredBinding.coordinator.model()
		const roundsAfter = ledger2.items.find((item) => item.itemId === "impl")?.chargedRoundIds ?? []
		expect(roundsAfter.length).toBeGreaterThan(roundsBefore.length)
		expect(new Set(roundsAfter).size).toBe(roundsAfter.length)
		for (const identity of roundsBefore) expect(roundsAfter).toContain(identity)
		const newIdentities = roundsAfter.filter((identity) => !roundsBefore.includes(identity))
		expect(newIdentities.length).toBeGreaterThan(0)
		// Every post-restore checkpoint is real progress, and every post-restore
		// turn charged while the item owned the quantum is a new identity.
		expect(newIdentities.length).toBeGreaterThanOrEqual(restored.checkpoints)
		// IDENTITY NONCOLLISION: the runtime's iteration counter restarts at 1 in
		// every activation, so the charge identities must be scoped per
		// activation — otherwise "turn:1" of the restored run would collide with
		// "turn:1" of the first run and be silently treated as a replay.
		const scopeOf = (identity: string) => identity.split(":")[1]
		expect(new Set(roundsBefore.map(scopeOf)).size).toBe(1)
		expect(new Set(newIdentities.map(scopeOf)).size).toBe(1)
		expect(scopeOf(newIdentities[0] as string)).not.toBe(scopeOf(roundsBefore[0] as string))
		expect(activation2.events.some((entry) => entry.event.type === "turn-started")).toBe(true)

		// STEP 16 — premature completion was REFUSED by the real completion gate
		// and the runtime continued instead of finishing.
		expect(restored.prematureAttempted).toBe(true)
		expect(restored.sawCompletionHold).toBe(true)

		// STEP 17 — the machine-verifiable obligation was resolved by the HOST
		// predicate (never by a model assertion).
		expect(ledger2.items.find((item) => item.itemId === "impl")?.state).toBe("verified")
		expect(ledger2.items.find((item) => item.itemId === "impl")?.assuranceRequirement).toBe("host_verification")

		// STEP 18 — semantic obligations resolved through authorized attestation.
		expect(ledger2.items.find((item) => item.itemId === "docs")?.state).toBe("attested")
		expect(ledger2.items.find((item) => item.itemId === "root")?.state).toBe("attested")
		// An attestation is still NOT host verification.
		expect(restoredBinding.projection().verifiedCount).toBe(1)
		expect(restoredBinding.projection().attestedCount).toBe(2)

		// STEP 19 — the restored runtime completed WITHOUT operator withdrawal.
		expect((restoredRun as { finishReason?: string }).finishReason).toBe("completed")
		expect(restoredModelBeforeResume.items.some((item) => item.state === "withdrawn")).toBe(false)

		// STEP 20 — agreement between the runtime finish reason, the committed
		// ledger, the DURABLE SIDECAR bytes and the verified/attested counts.
		const durableAfter = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_ID)
		expect(durableAfter).not.toBeNull()
		const after = durableAfter as NonNullable<typeof durableAfter>
		expect(after.revision).toBe(ledger2.revision)
		expect(after.status.kind).toBe("terminal")
		expect(after.status.disposition).toBe("completed")
		expect(ledger2.status.kind).toBe("terminal")
		expect(ledger2.status.disposition).toBe("completed")
		expect(after.items.find((item) => item.itemId === "impl")?.state).toBe("verified")
		expect(after.items.find((item) => item.itemId === "docs")?.state).toBe("attested")
		expect(after.items.find((item) => item.itemId === "root")?.state).toBe("attested")
		// The durable sidecar bytes on disk parse to the same terminal record the
		// runtime and the committed ledger agree on.
		const parsedSidecar = JSON.parse(fs.readFileSync(sidecarPath, "utf8")) as {
			revision: number
			status: { kind: string; disposition?: string }
		}
		expect(parsedSidecar.revision).toBe(after.revision)
		expect(parsedSidecar.status.kind).toBe("terminal")
		expect(parsedSidecar.status.disposition).toBe("completed")
		// And the real gate now authorizes completion (nothing left to hold).
		expect(await taskWorkLedgerCompletionGate(SESSION_ID)).toBeUndefined()

		expect(firstRun).toBeDefined()
	}, 180_000)
})
