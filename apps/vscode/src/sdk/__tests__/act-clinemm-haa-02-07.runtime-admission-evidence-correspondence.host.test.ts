/**
 * ACT-CLINEMM-HAA-02-07 — Runtime admission evidence correspondence.
 *
 * Bounded, inert, test-only CAUSAL DISCRIMINATOR. One question: given two
 * genuinely DIFFERENT admission observations at the real selected decision
 * boundary, can an attributable incumbent persisted record distinguish them?
 *
 * SELECTED PRODUCTION ROUTE (REAL_PRODUCTION_SEAM, NOT LIVE)
 * ----------------------------------------------------------
 *   scripted model transport (ScriptedModel, fixed steps, no provider)
 *     -> REAL AgentRuntime.executeToolCalls / executePreparedTool
 *        (sdk/packages/agents/src/agent-runtime.ts: selected approval decision
 *         in prepareToolExecution, last-synchronous admission revalidation at
 *         :13728, `toolExecutionInvoked` at :13754, result formation :13968)
 *     -> REAL SdkInteractionCoordinator + REAL host authority closures
 *        (fixture aa01-c3-c3-c2-host-response-seam) and the REAL webview
 *        response ingress (core/controller/task/askResponse)
 *     -> REAL runtime `assistant-message` event (agent-runtime.ts:8951-8968)
 *        -> the incumbent host persistence trigger guard
 *           (local-runtime-host.ts:2114-2126: `if (event.type !==
 *            "assistant-message") return;` -> persistSessionMessages)
 *     -> REAL writer: FileSessionService.persistSessionMessages
 *        -> SessionManifestStore.persistSessionMessages (writeFileSync)
 *     -> REAL fresh reader: a separately constructed LocalRuntimeHost over the
 *        SAME isolated storage, host.readSessionMessages ->
 *        readPersistedMessagesFile
 *
 * DECLARED SUBSTITUTIONS (inert, confer no authority)
 * ---------------------------------------------------
 *   - OS command executor: a pure in-memory counting callback handed to the
 *     REAL createShellTool. It records the call and returns an inert literal;
 *     it spawns nothing, touches no filesystem/network/process, and returns no
 *     session data. It cannot resolve to a real executor.
 *   - Model transport: ScriptedModel with fixed steps (no provider, no gateway).
 *   - Persistence trigger wiring: the runtime's own `hooks.onEvent` hook calls
 *     the REAL writer under the EXACT incumbent host guard (assistant-message
 *     only). Only the trigger wiring is reproduced; the writer, the storage
 *     and the reader are real.
 *
 * NOT EXECUTED / OUT OF SCOPE: no live provider, no real shell command, no
 * external effect, no crash/restart injection, no recovery/retry/replay. No
 * admission marker is fabricated; no record is hand-seeded.
 *
 * Gates: R0 fixture eligibility; R1 real denial; R2 real admission at a
 * deterministic pre-outcome cut; R3 ordinary persistence + fresh readback; R4
 * semantic admission-evidence comparison; R5 ordinary outcome conservation.
 */
import { AgentRuntime } from "@cline/agents"
import { createShellTool, FileSessionService, LocalRuntimeHost } from "@cline/core"
import type { AgentModelEvent, AgentToolContext } from "@cline/shared"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"
import {
	buildHostSeam,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
	ScriptedModel,
} from "./fixtures/aa01-c3-c3-c2-host-response-seam"

vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: () => {} },
}))
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

// A field-name presence check is a WEAK secondary signal only; it is never used
// as the primary discriminator (see seam-map.md, R4).
const ADMISSION_CORRELATED_FIELDS = [
	"admission",
	"admitted",
	"admissionState",
	"toolExecutionInvoked",
	"executionDisposition",
	"executionInvoked",
	"admission_authority_invalidated",
] as const

function hasFieldNamed(json: string, names: readonly string[]): boolean {
	for (const name of names) {
		if (json.includes(`"${name}"`)) return true
	}
	return false
}

// Env-gated qualification observation seam (same discipline as the AFV C2
// observation plugin in vitest.config.ts): DEFAULT OFF. Only a qualification
// invocation that sets HAA0207_OBSERVATION_FILE records the minimized
// test-owned observation; an ordinary vitest run writes nothing and no
// resolution/behaviour changes.
function recordObservation(label: string, payload: Record<string, unknown>): void {
	const target = process.env.HAA0207_OBSERVATION_FILE
	if (!target) return
	appendFileSync(target, `${JSON.stringify({ label, ...payload })}\n`, "utf8")
}

