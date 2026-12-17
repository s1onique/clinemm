/**
 * ACT-CLINEMM-RID-02 — Recovery Delivery Authority and Allowance Conservation.
 *
 * W2 — THE CAUSAL DISCRIMINATOR AND THE RED REPRODUCTION.
 *
 * WHAT THIS SUITE ASKS
 * --------------------
 * The incident (`manual-incident-mxrakgva-1-fjhzt0`, run_FbCGh6Mf, 68
 * iterations) charged TWO recovery attempts and recorded
 * `prepared_transcript_not_delivered` for BOTH, then stopped the run as
 * `execution_stagnation_recovery_undelivered`. Its nested decision history
 * carries a fact the earlier RID investigations did not have: the bounded
 * observer found the INSTRUCTION CONTENT present in the assembled request
 * (`instructionContentMatchCount: 1`) while NO message carried the runtime's
 * attribution metadata (`authorityMetadataMessageCount: 0`,
 * `attemptRefMatchCount: 0`).
 *
 * That is the D-IDENTITY signature: content survives, attributable
 * provenance does not. This suite asks, at the REAL production seam,
 * whether the CURRENT production path reproduces it.
 *
 * THE IDENTIFIED BOUNDARY
 * -----------------------
 * `SessionRuntimeOrchestrator.createRuntimeHooks()` installs an
 * UNCONDITIONAL `beforeModel` hook that replaces the request's messages via
 * `prepareMessagesForModelRequest(...)`:
 *
 *     messagesToAgentMessages(agentMessagesToMessages(messages))
 *
 * `agentMessagesToMessages` delegates to `toProviderVisibleMessages`, which
 * DROPS the agent-message envelope (`id`, `createdAt`, `metadata`,
 * `modelInfo`, `metrics`) because "no provider sees them".
 * `messagesToAgentMessages` then rebuilds AgentMessages whose `metadata` is
 * `undefined`.
 *
 * `AgentRuntime.prepareModelRequest` runs the `beforeModel` hook loop and
 * ONLY THEN calls `observeExecutionStagnationInjection(request, ...)` — so
 * the observer inspects a request whose messages no longer carry
 * `runtimeAuthority` / `executionStagnationRecoveryAttemptRef`.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL recovery instruction producer;
 *   - the REAL request-assembly boundary and its REAL request-inclusion
 *     observer;
 *   - the REAL production codec round-trip — the exact transformation the
 *     host `beforeModel` hook performs.
 *
 * The model transport and the tool handlers are synthetic. Evidence class:
 * SYNTHETIC_REAL. This is NOT a live provider incident.
 */

import { createAgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ExecutionStagnationTerminalObservation,
	MessageWithMetadata,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it } from "vitest";

import {
	agentMessagesToMessages,
	messagesToAgentMessages,
	providerMessagesForModelRequest,
} from "../config/agent-message-codec";

/** The runtime-owned authority marker the production observer reads. */
const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

/** The incident's effective policy: threshold 5, episode 2, run 4. */
const INCIDENT_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** The shape of one captured decision-history record. */
interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly attempt?: number;
	readonly recoveryAttemptRef?: string;
	readonly injectionOutcome?: string;
	readonly instructionDigest?: string;
	readonly observedInstructionDigest?: string;
	readonly inspectedModelRequestId?: string;
	readonly instructionContentMatchCount?: number;
	readonly authorityMetadataMessageCount?: number;
	readonly attemptRefMatchCount?: number;
	readonly attributableMessageHasText?: boolean;
	readonly pendingAttemptCleared?: boolean;
}

/** A deterministic scripted model: one step per model invocation. */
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

/** An UNPRODUCTIVE round: an inspection-shaped tool call with no outcome. */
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

/** A PRODUCTIVE round: a native edit (`path` + `new_text`). */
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

