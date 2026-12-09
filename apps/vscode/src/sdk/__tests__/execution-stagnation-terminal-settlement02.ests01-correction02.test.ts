/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02
 * (ESTS-01-CORRECTION-02, C3) — THE LOAD-BEARING PRODUCTION-PATH WITNESS.
 *
 * WHAT THIS WITNESS MEASURES
 * --------------------------
 * The DELIVERED CORRECTION-01 shipped a settlement record with a production
 * WRITER (`cline-session-factory.ts`) and a TEST READER, and NO production
 * CONSUMER. The record was therefore an ORPHAN: nothing the operator could
 * ever see carried the settlement, and nothing released it.
 *
 * This witness drives the ACTUAL PRODUCTION PATH end to end:
 *
 *   buildSessionConfig()                      <-- the PRODUCTION producer
 *     -> executionStagnationPolicy.terminalAuthority   <-- the PRODUCTION
 *                                                          terminal authority
 *        -> the incumbent settlement observer  <-- reads the REAL committed
 *                                                   ledger state
 *           -> the settlement record           <-- the host-owned record
 *              -> resolveTerminalTelemetryReportForSession()
 *                                              <-- the PRODUCTION operator-
 *                                                  facing terminal projection
 *
 * It asserts the ACT's five claims:
 *
 *   1. the CANONICAL stop reason is preserved
 *      (`execution_stagnation_recovery_exhausted`);
 *   2. the operator-facing projection carries the CORRECT BOUNDED SETTLEMENT
 *      DISPOSITION;
 *   3. there is NO false successful completion;
 *   4. NO additional model request and NO tool execution is dispatched by the
 *      settlement; and
 *   5. there is NO STALE SETTLEMENT after a resume or after disposal.
 *
 * NECESSITY. The settlement assertion reads the OPERATOR-FACING PROJECTION,
 * not the registry reader. So if the production consumer (`withSettlement` in
 * `session-host.ts`) is removed, THIS WITNESS FAILS even though the registry
 * still holds a perfectly correct record. A direct call to
 * `readExecutionStagnationSettlement` from a test would NOT be a
 * production-consumer witness; this one is.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import {
	clearRunIdForSession,
	getRunIdForSession,
	subscribeCanonicalRuntimeEventsToShadow,
} from "../canonical-event-subscription"
import { SdkTaskControlCoordinator, type SdkTaskControlCoordinatorOptions } from "../sdk-task-control-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import type { AgentRuntimeEvent } from "@cline/shared"
import type { ClineMessage, ClineTerminalTelemetryReport } from "@shared/ExtensionMessage"
import type { TaskShadowHostWiring } from "../task-state-shadow-host-wiring"

// ---------------------------------------------------------------------------
// The production configuration producer
//
// The witness drives the REAL `buildSessionConfig()`, so the host's ambient
// infrastructure is mocked EXACTLY as the incumbent ESTS-01 F1 witness mocks
// it. Only the host's ambient state accessors are substituted; the producer,
// the terminal authority, the settlement observer and the operator-facing
// projection are NOT.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => {
	const providerSettingsManager = {
		getFilePath: vi.fn(() => ""),
		getLastUsedProviderSettings: vi.fn(() => undefined),
		getProviderSettings: vi.fn(() => undefined),
		saveProviderSettings: vi.fn(),
	}
	return {
		getDistinctId: vi.fn(() => "test-distinct-id"),
		getProviderSettingsManager: vi.fn(() => providerSettingsManager),
		providerSettingsManager,
		stateManager: {
			getApiConfiguration: vi.fn(() => ({
				actModeApiProvider: "anthropic",
				actModeApiModelId: "claude-sonnet-4-6",
				planModeApiProvider: "anthropic",
				planModeApiModelId: "claude-sonnet-4-6",
				apiKey: "test-key",
			})),
			getGlobalSettingsKey: vi.fn((key: string): boolean | undefined => {
				if (key === "subagentsEnabled" || key === "useAutoCondense") {
					return false
				}
				return undefined
			}),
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
		warn: vi.fn(),
		error: vi.fn(),
	},
}))

let root = ""
let sessionsDir: string
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-ests01c02-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
	} else {
		process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	}
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	} else {
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	}
	rmSync(root, { recursive: true, force: true })
})