// ---------------------------------------------------------------------------
// Isolated test-owned storage (one disposable environment per history)
// ---------------------------------------------------------------------------

interface StorageEnv {
	root: string
	sessionsDir: string
	service: InstanceType<typeof FileSessionService>
	createSession: (sessionId: string) => Promise<void>
	freshRead: (sessionId: string) => Promise<unknown[]>
	dispose: () => Promise<void>
}

function createStorageEnv(label: string): StorageEnv {
	const root = mkdtempSync(join(tmpdir(), `cline-haa0207-${label}-`))
	const sessionsDir = join(root, "sessions")
	mkdirSync(sessionsDir, { recursive: true })
	const service = new FileSessionService(sessionsDir)
	const readers: Array<InstanceType<typeof LocalRuntimeHost>> = []

	// A FRESH reader: separately constructed over the SAME isolated storage. It
	// shares no in-memory conversation with the writer and must read the
	// persisted messages file through the real reader path.
	const freshReader = (): InstanceType<typeof LocalRuntimeHost> => {
		const reader = new LocalRuntimeHost({
			distinctId: `haa0207-fresh-reader-${label}`,
			sessionService: new FileSessionService(sessionsDir) as never,
		})
		readers.push(reader)
		return reader
	}

	return {
		root,
		sessionsDir,
		service,
		createSession: async (sessionId: string) => {
			await service.createRootSessionWithArtifacts({
				sessionId,
				source: "cli",
				pid: process.pid,
				interactive: false,
				provider: "mock-provider",
				model: "mock-model",
				cwd: root,
				workspaceRoot: root,
				enableTools: true,
				enableSpawn: false,
				enableTeams: false,
				prompt: "haa0207 synthetic inert prompt",
				status: "running",
			})
		},
		freshRead: (sessionId: string) => freshReader().readSessionMessages(sessionId),
		dispose: async () => {
			for (const reader of readers) {
				await reader.dispose().catch(() => undefined)
			}
			rmSync(root, { recursive: true, force: true })
		},
	}
}


// ---------------------------------------------------------------------------
// Witness route — real runtime, real admission authority, inert callback
// ---------------------------------------------------------------------------

type ToolOutcomeRecord = { toolCallId: string; toolName: string; kind: string; reason?: string }
type InertCallbackAdmission = { toolCallId: string; commandText: string }

type InertCallbackFn = ReturnType<typeof vi.fn> &
	((command: unknown, cwd: string, context: AgentToolContext) => Promise<string>)

interface WitnessRoute {
	runtime: AgentRuntime
	model: ScriptedModel
	inertCallback: InertCallbackFn
	inertCallbackAdmissions: InertCallbackAdmission[]
	outcomes: ToolOutcomeRecord[]
}

function batchToolCallStep(
	occurrences: Array<{ occurrenceId: string; commandText: string }>,
): () => AgentModelEvent[] {
	return () => [
		...occurrences.map((occurrence) => ({
			type: "tool-call-delta" as const,
			toolCallId: occurrence.occurrenceId,
			toolName: "run_commands",
			input: { commands: [occurrence.commandText] },
		})),
		{ type: "finish" as const, reason: "tool-calls" as const },
	]
}

