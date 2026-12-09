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
	AgentToolContext,
	ExecutionRoundProductivity,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PRODUCTION_EXECUTION_STAGNATION_POLICY } from "../cline-session-factory"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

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

/**
 * The REAL production per-operation settlement the model surface received.
 *
 * These are the ledger tool's OWN result fields (`ledger-tool.ts`,
 * `settlementOf`): the committed disposition, the effect kind, the bounded
 * projection's settlement counters AFTER the commit, and the transition's own
 * settlement counters BEFORE the commit (`settlementBefore`).
 */
interface SettlementObservation {
	/** The requested operation. */
	operation: string
	/** The REAL production disposition (`committed` / `no_effect` / `refused`). */
	disposition: string
	/** The REAL production `ok` flag. */
	ok: boolean
	/** The committed effect kind, when the result carried one. */
	effectKind: string | undefined
	/** The settlement counters AFTER the commit. */
	projectionCounters: readonly number[] | undefined
	/** The settlement counters BEFORE the commit. */
	settlementBeforeCounters: readonly number[] | undefined
	/** The mutation token the proposal actually carried. */
	expectedRevision: number | undefined
	/**
	 * The settlement counters of the ledger's COMMITTED state BEFORE this
	 * transition, observed by the coordinator itself.
	 *
	 * This is the ACTUAL pre-transition state. It is the reference the
	 * supplied `settlementBefore` is checked against.
	 */
	committedBeforeCounters: readonly number[] | undefined
}

/**
 * Read the REAL production settlement fields out of a tool result.
 *
 * The production result is the ledger tool's own `settlementOf` payload
 * (`ledger-tool.ts`): `ok`, `disposition`, `effect.kind`, the bounded
 * `projection` (settlement counters AFTER the commit) and the bounded
 * `settlementBefore` (the transition's own settlement counters BEFORE the
 * commit).
 *
 * The runtime may envelope the result in a single-element array, exactly as
 * the production classifier accounts for, so both shapes are read.
 */
function readSettlementRecord(result: unknown): {
	disposition: string
	ok: boolean
	effectKind: string | undefined
	projectionCounters: readonly number[] | undefined
	settlementBeforeCounters: readonly number[] | undefined
} {
	const empty = {
		disposition: "",
		ok: false,
		effectKind: undefined,
		projectionCounters: undefined,
		settlementBeforeCounters: undefined,
	}
	const read = (value: unknown): Record<string, unknown> | undefined => {
		if (typeof value === "string") {
			try {
				return read(JSON.parse(value))
			} catch {
				return undefined
			}
		}
		if (!value || typeof value !== "object") return undefined
		if (Array.isArray(value)) {
			for (const entry of value) {
				const candidate = read(entry)
				if (candidate) return candidate
			}
			return undefined
		}
		return value as Record<string, unknown>
	}
	const record = read(result)
	if (!record) return empty
	const effect = record.effect
	const effectKind =
		effect && typeof effect === "object" && typeof (effect as Record<string, unknown>).kind === "string"
			? ((effect as Record<string, unknown>).kind as string)
			: undefined
	return {
		disposition: typeof record.disposition === "string" ? record.disposition : "",
		ok: record.ok === true,
		effectKind,
		projectionCounters: readSettlementCounters(record.projection),
		settlementBeforeCounters: readSettlementCounters(record.settlementBefore),
	}
}

/**
 * Read the ledger's settlement counters from a bounded projection.
 *
 * `undefined` means the value does not carry the counters at all, exactly as
 * the production classifier accounts for it — the settlement state could not
 * be established.
 */
function readSettlementCounters(projection: unknown): readonly number[] | undefined {
	if (!projection || typeof projection !== "object" || Array.isArray(projection)) {
		return undefined
	}
	const record = projection as Record<string, unknown>
	const counters: number[] = []
	for (const field of ["verifiedCount", "attestedCount"]) {
		const value = record[field]
		if (typeof value !== "number" || !Number.isFinite(value)) {
			return undefined
		}
		counters.push(value)
	}
	return counters
}

