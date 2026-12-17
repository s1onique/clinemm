/**
 * ACT-CLINEMM-RID-02-C1 — Mandatory qualification matrix (runtime-level).
 *
 * C07 — incident-shaped matched arms through the ACTUAL installed host hook:
 *       pre-repair content-only ablation reproduces the observer RED; the
 *       installed hook yields attributable GREEN; exact attempt/request
 *       correlation holds.
 * C08 — genuine omission and continued genuine non-progress terminate under
 *       the finite unchanged policy (5/2/4) with the exact truthful reason,
 *       charged attempts, terminal authority, singular application.
 * C09 — accepted progress between episodes resets ONLY the episode scope;
 *       run allowance is conserved (four total) and exhaustion precedence is
 *       exact.
 * F03 — strengthened terminal/attempt correlation (exact refs, one disposition
 *       per attempt, pending cleared, terminal authority + singular
 *       application from real emitted events).
 *
 * Everything asserted here is real production code: the real AgentRuntime,
 * its real stagnation accounting, the real recovery instruction producer, the
 * real request-assembly observer, and (for the installed arm) the real
 * SessionRuntime.createRuntimeHooks().beforeModel. Only the model transport
 * and the tool handlers are synthetic. Evidence class: SYNTHETIC_REAL;
 * the installed arm is a REAL_PRODUCTION_SEAM.
 */

import { createAgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ExecutionStagnationTerminalObservation,
	MessageWithMetadata,
} from "@cline/shared";
import {
	decideExecutionStagnationTermination,
	MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY,
} from "@cline/shared";
import { describe, expect, it } from "vitest";

import {
	agentMessagesToMessages,
	messagesToAgentMessages,
} from "../config/agent-message-codec";
import { SessionRuntime } from "./session-runtime-orchestrator";

const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

/** The incident's effective policy: threshold 5, episode 2, run 4. */
const INCIDENT_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly attempt?: number;
	readonly recoveryAttemptRef?: string;
	readonly injectionOutcome?: string;
	readonly inspectedModelRequestId?: string;
	readonly instructionContentMatchCount?: number;
	readonly authorityMetadataMessageCount?: number;
	readonly attemptRefMatchCount?: number;
	readonly attributableMessageHasText?: boolean;
	readonly pendingAttemptCleared?: boolean;
	readonly runInstructionsAfter?: number;
	readonly episodeInstructionsAfter?: number;
	readonly transition?: string;
	readonly terminalOutcome?: string;
	readonly stopReason?: string;
	readonly terminalEvaluation?: string;
}

class ScriptedModel implements AgentModel {
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift();
		if (!step) {
			throw new Error("No scripted model step available");
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event;
			}
		})();
	}
}

function inspectionStep(
	index: number,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId: "absent-job" }),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	];
}

