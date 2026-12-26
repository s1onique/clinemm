/**
 * ACT-CLINEMM-ESR-01 — EXECUTION STAGNATION PROGRESS AUTHORITY QUALIFICATION.
 *
 * W1 PRODUCTION-SEAM WITNESSES (Q01–Q08) — SYNTHETIC_REAL, NEVER LIVE.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` (@cline/agents) and its REAL model/tool loop;
 *   - the REAL stagnation accounting, the REAL bounded decision history and
 *     the REAL `modelBehaviorTraceSink` abort/termination observation channel;
 *   - the REAL `ResourceAdmissionEnvelope` and the REAL qualified-construction
 *     boundary `establishTaskGlobalInferenceAuthority` (the production
 *     producer is `LocalRuntimeHost`, `sdk/packages/core/src/runtime/host/
 *     local-runtime-host.ts`);
 *   - the REAL production policy shape (5 / 2 / 4) and the REAL terminal
 *     authority `decideExecutionStagnationTermination`, installed exactly as
 *     `apps/vscode/src/sdk/cline-session-factory.ts` installs it.
 *
 * WHAT IS SYNTHETIC
 * -----------------
 *   - the scripted model transport and the tool handlers.
 *
 * THE INCIDENT TAIL BEING REPLAYED
 * --------------------------------
 * Incident `manual-incident-mxv0hzu6-1-9il6tt`, run `run_tizzRWiG`,
 * iterations 60–74: fifteen consecutive `inspected` rounds after an accepted
 * progress at iteration 59, with run instruction count 3 and episode
 * instruction count 0. The recovery evaluation was `available` at round 5
 * (run 3→4) and at round 10 (run 4→5 — the run-wide counter already EQUAL to
 * `maxTotalRecoveryInstructions = 4`), and the terminal evaluation at round
 * 15 was `episode_allowance_exhausted`.
 *
 * The incident build (`01e2a4f9b7e86e9cea634406b20ad62eb491a8d0`) is an
 * ancestor of ENTRY_HEAD and every stagnation production file is
 * byte-identical between them (`git diff --quiet` exits 0), so these
 * witnesses exercise the SAME stagnation source the incident ran. The
 * incident trace itself establishes the qualified migrated composition was
 * in force: `available` at run 4 / episode 1 AND `episode_allowance_exhausted`
 * at run 5 / episode 2 are produced ONLY when
 * `resolveRunWideRecoveryAuthorityRetired(containment) === true`.
 */

import { createHash } from "node:crypto";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ExecutionStagnationTerminalObservation,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import {
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	establishTaskGlobalInferenceAuthority,
	isCorrectiveInstructionAvailable,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./agent-runtime";
import { ResourceAdmissionEnvelope } from "./resource-admission";

/** The PRODUCTION stagnation policy shape (5 / 2 / 4). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** The qualified migrated composition: finite task-global authority, single agent. */
const QUALIFIED_COMPOSITION = {
	finiteTaskGlobalLogicalAuthority: true,
	singleAgentExecution: true,
} as const;

/**
 * `MAX_RECONNAISSANCE_CONTINUATION_ROUNDS`
 * (`sdk/packages/shared/src/agents/execution-stagnation.ts`) evaluates to
 * `(PRODUCTION_EXECUTION_STAGNATION_RECOVERY_CEILING + 1) * 5 * 6 = 150` for
 * the production values 4 / 5. It is not re-exported from `@cline/shared`,
 * so the witness states the production value explicitly.
 */
const NOVELTY_GRACE_ROUNDS = (4 + 1) * 5 * (5 + 1);

/** A deterministic scripted model transport. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			return (async function* () {})();
		}
		return (async function* () {
			for (const event of step()) yield event;
		})();
	}
}

/** One read-only inspection round (`read_source_file`: inspected). */
function inspectedStep(id: string): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: id,
			toolName: "read_source_file",
			inputText: JSON.stringify({ path: "src/index.ts" }),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** One round performing a successful native edit (qualified progress). */
function productiveStep(id: string): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: id,
			toolName: "apply_edit",
			inputText: JSON.stringify({
				path: "src/index.ts",
				old_text: "a",
				new_text: "b",
			}),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** One round calling a read-tool-shaped tool with the given tool name. */
function readToolStep(id: string, toolName: string): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: id,
			toolName,
			inputText: JSON.stringify({ path: "src/index.ts" }),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** A read-only inspection tool: the runtime classifies it `inspected`. */
function createInspectionTool(name = "read_source_file"): AgentTool {
	return {
		name,
		description: "Reads a source file",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			return `contents of ${String((input as { path?: unknown }).path ?? "")}`;
		},
	} as unknown as AgentTool;
}

/** A native edit tool: the runtime classifies it `edited`. */
function createEditTool(): AgentTool {
	return {
		name: "apply_edit",
		description: "Applies a native edit",
		inputSchema: { type: "object" },
		async execute() {
			return "edit applied";
		},
	} as unknown as AgentTool;
}

/**
 * The production read-tool observation digest: an opaque SHA-256 hex digest
 * of the observation content, never the content itself.
 */
function digestObservationForWitness(observation: unknown): string {
	const payload =
		typeof observation === "string"
			? observation
			: (JSON.stringify(observation) ?? "");
	return createHash("sha256").update(payload, "utf8").digest("hex");
}