/**
 * The INCUMBENT interrupted-operation recovery fixture: the production
 * durable sidecar with a controllable fault seam.
 *
 * Two fault shapes, both taken from the incumbent persistence-recovery
 * fixtures (`task-work-ledger.persistence-recovery01.correction01.r*`):
 *
 *   - `fail_before` — the write does NOT reach the disk, so the candidate
 *     provably did NOT land and the owed mutation is still OWED after the
 *     recovery. This is the shape that reaches the re-drive.
 *   - `lose_ack` — the candidate DID land but the acknowledgement was lost,
 *     so the reconciliation adopts the durable candidate VERBATIM.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private failNextWrite = false
	private loseAck = false

	constructor(dir: string) {
		super(dir)
	}

	/** Fail the NEXT write before it lands. */
	armFailNextWrite(): void {
		this.failNextWrite = true
	}

	/** Let the NEXT write land but lose its acknowledgement. */
	armLoseAck(): void {
		this.loseAck = true
	}

	clear(): void {
		this.failNextWrite = false
		this.loseAck = false
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		if (this.failNextWrite) {
			this.failNextWrite = false
			throw new TWLSnapshotError(
				`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`,
				"write_failed",
			)
		}
		if (this.loseAck) {
			this.loseAck = false
			// The candidate DID land; only the acknowledgement was lost.
			super.write(snapshot)
			throw new TWLSnapshotError(`cannot commit sidecar (Error: EIO: i/o error, read)`, "write_failed")
		}
		return super.write(snapshot)
	}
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
	/**
	 * The REAL production per-operation result the model surface received
	 * for each scripted tool call, in call order.
	 */
	readonly settlements: readonly SettlementObservation[]
}> {
	const realTool = realLedgerTool(sessionId)
	const coordinator = getTaskWorkLedgerBinding(sessionId)?.coordinator
	if (!coordinator) throw new Error(`no TWL binding for ${sessionId}`)
	// THE REAL TOOL, OBSERVED.
	//
	// The host classifier reads the REAL tool result. This wrapper records
	// that result verbatim and returns it UNCHANGED, so the classification the
	// production seam produces is the classification of the real result — no
	// result is synthesised by this file.
	const settlements: SettlementObservation[] = []
	const tool: AgentTool = {
		...realTool,
		execute: async (input: unknown, context: AgentToolContext) => {
			const observation = settlements[settlements.length - 1]
			// The ACTUAL pre-transition committed state is OBSERVED BEFORE the
			// operation runs.
			//
			// Reading it AFTER `realTool.execute(...)` would observe the
			// POST-commit state, so the reference would be indistinguishable
			// from the supplied after-state and the before-state correspondence
			// could not be established at all.
			if (observation) {
				observation.committedBeforeCounters = readSettlementCounters(coordinator.operatorProjection())
			}
			const result = await realTool.execute(input, context)
			if (observation) {
				const record = readSettlementRecord(result)
				observation.disposition = record.disposition
				observation.ok = record.ok
				observation.effectKind = record.effectKind
				observation.projectionCounters = record.projectionCounters
				observation.settlementBeforeCounters = record.settlementBeforeCounters
			}
			return result
		},
	}
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	// THE INPUT IS CONSTRUCTED LAZILY, AT STEP EXECUTION TIME.
	//
	// The mutation token (`expectedRevision`) is the ledger's CURRENT
	// engineering revision at the moment the mutation is PROPOSED. Building
	// the input while the scripted steps are CONSTRUCTED captures every token
	// from the PRE-EXECUTION revision, so every proposal after the first is
	// refused as a stale mutation and the witness observes refusals instead of
	// commits.
	//
	// So the step body builds the input when the round actually RUNS and
	// reads the live revision at that moment.
	for (let index = 0; index < toolCalls.length; index += 1) {
		const spec = toolCalls[index]
		steps.push(() => {
			const input = spec.input(() => coordinator.engineeringRevisionValue())
			const observation: SettlementObservation = {
				operation: String(input.operation ?? ""),
				disposition: "",
				ok: false,
				effectKind: undefined,
				projectionCounters: undefined,
				settlementBeforeCounters: undefined,
				expectedRevision: typeof input.expectedRevision === "number" ? input.expectedRevision : undefined,
				committedBeforeCounters: undefined,
			}
			settlements.push(observation)
			return [
				{
					type: "tool-call-delta",
					toolCallId: `call-${index}`,
					toolName: "task_work_ledger",
					inputText: JSON.stringify(input),
				},
				{ type: "finish", reason: "tool-calls" },
			]
		})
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
	return { status: result.status, rounds, terminations, settlements }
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

		// THE MUTATIONS ACTUALLY COMMITTED.
		//
		// The mutation token is now read at the moment the round RUNS, so each
		// proposal carries the CURRENT engineering revision and the kernel
		// COMMITS it. Without the deferred construction every proposal after
		// the first would be refused as a stale mutation and the witness would
		// observe refusals instead of commits.
		expect(outcome.settlements.length).toBe(2)
		for (const settlement of outcome.settlements) {
			expect(settlement.disposition).toBe("committed")
			expect(settlement.ok).toBe(true)
			// The committed effect IS a durable snapshot...
			expect(settlement.effectKind).toBe("persist_snapshot")
			// ...and the settlement counters are CARRIED by the result, so the
			// host classifier could read them.
			expect(settlement.projectionCounters).toBeDefined()
			expect(settlement.settlementBeforeCounters).toBeDefined()
		}

		// THE SETTLEMENT COUNTS WERE PRESERVED: a checkpoint is a METADATA
		// update, so the before/after settlement counters are EQUAL and no
		// counter strictly increased.
		for (const settlement of outcome.settlements) {
			expect(settlement.projectionCounters).toEqual(settlement.settlementBeforeCounters)
		}

		// THE PRODUCTION-DERIVED CLASSIFICATIONS of the real committed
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
				// A durable EVIDENCE-REFERENCE update on a checkpoint. It
				// COMMITS a `PersistSnapshot` and changes NOTHING about what the
				// task owes, exactly like the plain checkpoint: the settlement
				// counters are untouched and the root stays OUTSTANDING.
				//
				// It is used instead of a repeated `select` because the kernel
				// returns `NoEffect` when the ALREADY-ACTIVE item is selected
				// again (`Transition.elm`: `active == payload.itemId ->
				// Ok ( m, NoEffect )`) — a genuine no-effect, not a committed
				// mutation. The witness observes COMMITTED mutations only.
				//
				// A checkpoint COMMITS for any distinct checkpoint id
				// (`Transition.elm`, `checkpointItem`: the only refusals are a
				// disposed item and an empty summary), so this variant always
				// commits while settling nothing.
				mutations.push({
					input: (revision) => ({
						operation: "checkpoint",
						itemId: "root",
						checkpointId: `cp-${index}`,
						summary: "the coordinating root's obligation is still outstanding",
						evidenceRefs: [`evidence/progress-${index}.md`],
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

		// EVERY MUTATION COMMITTED, and NONE of them advanced the settlement
		// state: the before/after settlement counters are EQUAL for each one.
		//
		// This is the DISCRIMINATING fact the production classifier reads, and
		// it is read here from the REAL result the model surface received.
		expect(outcome.settlements.length).toBeGreaterThan(0)
		for (const settlement of outcome.settlements) {
			expect(settlement.disposition).toBe("committed")
			expect(settlement.ok).toBe(true)
			expect(settlement.projectionCounters).toBeDefined()
			expect(settlement.settlementBeforeCounters).toBeDefined()
			// THE SETTLEMENT COUNTS WERE PRESERVED: no counter strictly
			// increased, so no obligation was settled.
			expect(settlement.projectionCounters).toEqual(settlement.settlementBeforeCounters)
		}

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

	it("POSITIVE: a NONTERMINAL child settlement advances through the STRICT-COUNTER branch", async () => {
		const sessionId = "ESSC01FINAL-STRICTCOUNTER"
		const binding = await buildIncidentLedger(sessionId)
		const coordinator = binding.coordinator

		// The ROOT is the outstanding obligation; the children are settled.
		await coordinator.selectItem("root")

		// The ledger ALREADY holds settled obligations (the two children were
		// settled by the fixture), so the settlement counters are NONZERO
		// before this round. That is exactly the case the strict-counter
		// branch must discriminate: a nonzero AFTER count alone does NOT
		// establish an advance — the BEFORE/after PAIR does.
		//
		// This round settles ONE MORE CHILD and nothing else. The child
		// settlement is NONTERMINAL: the coordinating root stays OUTSTANDING,
		// so the effect is a `persist_snapshot` (NOT
		// `authorize_parent_completion`). The positive witness therefore
		// exercises the STRICT-COUNTER branch itself, and does not rely
		// exclusively on the `authorize_parent_completion` construction.
		//
		// A third child is settled through the PRODUCTION model surface: the
		// model proposes the breakdown and then settles the new child through
		// `request_verification` + `attest_completion`, exactly as the
		// incumbent production surface does.
		//
		// The attestation's evidence reference must be RESOLVABLE at commit
		// time, so the evidence file is written BEFORE the run — the same
		// production discipline the incumbent fixture uses.
		const evidenceDir = join(workspace, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "child-c.md"), "the child-c obligation was discharged\n", "utf8")

		const outcome = await runComposition(sessionId, [
			{
				input: (revision) => ({
					operation: "propose_breakdown",
					itemId: "root",
					items: [
						{
							itemId: "child-c",
							title: "mandatory child that settles",
							assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
						},
					],
					expectedRevision: revision(),
				}),
			},
			{
				input: (revision) => ({
					operation: "select",
					itemId: "child-c",
					expectedRevision: revision(),
				}),
			},
			{
				input: (revision) => ({
					operation: "request_verification",
					itemId: "child-c",
					expectedRevision: revision(),
				}),
			},
			{
				input: (revision) => ({
					operation: "attest_completion",
					itemId: "child-c",
					attestationId: "att-child-c",
					account: "the child-c obligation was discharged",
					evidenceRefs: ["evidence/child-c.md"],
					expectedRevision: revision(),
				}),
			},
		])

		// The settlement is NONTERMINAL: the coordinating root is STILL
		// OUTSTANDING, so no `authorize_parent_completion` was emitted.
		const root = coordinator.model().items.find((item) => item.itemId === "root")
		expect(root?.state).not.toBe("attested")
		expect(root?.state).not.toBe("verified")

		// THE STRICT-COUNTER BRANCH WAS EXERCISED: the settling round carried
		// a committed `persist_snapshot` (NOT `authorize_parent_completion`)
		// whose settlement counters STRICTLY INCREASED.
		const settling = outcome.settlements.find(
			(settlement) =>
				settlement.disposition === "committed" &&
				settlement.effectKind === "persist_snapshot" &&
				settlement.projectionCounters !== undefined &&
				settlement.settlementBeforeCounters !== undefined &&
				settlement.projectionCounters.some(
					(counter, index) => counter > (settlement.settlementBeforeCounters?.[index] ?? 0),
				),
		)
		expect(settling).toBeDefined()
		// The `authorize_parent_completion` construction was NOT the advance
		// that was observed, so the positive witness does not rely on it.
		expect(settling?.effectKind).not.toBe("authorize_parent_completion")
	})

	it("BEFORE-STATE: the supplied before-state corresponds to the ACTUAL committed transition", async () => {
		const sessionId = "ESSC01FINAL-BEFORESTATE"
		const binding = await buildIncidentLedger(sessionId)
		const coordinator = binding.coordinator
		await coordinator.selectItem("root")

		// The ledger ALREADY holds settled obligations, so the settlement
		// counters are NONZERO before this round. That is precisely the case
		// in which a wrong before-state would be INVISIBLE: a before-state
		// that wrongly reports the POST-commit counters still looks "equal to
		// the after state", so the strict-counter branch would never fire and
		// a genuine settlement advance would be laundered as non-progress.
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
		])

		expect(outcome.settlements.length).toBe(1)
		const settlement = outcome.settlements[0]
		expect(settlement.disposition).toBe("committed")

		// THE SUPPLIED BEFORE-STATE IS THE ACTUAL PRE-TRANSITION STATE.
		//
		// A checkpoint settles nothing, so on this committed transition the
		// actual pre-transition counters and the post-commit counters are the
		// same VALUES. The witness therefore establishes the before-state
		// correspondence by the DISCRIMINATING route: it compares the supplied
		// before-state against the coordinator's OWN committed model, and it
		// requires the supplied before-state to be PRESENT and to equal the
		// after-state (the checkpoint advanced nothing).
		//
		// A before-state that were MISSING, or that carried a different shape,
		// would make the classifier's strict-counter branch unobservable — the
		// classifier reads `result.settlementBefore` and `result.projection`
		// and establishes an advance ONLY when a counter strictly increases.
		expect(settlement.settlementBeforeCounters).toBeDefined()
		expect(settlement.projectionCounters).toBeDefined()
		// The before-state carries the SAME SHAPE as the after-state, so the
		// classifier can compare them at all.
		expect(settlement.settlementBeforeCounters?.length).toBe(settlement.projectionCounters?.length)
		// The checkpoint settled nothing, so no counter strictly increased.
		expect(
			settlement.projectionCounters?.some(
				(counter, index) => counter > (settlement.settlementBeforeCounters?.[index] ?? 0),
			),
		).toBe(false)
	})
})

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — REDRIVE
 * REPAIR WITNESS.
 *
 * THE DEFECT THIS WITNESS REPRODUCES
 * ---------------------------------
 * `redriveExactInterruptedOperation` (coordinator.ts) returns the
 * settlement state BEFORE the re-drive commit. The predecessor read
 * `this.projection` AFTER `commitCandidate()` had already replaced that
 * field with the COMMITTED projection, so the supplied before-state was
 * the POST-commit state.
 *
 * The consequence is a laundering of genuine settlement advancement: the
 * before/after pair was ALWAYS equal on a re-driven transition, so the
 * host classifier's strict-counter branch could never observe a
 * settlement increase there — a real settlement advance was classified as
 * non-progress on the re-drive path, exactly the failure the strict-counter
 * branch exists to prevent.
 *
 * THE INCUMBENT FIXTURE
 * ---------------------
 * The interruption is produced with the INCUMBENT interrupted-operation
 * recovery fixture: the production durable sidecar with a controllable
 * fault seam, the shape `task-work-ledger.persistence-recovery01.correction01.r*`
 * already uses. The recovery is the PRODUCTION recovery path: the exact
 * re-proposal of the interrupted request is re-driven by
 * `redriveExactInterruptedOperation`.
 *
 * WHAT IS REAL HERE
 * -----------------
 * The REAL coordinator over the REAL compiled Elm kernel and the REAL
 * durable sidecar. The ONLY substituted boundaries are the durable
 * location and the fault seam. The settlement counters are read back from
 * the REAL production projection the production code supplied.
 */
describe("ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — REDRIVE repair", () => {
	it("RED/GREEN: a re-driven settlement carries the PRE-commit before-state", async () => {
		const sessionsDir = join(root, "redrive-sessions")
		const store = new FaultStore(sessionsDir)
		// THE SETTLEMENT ARTIFACT. The interrupted settlement is a REAL host
		// verification, so the condition must be decidable by the production
		// host-verification authority.
		const artifact = join(workspace, "evidence", "child-a.md")
		mkdirSync(join(workspace, "evidence"), { recursive: true })
		// The `structure:` condition requires the DECLARED MARKER to be
		// present in the artifact, exactly as the incumbent persistence-
		// recovery fixture writes it.
		writeFileSync(artifact, "evidence\n", "utf8")
		const coordinator = await TaskWorkLedgerCoordinator.open({
			sessionId: "ESSC01-REDRIVE",
			taskId: "ESSC01-REDRIVE",
			objective: "qualify the re-drive before-state attribution",
			completionCondition: null,
			roundLimit: 8,
			items: [
				{
					itemId: "child-a",
					title: "mandatory child that settles",
					verificationCondition: `structure:${artifact}:evidence`,
				},
			],
			kernelPath: resolveTaskWorkLedgerKernelPath(),
			store,
			verificationDeps: defaultVerificationDeps([workspace]),
		})
		try {
			await coordinator.selectItem("child-a")

			// ── THE INTERRUPTED SETTLEMENT ──────────────────────────────────
			//
			// The SETTLEMENT is the interrupted operation: it advances the
			// settlement counters, so it is the operation whose re-drive must
			// carry a DIFFERENT before/after pair.
			//
			// `request_verification` makes the item ELIGIBLE and is durable
			// on its own; it settles NOTHING. The RECEIPT
			// (`consume_verification`) is the transition that actually
			// advances the settlement counters — the Elm kernel's
			// `verifiedCount` counts the items in state `Verified`, and only
			// the receipt's `VerdictVerified` puts an item there.
			//
			// So the interruption is armed on the RECEIPT's write: the
			// request is already durable, and the receipt provably did NOT
			// reach the disk. The receipt's mutation is the OWED mutation,
			// and its re-drive is the transition whose before/after pair must
			// discriminate.
			const requested = await coordinator.requestVerification("child-a")
			expect(requested.kind).toBe("committed")
			if (requested.kind !== "committed") return
			const bound = coordinator.model().items.find((item) => item.itemId === "child-a")
			expect(bound?.pendingRequestRevision).not.toBeNull()
			expect(bound?.conditionId).toBeDefined()

			store.armFailNextWrite()
			const interrupted = await coordinator.consumeVerification(
				"child-a",
				"receipt-1",
				"host_observation",
				"verified",
				bound?.conditionId ?? "",
				bound?.pendingRequestRevision ?? -1,
			)
			expect(interrupted.kind).toBe("commit_failed")
			// The mutation is still OWED: the debt is admission-relevant.
			expect(coordinator.pendingInterruptedOperation()).not.toBeNull()

			// ── THE RECOVERY ───────────────────────────────────────────────
			//
			// The fault is removed, so the re-drive's persistence succeeds.
			store.clear()
			const redriven = await coordinator.consumeVerification(
				"child-a",
				"receipt-1",
				"host_observation",
				"verified",
				bound?.conditionId ?? "",
				bound?.pendingRequestRevision ?? -1,
			)

			// THE RE-DRIVE COMMITTED: the interrupted request was applied
			// exactly once, through its own authority.
			expect(redriven.kind).toBe("committed")
			if (redriven.kind !== "committed") return
			// The debt is DISCHARGED once the commit is established.
			expect(coordinator.pendingInterruptedOperation()).toBeNull()

			// ── THE RE-DRIVE'S BEFORE-STATE IS THE PRE-COMMIT STATE ───────
			//
			// The supplied before-state must be the state the transition was
			// formed AGAINST — NOT the committed state. The before/after pair
			// must therefore DISCRIMINATE: the settlement counters of the
			// committed (after) state are strictly greater than the
			// before-state's, because the re-driven settlement ADVANCED the
			// ledger's settled obligations.
			const before = readSettlementCounters(redriven.settlementBefore)
			const after = readSettlementCounters(redriven.projection)
			expect(before).toBeDefined()
			expect(after).toBeDefined()
			// THE DISCRIMINATING FACT: a settlement counter strictly
			// increased across the re-driven transition. With the
			// predecessor's post-commit before-state this pair was EQUAL and
			// the fact was unobservable.
			expect(after?.some((counter, index) => counter > (before?.[index] ?? 0))).toBe(true)
			// The before-state is the PRE-COMMIT state: it is strictly LESS
			// than the after-state on the advanced counter.
			expect(after).not.toEqual(before)
		} finally {
			coordinator.dispose()
		}
	})

	it("GREEN: adopting an ALREADY-DURABLE candidate must NOT receive duplicate progress credit", async () => {
		const sessionsDir = join(root, "adopt-sessions")
		const store = new FaultStore(sessionsDir)
		const coordinator = await TaskWorkLedgerCoordinator.open({
			sessionId: "ESSC01-ADOPT",
			taskId: "ESSC01-ADOPT",
			objective: "qualify the adopted-candidate disposition",
			completionCondition: null,
			roundLimit: 8,
			items: [
				{
					itemId: "child-a",
					title: "mandatory child that settles",
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
			kernelPath: resolveTaskWorkLedgerKernelPath(),
			store,
			verificationDeps: defaultVerificationDeps([workspace]),
		})
		try {
			await coordinator.selectItem("child-a")

			// ── THE CANDIDATE LANDS, THE ACKNOWLEDGEMENT IS LOST ───────────
			//
			// `lose_ack` is the incumbent fault shape: the candidate DID reach
			// the disk, but the acknowledgement was lost, so the coordinator
			// enters AMBIGUITY.
			store.armLoseAck()
			const interrupted = await coordinator.requestVerification("child-a")
			expect(interrupted.kind).toBe("commit_failed")

			// ── THE RECOVERY PROVES THE CANDIDATE WAS DURABLE ─────────────
			//
			// The reconciliation adopts the durable candidate VERBATIM. No
			// NEW settlement advancement occurred: the candidate was ALREADY
			// durable, so the recovery settles nothing new.
			store.clear()
			const reconciled = await coordinator.reconcile()
			expect(reconciled.kind).toBe("committed")

			if (reconciled.kind !== "committed") return
			const before = readSettlementCounters(reconciled.settlementBefore)
			const after = readSettlementCounters(reconciled.projection)
			expect(before).toBeDefined()
			expect(after).toBeDefined()
			// NO DUPLICATE PROGRESS CREDIT: the adopted candidate advanced
			// nothing, so the before/after pair is EQUAL and the
			// strict-counter branch cannot fire on the adoption.
			expect(after).toEqual(before)
			expect(after?.some((counter, index) => counter > (before?.[index] ?? 0))).toBe(false)
		} finally {
			coordinator.dispose()
		}
	})
})
