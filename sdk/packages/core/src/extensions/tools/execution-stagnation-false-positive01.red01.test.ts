/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — CORRECTION-01 / W1.
 *
 * THE PRODUCTION BATCH CLASSIFICATION, AT THE REAL HOST CLASSIFIER.
 *
 * WHAT THE PREDECESSOR ESTABLISHED
 * --------------------------------
 * The production `run_commands` result is a BATCH (`ToolOperationResult[]`,
 * one entry per command). Reading the envelope's polarity as a single
 * aggregate let ONE failed command turn a batch that ALSO contained a
 * successful command into a TOTAL failure, so a round in which a command
 * genuinely ran and produced its result was charged to the stagnation streak
 * as if nothing had run.
 *
 * THE DEFECT THIS FILE CORRECTS
 * -----------------------------
 * That repair was witnessed with an INVALID POSITIVE FIXTURE. The "successful
 * execution" of the incident-shaped batch was `node --version` — a VERSION
 * QUERY. A version query reports which toolchain is installed: it builds
 * nothing, tests nothing and produces no deliverable. It is INSPECTION, so
 * eleven repetitions of [failed test + version query] are NOT progress, and
 * asserting them as `executed` is stagnation EVASION — the containment
 * authority could never fire on a trajectory that only inspected.
 *
 * WHAT THIS FILE PROVES (through the REAL production hook)
 * -------------------------------------------------------
 *   W1-C1  failed test + an INDEPENDENTLY SUCCESSFUL PRODUCTIVE execution
 *          → `executed` (a separately established execution is conserved);
 *   W1-C2  failed test + a SUCCESSFUL VERSION QUERY → `inspected`
 *          (non-progress: the containment invariant);
 *   W1-C3  failed test + a SUCCESSFUL EXECUTABLE-LOCATION QUERY, including
 *          COMPOUND commands with a directory change → `inspected`;
 *   W1-C4  a batch in which EVERY command failed → `failed`;
 *   W1-C5  a READ-ONLY discovery that succeeded → `inspected`;
 *   W1-C6  a MIXED batch (an explicit failure next to an entry with NO
 *          outcome) → `failed`, and an EMPTY batch carries no evidence at
 *          all: absence of failure is never promoted into positive
 *          execution evidence.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: `createHostExecutionProgressClassifier` — the
 *     module `apps/vscode/src/sdk/cline-session-factory.ts` installs at
 *     `classifyToolCall`.
 *   SYNTHETIC: the batch envelopes, which are the PRODUCTION
 *     `ToolOperationResult[]` shape. The command strings are CLASSIFICATION
 *     INPUTS ONLY and are NEVER executed by this file.
 */

import type { ExecutionRoundProductivity } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { createHostExecutionProgressClassifier } from "./execution-progress-classifier";

/** The verdict a `run_commands` call receives through the real hook. */
type Verdict = ExecutionRoundProductivity | undefined;

/**
 * The PRODUCTION `run_commands` batch envelope.
 *
 * `ToolOperationResult` is `{query, result, error?, success, duration?}`, and
 * the production tool returns ONE entry per command. `success` is optional
 * HERE only so that an entry whose outcome was never reported can be
 * expressed: the production contract sets it, and the MISSING case is one of
 * the shapes this file must not promote into progress.
 */
interface BatchEntry {
	query: string;
	result: unknown;
	error?: string;
	success?: boolean;
}

/**
 * THE VALID POSITIVE FIXTURE: a failed test invocation NEXT TO a command that
 * genuinely executed and produced its result.
 *
 * `bun run build` builds the deliverable. It is a real EXECUTION — not a
 * version query, not an executable-location query, not a read.
 */
const PRODUCTIVE_EXECUTION_BATCH: readonly BatchEntry[] = [
	{
		// The TEST invocation whose executable cannot be resolved.
		query: "cd /repo && bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
	{
		// The INDEPENDENTLY SUCCESSFUL productive execution.
		query: "cd /repo && bun run build",
		result: "Bundled 512 modules\n",
		success: true,
	},
];

/**
 * THE P0 FIXTURE: the failed test invocation next to a SUCCESSFUL VERSION
 * QUERY. This is the batch the predecessor asserted was `executed`.
 */
const VERSION_QUERY_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
	{
		query: "cd /repo && node --version",
		result: "v22.11.0\n",
		success: true,
	},
];