/**
 * A tool in the PRODUCTION `read_files` observation-envelope shape.
 *
 * `novel` produces a fresh observation on every call; `repeating` produces
 * the SAME observation every call. The tool name decides whether the runtime
 * trusts the fact: only `TRUSTED_OBSERVATION_PRODUCERS` (`read_files`,
 * `search_codebase`) may establish an observation identity.
 */
function createReadFilesShapedTool(
	name: string,
	mode: "novel" | "repeating",
): AgentTool {
	let counter = 0;
	return {
		name,
		description: "Reads files and reports an observation identity",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const path = String((input as { path?: unknown }).path ?? "");
			counter += 1;
			const content =
				mode === "novel"
					? `content of ${path} #${counter}\n`
					: `content of ${path}\n`;
			return {
				query: `read:${path}`,
				result: content,
				success: true,
				observation: {
					observationId: digestObservationForWitness(content),
				},
			};
		},
	} as unknown as AgentTool;
}

/** Build `count` inspected rounds, continuing the call-id sequence. */
function inspectionRounds(
	startId: number,
	count: number,
): { steps: Array<() => AgentModelEvent[]>; nextId: number } {
	const steps: Array<() => AgentModelEvent[]> = [];
	let id = startId;
	for (let i = 0; i < count; i += 1) {
		steps.push(inspectedStep(`call_${id++}`));
	}
	return { steps, nextId: id };
}

/**
 * Reach the incident's iteration-59-equivalent state LEGITIMATELY through the
 * real production transitions.
 *
 * One warm-up cycle charges ONE recovery instruction in a fresh episode and
 * then resolves that episode with accepted progress, leaving the streak reset
 * by a productive round while the episode allowance is discharged and the
 * RUN-scoped counter is preserved:
 *
 *   5 inspected → charge (episode 0→1, run k→k+1) → edit (episode discharged)
 *   → 1 inspected (streak 1) → edit (streak reset, episode already 0) → run k+1
 *
 * Three cycles therefore arrive at: run instructions = 3, episode
 * instructions = 0, unproductive streak = 0 — the incident's iteration-59
 * state. The initial runtime state is the ordinary construction state; no
 * counter is injected.
 */
function warmupToIncidentStart(cycles: number): {
	steps: Array<() => AgentModelEvent[]>;
	nextId: number;
} {
	const steps: Array<() => AgentModelEvent[]> = [];
	let id = 0;
	for (let cycle = 0; cycle < cycles; cycle += 1) {
		for (let round = 0; round < 5; round += 1) {
			steps.push(inspectedStep(`call_${id++}`));
		}
		steps.push(productiveStep(`call_${id++}`));
		steps.push(inspectedStep(`call_${id++}`));
		steps.push(productiveStep(`call_${id++}`));
	}
	return { steps, nextId: id };
}

/**
 * The full incident-tail trajectory: the legitimate warm-up, then
 * `extraUnusedRounds` beyond the 15 inspected rounds of the incident tail.
 * Extra scripted rounds are NEVER requested when the terminal decision fires.
 */
function incidentTailTrajectory(
	extraUnusedRounds = 0,
): Array<() => AgentModelEvent[]> {
	const warm = warmupToIncidentStart(3);
	const tail = inspectionRounds(warm.nextId, 15 + extraUnusedRounds);
	return [...warm.steps, ...tail.steps];
}

/** One retained decision-history record, read back from the real snapshot. */
interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration?: number;
	readonly roundSeq?: number;
	readonly productivity?: string;
	readonly progressAccepted?: boolean;
	readonly transition?: string;
	readonly unproductiveRoundsBefore?: number;
	readonly unproductiveRoundsAfter?: number;
	readonly episodeInstructionsBefore?: number;
	readonly episodeInstructionsAfter?: number;
	readonly runInstructionsBefore?: number;
	readonly runInstructionsAfter?: number;
	readonly evaluationReason?: string;
	readonly attempt?: number;
	readonly recoveryAttemptRef?: string;
	readonly chargeSeq?: number;
	readonly injectionOutcome?: string;
	readonly instructionDigest?: string;
	readonly observedInstructionDigest?: string;
	readonly terminalEvaluation?: string;
	readonly terminalEvaluationSeq?: number;
	readonly terminalOutcome?: string;
	readonly stopReason?: string;
}

interface WitnessObservation extends ModelBehaviorTraceObservation {
	readonly kind: string;
}

interface WitnessRun {
	readonly status: string;
	readonly errorMessage: string | undefined;
	readonly dispatched: number;
	readonly consumed: number;
	readonly terminations: readonly string[];
	readonly records: readonly HistoryRecord[];
	readonly observations: readonly WitnessObservation[];
	readonly terminalObservation:
		| ExecutionStagnationTerminalObservation
		| undefined;
	readonly requests: readonly AgentModelRequest[];
}

interface WitnessOptions {
	readonly steps: Array<() => AgentModelEvent[]>;
	readonly composition: "qualified" | "legacy";
	readonly maxLogicalRequests?: number;
	readonly tools?: readonly AgentTool[];
	readonly maxIterations?: number;
}

/**
 * Run the REAL `AgentRuntime` with the REAL production stagnation policy and
 * the REAL production terminal authority, observing REAL decision history and
 * REAL model-behavior-trace events.
 */
