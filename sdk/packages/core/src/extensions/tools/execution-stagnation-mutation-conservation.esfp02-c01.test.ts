/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1).
 *
 * THE WORKSPACE-MUTATION CONSERVATION WITNESS.
 *
 * WHAT THIS SUITE CORRECTS
 * ------------------------
 * The delivered mutation fact conflated CONTENT EQUALITY with WORKSPACE-STATE
 * EQUALITY. A workspace mutation advances the workspace when the destination's
 * EXISTENCE or PATH changed, even when the bytes did not. Three successful
 * operations were therefore misclassified as non-advancing:
 *
 *   1. Creation of an EMPTY file.
 *   2. Deletion of an EMPTY file.
 *   3. A content-preserving file rename/move.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   REAL_PRODUCTION_SEAM:
 *     - `createEditorExecutor` (@cline/core) — the REAL editor executor;
 *     - `createApplyPatchExecutor` (@cline/core) — the REAL apply_patch
 *       executor;
 *     - `createEditorTool` / `createApplyPatchTool` (@cline/core) — the REAL
 *       tool ENVELOPES that own the result and install the fact reporter;
 *     - `createHostExecutionProgressClassifier` (@cline/core) — the exact
 *       module the VS Code session factory installs at `classifyToolCall`.
 *
 *   REAL_FILESYSTEM: the witnesses execute against a DISPOSABLE workspace
 *   directory on disk. A file that the test asserts exists really exists; a
 *   file it asserts deleted really is deleted. No `Map`-backed handler
 *   substitutes for the filesystem here.
 *
 * The ONLY synthetic element is the classifier's own `result` argument, which
 * is the PRODUCTION envelope the tool returns.
 */

import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AgentToolContext } from "@cline/shared";
import { stripControlPlaneMutationFact } from "@cline/agents";
import { createHostExecutionProgressClassifier } from "./execution-progress-classifier";
import {
	createApplyPatchTool,
	createEditorTool,
} from "./definitions";
import {
	createApplyPatchExecutor,
	createEditorExecutor,
} from "./executors";

/** The workspace root of the disposable directory the witnesses mutate. */
let workspace = "";

/** Create the disposable workspace. */
beforeEach(async () => {
	workspace = await mkdtemp(join(tmpdir(), "esfp02-c01-"));
});

/** Remove the disposable workspace. */
afterEach(async () => {
	if (workspace !== "") {
		await rm(workspace, { recursive: true, force: true });
		workspace = "";
	}
});

/**
 * The PRODUCTION tool context.
 *
 * The context carries the mutation-fact reporter channel that the production
 * tool envelope installs, so the executor's report reaches the envelope.
 */
function productionContext(): AgentToolContext {
	return { agentId: "esfp02-c01-witness", iteration: 1 };
}

/**
 * The PRODUCTION classifier, read through the PRODUCTION envelope the tool
 * returned.
 *
 * The classifier's third argument is the tool's own result envelope. Reading
 * the verdict back from the production classifier is what makes this a
 * production-path witness rather than a unit test of a helper.
 */
function classify(
	toolName: string,
	result: unknown,
): string | undefined {
	return createHostExecutionProgressClassifier()(
		toolName,
		{},
		{ output: result },
	);
}

// ---------------------------------------------------------------------------
// P0-1 — THE WORKSPACE-STATE CONSERVATION WITNESSES
// ---------------------------------------------------------------------------