/** A collecting trace sink that also records every dispatched request. */
function makeSink(observerArmed: boolean) {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
	const push = (kind: string, observation: ModelBehaviorTraceObservation) =>
		observations.push({ ...observation, kind });
	const sink = {
		isRecoveryObserverCaptureEnabled: () => observerArmed,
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

/** The kind of round a scripted trajectory step performs. */
type RoundKind = "inspection" | "productive";

/**
 * THE INCIDENT-SHAPED TRAJECTORY.
 *
 * One productive round (streak baseline), then three groups of five
 * unproductive rounds: the first charges attempt 1, the second charges
 * attempt 2, the third hits the exhausted episode allowance.
 */
function incidentTrajectory(): readonly RoundKind[] {
	return [
		"productive",
		...Array.from({ length: 5 }, () => "inspection" as const),
		...Array.from({ length: 5 }, () => "inspection" as const),
		...Array.from({ length: 6 }, () => "inspection" as const),
	];
}

/**
 * HOW THE HOST PROJECTION IS APPLIED.
 *
 * `production` — the EXACT production codec round-trip the orchestrator's
 *                `beforeModel` hook performs. This is the arm under test.
 * `identity`   — no projection at all (the message list is unchanged).
 * `preserve`   — the same production projection, but the runtime's own
 *                attribution metadata is RE-ATTACHED to the projected
 *                message carrying the same instruction text. Only ONE
 *                variable differs from `production`: whether the metadata
 *                survives. This is the causal ablation.
 * `omit`       — the recovery instruction is genuinely REMOVED from the
 *                request. The negative control: no path may report delivery
 *                for an instruction that never reached the request.
 */
type ProjectionMode =
	| "production"
	| "pre-repair"
	| "identity"
	| "preserve"
	| "omit";

/** The text a message carries, read from its readable text parts. */
function messageText(message: { content?: readonly unknown[] }): string {
	if (!Array.isArray(message.content)) {
		return "";
	}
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

/** Whether a message is the runtime's own recovery instruction. */
function isRecoveryMessage(message: { metadata?: unknown }): boolean {
	const metadata = message.metadata as Record<string, unknown> | undefined;
	return metadata?.runtimeAuthority === RECOVERY_AUTHORITY;
}

/** The result of driving the real runtime over the scripted trajectory. */
interface Driven {
	readonly history: HistoryRecord[];
	readonly payload: Record<string, unknown>;
	/** Every request the transport received, in dispatch order. */
	readonly received: AgentModelRequest[];
}

/** A runtime-owned recovery message with an explicit attempt ref. */
function recoveryMessage(text: string, attemptRef: string): AgentMessage {
	return {
		id: `msg_${attemptRef}`,
		role: "user",
		createdAt: 1,
		content: [{ type: "text", text }],
		metadata: {
			displayRole: "system",
			runtimeAuthority: RECOVERY_AUTHORITY,
			executionStagnationRecoveryAttemptRef: attemptRef,
		},
	} as unknown as AgentMessage;
}

/** A plain user message (NOT runtime-owned). */
function userMessage(text: string, id: string): AgentMessage {
	return {
		id,
		role: "user",
		createdAt: 2,
		content: [{ type: "text", text }],
	} as unknown as AgentMessage;
}

/** A plain assistant tool call. */
function assistantToolCall(id: string): AgentMessage {
	return {
		id: `msg_${id}`,
		role: "assistant",
		createdAt: 3,
		content: [
			{
				type: "tool-call",
				toolCallId: id,
				toolName: "command_status",
				input: {},
			},
		],
	} as unknown as AgentMessage;
}

/** A plain tool result message. */
function toolResultMessage(id: string): AgentMessage {
	return {
		id: `msg_result_${id}`,
		role: "tool",
		createdAt: 4,
		content: [
			{
				type: "tool-result",
				toolCallId: id,
				toolName: "command_status",
				output: "ok",
				isError: false,
			},
		],
	} as unknown as AgentMessage;
}

/** The content projection of a message list, with the envelope removed. */
function contentProjection(
	messages: readonly { role: string; content: unknown }[],
): unknown {
	return messages.map((message) => ({
		role: message.role,
		content: message.content,
	}));
}

/**
 * Drive the REAL runtime through a chosen host projection.
 *
 * The model transport and the tool handlers are synthetic; everything the
 * assertions read — the charge, the request assembly, the observer and the
 * terminal decision — is real production code.
 */
async function drive(mode: ProjectionMode): Promise<Driven> {
	const { sink, observations } = makeSink(true);
	const received: AgentModelRequest[] = [];
	const steps = incidentTrajectory().map((kind, index) =>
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

	const beforeModel = (context: { request: AgentModelRequest }) => {
		const source = context.request.messages;
		if (mode === "identity") {
			return { messages: source };
		}
		if (mode === "omit") {
			return {
				messages: source.filter((message) => !isRecoveryMessage(message)),
			};
		}
		if (mode === "production") {
			// THE REPAIRED PRODUCTION SEAM: the exact transformation
			// `SessionRuntimeOrchestrator.prepareMessagesForModelRequest`
			// now performs.
			return {
				messages: messagesToAgentMessages(
					providerMessagesForModelRequest(source),
				),
			};
		}
		// THE PRE-REPAIR SEAM (ablation): the bare content-only codec
		// round-trip the production hook performed before the repair.
		const projected = messagesToAgentMessages(
			agentMessagesToMessages(source) as MessageWithMetadata[],
		);
		if (mode === "pre-repair") {
			return { messages: projected };
		}
		// ABLATION: re-attach ONLY the runtime attribution metadata to the
		// projected message that carries the same instruction text.
		const attribution = source.filter(isRecoveryMessage).map((message) => ({
			text: messageText(message),
			metadata: message.metadata as Record<string, unknown>,
		}));
		const restored = projected.map((message) => {
			const match = attribution.find(
				(entry) => entry.text.length > 0 && messageText(message) === entry.text,
			);
			return match ? { ...message, metadata: match.metadata } : message;
		});
		return { messages: restored };
	};

	let terminalObservation: ExecutionStagnationTerminalObservation | undefined;
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: "session-rid02",
		conversationId: "conv-rid02",
		modelBehaviorTraceSink: sink,
		maxIterations: 40,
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

	let runError: unknown;
	try {
		await runtime.run("do the thing");
	} catch (error) {
		runError = error;
	}
	if (runError !== undefined) {
		throw runError;
	}

	const abort = observations.find((o) => o.kind === "abort_requested");
	const payload = (abort?.payload ?? terminalObservation ?? {}) as Record<
		string,
		unknown
	>;
	return {
		received,
		history: (payload.stagnationDecisionHistory ?? []) as HistoryRecord[],
		payload,
	};
}

/** All `recovery_injection` records, in decision order. */
function injections(history: readonly HistoryRecord[]): HistoryRecord[] {
	return history.filter((record) => record.kind === "recovery_injection");
}

/** All `recovery_observer_evaluation` records, in decision order. */
function observerRecords(history: readonly HistoryRecord[]): HistoryRecord[] {
	return history.filter(
		(record) => record.kind === "recovery_observer_evaluation",
	);
}

/** Whether any dispatched request carried the attempt's attribution metadata. */
function attributedRefsIn(request: AgentModelRequest): string[] {
	const refs: string[] = [];
	for (const message of request.messages) {
		const metadata = message.metadata as Record<string, unknown> | undefined;
		if (metadata?.runtimeAuthority !== RECOVERY_AUTHORITY) {
			continue;
		}
		const ref = metadata.executionStagnationRecoveryAttemptRef;
		if (typeof ref === "string") {
			refs.push(ref);
		}
	}
	return refs;
}

describe("ACT-CLINEMM-RID-02 — recovery delivery authority", () => {
	/**
	 * R01 — GREEN on the repaired production seam. The witness is the SAME
	 * trajectory and the SAME contract as the RED, run through the repaired
	 * `providerMessagesForModelRequest` projection: an instruction whose
	 * CONTENT reached the provider-bound request is reported as delivered,
	 * attributable to its exact attempt.
	 */
	it("R01 GREEN: repaired production seam reports attributable delivery", async () => {
		const driven = await drive("production");

		const injected = injections(driven.history);
		expect(injected.length).toBeGreaterThan(0);
		expect(injected[0]?.injectionOutcome).toBe("injected");

		const observers = observerRecords(driven.history);
		expect(observers.length).toBeGreaterThan(0);
		const first = observers[0];
		expect(first?.instructionContentMatchCount).toBeGreaterThanOrEqual(1);
		expect(first?.authorityMetadataMessageCount).toBeGreaterThanOrEqual(1);
		expect(first?.attemptRefMatchCount).toBeGreaterThanOrEqual(1);
		expect(first?.attributableMessageHasText).toBe(true);

		// The dispatched request carries the attempt's own attribution.
		const attributed = driven.received.some(
			(request) => attributedRefsIn(request).length > 0,
		);
		expect(attributed).toBe(true);
	});

	/**
	 * ABLATION — the PRE-REPAIR seam (the bare content-only codec
	 * round-trip). Removing the repair restores the RED: content reaches the
	 * request, attribution does not, and the observer records
	 * `prepared_transcript_not_delivered`.
	 */
	it("ABLATION: the pre-repair content-only round-trip restores the RED", async () => {
		const driven = await drive("pre-repair");

		const injected = injections(driven.history);
		expect(injected.length).toBeGreaterThan(0);
		expect(injected[0]?.injectionOutcome).toBe(
			"prepared_transcript_not_delivered",
		);

		const observers = observerRecords(driven.history);
		expect(observers.length).toBeGreaterThan(0);
		const first = observers[0];
		expect(first?.instructionContentMatchCount).toBeGreaterThanOrEqual(1);
		expect(first?.authorityMetadataMessageCount ?? 0).toBe(0);
		expect(first?.attemptRefMatchCount ?? 0).toBe(0);
		expect(first?.attributableMessageHasText).toBe(false);
	});

	/**
	 * R02 + ABLATION: the SAME production codec round-trip, with ONLY the
	 * runtime's own attribution metadata re-attached. If the metadata is the
	 * single load-bearing variable, delivery becomes observable here and the
	 * instruction is reported as delivered.
	 */
	it("R02: restoring ONLY the attribution metadata flips the observer to delivered", async () => {
		const driven = await drive("preserve");

		const injected = injections(driven.history);
		expect(injected.length).toBeGreaterThan(0);
		expect(injected[0]?.injectionOutcome).toBe("injected");

		const observers = observerRecords(driven.history);
		expect(observers.length).toBeGreaterThan(0);
		expect(observers[0]?.authorityMetadataMessageCount).toBeGreaterThanOrEqual(
			1,
		);
		expect(observers[0]?.attemptRefMatchCount).toBeGreaterThanOrEqual(1);
		expect(observers[0]?.attributableMessageHasText).toBe(true);
	});

	/**
	 * CONTROL: the identity projection (no codec round-trip) reproduces the
	 * delivered outcome without any metadata re-attachment — proving the
	 * R02 flip is caused by the projection, not by the fixture.
	 */
	it("CONTROL: with no projection the instruction is delivered", async () => {
		const driven = await drive("identity");
		const injected = injections(driven.history);
		expect(injected.length).toBeGreaterThan(0);
		expect(injected[0]?.injectionOutcome).toBe("injected");
	});

	/**
	 * R03 — GENUINE OMISSION: the instruction never reaches the request. The
	 * observer must NOT classify it as delivered, even under the ablation
	 * that preserves attribution metadata elsewhere.
	 */
	it("R03: a genuine omission is never classified as delivered", async () => {
		const driven = await drive("omit");
		const injected = injections(driven.history);
		expect(injected.length).toBeGreaterThan(0);
		expect(injected[0]?.injectionOutcome).toBe(
			"prepared_transcript_not_delivered",
		);
		const observers = observerRecords(driven.history);
		expect(observers.length).toBeGreaterThan(0);
		expect(observers[0]?.instructionContentMatchCount ?? 0).toBe(0);
		expect(observers[0]?.attemptRefMatchCount ?? 0).toBe(0);
	});
});

/**
 * CODEC-LEVEL MATCHED ARMS for the repaired projection.
 *
 * These hold the repair to its stated contract directly at the seam that
 * was broken: the provider-shaped projection restores ONLY verified
 * runtime-owned attribution and changes nothing else.
 */
describe("ACT-CLINEMM-RID-02 — providerMessagesForModelRequest contract", () => {
	const TEXT = "Execution has stalled: ...";

	it("R04: identical text from an unrelated origin acquires no attribution", () => {
		const source = [
			userMessage(TEXT, "msg_user"),
			recoveryMessage(TEXT, "recovery_attempt_run_X_3"),
		];
		const out = providerMessagesForModelRequest(source);
		expect(out).toHaveLength(2);
		expect(out[0]?.metadata).toBeUndefined();
		expect(
			(out[1]?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_X_3");
	});

	it("R04: a plain user message never becomes attributable", () => {
		const source = [userMessage(TEXT, "msg_user")];
		const out = providerMessagesForModelRequest(source);
		expect(out).toHaveLength(1);
		expect(out[0]?.metadata).toBeUndefined();
	});

	it("R05: each attempt keeps its OWN reference; no cross-attribution", () => {
		const source = [
			recoveryMessage(TEXT, "recovery_attempt_run_X_3"),
			userMessage("another prompt", "msg_user"),
			recoveryMessage(TEXT, "recovery_attempt_run_X_4"),
		];
		const out = providerMessagesForModelRequest(source);
		expect(out).toHaveLength(3);
		expect(
			(out[0]?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_X_3");
		expect(out[1]?.metadata).toBeUndefined();
		expect(
			(out[2]?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_X_4");
	});

	it("R05: a runtime-owned message with a stale ref keeps that stale ref", () => {
		const source = [recoveryMessage(TEXT, "recovery_attempt_run_OLD_1")];
		const out = providerMessagesForModelRequest(source);
		expect(
			(out[0]?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_OLD_1");
	});

	it("Q09: ordinary content projection is byte-identical to the canonical one", () => {
		const source = [
			userMessage("hello", "msg_u"),
			assistantToolCall("call_1"),
			toolResultMessage("call_1"),
			toolResultMessage("call_2"),
			recoveryMessage(TEXT, "recovery_attempt_run_X_3"),
		];
		const out = providerMessagesForModelRequest(source);
		const canonical = agentMessagesToMessages(source);
		expect(contentProjection(out)).toEqual(contentProjection(canonical));
	});

	it("Q09: merged tool results keep verified correspondence", () => {
		const source = [
			assistantToolCall("call_1"),
			toolResultMessage("call_1"),
			toolResultMessage("call_2"),
			recoveryMessage(TEXT, "recovery_attempt_run_X_3"),
		];
		const out = providerMessagesForModelRequest(source);
		// The two consecutive tool results MERGE into one projected user
		// message; the recovery instruction stays its own entry and keeps
		// its attribution.
		const canonical = agentMessagesToMessages(source);
		expect(out).toHaveLength(canonical.length);
		expect(
			(out[out.length - 1]?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_X_3");
		expect(out[1]?.metadata).toBeUndefined();
	});
});
