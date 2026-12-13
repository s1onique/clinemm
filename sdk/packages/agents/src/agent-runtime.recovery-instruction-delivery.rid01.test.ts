/**
 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01) — W2.
 *
 * THE CAUSAL DISCRIMINATOR AND THE RED REPRODUCTION.
 *
 * WHAT THIS SUITE ASKS
 * --------------------
 * The incident (`run_sm22epfQ`, iterations 151-167) charged TWO recovery
 * attempts and recorded `prepared_transcript_not_delivered` for BOTH, then
 * stopped the run as `execution_stagnation_recovery_exhausted`. The question
 * this suite answers, at the production seam, is:
 *
 *   Did the recovery instruction actually reach the model-facing request
 *   that followed each charge?
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL recovery instruction producer (`decideExecutionStagnation`);
 *   - the REAL request-assembly boundary (`prepareModelRequest`) and its
 *     REAL post-compaction/post-hook/post-budget request-inclusion observer;
 *   - the REAL terminal authority (`decideExecutionStagnationTermination`).
 *
 * NO `beforeModel` hook is installed. That is the decisive difference from
 * the incumbent SRA-01 witness, whose "Boundary 2" arm REMOVED the runtime's
 * message with a synthetic hook and therefore only proved that the OBSERVER
 * reports a drop it was handed. This suite never removes anything: if the
 * instruction is absent from the assembled request here, production code
 * made it absent.
 *
 * The model transport and the tool handlers are synthetic. The tool inputs
 * are CLASSIFICATION INPUTS ONLY and are never executed as commands.
 *
 * EVIDENCE CLASS
 * --------------
 * SYNTHETIC_REAL. A scripted model drives real production code. This is NOT
 * a live provider incident and is not reported as one.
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
 * The runtime-owned authority marker the production request-inclusion
 * observation reads. It is the runtime's OWN marker, so a user-authored
 * message can never be mistaken for the runtime's corrective instruction.
 */
const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

/**
 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W4).
 *
 * The metadata key the runtime stamps its PREPARATION request identity under
 * on the request it issues (shared/runtime/model-wire-reasoning). Reading it
 * lets the suite compare the identity the runtime RECORDED on a recovery
 * attempt with the identity of the request the transport ACTUALLY received,
 * instead of trusting either side alone.
 */
const MODEL_BEHAVIOR_REQUEST_ID_METADATA_KEY = "__clineModelBehaviorRequestId";

/**
 * The INCIDENT's effective policy: threshold 5, episode allowance 2,
 * run ceiling 4. These are the incumbent production defaults and they are
 * NOT modified by this ACT.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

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

/** A PRODUCTIVE round: a native edit (`path` + `new_text`) that resets the streak. */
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

/** The kind of round a scripted trajectory step performs. */
type RoundKind = "inspection" | "productive";

/** The shape of one captured decision-history record. */
interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly roundSeq?: number;
	readonly productivity?: string;
	readonly progressAccepted?: boolean;
	readonly transition?: string;
	readonly episodeInstructionsBefore?: number;
	readonly episodeInstructionsAfter?: number;
	readonly runInstructionsBefore?: number;
	readonly runInstructionsAfter?: number;
	readonly evaluationReason?: string;
	readonly attempt?: number;
	readonly recoveryAttemptRef?: string;
	readonly chargeSeq?: number;
	readonly injectionOutcome?: string;
	readonly modelRequestId?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W6).
	 *
	 * The bounded opaque `sha256` digest of the instruction PREPARED at the
	 * charge boundary. It is never the raw instruction text.
	 */
	readonly instructionDigest?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W3).
	 *
	 * The INDEPENDENTLY OBSERVED content digest read from the assembled
	 * request. It is a SEPARATE value from the preparation fingerprint above,
	 * so the suite can assert that a metadata-only presence with replaced
	 * content is not mistaken for a delivered instruction.
	 */
	readonly observedInstructionDigest?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * The bounded observer-boundary facts that the temporary probe records
	 * alongside the incumbent injection outcome.
	 */
	readonly chargeIteration?: number;
	readonly inspectedModelRequestId?: string;
	readonly instructionContentMatchCount?: number;
	readonly authorityMetadataMessageCount?: number;
	readonly attemptRefMatchCount?: number;
	readonly attributableMessageHasText?: boolean;
	readonly pendingAttemptCleared?: boolean;
}

/**
 * The PRODUCTION request-inclusion fact, computed from the request the
 * transport ACTUALLY received.
 *
 * This reads the runtime's own authority marker AND its own attempt
 * identity from the message metadata carried by the dispatched request —
 * the same two facts the production observer reads. Presence is therefore
 * established from actual model-facing content, never from a log line, a
 * helper call, a hash change or a counter advance.
 */
function attemptRefsCarriedBy(request: AgentModelRequest): string[] {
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

/**
 * A collecting trace sink that also records every dispatched request.
 *
 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1): the sink
 * also ANSWERS the observer-capture activation signal, because that signal is
 * the host-owned activation decision the runtime asks for. `armed` therefore
 * models the host's own composition — the extension sink reports the effective
 * dogfood-profile state — and NOT a second configuration mechanism.
 */
function makeCollectingSink(armed: boolean = false): {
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
	const push = (kind: string, observation: ModelBehaviorTraceObservation) =>
		observations.push({ ...observation, kind });
	const sink = {
		/**
		 * ROBC-01 (A1): the ACTIVATION signal. A disarmed sink answers false,
		 * which is the incumbent behaviour of every sink that does not
		 * implement the channel at all.
		 */
		isRecoveryObserverCaptureEnabled: () => armed,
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

/** The result of driving the real runtime over a scripted trajectory. */
interface Driven {
	readonly observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
	/** Every request the transport received, in dispatch order. */
	readonly received: AgentModelRequest[];
	readonly history: HistoryRecord[];
	readonly payload: Record<string, unknown>;
	/**
	 * THE TERMINAL OBSERVATION ACTUALLY SUPPLIED to the terminal authority.
	 *
	 * Captured so the suite can assert what the terminal decision was ABLE to
	 * see — in particular, whether any recovery-delivery fact reached it.
	 */
	readonly terminalObservation?: Record<string, unknown>;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W4).
	 *
	 * The exception the run terminated with, when it failed. It is captured
	 * (never swallowed silently) so an arm that INTENDS a failure can assert
	 * the exact cause, and `strict` arms fail on anything unexpected.
	 */
	readonly error?: unknown;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W4).
	 *
	 * The stable PREPARATION request identity of every received request, in
	 * dispatch order — the identity the runtime records on the request it
	 * issues.
	 */
	readonly receivedRequestIds: Array<string | undefined>;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 1).
	 *
	 * The attempt reference whose FIRST carrying invocation was steer-
	 * interrupted, when the steering arm ran. Its opportunity must NOT be
	 * credited to any later, unrelated response.
	 */
	readonly steeredAttemptRef?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 2).
	 *
	 * Whether the retry fixture actually injected the retryable provider
	 * failure — the executable witness that the provider-retry path was
	 * genuinely entered.
	 */
	readonly providerRetryInjected?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 2).
	 *
	 * The attempt reference whose first carrying invocation was re-issued by
	 * the runtime's own continuation path, when that arm ran.
	 */
	readonly continuedAttemptRef?: string;
}

/** Whether a message is the runtime's own execution-stagnation instruction. */
function isRecoveryInstructionMessage(message: {
	metadata?: unknown;
}): boolean {
	const metadata = message.metadata as Record<string, unknown> | undefined;
	return metadata?.runtimeAuthority === RECOVERY_AUTHORITY;
}

/**
 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W1/W4).
 *
 * The RUN-UNIQUE attempt reference a runtime-owned recovery message carries.
 * It is the identity that joins a prepared instruction to the attempt whose
 * charge authorised it.
 */
function attemptRefOf(message: { metadata?: unknown }): string | undefined {
	const metadata = message.metadata as Record<string, unknown> | undefined;
	const ref = metadata?.executionStagnationRecoveryAttemptRef;
	return typeof ref === "string" ? ref : undefined;
}

/**
 * Drive the REAL runtime over a scripted trajectory.
 *
 * IMPORTANT: NO `beforeModel` hook is installed. Nothing is stripped,
 * rewritten or filtered. The only participant between the runtime's
 * canonical transcript and the transport is PRODUCTION code.
 */
