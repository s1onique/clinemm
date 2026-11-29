/**
 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) — P0 GREEN.
 *
 * ============================================================================
 * THE PASSING COMPANION FOR THE RED RECEIPT
 * ============================================================================
 *
 * The RED receipt (`pck-publication-authority.red01.test.ts`) asserts the
 * OBSERVED DEFECT and is excluded from the default suite. This companion
 * asserts the REPAIRED behaviour and runs in the default suite.
 *
 * ============================================================================
 * THE CLAIMED DEFECT
 * ============================================================================
 *
 * `collectAuthorizedReferences()` computes the B' source authority, but the
 * production publication path does NOT use it: `executePckAttempt()` derives
 * the gate's reference authority from the CANONICAL history
 * (`canonicalReferences: observedReferences`), so a reference the B' binding
 * EXCLUDES is still admissible to the canonical gate.
 *
 * ============================================================================
 * WHAT THIS WITNESS EXERCISES
 * ============================================================================
 *
 * The REAL production B' attempt and publication path:
 *
 *   compaction decision
 *     -> B' selection (the real route)
 *     -> the real request construction
 *     -> the real transport (injected at the provider-handler boundary)
 *     -> the real PCK result validation
 *     -> the REAL publication gate
 *     -> the REAL installation decision
 *
 * The model returns an OTHERWISE ADMISSIBLE proposal that cites a reference
 * the B' binding EXCLUDES. If the canonical gate admits it, the authority
 * bypass is PROVEN.
 */

import type * as LlmsProviders from "@cline/llms";
import type { MessageWithMetadata } from "@cline/shared";
import { describe, expect, it, vi } from "vitest";
import { MessageBuilder } from "../../../session/services/message-builder";
import {
	createCompactionStateAwarePrepareTurn,
	createContextCompactionPrepareTurn,
} from "../compaction";
import { selectPrefixPreservingRoute } from "./prefix-preserving-request";
import { assembleParentRequestAuthority } from "./prefix-preserving-route";
import {
	buildProviderVisibleBindings,
	collectAuthorizedToolEventReferences,
} from "./provider-visible-binding";

const createHandlerMock = vi.fn();

vi.mock("@cline/llms", () => ({
	createHandlerAsync: (config: unknown) => createHandlerMock(config),
}));

const PARENT_SYSTEM_PROMPT = "You are a helpful coding assistant.";
const SYNTHETIC_TOOL_CALL_ID = "tool_call_r4";

/**
 * The canonical history.
 *
 * It contains a reasoning-only assistant message, a tool call with its
 * result, and a user message that the production projection MERGES into the
 * tool-result message (so its canonical id is dropped).
 */
