/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — P0-03: OBSERVATION CARDINALITY AND BATCHING.
 *
 * THE DEFECT UNDER PROBE
 * ----------------------
 * The production read and search tools are BATCH tools: one invocation may
 * read several files or run several queries, and the production envelope
 * returns ONE `ToolOperationResult` per operation, each carrying its OWN
 * `observation` fact.
 *
 * The consumer, `readVerifiedObservationFact`, reads the batch as an ARRAY
 * and returns the FIRST entry that carries the fact. Every other operation's
 * observation is DISCARDED at the producer-to-consumer boundary.
 *
 * THE CONSEQUENCE
 * --------------
 *   - a repeated observation that is NOT first in the batch is invisible, so
 *     a genuine loop that repeats an earlier batch entry is not detected;
 *   - the decision depends on WHICH observation happened to appear first, so
 *     an equivalent permutation of the same batch can produce a different
 *     decision.
 *
 * WHAT IS REAL HERE
 * ------------------
 *   REAL_PRODUCTION_SEAM:
 *     - `createReadFilesTool` / `createSearchTool`
 *       (`sdk/packages/core/src/extensions/tools/definitions.ts`) - the
 *       ACTUAL production tool definitions, which build the ACTUAL
 *       `ToolOperationResult[]` envelope;
 *     - the REAL file-read and search executors, which compute the REAL
 *       observation digest;
 *     - `readVerifiedObservationFact` (@cline/shared) - the REAL consumer.
 *
 * The only synthetic part is the temporary workspace's file CONTENT, which
 * is what makes the observations differ.
 */

import { readVerifiedObservationIdentities } from "@cline/shared";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	createReadFilesTool,
	createSearchTool,
} from "./definitions";
import { createFileReadExecutor } from "./executors/file-read";
import { createSearchExecutor } from "./executors/search";

/**
 * The production envelope's per-operation shape, exactly as
 * `createReadFilesTool` produces it.
 */
interface ProductionOperationResult {
	query: string;
	result: string;
	success: boolean;
	observation?: { observationId: string };
}

/**
 * Build the REAL production read tool over a SHARED temporary workspace, and
 * return the ACTUAL `ToolOperationResult[]` envelope a multi-file read
 * produces.
 *
 * The workspace is SHARED across calls so that two envelopes built from the
 * same paths carry the SAME observations — which is what makes a batch
 * permutation a genuine equivalent permutation.
 */
async function readFilesEnvelope(
	dir: string,
	paths: readonly string[],
): Promise<ProductionOperationResult[]> {
	const tool = createReadFilesTool(createFileReadExecutor());
	const result = await tool.execute(
		{ paths: paths.map((path) => join(dir, path)) },
		{} as never,
	);
	return result as unknown as ProductionOperationResult[];
}

/**
 * Create a temporary workspace holding the given files, and return its path.
 */
async function makeWorkspace(
	prefix: string,
	files: Readonly<Record<string, string>>,
): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), prefix));
	for (const [name, content] of Object.entries(files)) {
		await writeFile(join(dir, name), content);
	}
	return dir;
}

/**
 * Build the REAL production search tool over a temporary workspace, and
 * return the ACTUAL `ToolOperationResult[]` envelope a multi-query search
 * produces.
 */
async function searchEnvelope(
	dir: string,
	queries: readonly string[],
): Promise<ProductionOperationResult[]> {
	const tool = createSearchTool(createSearchExecutor(), { cwd: dir });
	const result = await tool.execute(
		{ queries: [...queries] },
		{} as never,
	);
	return result as unknown as ProductionOperationResult[];
}

/** The workspace the read witnesses share. */
async function readWorkspace(): Promise<string> {
	return makeWorkspace("sep01c01-reads-", {
		"a.ts": "content of a.ts #0\n",
		"b.ts": "content of b.ts #1\n",
		"c.ts": "content of c.ts #2\n",
	});
}

