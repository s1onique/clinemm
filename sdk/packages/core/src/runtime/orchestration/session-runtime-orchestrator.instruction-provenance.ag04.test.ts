/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04) — the PRODUCTION-SEAM witness for
 * instruction-provenance snapshot ATOMICITY.
 *
 * THE QUESTION
 * ------------
 * The composition seam renders a rule's content AND records the provenance of
 * the documents that content came from. Are those two facts observed from the
 * SAME instruction revision? If they are not, a rendered revision A can be
 * attributed to revision B — the composition identity then describes a
 * composition that was never sent to the model.
 *
 * WHAT IS ESTABLISHED HERE
 * -------------------------
 * This witness drives the REAL `SessionRuntime` composition path
 * (`SessionRuntime.composeSystemPrompt`), through the REAL contribution
 * registry, with a rule whose producer resolves its content and its documents
 * from a CONTROLLABLE snapshot. The snapshot is flipped between the two
 * observations, so a non-atomic producer is caught in the act.
 *
 * It observes the ACTUAL rendered system prompt and the ACTUAL provenance
 * that the production seam produced. The provenance object is never
 * constructed by the test: it is read back from the production seam.
 *
 *   AG04-P1  Rendered revision A is NEVER attributed to revision B.
 *   AG04-P2  An empty document inventory cannot mint a complete identity.
 *   AG04-P3  The rendered prompt content, ordering and precedence are
 *            conserved by the atomic producer.
 *   AG04-P4  A legacy/unobservable contribution keeps the incumbent rendered
 *            content and reports PARTIAL provenance, not a false identity.
 */

import {
	type AgentRuntimeConfig,
} from "@cline/agents";
import {
	type AgentConfig,
	type AgentExtension,
	type InstructionCompositionProvenance,
	type InstructionDocumentProvenance,
	sha256Hex,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { SessionRuntime } from "./session-runtime-orchestrator";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeAgentConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
	return {
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "Base prompt.",
		tools: [],
		...overrides,
	};
}

/**
 * A watcher-like snapshot holder whose CURRENT revision the test controls.
 *
 * The producer reads `current` ONCE per observation. A non-atomic producer
 * that performs TWO separate reads observes the flip between them.
 */
class ControllableSnapshot {
	current: { name: string; instructions: string; filePath: string };

	/** How many times the snapshot was read. */
	reads = 0;

	constructor(revision: { name: string; instructions: string; filePath: string }) {
		this.current = revision;
	}

	read(): { name: string; instructions: string; filePath: string } {
		this.reads += 1;
		return this.current;
	}
}

/** The document provenance of one rule, derived from the consumed body. */
function documentFor(
	filePath: string,
	name: string,
	instructions: string,
): InstructionDocumentProvenance {
	return {
		sourceId: filePath,
		scope: "workspace",
		contentSha256: sha256Hex(instructions),
		name,
	};
}

/**
 * Drive the REAL composition seam and read back what it produced.
 *
 * The provenance is read back from the production seam: the test never
 * constructs the final provenance object itself.
 */
async function composeThroughProductionSeam(
	extensions: readonly AgentExtension[],
): Promise<{
	systemPrompt: string;
	provenance: InstructionCompositionProvenance | undefined;
}> {
	const configs: AgentRuntimeConfig[] = [];
	const session = new SessionRuntime(
		makeAgentConfig({ extensions: [...extensions] }),
		{
			createAgentRuntimeImpl: (config) => {
				configs.push(config);
				return {
					async run() {
						return {
							agentId: "agent_fake",
							runId: "run_fake",
							status: "completed",
							iterations: 1,
							outputText: "ok",
							messages: [],
							usage: {
								inputTokens: 0,
								outputTokens: 0,
								cacheReadTokens: 0,
								cacheWriteTokens: 0,
								totalCost: 0,
							},
						};
					},
					async continue() {
						return undefined as never;
					},
					abort() {},
					subscribe() {
						return () => {};
					},
					snapshot() {
						return undefined;
					},
				} as never;
			},
		},
	);

	await session.run("go");
	await session.shutdown("test");

	const config = configs[0];
	return {
		systemPrompt: config?.systemPrompt ?? "",
		provenance: (
			config as
				| { instructionProvenance?: InstructionCompositionProvenance }
				| undefined
		)?.instructionProvenance,
	};
}

// ---------------------------------------------------------------------------
// Witnesses
// ---------------------------------------------------------------------------

