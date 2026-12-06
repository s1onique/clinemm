/**
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W1) — CONNECTED activation
 * authority discriminator.
 *
 * WHAT THIS EXERCISES (production seams only, nothing re-implemented):
 *
 *   buildSessionConfig()                    <-- the REAL configuration builder the
 *                                               production session-config builder
 *                                               delegates to
 *   SdkTaskStartCoordinator.initTask()      <-- the REAL task-start coordinator
 *                                               (identity allocation + binding)
 *   attachTaskWorkLedgerForStartedSession() <-- the REAL started-session identity
 *                                               boundary that VscodeSessionHost
 *                                               calls from prepareStartSessionInput
 *   SidecarTWLSnapshotStore                 <-- the REAL durable ledger
 *
 * The production PLAN-to-ACT transition is `sdk-mode-coordinator`: it rebuilds
 * the SAME session id and passes that id INTO the config builder
 * (`sessionConfigBuilder.build({ cwd, mode, sessionId: oldSessionId })`), then
 * sets `config.sessionId = oldSessionId` and replaces the runtime. That is the
 * exact shape reproduced here.
 *
 * WITNESSES (ACT W1):
 *   A  previously bound TWL ON, later configuration resolves TWL OFF, no durable
 *      ledger, R2 requested;
 *   B  previously bound TWL OFF, later configuration resolves TWL ON, no durable
 *      ledger, R2 requested;
 *   C  same TWL setting, conflicting semantic-attestation settings before
 *      initialization;
 *   D  a pending activation decision at the existing capacity boundary;
 *   E  PLAN-to-ACT with the same and with a different configured model.
 *
 * Every witness RECORDS the policy consumed at each seam and then asserts the
 * conservation invariants, so a divergence is visible as data, not as prose.
 *
 * EVIDENCE CLASS: structural — production seams plus the real filesystem.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { CoreSessionConfig } from "@cline/core"
import * as LlmsModels from "@cline/llms"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
	const providerSettingsManager = {
		getFilePath: vi.fn(() => join(tempDir, "settings", "providers.json")),
		getLastUsedProviderSettings: vi.fn(() => undefined),
		getProviderSettings: vi.fn((_providerId?: string) => undefined),
		saveProviderSettings: vi.fn(),
	}

	return {
		getDistinctId: vi.fn(() => "test-distinct-id"),
		getProviderSettingsManager: vi.fn(() => providerSettingsManager),
		providerSettingsManager,
		stateManager: {
			getApiConfiguration: vi.fn(() => ({})),
			getGlobalSettingsKey: vi.fn((key: string): unknown => (key === "mode" ? "act" : undefined)),
			setGlobalStateBatch: vi.fn(),
			setGlobalState: vi.fn(),
			setSecret: vi.fn(),
		},
	}
})

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => mocks.stateManager,
	},
}))

vi.mock("@/services/logging/distinctId", () => ({
	getDistinctId: mocks.getDistinctId,
}))

vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: mocks.getProviderSettingsManager,
}))

vi.mock("@shared/services/Logger", () => ({
	Logger: {
		debug: vi.fn(),
		log: vi.fn(),
		// Surfaced: a swallowed coordinator error would otherwise look like
		// "the session start never reached the identity boundary".
		warn: (message: string, ...rest: unknown[]) => console.warn(message, ...rest),
		error: (message: string, ...rest: unknown[]) => console.error(message, ...rest),
	},
}))

import { resolveSessionDataDir } from "@cline/shared/storage"
import {
	buildSessionConfig,
	buildStartSessionInput,
	createHistoryItemFromSession,
	type SessionConfigInput,
} from "../cline-session-factory"
import { SdkTaskStartCoordinator, type SdkTaskStartCoordinatorOptions } from "../sdk-task-start-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	type EffectiveExecutionPolicy,
	peekSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const MINIMAX_PROVIDER = "minimax"
const MINIMAX_MODEL = "MiniMax-M3.1-Flash"
const INCUMBENT_PROVIDER = "anthropic"
const INCUMBENT_MODEL = "claude-sonnet-4-6"

const PLAN_PROMPT = "Plan the deterministic amount parser and its contract documentation"

const SESSION_A = "activation-authority-a"
const SESSION_B = "activation-authority-b"
const SESSION_C = "activation-authority-c"
const SESSION_D = "activation-authority-d"

const SWITCHES = ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_SEMANTIC_ATTESTATION", "CLINE_BOUNDED_OBJECTIVE_DOGFOOD"] as const

const ALL_SESSIONS = [SESSION_A, SESSION_B, SESSION_C, SESSION_D]

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINE_SESSION_DATA_DIR: process.env.CLINE_SESSION_DATA_DIR,
	CLINE_GLOBAL_SETTINGS_PATH: process.env.CLINE_GLOBAL_SETTINGS_PATH,
	CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	CLINE_BOUNDED_OBJECTIVE_DOGFOOD: process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD,
}

let tempDir = ""
let root = ""
let workspace = ""

// ---------------------------------------------------------------------------
// Recording harness
// ---------------------------------------------------------------------------

/**
 * What one ACTIVATION actually consumed.
 *
 * `configurationResolution` is the reference the activation's OWN configuration
 * implies (the same inputs the builder resolves from: the effective provider /
 * model identity plus the read-only environment). It is NOT a seam: it is the
 * comparison basis for the seam values recorded next to it.
 */
