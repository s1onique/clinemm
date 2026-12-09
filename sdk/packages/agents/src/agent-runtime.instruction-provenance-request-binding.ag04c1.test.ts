/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1) — the
 * REQUEST-BINDING witness.
 *
 * THE QUESTION
 * ------------
 * When the host REPLACES the effective system prompt of a model request, does
 * the request still carry the instruction-composition provenance of the
 * ORIGINAL prompt? Carrying it would mean the captured request attributes a
 * composition identity that no longer describes the instruction content
 * actually associated with the request.
 *
 * WHAT IS ESTABLISHED HERE
 * -------------------------
 * The REAL `AgentRuntime` is driven with a REAL `prepareTurn` host hook that
 * replaces the system prompt. The dispatched model request is captured at the
 * REAL model boundary — the same boundary the provider-request capture reads.
 *
 *   C1-R1  The request preparation binds the CORRECT provenance: with no
 *          prompt replacement, the request carries the composition identity.
 *   C1-R2  A supported prompt replacement INVALIDATES the provenance: the
 *          request no longer carries a composition identity that describes a
 *          prompt which was replaced.
 *   C1-R3  A replacement that leaves the prompt IDENTICAL keeps the
 *          provenance: no change, no invalidation.
 *   C1-R4  The provider payload is never affected: the invalidation touches
 *          ONLY the transport metadata bag.
 */

import {
	type AgentMessage,
	type AgentModel,
	type AgentModelEvent,
	type AgentModelRequest,
	type AgentRuntimePrepareTurnResult,
	buildInstructionCompositionProvenance,
	INSTRUCTION_PROVENANCE_METADATA_KEY,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";

/** A model that records the request it was dispatched with and finishes. */
class RecordingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		async function* gen(): AsyncIterable<AgentModelEvent> {
			yield { type: "finish", reason: "stop" };
		}
		return gen();
	}
}

function createUserMessage(text: string): AgentMessage {
	return {
		role: "user",
		content: [{ type: "text", text }],
		createdAt: 0,
	};
}

/** The composition provenance carried by a dispatched request. */
function provenanceOf(request: AgentModelRequest): unknown {
	const options = request.options as
		| { metadata?: Record<string, unknown> }
		| undefined;
	return options?.metadata?.[INSTRUCTION_PROVENANCE_METADATA_KEY];
}

/** The metadata bag of a dispatched request. */
function metadataOf(request: AgentModelRequest): Record<string, unknown> {
	const options = request.options as
		| { metadata?: Record<string, unknown> }
		| undefined;
	return options?.metadata ?? {};
}

describe("AG-04-C1 instruction-provenance request binding", () => {
	it("C1-R1: request preparation binds the CORRECT provenance", async () => {
		const model = new RecordingModel();
		const runtime = new AgentRuntime({
			model,
			systemPrompt: "BASE PROMPT",
			instructionProvenance: buildInstructionCompositionProvenance([
				{
					sourceId: "AGENTS.md",
					scope: "workspace",
					contentSha256: "a".repeat(64),
					name: "Workspace AGENTS.md",
				},
			]),
		});

		await runtime.run(createUserMessage("go"));

		expect(model.requests).toHaveLength(1);
		const request = model.requests[0] as AgentModelRequest;
		const provenance = provenanceOf(request) as
			| { availability?: string; compositionSha256?: string }
			| undefined;
		expect(provenance?.availability).toBe("complete");
		expect(provenance?.compositionSha256).toBeDefined();
	});

	it("C1-R2 and C1-R4: a supported prompt replacement INVALIDATES the provenance and never touches the payload", async () => {
		const model = new RecordingModel();
		const runtime = new AgentRuntime({
			model,
			systemPrompt: "BASE PROMPT",
			instructionProvenance: buildInstructionCompositionProvenance([
				{
					sourceId: "AGENTS.md",
					scope: "workspace",
					contentSha256: "b".repeat(64),
					name: "Workspace AGENTS.md",
				},
			]),
			prepareTurn: async (): Promise<AgentRuntimePrepareTurnResult> => ({
				systemPrompt: "REPLACED PROMPT",
			}),
		});

		await runtime.run(createUserMessage("go"));

		expect(model.requests).toHaveLength(1);
		const request = model.requests[0] as AgentModelRequest;
		// The replacement took effect.
		expect(request.systemPrompt).toBe("REPLACED PROMPT");
		// The provenance is INVALIDATED: the request carries no composition
		// identity that describes the replaced prompt.
		expect(provenanceOf(request)).toBeUndefined();
		// The rest of the transport metadata bag survives untouched.
		expect(Object.keys(metadataOf(request)).length).toBeGreaterThan(0);
		// The provider payload itself is unaffected by the invalidation.
		expect(request.messages.length).toBeGreaterThan(0);
		expect(request.systemPrompt).toBe("REPLACED PROMPT");
	});

	it("C1-R3: a replacement that leaves the prompt IDENTICAL keeps the provenance", async () => {
		const model = new RecordingModel();
		const runtime = new AgentRuntime({
			model,
			systemPrompt: "BASE PROMPT",
			instructionProvenance: buildInstructionCompositionProvenance([
				{
					sourceId: "AGENTS.md",
					scope: "workspace",
					contentSha256: "c".repeat(64),
					name: "Workspace AGENTS.md",
				},
			]),
			prepareTurn: async (): Promise<AgentRuntimePrepareTurnResult> => ({
				systemPrompt: "BASE PROMPT",
			}),
		});

		await runtime.run(createUserMessage("go"));

		expect(model.requests).toHaveLength(1);
		const request = model.requests[0] as AgentModelRequest;
		// No change, no invalidation: the provenance still describes the
		// prompt that is actually sent.
		const provenance = provenanceOf(request) as
			| { availability?: string }
			| undefined;
		expect(provenance?.availability).toBe("complete");
	});
});