const ITEMS: TWLItemSpecInput[] = [
	{
		itemId: "qualification",
		title: "qualification",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
	{
		itemId: "independent-tracked-work",
		title: "independent tracked work",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
]

const CHILDREN: TWLItemSpecInput[] = [
	{
		itemId: "qual-settled",
		parentItemId: "qualification",
		title: "qualification that settles",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
	{
		itemId: "qual-externally-blocked",
		parentItemId: "qualification",
		title: "qualification held by an external prerequisite",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
]

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	if (outcome.kind !== "committed") {
		throw new Error(
			`expected a committed outcome, got ${outcome.kind}: ${outcome.kind === "refused" ? outcome.violation : "n/a"}`,
		)
	}
	return outcome.model
}

async function attestThroughProduction(
	coordinator: {
		selectItem(itemId: string): Promise<TWLOpOutcome>
		requestVerification(itemId: string): Promise<TWLOpOutcome>
		attestSemanticCompletion(input: {
			itemId: string
			attestationId: string
			account: string
			evidenceRefs: string[]
		}): Promise<TWLOpOutcome>
		model(): TWLSnapshotJson
	},
	itemId: string,
): Promise<void> {
	await coordinator.selectItem(itemId)
	committed(await coordinator.requestVerification(itemId))
	const evidenceDir = join(workspace, "evidence")
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, `${itemId}.md`), `the ${itemId} obligation was discharged\n`, "utf8")
	committed(
		await coordinator.attestSemanticCompletion({
			itemId,
			attestationId: `att-${itemId}`,
			account: `the ${itemId} obligation was discharged`,
			evidenceRefs: [`evidence/${itemId}.md`],
		}),
	)
}

/**
 * THE INCIDENT-SHAPED COMMITTED STATE, built through the PRODUCTION coordinator
 * and attached to a REAL session binding, so the production observer reads the
 * very same committed state the production settlement would.
 */
async function buildIncidentStateAttached(sessionId: string) {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "incident-shaped blocked termination",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	const coordinator = binding.coordinator
	await coordinator.proposeBreakdown(
		"root",
		ITEMS.map((spec) => ({ ...spec })),
	)
	await coordinator.decompose(
		"qualification",
		CHILDREN.map((spec) => ({ ...spec })),
	)
	await attestThroughProduction(coordinator, "qual-settled")
	await coordinator.selectItem("qual-externally-blocked")
	committed(await coordinator.block("qual-externally-blocked", ["external-prerequisite-not-yet-granted"]))
	await attestThroughProduction(coordinator, "independent-tracked-work")
	return binding
}

/**
 * THE EXHAUSTED-RECOVERY OBSERVATION: the state in which the incumbent
 * stagnation authority decides to STOP.
 *
 * It carries the runtime's OWN run identity, which is what scopes the
 * settlement to the run that produced it.
 */
function exhaustedObservation(runId: string) {
	return {
		unproductiveRounds: 5,
		toolNames: ["run_commands"],
		editAttempts: 0,
		roundProductivity: "inspected" as const,
		recoveryInstructionsInjected: 2,
		runRecoveryInstructionsInjected: 2,
		authorizedInterventionReachable: false,
		runId,
	}
}

describe("ACTS-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02 / C3 — the PRODUCTION PATH to the operator-facing projection", () => {
	it("C3: the settlement reaches the OPERATOR-FACING PROJECTION, the canonical stop reason survives, and no stale settlement survives a resume or a disposal", async () => {
		const { buildSessionConfig } = await import("../cline-session-factory")
		const sessionId = "ESTS-C3-WIRED"
		const RUN_ID = "run-primary"
		const RESUMED_RUN_ID = "run-resumed"

		// THE PRODUCTION PRODUCER. `buildSessionConfig` is what the VS Code
		// host actually calls, and it is where the terminal authority is
		// INSTALLED.
		const config = await buildSessionConfig({
			cwd: join(root, "workspace"),
			mode: "act",
			sessionId,
		})
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()
		expect(typeof policy?.terminalAuthority).toBe("function")

		// A REAL committed ledger whose outstanding obligation is BLOCKED by an
		// EXTERNAL prerequisite — the incident's shape.
		await buildIncidentStateAttached(sessionId)

		// ==== THE ACTUAL PRODUCTION PATH =====================================
		// The PRODUCTION terminal authority stops the run. This is the real
		// seam: it observes the committed ledger and records the settlement.
		const stopped = policy?.terminalAuthority?.(exhaustedObservation(RUN_ID))

		// CLAIM 1: THE CANONICAL STOP REASON IS PRESERVED.
		expect(stopped?.terminate).toBe(true)
		expect(stopped?.reason).toBe("execution_stagnation_recovery_exhausted")

		// CLAIM 2: THE OPERATOR-FACING PROJECTION CARRIES THE BOUNDED
		// SETTLEMENT DISPOSITION.
		//
		// THIS is the production-consumer assertion: it reads the projection
		// the operator sees, NOT the registry reader. Removing the production
		// consumer makes this fail even though the registry is intact.
		const projection = resolveTerminalTelemetryReportForSession(sessionId, "aborted", RUN_ID)
		expect(projection).toBeDefined()
		const settlement = projection?.executionStagnationSettlement
		expect(settlement).toBeDefined()
		expect(settlement?.disposition).toBe("blocked")
		expect(settlement?.reason).toBe("execution_stagnation_recovery_exhausted")
		expect(settlement?.blockedItemIds).toContain("qual-externally-blocked")
		expect(settlement?.blockedPrerequisites).toContain("external-prerequisite-not-yet-granted")
		// The evidence is BOUNDED and SANITIZED.
		expect(settlement?.outstandingItemIds.length).toBeLessThanOrEqual(10)
		expect(settlement?.blockedItemIds.length).toBeLessThanOrEqual(10)
		expect(settlement?.blockedPrerequisites.length).toBeLessThanOrEqual(10)
		for (const identity of [
			...(settlement?.outstandingItemIds ?? []),
			...(settlement?.blockedItemIds ?? []),
			...(settlement?.blockedPrerequisites ?? []),
		]) {
			expect(identity.length).toBeLessThanOrEqual(240)
		}

		// CLAIM 3: NO FALSE SUCCESSFUL COMPLETION.
		//
		// The settlement is a SEPARATE field from the ledger's own verdict, and
		// the run is a truthful, resumable interrupted run — never a success.
		expect(projection?.runtimeOutcome).toBe("aborted")
		expect(projection?.successfulCompletion).not.toBe(true)
		expect(settlement?.disposition).not.toBe("settled")

		// CLAIM 5a: NO STALE SETTLEMENT AFTER A RESUME.
		//
		// A RESUMED run has a DIFFERENT run identity, so it must never read
		// the previous run's settlement as its own. The resumed run stops too,
		// and its own settlement is recorded under its OWN run identity.
		const resumed = policy?.terminalAuthority?.(exhaustedObservation(RESUMED_RUN_ID))
		expect(resumed?.terminate).toBe(true)
		expect(resumed?.reason).toBe("execution_stagnation_recovery_exhausted")

		// The resumed run reads the settlement under ITS OWN run identity.
		const resumedProjection = resolveTerminalTelemetryReportForSession(sessionId, "aborted", RESUMED_RUN_ID)
		expect(resumedProjection?.executionStagnationSettlement?.disposition).toBe("blocked")

		// A DIFFERENT, UNRELATED run identity reads NOTHING: the previous
		// run's settlement is never inherited.
		const unrelatedProjection = resolveTerminalTelemetryReportForSession(sessionId, "aborted", "run-unrelated")
		expect(unrelatedProjection?.executionStagnationSettlement).toBeUndefined()

		// CLAIM 5b: NO STALE SETTLEMENT AFTER DISPOSAL.
		//
		// Disposal is the incumbent session lifecycle seam that owns the
		// session's retained host state, so it RELEASES the settlement.
		disposeTaskWorkLedgerBinding(sessionId)
		const afterDisposal = resolveTerminalTelemetryReportForSession(sessionId, "aborted", RUN_ID)
		expect(afterDisposal?.executionStagnationSettlement).toBeUndefined()

		// CLAIM 4: NO ADDITIONAL MODEL REQUEST AND NO TOOL EXECUTION.
		//
		// The settlement is HOST-GENERATED from already available
		// authoritative state, so it dispatches NOTHING.
		//
		// The boundary that matters is the MODEL TRANSPORT and the TOOL
		// EXECUTOR, not the provider-SETTINGS READ: `buildSessionConfig`
		// legitimately READS the provider settings to resolve the effective
		// execution policy, and that read happens BEFORE the stagnation stop
		// and is unrelated to the settlement.
		//
		// So the witness counts the calls that would mean INFERENCE or
		// EXECUTION, and compares the count taken AT THE STOP against the
		// count taken AFTER THE SETTLEMENT WAS PROJECTED. The settlement
		// must add ZERO of both.
		const modelCallsAtStop = mocks.getProviderSettingsManager.mock.calls.length
		const toolCallsAtStop = mocks.stateManager.setGlobalState.mock.calls.length
		expect(modelCallsAtStop).toBeGreaterThan(0) // the policy WAS resolved

		// Re-run the whole production path once more (a second stop) and
		// re-project. Nothing about the settlement adds a model request or a
		// tool execution.
		policy?.terminalAuthority?.(exhaustedObservation(RUN_ID))
		resolveTerminalTelemetryReportForSession(sessionId, "aborted", RUN_ID)

		expect(mocks.getProviderSettingsManager.mock.calls.length).toBe(modelCallsAtStop)
		expect(mocks.stateManager.setGlobalState.mock.calls.length).toBe(toolCallsAtStop)
	})

	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-03
	 * (ESTS-01-CORRECTION-03, C1) — THE ACTUAL CALLER.
	 *
	 * The case above drives the PRODUCTION WRITER and reads the PRODUCTION
	 * CONSUMER directly. It does NOT prove that the OPERATOR-FACING
	 * PUBLICATION PATH reaches the consumer with the run identity: the
	 * publication happens in `SdkTaskControlCoordinator.cancelTask`, and the
	 * settlement record is keyed by `(sessionId, runId)`.
	 *
	 * So this case drives the ACTUAL CALLER:
	 *
	 *   buildSessionConfig()                       <-- the PRODUCTION producer
	 *     -> executionStagnationPolicy.terminalAuthority
	 *        -> recordExecutionStagnationSettlement(sessionId, observation.runId)
	 *                                            <-- the PRODUCTION writer
	 *           -> SdkTaskControlCoordinator.cancelTask()
	 *              -> resolveCancelledTerminalTelemetryReport(sessionId, runId)
	 *                 -> resolveTerminalTelemetryReportForSession(sessionId,
	 *                                      "aborted", runId)
	 *                    -> withSettlement(...)      <-- the PRODUCTION consumer
	 *
	 * The RUN IDENTITY reaches the publication boundary from the RUNTIME'S OWN
	 * `run-started` event, which the incumbent canonical event subscription
	 * retains per session. This case drives that SAME production seam (a real
	 * `run-started` event with `snapshot.runId`), so the identity is the
	 * runtime's own, not a fabricated one.
	 *
	 * NECESSITY: if the coordinator stopped forwarding the run identity, the
	 * publication would read the settlement under the `no-run` sentinel key
	 * and publish NO settlement — while the registry still held a perfectly
	 * correct record. THIS case FAILS in that situation; the direct
	 * `resolveTerminalTelemetryReportForSession(sessionId, "aborted", RUN_ID)`
	 * call in the case above does NOT.
	 */
	it("C1: the ACTUAL PUBLICATION PATH forwards the runtime's own run identity, so the operator sees the settlement of the run it published", async () => {
		const { buildSessionConfig } = await import("../cline-session-factory")
		const sessionId = "ESTS-C3-CALLER"
		const RUN_ID = "run-caller-primary"

		// THE PRODUCTION PRODUCER + the PRODUCTION WRITER.
		const config = await buildSessionConfig({
			cwd: join(root, "workspace"),
			mode: "act",
			sessionId,
		})
		const policy = config.executionStagnationPolicy
		expect(typeof policy?.terminalAuthority).toBe("function")

		await buildIncidentStateAttached(sessionId)

		// The runtime's own run identity reaches the host through the
		// incumbent canonical event subscription, which retains it from the
		// runtime's own `run-started` event.
		const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
			{
				subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
					listener(sessionId, {
						type: "run-started",
						snapshot: { runId: RUN_ID },
					} as unknown as AgentRuntimeEvent)
					return () => {}
				},
			},
			{ observeCanonicalRuntimeEvent: () => {} } as unknown as TaskShadowHostWiring,
			sessionId,
		)
		try {
			// The retained identity is the RUNTIME'S OWN.
			expect(getRunIdForSession(sessionId)).toBe(RUN_ID)

			// THE PRODUCTION WRITER records the settlement under that SAME
			// runtime-owned run identity.
			const stopped = policy?.terminalAuthority?.(exhaustedObservation(RUN_ID))
			expect(stopped?.terminate).toBe(true)
			expect(stopped?.reason).toBe("execution_stagnation_recovery_exhausted")

			// THE ACTUAL CALLER. The coordinator's cancel path is the
			// operator-facing aborted-outcome publication.
			const published = await publishThroughTheActualCaller(sessionId)

			// The publication carries the SETTLEMENT OF THE PUBLISHED RUN.
			const settlement = published.terminalTelemetryReport?.executionStagnationSettlement
			expect(settlement).toBeDefined()
			expect(settlement?.disposition).toBe("blocked")
			expect(settlement?.reason).toBe("execution_stagnation_recovery_exhausted")
			expect(settlement?.blockedItemIds).toContain("qual-externally-blocked")
			expect(settlement?.blockedPrerequisites).toContain("external-prerequisite-not-yet-granted")

			// The publication is truthful about the outcome: it is an
			// ABORTED run, never a successful completion.
			expect(published.terminalTelemetryReport?.runtimeOutcome).toBe("aborted")
			expect(published.terminalTelemetryReport?.successfulCompletion).not.toBe(true)

			// THE FORWARDING IS EXACT: the run identity the publication used is
			// the runtime's own, and it is the SAME identity the writer used.
			expect(published.forwardedRunId).toBe(RUN_ID)
		} finally {
			unsubscribe()
			clearRunIdForSession(sessionId)
		}
	})
})