async function drive(options: {
	readonly rounds: readonly RoundKind[];
	readonly maxIterations?: number;
	/**
	 * EXERCISE A DELIVERY FAULT AT A REAL PRODUCTION SEAM.
	 *
	 * The host `beforeModel` hook is a DOCUMENTED production extension point
	 * (agent-runtime.ts:8925 — `request = { ...request, messages:
	 * cloneMessages(result.messages) }`). Returning a replacement list is
	 * therefore the host's own contract, not a test-only fiction: the runtime
	 * explicitly supports a host that replaces the message list.
	 *
	 * This is used ONLY to establish the delivery-fault arm of the
	 * discriminator — it never replaces the recovery PRODUCER or the message
	 * ASSEMBLY, both of which remain the real production code.
	 */
	readonly omitRecoveryFromRequest?: boolean;
	/**
	 * AC34 — REPAIR ABLATION.
	 *
	 * When true, the terminal authority is handed the SAME real runtime
	 * observation but with the delivery-reconciliation fact
	 * (`recoveryOpportunitiesEstablished`) REMOVED — exactly as a pre-repair
	 * producer would have supplied it. Nothing else changes: the real runtime,
	 * the real request assembly, the real observer and the real terminal
	 * evaluator are all still in play. If removing ONLY this corrected input
	 * makes the delivery fault revert to `execution_stagnation_recovery_exhausted`,
	 * the guard is causally necessary (the original violated invariant returns).
	 */
	readonly ablateDeliveryReconciliation?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W1, witness 1).
	 *
	 * RECOVERY METADATA SURVIVES WHILE THE ACTUAL INSTRUCTION CONTENT IS
	 * REPLACED. The runtime-owned message keeps its `runtimeAuthority` and
	 * its attempt reference, but the text the provider receives is different
	 * from the text that was prepared.
	 *
	 * If presence-of-metadata were an established opportunity, this arm
	 * would credit a delivered recovery. It must not: the model never
	 * received the prepared instruction.
	 */
	readonly replaceRecoveryContentWith?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W1, witness 3).
	 *
	 * OMIT the instruction from the FIRST request that carries it, then let
	 * the retained transcript re-supply it to LATER requests. This is the
	 * "appears in a later or incorrect request" discriminator: a later
	 * request carrying the instruction must never satisfy the intent of the
	 * request the charge authorised.
	 */
	readonly omitRecoveryOnFirstCarryingRequestOnly?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W1, witness 4).
	 *
	 * OMIT the instruction for the named run-unique attempt ORDINALS (the
	 * `_<n>` suffix of `recovery_attempt_<runId>_<n>`). Used to build the
	 * MIXED-EPISODE trajectory: an earlier episode's recovery is omitted and
	 * resolves through independent progress, while a later episode exhausts
	 * two DELIVERED interventions.
	 */
	readonly omitRecoveryForAttemptOrdinals?: readonly number[];
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W1, witness 2).
	 *
	 * The instruction IS assembled into the request, but the applicable
	 * invocation FAILS before producing a qualified response: the transport
	 * rejects instead of opening a stream. No opportunity may be credited.
	 */
	readonly failTransportWhenCarryingRecovery?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W4).
	 *
	 * The FIRST invocation that carries a recovery instruction returns a
	 * RETRYABLE provider error, so the runtime re-issues the SAME prepared
	 * request. The retry must not produce a SECOND opportunity credit.
	 */
	readonly retryableErrorOnFirstCarryingAttempt?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 1).
	 *
	 * STEER-INTERRUPT the FIRST invocation that carries a recovery
	 * instruction. The operator's own production steering path
	 * (`notifyPendingUserMessage`) aborts ONLY the current model request, so
	 * this turn produces NO applicable response while the charged recovery
	 * instruction REMAINS in the canonical transcript.
	 *
	 * The runtime's loop then `continue`s (`interrupted && content.length ===
	 * 0`) WITHOUT reconciling the pending recovery opportunity, so the
	 * pending opportunity survives into the NEXT logical request. That next
	 * request re-carries the retained instruction and can produce an
	 * applicable response — the exact "stale pending opportunity meets an
	 * unrelated response" trajectory the identity check must refuse.
	 */
	readonly steerOnFirstCarryingRequest?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 2).
	 *
	 * THE DETERMINISTIC SAME-LOGICAL-INVOCATION RE-ISSUE. The FIRST carrying
	 * invocation returns an empty `unknown` finish, which drives the runtime's
	 * OWN continuation path: the same logical turn is re-issued WITHIN the
	 * same iteration. Used to prove that a legitimate re-issue (the incumbent
	 * qualified logical-request relationship) credits EXACTLY one opportunity.
	 */
	readonly continueOnFirstCarryingRequest?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W4).
	 *
	 * Surface an UNEXPECTED runtime exception instead of swallowing it, so a
	 * crash fails the relevant test instead of passing vacuously.
	 */
	readonly strict?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * ARM the bounded observer-boundary probe through the sink's activation
	 * signal — the host-owned decision the runtime asks for. The default is
	 * DISARMED, which is what every incumbent arm of this suite uses.
	 */
	readonly recoveryObserverCapture?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * STRIP ONLY THE ATTRIBUTION METADATA from the runtime-owned recovery
	 * message while leaving its CONTENT intact.
	 *
	 * This is the projection-loss discriminator: the instruction bytes are
	 * still in the request, but the runtime's own authority marker and its
	 * attempt reference are gone. The bounded observer facts must report
	 * content present and attribution absent — never the reverse, and never
	 * a delivered outcome.
	 *
	 * It composes through the SAME single host projection the other arms
	 * use, so the recovery producer and the message assembly remain the real
	 * production code.
	 */
	readonly stripRecoveryAttributionMetadata?: boolean;
}): Promise<Driven> {
	const { sink, observations } = makeCollectingSink(
		options.recoveryObserverCapture === true,
	);
	const received: AgentModelRequest[] = [];
	const receivedRequestIds: Array<string | undefined> = [];
	/**
	 * The attempt references whose instruction has ALREADY been omitted once
	 * by the "first carrying request only" projection. Later requests keep the
	 * retained transcript message, which is exactly the discriminator: a later
	 * request must not satisfy the charge's intent.
	 */
	const omittedOnce = new Set<string>();
	/**
	 * How many dispatches have carried a recovery instruction. Used only by
	 * the RETRY arm to fail the FIRST such invocation retryably.
	 */
	let carryingDispatches = 0;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 1).
	 *
	 * The steering arm interrupts the FIRST carrying invocation; the attempt
	 * reference it interrupted is recorded so the suite can prove that ITS
	 * opportunity was NOT credited to the unrelated response that followed.
	 */
	let steered = false;
	let steeredAttemptRef: string | undefined;
	/** Whether the fixture actually injected the retryable provider failure. */
	let providerRetryInjected = false;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 2).
	 *
	 * The attempt reference whose FIRST carrying invocation was re-issued by
	 * the runtime's own continuation path (an empty `unknown` turn). The
	 * re-issue is the SAME logical invocation and must credit exactly once.
	 */
	let continued = false;
	let continuedAttemptRef: string | undefined;
	/**
	 * Late-bound so the model can invoke the runtime's OWN production
	 * steering path (`notifyPendingUserMessage`) mid-dispatch.
	 */
	let runtimeRef: ReturnType<typeof createAgentRuntime> | undefined;
	const steps = options.rounds.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	);
	const scripted = new ScriptedModel(steps);
	const innerStream = scripted.stream.bind(scripted);
	const model: AgentModel = {
		stream: async (request: AgentModelRequest) => {
			// This is the request as the TRANSPORT receives it: already
			// assembled, already through every production transformation.
			received.push(request);
			const requestMetadata = request.metadata as
				| Record<string, unknown>
				| undefined;
			const optionsMetadata = request.options?.metadata as
				| Record<string, unknown>
				| undefined;
			receivedRequestIds.push(
				(requestMetadata?.[MODEL_BEHAVIOR_REQUEST_ID_METADATA_KEY] ??
					optionsMetadata?.[MODEL_BEHAVIOR_REQUEST_ID_METADATA_KEY]) as
					| string
					| undefined,
			);
			const refs = attemptRefsCarriedBy(request);
			// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 1).
			//
			// STEER-INTERRUPT the FIRST invocation that carries a recovery
			// instruction, through the runtime's OWN production steering path.
			// The abort takes effect before a single event is streamed, so the
			// turn produces NO applicable response (`interrupted &&
			// content.length === 0`) and the runtime `continue`s WITHOUT
			// reconciling the pending opportunity.
			if (options.steerOnFirstCarryingRequest && refs.length > 0 && !steered) {
				steered = true;
				steeredAttemptRef = refs[0];
				runtimeRef?.notifyPendingUserMessage();
				return (async function* () {
					// An empty stream: the steer-abort breaks the for-await
					// before any event is consumed.
				})();
			}
			// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0, witness 2).
			//
			// THE DETERMINISTIC SAME-LOGICAL-INVOCATION RE-ISSUE.
			//
			// The FIRST carrying invocation returns an empty `unknown` finish.
			// That is the runtime's OWN continuation path: the loop records the
			// partial turn and RE-ISSUES the same logical turn WITHIN the same
			// iteration (a fresh preparation identity, but the SAME logical
			// request). This is a genuine, deterministic re-dispatch — unlike
			// the shipped `retryableErrorOnFirstCarryingAttempt` fixture, which
			// (because this suite mocks `isRetryableProviderError`) terminates
			// the run at the injected error instead of re-dispatching.
			if (
				options.continueOnFirstCarryingRequest &&
				refs.length > 0 &&
				!continued
			) {
				continued = true;
				continuedAttemptRef = refs[0];
				return (async function* () {
					yield {
						type: "finish",
						reason: "unknown",
					} as unknown as AgentModelEvent;
				})();
			}
			// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W1, witness 2):
			// the instruction IS assembled into the request, but the applicable
			// invocation fails before producing a qualified response.
			if (options.failTransportWhenCarryingRecovery && refs.length > 0) {
				throw new Error("simulated invocation failure");
			}
			// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W4): the FIRST
			// carrying invocation fails with a RETRYABLE provider error, so the
			// runtime re-issues the SAME prepared request.
			if (options.retryableErrorOnFirstCarryingAttempt && refs.length > 0) {
				carryingDispatches += 1;
				if (carryingDispatches === 1) {
					providerRetryInjected = true;
					return (async function* () {
						yield {
							type: "finish",
							reason: "error",
							error: new Error("transient provider error"),
							errorRetryable: true,
						} as unknown as AgentModelEvent;
					})();
				}
			}
			return innerStream(request);
		},
	};
	/**
	 * The single host projection. Every arm composes through THIS hook, so the
	 * runtime never sees more than one `beforeModel` replacement.
	 */
	const projectRequest = (context: { request: AgentModelRequest }) => {
		let messages = context.request.messages;
		if (options.omitRecoveryFromRequest) {
			messages = messages.filter(
				(message) => !isRecoveryInstructionMessage(message),
			);
		}
		if (options.replaceRecoveryContentWith !== undefined) {
			const replacement = options.replaceRecoveryContentWith;
			messages = messages.map((message) =>
				isRecoveryInstructionMessage(message)
					? {
							...message,
							content: [{ type: "text", text: replacement }],
						}
					: message,
			);
		}
		if (options.stripRecoveryAttributionMetadata) {
			// ROBC-01 (A1) — THE ATTRIBUTION-LOSS PROJECTION.
			//
			// The message keeps its CONTENT and loses ONLY the runtime's own
			// authority metadata, so a delivered instruction cannot be claimed
			// from metadata that is no longer there.
			messages = messages.map((message) =>
				isRecoveryInstructionMessage(message)
					? { ...message, metadata: undefined }
					: message,
			);
		}
		const ordinals = options.omitRecoveryForAttemptOrdinals ?? [];
		if (ordinals.length > 0) {
			messages = messages.filter((message) => {
				if (!isRecoveryInstructionMessage(message)) {
					return true;
				}
				const ref = attemptRefOf(message);
				if (ref === undefined) {
					return true;
				}
				const ordinal = Number(ref.slice(ref.lastIndexOf("_") + 1));
				return !ordinals.includes(ordinal);
			});
		}
		if (options.omitRecoveryOnFirstCarryingRequestOnly) {
			messages = messages.filter((message) => {
				if (!isRecoveryInstructionMessage(message)) {
					return true;
				}
				const ref = attemptRefOf(message);
				if (ref === undefined) {
					return true;
				}
				if (omittedOnce.has(ref)) {
					// Already omitted once: the retained transcript message
					// now reaches the request.
					return true;
				}
				omittedOnce.add(ref);
				return false;
			});
		}
		return { messages };
	};
	const needsProjection =
		options.omitRecoveryFromRequest === true ||
		options.replaceRecoveryContentWith !== undefined ||
		options.stripRecoveryAttributionMetadata === true ||
		options.omitRecoveryOnFirstCarryingRequestOnly === true ||
		(options.omitRecoveryForAttemptOrdinals?.length ?? 0) > 0;

	let terminalObservation: Record<string, unknown> | undefined;
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: "session-rid01",
		conversationId: "conv-rid01",
		modelBehaviorTraceSink: sink,
		maxIterations: options.maxIterations ?? options.rounds.length + 10,
		...(needsProjection ? { hooks: { beforeModel: projectRequest } } : {}),
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (observation: Record<string, unknown>) => {
				terminalObservation = observation;
				// AC34 ablation: hand the evaluator the same real observation
				// with ONLY the corrected input removed (a pre-repair producer).
				const effectiveObservation = options.ablateDeliveryReconciliation
					? (() => {
							const { recoveryOpportunitiesEstablished: _omitted, ...rest } =
								observation;
							return rest;
						})()
					: observation;
				const decision = decideExecutionStagnationTermination(
					effectiveObservation as never,
					PRODUCTION_POLICY,
				);
				return decision.kind === "terminate"
					? { terminate: true, reason: decision.reason }
					: undefined;
			},
		},
	});
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2: bind the runtime so the
	// steering arm can call the production `notifyPendingUserMessage` path.
	runtimeRef = runtime;
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W4): the exception is
	// CAPTURED, never silently swallowed. An arm that does not expect a
	// failure runs with `strict`, so an unexpected runtime exception fails the
	// test instead of producing a vacuously-absent observation.
	let runError: unknown;
	try {
		await runtime.execute("do the thing");
	} catch (error) {
		runError = error;
	}
	if (options.strict && runError !== undefined) {
		throw runError;
	}
	const aborts = observations.filter((o) => o.kind === "abort_requested");
	const terminated = observations.find((o) => o.kind === "terminated");
	const payload = (aborts[0]?.payload ?? terminated?.payload ?? {}) as Record<
		string,
		unknown
	>;
	return {
		observations,
		received,
		receivedRequestIds,
		history: (payload.stagnationDecisionHistory ?? []) as HistoryRecord[],
		payload,
		terminalObservation,
		...(runError !== undefined ? { error: runError } : {}),
		...(steeredAttemptRef !== undefined ? { steeredAttemptRef } : {}),
		...(providerRetryInjected ? { providerRetryInjected } : {}),
		...(continuedAttemptRef !== undefined ? { continuedAttemptRef } : {}),
	};
}