async function runWitness(options: WitnessOptions): Promise<WitnessRun> {
	const model = new ScriptedModel(options.steps);
	const envelope = new ResourceAdmissionEnvelope({
		maxLogicalRequests: options.maxLogicalRequests ?? 500,
	});
	const observations: WitnessObservation[] = [];
	const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
		observations.push({ ...observation, kind });
	};
	const sink = {
		onModelRequestStart: (o: ModelBehaviorTraceObservation) => push("start", o),
		onModelRequestFinish: (o: ModelBehaviorTraceObservation) =>
			push("finish", o),
		onModelRequestError: (o: ModelBehaviorTraceObservation) => push("error", o),
		onModelRequestAbort: (o: ModelBehaviorTraceObservation) => push("abort", o),
		onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
			push("abort_requested", o),
		onRunTerminated: (o: ModelBehaviorTraceObservation) =>
			push("terminated", o),
	};
	const terminations: string[] = [];
	let terminalObservation: ExecutionStagnationTerminalObservation | undefined;
	const runtime = new AgentRuntime({
		model,
		tools: [...(options.tools ?? [createInspectionTool(), createEditTool()])],
		resourceBudget: envelope,
		...(options.composition === "qualified"
			? {
					taskGlobalInferenceAuthority: establishTaskGlobalInferenceAuthority({
						envelope,
						singleAgentExecution: true,
					}),
				}
			: {}),
		maxIterations: options.maxIterations ?? 200,
		modelBehaviorTraceSink: sink,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
				terminalObservation = observation;
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				);
				if (decision.kind !== "terminate") return undefined;
				terminations.push(decision.reason);
				return { terminate: true, reason: decision.reason };
			},
		},
	});
	let status = "returned";
	let errorMessage: string | undefined;
	try {
		const result = await runtime.run("Complete the bounded repair.");
		status = result.status;
		errorMessage = result.error?.message;
	} catch (raised) {
		status = "threw";
		errorMessage = (raised as Error).message;
	}
	const snapshot = runtime.executionStagnationDecisionSnapshot();
	return {
		status,
		errorMessage,
		dispatched: model.requests.length,
		consumed: envelope.snapshot().logicalRequests,
		terminations,
		records: (snapshot?.records ?? []) as unknown as HistoryRecord[],
		observations,
		terminalObservation,
		requests: model.requests,
	};
}

/** Retained records of one decision-history kind, in recorded order. */
function byKind(
	records: readonly HistoryRecord[],
	kind: string,
): HistoryRecord[] {
	return records.filter((record) => record.kind === kind);
}

/** The single `abort_requested` observation payload of a witness run. */
function abortPayload(run: WitnessRun): Readonly<Record<string, unknown>> {
	const abort = run.observations.find(
		(observation) => observation.kind === "abort_requested",
	);
	expect(abort).toBeDefined();
	return abort?.payload ?? {};
}

// ---------------------------------------------------------------------------
// Q01 — THE INCIDENT TAIL ON THE REAL PRODUCTION SEAM
// ---------------------------------------------------------------------------