interface ActivationRecord {
	readonly label: string
	readonly sessionId: string
	readonly mode: "act" | "plan"
	readonly providerId: string
	readonly modelId: string
	/** Policy the activation's configuration implies. */
	configurationResolution: EffectiveExecutionPolicy
	/** TWL/R2 mutual-exclusion outcome on the built config. */
	r2PolicyPresent: boolean
	/** Pending decision in force for the session id immediately after the build. */
	pendingAfterBuild?: EffectiveExecutionPolicy
	/** Started-session identity boundary outcome. */
	attached: boolean
	completionPolicy?: string
	/** TWL completion requirement still held after the boundary (undefined = none). */
	completionHold?: string | { readonly terminate: true; readonly reason: string }
	/** A durable ledger file exists for the session. */
	durableLedger: boolean
}

function configureModel(providerId: string, modelId: string): void {
	mocks.stateManager.getApiConfiguration.mockReturnValue({
		actModeApiProvider: providerId,
		actModeApiModelId: modelId,
		planModeApiProvider: providerId,
		planModeApiModelId: modelId,
		apiKey: "test-key",
		minimaxApiKey: "test-key",
		minimaxCnApiKey: "test-key",
	} as never)
}

/** The REAL started-session identity boundary, shaped like prepareStartSessionInput. */
async function attachAtIdentityBoundary(config: CoreSessionConfig, objective: string | null) {
	const sessionId = config.sessionId?.trim()
	if (!sessionId) return { attached: false as const }
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: config.mode === "plan" ? "plan" : "act",
		workspaceRoots: config.cwd ? [config.cwd] : undefined,
		providerId: config.providerId,
		modelId: config.modelId,
	})
	return {
		attached: binding !== null,
		completionPolicy: binding?.projection().completionPolicy,
		completionHold: await taskWorkLedgerCompletionGate(sessionId),
	}
}

function recordBuild(
	label: string,
	mode: "act" | "plan",
	config: CoreSessionConfig,
	extra: { r2PolicyPresent?: boolean; pendingAfterBuild?: EffectiveExecutionPolicy } = {},
): ActivationRecord {
	return {
		label,
		sessionId: config.sessionId ?? "",
		mode,
		providerId: config.providerId,
		modelId: config.modelId,
		configurationResolution: resolveEffectiveExecutionPolicy({
			providerId: config.providerId,
			modelId: config.modelId,
		}),
		r2PolicyPresent: extra.r2PolicyPresent === true,
		pendingAfterBuild: extra.pendingAfterBuild,
		attached: false,
		durableLedger: false,
	}
}