/**
 * The INCIDENT-SHAPED trajectory.
 *
 *   - ONE accepted productive mutation (the streak baseline, iteration 151);
 *   - an allowed bounded read-only observation (iteration 152);
 *   - FIVE genuinely unproductive rounds => first authorized recovery;
 *   - FIVE further unproductive rounds => second authorized recovery;
 *   - further unproductive rounds => episode allowance exhausted => terminal.
 *
 * Every round after the productive one is `inspection`, so the synthetic
 * model never introduces an accidental productive action that resets the
 * streak behind the assertions.
 */
const INCIDENT_SHAPED_ROUNDS: readonly RoundKind[] = [
	"productive",
	...Array.from({ length: 1 }, () => "inspection" as const),
	...Array.from({ length: 5 }, () => "inspection" as const),
	...Array.from({ length: 5 }, () => "inspection" as const),
	...Array.from({ length: 10 }, () => "inspection" as const),
];

/**
 * THE EXACT INCIDENT ACCOUNTING STATE.
 *
 * The incident's FIRST terminal-episode charge recorded
 * `runInstructionsBefore: 1`, `episodeInstructionsBefore: 0` and
 * `recoveryAttemptRef` ordinal 2. That means the run had ALREADY spent one
 * run-scoped attempt in an EARLIER episode, and qualified progress had
 * RESOLVED that episode (discharging the episode-scoped counter while
 * CONSERVING the run-scoped one).
 *
 * This trajectory reproduces that state exactly:
 *
 *   EPISODE 1 — a genuine stall that consumes ONE run-scoped attempt;
 *   QUALIFIED PROGRESS — an accepted native edit resolves episode 1;
 *   EPISODE 2 — the incident's terminal episode: TWO charges (run 2 then 3,
 *               episode 1 then 2), then episode-allowance exhaustion.
 *
 * Total run-scoped charges = 3 and terminal-episode charges = 2, which are
 * the incident's observed RUN_RECOVERY_CHARGES=3 / EPISODE_RECOVERY_CHARGES=2.
 */
const EXACT_INCIDENT_ROUNDS: readonly RoundKind[] = [
	// EPISODE 1 — one charge.
	"productive",
	...Array.from({ length: 6 }, () => "inspection" as const),
	// QUALIFIED PROGRESS — resolves episode 1, conserving the run counter.
	"productive",
	// EPISODE 2 — the terminal episode: charge, charge, then exhaustion.
	...Array.from({ length: 6 }, () => "inspection" as const),
	...Array.from({ length: 6 }, () => "inspection" as const),
	...Array.from({ length: 12 }, () => "inspection" as const),
];

