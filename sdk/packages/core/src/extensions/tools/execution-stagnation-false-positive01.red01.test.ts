/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — RED W1.
 *
 * THE LIVE INCIDENT
 * -----------------
 * `manual-incident-mxe3vo23-1-b7hs6a`, run `run_aoNKbXCR`, iteration 20.
 *
 * The captured model-behaviour trace shows:
 *
 *   - seq163-166  a source EDIT was applied and its WRITE VERIFICATION
 *                 reported `readbackMatched: true` — VERIFIED PROGRESS;
 *   - seq175-178  a further edit was REJECTED (`invalid_patch`) — a
 *                 failed attempt, which is real evidence but not progress;
 *   - seq187-190  a further edit was applied and VERIFIED — VERIFIED PROGRESS;
 *   - seq198-200  a COMMAND ran and reported `outcome: "success"`,
 *                 `executionInvoked: true`;
 *   - seq207-209  a further COMMAND ran and reported `outcome: "success"`,
 *                 `executionInvoked: true`;
 *   - seq210       the run ABORTED with
 *                 `stopAuthority: "terminal_authority"` and
 *                 `stopReason: "execution_stagnation_recovery_exhausted"`.
 *
 * A run that was demonstrably PRODUCING was terminated with the reason that
 * means "the runtime tried to recover from a stall, spent its recovery
 * allowance, and the trajectory never improved".
 *
 * THE DISCRIMINATOR
 * -----------------
 * The production `run_commands` tool returns a BATCH envelope:
 * `ToolOperationResult[]`, one entry per command, each carrying
 * `success: boolean` (`sdk/packages/core/src/extensions/tools/types.ts`).
 *
 * The PRODUCTION host classifier reads the batch's POLARITY
 * (`readObservationPolarity` in `execution-progress-classifier.ts`):
 *
 *   - `observationCarriesNegativeSignal` walks the array and returns TRUE if
 *     ANY entry carries a negative signal — so ONE failed command makes the
 *     WHOLE BATCH "unsuccessful";
 *   - `observationCarriesPositiveSignal` requires EVERY entry to carry a
 *     positive signal.
 *
 * The classifier therefore reports the batch as `"failed"`, the runtime
 * records `failedExecutions`, `classifyExecutionRound()` answers `"failed"`,
 * and `"failed"` is deliberately NOT progress-shaped: it does not reset the
 * streak and it is not one of `{edited, executed, awaiting}` in
 * `decideExecutionStagnationTermination`.
 *
 * THAT is the false positive: a batch containing BOTH a failed command AND a
 * successfully executed command is reported as a total failure, so a round
 * that DID produce a successful execution is charged to the streak as if
 * nothing ran.
 *
 * WHAT THIS FILE PROVES
 * ---------------------
 * It drives the REAL production classifier — the module the production
 * session factory installs at
 * `apps/vscode/src/sdk/cline-session-factory.ts` (`classifyToolCall:
 * createHostExecutionProgressClassifier()`) — and asserts the verdict for
 * the INCIDENT-SHAPED batch envelope.
 *
 * It is a RED: it FAILS against the current production behaviour, which is
 * exactly the receipt of the observed defect.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: `createHostExecutionProgressClassifier` is the
 *     real production module and the real production hook.
 *   SYNTHETIC: the batch envelopes, which are the PRODUCTION
 *     `ToolOperationResult[]` shape.
 *   The command strings are CLASSIFICATION INPUTS ONLY and are NEVER
 *     executed by this file.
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
 * the production tool returns ONE entry per command.
 */
interface BatchEntry {
	query: string;
	result: unknown;
	error?: string;
	success: boolean;
}

/** The INCIDENT-SHAPED command batch. */
const INCIDENT_BATCH: readonly BatchEntry[] = [
	{
		// The TEST invocation whose executable cannot be resolved.
		query: "bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
	{
		// The TOOLCHAIN DISCOVERY that DID run successfully.
		query: "command -v node && node --version",
		result: "/usr/local/bin/node\nv22.11.0\n",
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

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / W1 RED", () => {
	it("W1-R1: an incident-shaped batch that CONTAINS a successful execution is NOT reported as a total failure", () => {
		// THE RED.
		//
		// The batch contains ONE failed command and ONE SUCCESSFUL command.
		// The successful command RAN and produced its evidence, so the
		// batch is NOT a total failure and the round is not a
		// progress-free round.
		//
		// Against the current production behaviour the classifier reports
		// `"failed"` — the batch's successful execution is DISCARDED, the
		// runtime charges the round to the stagnation streak as if nothing
		// ran, and the terminal authority eventually terminates the run
		// with `execution_stagnation_recovery_exhausted` — the exact
		// false positive the live incident recorded.
		const verdict = classifyBatch(INCIDENT_BATCH, [
			"bun run test:unit",
			"command -v node && node --version",
		]);

		expect(verdict).not.toBe("failed");
	});

	it("W1-R2: a batch in which EVERY command failed is still reported as a failure", () => {
		// THE CONSERVATION CONTROL.
		//
		// The repair must NOT turn a genuinely failed batch into
		// progress: "Failed command execution must not be interpreted as
		// verified engineering success."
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

	it("W1-R3: a READ-ONLY discovery that succeeded is still NOT progress", () => {
		// THE SECOND CONSERVATION CONTROL.
		//
		// "Read-only discovery must not automatically count as progress
		// merely because it succeeded." A successful inspection is
		// `"inspected"`, never `"executed"`.
		//
		// `which` is one of the classifier's established INSPECTION
		// programs (`INSPECTION_PROGRAMS`), so this control exercises the
		// RULE rather than the vocabulary: a read-only discovery that
		// succeeded is reported as an inspection, not as progress.
		const verdict = classifyBatch(
			[
				{
					query: "which node",
					result: "/usr/local/bin/node\n",
					success: true,
				},
			],
			["which node"],
		);

		expect(verdict).toBe("inspected");
	});
});