function finalize(
	record: ActivationRecord,
	outcome: {
		attached: boolean
		completionPolicy?: string
		completionHold?: string | { readonly terminate: true; readonly reason: string }
	},
): ActivationRecord {
	const sessionId = record.sessionId
	return {
		...record,
		attached: outcome.attached,
		completionPolicy: outcome.completionPolicy,
		completionHold: outcome.completionHold,
		durableLedger: sessionId.length > 0 && existsSync(twlSnapshotPath(resolveSessionDataDir(), sessionId)),
	}
}

/**
 * A FRESH activation driven by the REAL task-start coordinator.
 *
 * `sessionConfigBuilder.build` delegates to the REAL `buildSessionConfig`, and
 * `startNewSession` performs the REAL identity-boundary attachment (exactly what
 * `VscodeSessionHost.prepareStartSessionInput` does) before returning.
 */
async function startFreshActivation(input: {
	label: string
	mode: "act" | "plan"
	providerId: string
	modelId: string
	prompt: string
}): Promise<{ record: ActivationRecord; sessionId: string }> {
	configureModel(input.providerId, input.modelId)
	mocks.stateManager.getGlobalSettingsKey.mockImplementation((key: string): unknown =>
		key === "mode" ? input.mode : undefined,
	)

	let captured: ActivationRecord | undefined

	const options = {
		stateManager: mocks.stateManager,
		sessions: {
			startNewSession: async (startInput: { config: CoreSessionConfig }) => {
				const config = startInput.config
				const pendingAfterBuild = peekSessionExecutionPolicy(config.sessionId)
				const base = recordBuild(input.label, input.mode, config, {
					r2PolicyPresent: config.boundedObjectivePolicy !== undefined,
					pendingAfterBuild,
				})
				// VscodeSessionHost.prepareStartSessionInput: a fresh task start carries
				// the user's prompt.
				captured = finalize(base, await attachAtIdentityBoundary(config, input.prompt))
				return {
					status: "started" as const,
					startResult: { sessionId: config.sessionId ?? "" },
					sdkHost: { send: vi.fn() },
				}
			},
			fireAndForgetSend: vi.fn(),
			trackSessionStart: <T>(operation: () => Promise<T>) => operation(),
		},
		messages: {
			appendAndEmit: vi.fn(),
			emitSessionEvents: vi.fn(),
		},
		taskHistory: {
			findHistoryItem: vi.fn(() => undefined),
			updateTaskHistory: vi.fn(async () => []),
			updateTaskHistoryItem: vi.fn(async () => undefined),
		},
		sessionConfigBuilder: {
			build: async (buildInput: SessionConfigInput) =>
				buildSessionConfig({
					...buildInput,
					cwd: buildInput.cwd || workspace,
				}),
		},
		buildStartSessionInput,
		createHistoryItemFromSession,
		setTurnPhase: vi.fn(),
		resolveSessionAutoApprovalOverride: () => "none" as const,
		clearTask: vi.fn(async () => undefined),
		clearTaskForOperation: vi.fn(async () => undefined),
		taskOperationFence: new TaskOperationFence(),
		setTask: vi.fn(),
		onAskResponse: vi.fn(async () => undefined),
		onCancelTask: vi.fn(async () => undefined),
		getWorkspaceRoot: vi.fn(async () => workspace),
		createTempSessionHost: vi.fn(async () => ({
			readMessages: vi.fn(async () => []),
			dispose: vi.fn(async () => undefined),
		})),
		loadInitialMessages: vi.fn(async () => undefined),
		resolveContextMentions: vi.fn(async (text: string) => text),
		isClineManagedProviderActive: vi.fn(() => false),
		emitClineAuthError: vi.fn(),
		captureProviderApiError: vi.fn(),
		postStateToWebview: vi.fn(async () => undefined),
	} as unknown as SdkTaskStartCoordinatorOptions

	const coordinator = new SdkTaskStartCoordinator(options)
	const sessionId = await coordinator.initTask(input.prompt)
	if (!captured) throw new Error(`${input.label}: the session start never reached the identity boundary`)
	return { record: captured, sessionId: sessionId ?? captured.sessionId }
}

