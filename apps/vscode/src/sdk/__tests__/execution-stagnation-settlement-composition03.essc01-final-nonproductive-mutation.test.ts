/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — FINAL
 * CONSERVATION PROBE (ESSC-01) — W3.
 *
 * THE NONPRODUCTIVE-MUTATION CONSERVATION WITNESS.
 *
 * THE GAP THIS PROBE ADDRESSES
 * ---------------------------
 * The C1 repair (f1426ed3a) taught the host classifier that a COMMITTED
 * ledger effect of kind `persist_snapshot`, `yield_to_parent` or
 * `authorize_parent_completion` is meaningful progress
 * (`AUTHORITATIVE_LEDGER_EFFECT_KINDS` in
 * `sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts`).
 *
 * That predicate is EFFECT-KIND-ONLY. It does not read the operation, the
 * item identity, or — critically — whether the committed transition advanced
 * the OBLIGATION SEMANTICALLY. Durable state mutation is not necessarily
 * semantic advancement: `select_item` (an ownership/scheduling change),
 * `checkpoint_item` (a metadata update) and `record_round` (a durable charge)
 * all commit `PersistSnapshot` while changing NOTHING about what the task
 * owes.
 *
 * If such a mutation is classified `executed`, the stagnation streak is
 * reset by a round that advanced nothing, so the recovery accounting can be
 * reset indefinitely and a genuinely stagnant run never reaches recovery
 * exhaustion.
 *
 * WHAT IS REAL HERE
 * -----------------
 * The same real composition as the delivered C1 witness
 * (`execution-stagnation-settlement-composition02.essc01-c1.actual-composition.test.ts`):
 * the REAL `AgentRuntime` (@cline/agents), the REAL model-callable
 * `task_work_ledger` tool over the REAL compiled Elm kernel, the REAL
 * production coordinator and durable sidecar, the REAL host classifier
 * `createHostExecutionProgressClassifier()` (@cline/core), the REAL production
 * policy object `PRODUCTION_EXECUTION_STAGNATION_POLICY` (5 / 2 / 4) and the
 * REAL production terminal decision `decideExecutionStagnationTermination`
 * (@cline/shared).
 *
 * The ONLY substituted boundaries are the MODEL TRANSPORT (a deterministic
 * scripted model) and the ledger's DURABLE location (a temp dir).
 *
 * NOTHING ABOUT PRODUCTIVITY IS SUPPLIED BY THIS FILE. The round
 * classification is READ BACK from the production seam's own terminal
 * authority observation, which the runtime builds from its own
 * `classifyExecutionRound()` verdict.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { createHostExecutionProgressClassifier } from "@cline/core"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ExecutionRoundProductivity,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PRODUCTION_EXECUTION_STAGNATION_POLICY } from "../cline-session-factory"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

// ---------------------------------------------------------------------------
// The host's ambient infrastructure is mocked EXACTLY as the incumbent
// ESSC-01 / ESTS-01 production-seam witnesses mock it. The ledger, the
// kernel, the runtime, the classifier and the terminal decision are NOT.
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
	root = mkdtempSync(join(tmpdir(), "twl-essc01final-"))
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