describe("ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01) — W2 causal discriminator", () => {
	// ---------------------------------------------------------------------
	// THE INCIDENT-SHAPED TRAJECTORY, DRIVEN THROUGH REAL PRODUCTION CODE.
	// ---------------------------------------------------------------------
	it("reaches the same accounting state as the incident and records each attempt's delivery from actual model-facing content", async () => {
		const driven = await drive({ rounds: INCIDENT_SHAPED_ROUNDS });

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		const injections = driven.history.filter(
			(r) => r.kind === "recovery_injection",
		);

		// The trajectory must actually exercise the recovery authority: at
		// least one charge, and one delivery observation per charge.
		expect(charges.length).toBeGreaterThan(0);
		expect(injections.length).toBe(charges.length);

		// EVERY charge carries a run-unique attempt identity, and every
		// delivery observation joins to a charge of the SAME attempt.
		for (const charge of charges) {
			expect(typeof charge.recoveryAttemptRef).toBe("string");
			const observation = injections.find(
				(i) => i.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			expect(observation).toBeDefined();
			expect(observation?.chargeSeq).toBe(charge.seq);

			// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W6).
			//
			// THE PREPARATION DIGEST IS ESTABLISHED AT THE CHARGE, and the
			// SAME digest is carried by the delivery observation. This is
			// what distinguishes PREPARATION from OBSERVED PRESENCE: the
			// charge fingerprints the prepared instruction; the injection
			// record re-states the SAME digest alongside the observed
			// presence (`injectionOutcome`) and the request identity
			// (`modelRequestId`).
			//
			// The digest is a bounded opaque sha256 hex — never the raw
			// instruction text — so privacy is preserved and no raw prompt
			// is exported.
			expect(typeof charge.instructionDigest).toBe("string");
			expect(charge.instructionDigest).toMatch(/^[0-9a-f]{64}$/);
			expect(observation?.instructionDigest).toBe(charge.instructionDigest);
		}

		// -----------------------------------------------------------------
		// THE DECISIVE ASSERTION:
		//
		// For each charged attempt, the RECORDED delivery classification must
		// agree with what the TRANSPORT ACTUALLY RECEIVED.
		//
		// This is a genuine independent check, not a restatement: the
		// recorded classification comes from the runtime's observer, while
		// the received-request evidence comes from the transport boundary.
		// If they disagree, the observation authority is wrong.
		// -----------------------------------------------------------------
		for (const charge of charges) {
			const ref = charge.recoveryAttemptRef as string;
			const observation = injections.find((i) => i.recoveryAttemptRef === ref);
			const observedPresent = observation?.injectionOutcome === "injected";

			// Did ANY dispatched request carry THIS attempt's instruction?
			const carriedBySomeRequest = driven.received.some((request) =>
				attemptRefsCarriedBy(request).includes(ref),
			);

			// The runtime's own classification must match reality.
			expect(observedPresent).toBe(carriedBySomeRequest);

			// A positive observation must carry the request identity; a
			// negative one must NOT claim one.
			if (observedPresent) {
				expect(typeof observation?.modelRequestId).toBe("string");
			} else {
				expect(observation?.modelRequestId).toBeUndefined();
			}
		}
	});

	// ---------------------------------------------------------------------
	// THE EXACT INCIDENT ACCOUNTING STATE (run 3/4, episode 2/2).
	//
	// The incident's terminal episode started at runInstructions=1 because an
	// EARLIER episode had already spent one run-scoped attempt and qualified
	// progress had resolved it. This trajectory reproduces that state, then
	// asks the SAME question: did each charge's instruction reach the next
	// eligible model request?
	// ---------------------------------------------------------------------
	it("reproduces the incident's 3-run / 2-episode accounting state and reports each charge's delivery from actual model-facing content", async () => {
		const driven = await drive({ rounds: EXACT_INCIDENT_ROUNDS });

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		const injections = driven.history.filter(
			(r) => r.kind === "recovery_injection",
		);

		const perAttempt = charges.map((charge) => {
			const ref = charge.recoveryAttemptRef as string;
			const observation = injections.find((i) => i.recoveryAttemptRef === ref);
			return {
				recoveryAttemptRef: ref,
				chargeSeq: charge.seq,
				chargeIteration: charge.iteration,
				runInstructionsBefore: charge.runInstructionsBefore,
				runInstructionsAfter: charge.runInstructionsAfter,
				episodeInstructionsBefore: charge.episodeInstructionsBefore,
				episodeInstructionsAfter: charge.episodeInstructionsAfter,
				injectionOutcome: observation?.injectionOutcome,
				modelRequestId: observation?.modelRequestId,
				carriedByADispatchedRequest: driven.received.some((request) =>
					attemptRefsCarriedBy(request).includes(ref),
				),
			};
		});

		console.log(
			"RID01_EXACT_INCIDENT",
			JSON.stringify(
				{
					perAttempt,
					chargeCount: charges.length,
					receivedCount: driven.received.length,
					carriedByRequestIndex: driven.received.map((request) =>
						attemptRefsCarriedBy(request),
					),
					stopReason: (() => {
						const aborts = driven.observations.filter(
							(o) => o.kind === "abort_requested",
						);
						return aborts.length > 0
							? ((aborts[0]?.payload as Record<string, unknown>)?.stopReason as
									| string
									| undefined)
							: undefined;
					})(),
				},
				null,
				2,
			),
		);

		// Every charge must yield exactly one delivery observation joined by
		// its own run-unique identity.
		expect(injections.length).toBe(charges.length);
		for (const attempt of perAttempt) {
			expect(["injected", "prepared_transcript_not_delivered"]).toContain(
				attempt.injectionOutcome,
			);
			// The recorded classification MUST agree with the transport fact.
			expect(attempt.injectionOutcome).toBe(
				attempt.carriedByADispatchedRequest
					? "injected"
					: "prepared_transcript_not_delivered",
			);
			if (attempt.carriedByADispatchedRequest) {
				expect(typeof attempt.modelRequestId).toBe("string");
			} else {
				expect(attempt.modelRequestId).toBeUndefined();
			}
		}
	});

	it("establishes for every charged attempt whether its instruction reached the next eligible model request", async () => {
		const driven = await drive({ rounds: INCIDENT_SHAPED_ROUNDS });

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		expect(charges.length).toBeGreaterThan(0);

		const perAttempt = charges.map((charge) => {
			const ref = charge.recoveryAttemptRef as string;
			const observation = driven.history.find(
				(r) => r.kind === "recovery_injection" && r.recoveryAttemptRef === ref,
			);
			return {
				recoveryAttemptRef: ref,
				chargeSeq: charge.seq,
				chargeIteration: charge.iteration,
				injectionOutcome: observation?.injectionOutcome,
				modelRequestId: observation?.modelRequestId,
				// The independent, transport-side fact.
				carriedByADispatchedRequest: driven.received.some((request) =>
					attemptRefsCarriedBy(request).includes(ref),
				),
			};
		});

		// Emit the per-attempt correlation as the discriminator's own
		// evidence. Every attempt must be classified as exactly one of:
		// delivered (present in a real dispatched request) or not.
		console.log(
			"RID01_DIAG",
			JSON.stringify(
				{
					perAttempt,
					chargeCount: charges.length,
					receivedCount: driven.received.length,
					carriedByRequestIndex: driven.received.map((request) =>
						attemptRefsCarriedBy(request),
					),
					historyKinds: driven.history.map((r) => r.kind),
				},
				null,
				2,
			),
		);
		for (const attempt of perAttempt) {
			expect(["injected", "prepared_transcript_not_delivered"]).toContain(
				attempt.injectionOutcome,
			);
			if (attempt.carriedByADispatchedRequest) {
				expect(attempt.injectionOutcome).toBe("injected");
			} else {
				expect(attempt.injectionOutcome).toBe(
					"prepared_transcript_not_delivered",
				);
			}
		}

		// The trajectory's terminal state is observed through the incumbent
		// terminal authority, and it must be the stagnation authority's own
		// stable reason when it terminates.
		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		if (aborts.length > 0) {
			const payload = aborts[0]?.payload as Record<string, unknown>;
			expect(payload.stopReason).toBe(
				"execution_stagnation_recovery_exhausted",
			);
		}
	});

	// ---------------------------------------------------------------------
	// THE RED — TERMINAL TRUTHFULNESS UNDER A DELIVERY FAULT.
	//
	// The specification's third valid invariant:
	//
	//   RECOVERY_OPPORTUNITY_ESTABLISHED=false
	//   TERMINAL_CLASSIFICATION=recovery_exhausted
	//   TERMINAL_REASON_CLAIMS_FAILED_RECOVERY=true
	//
	// A delivery fault is established at a REAL production seam (the host
	// `beforeModel` replacement the runtime documents at
	// agent-runtime.ts:8925). The recovery PRODUCER and the request ASSEMBLY
	// stay real; only the host's message projection omits the instruction, so
	// the runtime's own observer records the truth: prepared, not delivered.
	//
	// The invariant asserted here is the ACT's mission: when the authority
	// CANNOT establish the expected intervention opportunities, the terminal
	// decision must not present that as exhausted recovery. It must preserve
	// the uncertainty, so a delivery fault is never reported as a failed
	// model recovery.
	// ---------------------------------------------------------------------
	it("RED: a delivery fault must not be classified as exhausted recovery, because no intervention opportunity was ever established", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			omitRecoveryFromRequest: true,
		});

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		const injections = driven.history.filter(
			(r) => r.kind === "recovery_injection",
		);

		// PRECONDITION: the fault arm really did exercise the recovery
		// authority, and every charge really was recorded as a delivery fault.
		expect(charges.length).toBeGreaterThan(0);
		expect(injections.length).toBe(charges.length);
		for (const charge of charges) {
			const observation = injections.find(
				(i) => i.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			expect(observation?.injectionOutcome).toBe(
				"prepared_transcript_not_delivered",
			);
			// A delivery fault claims NO request identity.
			expect(observation?.modelRequestId).toBeUndefined();
			// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W6).
			//
			// Even a delivery FAULT carries the PREPARATION digest: the
			// instruction was PREPARED (digest present) but NOT observed
			// present (no request identity). That is exactly the
			// preparation-vs-presence distinction the receipt must make,
			// and it is the deliverable that proves a delivery fault is
			// never reported as failed model recovery.
			expect(typeof charge.instructionDigest).toBe("string");
			expect(charge.instructionDigest).toMatch(/^[0-9a-f]{64}$/);
			expect(observation?.instructionDigest).toBe(charge.instructionDigest);
			// And the transport really did not receive it.
			expect(
				driven.received.some((request) =>
					attemptRefsCarriedBy(request).includes(
						charge.recoveryAttemptRef as string,
					),
				),
			).toBe(false);
		}

		// THE DELIVERY OUTCOME, established from real production records.
		const charged = charges.length;
		const established = charges.filter((charge) => {
			const observation = injections.find(
				(i) => i.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			return observation?.injectionOutcome === "injected";
		}).length;

		// The terminal authority really did conclude and apply a stop.
		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;

		console.log(
			"RID01_TERMINAL_TRUTHFULNESS",
			JSON.stringify(
				{
					charged,
					established,
					stopReason: payload.stopReason,
					terminalObservationKeys: Object.keys(
						driven.terminalObservation ?? {},
					).sort(),
				},
				null,
				2,
			),
		);

		// ---------------------------------------------------------------
		// THE INVARIANT.
		//
		// No intervention opportunity was established, yet the run was
		// terminated as exhausted recovery. That classification must carry
		// the uncertainty instead of asserting failed recovery.
		// ---------------------------------------------------------------
		expect(established).toBe(0);

		// The terminal authority must be ABLE to see how many intervention
		// opportunities were actually established. An authority that cannot
		// see the delivery outcome cannot preserve the uncertainty.
		const terminalObservation = driven.terminalObservation ?? {};
		const opportunitiesEstablished =
			terminalObservation.recoveryOpportunitiesEstablished;
		expect(typeof opportunitiesEstablished).toBe("number");
		expect(opportunitiesEstablished).toBe(established);

		// And the stop reason must not claim exhausted recovery when no
		// opportunity was established. ACT-CLINEMM-RECOVERY-INSTRUCTION-
		// DELIVERY-01 (RID-01, W5): it must report the DISTINCT
		// delivery-unresolved reason, which is a first-class typed stop —
		// not `unclassified`, and not a relabelled exhausted stop.
		expect(payload.stopReason).not.toBe(
			"execution_stagnation_recovery_exhausted",
		);
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
		// The terminal EVALUATION must decline to claim exhaustion: the
		// recovery-exhausted evaluation was NOT established, so it is
		// truthfully reported as `unavailable` rather than borrowed.
		expect(payload.stagnationTerminalEvaluation).toBe("unavailable");
	});

	// ---------------------------------------------------------------------
	// AC34 — REPAIR ABLATION (CAUSAL NECESSITY, at the real harness seam).
	//
	// The RED arm above proves that WITH the delivery-reconciliation fact the
	// delivery fault is truthfully classified as `undelivered`. This arm
	// proves the guard is CAUSALLY NECESSARY: drive the SAME real runtime over
	// the SAME incident-shaped trajectory with the SAME delivery fault, but
	// hand the terminal evaluator the SAME observation with ONLY
	// `recoveryOpportunitiesEstablished` removed (exactly what a pre-repair
	// producer supplied). If the stop reverts to
	// `execution_stagnation_recovery_exhausted`, the ORIGINAL VIOLATED
	// INVARIANT RETURNS — the guard, and nothing else, is what prevents it.
	//
	// This is a SAFE ablation: it removes one corrected INPUT at the terminal
	// seam inside the real-runtime harness; it does not modify production
	// source, the git worktree or any protected stash.
	// ---------------------------------------------------------------------
	it("AC34 ablation: WITHOUT the delivery-reconciliation fact the delivery fault reverts to exhausted-recovery (the original violated invariant returns)", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			omitRecoveryFromRequest: true,
			ablateDeliveryReconciliation: true,
		});

		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;

		// PRECONDITION: the fault arm really did record zero established
		// opportunities — the fact the ablation removes was genuinely absent.
		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		const injections = driven.history.filter(
			(r) => r.kind === "recovery_injection",
		);
		expect(charges.length).toBeGreaterThan(0);
		expect(
			injections.every(
				(i) => i.injectionOutcome === "prepared_transcript_not_delivered",
			),
		).toBe(true);

		// THE ABLATION RESULT: with the corrected input removed, the SAME
		// delivery fault is misclassified as exhausted recovery — the exact
		// violation RID-01 repairs. The guard is therefore causally necessary.
		expect(payload.stopReason).toBe("execution_stagnation_recovery_exhausted");
	});

	// =====================================================================
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W1) — THE ADVERSARIAL
	// BOUNDARY DISCRIMINATORS.
	//
	// Each arm separates two facts the predecessor treated as one:
	//   PREPARED / PRESENT IN ASSEMBLED REQUEST  vs
	//   APPLICABLE INVOCATION OUTCOME / ESTABLISHED OPPORTUNITY.
	//
	// Every arm runs with `strict` (unless it INTENDS a failure), so an
	// unexpected runtime exception fails the test instead of passing
	// vacuously.
	// =====================================================================

	it("W1-1: metadata that survives while the instruction CONTENT is replaced is not a delivered opportunity", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			replaceRecoveryContentWith: "an entirely different instruction text",
			strict: true,
		});

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		const injections = driven.history.filter(
			(r) => r.kind === "recovery_injection",
		);
		expect(charges.length).toBe(3);
		expect(injections.length).toBe(charges.length);

		for (const charge of charges) {
			const observation = injections.find(
				(i) => i.recoveryAttemptRef === charge.recoveryAttemptRef,
			);
			// The runtime authority and attempt identity DID survive into the
			// request — but the prepared bytes did not arrive.
			expect(observation?.injectionOutcome).toBe(
				"prepared_transcript_not_delivered",
			);
			expect(observation?.modelRequestId).toBeUndefined();
			// The observed digest is an INDEPENDENT observation, and it
			// DISAGREES with the preparation fingerprint.
			expect(typeof observation?.observedInstructionDigest).toBe("string");
			expect(observation?.observedInstructionDigest).not.toBe(
				charge.instructionDigest,
			);
		}

		// No opportunity was established, so the stop must preserve that
		// uncertainty rather than claim the model failed its recovery.
		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;
		expect(driven.terminalObservation?.recoveryOpportunitiesEstablished).toBe(
			0,
		);
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
	});

	it("W1-2: an instruction assembled into a request whose invocation FAILS establishes no opportunity and never claims exhaustion", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			failTransportWhenCarryingRecovery: true,
		});

		// The fault is the INVOCATION, not the assembly: the transport really
		// received the instruction before it failed.
		expect(
			driven.received.some(
				(request) => attemptRefsCarriedBy(request).length > 0,
			),
		).toBe(true);
		console.log(
			"RID01_W12",
			JSON.stringify({
				hasError: driven.error !== undefined,
				observationKinds: driven.observations.map((o) => o.kind),
				historyKinds: driven.history.map((r) => r.kind),
				receivedCount: driven.received.length,
			}),
		);
		// The INVOCATION failed: the observation sink recorded a model-request
		// ERROR at the transport boundary.
		expect(driven.observations.some((o) => o.kind === "error")).toBe(true);
		// ...and the run made NO exhausted-recovery claim at all: no controlled
		// stop was requested, so the authority never asserted that the model
		// was given an opportunity it failed to use.
		expect(
			driven.observations.filter((o) => o.kind === "abort_requested").length,
		).toBe(0);
		// No decision history was exported, because no controlled stop
		// occurred — the delivery-fault classification is therefore NOT
		// reachable in this arm, and none is fabricated.
		expect(driven.history.length).toBe(0);
	});

	it("W1-3: an instruction present only in a LATER request does not satisfy the request the charge authorised", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			omitRecoveryOnFirstCarryingRequestOnly: true,
			strict: true,
		});

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		const injections = driven.history.filter(
			(r) => r.kind === "recovery_injection",
		);
		expect(charges.length).toBe(3);

		for (const charge of charges) {
			const ref = charge.recoveryAttemptRef as string;
			const observation = injections.find((i) => i.recoveryAttemptRef === ref);
			expect(observation?.injectionOutcome).toBe(
				"prepared_transcript_not_delivered",
			);
			// The instruction DID reach a LATER request — the retained
			// transcript re-supplied it. That is exactly why "present in SOME
			// request" is not a valid authority, and why the runtime must not
			// credit it.
			expect(
				driven.received.some((request) =>
					attemptRefsCarriedBy(request).includes(ref),
				),
			).toBe(true);
		}

		// Presence in a later request established no opportunity.
		expect(
			driven.history.filter((r) => r.kind === "recovery_delivery").length,
		).toBe(0);
		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
	});

	it("W1-4: an OMITTED earlier-episode recovery resolving through progress does not prevent genuine exhaustion of two DELIVERED interventions", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			// Episode 1's attempt (ordinal 1) is omitted; episode 2's two
			// attempts are delivered.
			omitRecoveryForAttemptOrdinals: [1],
			strict: true,
		});

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		expect(charges.length).toBe(3);
		expect(charges[0]?.recoveryAttemptRef).toMatch(/_1$/);

		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;

		// The TERMINAL episode delivered BOTH of its interventions, so its
		// exhaustion is GENUINE. A RUN-scoped comparison would have charged
		// the resolved episode's omitted attempt against it and reported a
		// delivery fault that never happened.
		expect(driven.terminalObservation?.recoveryInstructionsInjected).toBe(2);
	});

	it("W1-5/W4: the exact incident accounting (three run charges, two terminal-episode charges) with delivery in the INTENDED next request, matching content and identity", async () => {
		const driven = await drive({ rounds: EXACT_INCIDENT_ROUNDS, strict: true });

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		expect(charges.length).toBe(3);
		// THE EXACT INCIDENT ACCOUNTING: three RUN-scoped charges...
		expect(charges.map((c) => c.runInstructionsAfter)).toEqual([1, 2, 3]);
		expect(charges.map((c) => c.runInstructionsBefore)).toEqual([0, 1, 2]);
		// ...of which TWO belong to the terminal episode.
		expect(charges.slice(1).map((c) => c.episodeInstructionsAfter)).toEqual([
			1, 2,
		]);

		for (const charge of charges) {
			const ref = charge.recoveryAttemptRef as string;
			const injection = driven.history.find(
				(r) => r.kind === "recovery_injection" && r.recoveryAttemptRef === ref,
			);
			expect(injection?.injectionOutcome).toBe("injected");
			// CONTENT: the independently observed digest EQUALS the
			// preparation fingerprint — the request carried the prepared bytes.
			expect(injection?.observedInstructionDigest).toBe(
				charge.instructionDigest,
			);
			// IDENTITY: the recorded request identity is the identity of the
			// FIRST received request that carried this attempt — the intended
			// NEXT eligible request, not any request.
			const firstIndex = driven.received.findIndex((request) =>
				attemptRefsCarriedBy(request).includes(ref),
			);
			expect(firstIndex).toBeGreaterThanOrEqual(0);
			expect(injection?.modelRequestId).toBe(
				driven.receivedRequestIds[firstIndex],
			);
			// EXACTLY ONE delivery credit per attempt.
			expect(
				driven.history.filter(
					(r) => r.kind === "recovery_delivery" && r.recoveryAttemptRef === ref,
				).length,
			).toBe(1);
		}

		// W1-5: a DELIVERED recovery that produced an applicable response but
		// no progress. Genuine exhaustion is then established.
		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;
		expect(driven.terminalObservation?.recoveryInstructionsInjected).toBe(2);
		expect(driven.terminalObservation?.recoveryOpportunitiesEstablished).toBe(
			2,
		);
		expect(payload.stopReason).toBe("execution_stagnation_recovery_exhausted");
		expect(payload.stagnationTerminalEvaluation).toBe("recovery_exhausted");
	});

	it("W4: every charged attempt yields AT MOST one opportunity credit (once-per-attempt conservation)", async () => {
		const driven = await drive({ rounds: EXACT_INCIDENT_ROUNDS, strict: true });

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		const deliveries = driven.history.filter(
			(r) => r.kind === "recovery_delivery",
		);
		expect(charges.length).toBe(3);
		expect(deliveries.length).toBeGreaterThan(0);

		// ONCE-PER-ATTEMPT ACCOUNTING: the pending opportunity is CONSUMED at
		// the first applicable invocation outcome, so no attempt can ever be
		// credited twice — including across a provider retry, which re-issues
		// the same logical request and re-carries the retained instruction.
		for (const charge of charges) {
			const ref = charge.recoveryAttemptRef as string;
			expect(
				deliveries.filter((d) => d.recoveryAttemptRef === ref).length,
			).toBe(1);
		}
		// No delivery credit exists for an attempt that was never charged.
		const chargedRefs = new Set(
			charges.map((c) => c.recoveryAttemptRef as string),
		);
		for (const delivery of deliveries) {
			expect(chargedRefs.has(delivery.recoveryAttemptRef as string)).toBe(true);
		}
	});

	it("W4: delivery-fault termination conserves the bounded stop (no refund, no second retry loop)", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			omitRecoveryFromRequest: true,
			strict: true,
		});

		// Exactly ONE controlled stop, under the delivery-unresolved reason.
		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);

		// CONSERVATION: the charge accounting is unchanged by the delivery
		// fault — three run charges, the last two in the terminal episode. The
		// fault changes only the CLASSIFICATION, never the expenditure.
		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		expect(charges.map((c) => c.runInstructionsAfter)).toEqual([1, 2, 3]);
		expect(charges.slice(1).map((c) => c.episodeInstructionsAfter)).toEqual([
			1, 2,
		]);
		// No delivery was ever credited, so no exhausted-recovery evaluation
		// was established.
		expect(driven.terminalObservation?.recoveryOpportunitiesEstablished).toBe(
			0,
		);
		expect(payload.stagnationTerminalEvaluation).toBe("unavailable");
	});

	// =====================================================================
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W0/W2) — THE
	// PENDING-OPPORTUNITY IDENTITY CONSERVATION.
	//
	// The pending opportunity stores the preparation identity of the request
	// that FIRST carried the charged instruction. The consuming method must
	// not credit it to a DIFFERENT, later invocation that merely happens to
	// produce an applicable response.
	// =====================================================================

	it("W0-1/C2: an interrupted (empty) carrying turn's pending opportunity is NOT credited to an unrelated later response", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			steerOnFirstCarryingRequest: true,
		});

		// PRECONDITION: the steering arm really did interrupt the FIRST
		// invocation that carried a charged recovery instruction, through the
		// runtime's own production steering path.
		expect(typeof driven.steeredAttemptRef).toBe("string");
		const steeredRef = driven.steeredAttemptRef as string;

		const deliveries = driven.history.filter(
			(r) => r.kind === "recovery_delivery",
		);
		const stopReason = (() => {
			const aborts = driven.observations.filter(
				(o) => o.kind === "abort_requested",
			);
			return aborts.length > 0
				? ((aborts[0]?.payload as Record<string, unknown>)?.stopReason as
						| string
						| undefined)
				: undefined;
		})();
		console.log(
			"RID01_C2_MIGRATION",
			JSON.stringify({
				steeredRef,
				chargeRefs: driven.history
					.filter((r) => r.kind === "recovery_charge")
					.map((r) => r.recoveryAttemptRef),
				deliveryRefs: deliveries.map((d) => d.recoveryAttemptRef),
				stopReason,
			}),
		);

		// THE INVARIANT: the interrupted, empty carrying turn produced NO
		// applicable response, so its attempt must receive NO opportunity
		// credit — least of all from a LATER, unrelated request. A stale
		// pending opportunity that migrates across the interrupted boundary
		// would credit it here, inflating the established-opportunity count
		// and silently attributing a delivery to a request the model never
		// actually answered.
		expect(
			deliveries.filter((d) => d.recoveryAttemptRef === steeredRef).length,
		).toBe(0);
	});

	it("W0-2/C2: a legitimate same-logical-invocation re-issue (continuation) credits EXACTLY one opportunity per attempt", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			continueOnFirstCarryingRequest: true,
			maxIterations: 80,
			strict: true,
		});

		// THE RE-ISSUE ACTUALLY EXECUTED: the runtime's OWN continuation path
		// re-dispatched the same logical turn, so that attempt's instruction was
		// carried by MORE THAN ONE dispatch within ONE iteration.
		expect(typeof driven.continuedAttemptRef).toBe("string");
		const ref = driven.continuedAttemptRef as string;
		const carryingDispatches = driven.received
			.map((r) => attemptRefsCarriedBy(r))
			.filter((refs) => refs.includes(ref));
		expect(carryingDispatches.length).toBeGreaterThanOrEqual(2);

		// THE ACCOUNTING IS THE EXACT INCIDENT SHAPE, unchanged.
		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		expect(charges.length).toBe(3);

		// EXACTLY ONE credit for the re-issued attempt, and one per attempt: the
		// SAME logical invocation is credited once, never twice, and never lost.
		const deliveries = driven.history.filter(
			(r) => r.kind === "recovery_delivery",
		);
		expect(deliveries.filter((d) => d.recoveryAttemptRef === ref).length).toBe(
			1,
		);
		for (const charge of charges) {
			const cref = charge.recoveryAttemptRef as string;
			expect(
				deliveries.filter((d) => d.recoveryAttemptRef === cref).length,
			).toBe(1);
		}
	});

	// HONEST FALSIFICATION WITNESS — the SHIPPED `retryableErrorOnFirstCarryingAttempt`
	// fixture does NOT produce a genuine provider retry in this harness. The
	// suite mocks `@cline/llms` `isRetryableProviderError` to `false`, and the
	// injected empty error turn terminates the run as `failed` (swallowed by
	// `execute`) WITHOUT a re-dispatch and WITHOUT a terminal stop. Recorded,
	// not fabricated: no "actual retry execution" is claimed for a fixture that
	// cannot exhibit it. The legitimate same-invocation re-issue is witnessed by
	// W0-2 above through the runtime's OWN continuation path instead.
	it("W0-2b/C2: the shipped retryable-fixture falsification — the injected error terminates the run without a genuine re-dispatch", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			retryableErrorOnFirstCarryingAttempt: true,
			maxIterations: 80,
		});
		// The fixture DID inject the retryable failure...
		expect(driven.providerRetryInjected).toBe(true);
		// ...but no terminal stop was reached, so no recovered-retry trajectory
		// and no opportunity credit for it could be observed.
		expect(
			driven.observations.filter((o) => o.kind === "abort_requested").length,
		).toBe(0);
		expect(driven.history.length).toBe(0);
	});

	it("W2/C2 mixed episode: three run charges / two terminal-episode charges, two delivered opportunities in each scope, canonical exhausted reason", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			omitRecoveryForAttemptOrdinals: [1],
			strict: true,
		});

		const charges = driven.history.filter((r) => r.kind === "recovery_charge");
		// RUN-scoped charges: three.
		expect(charges.length).toBe(3);
		expect(charges.map((c) => c.runInstructionsAfter)).toEqual([1, 2, 3]);
		// TERMINAL-EPISODE charges: two. Episode 1's attempt was OMITTED and the
		// episode was resolved by qualified progress, discharging its episode
		// counter while conserving the run-scoped one.
		expect(charges.slice(1).map((c) => c.episodeInstructionsAfter)).toEqual([
			1, 2,
		]);

		const aborts = driven.observations.filter(
			(o) => o.kind === "abort_requested",
		);
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;

		// EPISODE-scoped opportunities: the terminal episode's TWO deliveries.
		expect(driven.terminalObservation?.recoveryOpportunitiesEstablished).toBe(
			2,
		);
		// RUN-scoped opportunities: the omitted episode-1 attempt established
		// NONE, and the two DELIVERED terminal-episode attempts established two.
		expect(
			driven.terminalObservation?.runRecoveryOpportunitiesEstablished,
		).toBe(2);
		// CANONICAL exhausted-recovery reason: both terminal-episode
		// interventions were delivered, so genuine exhaustion is established.
		expect(payload.stopReason).toBe("execution_stagnation_recovery_exhausted");
	});
});

