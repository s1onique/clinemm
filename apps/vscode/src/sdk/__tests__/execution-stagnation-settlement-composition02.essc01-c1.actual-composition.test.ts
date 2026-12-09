/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — BOUNDED
 * CORRECTION-01 (C1) — W1.
 *
 * THE ACTUAL PRODUCTION COMPOSITION WITNESS.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The delivered ESSC-01 witness
 * (`execution-stagnation-settlement-composition01.essc01.production-seam.test.ts`)
 * supplies `"executed"` and `"inspected"` DIRECTLY to the production
 * accounting function (`foldExecutionRound`) through its own local
 * `observedRound()` helper. That establishes the behaviour of the pure
 * accounting function given a classification — it does NOT establish that
 * actual TWL operations PRODUCE those classifications.
 *
 * This file closes that gap. It drives the REAL `AgentRuntime` (@cline/agents)
 * with the REAL model-callable `task_work_ledger` tool
 * (`apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts`, built by
 * `createTaskWorkLedgerTool` over the REAL compiled Elm kernel through the
 * REAL production coordinator and the REAL durable sidecar), and it observes
 * the round classification the PRODUCTION seam derives.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` (@cline/agents) — the real model/tool loop;
 *   - the REAL `task_work_ledger` tool — the real model-callable surface,
 *     over the REAL compiled Elm kernel, the REAL production coordinator and
 *     the REAL durable sidecar;
 *   - the REAL host classifier `createHostExecutionProgressClassifier()`
 *     (@cline/core) — the module `apps/vscode/src/sdk/cline-session-factory.ts`
 *     installs at `classifyToolCall`;
 *   - the REAL production policy object `PRODUCTION_EXECUTION_STAGNATION_POLICY`
 *     (5 / 2 / 4, enabled);
 *   - the REAL production terminal decision `decideExecutionStagnationTermination`
 *     (@cline/shared).
 *
 * The ONLY substituted boundaries are:
 *   - the MODEL TRANSPORT (a deterministic scripted model — the model never
 *     runs), and
 *   - the ledger's DURABLE location (a temp dir instead of the real session
 *     dir).
 *
 * NOTHING ABOUT PRODUCTIVITY IS SUPPLIED BY THIS FILE. The round
 * classification is READ BACK from the production seam's own terminal
 * authority observation, which the runtime builds from its own
 * `classifyExecutionRound()` verdict. This file never constructs an
 * `ExecutionRoundObservation`, never calls `foldExecutionRound` with a
 * hand-made productivity string, and never forces the unproductive-round
 * threshold or fabricates exhausted accounting.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: the runtime, the ledger tool, the kernel, the
 *   coordinator, the durable sidecar, the host classifier, the policy object
 *   and the terminal decision.
 *   SYNTHETIC: the scripted model transport and the temporary durable
 *   location.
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
	root = mkdtempSync(join(tmpdir(), "twl-essc01c1-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The incident's obligations are SEMANTIC: the model attests them, so the
	// semantic-attestation policy must be AUTHORIZED for the ledger to accept
	// the attestations. This is the PRODUCTION policy resolution, not a mock.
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

// ---------------------------------------------------------------------------
// THE INCUMBENT HARNESS SHAPE (reused from the ESFP-01 production-activation
// witnesses): a deterministic scripted model that emits one tool call per
// round. The model transport is the ONLY substituted boundary.
// ---------------------------------------------------------------------------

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
 *
 * This is the incumbent DSR-01 two-step route, exercised through the
 * PRODUCTION coordinator.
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
 * SEMANTIC claim (host-verification.ts `contractForItem`) and its condition
 * identity is the literal `"cond:none"` (Domain.elm `conditionIdFor`).
 *
 * The root therefore CANNOT be settled by host verification - the host
 * answers `unavailable` for a semantic claim - and it MUST be settled by an
 * evidence-backed model attestation.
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

/**
 * The REAL model-callable `task_work_ledger` tool, over the REAL binding.
 *
 * The tool is the PRODUCTION surface (`createTaskWorkLedgerTool` ->
 * `buildTaskWorkLedgerTool`), so its input validation, its bounded
 * inspection and its proposal settlement are all the production ones.
 */
function realLedgerTool(sessionId: string): AgentTool {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no TWL binding for ${sessionId}`)
	return createTaskWorkLedgerTool(binding)
}

/**
 * THE OBSERVED PRODUCTION ROUND CLASSIFICATION.
 *
 * The runtime builds the terminal-authority observation from its OWN
 * `classifyExecutionRound()` verdict. Reading that observation back is
 * reading the PRODUCTION classification — this file never supplies it.
 */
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
 * The scripted model emits the given TWL tool calls in order; the runtime
 * executes them against the REAL ledger, and the production terminal
 * authority records the classification the runtime derived.
 */
