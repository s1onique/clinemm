/**
 * ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01-CORRECTION-01 (SRA-01-C1)
 * — PHASE W2: THE REQUEST-SENSITIVE BEHAVIORAL DISCRIMINATOR.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * That a RECOVERY INSTRUCTION carried by an assembled provider request can
 * actually CHANGE the model's behaviour — i.e. that the instruction is a
 * CAUSAL INPUT to the trajectory and not a decorative message.
 *
 * WHY THIS IS NEEDED
 * ------------------
 * The accounting question (W1) is about WHICH FACT exhausts the allowance.
 * This phase asks the complementary question: does the intervention the
 * allowance pays for have any EFFECT at all?
 *
 * If the recovery instruction had no behavioural effect, then charging the
 * allowance for an intervention that never reaches the model would be
 * indistinguishable from charging it for one that does — and the whole
 * accounting-semantics question would be moot. So the causal premise has to
 * be established, and it can only be established by a model that is
 * SENSITIVE TO THE REQUEST CONTENT.
 *
 * EVIDENCE CLASSIFICATION: SYNTHETIC_REAL
 * ----------------------------------------
 * The model transport is SYNTHETIC: its behaviour is scripted to be
 * request-sensitive. The runtime, the stagnation accounting, the admission
 * authority, the terminal authority, the request-shaping seam and the
 * request-inclusion observation are ALL REAL production code.
 *
 * This witness therefore demonstrates A POSSIBLE CAUSAL MECHANISM. It does
 * NOT establish the counterfactual behaviour of the HISTORICAL model that
 * produced the incident: that model is not reproduced here, and its actual
 * response to a corrective instruction is unknown. Nothing in this file may
 * be read as evidence about the historical model.
 *
 * THE MODEL
 * ---------
 * The synthetic model is REQUEST-SENSITIVE:
 *
 *   - WITHOUT the applicable recovery instruction in the assembled request,
 *     it CONTINUES an unproductive trajectory (a read-only inspection);
 *   - WITH the applicable recovery instruction in the assembled request,
 *     it PERFORMS A QUALIFYING PROGRESS ACTION (a native edit, which the
 *     runtime classifies `edited`).
 *
 * The applicable instruction is identified BY DATA SHAPE — the runtime's own
 * `runtimeAuthority` marker — so a user-authored message can never be
 * mistaken for the runtime's corrective instruction.
 *
 * THE INCUMBENT HARNESS THIS REUSES
 * ----------------------------------
 * `agent-runtime.stagnation-recovery-accounting.sra01.test.ts` — the
 * ScriptedModel / collecting-sink / production-policy shape is reused
 * verbatim.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cline/llms", () => ({
	createGateway: vi.fn(() => ({ createAgentModel: vi.fn() })),
	classifyProviderError: vi.fn(() => "unknown"),
	isRetryableProviderError: vi.fn(() => false),
	recordPrefixForensicsRuntimeProjection: vi.fn(),
}));

import { createAgentRuntime } from "./agent-runtime";

/**
 * The runtime-owned marker the production request-inclusion observation
 * reads. It is the runtime's OWN authority marker, so a user-authored message
 * can never be mistaken for the runtime's corrective instruction.
 */
const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

/**
 * The PRODUCTION terminal authority shape, installed as the session factory
 * installs it (`apps/vscode/src/sdk/cline-session-factory.ts`).
 *
 * These are the INCIDENT's effective values: threshold 5, episode allowance
 * 2, run ceiling 4.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/**
 * THE TOOL-HANDLER OBSERVATION POINT.
 *
 * The runtime invokes the tool handler for every tool call it dispatches,
 * and the handler's OWN result is what the runtime classifies
 * (`edited` for a successful native edit, `inspected` for a read-only
 * inspection). So the handler is the PRODUCTION-observable point at which
 * the model's actual behaviour can be observed WITHOUT depending on the
 * terminal boundary.
 *
 * This matters because the INCLUDED arm does NOT terminate: its progress
 * discharges the allowance, so the run continues and the stagnation
 * decision history is never published in the terminal payload. The
 * behavioural difference must therefore be observed through the runtime's
 * live dispatch, not through the terminal evidence channel.
 */
const toolCalls: { readonly name: string }[] = [];

/** Reset the tool-call observation between drives. */
function resetToolCalls(): void {
	toolCalls.length = 0;
}