describe("ESFP-02 C1 — workspace mutation conservation", () => {
	it("W1: creating an EMPTY file advances the workspace", async () => {
		const tool = createEditorTool(createEditorExecutor(), { cwd: workspace });
		const result = await tool.execute(
			{ path: "empty.ts", new_text: "" },
			productionContext(),
		);

		// The file REALLY exists on disk.
		const entries = await readdir(workspace);
		expect(entries).toContain("empty.ts");
		expect(await readFile(join(workspace, "empty.ts"), "utf8")).toBe("");

		// A creation is a workspace change even though the bytes are empty.
		expect(classify("editor", result)).toBe("edited");
	});

	it("W2: deleting an EMPTY file advances the workspace", async () => {
		const emptyPath = join(workspace, "doomed.ts");
		await writeFile(emptyPath, "", "utf8");

		const tool = createApplyPatchTool(createApplyPatchExecutor(), {
			cwd: workspace,
		});
		const result = await tool.execute(
			{
				input:
					"*** Begin Patch\n*** Delete File: doomed.ts\n*** End Patch",
			},
			productionContext(),
		);

		// The file REALLY is gone from disk.
		expect(await readdir(workspace)).not.toContain("doomed.ts");

		// A deletion is a workspace change even though the bytes were empty.
		expect(classify("apply_patch", result)).toBe("edited");
	});

	it("W3: a content-preserving RENAME advances the workspace", async () => {
		await writeFile(join(workspace, "old.ts"), "export const a = 1;\n", "utf8");

		const tool = createApplyPatchTool(createApplyPatchExecutor(), {
			cwd: workspace,
		});
		const result = await tool.execute(
			{
				input: [
					"*** Begin Patch",
					"*** Update File: old.ts",
					"*** Move to: new.ts",
					"@@",
					" export const a = 1;",
					"*** End Patch",
				].join("\n"),
			},
			productionContext(),
		);

		// The rename REALLY happened: the old path is gone, the new path holds
		// IDENTICAL content.
		const entries = await readdir(workspace);
		expect(entries).not.toContain("old.ts");
		expect(entries).toContain("new.ts");
		expect(await readFile(join(workspace, "new.ts"), "utf8")).toBe(
			"export const a = 1;\n",
		);

		// The PATH transitioned even though the content did not.
		expect(classify("apply_patch", result)).toBe("edited");
	});

	// -----------------------------------------------------------------------
	// THE COMPOSITION WITNESS
	// -----------------------------------------------------------------------

	it("W5: EXECUTOR -> ENVELOPE -> CLASSIFIER composition, end to end", async () => {
		// THE ACTUAL COMPOSITION, NOT THREE SEPARATE UNIT FACTS.
		//
		// The three layers are exercised TOGETHER, in the order the
		// production chain runs them:
		//
		//   1. the REAL EXECUTOR performs the write and reports the fact
		//      on the additive reporter channel;
		//   2. the REAL ENVELOPE (createEditorTool / createApplyPatchTool)
		//      installs the reporter, captures the fact and attaches it to
		//      the result envelope;
		//   3. the REAL CLASSIFIER reads the fact back out of that envelope
		//      and produces the production verdict.
		//
		// The witness asserts the COMPOSITION, not the layers in isolation:
		// a fact that any single layer failed to carry would break the
		// chain and the verdict would not be `edited`.
		const tool = createEditorTool(createEditorExecutor(), { cwd: workspace });
		const result = await tool.execute(
			{ path: "composed.ts", new_text: "export const composed = 1;\n" },
			productionContext(),
		);

		// LAYER 2: the envelope really carries the fact. Without this the
		// classifier could not reach its verdict at all.
		const envelope = result as { mutation?: unknown };
		expect(envelope.mutation).toBeDefined();

		// LAYER 3: the classifier reads it back and produces the verdict.
		expect(classify("editor", result)).toBe("edited");

		// And the write really happened on disk, so the verdict is about a
		// REAL workspace change.
		expect(await readFile(join(workspace, "composed.ts"), "utf8")).toBe(
			"export const composed = 1;\n",
		);
	});

	it("W6: the fact is CONTROL-PLANE ONLY -- the model-facing projection removes it, and the classifier still reads it", async () => {
		// THE MODEL-FACING SEPARATION.
		//
		// The fact exists so the host's progress classifier can classify a
		// workspace write. It is NOT model-facing content: the predecessor
		// attached it to the same envelope the runtime serializes into the
		// provider-visible tool result, so it leaked into the provider
		// request.
		//
		// ESFP-02-C01 -- THIS WITNESS IS CORRECTED.
		//
		// The predecessor asserted only the ENVELOPE SHAPE (`Object.keys`
		// equals a fixed list). That assertion did NOT observe the
		// model-facing projection at all: it never applied the runtime's
		// strip, so it could not distinguish "the fact is removed at the
		// model-facing boundary" from "the fact happens to be absent from
		// the envelope". It therefore passed while the committed runtime
		// applied the strip to EVERY tool result.
		//
		// The corrected witness observes the REAL model-facing projection:
		// it applies the runtime's OWN boundary function to the PRODUCTION
		// envelope the production tool returned, and asserts that the fact
		// is GONE from the model-facing value while the model-facing
		// content survives EXACTLY.
		//
		// The runtime-side observation — that this projection is applied at
		// the real request-assembly boundary, and that an unrelated
		// producer's own `mutation` field is conserved — is witnessed by
		// `sdk/packages/agents/src/agent-runtime.control-plane-mutation-fact-projection.esfp02-c01.test.ts`,
		// which drives the REAL `AgentRuntime` and reads the request the
		// runtime actually assembled.
		const tool = createEditorTool(createEditorExecutor(), { cwd: workspace });
		const result = (await tool.execute(
			{ path: "model-facing.ts", new_text: "export const m = 1;\n" },
			productionContext(),
		)) as unknown as Record<string, unknown>;

		// The fact IS on the control-plane envelope...
		expect(result.mutation).toBeDefined();
		// ...and the model-facing content is the `result` field alone.
		expect(result.result).toBe(
			`File created successfully at: ${join(workspace, "model-facing.ts")}`,
		);

		// THE REAL PROJECTION, applied to the PRODUCTION envelope.
		const modelFacing = stripControlPlaneMutationFact(result, "editor") as
			| Record<string, unknown>
			| undefined;

		// THE FACT IS GONE from the model-facing value.
		expect(modelFacing).toBeDefined();
		expect(modelFacing?.mutation).toBeUndefined();
		expect("mutation" in (modelFacing ?? {})).toBe(false);

		// And EVERYTHING ELSE survives EXACTLY: the model-facing content
		// the provider request carries is the envelope minus the fact.
		// The assertion is made against the PRODUCTION envelope's own
		// fields, so the witness does not restate a hand-copied shape.
		expect(modelFacing).toEqual({
			query: result.query,
			result: result.result,
			success: true,
		});
		// The ONLY difference between the control-plane envelope and the
		// model-facing value is the removed fact.
		expect(Object.keys(modelFacing ?? {}).sort()).toEqual(
			Object.keys(result)
				.filter((key) => key !== "mutation")
				.sort(),
		);

		// AND THE CLASSIFIER'S AUTHORITY IS UNCHANGED: it still reads the
		// fact from the UNSTRIPPED envelope, so the workspace-advancing
		// write is still classified `edited`.
		expect(classify("editor", result)).toBe("edited");
	});

	it("W4: a no-op edit that changes NOTHING is still NOT progress", async () => {
		await writeFile(join(workspace, "same.ts"), "const x = 1;\n", "utf8");

		const tool = createEditorTool(createEditorExecutor(), { cwd: workspace });
		const result = await tool.execute(
			{
				path: "same.ts",
				old_text: "const x = 1;\n",
				new_text: "const x = 1;\n",
			},
			productionContext(),
		);

		// The no-op edit rejection is PRESERVED: the workspace did not move.
		expect(classify("editor", result)).toBe("inspected");
	});
});