/**
 * A REBUILD activation of an existing session — the exact shape
 * `sdk-mode-coordinator` produces: the config builder receives the EXISTING
 * session id and the new mode, and the start input carries that id.
 */
async function rebuildActivation(input: {
	label: string
	sessionId: string
	mode: "act" | "plan"
	providerId: string
	modelId: string
	/** The start input's prompt (absent for a plain mode rebuild). */
	prompt?: string
}): Promise<ActivationRecord> {
	configureModel(input.providerId, input.modelId)
	mocks.stateManager.getGlobalSettingsKey.mockImplementation((key: string): unknown =>
		key === "mode" ? input.mode : undefined,
	)

	const config = await buildSessionConfig({
		cwd: workspace,
		mode: input.mode,
		sessionId: input.sessionId,
		sessionAutoApprovalOverride: "none",
	})
	config.sessionId = input.sessionId
	const pendingAfterBuild = peekSessionExecutionPolicy(input.sessionId)
	const base = recordBuild(input.label, input.mode, config, {
		r2PolicyPresent: config.boundedObjectivePolicy !== undefined,
		pendingAfterBuild,
	})
	const outcome = await attachAtIdentityBoundary(config, input.prompt ?? null)
	return finalize(base, outcome)
}

function expectOneRecoveryArchitecture(record: ActivationRecord): void {
	// R2 (the bounded-objective predecessor) and the Task Work Ledger must never
	// own one execution activation, and a TWL REQUIREMENT counts: a held
	// completion while R2 runs is two authorities for one activation.
	const twlOwnsActivation = record.attached || record.completionHold !== undefined
	expect({ label: record.label, r2: record.r2PolicyPresent, twl: twlOwnsActivation }).toEqual({
		label: record.label,
		r2: record.r2PolicyPresent,
		twl: !record.r2PolicyPresent,
	})
}

// ---------------------------------------------------------------------------
// Fixture
// ---------------------------------------------------------------------------

beforeEach(() => {
	tempDir = mkdtempSync(join(tmpdir(), "twl-activation-authority-"))
	root = join(tempDir, "home")
	workspace = join(root, "workspace")
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINE_SESSION_DATA_DIR = join(root, ".cline", "data", "sessions")
	process.env.CLINE_DATA_DIR = join(root, ".cline", "data")
	process.env.CLINE_GLOBAL_SETTINGS_PATH = join(root, ".cline", "global-settings.json")
	// The ACT's precondition: NO activation switches.
	delete process.env.CLINEMM_TASK_WORK_LEDGER
	delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	// R2 is requested for the divergence witnesses.
	process.env.CLINE_BOUNDED_OBJECTIVE_DOGFOOD = "1"
	vi.clearAllMocks()
	LlmsModels.resetRegistry()
	configureModel(INCUMBENT_PROVIDER, INCUMBENT_MODEL)
	mocks.stateManager.getGlobalSettingsKey.mockImplementation((key: string): unknown => (key === "mode" ? "act" : undefined))
	mocks.providerSettingsManager.getProviderSettings.mockReturnValue(undefined)
	mocks.getProviderSettingsManager.mockImplementation(() => mocks.providerSettingsManager)
})

afterEach(() => {
	for (const sessionId of ALL_SESSIONS) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that failed closed must not mask the assertion.
		}
		clearSessionExecutionPolicy(sessionId)
	}
	if (tempDir.length > 0) rmSync(tempDir, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
	process.env.CLINE_GLOBAL_SETTINGS_PATH = envSnapshot.CLINE_GLOBAL_SETTINGS_PATH
	if (envSnapshot.CLINE_SESSION_DATA_DIR === undefined) delete process.env.CLINE_SESSION_DATA_DIR
	else process.env.CLINE_SESSION_DATA_DIR = envSnapshot.CLINE_SESSION_DATA_DIR
	for (const key of SWITCHES) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
})