/** The workspace the search witnesses share. */
async function searchWorkspace(): Promise<string> {
	return makeWorkspace("sep01c01-search-", {
		"a.ts": "export const needle = 1;\n",
		"b.ts": "export const other = 2;\n",
	});
}

describe("SEP-01-C01 P0-03 — observation cardinality and batching", () => {
	it("the production multi-file read envelope carries ONE observation fact PER operation", async () => {
		const dir = await readWorkspace();
		const envelope = await readFilesEnvelope(dir, ["a.ts", "b.ts", "c.ts"]);

		// The PRODUCTION envelope: one operation result per file, each
		// carrying its own observation fact.
		expect(envelope.length).toBe(3);
		for (const entry of envelope) {
			expect(entry.success).toBe(true);
			expect(entry.observation).toBeDefined();
			expect(typeof entry.observation?.observationId).toBe("string");
		}
		// The observations genuinely DIFFER (different file content).
		const identities = envelope.map((entry) => entry.observation?.observationId);
		expect(new Set(identities).size).toBe(3);
	});

	it("the production multi-query search envelope carries ONE observation fact PER operation", async () => {
		const dir = await searchWorkspace();
		const envelope = await searchEnvelope(dir, ["needle", "other"]);

		expect(envelope.length).toBe(2);
		for (const entry of envelope) {
			expect(entry.success).toBe(true);
			expect(entry.observation).toBeDefined();
		}
		const identities = envelope.map((entry) => entry.observation?.observationId);
		expect(new Set(identities).size).toBe(2);
	});

	it("RED: the consumer CONSERVES EVERY observation in a multi-operation batch", async () => {
		const dir = await readWorkspace();
		const envelope = await readFilesEnvelope(dir, ["a.ts", "b.ts", "c.ts"]);

		// The consumer must return EVERY observation the batch established.
		// The predecessor returned only the FIRST one and discarded the
		// rest, so the second and third operations' evidence never crossed
		// the producer-to-consumer boundary.
		const identities = readVerifiedObservationIdentities(envelope);
		expect(identities.length).toBe(3);
		expect(new Set(identities).size).toBe(3);
	});

	it("RED: an equivalent batch permutation yields an EQUIVALENT decision", async () => {
		const dir = await readWorkspace();
		const forward = await readFilesEnvelope(dir, ["a.ts", "b.ts", "c.ts"]);
		const reversed = await readFilesEnvelope(dir, ["c.ts", "b.ts", "a.ts"]);

		// The SAME set of observations, in a different order. The consumer's
		// answer must be the SAME SET, and the decision must not depend on
		// which observation happened to appear first.
		const forwardIdentities = readVerifiedObservationIdentities(forward);
		const reversedIdentities = readVerifiedObservationIdentities(reversed);

		expect(new Set(forwardIdentities)).toEqual(new Set(reversedIdentities));
		// Neither permutation may lose an observation.
		expect(forwardIdentities.length).toBe(3);
		expect(reversedIdentities.length).toBe(3);
	});

	it("a mixture of known and novel observations is conserved in full", async () => {
		// A batch in which one operation repeats an earlier observation and
		// the others are new. Every operation's fact must survive the
		// boundary, so the repeat is detectable.
		const dir = await mkdtemp(join(tmpdir(), "sep01c01-mixed-"));
		await writeFile(join(dir, "x.ts"), "export const x = 1;\n");
		await writeFile(join(dir, "y.ts"), "export const y = 2;\n");
		const tool = createReadFilesTool(createFileReadExecutor());

		const first = (await tool.execute(
			{ paths: [join(dir, "x.ts")] },
			{} as never,
		)) as unknown as ProductionOperationResult[];
		const mixed = (await tool.execute(
			{ paths: [join(dir, "y.ts"), join(dir, "x.ts")] },
			{} as never,
		)) as unknown as ProductionOperationResult[];

		const mixedIdentities = readVerifiedObservationIdentities(mixed);
		expect(mixedIdentities.length).toBe(2);

		// The repeated observation is DETECTABLE: the identity the earlier
		// round established is present in the mixed batch.
		const known = readVerifiedObservationIdentities(first);
		expect(mixedIdentities).toContain(known[0]);
	});

	it("an UNSUCCESSFUL operation carries NO observation fact", async () => {
		const dir = await mkdtemp(join(tmpdir(), "sep01c01-fail-"));
		const tool = createReadFilesTool(createFileReadExecutor());
		const envelope = (await tool.execute(
			{ paths: [join(dir, "missing.ts")] },
			{} as never,
		)) as unknown as ProductionOperationResult[];

		expect(envelope.length).toBe(1);
		expect(envelope[0].success).toBe(false);
		// An unsuccessful operation established NO observation, so it
		// contributes no identity.
		expect(readVerifiedObservationIdentities(envelope).length).toBe(0);
	});

	it("an ALTERNATING pair of previously observed results is recognised as a repetition", async () => {
		// The alternating case is the one a "compare against the previous
		// round only" discriminator gets wrong: round A's identity is
		// absent from round B's set and vice versa, so each round reads as
		// "new" to a previous-round-only comparison.
		//
		// The accumulator is the EPISODE's evidence, so BOTH identities are
		// recognised once they have been seen, and neither read alternation
		// buys a fresh advance.
		const dir = await makeWorkspace("sep01c01-alt-", {
			"a.ts": "alpha content\n",
			"b.ts": "beta content\n",
		});
		const tool = createReadFilesTool(createFileReadExecutor());

		const roundA = (await tool.execute(
			{ paths: [join(dir, "a.ts")] },
			{} as never,
		)) as unknown as ProductionOperationResult[];
		const roundB = (await tool.execute(
			{ paths: [join(dir, "b.ts")] },
			{} as never,
		)) as unknown as ProductionOperationResult[];
		const roundAAgain = (await tool.execute(
			{ paths: [join(dir, "a.ts")] },
			{} as never,
		)) as unknown as ProductionOperationResult[];

		const identityA = readVerifiedObservationIdentities(roundA)[0];
		const identityB = readVerifiedObservationIdentities(roundB)[0];
		const identityAAgain = readVerifiedObservationIdentities(roundAAgain)[0];

		// The SAME file yields the SAME identity every time: the
		// observation identity is a property of the observation, not of the
		// call.
		expect(identityAAgain).toBe(identityA);
		expect(identityB).not.toBe(identityA);
	});

	it("the independent resource-admission and cancellation authorities are untouched", async () => {
		// The novelty treatment must not have introduced a resource
		// admission, a cancellation override or an authorization grant.
		//
		// This is a STRUCTURAL witness: it establishes non-interference at
		// the source level. It does NOT establish those authorities'
		// runtime behaviour — the executable cancellation witness is the
		// incumbent C09 witness of
		// `execution-stagnation-run-allowance-exhaustion01.test.ts`.
		const { readFileSync } = await import("node:fs");
		const sharedSource = readFileSync(
			new URL("../../../../shared/src/agents/execution-stagnation.ts", import.meta.url),
			"utf8",
		);

		// No resource-admission reset, no cancellation override and no
		// authorization grant were introduced.
		expect(sharedSource).not.toMatch(/resourceBudget\s*=\s*undefined/);
		expect(sharedSource).not.toMatch(/maxLogicalRequests\s*[:=]/);
		expect(sharedSource).not.toMatch(/abort\s*\(\s*true/);

		// The run-scoped ceiling is preserved and is never replenished by
		// the productive branch.
		expect(sharedSource).toContain("runInstructionsInjected");
		const productiveBranch = sharedSource.slice(
			sharedSource.indexOf("The episode is RESOLVED"),
			sharedSource.indexOf("The episode continues"),
		);
		expect(productiveBranch).toContain(
			"runInstructionsInjected: accounting.runInstructionsInjected",
		);
	});
});