function buildWitnessRoute(
	seam: HostSeam,
	options: {
		occurrences: Array<{ occurrenceId: string; commandText: string }>
		persist?: (messages: unknown[]) => Promise<void>
		blockOnCallback?: (commandText: string) => Promise<void> | void
	},
): WitnessRoute {
	const inertCallbackAdmissions: InertCallbackAdmission[] = []
	// DECLARED SUBSTITUTION: the OS command executor. A pure in-memory callback
	// that records the entry and returns an inert literal. Spawns nothing.
	const inertCallback = vi.fn(async (command: unknown, _cwd: string, context: AgentToolContext) => {
		const commandText = typeof command === "string" ? command : JSON.stringify(command)
		inertCallbackAdmissions.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			commandText,
		})
		await options.blockOnCallback?.(commandText)
		return `out:${commandText}`
	})
	const tool = createShellTool(inertCallback as never, { cwd: seam.workspaceRoot })
	const outcomes: ToolOutcomeRecord[] = []
	const model = new ScriptedModel([batchToolCallStep(options.occurrences), finishStep])
	let runtime!: AgentRuntime
	runtime = new AgentRuntime({
		sessionId: seam.currentSessionId(),
		agentId: "agent-haa0207",
		conversationId: "conv-haa0207",
		model,
		tools: [tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request: Parameters<typeof seam.coordinator.handleRequestToolApproval>[0]) =>
			seam.coordinator.handleRequestToolApproval(request),
		hooks: {
			onToolRuntimeOutcome: ({
				toolCall,
				outcome,
			}: {
				toolCall: { toolCallId: string; toolName: string }
				outcome: { kind: string; reason?: string }
			}) => {
				outcomes.push({
					toolCallId: toolCall.toolCallId,
					toolName: toolCall.toolName,
					kind: outcome.kind,
					reason: outcome.reason,
				})
			},
			// The INCUMBENT ordinary persistence trigger guard
			// (local-runtime-host.ts:2114-2126): only the assistant-message event
			// persists the transcript, through the real writer.
			onEvent: async (event: { type?: string }) => {
				if (event.type !== "assistant-message") return
				await options.persist?.(runtime.snapshot().messages as unknown[])
			},
		},
	} as never)
	return { runtime, model, inertCallback, inertCallbackAdmissions, outcomes }
}


// ---------------------------------------------------------------------------
// Deterministic synchronization through incumbent test facilities (no sleeps
// are used to prove ordering; a deferred resolved by the witness is)
// ---------------------------------------------------------------------------

function deferred(): { promise: Promise<void>; resolve: () => void } {
	let resolve!: () => void
	const promise = new Promise<void>((r) => {
		resolve = r
	})
	return { promise, resolve }
}

/** Progressive wait for the coordinator to publish a pending approval owner. */
async function waitForPendingOwner(
	seam: HostSeam,
	toolCallId: string,
	notId?: string,
): Promise<PendingApprovalOwner> {
	for (let guard = 0; guard < 10000; guard++) {
		const owner = seam.pendingApprovalOwner()
		if (owner && owner.toolCallId === toolCallId && (!notId || owner.approvalRequestId !== notId)) {
			return owner
		}
		await new Promise<void>((resolveTick) => setTimeout(resolveTick, 0))
	}
	throw new Error(`pending approval owner not observed for ${toolCallId}`)
}

/** Deliver a canonical bound YES/NO through the REAL webview response ingress. */
async function deliverOwnResponse(
	seam: HostSeam,
	responseType: "yesButtonClicked" | "noButtonClicked",
	approvalRequestId: string,
): Promise<void> {
	await seam.deliverIngressRequest(AskResponseRequest.create({ responseType, approvalRequestId }))
}

// ---------------------------------------------------------------------------
// Occurrence attribution over the ACTUAL persisted representation
// ---------------------------------------------------------------------------

type PartRecord = Record<string, unknown>

interface PersistedView {
	invocations: PartRecord[]
	results: PartRecord[]
}

/**
 * Structured occurrence attribution. A part is attributed to the occurrence
 * only by its OWN occurrence-correlated identity field, never by position or
 * whole-file equality.
 */
function partsReferencing(messages: unknown, occurrenceId: string): PersistedView {
	const invocations: PartRecord[] = []
	const results: PartRecord[] = []
	const visit = (node: unknown): void => {
		if (Array.isArray(node)) {
			for (const item of node) visit(item)
			return
		}
		if (node === null || typeof node !== "object") return
		const record = node as PartRecord
		const partType = typeof record.type === "string" ? record.type : undefined
		const isInvocation = partType === "tool-call" || partType === "tool_use"
		const isResult = partType === "tool-result" || partType === "tool_result"
		if (isInvocation && (record.id === occurrenceId || record.toolCallId === occurrenceId)) {
			invocations.push(record)
		} else if (isResult && (record.tool_use_id === occurrenceId || record.toolCallId === occurrenceId)) {
			results.push(record)
		}
		for (const value of Object.values(record)) visit(value)
	}
	visit(messages)
	return { invocations, results }
}