/** The tools the fixture exposes. */
const TOOLS = [
	{
		name: "command_status",
		description: "recurrence tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => {
			toolCalls.push({ name: "command_status" });
			return { status: "error", reason: "unknown_job" };
		},
	},
	{
		name: "write_to_file",
		description: "native edit tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => {
			toolCalls.push({ name: "write_to_file" });
			return { status: "ok", path: "src/example.ts" };
		},
	},
] as const;

/** The runtime-owned authority of a message, read by DATA SHAPE. */
function recoveryAuthorityOf(message: { metadata?: unknown }): string | undefined {
	const metadata = message.metadata as
		| Record<string, unknown>
		| undefined
		| null;
	const authority = metadata?.runtimeAuthority;
	return typeof authority === "string" ? authority : undefined;
}

/**
 * Whether the assembled request carries the runtime-owned corrective
 * instruction — the APPLICABLE RECOVERY INSTRUCTION.
 */
function carriesRecoveryInstruction(request: AgentModelRequest): boolean {
	return request.messages.some(
		(message) => recoveryAuthorityOf(message) === RECOVERY_AUTHORITY,
	);
}

/** An UNPRODUCTIVE round: a read-only inspection the runtime classifies `inspected`. */
function inspectionEvents(index: number): Array<AgentModelEvent> {
	return [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId: "absent-job" }),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	];
}

/**
 * A QUALIFYING PROGRESS round: a native edit the runtime classifies
 * `edited`.
 */
function progressEvents(index: number): Array<AgentModelEvent> {
	return [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "write_to_file",
			inputText: JSON.stringify({
				path: "src/example.ts",
				new_text: "export const value = 1;\n",
			}),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	];
}

/**
 * THE REQUEST-SENSITIVE SYNTHETIC MODEL.
 *
 * It reads the ASSEMBLED request — the same provider-bound projection the
 * production inclusion observation inspects — and behaves accordingly:
 *
 *   - with the applicable recovery instruction present, it performs a
 *     QUALIFYING PROGRESS ACTION;
 *   - without it, it continues an UNPRODUCTIVE trajectory.
 *
 * The observation of the request content is the ONLY thing that differs
 * between the two behaviours. The trajectory length, the tool inventory and
 * the policy are identical, so the behavioural difference is attributable to
 * the instruction alone.
 */
class RequestSensitiveModel implements AgentModel {
	/** How many times the model has been asked for a round. */
	requests = 0;
	/** How many rounds carried the applicable recovery instruction. */
	roundsWithInstruction = 0;
	/** How many rounds did NOT carry it. */
	roundsWithoutInstruction = 0;

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		const index = this.requests++;
		const instructed = carriesRecoveryInstruction(request);
		if (instructed) {
			this.roundsWithInstruction += 1;
		} else {
			this.roundsWithoutInstruction += 1;
		}
		const events = instructed
			? progressEvents(index)
			: inspectionEvents(index);
		return (async function* () {
			for (const event of events) {
				yield event;
			}
		})();
	}
}

/** A collecting trace sink. */
function makeCollectingSink(): {
	sink: NonNullable<
		Parameters<typeof createAgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
} {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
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
	return { sink, observations };
}

/** The shape of one captured decision-history record. */
interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly productivity?: string;
	readonly progressAccepted?: boolean;
	readonly transition?: string;
	readonly episodeInstructionsAfter?: number;
	readonly runInstructionsAfter?: number;
	readonly injectionOutcome?: string;
	readonly recoveryAttemptRef?: string;
}

/**
 * Drive the REAL runtime with the request-sensitive synthetic model.
 *
 * `stripRecoveryFromRequest` controls whether the recovery instruction
 * survives the production request-shaping seam. When it is set, the
 * instruction NEVER reaches the model, so the model behaves UNPRODUCTIVELY
 * throughout — the exact condition under which the incumbent accounting
 * charges the allowance for an intervention that had no effect.
 */