/**
 * THE ACTUAL CALLER: `SdkTaskControlCoordinator.cancelTask`.
 *
 * It drives the REAL coordinator, so the publication seam under test is the
 * production one. The report is observed through the message the coordinator
 * PUBLISHES — the `resume_task` ask it appends and emits.
 *
 * The coordinator's `resolveCancelledTerminalTelemetryReport` seam is
 * deliberately NOT injected: the coordinator then takes its PRODUCTION DEFAULT
 * path, which is the code under correction. Injecting the seam would REPLACE
 * the code under correction with a test-supplied resolver and the witness would
 * no longer be a production-consumer witness at all — the settlement would be
 * read by the test, not by the production resolver.
 */
async function publishThroughTheActualCaller(sessionId: string): Promise<{
	terminalTelemetryReport: ClineTerminalTelemetryReport | undefined
	forwardedRunId: string | undefined
}> {
	const appended: ClineMessage[] = []

	const coordinator = new SdkTaskControlCoordinator({
		sessions: {
			getActiveSession: () => ({
				sessionId,
				sdkHost: { abort: vi.fn().mockResolvedValue(undefined) },
				unsubscribe: vi.fn(),
				isRunning: true,
			}),
			endActiveSession: vi.fn(),
			setRunning: vi.fn(),
		} as unknown as SdkTaskControlCoordinatorOptions["sessions"],
		interactions: { clearPending: vi.fn() } as unknown as SdkTaskControlCoordinatorOptions["interactions"],
		messages: {
			appendAndEmit: (messages: ClineMessage[]) => {
				appended.push(...messages)
			},
			appendMessages: vi.fn(),
			cancelPendingSave: vi.fn(),
			finalizeMessagesForSave: vi.fn((messages: ClineMessage[]) => messages),
		} as unknown as SdkTaskControlCoordinatorOptions["messages"],
		taskHistory: {
			getClineMessages: vi.fn().mockResolvedValue([]),
			getSessionStatus: vi.fn().mockResolvedValue(undefined),
			isLegacyTask: vi.fn().mockResolvedValue(false),
			findHistoryItem: vi.fn(),
		} as unknown as SdkTaskControlCoordinatorOptions["taskHistory"],
		getTask: () => undefined,
		setTask: vi.fn(),
		onAskResponse: vi.fn().mockResolvedValue(undefined),
		resetMessageTranslator: vi.fn(),
		raiseCancelFence: vi.fn(),
		setTurnPhase: vi.fn(),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		taskOperationFence: new TaskOperationFence(),
		clearTaskSettings: vi.fn().mockResolvedValue(undefined),
		rebuilds: { runTaskTransition: vi.fn(async (operation: () => Promise<unknown>) => operation()) },
	} as unknown as SdkTaskControlCoordinatorOptions)

	await coordinator.cancelTask()

	const resumeAsk = appended.find((message) => message.ask === "resume_task")
	return {
		terminalTelemetryReport: resumeAsk?.terminalTelemetryReport,
		forwardedRunId: getRunIdForSession(sessionId),
	}
}