// ---------------------------------------------------------------------------
// W1 — connected activation witnesses
// ---------------------------------------------------------------------------

describe("W1 — connected activation authority", () => {
	it("A — previously bound TWL ON, later configuration resolves TWL OFF, no durable ledger: ONE architecture", async () => {
		// A previous activation of this session id was resolved ON by the model
		// default (the PLAN activation below), and it never established a durable
		// ledger: PLAN mode owns no execution quantum.
		const plan = await startFreshActivation({
			label: "A/plan (minimax default ON)",
			mode: "plan",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
			prompt: PLAN_PROMPT,
		})
		expect(plan.record.configurationResolution.taskWorkLedger.enabled).toBe(true)
		expect(plan.record.attached).toBe(false)
		expect(plan.record.durableLedger).toBe(false)

		// The ACT activation runs a DIFFERENT configured model that resolves TWL
		// OFF, and it supplies the objective at the boundary.
		const act = await rebuildActivation({
			label: "A/act (incumbent model OFF)",
			sessionId: plan.sessionId,
			mode: "act",
			providerId: INCUMBENT_PROVIDER,
			modelId: INCUMBENT_MODEL,
			prompt: PLAN_PROMPT,
		})
		expect(act.configurationResolution.taskWorkLedger.enabled).toBe(false)
		expect(act.r2PolicyPresent).toBe(true)

		// The ACT activation's own configuration is the authority: no ledger, no
		// TWL completion requirement, R2 governs alone.
		expect(act.attached).toBe(false)
		expect(act.completionPolicy).toBeUndefined()
		expect(act.completionHold).toBeUndefined()
		expect(act.durableLedger).toBe(false)
		expectOneRecoveryArchitecture(act)
	})

	it("B — previously bound TWL OFF, later configuration resolves TWL ON, no durable ledger: ONE architecture", async () => {
		const plan = await startFreshActivation({
			label: "B/plan (incumbent model OFF)",
			mode: "plan",
			providerId: INCUMBENT_PROVIDER,
			modelId: INCUMBENT_MODEL,
			prompt: PLAN_PROMPT,
		})
		expect(plan.record.configurationResolution.taskWorkLedger.enabled).toBe(false)
		expect(plan.record.durableLedger).toBe(false)

		const act = await rebuildActivation({
			label: "B/act (minimax default ON)",
			sessionId: plan.sessionId,
			mode: "act",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		expect(act.configurationResolution.taskWorkLedger.enabled).toBe(true)

		// The model default applies to the ACT activation: the ledger owns the
		// activation and R2 is suppressed — never both.
		expect(act.attached).toBe(true)
		expect(act.completionPolicy).toBe("semantic_attestation_authorized")
		expect(act.r2PolicyPresent).toBe(false)
		expectOneRecoveryArchitecture(act)
	})

	it("C — conflicting semantic-attestation settings before initialization follow the ACT configuration", async () => {
		// Previously bound: TWL ON *and* semantic attestation ON.
		const plan = await startFreshActivation({
			label: "C/plan (semantic attestation ON)",
			mode: "plan",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
			prompt: PLAN_PROMPT,
		})
		expect(plan.record.configurationResolution.semanticAttestation.enabled).toBe(true)

		// The ACT activation keeps TWL enabled but EXPLICITLY disables semantic
		// attestation before any ledger exists.
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "0"
		const act = await rebuildActivation({
			label: "C/act (semantic attestation OFF)",
			sessionId: plan.sessionId,
			mode: "act",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		expect(act.configurationResolution.taskWorkLedger.enabled).toBe(true)
		expect(act.configurationResolution.semanticAttestation).toEqual({ enabled: false, source: "environment" })

		// The initialized ledger carries the ACT activation's completion policy.
		expect(act.attached).toBe(true)
		expect(act.completionPolicy).toBe("host_verification_only")
		expectOneRecoveryArchitecture(act)
	})
})

describe("W1 — capacity boundary and model selection", () => {
	it("D — a pending activation decision survives unrelated bindings at the capacity boundary", async () => {
		const plan = await startFreshActivation({
			label: "D/plan (minimax default ON)",
			mode: "plan",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
			prompt: PLAN_PROMPT,
		})

		// The decision this activation actually owns, captured by IDENTITY.
		const pendingBeforePressure = peekSessionExecutionPolicy(plan.sessionId)
		expect(pendingBeforePressure).toBeDefined()
		expect(pendingBeforePressure?.taskWorkLedger.enabled).toBe(true)

		// More unrelated activations allocate session ids than the handoff held
		// while this session's decision was still pending.
		const minimaxPolicy = resolveEffectiveExecutionPolicy({
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		const unrelated: string[] = []
		for (let index = 0; index < 300; index += 1) {
			const id = `activation-authority-unrelated-${index}`
			unrelated.push(id)
			bindSessionExecutionPolicy(id, minimaxPolicy)
		}
		try {
			// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (W0): retention is
			// asserted BEFORE rebuilding or re-resolving anything. Asserting only the
			// post-rebuild outcome cannot discriminate, because the ACT activation
			// resolves the SAME model default and would silently re-decide it.
			expect(peekSessionExecutionPolicy(plan.sessionId)).toBe(pendingBeforePressure)

			// The ACT activation still consumes ITS OWN decision: the objective handed
			// off by the PLAN activation is retained for the activation that actually
			// owns the execution quantum.
			const act = await rebuildActivation({
				label: "D/act (same model ON)",
				sessionId: plan.sessionId,
				mode: "act",
				providerId: MINIMAX_PROVIDER,
				modelId: MINIMAX_MODEL,
			})
			expect(act.attached).toBe(true)
			expect(act.completionPolicy).toBe("semantic_attestation_authorized")
			expectOneRecoveryArchitecture(act)
		} finally {
			for (const id of unrelated) clearSessionExecutionPolicy(id)
		}
	})

	it("E — PLAN-to-ACT conserves ONE decision with the same model selection", async () => {
		const plan = await startFreshActivation({
			label: "E/plan (minimax)",
			mode: "plan",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
			prompt: PLAN_PROMPT,
		})
		expect(plan.record.attached).toBe(false)

		const act = await rebuildActivation({
			label: "E/act (minimax)",
			sessionId: plan.sessionId,
			mode: "act",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		expect(act.attached).toBe(true)
		expect(act.completionPolicy).toBe("semantic_attestation_authorized")
		// A live ledger with outstanding work legitimately holds completion; what
		// must never happen is the "requested without objective" hold (which would
		// mean the activation could never initialize).
		expect(act.completionHold ?? "").not.toContain("requested_without_objective")
		expect(act.durableLedger).toBe(true)
		expectOneRecoveryArchitecture(act)
	})

	it("E' — a fresh ACT activation establishes its own durable authority (control)", async () => {
		const fresh = await startFreshActivation({
			label: "E'/fresh act (minimax)",
			mode: "act",
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
			prompt: PLAN_PROMPT,
		})
		expect(fresh.record.attached).toBe(true)
		expect(fresh.record.completionPolicy).toBe("semantic_attestation_authorized")
		expect(fresh.record.r2PolicyPresent).toBe(false)
		expect(fresh.record.durableLedger).toBe(true)
		expectOneRecoveryArchitecture(fresh.record)

		// A rebuild of the SAME session under a model that resolves TWL OFF must
		// conserve the durable authority and its committed completion policy.
		const rebuilt = await rebuildActivation({
			label: "E'/rebuild (incumbent model OFF)",
			sessionId: fresh.sessionId,
			mode: "act",
			providerId: INCUMBENT_PROVIDER,
			modelId: INCUMBENT_MODEL,
		})
		expect(rebuilt.configurationResolution.taskWorkLedger.enabled).toBe(false)
		expect(rebuilt.r2PolicyPresent).toBe(false)
		expect(rebuilt.attached).toBe(true)
		expect(rebuilt.completionPolicy).toBe("semantic_attestation_authorized")
		expect(getTaskWorkLedgerBinding(fresh.sessionId)).toBeDefined()
	})
})

describe("W3 — conservation controls", () => {
	it("F — an established incumbent ACT session is not given a replacement authority by a later rebuild", async () => {
		// A FRESH ACT activation on a model with no execution defaults establishes
		// the incumbent authority (no ledger) for this session id.
		const fresh = await startFreshActivation({
			label: "F/fresh act (incumbent model OFF)",
			mode: "act",
			providerId: INCUMBENT_PROVIDER,
			modelId: INCUMBENT_MODEL,
			prompt: PLAN_PROMPT,
		})
		expect(fresh.record.attached).toBe(false)
		expect(fresh.record.r2PolicyPresent).toBe(true)
		expect(fresh.record.durableLedger).toBe(false)

		// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (W0): the established
		// incumbent authority must survive INTERVENING capacity pressure. Allocating
		// unrelated sessions is not a lifecycle event for this session, so it must
		// not be able to evict the decision that governs it.
		const establishedBeforePressure = peekSessionExecutionPolicy(fresh.sessionId)
		expect(establishedBeforePressure).toBeDefined()
		expect(establishedBeforePressure?.taskWorkLedger.enabled).toBe(false)
		const unrelatedPolicy = resolveEffectiveExecutionPolicy({
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		const unrelated: string[] = []
		for (let index = 0; index < 300; index += 1) {
			const id = `activation-authority-f-unrelated-${index}`
			unrelated.push(id)
			bindSessionExecutionPolicy(id, unrelatedPolicy)
		}
		try {
			// Retention is asserted BEFORE the model-default rebuild.
			expect(peekSessionExecutionPolicy(fresh.sessionId)).toBe(establishedBeforePressure)

			// A later rebuild of the SAME session under a TWL-default model (the
			// production provider-change / mode-change path) must CONSERVE that
			// established authority: the session must not silently acquire the ledger
			// mid-session.
			const rebuilt = await rebuildActivation({
				label: "F/rebuild (minimax default ON)",
				sessionId: fresh.sessionId,
				mode: "act",
				providerId: MINIMAX_PROVIDER,
				modelId: MINIMAX_MODEL,
			})
			expect(rebuilt.attached).toBe(false)
			expect(rebuilt.durableLedger).toBe(false)
			expect(rebuilt.r2PolicyPresent).toBe(true)
			expectOneRecoveryArchitecture(rebuilt)
		} finally {
			for (const id of unrelated) clearSessionExecutionPolicy(id)
		}
	})

	it("activates every configured MiniMax routing and leaves other models unchanged", () => {
		for (const providerId of ["minimax", "minimax-cn", "minimax-coding-plan", "minimax-cn-coding-plan"]) {
			const policy = resolveEffectiveExecutionPolicy({ providerId, modelId: MINIMAX_MODEL })
			expect({ providerId, ...policy.taskWorkLedger }).toEqual({
				providerId,
				enabled: true,
				source: "model_configuration_default",
			})
			expect(policy.semanticAttestation.enabled).toBe(true)
		}
		// Full MiniMax M3 and an unrelated model keep the disabled fallback.
		for (const identity of [
			{ providerId: MINIMAX_PROVIDER, modelId: "MiniMax-M3" },
			{ providerId: INCUMBENT_PROVIDER, modelId: INCUMBENT_MODEL },
		]) {
			expect(resolveEffectiveExecutionPolicy(identity).taskWorkLedger).toEqual({
				enabled: false,
				source: "disabled_default",
			})
		}
	})
})
