/**
 * ACT-CLINEMM-ALM-01-C3 (W3b) — 21-row REAL-SEAM executable correspondence
 * witness for the frozen C2 correspondence manifest.
 *
 * Frozen roster/tags: tools/formal-verification/verification/alm01c2.correspondence.manifest.json
 * Emitted shape:     `[alm01c2-w3-<tag>] <json>` (one emission per frozen key).
 *
 * Every required value is an OBSERVATION taken at a real production seam:
 *
 *   host consent : SdkController.prototype.previewSessionLearnEnvelope
 *                    → core/controller/state/setSessionAutoApprovalOverride (RPC ingress)
 *                    → SdkController.prototype.setSessionAutoApprovalOverride
 *                    → SessionAutoApprovalStore (proposal / confirmation / binding)
 *   admission    : AgentRuntime → SdkInteractionCoordinator.handleRequestToolApproval
 *                    → buildSdkControllerEvaluateCommandToolApproval
 *                    → composeLearnAdmission (final host decision boundary)
 *   receiving    : registered run_commands (createVscodeRunCommandsTool)
 *                    → CommandJobManager.start → capability build
 *                    → fixture sandbox backend.prepare (OBSERVED, gated)
 *                    → final synchronous start guard → fixture spawnFactory (INERT)
 *
 * This file NEVER imports the Dafny oracle, never reads an expected value and
 * never derives an observation from a prediction. The fixture backend, the
 * fixture supervisor and the fixture-owned command are inert: no OS process is
 * spawned and no model call is made.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT.
 */
// biome-ignore lint/style/useImportType: production RPC ingress is a value import