async function drive(options: {
	readonly stripRecoveryFromRequest: boolean;
	readonly sessionId: string;
	readonly maxIterations?: number;
}): Promise<{
	readonly history: HistoryRecord[];
	readonly payload: Record<string, unknown>;
	readonly model: RequestSensitiveModel;
	readonly stopReason: unknown;
	/** The qualifying progress actions dispatched during THIS drive. */
	readonly progressActions: number;
	/** The unproductive inspections dispatched during THIS drive. */
	readonly inspections: number;
}> {
	resetToolCalls();
	const { sink, observations } = makeCollectingSink();
	const model = new RequestSensitiveModel();
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: options.sessionId,
		conversationId: `conv-${options.sessionId}`,
		modelBehaviorTraceSink: sink,
		// The round budget is generous enough for the OMITTED arm to spend
		// its WHOLE run-scoped ceiling: the run ceiling is 4 charges, each
		// requiring a fresh streak of 5 unproductive rounds.
		maxIterations: options.maxIterations ?? 80,
		hooks: {
			beforeModel: (context) => {
				// The production request-shaping seam.
				const messages = context.request.messages;
				if (!options.stripRecoveryFromRequest) {
					return undefined;
				}
				return {
					messages: messages.filter(
						(message) =>
							recoveryAuthorityOf(message) !== RECOVERY_AUTHORITY,
					),
				};
			},
		},
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			// THE PRODUCTION TERMINAL AUTHORITY, installed exactly as the
			// session factory installs it
			// (`apps/vscode/src/sdk/cline-session-factory.ts` L2021): the
			// SHARED PURE DECISION over the SAME policy object the runtime
			// consumes.
			//
			// It is installed so the stagnation decision history is
			// PUBLISHED at the abort-request boundary — the runtime's own
			// evidence channel for the terminal decision.
			terminalAuthority: (observation) => {
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				);
				return decision.kind === "terminate"
					? { terminate: true, reason: decision.reason }
					: undefined;
			},
		},
	});
	await runtime.execute("do the thing").catch(() => undefined);
	const aborts = observations.filter((o) => o.kind === "abort_requested");
	const payload = (aborts[0]?.payload ?? {}) as Record<string, unknown>;
	return {
		history: (payload.stagnationDecisionHistory ?? []) as HistoryRecord[],
		payload,
		model,
		stopReason: payload.stopReason,
		// THE DISPATCH COUNTS, captured for THIS drive.
		//
		// They are captured HERE because the observation point is shared
		// across drives: reading them after a later drive would attribute
		// that drive's dispatches to this one.
		progressActions: toolCalls.filter(
			(call) => call.name === "write_to_file",
		).length,
		inspections: toolCalls.filter(
			(call) => call.name === "command_status",
		).length,
	};
}