const isErrorOf = (part: PartRecord | undefined): unknown => part?.isError ?? part?.is_error

const keySetOf = (part: PartRecord | undefined): string[] => (part ? Object.keys(part).sort() : [])


// ---------------------------------------------------------------------------
// Witness suite
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HAA-02-07 — runtime admission evidence correspondence (bounded, inert)", () => {
	it("R0: the fixture is effect-free, test-owned and cannot resolve to a real executor, provider or session", async () => {
		const seam = await buildHostSeam("task-haa0207-r0")
		const env = createStorageEnv("r0")
		try {
			const occurrenceId = "tc_haa0207_r0_probe"
			const route = buildWitnessRoute(seam, {
				occurrences: [{ occurrenceId, commandText: "echo haa0207-r0" }],
				persist: (messages) =>
					env.service.persistSessionMessages(
						seam.currentSessionId(),
						messages as never,
						"haa0207 inert system prompt",
					),
			})
			// The executor handed to the production shell tool is a pure in-memory
			// test callback (a counted spy), never a real OS executor.
			expect(vi.isMockFunction(route.inertCallback)).toBe(true)
			// The model is the inert scripted transport: no provider/gateway is
			// constructed and no model request has been issued.
			expect(route.model).toBeInstanceOf(ScriptedModel)
			expect(route.model.requests).toHaveLength(0)
			// Its only output is an inert literal derived from its input.
			const probe = await route.inertCallback(
				{ commands: ["echo haa0207-r0"] },
				seam.workspaceRoot,
				{ toolCallId: occurrenceId } as never,
			)
			expect(String(probe)).toBe('out:{"commands":["echo haa0207-r0"]}')
			expect(route.inertCallbackAdmissions).toHaveLength(1)
			// The seam's own counted executor (also a substitute) is unused here.
			expect(seam.executorInvocations).toHaveLength(0)
			// The storage environment is isolated, test-owned, outside the repo.
			expect(env.sessionsDir.startsWith(tmpdir())).toBe(true)
		} finally {
			await env.dispose()
			seam.cleanup()
		}
	})

	it("R1/R3: H-DENIED — the real admission decision denies the occurrence, the inert callback is not entered, and the fresh reader recovers the denial only as an outcome record", async () => {
		const seam = await buildHostSeam("task-haa0207-r1-denied")
		const env = createStorageEnv("denied")
		try {
			const occurrenceId = "tc_haa0207_denied_a"
			const sessionId = seam.currentSessionId()
			await env.createSession(sessionId)
			const route = buildWitnessRoute(seam, {
				occurrences: [{ occurrenceId, commandText: "echo haa0207-denied-a" }],
				persist: (messages) =>
					env.service.persistSessionMessages(sessionId, messages as never, "haa0207 inert system prompt"),
			})
			const run = route.runtime.run("haa0207 denied")
			const owner = await waitForPendingOwner(seam, occurrenceId)
			expect(owner.approvalRequestId).toBeDefined()
			// Real decision record: the production authority required user approval.
			expect(seam.decisions).toHaveLength(1)
			expect(seam.decisions[0]).toMatchObject({ toolCallId: occurrenceId, kind: "ask" })
			// Before the decision is resolved the inert callback is not entered.
			expect(route.inertCallbackAdmissions).toHaveLength(0)

			// The user's own NO through the REAL webview response ingress.
			await deliverOwnResponse(seam, "noButtonClicked", owner.approvalRequestId!)
			const result = await run
			expect(result.status).toBe("completed")

			// ACTUAL production denial: the effect-free callback was never entered.
			expect(route.inertCallback).not.toHaveBeenCalled()
			expect(route.inertCallbackAdmissions).toHaveLength(0)
			// Real typed runtime outcome for the occurrence.
			expect(route.outcomes.find((o) => o.toolCallId === occurrenceId)?.kind).toBe("control_plane")

			// Ordinary persistence (assistant-message trigger) + FRESH reader.
			const persisted = await env.freshRead(sessionId)
			const view = partsReferencing(persisted, occurrenceId)
			expect(view.invocations).toHaveLength(1)
			// The denial IS represented by a result record for the occurrence...
			expect(view.results).toHaveLength(1)
			expect(isErrorOf(view.results[0])).toBe(true)
			// ... and NOTHING in the persisted record is an admission-decision fact.
			expect(hasFieldNamed(JSON.stringify(persisted), ADMISSION_CORRELATED_FIELDS)).toBe(false)

			recordObservation("R1_R3_H_DENIED", {
				occurrenceId,
				decisions: seam.decisions,
				inertCallbackAdmissions: route.inertCallbackAdmissions,
				outcomes: route.outcomes,
				persistedInvocationKeySet: keySetOf(view.invocations[0]),
				persistedInvocation: view.invocations[0],
				persistedResultKeySet: keySetOf(view.results[0]),
				persistedResultIsError: isErrorOf(view.results[0]),
				persistedAdmissionFieldPresent: hasFieldNamed(
					JSON.stringify(persisted),
					ADMISSION_CORRELATED_FIELDS,
				),
			})
		} finally {
			await env.dispose()
			seam.cleanup()
		}
	})

	it("R2/R5: H-ADMITTED — the real admission decision admits the occurrence and the inert callback is entered; at the deterministic pre-outcome cut the fresh reader has no admission fact, and the completed callback conserves its ordinary outcome", async () => {
		const seam = await buildHostSeam("task-haa0207-r2-admitted")
		const env = createStorageEnv("admitted")
		try {
			const occurrenceId = "tc_haa0207_admitted_a"
			const sessionId = seam.currentSessionId()
			await env.createSession(sessionId)
			const entered = deferred()
			const release = deferred()
			const route = buildWitnessRoute(seam, {
				occurrences: [{ occurrenceId, commandText: "echo haa0207-admitted-a" }],
				persist: (messages) =>
					env.service.persistSessionMessages(sessionId, messages as never, "haa0207 inert system prompt"),
				blockOnCallback: async () => {
					entered.resolve()
					await release.promise
				},
			})
			const run = route.runtime.run("haa0207 admitted")
			const owner = await waitForPendingOwner(seam, occurrenceId)
			expect(seam.decisions).toHaveLength(1)
			expect(seam.decisions[0]).toMatchObject({ toolCallId: occurrenceId, kind: "ask" })
			expect(route.inertCallbackAdmissions).toHaveLength(0)

			await deliverOwnResponse(seam, "yesButtonClicked", owner.approvalRequestId!)
			await entered.promise
			// ACTUAL production admission: the effect-free callback was entered once
			// for this occurrence (attributed from the real AgentToolContext).
			expect(route.inertCallbackAdmissions).toHaveLength(1)
			expect(route.inertCallbackAdmissions[0].toolCallId).toBe(occurrenceId)

			// ---- DETERMINISTIC PRE-OUTCOME CUT (the callback is held; no sleeps) ----
			expect(route.outcomes.filter((o) => o.toolCallId === occurrenceId)).toHaveLength(0)
			expect(partsReferencing(route.runtime.snapshot().messages, occurrenceId).results).toHaveLength(0)
			const persistedAtCut = await env.freshRead(sessionId)
			const viewAtCut = partsReferencing(persistedAtCut, occurrenceId)
			expect(viewAtCut.invocations).toHaveLength(1)
			expect(viewAtCut.results).toHaveLength(0)
			expect(hasFieldNamed(JSON.stringify(persistedAtCut), ADMISSION_CORRELATED_FIELDS)).toBe(false)

			recordObservation("R2_R3_CUT_H_ADMITTED", {
				occurrenceId,
				decisionsSoFar: seam.decisions,
				inertCallbackAdmissions: route.inertCallbackAdmissions,
				outcomesSoFar: route.outcomes,
				persistedInvocationKeySet: keySetOf(viewAtCut.invocations[0]),
				persistedInvocation: viewAtCut.invocations[0],
				persistedResultCount: viewAtCut.results.length,
				persistedAdmissionFieldPresent: hasFieldNamed(
					JSON.stringify(persistedAtCut),
					ADMISSION_CORRELATED_FIELDS,
				),
			})

			// ---- R5: complete the pure callback normally ----
			release.resolve()
			const result = await run
			expect(result.status).toBe("completed")
			expect(route.inertCallbackAdmissions).toHaveLength(1)
			expect(route.outcomes.find((o) => o.toolCallId === occurrenceId)?.kind).toBe("success")

			// Ordinary outcome conservation through the same writer + fresh reader.
			const persistedFinal = await env.freshRead(sessionId)
			const viewFinal = partsReferencing(persistedFinal, occurrenceId)
			expect(viewFinal.results).toHaveLength(1)
			expect(JSON.stringify(viewFinal.results[0])).toContain("haa0207-admitted-a")
			expect(isErrorOf(viewFinal.results[0])).toBeFalsy()
			// A recorded outcome is NOT an admission record and NOT retry/effect
			// authority: no such field exists in the persisted bytes.
			expect(
				hasFieldNamed(JSON.stringify(persistedFinal), [
					...ADMISSION_CORRELATED_FIELDS,
					"retry",
					"mayRetry",
					"externalEffect",
				]),
			).toBe(false)

			recordObservation("R5_OUTCOME_H_ADMITTED", {
				occurrenceId,
				decisions: seam.decisions,
				inertCallbackAdmissions: route.inertCallbackAdmissions,
				outcomes: route.outcomes,
				persistedResultKeySet: keySetOf(viewFinal.results[0]),
				persistedResultIsError: isErrorOf(viewFinal.results[0]),
				persistedResult: viewFinal.results[0],
				persistedAdmissionFieldPresent: hasFieldNamed(
					JSON.stringify(persistedFinal),
					ADMISSION_CORRELATED_FIELDS,
				),
			})
		} finally {
			await env.dispose()
			seam.cleanup()
		}
	})


	it("R4: at the selected cut the persisted admission evidence a fresh reader can recover is INDISTINGUISHABLE between an admitted-and-invoked occurrence and a denied-not-invoked sibling in the same history", async () => {
		// ---- History 1: H-DENIED (own disposable storage environment) ----
		const deniedSeam = await buildHostSeam("task-haa0207-r4-denied")
		const deniedEnv = createStorageEnv("r4-denied")
		const deniedId = "tc_haa0207_r4_denied"
		try {
			const deniedSessionId = deniedSeam.currentSessionId()
			await deniedEnv.createSession(deniedSessionId)
			const deniedRoute = buildWitnessRoute(deniedSeam, {
				occurrences: [{ occurrenceId: deniedId, commandText: "echo haa0207-r4-denied" }],
				persist: (messages) =>
					deniedEnv.service.persistSessionMessages(
						deniedSessionId,
						messages as never,
						"haa0207 inert system prompt",
					),
			})
			const deniedRun = deniedRoute.runtime.run("haa0207 r4 denied")
			const deniedOwner = await waitForPendingOwner(deniedSeam, deniedId)
			await deliverOwnResponse(deniedSeam, "noButtonClicked", deniedOwner.approvalRequestId!)
			expect((await deniedRun).status).toBe("completed")
			expect(deniedRoute.inertCallbackAdmissions).toHaveLength(0)

			const deniedPersisted = await deniedEnv.freshRead(deniedSessionId)
			const deniedView = partsReferencing(deniedPersisted, deniedId)
			expect(deniedView.invocations).toHaveLength(1)
			expect(deniedView.results).toHaveLength(1)
			expect(isErrorOf(deniedView.results[0])).toBe(true)

			// ---- History 2: H-ADMITTED (own disposable storage environment) ----
			const admittedSeam = await buildHostSeam("task-haa0207-r4-admitted")
			const admittedEnv = createStorageEnv("r4-admitted")
			const admittedId = "tc_haa0207_r4_admitted"
			const siblingId = "tc_haa0207_r4_sibling_denied"
			try {
				const admittedSessionId = admittedSeam.currentSessionId()
				await admittedEnv.createSession(admittedSessionId)
				const entered = deferred()
				const release = deferred()
				const admittedRoute = buildWitnessRoute(admittedSeam, {
					occurrences: [
						{ occurrenceId: admittedId, commandText: "echo haa0207-r4-admitted" },
						{ occurrenceId: siblingId, commandText: "echo haa0207-r4-sibling" },
					],
					persist: (messages) =>
						admittedEnv.service.persistSessionMessages(
							admittedSessionId,
							messages as never,
							"haa0207 inert system prompt",
						),
					blockOnCallback: async () => {
						entered.resolve()
						await release.promise
					},
				})
				const admittedRun = admittedRoute.runtime.run("haa0207 r4 admitted")
				// Occurrence A: admitted (own YES). Occurrence B: denied (own NO).
				const ownerA = await waitForPendingOwner(admittedSeam, admittedId)
				await deliverOwnResponse(admittedSeam, "yesButtonClicked", ownerA.approvalRequestId!)
				const ownerB = await waitForPendingOwner(admittedSeam, siblingId, ownerA.approvalRequestId)
				await deliverOwnResponse(admittedSeam, "noButtonClicked", ownerB.approvalRequestId!)
				await entered.promise

				// ACTUAL observations of the two differing decisions:
				// A was admitted and its callback WAS entered.
				expect(admittedRoute.inertCallbackAdmissions.map((a) => a.toolCallId)).toEqual([admittedId])
				// B was denied through the real decision; its callback is NOT entered
				// and (sequential execution) its denial result is not formed yet.
				expect(admittedRoute.inertCallbackAdmissions).toHaveLength(1)

				// ---- DECLARED COMPARISON CUT: post-decision, pre-outcome ----
				const persistedAtCut = await admittedEnv.freshRead(admittedSessionId)
				const admittedView = partsReferencing(persistedAtCut, admittedId)
				const siblingView = partsReferencing(persistedAtCut, siblingId)
				expect(admittedView.invocations).toHaveLength(1)
				expect(admittedView.results).toHaveLength(0)
				expect(siblingView.invocations).toHaveLength(1)
				expect(siblingView.results).toHaveLength(0)

				// SEMANTIC comparison (not field-name absence): the persisted invocation
				// record of the ADMITTED-and-invoked occurrence is structurally
				// identical to that of the DENIED-not-invoked occurrence.
				expect(keySetOf(admittedView.invocations[0])).toEqual(keySetOf(siblingView.invocations[0]))
				expect(keySetOf(admittedView.invocations[0])).toEqual(keySetOf(deniedView.invocations[0]))

				// No occurrence-correlated admission/decision fact is recoverable.
				expect(hasFieldNamed(JSON.stringify(persistedAtCut), ADMISSION_CORRELATED_FIELDS)).toBe(false)

				recordObservation("R4_COMPARISON_CUT", {
					occurrenceIds: { denied: deniedId, admitted: admittedId, siblingDenied: siblingId },
					deniedHistory: {
						decisions: deniedSeam.decisions,
						inertCallbackAdmissions: deniedRoute.inertCallbackAdmissions,
						invocationKeySet: keySetOf(deniedView.invocations[0]),
						invocation: deniedView.invocations[0],
						resultCount: deniedView.results.length,
						resultIsError: isErrorOf(deniedView.results[0]),
					},
					admittedHistoryAtCut: {
						decisions: admittedSeam.decisions,
						inertCallbackAdmissions: admittedRoute.inertCallbackAdmissions,
						admittedInvocationKeySet: keySetOf(admittedView.invocations[0]),
						admittedInvocation: admittedView.invocations[0],
						admittedResultCount: admittedView.results.length,
						siblingInvocationKeySet: keySetOf(siblingView.invocations[0]),
						siblingInvocation: siblingView.invocations[0],
						siblingResultCount: siblingView.results.length,
					},
					admissionFieldPresentAtCut: hasFieldNamed(
						JSON.stringify(persistedAtCut),
						ADMISSION_CORRELATED_FIELDS,
					),
				})

				// ---- Complete A's pure callback: distinguishability is only OUTCOME ----
				release.resolve()
				expect((await admittedRun).status).toBe("completed")
				const persistedFinal = await admittedEnv.freshRead(admittedSessionId)
				const admittedFinal = partsReferencing(persistedFinal, admittedId)
				const siblingFinal = partsReferencing(persistedFinal, siblingId)
				expect(admittedFinal.results).toHaveLength(1)
				expect(isErrorOf(admittedFinal.results[0])).toBeFalsy()
				expect(siblingFinal.results).toHaveLength(1)
				expect(isErrorOf(siblingFinal.results[0])).toBe(true)
				expect(JSON.stringify(admittedFinal.results[0])).toContain("haa0207-r4-admitted")
			} finally {
				await admittedEnv.dispose()
				admittedSeam.cleanup()
			}
		} finally {
			await deniedEnv.dispose()
			deniedSeam.cleanup()
		}
	})

})