/** A deterministic scripted model. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []

	constructor(private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event
			}
		})()
	}
}

/** One round that calls a tool and asks for another round. */
function toolRound(
	toolCallId: string,
	toolName: string,
	input: unknown,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

/** One round that produces text and finishes. */
function finishRound(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

function committed(outcome: TWLOpOutcome) {
	if (outcome.kind !== "committed") {
		throw new Error(
			`expected a committed outcome, got ${outcome.kind}: ${outcome.kind === "refused" ? outcome.violation : "n/a"}`,
		)
	}
	return outcome.model
}

/** The INCIDENT-SHAPED child obligations: MANDATORY, SEMANTIC and settled. */
const CHILD_ITEMS: TWLItemSpecInput[] = [
	{
		itemId: "child-a",
		title: "mandatory child that settles",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
	{
		itemId: "child-b",
		title: "mandatory child that settles",
		assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	},
]

/**
 * Settle one SEMANTIC item the way the production model surface does:
 * `request_verification` FIRST (the kernel refuses a direct attestation with
 * `AttestationWithoutRequest`), THEN `attest_completion` with an
 * evidence-backed account.
 */
async function settleSemanticThroughProduction(
	coordinator: {
		selectItem(itemId: string): Promise<TWLOpOutcome>
		requestVerification(itemId: string): Promise<TWLOpOutcome>
		attestSemanticCompletion(input: {
			itemId: string
			attestationId: string
			account: string
			evidenceRefs: string[]
		}): Promise<TWLOpOutcome>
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
 * The INCIDENT-SHAPED LEDGER.
 *
 * `completionCondition: null` is the decisive input: the COORDINATING ROOT
 * has NO machine-checkable condition, so its verification contract is a
 * SEMANTIC claim and it MUST be settled by an evidence-backed model
 * attestation.
 */
async function buildIncidentLedger(sessionId: string) {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "incident-shaped coordinating-root settlement",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	const coordinator = binding.coordinator
	await coordinator.proposeBreakdown(
		"root",
		CHILD_ITEMS.map((spec) => ({ ...spec })),
	)
	for (const child of CHILD_ITEMS) {
		await settleSemanticThroughProduction(coordinator, child.itemId)
	}
	return binding
}

/** The REAL model-callable `task_work_ledger` tool, over the REAL binding. */
function realLedgerTool(sessionId: string): AgentTool {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no TWL binding for ${sessionId}`)
	return createTaskWorkLedgerTool(binding)
}

/** The OBSERVED PRODUCTION ROUND CLASSIFICATION. */
interface ObservedRound {
	/** The production-derived productivity verdict for the round. */
	readonly productivity: ExecutionRoundProductivity
	/** The consecutive unproductive-round count at that boundary. */
	readonly unproductiveRounds: number
	/** The episode-scoped corrective-instruction counter. */
	readonly episodeInstructionsInjected: number
	/** The run-scoped corrective-instruction counter. */
	readonly runInstructionsInjected: number
	/** Whether an authorized intervention remains reachable. */
	readonly authorizedInterventionReachable: boolean
}

/**
 * Drive ONE trajectory through the REAL runtime with the REAL ledger tool.
 *
 * `toolCalls` is a function of the CURRENT engineering revision, so a mutation
 * can carry the exact mutation token the production ledger expects.
 */
async function runComposition(
	sessionId: string,
	toolCalls: readonly {
		readonly input: (engineeringRevision: () => number) => Record<string, unknown>
	}[],
): Promise<{
	readonly status: string
	readonly rounds: readonly ObservedRound[]
	readonly terminations: readonly string[]
}> {
	const tool = realLedgerTool(sessionId)
	const coordinator = getTaskWorkLedgerBinding(sessionId)?.coordinator
	if (!coordinator) throw new Error(`no TWL binding for ${sessionId}`)
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < toolCalls.length; index += 1) {
		const spec = toolCalls[index]
		steps.push(
			toolRound(`call-${index}`, "task_work_ledger", spec.input(() => coordinator.engineeringRevisionValue())),
		)
	}
	steps.push(finishRound)

	const rounds: ObservedRound[] = []
	const terminations: string[] = []
	const runtime = new AgentRuntime({
		model: new ScriptedModel(steps),
		tools: [tool],
		executionStagnationPolicy: {
			unproductiveRoundThreshold: PRODUCTION_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold,
			maxRecoveryInstructions: PRODUCTION_EXECUTION_STAGNATION_POLICY.maxRecoveryInstructions,
			maxTotalRecoveryInstructions: PRODUCTION_EXECUTION_STAGNATION_POLICY.maxTotalRecoveryInstructions,
			enabled: PRODUCTION_EXECUTION_STAGNATION_POLICY.enabled,
			// THE PRODUCTION HOST CLASSIFIER.
			classifyToolCall: createHostExecutionProgressClassifier(),
			// THE PRODUCTION TERMINAL AUTHORITY.
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				rounds.push({
					productivity: observation.roundProductivity,
					unproductiveRounds: observation.unproductiveRounds,
					episodeInstructionsInjected: observation.recoveryInstructionsInjected,
					runInstructionsInjected: observation.runRecoveryInstructionsInjected,
					authorizedInterventionReachable: observation.authorizedInterventionReachable,
				})
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_EXECUTION_STAGNATION_POLICY)
				if (decision.kind !== "terminate") {
					return undefined
				}
				terminations.push(decision.reason)
				return { terminate: true as const, reason: decision.reason }
			},
		},
	})
	const result = await runtime.run("Settle the coordinating root.")
	return { status: result.status, rounds, terminations }
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — FINAL conservation probe", () => {
	it("NEGATIVE: a COMMITTED non-advancing ledger mutation must NOT be classified as progress", async () => {
		const sessionId = "ESSC01FINAL-NONPRODUCTIVE"
		const binding = await buildIncidentLedger(sessionId)
		const coordinator = binding.coordinator

		// The root is the outstanding obligation; the children are settled.
		await coordinator.selectItem("root")

		// THE SUSPECTED COUNTEREXAMPLE, expressed as REAL model tool calls
		// against the REAL production tool:
		//
		//   - `checkpoint`: the kernel COMMITS `checkpoint_item` and the
		//     predicted effect is `PersistSnapshot`. The item's ENGINEERING
		//     STATE is unchanged — a checkpoint is METADATA — and the root
		//     stays OUTSTANDING. This is a committed DURABLE STATE MUTATION
		//     that is NOT semantic advancement.
		const outcome = await runComposition(sessionId, [
			{
				input: (revision) => ({
					operation: "checkpoint",
					itemId: "root",
					checkpointId: "cp-1",
					summary: "the coordinating root's obligation is still outstanding",
					evidenceRefs: [],
					expectedRevision: revision(),
				}),
			},
			{
				input: (revision) => ({
					operation: "checkpoint",
					itemId: "root",
					checkpointId: "cp-2",
					summary: "the coordinating root's obligation is still outstanding",
					evidenceRefs: [],
					expectedRevision: revision(),
				}),
			},
		])

		// The root is STILL OUTSTANDING: no authoritative advancement occurred.
		const root = coordinator.model().items.find((item) => item.itemId === "root")
		expect(root?.state).not.toBe("attested")
		expect(root?.state).not.toBe("verified")

		// The PRODUCTION-DERIVED CLASSIFICATIONS of the real committed
		// checkpoint rounds.
		expect(outcome.rounds.length).toBeGreaterThan(0)
		for (const round of outcome.rounds) {
			// A committed `PersistSnapshot` that changed NOTHING about what the
			// task owes is NOT progress.
			expect(round.productivity).toBe("inspected")
		}
	})

	it("CONSERVATION: committed nonproductive mutations must NOT indefinitely reset the stagnation accounting", async () => {
		const sessionId = "ESSC01FINAL-CONSERVATION"
		const binding = await buildIncidentLedger(sessionId)
		const coordinator = binding.coordinator
		await coordinator.selectItem("root")

		// A LONG sequence of COMMITTED ledger mutations that advance nothing.
		//
		// The mutations alternate between the two committed non-advancing
		// shapes the kernel produces:
		//
		//   - `checkpoint` — a metadata update (`checkpoint_item`);
		//   - `select` for the ROOT — an ownership/scheduling change
		//     (`select_item`).
		//
		// Every one of them COMMITS and persists a snapshot. Not one of them
		// changes what the task owes: the root stays OUTSTANDING throughout.
		//
		// The observation is the RECOVERY EXHAUSTION that the production
		// terminal authority reaches NATURALLY: the streak reaches the
		// production threshold (5), the recovery allowance is spent, and the
		// production decision terminates the run. No counter and no threshold
		// is set by this file — every number is read back from the production
		// seam's own terminal-authority observation.
		const mutations: {
			readonly input: (engineeringRevision: () => number) => Record<string, unknown>
		}[] = []
		// The production recovery-episode mechanism reaches the run-scoped
		// allowance ceiling only after several episodes, so the sequence is
		// long enough to cross it: each episode consumes the production
		// threshold (5) unproductive rounds before the next corrective
		// instruction is injected.
		const sequenceLength =
			(PRODUCTION_EXECUTION_STAGNATION_POLICY.maxTotalRecoveryInstructions + 2) *
			PRODUCTION_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold
		for (let index = 0; index < sequenceLength; index += 1) {
			if (index % 2 === 0) {
				mutations.push({
					input: (revision) => ({
						operation: "checkpoint",
						itemId: "root",
						checkpointId: `cp-${index}`,
						summary: "the coordinating root's obligation is still outstanding",
						evidenceRefs: [],
						expectedRevision: revision(),
					}),
				})
			} else {
				mutations.push({
					input: (revision) => ({
						operation: "select",
						itemId: "root",
						expectedRevision: revision(),
					}),
				})
			}
		}
		const outcome = await runComposition(sessionId, mutations)

		// THE ROOT NEVER ADVANCED: every mutation was durable, none was
		// semantically productive.
		const root = coordinator.model().items.find((item) => item.itemId === "root")
		expect(root?.state).not.toBe("attested")
		expect(root?.state).not.toBe("verified")

		// NOT ONE of the committed mutations was classified as progress.
		expect(outcome.rounds.length).toBeGreaterThan(0)
		for (const round of outcome.rounds) {
			expect(round.productivity).toBe("inspected")
		}

		// THE CONSERVATION CONSEQUENCE: the committed nonproductive mutations
		// did NOT reset the stagnation accounting.
		//
		// The production mechanism is a RECOVERY-EPISODE structure
		// (`decideExecutionStagnation` / `applyExecutionStagnationDecision`):
		// each episode climbs to the production threshold, the runtime injects
		// ONE corrective instruction, and the STREAK resets for the NEXT
		// episode. The RUN-SCOPED allowance advances with every injection and
		// is NEVER replenished.
		//
		// So the conservation facts to observe are:
		//
		//   - every committed nonproductive mutation was `inspected`, so none
		//     of them bought a free streak;
		//   - the RUN-SCOPED allowance ADVANCED MONOTONICALLY with the
		//     episodes — it is the global containment envelope, and it only
		//     ever grows;
		//   - the EPISODE allowance is the binding limit
		//     (`isCorrectiveInstructionAvailable` requires the episode
		//     allowance AND the run allowance), so the episodes stop at the
		//     production per-episode limit;
		//   - the terminal authority observed the exhaustion and terminated
		//     the run.
		const last = outcome.rounds[outcome.rounds.length - 1]
		expect(last.unproductiveRounds).toBeGreaterThan(0)
		// The RUN-SCOPED allowance is monotone: it only ever grows.
		const runAllowances = outcome.rounds.map((round) => round.runInstructionsInjected)
		for (let index = 1; index < runAllowances.length; index += 1) {
			expect(runAllowances[index]).toBeGreaterThanOrEqual(runAllowances[index - 1])
		}
		// The allowance was SPENT — the recovery envelope was consumed.
		expect(last.runInstructionsInjected).toBeGreaterThanOrEqual(
			PRODUCTION_EXECUTION_STAGNATION_POLICY.maxRecoveryInstructions,
		)

		// AND THE RECOVERY EXHAUSTION WAS REACHED NATURALLY: the production
		// terminal decision terminated the run once the streak reached the
		// threshold, the allowance was spent and no authorized intervention
		// remained reachable.
		expect(outcome.terminations.length).toBeGreaterThan(0)
	})
})
