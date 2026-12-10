/**
 * ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01-CORRECTION-01 (SRA-01-C1)
 * — PHASE W3: ATTEMPT IDENTITY CONSERVATION.
 *
 * THE QUESTION
 * ------------
 * Two successive recovery attempts are exercised where the EARLIER recovery
 * message SURVIVES request shaping but the NEWER message does NOT.
 *
 * Does the inclusion observer falsely attribute the EARLIER message to the
 * PENDING (newer) attempt?
 *
 * WHY THIS MATTERS
 * ----------------
 * The production inclusion observer (`agent-runtime.ts`
 * `observeExecutionStagnationInjection`, L10417-L10482) decides whether the
 * PENDING attempt reached the request with a BOOLEAN PRESENCE CHECK:
 *
 *     const carried = request.messages.some(
 *         (message) =>
 *             message.metadata?.runtimeAuthority ===
 *             "execution_stagnation_recovery",
 *     );
 *
 * The runtime's canonical transcript RETAINS every corrective instruction it
 * injects. So when attempt N+1 is charged and its own message is dropped at
 * the request-shaping seam, the request still carries attempt N's RETAINED
 * message — and the boolean check reads it as "carried", attributing the
 * EARLIER message to the PENDING attempt.
 *
 * The consequence would be a FALSE `injected` record: an attempt reported as
 * delivered that never actually reached the request. That would make the
 * inclusion-based accounting (the W1 candidate) unsound, because it would
 * credit an allowance to an attempt that was never delivered.
 *
 * THE DISCIPLINE
 * --------------
 * The identity propagation is repaired ONLY IF THIS DEFECT REPRODUCES. This
 * suite exists to answer the question, not to assume the answer.
 *
 * No permanent public wire field is introduced: if the defect reproduces,
 * the repair must use the runtime's OWN existing identity surface.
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

/** The tools the fixture exposes. */
const TOOLS = [
	{
		name: "command_status",
		description: "recurrence tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "error", reason: "unknown_job" }),
	},
	{
		name: "write_to_file",
		description: "native edit tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "ok", path: "src/example.ts" }),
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

/** The shape of one captured decision-history record. */
interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly productivity?: string;
	readonly progressAccepted?: boolean;
	readonly episodeInstructionsAfter?: number;
	readonly runInstructionsAfter?: number;
	readonly injectionOutcome?: string;
	readonly recoveryAttemptRef?: string;
	readonly chargeSeq?: number;
	readonly modelRequestId?: string;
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

/**
 * THE REQUEST-SHAPING SEAM CONTROL.
 *
 * It decides, PER REQUEST, how many runtime-owned recovery messages the
 * assembled request carries. That is what makes the W3 condition
 * expressible: the seam can keep the EARLIER attempt's message and drop the
 * NEWER one, so the request carries a retained message while the PENDING
 * attempt's own message never reaches it.
 *
 * The count is read from the transcript at the seam — the runtime's own
 * canonical transcript, which retains EVERY corrective instruction.
 */
interface SeamControl {
	/** How many runtime-owned recovery messages the request carries. */
	readonly keep: number;
}

/**
 * Drive the REAL runtime with the seam control applied.
 *
 * `seamControl` is consulted on EVERY request, so a control that keeps ONE
 * recovery message keeps the FIRST one in the transcript and drops any
 * later one — exactly the W3 condition.
 */
async function drive(options: {
	readonly rounds: readonly ("inspection" | "productive")[];
	readonly seamControl: SeamControl;
	readonly sessionId: string;
	readonly maxIterations?: number;
}): Promise<{
	readonly history: HistoryRecord[];
	readonly payload: Record<string, unknown>;
}> {
	const { sink, observations } = makeCollectingSink();
	const steps = options.rounds.map((kind, index) => {
		if (kind === "productive") {
			return () =>
				[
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
		return () =>
			[
				{
					type: "tool-call-delta",
					toolCallId: `call_${index}`,
					toolName: "command_status",
					inputText: JSON.stringify({ jobId: "absent-job" }),
				} as unknown as AgentModelEvent,
				{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
			];
	});
	let stepIndex = 0;
	const model: AgentModel = {
		stream: async (_request: AgentModelRequest) => {
			const step = steps[stepIndex++] ?? steps[steps.length - 1];
			return (async function* () {
				for (const event of step()) {
					yield event;
				}
			})();
		},
	};
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: options.sessionId,
		conversationId: `conv-${options.sessionId}`,
		modelBehaviorTraceSink: sink,
		maxIterations: options.maxIterations ?? 80,
		hooks: {
			beforeModel: (context) => {
				// THE PRODUCTION REQUEST-SHAPING SEAM.
				//
				// The runtime's canonical transcript RETAINS every corrective
				// instruction it injected, so this seam can keep the EARLIER
				// attempt's message and drop the NEWER one.
				const messages = context.request.messages;
				const recoveryMessages = messages.filter(
					(message) =>
						recoveryAuthorityOf(message) === RECOVERY_AUTHORITY,
				);
				if (recoveryMessages.length <= options.seamControl.keep) {
					return undefined;
				}
				// KEEP the FIRST `keep` runtime-owned recovery messages and
				// DROP the rest, so a RETAINED EARLIER message survives
				// while the NEWER attempt's own message does not.
				let kept = 0;
				return {
					messages: messages.filter((message) => {
						if (recoveryAuthorityOf(message) !== RECOVERY_AUTHORITY) {
							return true;
						}
						kept += 1;
						return kept <= options.seamControl.keep;
					}),
				};
			},
		},
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			// THE PRODUCTION TERMINAL AUTHORITY, installed exactly as the
			// session factory installs it
			// (`apps/vscode/src/sdk/cline-session-factory.ts` L2021).
			//
			// It is installed so the stagnation decision history is PUBLISHED
			// at the abort-request boundary — the runtime's own evidence
			// channel for the terminal decision.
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
	};
}

describe("ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01-CORRECTION-01 (SRA-01-C1) — W3 attempt identity conservation", () => {
	// ---------------------------------------------------------------------
	// THE W3 CONDITION.
	//
	// Two successive recovery attempts, where the EARLIER attempt's message
	// SURVIVES the request-shaping seam but the NEWER attempt's own message
	// does NOT.
	//
	// The seam keeps ONE runtime-owned recovery message, so the FIRST
	// attempt's message is retained in every later request while every
	// subsequent attempt's own message is dropped.
	// ---------------------------------------------------------------------
	it("W3: the inclusion observer does NOT attribute a RETAINED EARLIER message to the PENDING attempt", async () => {
		// A trajectory that reaches a SECOND recovery attempt: the first
		// charge happens after 5 unproductive rounds, and a QUALIFIED PROGRESS
		// round discharges the episode allowance so a second attempt is
		// admitted.
		const { history } = await drive({
			rounds: [
				...Array.from({ length: 6 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 8 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 20 }, () => "inspection" as const),
			],
			// KEEP THE EARLIER MESSAGE, DROP THE NEWER ONE.
			seamControl: { keep: 1 },
			sessionId: "session-sra01c1-w3-retained",
		});

		const charges = history.filter((record) => record.kind === "recovery_charge");
		const injections = history.filter(
			(record) => record.kind === "recovery_injection",
		);

		// THERE ARE AT LEAST TWO SUCCESSIVE ATTEMPTS.
		expect(charges.length).toBeGreaterThanOrEqual(2);
		// AND EVERY ATTEMPT REFERENCE IS DISTINCT.
		const refs = charges.map((record) => record.recoveryAttemptRef);
		expect(new Set(refs).size).toBe(refs.length);

		// THE FIRST ATTEMPT'S MESSAGE WAS DELIVERED: it survived the seam.
		const firstRef = charges[0]?.recoveryAttemptRef;
		const firstInjection = injections.find(
			(record) => record.recoveryAttemptRef === firstRef,
		);
		expect(firstInjection?.injectionOutcome).toBe("injected");

		// THE SECOND ATTEMPT'S OWN MESSAGE NEVER REACHED THE REQUEST: the
		// seam dropped it, and only the RETAINED EARLIER message was in the
		// request.
		//
		// So the SECOND attempt must NOT be reported as `injected`.
		const secondRef = charges[1]?.recoveryAttemptRef;
		const secondInjection = injections.find(
			(record) => record.recoveryAttemptRef === secondRef,
		);
		expect(secondInjection).toBeDefined();
		expect(secondInjection?.injectionOutcome).not.toBe("injected");
		// A DISCARDED ATTEMPT CARRIES NO REQUEST IDENTITY.
		expect(secondInjection?.modelRequestId).toBeUndefined();
	});

	// ---------------------------------------------------------------------
	// THE CONTROL.
	//
	// When the seam keeps ALL the runtime-owned recovery messages, every
	// attempt's OWN message reaches the request and every attempt is
	// correctly reported as `injected`.
	//
	// This control is what makes the witness above a DISCRIMINATOR rather
	// than a single observation: the same runtime, the same trajectory and
	// the same seam differ only in how many recovery messages survive.
	// ---------------------------------------------------------------------
	it("W3 control: when every attempt's own message survives the seam, every attempt is reported as injected", async () => {
		const { history } = await drive({
			rounds: [
				...Array.from({ length: 6 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 8 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 20 }, () => "inspection" as const),
			],
			// KEEP EVERY RECOVERY MESSAGE.
			seamControl: { keep: Number.MAX_SAFE_INTEGER },
			sessionId: "session-sra01c1-w3-control",
		});

		const charges = history.filter((record) => record.kind === "recovery_charge");
		const injections = history.filter(
			(record) => record.kind === "recovery_injection",
		);
		expect(charges.length).toBeGreaterThanOrEqual(2);

		// EVERY ATTEMPT IS REPORTED AS DELIVERED, AND EVERY DELIVERED ATTEMPT
		// CARRIES THE REQUEST IDENTITY.
		for (const charge of charges) {
			const injection = injections.find(
				(record) => record.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			expect(injection?.injectionOutcome).toBe("injected");
			expect(typeof injection?.modelRequestId).toBe("string");
			expect(injection?.modelRequestId?.length ?? 0).toBeGreaterThan(0);
		}
	});

	// ---------------------------------------------------------------------
	// THE ATTEMPT IDENTITY IS CONSERVED.
	//
	// Every recorded inclusion joins to a REAL charge of the SAME attempt.
	// This is the identity contract the incident evidence relies on, and it
	// must hold whether the attempt was delivered or discarded.
	// ---------------------------------------------------------------------
	it("W3: every inclusion record joins to a real charge of the SAME attempt", async () => {
		const { history } = await drive({
			rounds: [
				...Array.from({ length: 6 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 8 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 20 }, () => "inspection" as const),
			],
			seamControl: { keep: 1 },
			sessionId: "session-sra01c1-w3-join",
		});

		const charges = history.filter((record) => record.kind === "recovery_charge");
		const injections = history.filter(
			(record) => record.kind === "recovery_injection",
		);
		expect(injections.length).toBeGreaterThan(0);

		// EVERY INCLUSION JOINS TO A REAL CHARGE OF THE SAME ATTEMPT — by
		// IDENTITY, not by chronology.
		for (const inclusion of injections) {
			expect(inclusion.recoveryAttemptRef).toBeDefined();
			expect(inclusion.chargeSeq).toBeDefined();
			expect(
				charges.some(
					(charge) =>
						charge.seq === inclusion.chargeSeq &&
						charge.recoveryAttemptRef === inclusion.recoveryAttemptRef,
				),
			).toBe(true);
		}
	});
});