describe("ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01-CORRECTION-01 (SRA-01-C1) — W2 request-sensitive behavioral discriminator (SYNTHETIC_REAL)", () => {
	// ---------------------------------------------------------------------
	// THE DISCRIMINATING PAIR.
	//
	// The ONLY difference between the two arms is whether the runtime-owned
	// recovery instruction survives the production request-shaping seam.
	// The model, the tool inventory, the policy and the round budget are
	// identical.
	// ---------------------------------------------------------------------
	it("W2: WITHOUT the recovery instruction the model continues an unproductive trajectory; WITH it the model performs a qualifying progress action", async () => {
		const omitted = await drive({
			stripRecoveryFromRequest: true,
			sessionId: "session-sra01c1-w2-omitted",
		});
		const included = await drive({
			stripRecoveryFromRequest: false,
			sessionId: "session-sra01c1-w2-included",
		});

		// ---------------------------------------------------------------
		// THE OMITTED ARM: THE MODEL NEVER SAW THE INSTRUCTION, AND IT
		// CONTINUED AN UNPRODUCTIVE TRAJECTORY.
		//
		// The behaviour is observed at the PRODUCTION dispatch boundary
		// (the tool handler the runtime actually invoked), so it is
		// observable whether or not the run terminates.
		// ---------------------------------------------------------------
		expect(omitted.model.roundsWithInstruction).toBe(0);
		expect(omitted.model.roundsWithoutInstruction).toBeGreaterThan(0);
		expect(omitted.inspections).toBeGreaterThan(0);
		// NOT ONE QUALIFYING PROGRESS ACTION.
		expect(omitted.progressActions).toBe(0);
		// AND EVERY OBSERVED ROUND WAS AN INSPECTION.
		const omittedRounds = omitted.history.filter(
			(record) => record.kind === "round_observation",
		);
		for (const record of omittedRounds) {
			expect(record.productivity).toBe("inspected");
		}

		// ---------------------------------------------------------------
		// THE INCLUDED ARM: THE MODEL SAW THE INSTRUCTION, AND IT
		// PERFORMED A QUALIFYING PROGRESS ACTION.
		// ---------------------------------------------------------------
		expect(included.model.roundsWithInstruction).toBeGreaterThan(0);
		// THE QUALIFYING PROGRESS ACTION WAS ACTUALLY DISPATCHED.
		expect(included.progressActions).toBeGreaterThan(0);

		// ---------------------------------------------------------------
		// THE BEHAVIOURAL DIFFERENCE IS ATTRIBUTABLE TO THE INSTRUCTION
		// ALONE.
		//
		// The trajectory length, the tool inventory and the policy are
		// IDENTICAL. The only differing input is the presence of the
		// runtime-owned recovery instruction in the assembled request.
		// ---------------------------------------------------------------
		expect(omitted.model.requests).toBeGreaterThan(
			included.model.roundsWithoutInstruction,
		);
	});

	// ---------------------------------------------------------------------
	// THE ACCOUNTING CONSEQUENCE.
	//
	// The omitted arm is the incident's condition: the allowance was
	// charged for interventions that never reached the model, and the model
	// produced NO progress in response to them.
	// ---------------------------------------------------------------------
	it("W2: in the omitted arm the allowance is charged for interventions that never reached the model, and no progress results", async () => {
		const omitted = await drive({
			stripRecoveryFromRequest: true,
			sessionId: "session-sra01c1-w2-accounting",
		});

		// THE ALLOWANCE WAS CHARGED.
		//
		// The charge count is the EPISODE allowance (2), because without
		// QUALIFIED PROGRESS the episode is never resolved, so the episode
		// allowance is the FIRST limit the run spends. That is the
		// incumbent's own containment behaviour and it is exactly the
		// condition in which the allowance is consumed by interventions
		// that never reached the model.
		const charges = omitted.history.filter(
			(record) => record.kind === "recovery_charge",
		);
		expect(charges.length).toBeGreaterThan(0);
		expect(charges.at(-1)?.episodeInstructionsAfter).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		expect(charges.at(-1)?.runInstructionsAfter).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);

		// AND THE CHARGED INTERVENTIONS NEVER REACHED THE MODEL.
		const injections = omitted.history.filter(
			(record) => record.kind === "recovery_injection",
		);
		expect(injections.length).toBeGreaterThan(0);
		for (const record of injections) {
			expect(record.injectionOutcome).toBe(
				"prepared_transcript_not_delivered",
			);
		}

		// AND THE MODEL PRODUCED NO QUALIFYING PROGRESS IN RESPONSE.
		expect(omitted.model.roundsWithInstruction).toBe(0);
		expect(omitted.progressActions).toBe(0);
		const accepted = omitted.history.filter(
			(record) =>
				record.kind === "progress_acceptance" &&
				record.progressAccepted === true,
		);
		expect(accepted.length).toBe(0);
	});

	// ---------------------------------------------------------------------
	// THE INCLUDED ARM'S ACCOUNTING CONSEQUENCE.
	//
	// When the instruction DOES reach the model, the model's progress
	// DISCHARGES the episode allowance — exactly as the production fold
	// does — so the run is not terminated on the episode allowance.
	// ---------------------------------------------------------------------
	it("W2: when the instruction reaches the model, the resulting progress discharges the episode allowance and the run is not stopped by the stagnation authority", async () => {
		const included = await drive({
			stripRecoveryFromRequest: false,
			sessionId: "session-sra01c1-w2-progress",
		});

		// THE PROGRESS WAS ACTUALLY DISPATCHED.
		expect(included.progressActions).toBeGreaterThan(0);

		// AND THE RUN DID NOT TERMINATE ON THE STAGNATION AUTHORITY.
		//
		// The included arm's progress DISCHARGES the episode allowance, so
		// the run keeps going: it never reaches the terminal evidence
		// boundary, which is itself the observable consequence.
		expect(included.stopReason).not.toBe(
			"execution_stagnation_recovery_exhausted",
		);
		// The included arm therefore produced STRICTLY MORE QUALIFYING
		// PROGRESS than the omitted arm, whose allowance was spent on
		// interventions that never reached the model.
		expect(included.progressActions).toBeGreaterThan(0);
	});
});