/** Classify one `run_commands` call through the REAL production hook. */
function classifyBatch(
	entries: readonly BatchEntry[],
	commands: readonly string[],
): Verdict {
	return createHostExecutionProgressClassifier()(
		"run_commands",
		{ commands: [...commands] },
		{ output: entries.map((entry) => ({ ...entry })) },
	);
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / CORRECTION-01 / W1", () => {
	it("W1-C1: failed test + an INDEPENDENTLY SUCCESSFUL PRODUCTIVE execution is progress", () => {
		// THE CONSERVATION OF THE PREDECESSOR'S REPAIR.
		//
		// A command in this batch genuinely BUILT the deliverable. A sibling
		// failure does not un-erase an execution that ran and produced its
		// result, so the round is `executed`.
		const verdict = classifyBatch(PRODUCTIVE_EXECUTION_BATCH, [
			"cd /repo && bun run test:unit",
			"cd /repo && bun run build",
		]);

		expect(verdict).toBe("executed");
	});

	it("W1-C2: failed test + a SUCCESSFUL VERSION QUERY is NOT progress", () => {
		// THE P0 CORRECTION.
		//
		// `node --version` reports the installed runtime's version. It is an
		// INSPECTION: nothing was built, tested or produced. The failed test
		// must not be laundered into `executed` by a version query, and the
		// version query must not be laundered into a productive execution.
		const verdict = classifyBatch(VERSION_QUERY_BATCH, [
			"cd /repo && bun run test:unit",
			"cd /repo && node --version",
		]);

		expect(verdict).not.toBe("executed");
		expect(verdict).toBe("inspected");
	});

	it("W1-C3: failed test + a SUCCESSFUL EXECUTABLE-LOCATION or VERSION query is NOT progress, including compound commands with directory changes", () => {
		// `command -v` is the POSIX executable-location query — the shell
		// spelling of `which`. It resolves a PATH and reads nothing else, so
		// it is an inspection even though `command` is otherwise a
		// transparent wrapper.
		for (const query of [
			"cd /repo && command -v node",
			"cd /repo && which node",
			"cd /repo && node --version",
			"cd /repo && node -V",
			"cd /repo && git --version",
		]) {
			const verdict = classifyBatch(
				[
					{
						query: "cd /repo && bun run test:unit",
						result: "",
						error: "Command failed: bun: command not found",
						success: false,
					},
					{ query, result: "/usr/local/bin/node\nv22.11.0\n", success: true },
				],
				["cd /repo && bun run test:unit", query],
			);
			expect(verdict, query).toBe("inspected");
		}
	});

	it("W1-C4: a batch in which EVERY command failed is still a failure", () => {
		// CONSERVATION CONTROL: a failed command is never laundered into
		// verified engineering success.
		const verdict = classifyBatch(
			[
				{
					query: "bun run test:unit",
					result: "",
					error: "Command failed: bun: command not found",
					success: false,
				},
			],
			["bun run test:unit"],
		);

		expect(verdict).toBe("failed");
	});

	it("W1-C5: a READ-ONLY discovery that succeeded is NOT progress", () => {
		// CONSERVATION CONTROL: a successful inspection is `inspected`,
		// never `executed`.
		const verdict = classifyBatch(
			[{ query: "which node", result: "/usr/local/bin/node\n", success: true }],
			["which node"],
		);

		expect(verdict).toBe("inspected");
	});

	it("W1-C6: a MIXED failure + UNKNOWN outcome does not fabricate progress", () => {
		// The second entry never reported an outcome: neither `success`, nor
		// an `exitCode`, nor a terminal state. "No entry failed" is NOT "an
		// entry succeeded", so the batch is a failure — not progress.
		const verdict = classifyBatch(
			[
				{
					query: "bun run test:unit",
					result: "",
					error: "Command failed: bun: command not found",
					success: false,
				},
				{ query: "bun run build", result: "" },
			],
			["bun run test:unit", "bun run build"],
		);

		expect(verdict).not.toBe("executed");
		expect(verdict).toBe("failed");
	});

	it("W1-C6b: an EMPTY batch carries no execution evidence at all", () => {
		// `every`/`some` over no entries is vacuously true, so the empty
		// envelope is rejected explicitly rather than read as progress.
		const verdict = classifyBatch([], ["bun run build"]);

		expect(verdict).not.toBe("executed");
		expect(verdict).toBe("failed");
	});
});