describe("AG-04 instruction-provenance snapshot atomicity", () => {
	it("AG04-P1: rendered revision A is NEVER attributed to revision B", async () => {
		const snapshot = new ControllableSnapshot({
			name: "Root",
			instructions: "Rule body revision A.",
			filePath: "AGENTS.md",
		});

		// The FLIP happens between the two observations, so a producer that
		// reads the snapshot twice observes revision A for the content and
		// revision B for the provenance.
		const flipOnSecondRead = (): void => {
			if (snapshot.reads === 1) {
				snapshot.current = {
					name: "Root",
					instructions: "Rule body revision B.",
					filePath: "AGENTS.md",
				};
			}
		};

		const extension: AgentExtension = {
			name: "atomic-rule-ext",
			manifest: { capabilities: ["rules"] },
			setup: (api) => {
				api.registerRule({
					id: "atomic-rule-ext:rules",
					// The ATOMIC producer: ONE observation yields BOTH the
					// rendered content and the document provenance.
					contribution: async () => {
						const observed = snapshot.read();
						flipOnSecondRead();
						return {
							content: `## ${observed.name}\n${observed.instructions}`,
							documents: [
								documentFor(
									observed.filePath,
									observed.name,
									observed.instructions,
								),
							],
							complete: true,
						};
					},
				});
			},
		};

		const { systemPrompt, provenance } = await composeThroughProductionSeam([
			extension,
		]);

		// The RENDERED content is revision A.
		expect(systemPrompt).toContain("Rule body revision A.");
		expect(systemPrompt).not.toContain("Rule body revision B.");

		// The provenance must describe revision A as well. If the producer
		// observed the provenance from revision B, the identity would name a
		// composition that was never rendered.
		const documents = provenance?.documents ?? [];
		expect(documents).toHaveLength(1);
		expect(documents[0]?.contentSha256).toBe(
			sha256Hex("Rule body revision A."),
		);
	});

	it("AG04-P2: an EMPTY document inventory cannot mint a complete identity", async () => {
		const extension: AgentExtension = {
			name: "empty-documents-ext",
			manifest: { capabilities: ["rules"] },
			setup: (api) => {
				api.registerRule({
					id: "empty-documents-ext:rules",
					contribution: async () => ({
						content: "Rendered body with no observable documents.",
						documents: [],
						complete: true,
					}),
				});
			},
		};

		const { systemPrompt, provenance } = await composeThroughProductionSeam([
			extension,
		]);

		// The rendered content survives: an unobservable provenance never
		// removes the contribution from the prompt.
		expect(systemPrompt).toContain("Rendered body with no observable documents.");

		// But NO complete identity is minted over an empty inventory.
		expect(provenance?.availability).not.toBe("complete");
		expect(provenance?.compositionSha256).toBeUndefined();
	});

	it("AG04-P3: the rendered prompt content, ordering and precedence are conserved", async () => {
		const extension: AgentExtension = {
			name: "ordering-ext",
			manifest: { capabilities: ["rules"] },
			setup: (api) => {
				api.registerRule({
					id: "ordering-ext:first",
					contribution: async () => ({
						content: "FIRST RULE BODY.",
						documents: [documentFor("first.md", "First", "FIRST RULE BODY.")],
						complete: true,
					}),
				});
				api.registerRule({
					id: "ordering-ext:second",
					contribution: async () => ({
						content: "SECOND RULE BODY.",
						documents: [
							documentFor("second.md", "Second", "SECOND RULE BODY."),
						],
						complete: true,
					}),
				});
			},
		};

		const { systemPrompt, provenance } = await composeThroughProductionSeam([
			extension,
		]);

		// The base prompt precedes the rules, and the rules keep their
		// registration order.
		expect(systemPrompt).toBe(
			"Base prompt.\n\nFIRST RULE BODY.\n\nSECOND RULE BODY.",
		);
		expect(provenance?.documents.map((d) => d.sourceId)).toEqual([
			"first.md",
			"second.md",
		]);
	});

	it("AG04-P4: a legacy contribution keeps its rendered content and reports a NON-complete provenance", async () => {
		const extension: AgentExtension = {
			name: "legacy-ext",
			manifest: { capabilities: ["rules"] },
			setup: (api) => {
				api.registerRule({
					id: "legacy-ext:rules",
					// A legacy rule has NO document resolver at all.
					content: "LEGACY RULE BODY.",
				});
			},
		};

		const { systemPrompt, provenance } = await composeThroughProductionSeam([
			extension,
		]);

		// The incumbent rendered content is preserved: an unobservable
		// provenance never removes the contribution from the prompt.
		expect(systemPrompt).toContain("LEGACY RULE BODY.");

		// The contributing documents are UNKNOWN, so the observation is not
		// complete and NO composition identity is minted. The availability is
		// either `partial` (some documents observed) or `unavailable` (none
		// observed) — never `complete`.
		expect(provenance?.availability).not.toBe("complete");
		expect(provenance?.compositionSha256).toBeUndefined();
	});

	it("AG04-P5: a legacy SEPARATE-observation producer mints NO identity", async () => {
		// A rule that resolves its content and its documents through TWO
		// separate observations cannot establish snapshot atomicity. The
		// rendered content is preserved, but no composition identity is
		// minted over a possibly-mismatched inventory.
		const snapshot = new ControllableSnapshot({
			name: "Root",
			instructions: "Rule body revision A.",
			filePath: "AGENTS.md",
		});
		const flipOnSecondRead = (): void => {
			if (snapshot.reads === 1) {
				snapshot.current = {
					name: "Root",
					instructions: "Rule body revision B.",
					filePath: "AGENTS.md",
				};
			}
		};

		const extension: AgentExtension = {
			name: "legacy-separate-ext",
			manifest: { capabilities: ["rules"] },
			setup: (api) => {
				api.registerRule({
					id: "legacy-separate-ext:rules",
					content: () => {
						const observed = snapshot.read();
						flipOnSecondRead();
						return `## ${observed.name}\n${observed.instructions}`;
					},
					documents: () => {
						const observed = snapshot.read();
						return [
							documentFor(
								observed.filePath,
								observed.name,
								observed.instructions,
							),
						];
					},
				});
			},
		};

		const { systemPrompt, provenance } = await composeThroughProductionSeam([
			extension,
		]);

		// The incumbent rendered content is preserved.
		expect(systemPrompt).toContain("Rule body revision A.");
		// But the provenance does NOT claim to describe it.
		expect(provenance?.availability).toBe("partial");
		expect(provenance?.compositionSha256).toBeUndefined();
	});
});