async function runComposition(
	sessionId: string,
	toolCalls: readonly { readonly input: Record<string, unknown> }[],
): Promise<{
	readonly status: string
	readonly rounds: readonly ObservedRound[]
	readonly terminations: readonly string[]
}> {
	const tool = realLedgerTool(sessionId)
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < toolCalls.length; index += 1) {
		steps.push(toolRound(`call-${index}`, "task_work_ledger", toolCalls[index].input))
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
			// THE PRODUCTION HOST CLASSIFIER — the module the VS Code session
			// factory installs at `classifyToolCall`.
			classifyToolCall: createHostExecutionProgressClassifier(),
			// THE PRODUCTION TERMINAL AUTHORITY — the pure shared decision.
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

describe("ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 (C1) — actual production composition", () => {
	it("POSITIVE: a round that COMMITS an authoritative settlement advance is classified by the PRODUCTION seam", async () => {
		const sessionId = "ESSC01C1-POSITIVE"
		const binding = await buildIncidentLedger(sessionId)
		const coordinator = binding.coordinator

		// (1) The root is the outstanding obligation; the children are settled.
		await coordinator.selectItem("root")
		// (2) The REAL production `request_verification` path is
		// `binding.verifyItem()`: it opens the request AND evaluates the host
		// contract, retaining the verdict.
		const verified = await binding.verifyItem("root")
		committed(verified)
		// (3) The host evaluated the root's SEMANTIC contract and answered
		// `unavailable` — a semantic claim is NEVER `verified` by the host.
		expect(coordinator.lastItemObservation("root")?.verdict).toBe("unavailable")

		// (4) The evidence artifact for the attestation.
		const evidenceDir = join(workspace, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "root.md"), "the coordinating root's obligation was discharged\n", "utf8")

		// (5) Drive the REAL runtime over the REAL ledger tool, and let the
		// MODEL issue the authorized settlement route as a REAL tool call.
		const outcome = await runComposition(sessionId, [
			{
				input: {
					operation: "request_verification",
					itemId: "root",
					expectedRevision: coordinator.engineeringRevisionValue(),
				},
			},
			{
				input: {
					operation: "attest_completion",
					itemId: "root",
					attestationId: "att-root",
					account: "the coordinating root's obligation was discharged",
					evidenceRefs: ["evidence/root.md"],
					expectedRevision: coordinator.engineeringRevisionValue(),
				},
			},
		])

		// (6) The ROOT IS SETTLED by the authorized route, through the REAL
		// tool, through the REAL kernel.
		const root = coordinator.model().items.find((item) => item.itemId === "root")
		expect(root?.state).toBe("attested")

		// (7) THE DECISIVE OBSERVATION: the PRODUCTION-derived classification
		// of the round that COMMITTED an authoritative advance.
		//
		// This is the fact the delivered RED-B tests could NOT establish: they
		// supplied `"executed"` to the accounting function, whereas here the
		// classification is READ BACK from the production seam.
		expect(outcome.rounds.length).toBeGreaterThan(0)
		const settlementRound = outcome.rounds[outcome.rounds.length - 1]
		expect(settlementRound.productivity).toBe("executed")
		// A round that DID advance the settlement must NOT terminate the run.
		expect(outcome.terminations).toEqual([])
	})

	it("NEGATIVE: repeated REAL TWL inspections produce NO authoritative advance and are classified by the PRODUCTION seam", async () => {
		const sessionId = "ESSC01C1-NEGATIVE"
		const binding = await buildIncidentLedger(sessionId)
		const coordinator = binding.coordinator
		await coordinator.selectItem("root")

		// The REAL, UNSUCCESSFUL settlement operation: the host answers
		// `unavailable` for the root's SEMANTIC claim, so NO attestation is
		// admissible and the root stays OUTSTANDING.
		const verified = await binding.verifyItem("root")
		committed(verified)
		expect(coordinator.lastItemObservation("root")?.verdict).toBe("unavailable")

		// Repeated REAL TWL INSPECTIONS — genuine ledger reads that produce
		// NO authoritative semantic advancement.
		const outcome = await runComposition(sessionId, [
			{ input: { operation: "inspect", complete: true } },
			{ input: { operation: "inspect", complete: true } },
			{ input: { operation: "inspect", complete: true } },
			{ input: { operation: "inspect", complete: true } },
			{ input: { operation: "inspect", complete: true } },
			{ input: { operation: "inspect", complete: true } },
		])

		// The root is STILL OUTSTANDING: no authoritative advancement occurred.
		const root = coordinator.model().items.find((item) => item.itemId === "root")
		expect(root?.state).not.toBe("attested")
		expect(root?.state).not.toBe("verified")

		// THE PRODUCTION-DERIVED CLASSIFICATIONS of the real inspection rounds.
		//
		// A real `task_work_ledger` call is NOT command-shaped and NOT
		// edit-shaped, so the production runtime classifies it
		// STRUCTURALLY as `inspected`, and the production host classifier
		// declines it (it only speaks for `run_commands`). The production
		// classification is therefore READ BACK here — never supplied.
		expect(outcome.rounds.length).toBeGreaterThan(0)
		for (const round of outcome.rounds) {
			expect(round.productivity).toBe("inspected")
		}

		// The consecutive unproductive-round count is the PRODUCTION account.
		const last = outcome.rounds[outcome.rounds.length - 1]
		expect(last.unproductiveRounds).toBeGreaterThan(0)
	})
})