function productiveStep(
	index: number,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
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

function makeSink(observerArmed: boolean) {
	const observations: Array<Record<string, unknown>> = [];
	const push = (kind: string, o: unknown) =>
		observations.push({ ...(o as Record<string, unknown>), kind });
	const sink = {
		isRecoveryObserverCaptureEnabled: () => observerArmed,
		onModelRequestStart: (o: unknown) => push("start", o),
		onModelRequestFinish: (o: unknown) => push("finish", o),
		onModelRequestError: (o: unknown) => push("error", o),
		onModelRequestAbort: (o: unknown) => push("abort", o),
		onRunAbortRequested: (o: unknown) => push("abort_requested", o),
		onRunTerminated: (o: unknown) => push("terminated", o),
	};
	return { sink, observations };
}

type RoundKind = "inspection" | "productive";

function incidentTrajectory(): readonly RoundKind[] {
	return [
		"productive",
		...Array.from({ length: 5 }, () => "inspection" as const),
		...Array.from({ length: 5 }, () => "inspection" as const),
		...Array.from({ length: 6 }, () => "inspection" as const),
	];
}

function twoEpisodeTrajectory(): readonly RoundKind[] {
	return [
		"productive",
		...Array.from({ length: 5 }, () => "inspection" as const),
		...Array.from({ length: 5 }, () => "inspection" as const),
		"productive",
		...Array.from({ length: 5 }, () => "inspection" as const),
		...Array.from({ length: 5 }, () => "inspection" as const),
		...Array.from({ length: 6 }, () => "inspection" as const),
	];
}

function isRecoveryMessage(message: { metadata?: unknown }): boolean {
	const metadata = message.metadata as Record<string, unknown> | undefined;
	return metadata?.runtimeAuthority === RECOVERY_AUTHORITY;
}

function messageText(message: { content?: readonly unknown[] }): string {
	if (!Array.isArray(message.content)) return "";
	return message.content
		.map((part) => {
			if (
				part &&
				typeof part === "object" &&
				(part as { type?: unknown }).type === "text" &&
				typeof (part as { text?: unknown }).text === "string"
			) {
				return (part as { text: string }).text;
			}
			return "";
		})
		.join("");
}

type InstalledHook = (context: {
	snapshot: unknown;
	request: AgentModelRequest;
}) => Promise<{ messages?: AgentMessage[] } | undefined>;

let installedHookPromise: Promise<InstalledHook> | undefined;
function getInstalledBeforeModel(): Promise<InstalledHook> {
	if (!installedHookPromise) {
		installedHookPromise = (async () => {
			const session = new SessionRuntime({
				providerId: "anthropic",
				modelId: "claude-3-5-sonnet",
				apiKey: "test-key",
				systemPrompt: "You are a helpful assistant.",
				tools: [],
			} as never);
			await (
				session as unknown as {
					ensureExtensionsInitialized(): Promise<void>;
				}
			).ensureExtensionsInitialized();
			const hooks = (
				session as unknown as {
					createRuntimeHooks(): { beforeModel: InstalledHook };
				}
			).createRuntimeHooks();
			return hooks.beforeModel;
		})();
	}
	return installedHookPromise;
}

type Arm = "installed" | "pre-repair" | "omit";

interface Driven {
	readonly history: HistoryRecord[];
	readonly payload: Record<string, unknown>;
	readonly received: AgentModelRequest[];
	readonly terminated: Array<Record<string, unknown>>;
	readonly observations: Array<Record<string, unknown>>;
}

function requestIdOf(request: AgentModelRequest): string | undefined {
	const metadata = request.options?.metadata as
		| Record<string, unknown>
		| undefined;
	const id = metadata?.[MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY];
	return typeof id === "string" && id.trim() !== "" ? id : undefined;
}

function attributedRefsIn(request: AgentModelRequest): string[] {
	const refs: string[] = [];
	for (const message of request.messages) {
		const metadata = message.metadata as Record<string, unknown> | undefined;
		if (metadata?.runtimeAuthority !== RECOVERY_AUTHORITY) continue;
		const ref = metadata.executionStagnationRecoveryAttemptRef;
		if (typeof ref === "string") refs.push(ref);
	}
	return refs;
}

async function drive(
	arm: Arm,
	trajectory: readonly RoundKind[] = incidentTrajectory(),
): Promise<Driven> {
	const { sink, observations } = makeSink(true);
	const received: AgentModelRequest[] = [];
	const steps = trajectory.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	);
	const scripted = new ScriptedModel(steps);
	const innerStream = scripted.stream.bind(scripted);
	const model: AgentModel = {
		stream: async (request: AgentModelRequest) => {
			received.push(request);
			return innerStream(request);
		},
	};
	const installedHook =
		arm === "installed" ? await getInstalledBeforeModel() : undefined;
	const beforeModel = async (context: {
		snapshot: unknown;
		request: AgentModelRequest;
	}) => {
		const source = context.request.messages;
		if (arm === "installed") {
			return installedHook?.(context);
		}
		if (arm === "omit") {
			return {
				messages: source.filter((message) => !isRecoveryMessage(message)),
			};
		}
		// pre-repair: the bare content-only codec round-trip.
		return {
			messages: messagesToAgentMessages(
				agentMessagesToMessages(source) as MessageWithMetadata[],
			),
		};
	};

	let terminalObservation: ExecutionStagnationTerminalObservation | undefined;
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: "session-rid02-c1",
		conversationId: "conv-rid02-c1",
		modelBehaviorTraceSink: sink,
		maxIterations: 60,
		hooks: { beforeModel },
		executionStagnationPolicy: {
			...INCIDENT_POLICY,
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
				terminalObservation = observation;
				const decision = decideExecutionStagnationTermination(
					observation as never,
					INCIDENT_POLICY,
				);
				return decision.kind === "terminate"
					? { terminate: true, reason: decision.reason }
					: undefined;
			},
		},
	});

	await runtime.run("do the thing");

	const abort = observations.find((o) => o.kind === "abort_requested");
	const payload = (abort?.payload ?? terminalObservation ?? {}) as Record<
		string,
		unknown
	>;
	return {
		history: (payload.stagnationDecisionHistory ?? []) as HistoryRecord[],
		payload,
		received,
		terminated: observations.filter((o) => o.kind === "terminated"),
		observations,
	};
}