describe("ESR-01 Q01 — incident tail on the real production seam (SYNTHETIC_REAL)", () => {
	it("reproduces the recorded decision sequence: charge at 5 and 10, terminal at 15", async () => {
		const run = await runWitness({
			steps: incidentTailTrajectory(0),
			composition: "qualified",
		});

		expect(run.status).toBe("aborted");
		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);
		expect(run.errorMessage).toBeUndefined();

		// --- the fifteen incident-tail rounds classified as inspected ---------
		const observations = byKind(run.records, "round_observation");
		expect(observations).toHaveLength(24 + 15);
		for (const round of observations.slice(-15)) {
			expect(round.productivity).toBe("inspected");
			expect(round.progressAccepted).toBe(false);
		}

		// --- the recorded evaluation reason sequence --------------------------
		const evaluations = byKind(run.records, "recovery_evaluation");
		expect(evaluations.slice(-15).map((e) => e.evaluationReason)).toEqual([
			"below_threshold",
			"below_threshold",
			"below_threshold",
			"below_threshold",
			"available",
			"below_threshold",
			"below_threshold",
			"below_threshold",
			"below_threshold",
			"available",
			"below_threshold",
			"below_threshold",
			"below_threshold",
			"below_threshold",
			"episode_allowance_exhausted",
		]);

		// --- the two incident-tail charges: the recorded counter transitions --
		const charges = byKind(run.records, "recovery_charge");
		expect(charges).toHaveLength(5); // 3 warm-up episode charges + 2 tail charges
		const tailCharges = charges.slice(-2);
		expect(
			tailCharges.map((charge) => [
				charge.episodeInstructionsBefore,
				charge.episodeInstructionsAfter,
				charge.runInstructionsBefore,
				charge.runInstructionsAfter,
			]),
		).toEqual([
			[0, 1, 3, 4],
			[1, 2, 4, 5],
		]);
		expect(tailCharges.map((charge) => charge.attempt)).toEqual([1, 2]);
		expect(tailCharges.map((charge) => charge.transition)).toEqual([
			"episode_charged",
			"episode_charged",
		]);
		for (const charge of tailCharges) {
			expect(charge.unproductiveRoundsBefore).toBe(5);
			expect(charge.unproductiveRoundsAfter).toBe(0);
			// the incident recorded the charge ONE sequence after its evaluation
			// (seq 165→166 and 179→180) and the evaluation joins to the round.
			const evaluation = evaluations.find((e) => e.seq === charge.roundSeq);
			expect(evaluation?.evaluationReason).toBe("available");
			expect(charge.seq).toBe((evaluation?.seq ?? -1) + 1);
			const round = observations.find((o) => o.seq === evaluation?.roundSeq);
			expect(round?.productivity).toBe("inspected");
		}

		// --- charge, inclusion and delivery are distinct facts ----------------
		const injections = byKind(run.records, "recovery_injection");
		const deliveries = byKind(run.records, "recovery_delivery");
		expect(injections).toHaveLength(5);
		expect(deliveries).toHaveLength(5);
		for (const charge of charges) {
			const injection = injections.find(
				(i) => i.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			expect(injection?.chargeSeq).toBe(charge.seq);
			expect(injection?.injectionOutcome).toBe("injected");
			expect(injection?.observedInstructionDigest).toBe(
				charge.instructionDigest,
			);
			const delivered = deliveries.filter(
				(d) => d.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			expect(delivered).toHaveLength(1);
		}

		// --- terminal evaluation and application ------------------------------
		const terminalEvaluations = byKind(run.records, "terminal_evaluation");
		const terminalApplications = byKind(run.records, "terminal_application");
		expect(terminalEvaluations).toHaveLength(1);
		expect(terminalApplications).toHaveLength(1);
		expect(terminalEvaluations[0].terminalEvaluation).toBe(
			"recovery_exhausted",
		);
		expect(terminalEvaluations[0].stopReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		expect(terminalApplications[0].terminalOutcome).toBe("applied");
		expect(terminalApplications[0].terminalEvaluationSeq).toBe(
			terminalEvaluations[0].seq,
		);
		expect(terminalApplications[0].stopReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		expect(run.records.at(-1)?.kind).toBe("terminal_application");

		// --- the abort payload carries the recorded terminal provenance ------
		const payload = abortPayload(run);
		expect(payload.stopAuthority).toBe("terminal_authority");
		expect(payload.abortOrigin).toBe("runtime_controlled_stop");
		expect(payload.stopReason).toBe(EXECUTION_STAGNATION_TERMINATION_REASON);
		expect(payload.stagnationTerminalEvaluation).toBe("recovery_exhausted");
		expect(payload.stagnationTerminalOutcome).toBe("requested");
		expect(payload.stagnationTerminalEvaluationSeq).toBe(
			terminalEvaluations[0].seq,
		);
		expect(payload.stagnationStopReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		expect(payload.stagnationUnproductiveRounds).toBe(5);
		expect(payload.stagnationEpisodeInstructionsInjected).toBe(2);
		expect(payload.stagnationRunInstructionsInjected).toBe(5);
		expect(payload.stagnationCurrentlyExhaustedBy).toBe("episode_allowance");
		expect(payload.stagnationExhaustionPredicatePrecedence).toBe(
			"episode_allowance_first",
		);
		expect(payload.stagnationLastRecoveryAttempt).toBe(2);
		expect(payload.stagnationLastRecoveryChargeSeq).toBe(tailCharges[1].seq);
		expect(payload.stagnationAuthorizedInterventionReachable).toBe(false);
	});
});

// ---------------------------------------------------------------------------
// Q02 — RUN COUNT AT THE CONFIGURED MAX, EPISODE ALLOWANCE REMAINING
// ---------------------------------------------------------------------------

describe("ESR-01 Q02 — run count at the configured max with episode allowance remaining", () => {
	it("qualified finite task-global composition ADMITS the recovery at run 4 (run 4→5)", async () => {
		const run = await runWitness({
			steps: incidentTailTrajectory(0),
			composition: "qualified",
		});
		const charges = byKind(run.records, "recovery_charge");
		const atCeiling = charges.filter(
			(charge) => charge.runInstructionsBefore === 4,
		);
		expect(atCeiling).toHaveLength(1);
		expect(atCeiling[0].episodeInstructionsBefore).toBe(1);
		expect(atCeiling[0].episodeInstructionsAfter).toBe(2);
		expect(atCeiling[0].runInstructionsAfter).toBe(5);
		// the evaluation that admitted it is `available`, NOT a run-ceiling refusal
		const evaluation = byKind(run.records, "recovery_evaluation").find(
			(e) => e.seq === atCeiling[0].roundSeq,
		);
		expect(evaluation?.evaluationReason).toBe("available");
		// the terminal observation RESOLVES the qualified containment, which is
		// exactly why the run ceiling is observational rather than binding here.
		expect(run.terminalObservation?.containment).toEqual(QUALIFIED_COMPOSITION);
		expect(run.terminalObservation?.unproductiveRounds).toBe(5);
		expect(run.terminalObservation?.recoveryInstructionsInjected).toBe(2);
		expect(run.terminalObservation?.runRecoveryInstructionsInjected).toBe(5);
	});

	it("legacy composition (unretired run-wide authority) REFUSES at run 4 and never charges 4→5", async () => {
		const run = await runWitness({
			steps: incidentTailTrajectory(0),
			composition: "legacy",
		});
		expect(run.status).toBe("aborted");
		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);
		const charges = byKind(run.records, "recovery_charge");
		expect(charges).toHaveLength(4); // 3 warm-up + 1 tail charge; no 4→5
		expect(Math.max(...charges.map((c) => c.runInstructionsAfter ?? 0))).toBe(
			4,
		);
		const reasons = byKind(run.records, "recovery_evaluation").map(
			(e) => e.evaluationReason,
		);
		expect(reasons.at(-1)).toBe("run_ceiling_exhausted");
		// the run stops at the 10th incident-tail round (the run-ceiling refusal),
		// not at the 15th (the episode-allowance terminal)
		expect(run.dispatched).toBe(24 + 10);
	});
});

// ---------------------------------------------------------------------------
// Q03 — EPISODE ALLOWANCE AT MAX, RUN CAP AT THE EXACT BOUNDARY, PRECEDENCE
// ---------------------------------------------------------------------------

describe("ESR-01 Q03 — episode allowance at max and the run cap boundary; deterministic precedence", () => {
	it("the shared admission predicate has one deterministic answer at every boundary", () => {
		// episode 0 / run 0: below both limits
		expect(isCorrectiveInstructionAvailable(0, 0, 2, 4, undefined)).toBe(true);
		// episode below max, run EXACTLY at the max: legacy refuses, migrated admits
		expect(isCorrectiveInstructionAvailable(1, 3, 2, 4, undefined)).toBe(true);
		expect(isCorrectiveInstructionAvailable(1, 4, 2, 4, undefined)).toBe(false);
		expect(
			isCorrectiveInstructionAvailable(1, 4, 2, 4, QUALIFIED_COMPOSITION),
		).toBe(true);
		// episode EXACTLY at max: refused in BOTH compositions, at any run count
		expect(isCorrectiveInstructionAvailable(2, 3, 2, 4, undefined)).toBe(false);
		expect(isCorrectiveInstructionAvailable(2, 4, 2, 4, undefined)).toBe(false);
		expect(
			isCorrectiveInstructionAvailable(2, 4, 2, 4, QUALIFIED_COMPOSITION),
		).toBe(false);
		expect(
			isCorrectiveInstructionAvailable(2, 5, 2, 4, QUALIFIED_COMPOSITION),
		).toBe(false);
		// above both limits: refused
		expect(isCorrectiveInstructionAvailable(3, 5, 2, 4, undefined)).toBe(false);
	});

	it("legacy reports both_exhausted while the migrated composition reports episode_allowance_exhausted", async () => {
		const boundaryTrajectory = (): Array<() => AgentModelEvent[]> => {
			const steps: Array<() => AgentModelEvent[]> = [];
			let id = 0;
			const inspect = (count: number) => {
				for (let i = 0; i < count; i += 1) {
					steps.push(inspectedStep(`call_${id++}`));
				}
			};
			// Episode A: two charges in ONE episode (episode 0→1→2, run 0→1→2),
			// then an accepted edit discharges the episode and preserves the run.
			inspect(5);
			inspect(5);
			steps.push(productiveStep(`call_${id++}`));
			// Episode B: two charges in ONE episode (episode 0→1→2, run 2→3→4).
			inspect(5);
			inspect(5);
			// The boundary: episode AT max (2) and run AT the exact cap (4).
			inspect(5);
			return steps;
		};

		const migrated = await runWitness({
			steps: boundaryTrajectory(),
			composition: "qualified",
		});
		const legacy = await runWitness({
			steps: boundaryTrajectory(),
			composition: "legacy",
		});

		expect(migrated.terminations).toEqual([
			EXECUTION_STAGNATION_TERMINATION_REASON,
		]);
		expect(legacy.terminations).toEqual([
			EXECUTION_STAGNATION_TERMINATION_REASON,
		]);

		const migratedReasons = byKind(migrated.records, "recovery_evaluation").map(
			(r) => r.evaluationReason,
		);
		const legacyReasons = byKind(legacy.records, "recovery_evaluation").map(
			(r) => r.evaluationReason,
		);
		expect(migratedReasons.at(-1)).toBe("episode_allowance_exhausted");
		expect(migratedReasons).not.toContain("both_exhausted");
		expect(legacyReasons.at(-1)).toBe("both_exhausted");
		expect(legacyReasons).not.toContain("episode_allowance_exhausted");

		// both runs reached the SAME accounting boundary: episode 2, run 4
		const lastMigratedCharge = byKind(migrated.records, "recovery_charge").at(
			-1,
		);
		const lastLegacyCharge = byKind(legacy.records, "recovery_charge").at(-1);
		expect([
			lastMigratedCharge?.episodeInstructionsAfter,
			lastMigratedCharge?.runInstructionsAfter,
		]).toEqual([2, 4]);
		expect([
			lastLegacyCharge?.episodeInstructionsAfter,
			lastLegacyCharge?.runInstructionsAfter,
		]).toEqual([2, 4]);

		// the legacy run never exceeded the configured run max
		expect(
			Math.max(...legacy.records.map((r) => r.runInstructionsAfter ?? 0)),
		).toBe(4);

		// the reported exhaustion limit applies a deterministic episode-first
		// precedence in BOTH compositions
		for (const run of [migrated, legacy]) {
			const payload = abortPayload(run);
			expect(payload.stagnationCurrentlyExhaustedBy).toBe("episode_allowance");
			expect(payload.stagnationExhaustionPredicatePrecedence).toBe(
				"episode_allowance_first",
			);
		}
	});
});

// ---------------------------------------------------------------------------
// Q04 — ACCEPTED PROGRESS RESETS ONLY THE AUTHORIZED COUNTERS
// ---------------------------------------------------------------------------

describe("ESR-01 Q04 — accepted progress resets ONLY the authorized counters", () => {
	it("discharges the streak and the episode allowance, preserves the run counter", async () => {
		const run = await runWitness({
			steps: incidentTailTrajectory(0),
			composition: "qualified",
		});
		const observations = byKind(run.records, "round_observation");
		const acceptances = byKind(run.records, "progress_acceptance");

		expect(acceptances).toHaveLength(6); // two accepted edits per warm-up cycle
		for (const acceptance of acceptances) {
			expect(acceptance.productivity).toBe("edited");
			expect(acceptance.progressAccepted).toBe(true);
			expect(acceptance.unproductiveRoundsAfter).toBe(0);
			expect(acceptance.episodeInstructionsAfter).toBe(0);
			// the RUN-scoped counter is NEVER rewritten by progress
			expect(acceptance.runInstructionsAfter).toBe(
				acceptance.runInstructionsBefore,
			);
			// the acceptance joins to the ROUND whose verdict it accepted
			const round = observations.find((o) => o.seq === acceptance.roundSeq);
			expect(round?.progressAccepted).toBe(true);
			expect(round?.productivity).toBe("edited");
		}

		// accepted progress inside a charged episode discharges the EPISODE
		// allowance and preserves the run-scoped counter
		const episodeDischarges = acceptances.filter(
			(a) => a.episodeInstructionsBefore === 1,
		);
		expect(episodeDischarges).toHaveLength(3);
		for (const discharge of episodeDischarges) {
			expect(discharge.transition).toBe("episode_reset");
			expect(discharge.episodeInstructionsAfter).toBe(0);
			expect(discharge.runInstructionsAfter).toBe(
				discharge.runInstructionsBefore,
			);
			expect(discharge.unproductiveRoundsAfter).toBe(0);
		}

		// a productive round with no open episode only resets the streak
		const streakResets = acceptances.filter(
			(a) => a.episodeInstructionsBefore === 0,
		);
		expect(streakResets).toHaveLength(3);
		for (const reset of streakResets) {
			expect(reset.transition).toBe("streak_reset");
			expect(reset.unproductiveRoundsBefore).toBe(1);
			expect(reset.unproductiveRoundsAfter).toBe(0);
		}

		// no round observation changes the RUN-scoped counter, and the EPISODE
		// allowance is only ever DISCHARGED by accepted progress — never inflated
		for (const round of observations) {
			expect(round.runInstructionsAfter).toBe(round.runInstructionsBefore);
			expect(round.episodeInstructionsAfter).toBeLessThanOrEqual(
				round.episodeInstructionsBefore ?? 0,
			);
			if (round.progressAccepted !== true) {
				expect(round.episodeInstructionsAfter).toBe(
					round.episodeInstructionsBefore,
				);
			}
		}

		// every inspected round advances the streak by EXACTLY one
		const inspected = observations.filter(
			(o) => o.productivity === "inspected",
		);
		expect(inspected).toHaveLength(3 * 6 + 15);
		for (const round of inspected) {
			expect(round.progressAccepted).toBe(false);
			expect(round.transition).toBe("advanced");
			expect(round.unproductiveRoundsAfter).toBe(
				(round.unproductiveRoundsBefore ?? -1) + 1,
			);
		}

		// the budgets moved ONLY at recovery_charge boundaries, by exactly one each
		const charges = byKind(run.records, "recovery_charge");
		expect(charges.map((c) => c.episodeInstructionsAfter)).toEqual([
			1, 1, 1, 1, 2,
		]);
		expect(charges.map((c) => c.runInstructionsAfter)).toEqual([1, 2, 3, 4, 5]);
		for (const charge of charges) {
			expect(charge.episodeInstructionsAfter).toBe(
				(charge.episodeInstructionsBefore ?? -1) + 1,
			);
			expect(charge.runInstructionsAfter).toBe(
				(charge.runInstructionsBefore ?? -1) + 1,
			);
			expect(charge.unproductiveRoundsBefore).toBe(5);
			expect(charge.unproductiveRoundsAfter).toBe(0);
		}
		// total run growth equals the number of charges: no unexplained inflation
		expect(
			Math.max(...run.records.map((r) => r.runInstructionsAfter ?? 0)),
		).toBe(charges.length);
	});
});

// ---------------------------------------------------------------------------
// Q05 — CHARGE, DELIVERY, DUPLICATE DELIVERY AND TERMINAL APPLICATION
// ---------------------------------------------------------------------------

describe("ESR-01 Q05 — charge, delivery, duplicate delivery and terminal application", () => {
	it("conserves one charge and one delivery per attempt and one terminal application", async () => {
		const run = await runWitness({
			steps: incidentTailTrajectory(0),
			composition: "qualified",
		});
		const charges = byKind(run.records, "recovery_charge");
		const injections = byKind(run.records, "recovery_injection");
		const deliveries = byKind(run.records, "recovery_delivery");
		const terminalEvaluations = byKind(run.records, "terminal_evaluation");
		const terminalApplications = byKind(run.records, "terminal_application");

		expect(charges).toHaveLength(5);
		expect(injections).toHaveLength(5);
		expect(deliveries).toHaveLength(5);
		expect(new Set(charges.map((c) => c.recoveryAttemptRef)).size).toBe(5);

		for (const charge of charges) {
			const injection = injections.find(
				(i) => i.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			expect(injection?.chargeSeq).toBe(charge.seq);
			expect(injection?.injectionOutcome).toBe("injected");
			expect(injection?.observedInstructionDigest).toBe(
				charge.instructionDigest,
			);
			const delivered = deliveries.filter(
				(d) => d.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			expect(delivered).toHaveLength(1);
		}

		// the retained instruction is carried by many later requests, yet each
		// attempt is credited ONCE: 39 requests vs 5 deliveries
		expect(run.dispatched).toBe(24 + 15);
		expect(new Set(deliveries.map((d) => d.recoveryAttemptRef)).size).toBe(5);

		// terminal evaluation and application are each recorded EXACTLY ONCE
		expect(terminalEvaluations).toHaveLength(1);
		expect(terminalApplications).toHaveLength(1);
		const evaluation = terminalEvaluations[0];
		const application = terminalApplications[0];
		expect(evaluation.terminalEvaluation).toBe("recovery_exhausted");
		expect(evaluation.stopReason).toBe(EXECUTION_STAGNATION_TERMINATION_REASON);
		expect(application.terminalOutcome).toBe("applied");
		expect(application.terminalEvaluationSeq).toBe(evaluation.seq);
		expect(application.terminalEvaluation).toBe("recovery_exhausted");
		expect(application.stopReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		// no charge follows the terminal evaluation, and the application is LAST
		expect(charges.every((c) => c.seq < evaluation.seq)).toBe(true);
		expect(run.records.at(-1)?.kind).toBe("terminal_application");
		// the abort is requested once and the run is terminated once
		expect(
			run.observations.filter((o) => o.kind === "abort_requested"),
		).toHaveLength(1);
		expect(
			run.observations.filter((o) => o.kind === "terminated"),
		).toHaveLength(1);
	});
});

// ---------------------------------------------------------------------------
// Q06 — REPEATED INSPECTION WITHOUT ACCEPTED PROGRESS STAYS BOUNDED
// ---------------------------------------------------------------------------

describe("ESR-01 Q06 — repeated inspection without accepted progress stays bounded", () => {
	it("stops at the bounded terminal decision and dispatches nothing afterwards", async () => {
		// 20 extra scripted rounds are available but must NEVER be requested
		const run = await runWitness({
			steps: incidentTailTrajectory(20),
			composition: "qualified",
		});
		expect(run.status).toBe("aborted");
		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);
		expect(run.dispatched).toBe(24 + 15);
		expect(run.consumed).toBe(run.dispatched);
		expect(run.observations.filter((o) => o.kind === "start")).toHaveLength(
			24 + 15,
		);

		const charges = byKind(run.records, "recovery_charge");
		expect(charges).toHaveLength(5);
		// no episode ever carries more than maxRecoveryInstructions charges
		expect(
			Math.max(...charges.map((c) => c.episodeInstructionsAfter ?? 0)),
		).toBe(2);

		// no charge after the terminal evaluation and no repeated application
		const terminalEvaluations = byKind(run.records, "terminal_evaluation");
		expect(terminalEvaluations).toHaveLength(1);
		expect(byKind(run.records, "terminal_application")).toHaveLength(1);
		expect(charges.every((c) => c.seq < terminalEvaluations[0].seq)).toBe(true);
		// nothing follows the terminal application: no auto-resume, no renewal
		expect(run.records.at(-1)?.kind).toBe("terminal_application");
	});
});

// ---------------------------------------------------------------------------
// Q08 — TERMINAL PUBLICATION RETAINS THE ACTUAL REASON
// ---------------------------------------------------------------------------

describe("ESR-01 Q08 — terminal publication retains the actual reason", () => {
	it("publishes the canonical stop reason and authority on the observed channels", async () => {
		const run = await runWitness({
			steps: incidentTailTrajectory(0),
			composition: "qualified",
		});
		expect(run.status).toBe("aborted");

		const abort = run.observations.find((o) => o.kind === "abort_requested");
		expect(abort?.payload.abortOrigin).toBe("runtime_controlled_stop");
		expect(abort?.payload.stopAuthority).toBe("terminal_authority");
		expect(abort?.payload.stopReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		expect(abort?.payload.stagnationTerminalOutcome).toBe("requested");

		const terminated = run.observations.find((o) => o.kind === "terminated");
		expect(terminated).toBeDefined();
		const payload = terminated?.payload ?? {};
		expect(payload.status).toBe("aborted");
		expect(payload.stopReason).toBe(EXECUTION_STAGNATION_TERMINATION_REASON);
		expect(payload.stagnationTerminalEvaluation).toBe("recovery_exhausted");
		expect(payload.stagnationTerminalOutcome).toBe("applied");
		// the applied outcome joins to the ONE terminal evaluation recorded, and
		// carries the ACTUAL application record (including its sequence identity)
		const terminalEvaluations = byKind(run.records, "terminal_evaluation");
		expect(payload.stagnationTerminalEvaluationSeq).toBe(
			terminalEvaluations[0].seq,
		);
		const application = payload.stagnationTerminalApplication as
			| Record<string, unknown>
			| undefined;
		expect(application?.kind).toBe("terminal_application");
		expect(application?.terminalOutcome).toBe("applied");
		expect(application?.stopReason).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
	});
});

// ---------------------------------------------------------------------------
// Q07 — TRUSTED READ-ONLY OBSERVATION IDENTITY VS REPEATED INSPECTION
// ---------------------------------------------------------------------------

describe("ESR-01 Q07 — trusted read-only observation identity vs repeated inspection", () => {
	it("repeated identical trusted observations are charged to the streak like inspection", async () => {
		const steps: Array<() => AgentModelEvent[]> = [];
		for (let i = 0; i < 6; i += 1) {
			steps.push(readToolStep(`call_${i}`, "read_files"));
		}
		const run = await runWitness({
			steps,
			composition: "qualified",
			tools: [
				createReadFilesShapedTool("read_files", "repeating"),
				createEditTool(),
			],
		});
		const observed = byKind(run.records, "round_observation");
		expect(
			observed.every(
				(o) => o.productivity === "inspected" && o.progressAccepted === false,
			),
		).toBe(true);
		// a repeated observation advances the streak exactly like inspection
		//
		// ESPC-02: the FIRST trusted observation of the run establishes new
		// evidence (the episode has seen nothing yet), so the first round is
		// an ADVANCE (streak 0) and the remaining five are repetitions
		// charged in full.
		expect(observed.slice(0, 6).map((o) => o.unproductiveRoundsAfter)).toEqual([
			0, 1, 2, 3, 4, 5,
		]);
		expect(byKind(run.records, "recovery_charge")).toHaveLength(1);
	});

	it("a NOVEL trusted observation identity is a BOUNDED grace, never accepted progress", async () => {
		const steps: Array<() => AgentModelEvent[]> = [];
		for (let i = 0; i < NOVELTY_GRACE_ROUNDS + 6; i += 1) {
			steps.push(readToolStep(`call_${i}`, "read_files"));
		}
		const run = await runWitness({
			steps,
			composition: "qualified",
			tools: [
				createReadFilesShapedTool("read_files", "novel"),
				createEditTool(),
			],
		});
		const observed = byKind(run.records, "round_observation");
		// activity is NEVER accepted as progress
		expect(
			observed.every(
				(o) => o.productivity === "inspected" && o.progressAccepted === false,
			),
		).toBe(true);
		// -----------------------------------------------------------------
		// ACT-CLINEMM-ESPC-03-C1-C2 (F04) — RECONCILED TO THE ACTUAL ESPC
		// CONTRACT. The predecessor assertions here encoded SUPERSEDED
		// semantics: they required the post-grace rounds to CHARGE the streak
		// ([1,2,3,4]) and to fire a recovery charge. Under the amended ESPC
		// contract an admitted-novel inspection is NOT a non-advancing round:
		// it BREAKS the streak (leaves it at 0) EVEN WHEN the continuation
		// entitlement is spent, and the finite containment of endless novel
		// inspection is carried by the INDEPENDENT over-bound continuation run
		// (`exhaustedContinuationRounds`), reported under its OWN distinct
		// terminal reason — never as a fabricated streak increment or a
		// recovery charge.
		//
		// THE PER-BOUNDARY FACTS (observed on the real runtime):
		//   - 150 ENTITLED advances (the finite novelty grace), then
		//   - 5 over-bound continuation rounds (exhaustedContinuationRounds
		//     1..5), threshold = 5, after which the independent bound stops.
		//   Total preserved rounds = NOVELTY_GRACE_ROUNDS + threshold = 155.
		//   The +5 is NOT extra grace: it is the bounded over-bound run that
		//   the independent containment allows before it MUST stop.
		const overBoundThreshold = PRODUCTION_POLICY.unproductiveRoundThreshold;
		const preserved = observed.filter((o) => o.transition === "preserved");
		expect(preserved).toHaveLength(NOVELTY_GRACE_ROUNDS + overBoundThreshold);

		// NO FABRICATED STREAK INCREMENT: every advancing round (entitled AND
		// over-bound) leaves the consecutive non-advancement streak at 0.
		for (const round of preserved) {
			expect(round.unproductiveRoundsAfter).toBe(
				round.unproductiveRoundsBefore,
			);
			expect(round.unproductiveRoundsAfter).toBe(0);
		}

		// NO FABRICATED RECOVERY CHARGE: exhaustion of the entitlement is not
		// a resolved episode, not an edit and not completion.
		expect(byKind(run.records, "recovery_charge")).toHaveLength(0);

		// THE ACTUAL TERMINAL REASON: the DISTINCT reconnaissance cause — not
		// the stagnation reason (which would assert non-advancement that was
		// never observed) and not recovery-undelivered.
		expect(run.terminations).toEqual([
			EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
		]);
		expect(run.status).toBe("aborted");

		// NO EXTRA DISPATCH AFTER THE APPLIED TERMINAL: the run stops exactly
		// at the independent bound (150 entitled + 5 over-bound).
		expect(run.dispatched).toBe(NOVELTY_GRACE_ROUNDS + overBoundThreshold);

		// The terminal observation names the REAL binding limit truthfully:
		// streak 0, the over-bound continuation run at the threshold.
		expect(run.terminalObservation?.unproductiveRounds).toBe(0);
		expect(run.terminalObservation?.exhaustedContinuationRounds).toBe(
			overBoundThreshold,
		);
		// A merely-prospective intervention is NOT actionable now.
		expect(run.terminalObservation?.authorizedInterventionActionable).toBe(
			false,
		);
	});

	it("the SAME envelope from an UNTRUSTED producer name grants no observation identity", async () => {
		const steps: Array<() => AgentModelEvent[]> = [];
		for (let i = 0; i < 6; i += 1) {
			steps.push(readToolStep(`call_${i}`, "read_source_file"));
		}
		const run = await runWitness({
			steps,
			composition: "qualified",
			tools: [
				createReadFilesShapedTool("read_source_file", "novel"),
				createEditTool(),
			],
		});
		const observed = byKind(run.records, "round_observation");
		expect(observed.filter((o) => o.transition === "preserved")).toHaveLength(
			0,
		);
		expect(observed.slice(0, 5).map((o) => o.unproductiveRoundsAfter)).toEqual([
			1, 2, 3, 4, 5,
		]);
		expect(byKind(run.records, "recovery_charge")).toHaveLength(1);
	});
});