function canonicalHistory(): MessageWithMetadata[] {
	const messages: MessageWithMetadata[] = [
		{
			role: "user",
			id: "msg_task",
			content: "Inspect the deployment configuration and report findings.",
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_reasoning",
			content: [
				{
					type: "thinking",
					thinking: "the deployment lives under /etc/deploy",
					signature: "sig",
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_call",
			content: [
				{
					type: "tool_use",
					id: SYNTHETIC_TOOL_CALL_ID,
					name: "run_commands",
					input: { command: "kc.sh build" },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result",
			content: [
				{
					type: "tool_result",
					tool_use_id: SYNTHETIC_TOOL_CALL_ID,
					name: "run_commands",
					content: [
						{
							query: "kc.sh build",
							result: "build completed",
							success: true,
						},
					],
				},
			],
		} as unknown as MessageWithMetadata,
	];
	// A trailing USER message. The production projection MERGES it into the
	// preceding tool-result message and DROPS its canonical id.
	messages.push({
		role: "user",
		id: "msg_merged_away",
		content: "the decisive evidence is recorded in the deployment manifest",
	} as unknown as MessageWithMetadata);
	for (let index = 0; index < 40; index += 1) {
		messages.push({
			role: "user",
			id: `msg_pad_${index}`,
			content: `padding ${index} ${"x".repeat(400)}`,
		} as unknown as MessageWithMetadata);
		messages.push({
			role: "assistant",
			id: `msg_pad_a_${index}`,
			content: `padding reply ${index} ${"y".repeat(400)}`,
		} as unknown as MessageWithMetadata);
	}
	return messages;
}

/**
 * The proposal the model returns.
 *
 * `IMPLEMENTATION_INSPECTED` is NOT a deterministically establishable atom,
 * so the canonical interpreter bounds it at `model_reported`, and a
 * `model_reported` claim is admissible whenever the evidence does not
 * CONTRADICT it. The proposal is therefore OTHERWISE ADMISSIBLE — the only
 * thing that can reject it is the reference authority.
 */
function proposalFor(reference: string): string {
	return JSON.stringify({
		records: [
			{
				kind: "observation",
				assurance: "model_reported",
				status: "active",
				atom: "IMPLEMENTATION_INSPECTED",
				evidenceRefs: [reference],
			},
		],
	});
}

/**
 * Drive the REAL production seam and report what was INSTALLED.
 */
async function runSeam(
	proposal: string,
): Promise<{ readonly installed: boolean; readonly transcript: string }> {
	return runSeamWithHistory(proposal, canonicalHistory());
}

/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W5.
 *
 * The same REAL production seam, over a caller-supplied canonical history.
 */
async function runSeamWithHistory(
	proposal: string,
	messages: MessageWithMetadata[],
	/**
	 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W5.
	 *
	 * The PARENT PROJECTION the route classifies. When it is ABSENT, the
	 * production projection (`MessageBuilder.buildForApi`) is used.
	 *
	 * It is supplied by the W5 witness because the production projection
	 * SYNTHESISES a tool result for every unanswered tool call, so it can
	 * never carry a genuinely unresolved call. The route's own contract
	 * accepts the prefix as given, so the witness supplies the shape the
	 * route actually classifies.
	 */
	parentProjectionOverride?: readonly { role: string; content: unknown }[],
): Promise<{ readonly installed: boolean; readonly transcript: string }> {
	process.env.CLINEMM_PCK_CLOSED_ENABLED = "1";
	process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED = "1";
	createHandlerMock.mockReset();
	createHandlerMock.mockImplementation(() => ({
		createMessage: vi.fn((systemPrompt: string) => {
			const isCheckpoint =
				systemPrompt === PARENT_SYSTEM_PROMPT ||
				systemPrompt.includes("WORKING-KNOWLEDGE CHECKPOINT");
			return (async function* () {
				yield {
					type: "text",
					id: "x-1",
					text: isCheckpoint ? proposal : "## Goal\ninspect",
				};
				yield { type: "done", id: "x-1", success: true };
			})();
		}),
	}));
	const providerId = "anthropic";
	const modelId = "mock-model";
	const innerModel = {
		id: modelId,
		provider: providerId,
		info: { id: modelId, maxInputTokens: 16_000 },
	} as unknown as Parameters<
		NonNullable<
			Parameters<typeof createCompactionStateAwarePrepareTurn>[0]["compact"]
		>
	>[0]["model"];
	const outerModel = {
		id: modelId,
		provider: providerId,
		info: { id: modelId, maxInputTokens: 128_000 },
	} as unknown as Parameters<
		NonNullable<
			Parameters<typeof createCompactionStateAwarePrepareTurn>[0]["compact"]
		>
	>[0]["model"];
	const parentProjection =
		parentProjectionOverride ??
		(new MessageBuilder().buildForApi(
			messages as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
		) as unknown as readonly { role: string; content: unknown }[]);
	const inner = createContextCompactionPrepareTurn(
		{
			providerId,
			modelId,
			providerConfig: { providerId, modelId } as LlmsProviders.ProviderConfig,
			compaction: {
				enabled: true,
				strategy: "agentic",
				preserveRecentTokens: 1,
			},
			logger: undefined,
		},
		{ mode: "manual" },
	);
	const prepareTurn = createCompactionStateAwarePrepareTurn({
		compact: (context) =>
			inner?.({ ...context, model: innerModel }) ?? Promise.resolve(undefined),
		getState: () => undefined,
		prepareApiMessages: async (msgs) => msgs,
		saveState: () => undefined,
		knowledgeCheckpoint: {
			generate: async ({
				systemPrompt,
				request,
				signal,
				messages: msgs,
				tools,
			}) => {
				const handler = await createHandlerMock({ systemPrompt }).createMessage(
					systemPrompt,
					msgs ?? [{ role: "user", content: request }],
					tools,
				);
				let text = "";
				for await (const chunk of handler) {
					if (chunk.type === "text") {
						text += chunk.text;
					}
				}
				signal.throwIfAborted();
				return {
					text,
					reasoningChars: 0,
					usedTools: false,
					failed: false,
				};
			},
			decisionId: () => "decision-1",
			deadlineMs: () => 5_000,
		},
	});
	const result = await prepareTurn({
		agentId: "agent-1",
		conversationId: "conv-1",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: PARENT_SYSTEM_PROMPT,
		tools: [],
		messages,
		apiMessages: parentProjection as unknown as MessageWithMetadata[],
		model: outerModel,
	});
	const transcript = JSON.stringify(result?.messages ?? []);
	return {
		installed: transcript.includes("Working knowledge checkpoint"),
		transcript,
	};
}

describe("ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) — P0 RED", () => {
	it("P0.1: the B' binding EXCLUDES the merged-away, reasoning-only and out-of-interval references", () => {
		const messages = canonicalHistory();
		const parentProjection = new MessageBuilder().buildForApi(
			messages as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
		);
		const providerMessages = parentProjection as unknown as {
			role: string;
			id?: string;
			content: unknown;
		}[];
		const bindings = buildProviderVisibleBindings({
			canonicalMessages: messages,
			providerMessages,
			authorizedMessageCount: messages.length,
		});
		// The MERGED-AWAY reference: the projection dropped its id.
		const merged = bindings.get("id:msg_merged_away");
		expect(merged?.status).toBe("unresolved");
		expect(merged?.status === "unresolved" ? merged.reason : undefined).toBe(
			"absent",
		);
		// The REASONING-ONLY reference.
		const reasoning = bindings.get("id:msg_reasoning");
		expect(reasoning?.status).toBe("unresolved");
		expect(
			reasoning?.status === "unresolved" ? reasoning.reason : undefined,
		).toBe("private_reasoning");
		// The OUT-OF-INTERVAL reference (a bounded interval over a visible
		// reference). `msg_call` is at canonical index 2, so it falls outside
		// a one-message interval even though it IS visible.
		const bounded = buildProviderVisibleBindings({
			canonicalMessages: messages,
			providerMessages,
			authorizedMessageCount: 1,
		});
		const beyond = bounded.get("id:msg_call");
		expect(beyond?.status).toBe("unresolved");
		expect(beyond?.status === "unresolved" ? beyond.reason : undefined).toBe(
			"out_of_interval",
		);
	});

	it("P1.1: the GREEN — a COMPLETED tool event is COMPLEMENTARY evidence, not an ambiguity", () => {
		const messages = canonicalHistory();
		const parentProjection = new MessageBuilder().buildForApi(
			messages as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
		);
		const bindings = buildProviderVisibleBindings({
			canonicalMessages: messages,
			providerMessages: parentProjection as unknown as {
				role: string;
				id?: string;
				content: unknown;
			}[],
			authorizedMessageCount: messages.length,
		});
		// A NORMAL completed tool event has ONE invocation and ONE result.
		// The two sides are COMPLEMENTARY evidence, so the event RESOLVES.
		const event = bindings.get(SYNTHETIC_TOOL_CALL_ID);
		expect(event?.status).toBe("resolved");
		expect(event?.status === "resolved" ? event.toolEvent : undefined).toBe(
			true,
		);
		// The invocation and the result are recorded SEPARATELY.
		expect(
			event?.status === "resolved" ? event.providerBlockIndex : undefined,
		).toBeDefined();
		expect(
			event?.status === "resolved" ? event.providerResultBlockIndex : undefined,
		).toBeDefined();
		// The decisive engineering evidence IS authorizable.
		expect(collectAuthorizedToolEventReferences(bindings)).toContain(
			SYNTHETIC_TOOL_CALL_ID,
		);
	});

	it("P0.2: the GREEN — the gate REJECTS a proposal citing a reference the B' binding EXCLUDES", async () => {
		// The MERGED-AWAY reference. It is EXCLUDED by the B' binding
		// (`absent`), but it IS in the canonical history, so the canonical
		// gate's membership check admits it.
		const merged = await runSeam(proposalFor("id:msg_merged_away"));
		// ZERO admitted and ZERO installed records.
		expect(merged.installed).toBe(false);
		expect(merged.transcript).not.toContain("implementation inspected");

		// The REASONING-ONLY reference.
		const reasoning = await runSeam(proposalFor("id:msg_reasoning"));
		expect(reasoning.installed).toBe(false);

		// A reference that does not exist at all.
		const unknown = await runSeam(proposalFor("id:does_not_exist"));
		expect(unknown.installed).toBe(false);
	});

	it("P0.3: the GREEN — an authorized reference does NOT launder an unauthorized one", async () => {
		const mixed = await runSeam(
			JSON.stringify({
				records: [
					{
						kind: "observation",
						assurance: "model_reported",
						status: "active",
						atom: "IMPLEMENTATION_INSPECTED",
						evidenceRefs: ["id:msg_task", "id:msg_merged_away"],
					},
				],
			}),
		);
		// The unauthorized reference is not laundered by the authorized one.
		expect(mixed.installed).toBe(false);
	});

	it("P1.2: SOURCE COMPLETENESS — when the decisive evidence is absent, A is selected BEFORE the dispatch", () => {
		// The decisive engineering evidence is a TOOL EVENT. Here the
		// canonical history has NO tool event, but it DOES have a resolved
		// USER-message reference.
		const canonical: MessageWithMetadata[] = [
			{
				role: "user",
				id: "msg_task",
				content: "Inspect the deployment configuration.",
			} as unknown as MessageWithMetadata,
		];
		const parentProjection = new MessageBuilder().buildForApi(
			canonical as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
		);
		const authority = assembleParentRequestAuthority({
			systemPrompt: "You are a helpful coding assistant.",
			providerMessages: parentProjection as unknown as {
				role: string;
				id?: string;
				content: unknown;
			}[],
			tools: [],
			canonicalMessages: canonical,
			authorizedMessageCount: canonical.length,
		});
		expect(authority).toBeDefined();
		// The unrelated user-message reference IS resolved.
		expect(authority?.authorizedReferences.length).toBeGreaterThan(0);
		// But there is NO decisive evidence.
		expect(authority?.authorizedToolEventReferences.length).toBe(0);
		// So the route is A, and the selection happens BEFORE any
		// dispatch: no inference is issued, so no additional inference is
		// spent.
		const route = selectPrefixPreservingRoute({
			featureEnabled: true,
			authority,
		});
		expect(route.selected).toBe("legacy");
		expect(route.selected === "legacy" ? route.reason : undefined).toBe(
			"no_decisive_evidence",
		);
	});

	it("P0.4: the POSITIVE CONTROL — a genuinely supported observation remains publishable", async () => {
		// The tool event IS authorized: its invocation and its result are
		// both provider-visible. A `tool_observed` claim citing it is
		// supported by the existing canonical interpreter.
		const supported = await runSeam(
			JSON.stringify({
				records: [
					{
						kind: "observation",
						assurance: "tool_observed",
						status: "active",
						atom: "OPERATION_INVOKED",
						evidenceRefs: [SYNTHETIC_TOOL_CALL_ID],
					},
				],
			}),
		);
		// The record IS admitted and installed.
		expect(supported.installed).toBe(true);
	});

	it("W5.1: the LEGACY fallback does NOT widen the citation authority of an EXCLUDED reference", async () => {
		// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W5.
		//
		// The NEGATIVE CONTROL for the newly introduced
		// `unresolved_tool_call` fallback.
		//
		// The prefix carries:
		//
		//   - a source reference the B' narrowed authority EXCLUDES (the
		//     merged-away user message, whose canonical id the production
		//     projection DROPPED), and
		//   - a GENUINELY UNRESOLVED tool call, so the closure
		//     classification selects the LEGACY route.
		//
		// The LEGACY route's citation authority is the CANONICAL authority,
		// which is WIDER. The question this witness answers is narrow and
		// decisive: does the fallback cause the EXCLUDED reference to gain
		// publication authority?
		//
		// If it does, the bypass is a P0 and the correction is a bounded
		// fail-closed change. If it does not, the fallback is preserved
		// exactly as it is.
		const history: MessageWithMetadata[] = [
			{
				role: "user",
				id: "msg_task",
				content: "Inspect the deployment configuration and report findings.",
			} as unknown as MessageWithMetadata,
			{
				role: "assistant",
				id: "msg_call",
				content: [
					{
						type: "tool_use",
						id: SYNTHETIC_TOOL_CALL_ID,
						name: "run_commands",
						input: { command: "kc.sh build" },
					},
				],
			} as unknown as MessageWithMetadata,
			{
				role: "user",
				id: "msg_result",
				content: [
					{
						type: "tool_result",
						tool_use_id: SYNTHETIC_TOOL_CALL_ID,
						name: "run_commands",
						content: [
							{
								query: "kc.sh build",
								result: "build completed",
								success: true,
							},
						],
					},
				],
			} as unknown as MessageWithMetadata,
			// The MERGED-AWAY reference. The production projection MERGES
			// it into the tool-result message and DROPS its canonical id,
			// so the B' binding resolves it to `absent`.
			{
				role: "user",
				id: "msg_merged_away",
				content: "the decisive evidence is recorded in the deployment manifest",
			} as unknown as MessageWithMetadata,
			// The GENUINELY UNRESOLVED tool call: it has NO result anywhere.
			{
				role: "assistant",
				id: "msg_call_unresolved",
				content: [
					{
						type: "tool_use",
						id: "tool_call_unresolved",
						name: "run_commands",
						input: { command: "kc.sh deploy" },
					},
				],
			} as unknown as MessageWithMetadata,
		];
		// The UNRESOLVED call is genuinely unresolved in the PREFIX the
		// route classifies. The production projection (`buildForApi`)
		// SYNTHESISES a tool result for every unanswered tool call, so it
		// can never carry a genuinely unresolved call; the witness
		// therefore supplies the prefix the route actually classifies.
		const unresolvedProjection = [
			{
				role: "user",
				content: "Inspect the deployment configuration and report findings.",
			},
			{
				role: "assistant",
				content: [
					{
						type: "tool_use",
						id: SYNTHETIC_TOOL_CALL_ID,
						name: "run_commands",
						input: { command: "kc.sh build" },
					},
				],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						tool_use_id: SYNTHETIC_TOOL_CALL_ID,
						name: "run_commands",
						content: [
							{
								query: "kc.sh build",
								result: "build completed",
								success: true,
							},
						],
					},
					{
						type: "text",
						text: "the decisive evidence is recorded in the deployment manifest",
					},
				],
			},
			// The GENUINELY UNRESOLVED call: it has NO result anywhere.
			{
				role: "assistant",
				content: [
					{
						type: "tool_use",
						id: "tool_call_unresolved",
						name: "run_commands",
						input: { command: "kc.sh deploy" },
					},
				],
			},
		];
		const unresolvedAuthority = assembleParentRequestAuthority({
			systemPrompt: PARENT_SYSTEM_PROMPT,
			providerMessages: unresolvedProjection as unknown as {
				role: string;
				id?: string;
				content: unknown;
			}[],
			tools: [],
			canonicalMessages: history,
			authorizedMessageCount: history.length,
		});
		expect(unresolvedAuthority).toBeDefined();
		// The route IS the LEGACY fallback, for the documented reason.
		const unresolvedRoute = selectPrefixPreservingRoute({
			featureEnabled: true,
			authority: unresolvedAuthority,
		});
		expect(unresolvedRoute.selected).toBe("legacy");
		expect(
			unresolvedRoute.selected === "legacy"
				? unresolvedRoute.reason
				: undefined,
		).toBe("unresolved_tool_call");
		// NO tool result was manufactured for the unresolved call.
		expect(
			JSON.stringify(unresolvedProjection).includes(
				'"tool_use_id":"tool_call_unresolved"',
			),
		).toBe(false);
		// The EXCLUDED reference is NOT in the B' narrowed authority.
		expect(unresolvedAuthority?.authorizedReferences).not.toContain(
			"id:msg_merged_away",
		);

		// NOW the actual selection, generation and publication authority:
		// the model proposes a record that cites ONLY the EXCLUDED
		// reference, and the composition runs over the prefix that selects
		// the LEGACY fallback.
		const bypass = await runSeamWithHistory(
			proposalFor("id:msg_merged_away"),
			history,
			unresolvedProjection,
		);
		// The EXCLUDED reference must NOT gain publication authority merely
		// because the unresolved tool call triggered the fallback.
		expect(bypass.installed).toBe(false);
		expect(bypass.transcript).not.toContain("implementation inspected");
	});
});