// ---------------------------------------------------------------------------
// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1) — W3.
//
// THE EXECUTABLE DISCRIMINATOR OF THE BOUNDED OBSERVER FACTS.
//
// WHAT THIS BLOCK ESTABLISHES
// ---------------------------
// That the captured facts describe what the request-inclusion observer
// ACTUALLY READ, and that they separate the candidate mechanisms:
//
//   1. correct content + correct attribution;
//   2. correct content with MISSING attribution metadata;
//   3. no matching instruction content;
//   4. matching attribution with altered / unreadable content;
//   5. an UNRELATED request identity (a retained earlier attempt);
//   6. an interrupted carrying invocation;
//   7. disabled diagnostics.
//
// EVIDENCE CLASS
// --------------
// SYNTHETIC_REAL. A scripted model drives the REAL runtime, the REAL recovery
// producer, the REAL request assembly, the REAL observer and the REAL terminal
// authority. NONE of these arms is a reproduction of the historical incident,
// and none is presented as one: each arm CONSTRUCTS one condition and asks
// what the bounded observer reports about it.
//
// The decisive property is that CONTENT is counted by re-computing the
// canonical text digest INDEPENDENTLY of the attribution metadata, which is
// what makes "content present, attribution lost" (2) distinguishable from
// "content absent" (3) and from "attribution present, content replaced" (4).
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01/A1) — bounded observer discriminator", () => {
	const observerRecords = (driven: Driven): HistoryRecord[] =>
		driven.history.filter((r) => r.kind === "recovery_observer_evaluation");
	const chargesOf = (driven: Driven): HistoryRecord[] =>
		driven.history.filter((r) => r.kind === "recovery_charge");

	it("1. correct content with correct attribution: one attributable, readable, content-matching instruction per pending attempt", async () => {
		const driven = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS,
			recoveryObserverCapture: true,
		});
		const charges = chargesOf(driven);
		const observers = observerRecords(driven);

		expect(charges.length).toBeGreaterThan(0);
		// ONE evaluation per pending attempt: the capture is bounded to the
		// applicable observation, not to every assembled request.
		expect(observers.length).toBe(charges.length);

		for (const record of observers) {
			expect(record.injectionOutcome).toBe("injected");
			expect(record.attemptRefMatchCount).toBe(1);
			expect(record.instructionContentMatchCount).toBeGreaterThanOrEqual(1);
			expect(record.authorityMetadataMessageCount).toBeGreaterThanOrEqual(1);
			expect(record.attributableMessageHasText).toBe(true);
			expect(record.observedInstructionDigest).toBe(record.instructionDigest);
			expect(typeof record.chargeIteration).toBe("number");
			expect(record.pendingAttemptCleared).toBe(true);
			// THE OBSERVATION IS BOUND TO THE REQUEST THE OBSERVER INSPECTED,
			// and that is the SAME identity the incumbent delivered record
			// carries — an independent join between two records.
			expect(typeof record.inspectedModelRequestId).toBe("string");
			expect(record.inspectedModelRequestId).toMatch(/^req_/);
			const injection = driven.history.find(
				(r) =>
					r.kind === "recovery_injection" &&
					r.recoveryAttemptRef === record.recoveryAttemptRef,
			);
			expect(injection?.modelRequestId).toBe(record.inspectedModelRequestId);
		}
	});

	it("2. correct content with MISSING attribution metadata: content present, attribution absent, nothing claimed as delivered", async () => {
		const driven = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS,
			recoveryObserverCapture: true,
			stripRecoveryAttributionMetadata: true,
		});
		const charges = chargesOf(driven);
		const observers = observerRecords(driven);

		expect(charges.length).toBeGreaterThan(0);
		expect(observers.length).toBe(charges.length);

		for (const record of observers) {
			// THE DECISIVE DISCRIMINATION: the PREPARED CONTENT is still in the
			// request — counted without consulting any metadata — while the
			// runtime's own attribution is GONE.
			expect(record.instructionContentMatchCount).toBeGreaterThanOrEqual(1);
			expect(record.authorityMetadataMessageCount).toBe(0);
			expect(record.attemptRefMatchCount).toBe(0);
			// With no attribution there is no selected attributable message, so
			// no readable-text verdict and no observed digest is claimed.
			expect(record.attributableMessageHasText).toBe(false);
			expect(record.observedInstructionDigest).toBeUndefined();
			// The incumbent outcome is unchanged, and it is NOT a delivery.
			expect(record.injectionOutcome).toBe("prepared_transcript_not_delivered");
			expect(record.pendingAttemptCleared).toBe(true);
			// The inspected request is still reported, so the observation is
			// identity-bound even in the attribution-loss case.
			expect(typeof record.inspectedModelRequestId).toBe("string");
		}
	});

	it("3. no matching instruction content: zero content matches, zero attribution", async () => {
		const driven = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS,
			recoveryObserverCapture: true,
			omitRecoveryFromRequest: true,
		});
		const observers = observerRecords(driven);

		expect(observers.length).toBeGreaterThan(0);
		expect(observers.length).toBe(chargesOf(driven).length);

		for (const record of observers) {
			expect(record.instructionContentMatchCount).toBe(0);
			expect(record.authorityMetadataMessageCount).toBe(0);
			expect(record.attemptRefMatchCount).toBe(0);
			expect(record.attributableMessageHasText).toBe(false);
			expect(record.observedInstructionDigest).toBeUndefined();
			expect(record.injectionOutcome).toBe("prepared_transcript_not_delivered");
		}
	});

	it("4a. matching attribution with ALTERED content: attribution present, content does not match, observed digest differs", async () => {
		const driven = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS,
			recoveryObserverCapture: true,
			replaceRecoveryContentWith:
				"a replacement instruction the runtime never prepared",
		});
		const observers = observerRecords(driven);

		expect(observers.length).toBeGreaterThan(0);
		for (const record of observers) {
			// The attribution SURVIVED: the exact attempt is still matchable.
			expect(record.authorityMetadataMessageCount).toBeGreaterThanOrEqual(1);
			expect(record.attemptRefMatchCount).toBe(1);
			// The CONTENT did not: no message matches the prepared digest, and
			// the independently observed digest is present but DIFFERENT.
			expect(record.instructionContentMatchCount).toBe(0);
			expect(record.attributableMessageHasText).toBe(true);
			expect(typeof record.observedInstructionDigest).toBe("string");
			expect(record.observedInstructionDigest).not.toBe(
				record.instructionDigest,
			);
			// The incumbent outcome is unchanged: a replaced instruction is not
			// a delivered instruction.
			expect(record.injectionOutcome).toBe("prepared_transcript_not_delivered");
		}
	});

	it("4b. matching attribution with UNREADABLE content: attribution present, no readable text and no observed digest", async () => {
		const driven = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS,
			recoveryObserverCapture: true,
			replaceRecoveryContentWith: "",
		});
		const observers = observerRecords(driven);

		expect(observers.length).toBeGreaterThan(0);
		for (const record of observers) {
			expect(record.attemptRefMatchCount).toBe(1);
			expect(record.instructionContentMatchCount).toBe(0);
			// An empty text part is NOT readable text: the fact degrades to
			// "not established" instead of "unchanged".
			expect(record.attributableMessageHasText).toBe(false);
			expect(record.observedInstructionDigest).toBeUndefined();
			expect(record.injectionOutcome).toBe("prepared_transcript_not_delivered");
		}
	});

	it("5. an UNRELATED request identity: a retained earlier attempt is not attributed to the pending attempt or its request", async () => {
		const driven = await drive({
			rounds: EXACT_INCIDENT_ROUNDS,
			recoveryObserverCapture: true,
			// Attempt 2's OWN message is dropped at the request-shaping seam,
			// so the request it inspects still carries attempt 1's RETAINED
			// message. That is the unrelated-identity condition.
			omitRecoveryForAttemptOrdinals: [2],
			strict: true,
		});
		const observers = observerRecords(driven);
		expect(chargesOf(driven).length).toBe(3);
		expect(observers.length).toBe(3);

		const delivered = observers.filter(
			(record) => record.injectionOutcome === "injected",
		);
		const undelivered = observers.filter(
			(record) => record.injectionOutcome !== "injected",
		);
		expect(delivered.length).toBeGreaterThan(0);
		expect(undelivered.length).toBeGreaterThan(0);

		for (const record of undelivered) {
			// The mechanism IS still attributable: another attempt's message is
			// in the request...
			expect(record.authorityMetadataMessageCount).toBeGreaterThanOrEqual(1);
			// ...but NOT to the pending attempt. THIS is the decisive fact.
			expect(record.attemptRefMatchCount).toBe(0);
			// HONEST LIMITATION OF THE CONTENT COUNT: the recovery instruction
			// WORDING is identical for every attempt, so a retained earlier
			// attempt's bytes still match the prepared digest. The content
			// count therefore CANNOT separate attempts by itself — which is
			// exactly why the run-unique attempt reference is captured, and
			// why this arm discriminates through ATTRIBUTION.
			expect(record.instructionContentMatchCount).toBeGreaterThanOrEqual(1);
			// The inspected request identity is a REAL, DIFFERENT request: it is
			// not the request any DELIVERED attempt was observed in.
			expect(typeof record.inspectedModelRequestId).toBe("string");
			expect(delivered.map((d) => d.inspectedModelRequestId)).not.toContain(
				record.inspectedModelRequestId,
			);
		}
	});

	it("6. an INTERRUPTED carrying invocation still records the observer facts and credits no opportunity", async () => {
		const driven = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS,
			recoveryObserverCapture: true,
			steerOnFirstCarryingRequest: true,
			strict: true,
		});
		const steeredRef = driven.steeredAttemptRef;
		expect(typeof steeredRef).toBe("string");

		const record = observerRecords(driven).find(
			(r) => r.recoveryAttemptRef === steeredRef,
		);
		expect(record).toBeDefined();
		// The instruction WAS observed present in the assembled request.
		expect(record?.injectionOutcome).toBe("injected");
		expect(record?.attemptRefMatchCount).toBe(1);
		expect(record?.attributableMessageHasText).toBe(true);
		expect(typeof record?.inspectedModelRequestId).toBe("string");
		// THE INTERRUPTED INVOCATION ESTABLISHED NO OPPORTUNITY: the observer
		// fact is an observation about the REQUEST, never a delivery credit.
		const deliveries = driven.history.filter(
			(r) =>
				r.kind === "recovery_delivery" && r.recoveryAttemptRef === steeredRef,
		);
		expect(deliveries.length).toBe(0);
	});

	it("7. DISABLED diagnostics: no observer evaluation is recorded and the incumbent records remain intact", async () => {
		const disarmed = await drive({ rounds: INCIDENT_SHAPED_ROUNDS });
		expect(observerRecords(disarmed).length).toBe(0);
		// The incumbent injection observation is still produced: the probe is
		// ADDITIVE and its absence changes nothing.
		expect(
			disarmed.history.filter((r) => r.kind === "recovery_injection").length,
		).toBeGreaterThan(0);

		// The SAME fixture with the probe armed DOES record evaluations, so the
		// arm difference is the activation signal alone.
		const armed = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS,
			recoveryObserverCapture: true,
		});
		expect(observerRecords(armed).length).toBeGreaterThan(0);
	});

	it("8. enabling the capture leaves recovery accounting, terminal classification and invocation cardinality unchanged", async () => {
		/**
		 * THE CONSERVATION SUMMARY.
		 *
		 * `seq` values are deliberately NOT compared: the diagnostic record is
		 * itself a retained record, so downstream sequence numbering shifts by
		 * construction. Sequence ORDER is a capture artifact, never a
		 * semantic fact, so the comparison is made through attempt identities,
		 * accounting outcomes and counts.
		 */
		const conservation = (driven: Driven) => {
			const charges = chargesOf(driven);
			const injections = driven.history.filter(
				(r) => r.kind === "recovery_injection",
			);
			const deliveries = driven.history.filter(
				(r) => r.kind === "recovery_delivery",
			);
			/**
			 * The run-unique attempt reference embeds the RUN identity, which
			 * is minted per drive. The ORDINAL is the run-independent part, so
			 * the comparison is made on ordinal + outcome — the semantic facts
			 * — rather than on a per-run opaque prefix.
			 */
			const ordinal = (ref: string | undefined): number | undefined =>
				ref === undefined
					? undefined
					: Number(ref.slice(ref.lastIndexOf("_") + 1));
			return {
				chargeOrdinals: charges.map((c) => ordinal(c.recoveryAttemptRef)),
				chargeAccounting: charges.map((c) => [
					c.episodeInstructionsAfter,
					c.runInstructionsAfter,
				]),
				injectionOutcomes: injections.map(
					(i) => `${ordinal(i.recoveryAttemptRef)}:${i.injectionOutcome}`,
				),
				deliveryOrdinals: deliveries.map((d) => ordinal(d.recoveryAttemptRef)),
				episodeOpportunities:
					driven.terminalObservation?.recoveryOpportunitiesEstablished,
				runOpportunities:
					driven.terminalObservation?.runRecoveryOpportunitiesEstablished,
				stopReason:
					driven.payload.stagnationStopReason ?? driven.payload.stopReason,
				terminalEvaluation: driven.payload.stagnationTerminalEvaluation,
				invocationCardinality: driven.received.length,
			};
		};

		for (const arm of [
			{ rounds: INCIDENT_SHAPED_ROUNDS },
			{ rounds: INCIDENT_SHAPED_ROUNDS, omitRecoveryFromRequest: true },
		] as const) {
			const disarmed = await drive({ ...arm });
			const armed = await drive({
				...arm,
				recoveryObserverCapture: true,
			});
			// The only difference is the DIAGNOSTIC RECORDS themselves.
			expect(observerRecords(disarmed).length).toBe(0);
			expect(observerRecords(armed).length).toBeGreaterThan(0);
			expect(conservation(armed)).toEqual(conservation(disarmed));
		}
	});
});