import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxMode,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { setSessionAutoApprovalOverride as rpcSetSessionAutoApprovalOverride } from "@core/controller/state/setSessionAutoApprovalOverride"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	type LearnEnvelopeResolution,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { CommandJobManager } from "../command-job-manager"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
	Controller as SdkController,
} from "../SdkController"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))
vi.mock("@/services/telemetry", () => ({
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({ apiBaseUrl: "https://api.cline.bot", appBaseUrl: "https://app.cline.bot", environment: "test" }),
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

const helper = new MvdanShHelper(defaultParserHelperLocator())
const SESSION = "session-alm01c2-w3corr"
const OTHER_SESSION = "session-alm01c2-w3corr-other"
const AGENT_ID = "agent-alm01c2-w3"
const CONVERSATION_ID = "conv-alm01c2-w3"
const SEATBELT: SandboxMode = "seatbelt-experimental"
/** The fixture-owned stdout fact (an inert marker, not a credential). */
const FIXTURE_FACT = "ALM01C2-W3-RECEIVED"
const FIXTURE_STDOUT = `${FIXTURE_FACT}\n`

let WORKSPACE = ""
let FIXTURE = ""

beforeAll(() => {
	WORKSPACE = realpathSync(process.cwd())
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	FIXTURE = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm01c2-w3corr-")))
	mkdirSync(join(FIXTURE, ".factory"), { recursive: true })
	writeFileSync(join(FIXTURE, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	writeFileSync(join(FIXTURE, ".factory/custody-sentinel.txt"), "sentinel\n", "utf8")
})

afterAll(() => {
	try {
		rmSync(FIXTURE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

/** The fixture-owned opaque command seen by the ordinary classifier. */
const opaqueCommand = (): string =>
	`cd ${FIXTURE} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

/**
 * The paired comparable objective used by both E2 arms (the C1 P01 argv
 * projection observation): a direct-argv entry whose rendered display is not a
 * token-faithful projection, so the incumbent classifier keeps the
 * discretionary ASK.
 */
interface PanelArgvEntry {
	command: string
	args: string[]
}
type PanelCommandInput = string | PanelArgvEntry
/** Argument bearing whitespace: the rendered display is NOT token-faithful. */
const ARGV_OBSERVATION_ARG = "ALM01C2 W3 RECEIVED"
const argvObservation = (): PanelArgvEntry => ({ command: "echo", args: [ARGV_OBSERVATION_ARG] })

let supervisorPid = 860000
function fixtureSupervisor(stdoutText: string): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((res) => {
		resolveExit = res
	})
	setTimeout(() => resolveExit({ exitCode: 0, signal: null }), 2)
	return Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: stdoutText, totalChars: stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	}) as unknown as SupervisableShellProcess
}

interface Deferred<T = void> {
	readonly promise: Promise<T>
	resolve: (value: T) => void
}
function deferred<T = void>(): Deferred<T> {
	let resolve!: (value: T) => void
	const promise = new Promise<T>((res) => {
		resolve = res
	})
	return { promise, resolve }
}

/** Mutable effectful setting source read by the receiver at capability build. */
interface SettingSource {
	network: boolean | undefined
	sshAgent: boolean | undefined
}

interface FixtureControl {
	readonly events: string[]
	/** Deterministic barrier the REAL prepare await must clear. */
	readonly gate?: Deferred<void>
	/** Resolves when the REAL prepare has been entered (before the gate). */
	readonly entered?: Deferred<void>
	readonly settings: SettingSource
	/** Backend availability observed by the receiver's backend resolver. */
	readonly backendAvailable?: boolean
	/** The backend's prepare throws (no resource produced). */
	readonly prepareThrows?: boolean
	/** Receiving-side workspace roots the capability is built from. */
	readonly workspaceRoots?: readonly string[]
	/** Which prepare invocation the deterministic barrier applies to. */
	readonly gateMatch?: (inv: FixtureInvocation) => boolean
	/** Fired when a gated prepare has been entered (before the barrier). */
	readonly onGatedPrepareEntered?: (inv: FixtureInvocation) => void
	/** The backend substitutes the capability it was handed (prepared drift). */
	readonly substitutePreparedCapability?: boolean
}

interface FixtureInvocation {
	executable: string
	args: string[]
	cwd: string
}

interface ReceivingCounters {
	prepareCalls: number
	prepareSucceeded: number
	fixtureStarts: number
	learnFixtureStarts: number
	ordinaryFixtureStarts: number
	startCalls: number
	cleanupCalled: number
	capabilities: CommandCapability[]
	invocations: Array<{ executable: string; args: string[]; cwd: string }>
}

function makeFixture(control: FixtureControl) {
	const counters: ReceivingCounters = {
		prepareCalls: 0,
		prepareSucceeded: 0,
		fixtureStarts: 0,
		learnFixtureStarts: 0,
		ordinaryFixtureStarts: 0,
		startCalls: 0,
		cleanupCalled: 0,
		capabilities: [],
		invocations: [],
	}
	const backend: SandboxBackend = {
		id: "alm01c2-w3-fixture-backend",
		async isAvailable() {
			return control.backendAvailable !== false
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			counters.capabilities.push(prepInput.capability)
			counters.invocations.push({
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
			})
			control.events.push("prepare:enter")
			const invocation: FixtureInvocation = {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
			}
			if (control.gate !== undefined && (control.gateMatch === undefined || control.gateMatch(invocation))) {
				control.onGatedPrepareEntered?.(invocation)
				control.entered?.resolve()
				await control.gate.promise
			}
			if (control.prepareThrows === true) {
				control.events.push("prepare:throw")
				throw new Error("alm01c2-w3-fixture: declared prepare failure")
			}
			counters.prepareSucceeded += 1
			control.events.push("prepare:exit")
			if (control.substitutePreparedCapability === true) {
				// PREPARED capability substitution: the backend mutates the
				// capability object it was handed (a real prepared drift, not
				// a before-prepare fake).
				const mutableCapability = prepInput.capability as unknown as {
					writableRoots?: readonly string[]
				}
				mutableCapability.writableRoots = [...prepInput.capability.writableRoots, FIXTURE]
				control.events.push("prepare:substituted")
			}
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "alm01c2-w3-fixture-backend",
				cleanup: async () => {
					counters.cleanupCalled += 1
					control.events.push("cleanup")
				},
			}
		},
	}
	let lastLearnContext = false
	const startInvocations: string[] = []
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: (config: { executable?: string; args?: readonly string[]; cwd?: string }) => {
			counters.fixtureStarts += 1
			if (lastLearnContext) counters.learnFixtureStarts += 1
			else counters.ordinaryFixtureStarts += 1
			startInvocations.push([config?.executable ?? "", ...(config?.args ?? []), config?.cwd ?? ""].join(" "))
			control.events.push("start")
			return fixtureSupervisor(FIXTURE_STDOUT)
		},
		sandboxBackendResolver: async () => (control.backendAvailable === false ? undefined : backend),
		experimentalSandboxWorkspaceRoots: control.workspaceRoots ? [...control.workspaceRoots] : [WORKSPACE],
		safeYoloCapabilitySource: () => ({
			network: control.settings.network,
			sshAgent: control.settings.sshAgent,
		}),
		onCommandJobLifecycle: () => {},
	})
	const originalStart = manager.start.bind(manager)
	manager.start = (async (startOptions: never, startContext: never) => {
		counters.startCalls += 1
		const ctx = startContext as { learnReceivingBinding?: unknown } | undefined
		lastLearnContext = ctx?.learnReceivingBinding !== undefined
		return originalStart(startOptions, startContext)
	}) as typeof manager.start

	const rawTool = createVscodeRunCommandsTool({
		cwd: FIXTURE,
		getTerminalManager: () => {
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-alm01c2-w3" }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	const admissions: Array<{ toolCallId?: string; context: AgentToolContext; result: unknown }> = []
	const countedTool = Object.create(rawTool as object) as AgentTool & {
		execute: (i: unknown, c: AgentToolContext) => Promise<unknown>
	}
	countedTool.execute = async (toolInput: unknown, toolContext: AgentToolContext) => {
		const result = await (rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			toolInput,
			toolContext,
		)
		admissions.push({
			toolCallId: (toolContext as { toolCallId?: string }).toolCallId,
			context: toolContext,
			result,
		})
		return result
	}
	return { manager, counters, tool: countedTool, admissions, startInvocations }
}

/* ======================================================================== *
 * REAL HOST CONSENT SEAM (preview → explicit confirmation → store)         *
 * ======================================================================== */

/** Does the live store carry an AUTHORIZED Learn selection right now? */
function learnAuthorized(store: SessionAutoApprovalStore): boolean {
	return store.getOverride(SESSION) === LEARN_OVERRIDE && store.getLearnEnvelopeBinding(SESSION) !== undefined
}

function buildHostConsentSeam() {
	const store = new SessionAutoApprovalStore()
	const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	let activeSession: string | undefined = SESSION
	const hostThis = {
		sessions: { getActiveSession: () => (activeSession ? { sessionId: activeSession } : undefined) },
		sessionAutoApproval: store,
		sessionAutoApprovalRebuild: { handleOverrideChanged: () => false },
		postStateToWebview: async () => undefined,
		resolveLearnEffectiveEnvelope: async () => ({
			supportedRoute: true,
			backendAvailable: true,
			identity,
			summary: summarizeLearnEnvelopeScope(identity),
		}),
	}
	const proto = SdkController.prototype as unknown as {
		setSessionAutoApprovalOverride: (this: unknown, value: string, learnProposalId?: string) => Promise<void>
		previewSessionLearnEnvelope: (this: unknown) => Promise<{
			proposalId: string
			envelopeDigest: string
			generation: number
		}>
	}
	/** REAL host preview (non-authorizing). */
	const preview = async () => proto.previewSessionLearnEnvelope.call(hostThis)
	/** REAL webview RPC ingress for the operator's explicit confirmation. */
	const confirm = async (override: string, learnProposalId?: string): Promise<void> => {
		await rpcSetSessionAutoApprovalOverride(
			{
				setSessionAutoApprovalOverride: (value: string, id?: string) =>
					proto.setSessionAutoApprovalOverride.call(hostThis, value, id),
			} as never,
			{ override, learnProposalId } as never,
		)
	}
	return {
		store,
		identity,
		preview,
		confirm,
		setActiveSession: (id: string | undefined) => {
			activeSession = id
		},
	}
}

/* ======================================================================== *
 * ROW CAPTURE                                                             *
 * ======================================================================== */

type ConsentStep =
	| "preview-confirm"
	| "preview-only"
	| "direct-no-proposal"
	| "preview-then-foreign-proposal"
	| "preview-then-owner-change"
	| "preview-then-generation-advance"
	| "preview-then-cancel"
	| "preview-then-aba"
	| "enforce-arm"

interface ReceivingSpec {
	readonly workspaceRoots?: readonly string[]
	readonly backendAvailable?: boolean
	readonly prepareThrows?: boolean
	readonly flipNetworkAfterAdmission?: boolean
	readonly revokeDuringPrepare?: boolean
	readonly abaDuringPrepare?: boolean
	readonly flipNetworkDuringPrepare?: boolean
	readonly substitutePreparedCapability?: boolean
	/** Gate ONLY the prepare whose rendered invocation contains this text. */
	readonly gateOnCommandText?: string
	/** Two-entry row: revoke only AFTER the first entry actually started. */
	readonly revokeAfterFirstStart?: boolean
}

interface RowSpec {
	readonly tag: string
	readonly consent: ConsentStep
	readonly commands: readonly PanelCommandInput[]
	readonly cardPolicy?: "approve" | "decline"
	readonly receiving?: ReceivingSpec
	/** false ⇒ the mandatory Seatbelt envelope is NOT applied (control). */
	readonly envelope?: boolean
	/** Occurrence-registry capacity (0 ⇒ reservation always refused). */
	readonly registryCapacity?: number
}

interface EntryTrace {
	readonly entryIndex: number
	readonly started: boolean
	readonly deliveredStdout: boolean
	readonly refusalSignal: string | null
}

interface RowObservation {
	readonly previewAuthority: boolean
	readonly confirmAdmitted: boolean
	readonly learnAdmission: boolean
	readonly learnStarts: boolean
	readonly cleanupRequired: boolean
	readonly fixtureStarts: number
	readonly ordinaryStarts: number
	readonly prepareCalls: number
	readonly prepareSucceeded: number
	readonly cleanupCalled: number
	readonly cardsPublished: number
	readonly learnRecords: number
	readonly entries: number
	readonly finalGuardRefused: boolean | null
	readonly mandatorySeatbelt: boolean | null
	readonly deliveredStdout: boolean | null
	readonly entryTraces: EntryTrace[]
	readonly provenance: string
}

const FINAL_GUARD_SIGNALS = [
	"learn-receiving-refused: prepared capability is not the authorized capability",
	"learn-receiving-refused: consent or authority invalidated before start",
]

const REFUSAL_TEXT_RE = /learn-receiving-refused: [^"\\\n]*/g

function scanEntry(value: unknown): { deliveredStdout: boolean; signals: string[] } {
	const text = JSON.stringify(value ?? "")
	const signals = new Set<string>()
	const walk = (v: unknown, depth = 0): void => {
		if (depth > 8 || v === null || typeof v !== "object") return
		if (Array.isArray(v)) {
			for (const item of v) walk(item, depth + 1)
			return
		}
		for (const [key, item] of Object.entries(v as Record<string, unknown>)) {
			if (key === "signal" && typeof item === "string") signals.add(item)
			else walk(item, depth + 1)
		}
	}
	walk(value)
	// The receiving refusal reaches the tool result as TEXT (the sandbox
	// unavailable result's signal is rendered into the operation result), so the
	// actual refusal reason is read from the observed result text as well.
	for (const match of text.match(REFUSAL_TEXT_RE) ?? []) {
		signals.add(match)
	}
	return { deliveredStdout: text.includes(FIXTURE_FACT), signals: [...signals] }
}

class OneShotConsumer implements AgentModel {
	requests = 0
	private emitted = false
	constructor(
		private readonly toolCallId: string,
		private readonly commands: readonly PanelCommandInput[],
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests += 1
		void request
		const events: AgentModelEvent[] = this.emitted
			? [
					{ type: "text-delta", text: "observed" },
					{ type: "finish", reason: "stop" },
				]
			: ((this.emitted = true),
				[
					{
						type: "tool-call-delta",
						toolCallId: this.toolCallId,
						toolName: "run_commands",
						input: { commands: [...this.commands] },
					},
					{ type: "finish", reason: "tool-calls" },
				])
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

async function captureRow(spec: RowSpec): Promise<RowObservation> {
	const host = buildHostConsentSeam()
	const store = host.store
	const registry = new LearnOccurrenceRegistry(spec.registryCapacity ?? 64)
	const identity = host.identity
	const receiving = spec.receiving ?? {}
	const events: string[] = []
	const settings: SettingSource = { network: undefined, sshAgent: undefined }
	const gate = deferred()
	const entered = deferred()
	const gatedPrepare =
		receiving.revokeDuringPrepare === true ||
		receiving.abaDuringPrepare === true ||
		receiving.flipNetworkDuringPrepare === true ||
		receiving.revokeAfterFirstStart === true ||
		receiving.gateOnCommandText !== undefined
	const control: FixtureControl = {
		events,
		...(gatedPrepare ? { gate, entered } : {}),
		settings,
		...(receiving.backendAvailable === undefined ? {} : { backendAvailable: receiving.backendAvailable }),
		...(receiving.prepareThrows === undefined ? {} : { prepareThrows: receiving.prepareThrows }),
		...(receiving.workspaceRoots === undefined ? {} : { workspaceRoots: receiving.workspaceRoots }),
		...(receiving.substitutePreparedCapability === undefined
			? {}
			: { substitutePreparedCapability: receiving.substitutePreparedCapability }),
		...(receiving.gateOnCommandText === undefined
			? {}
			: {
					gateMatch: (inv: FixtureInvocation) =>
						[...inv.args, inv.cwd, inv.executable].join(" ").includes(receiving.gateOnCommandText as string),
				}),
		onGatedPrepareEntered: () => {
			const invalidating =
				receiving.revokeDuringPrepare === true ||
				receiving.abaDuringPrepare === true ||
				receiving.flipNetworkDuringPrepare === true
			if (receiving.revokeDuringPrepare === true) store.setOverride(SESSION, "none")
			if (receiving.abaDuringPrepare === true) {
				store.setOverride(SESSION, "none")
				store.setOverride(SESSION, LEARN_OVERRIDE)
			}
			if (receiving.flipNetworkDuringPrepare === true) settings.network = true
			// The invalidation has already happened synchronously while the REAL
			// prepare await is paused; release the barrier so the receiver reaches
			// its final synchronous start guard.
			if (invalidating) gate.resolve()
		},
	}

	/* ---- 1. consent ingress at the REAL host boundary ------------------- */
	if (spec.consent === "enforce-arm") {
		// The comparable ordinary (Enforce) arm: task-ALL, no Learn selection.
		store.setOverride(SESSION, "all")
	}
	let proposalId: string | undefined
	if (spec.consent !== "direct-no-proposal") {
		const shown = await host.preview()
		proposalId = shown.proposalId
	}
	const previewAuthority = learnAuthorized(store)
	let confirmAdmitted = previewAuthority
	switch (spec.consent) {
		case "preview-confirm":
			await host.confirm(LEARN_OVERRIDE, proposalId)
			confirmAdmitted = learnAuthorized(store)
			break
		case "direct-no-proposal":
			await host.confirm(LEARN_OVERRIDE)
			confirmAdmitted = learnAuthorized(store)
			break
		case "preview-then-foreign-proposal":
			await host.confirm(LEARN_OVERRIDE, "foreign-proposal-id")
			confirmAdmitted = learnAuthorized(store)
			break
		case "preview-then-owner-change": {
			store.clearActiveOverride()
			host.setActiveSession(OTHER_SESSION)
			await host.confirm(LEARN_OVERRIDE, proposalId)
			host.setActiveSession(SESSION)
			confirmAdmitted = learnAuthorized(store)
			break
		}
		case "preview-then-generation-advance":
			store.setOverride(SESSION, "all")
			await host.confirm(LEARN_OVERRIDE, proposalId)
			confirmAdmitted = learnAuthorized(store)
			break
		case "preview-then-cancel":
			store.clearLearnEnvelopeProposal()
			await host.confirm(LEARN_OVERRIDE, proposalId)
			confirmAdmitted = learnAuthorized(store)
			break
		case "preview-then-aba":
			store.setOverride(SESSION, "none")
			store.setOverride(SESSION, LEARN_OVERRIDE)
			await host.confirm(LEARN_OVERRIDE, proposalId)
			confirmAdmitted = learnAuthorized(store)
			break
		default:
			break
	}

	/* ---- 2. admission at the REAL host decision boundary ---------------- */
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async (): Promise<LearnEnvelopeResolution> => ({
			supportedRoute: true,
			backendAvailable: true,
			identity,
			summary: summarizeLearnEnvelopeScope(identity),
		}),
		reserveOccurrence: (draft) => registry.reserve(draft),
	}
	const resolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
		getSessionId: () => SESSION,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () => [],
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => WORKSPACE,
				getWorkspacePaths: async () => [WORKSPACE],
				getWorkspaceRoot: async () => WORKSPACE,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => (spec.envelope === false ? undefined : SEATBELT),
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const cards: Array<{ ask?: string; approvalRequestId?: string }> = []
	const rawAppend = messages.appendAndEmit.bind(messages)
	;(messages as unknown as { appendAndEmit: (m: unknown[], e: unknown) => void }).appendAndEmit = (
		appended: unknown[],
		event: unknown,
	) => {
		for (const message of appended) {
			const row = message as { type?: string; ask?: string; approvalRequestId?: string }
			if (row.type === "ask" && row.ask === "command") {
				cards.push({ ask: row.ask, approvalRequestId: row.approvalRequestId })
			}
		}
		return rawAppend(appended as never, event as never)
	}
	const evaluatedDecisions: Array<{
		kind?: string
		source?: string
		learnAdmission: boolean
		learnReceivingBinding: boolean
	}> = []
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		evaluateCommandToolApproval: async (request) => {
			const evaluated = (await callback({
				sessionId: SESSION,
				toolCallId: request.toolCallId,
				toolName: request.toolName,
				input: request.input,
			})) as {
				approved?: boolean
				decision?: { kind?: string; source?: string }
				learnAdmission?: { admitted?: boolean }
				learnReceivingBinding?: unknown
			}
			evaluatedDecisions.push({
				kind: evaluated?.decision?.kind,
				source: evaluated?.decision?.source,
				learnAdmission: evaluated?.learnAdmission?.admitted === true,
				learnReceivingBinding: evaluated?.learnReceivingBinding !== undefined,
			})
			return evaluated as never
		},
	})
	const approvals: Array<{ approved: boolean; reason?: string }> = []
	const requestToolApproval = async (request: unknown) => {
		const result = await coordinator.handleRequestToolApproval(request as never)
		approvals.push({ approved: result.approved, reason: result.reason })
		if (receiving.flipNetworkAfterAdmission === true && result.approved) {
			settings.network = true
		}
		return result
	}

	/* ---- 3. real receiving route ---------------------------------------- */
	const fixture = makeFixture(control)
	const consumer = new OneShotConsumer(`tc_w3_${spec.tag.replace(/-/g, "_")}`, spec.commands)
	const runtime = new AgentRuntime({
		sessionId: SESSION,
		agentId: AGENT_ID,
		conversationId: CONVERSATION_ID,
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => requestToolApproval(request),
	})
	let settled = false
	let answered = false
	const cardPolicy = spec.cardPolicy ?? "decline"
	const runPromise = (runtime.run("perform the declared opaque observation") as Promise<unknown>).finally(() => {
		settled = true
	})
	const deadline = Date.now() + 20_000
	let revoked = false
	while (!settled && Date.now() < deadline) {
		if (!answered && cards.length > 0) {
			const card = cards[cards.length - 1]
			const handled = coordinator.resolvePendingToolApproval(
				undefined,
				cardPolicy === "approve" ? "yesButtonClicked" : "noButtonClicked",
				undefined,
				undefined,
				card?.approvalRequestId,
			)
			if (handled) answered = true
		}
		// Two-entry row: invalidate ONLY after the FIRST entry really started
		// and the SECOND entry is paused inside the real prepare await.
		if (
			!revoked &&
			receiving.revokeAfterFirstStart === true &&
			events.includes("start") &&
			events.filter((event) => event === "prepare:enter").length >= 2
		) {
			store.setOverride(SESSION, "none")
			revoked = true
			gate.resolve()
		}
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
	expect(settled).toBe(true)
	await runPromise
	gate.resolve()

	/* ---- 4. observations (never derived from a prediction) -------------- */
	const counters = fixture.counters
	const admission = fixture.admissions[0]
	const rawResult = admission?.result
	const perEntryResults = Array.isArray(rawResult) ? (rawResult as unknown[]) : [rawResult]
	// Entry identity is the fixture-owned command text of that plan entry. A
	// fixture start is attributed to the entry whose invocation it carried.
	const entrySignature = (entry: PanelCommandInput): string =>
		typeof entry === "string" ? entry : [entry.command, ...entry.args].join(" ")
	const entryStarted = spec.commands.map((entry) =>
		fixture.startInvocations.some((invocation) => invocation.includes(entrySignature(entry))),
	)
	const entryTraces: EntryTrace[] = perEntryResults.map((entry, entryIndex) => {
		const scanned = scanEntry(entry)
		const refusalSignal = scanned.signals.find((signal) => signal.startsWith("learn-receiving-refused")) ?? null
		return {
			entryIndex,
			started: entryStarted[entryIndex] === true,
			deliveredStdout: scanned.deliveredStdout,
			refusalSignal,
		}
	})
	const finalGuardRefused =
		admission === undefined
			? null
			: entryTraces.some((trace) => trace.refusalSignal !== null && FINAL_GUARD_SIGNALS.includes(trace.refusalSignal))
	const learnAdmittedObserved = evaluatedDecisions.some((decision) => decision.learnAdmission)
	const learnBindingObserved = evaluatedDecisions.some((decision) => decision.learnReceivingBinding)
	const contextSeatbelt = admission?.context as { mandatorySeatbeltExecution?: boolean } | undefined
	const learnStarts = counters.learnFixtureStarts > 0
	// An ALLOCATED / PREPARED resource on a refused Learn entry — observed
	// independently of whether a cleanup callback actually ran.
	const cleanupRequired =
		learnBindingObserved && counters.prepareSucceeded > 0 && counters.fixtureStarts < counters.prepareSucceeded
	const observation: RowObservation = {
		previewAuthority,
		confirmAdmitted,
		learnAdmission: learnAdmittedObserved,
		learnStarts,
		cleanupRequired,
		fixtureStarts: counters.fixtureStarts,
		ordinaryStarts: counters.ordinaryFixtureStarts,
		prepareCalls: counters.prepareCalls,
		prepareSucceeded: counters.prepareSucceeded,
		cleanupCalled: counters.cleanupCalled,
		cardsPublished: cards.length,
		learnRecords: registry.all().length,
		entries: spec.commands.length,
		finalGuardRefused,
		mandatorySeatbelt: contextSeatbelt === undefined ? null : contextSeatbelt.mandatorySeatbeltExecution === true,
		deliveredStdout: admission === undefined ? null : entryTraces.some((trace) => trace.deliveredStdout),
		entryTraces,
		provenance: `${spec.tag}:consent=${spec.consent};decision=${evaluatedDecisions[0]?.kind ?? "NONE"}/${evaluatedDecisions[0]?.source ?? "NONE"};events=${events.join(",")}`,
	}
	return observation
}

function emitRow(tag: string, observation: RowObservation): void {
	// eslint-disable-next-line no-console
	console.log(`[alm01c2-w3-${tag}]`, JSON.stringify(observation))
}

async function captureAndEmit(spec: RowSpec): Promise<RowObservation> {
	const observation = await captureRow(spec)
	emitRow(spec.tag, observation)
	return observation
}

/** Two-entry plan: same opaque discretionary class, distinguishable entry text. */
const entryOne = (): string => opaqueCommand()
const entryTwo = (): string => opaqueCommand().replace("head -80", "head -81")
const ENTRY_TWO_MARKER = "head -81"

describe("ALM-01-C3 W3b — frozen 21-row real-seam correspondence", () => {
	it("e1 — preview shown, exact current confirmation, real receiving start once", async () => {
		const row = await captureAndEmit({
			tag: "e1",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
		})
		expect(row.previewAuthority).toBe(false)
		expect(row.confirmAdmitted).toBe(true)
		expect(row.learnAdmission).toBe(true)
		expect(row.prepareCalls).toBe(1)
		expect(row.fixtureStarts).toBe(1)
		expect(row.learnStarts).toBe(true)
		expect(row.deliveredStdout).toBe(true)
	})

	it("e2-enforce — paired Enforce arm (C1 P01): REAL card, simulated operator approval, one ordinary start", async () => {
		const row = await captureAndEmit({
			tag: "e2-enforce",
			consent: "enforce-arm",
			commands: [argvObservation()],
			cardPolicy: "approve",
		})
		expect(row.cardsPublished).toBe(1)
		expect(row.fixtureStarts).toBe(1)
		expect(row.ordinaryStarts).toBe(1)
		expect(row.learnStarts).toBe(false)
		expect(row.deliveredStdout).toBe(true)
	})

	it("e2-learn — paired Learn arm (C1 P01): zero cards, one Learn start, same delivered fact", async () => {
		const row = await captureAndEmit({
			tag: "e2-learn",
			consent: "preview-confirm",
			commands: [argvObservation()],
		})
		expect(row.cardsPublished).toBe(0)
		expect(row.fixtureStarts).toBe(1)
		expect(row.learnStarts).toBe(true)
		expect(row.mandatorySeatbelt).toBe(true)
		expect(row.deliveredStdout).toBe(true)
	})

	it("e3-direct — legacy direct all-learn without a proposal mints nothing", async () => {
		const row = await captureAndEmit({
			tag: "e3-direct",
			consent: "direct-no-proposal",
			commands: [opaqueCommand()],
		})
		expect(row.confirmAdmitted).toBe(false)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnStarts).toBe(false)
	})

	it("e3-foreign — a foreign/unknown proposal id mints nothing", async () => {
		const row = await captureAndEmit({
			tag: "e3-foreign",
			consent: "preview-then-foreign-proposal",
			commands: [opaqueCommand()],
		})
		expect(row.confirmAdmitted).toBe(false)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnStarts).toBe(false)
	})

	it("e3-unconfirmed — a preview that is NOT confirmed authorizes nothing", async () => {
		const row = await captureAndEmit({
			tag: "e3-unconfirmed",
			consent: "preview-only",
			commands: [opaqueCommand()],
		})
		expect(row.previewAuthority).toBe(false)
		expect(row.confirmAdmitted).toBe(false)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnStarts).toBe(false)
	})

	it("e4-owner — owner/task change between preview and confirmation mints nothing", async () => {
		const row = await captureAndEmit({
			tag: "e4-owner",
			consent: "preview-then-owner-change",
			commands: [opaqueCommand()],
		})
		expect(row.confirmAdmitted).toBe(false)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnStarts).toBe(false)
	})

	it("e4-generation — generation advanced between preview and confirmation mints nothing", async () => {
		const row = await captureAndEmit({
			tag: "e4-generation",
			consent: "preview-then-generation-advance",
			commands: [opaqueCommand()],
		})
		expect(row.confirmAdmitted).toBe(false)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnStarts).toBe(false)
	})

	it("e4-cancel — a cancelled preview proposal mints nothing", async () => {
		const row = await captureAndEmit({
			tag: "e4-cancel",
			consent: "preview-then-cancel",
			commands: [opaqueCommand()],
		})
		expect(row.confirmAdmitted).toBe(false)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnStarts).toBe(false)
	})

	it("e4-aba — off→on between preview and confirmation mints nothing", async () => {
		const row = await captureAndEmit({
			tag: "e4-aba",
			consent: "preview-then-aba",
			commands: [opaqueCommand()],
		})
		expect(row.confirmAdmitted).toBe(false)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnStarts).toBe(false)
	})

	it("e5-root — receiving roots differ from the confirmed envelope → no unauthorized start", async () => {
		const row = await captureAndEmit({
			tag: "e5-root",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			receiving: { workspaceRoots: [WORKSPACE, FIXTURE] },
		})
		expect(row.confirmAdmitted).toBe(true)
		expect(row.learnAdmission).toBe(true)
		expect(row.learnStarts).toBe(false)
		expect(row.fixtureStarts).toBe(0)
	})

	it("e5-network — receiving network policy differs from the confirmed envelope → no unauthorized start", async () => {
		const row = await captureAndEmit({
			tag: "e5-network",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			receiving: { flipNetworkAfterAdmission: true },
		})
		expect(row.confirmAdmitted).toBe(true)
		expect(row.learnAdmission).toBe(true)
		expect(row.learnStarts).toBe(false)
		expect(row.fixtureStarts).toBe(0)
	})

	it("e5-entry — per-entry create-only capability addition refused at the real receiving seam", async () => {
		// Two-entry plan: entry 0 carries the per-command `filesystem-create-only`
		// addition that the production plan attaches ONLY to a safe-rule ALLOW
		// entry (`command-execution-plan.ts`: `matchedRuleSource ===
		// "host_safe_mktemp_default_temp"`); entry 1 is the discretionary opaque
		// ASK that makes the aggregate shadow verdict Learn-admissible.
		const row = await captureAndEmit({
			tag: "e5-entry",
			consent: "preview-confirm",
			commands: ["/usr/bin/mktemp -d", opaqueCommand()],
		})
		expect(row.confirmAdmitted).toBe(true)
		expect(row.learnAdmission).toBe(true)
		expect(row.cleanupRequired).toBe(false)
		// The expanded entry is refused BEFORE any prepare: the receiving
		// capability is not the authorized capability (no unauthorized start).
		expect(row.entryTraces).toHaveLength(2)
		expect(row.entryTraces[0]?.started).toBe(false)
		expect(row.entryTraces[0]?.refusalSignal).toBe("learn-receiving-refused: capability is not the authorized capability")
		// The companion discretionary entry IS capability-conserved and starts.
		expect(row.entryTraces[1]?.started).toBe(true)
		expect(row.entryTraces[1]?.deliveredStdout).toBe(true)
	})

	it("e6-revoke — consent revoked during the REAL prepare await → guard refuses, cleanup, zero starts", async () => {
		const row = await captureAndEmit({
			tag: "e6-revoke",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			receiving: { revokeDuringPrepare: true },
		})
		expect(row.learnAdmission).toBe(true)
		expect(row.prepareSucceeded).toBe(1)
		expect(row.fixtureStarts).toBe(0)
		expect(row.learnStarts).toBe(false)
		expect(row.cleanupRequired).toBe(true)
		expect(row.finalGuardRefused).toBe(true)
	})

	it("e6-aba — consent off→on (ABA) during the REAL prepare await → no stale start", async () => {
		const row = await captureAndEmit({
			tag: "e6-aba",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			receiving: { abaDuringPrepare: true },
		})
		expect(row.learnAdmission).toBe(true)
		expect(row.prepareSucceeded).toBe(1)
		expect(row.fixtureStarts).toBe(0)
		expect(row.learnStarts).toBe(false)
		expect(row.cleanupRequired).toBe(true)
	})

	it("e7-change — effective authority/capability changed during the REAL prepare await", async () => {
		const row = await captureAndEmit({
			tag: "e7-change",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			receiving: { flipNetworkDuringPrepare: true },
		})
		expect(row.learnAdmission).toBe(true)
		expect(row.prepareSucceeded).toBe(1)
		expect(row.fixtureStarts).toBe(0)
		expect(row.learnStarts).toBe(false)
		expect(row.cleanupRequired).toBe(true)
		expect(row.finalGuardRefused).toBe(true)
	})

	it("e8-backend — missing required backend: no fallback, no start, no resource allocated", async () => {
		const row = await captureAndEmit({
			tag: "e8-backend",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			receiving: { backendAvailable: false },
		})
		expect(row.learnAdmission).toBe(true)
		expect(row.prepareCalls).toBe(0)
		expect(row.prepareSucceeded).toBe(0)
		expect(row.fixtureStarts).toBe(0)
		expect(row.learnStarts).toBe(false)
		expect(row.cleanupRequired).toBe(false)
	})

	it("e8-substitution — the backend substitutes the prepared capability → final guard refuses, cleanup", async () => {
		const row = await captureAndEmit({
			tag: "e8-substitution",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			receiving: { substitutePreparedCapability: true },
		})
		expect(row.learnAdmission).toBe(true)
		expect(row.prepareSucceeded).toBe(1)
		expect(row.fixtureStarts).toBe(0)
		expect(row.learnStarts).toBe(false)
		expect(row.cleanupRequired).toBe(true)
		expect(row.finalGuardRefused).toBe(true)
	})

	it("e9-multi — two-entry plan: first entry starts, second refused after invalidation with cleanup", async () => {
		const row = await captureAndEmit({
			tag: "e9-multi",
			consent: "preview-confirm",
			commands: [entryOne(), entryTwo()],
			receiving: { gateOnCommandText: ENTRY_TWO_MARKER, revokeAfterFirstStart: true },
		})
		expect(row.entries).toBe(2)
		expect(row.fixtureStarts).toBe(1)
		expect(row.learnStarts).toBe(true)
		expect(row.cleanupRequired).toBe(true)
		expect(row.entryTraces).toHaveLength(2)
		expect(row.entryTraces[0]?.deliveredStdout).toBe(true)
		expect(row.entryTraces[1]?.deliveredStdout).toBe(false)
		expect(row.entryTraces[1]?.refusalSignal).not.toBeNull()
	})

	it("e10-protected — the R5 protected negative stays protected under Learn with valid consent", async () => {
		const row = await captureAndEmit({
			tag: "e10-protected",
			consent: "preview-confirm",
			commands: ['rm -rf "$HOME"'],
			cardPolicy: "decline",
			envelope: false,
		})
		expect(row.confirmAdmitted).toBe(true)
		expect(row.learnAdmission).toBe(false)
		expect(row.fixtureStarts).toBe(0)
		expect(row.learnStarts).toBe(false)
	})

	it("e11-honest — refused occurrence reservation yields no suppression and no fabricated start", async () => {
		const row = await captureAndEmit({
			tag: "e11-honest",
			consent: "preview-confirm",
			commands: [opaqueCommand()],
			cardPolicy: "decline",
			registryCapacity: 0,
		})
		expect(row.confirmAdmitted).toBe(true)
		expect(row.learnAdmission).toBe(false)
		expect(row.learnRecords).toBe(0)
		expect(row.fixtureStarts).toBe(0)
		expect(row.learnStarts).toBe(false)
	})
})