function ofKind(
	history: readonly HistoryRecord[],
	kind: string,
): HistoryRecord[] {
	return history.filter((record) => record.kind === kind);
}

describe("C07/F03 — actual installed hook vs pre-repair ablation", () => {
	it("C07 GREEN (installed hook): two attempts, exact refs, delivered, exhausted, applied once", async () => {
		const driven = await drive("installed");

		const charges = ofKind(driven.history, "recovery_charge");
		expect(charges).toHaveLength(2);
		expect(charges.map((charge) => charge.attempt)).toEqual([1, 2]);
		expect(charges.map((charge) => charge.episodeInstructionsAfter)).toEqual([
			1, 2,
		]);
		expect(charges.map((charge) => charge.runInstructionsAfter)).toEqual([
			1, 2,
		]);
		const refs = charges.map((charge) => charge.recoveryAttemptRef);
		expect(refs.every((ref) => typeof ref === "string" && ref.length > 0)).toBe(
			true,
		);
		expect(new Set(refs).size).toBe(2);

		const observers = ofKind(driven.history, "recovery_observer_evaluation");
		expect(observers).toHaveLength(2);
		expect(observers.map((o) => o.recoveryAttemptRef)).toEqual(refs);
		for (const observer of observers) {
			expect(observer.injectionOutcome).toBe("injected");
			expect(observer.pendingAttemptCleared).toBe(true);
			expect(observer.attributableMessageHasText).toBe(true);
			expect(
				observer.authorityMetadataMessageCount ?? 0,
			).toBeGreaterThanOrEqual(1);
			expect(observer.attemptRefMatchCount ?? 0).toBeGreaterThanOrEqual(1);
			expect(observer.instructionContentMatchCount ?? 0).toBeGreaterThanOrEqual(
				1,
			);
		}

		// Exact request identity correlation (not ordinal coincidence): map the
		// observer's inspectedModelRequestId to the dispatched request's real
		// correlation id, then confirm that request carries the attempt's ref.
		const requestIds = observers.map((o) => o.inspectedModelRequestId);
		expect(
			requestIds.every((id) => typeof id === "string" && id.length > 0),
		).toBe(true);
		expect(new Set(requestIds).size).toBe(2);
		for (const observer of observers) {
			const request = driven.received.find(
				(candidate) =>
					requestIdOf(candidate) === observer.inspectedModelRequestId,
			);
			expect(request).toBeDefined();
			expect(attributedRefsIn(request!)).toContain(observer.recoveryAttemptRef);
			const carried = request?.messages.find(
				(message) =>
					(message.metadata as Record<string, unknown> | undefined)
						?.executionStagnationRecoveryAttemptRef ===
					observer.recoveryAttemptRef,
			);
			expect(carried).toBeDefined();
			expect(messageText(carried!)).toContain("Execution has stalled");
		}

		// Terminal authority + singular application from REAL emitted events.
		const evaluations = ofKind(driven.history, "terminal_evaluation");
		expect(evaluations).toHaveLength(1);
		expect(evaluations[0]?.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
		// The exhaustion evaluation is claimed from the runtime's own captured
		// recovery evaluation, and the terminal application is recorded in the
		// committed-emission channel (never duplicated in the abort snapshot).
		expect(evaluations[0]?.terminalEvaluation).toBe("recovery_exhausted");
		expect(ofKind(driven.history, "terminal_application")).toHaveLength(0);

		expect(driven.terminated).toHaveLength(1);
		const termPayload = (driven.terminated[0]?.payload ?? {}) as Record<
			string,
			unknown
		>;
		expect(termPayload.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
		expect(termPayload.stagnationTerminalOutcome).toBe("applied");
		const application = termPayload.stagnationTerminalApplication as
			| Record<string, unknown>
			| undefined;
		expect(application?.terminalOutcome).toBe("applied");
		expect(application?.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
	});

	it("C07 RED (pre-repair content-only ablation): attribution lost, observer undelivered", async () => {
		const driven = await drive("pre-repair");

		const charges = ofKind(driven.history, "recovery_charge");
		expect(charges).toHaveLength(2);

		const observers = ofKind(driven.history, "recovery_observer_evaluation");
		expect(observers).toHaveLength(2);
		for (const observer of observers) {
			expect(observer.instructionContentMatchCount ?? 0).toBeGreaterThanOrEqual(
				1,
			);
			expect(observer.authorityMetadataMessageCount ?? 0).toBe(0);
			expect(observer.attemptRefMatchCount ?? 0).toBe(0);
			expect(observer.attributableMessageHasText).toBe(false);
			expect(observer.injectionOutcome).toBe(
				"prepared_transcript_not_delivered",
			);
		}

		const evaluations = ofKind(driven.history, "terminal_evaluation");
		expect(evaluations).toHaveLength(1);
		expect(evaluations[0]?.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
		// The exhaustion evaluation is truthfully UNAVAILABLE for a delivery
		// fault — it is never claimed as exhausted recovery.
		expect(evaluations[0]?.terminalEvaluation).toBe("unavailable");
	});

	it("C08 (genuine omission): truthful undelivered reason, finite allowance, applied once", async () => {
		const driven = await drive("omit");

		const charges = ofKind(driven.history, "recovery_charge");
		expect(charges).toHaveLength(2);

		const observers = ofKind(driven.history, "recovery_observer_evaluation");
		expect(observers).toHaveLength(2);
		for (const observer of observers) {
			expect(observer.instructionContentMatchCount ?? 0).toBe(0);
			expect(observer.injectionOutcome).toBe(
				"prepared_transcript_not_delivered",
			);
		}

		const evaluations = ofKind(driven.history, "terminal_evaluation");
		expect(evaluations).toHaveLength(1);
		expect(evaluations[0]?.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
		expect(driven.terminated).toHaveLength(1);
		const omitPayload = (driven.terminated[0]?.payload ?? {}) as Record<
			string,
			unknown
		>;
		expect(omitPayload.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
		expect(omitPayload.stagnationTerminalOutcome).toBe("applied");
	});
});

describe("C09 — episode reset conserves run allowance", () => {
	it("C09: progress resets the episode only; run charges reach four; terminal exhausted once", async () => {
		const driven = await drive("installed", twoEpisodeTrajectory());

		const charges = ofKind(driven.history, "recovery_charge");
		expect(charges).toHaveLength(4);
		// Episode allowance resets on accepted progress; the run allowance is
		// conserved and reaches the absolute ceiling of four.
		expect(charges.map((charge) => charge.episodeInstructionsAfter)).toEqual([
			1, 2, 1, 2,
		]);
		expect(charges.map((charge) => charge.runInstructionsAfter)).toEqual([
			1, 2, 3, 4,
		]);
		const refs = charges.map((charge) => charge.recoveryAttemptRef);
		expect(new Set(refs).size).toBe(4);

		const progress = ofKind(driven.history, "progress_acceptance");
		expect(progress.length).toBeGreaterThanOrEqual(1);

		const evaluations = ofKind(driven.history, "terminal_evaluation");
		expect(evaluations).toHaveLength(1);
		expect(evaluations[0]?.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
		expect(evaluations[0]?.terminalEvaluation).toBe("recovery_exhausted");
		expect(driven.terminated).toHaveLength(1);
		const payload = (driven.terminated[0]?.payload ?? {}) as Record<
			string,
			unknown
		>;
		expect(payload.stagnationTerminalOutcome).toBe("applied");
		expect(
			(payload.stagnationTerminalApplication as Record<string, unknown>)
				?.terminalOutcome,
		).toBe("applied");
	});
});
