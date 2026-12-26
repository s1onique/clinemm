/**
 * ACT-CLINEMM-ESPC-03-C1-OBSERVATION-PROVENANCE-AND-FORMAL-CORRESPONDENCE-CLOSURE-01.
 *
 * R-C01 — VOLATILE HOST PRESENTATION WRAPPER CONTAMINATES THE OBSERVATION
 *         IDENTITY.
 * R-C02 — A RUNNING HANDOFF IS NOT A POSITIVE TERMINAL OBSERVATION.
 *
 * THE DEFECTS THIS WITNESSES
 * --------------------------
 * C1-F01 (P0): the `executeShellCommands` producer digested the WHOLE string
 *   the host executor returned. The host appends a per-occurrence
 *   `[command-job-id] <id>` presentation line to a FOREGROUND terminal result
 *   and to the background fast-path terminal result, so the SAME delivered
 *   content obtained TWO distinct identities solely because the host
 *   allocated two different managed-job occurrences.
 *
 * C1-F02 (P0): the producer emitted a positive terminal observation fact for
 *   ANY executor resolve. The background RUNNING path resolves with a JSON
 *   handoff envelope (`status: "running"`, `elapsedMs`, `deadlineRemainingMs`,
 *   `stdout`, `await`), and a foreground detach resolves with a non-terminal
 *   text. A resolved promise is NOT a positive terminal outcome.
 *
 * THE REPAIR
 * ----------
 * The producer no longer digests the host's returned string. The identity is
 * derived from the STABLE, MEANINGFUL terminal observation at the boundary
 * that jointly knows terminality, positivity and the raw content — the host
 * executor — and is carried to the producer on the incumbent ADDITIVE
 * observation-reporter channel (`withObservationReporter` /
 * `reportObservation`). The producer conserves its own read-only
 * classification and per-command correlation; a producer that cannot prove a
 * positive, complete terminal observation reports nothing, and absence is
 * "not established" (never "unchanged").
 *
 * REAL PRODUCTION SEAM: the REAL `createShellTool` and the REAL
 * `executeShellCommands`, the REAL `isInspectionCommandInput` classifier and
 * the REAL `readVerifiedObservationIdentities` consumer. The ONLY injected
 * double is the host `ShellExecutor`, which IS the external host boundary.
 * No model request, no network, no filesystem.
 */

import { describe, expect, it, vi } from "vitest";
import type { AgentToolContext } from "@cline/shared";
import { readVerifiedObservationIdentities } from "@cline/shared";
import { createShellTool } from "./definitions";
import {
	digestObservation,
	readObservationFactReporter,
	reportObservation,
} from "./executors/observation-fact";
import { CommandExitError } from "./executors/bash";

const CONTEXT = {
	agentId: "agent-1",
	conversationId: "conv-1",
	iteration: 1,
} satisfies AgentToolContext;

/**
 * A HOST-SHAPED executor that establishes a positive terminal read-only
 * observation.
 *
 * It behaves exactly as the production VS Code executor does after the
 * repair: the identity is the digest of the RAW terminal observation, taken
 * BEFORE the host appends its volatile `[command-job-id]` presentation line,
 * and it is reported on the incumbent additive reporter channel.
 */
function hostExecutor(rawContent: string, jobId: string) {
	return vi.fn(
		async (_command: unknown, _cwd: unknown, context: AgentToolContext) => {
			reportObservation(readObservationFactReporter(context.metadata), {
				observationId: digestObservation(rawContent),
			});
			return `${rawContent}\n[command-job-id] ${jobId}`;
		},
	);
}

describe("ESPC-03-C1 / R-C01 — the same content observed by two terminal occurrences is the same evidence", () => {
	it("gives the SAME identity to two host-managed occurrences of unchanged content", async () => {
		const raw = "unchanged file content";
		const first = createShellTool(hostExecutor(raw, "cmd_probe_1"));
		const second = createShellTool(hostExecutor(raw, "cmd_probe_2"));

		const a = await first.execute({ commands: ["grep -n x src/app.ts"] }, CONTEXT);
		const b = await second.execute({ commands: ["grep -n x src/app.ts"] }, CONTEXT);

		const idA = readVerifiedObservationIdentities(a);
		const idB = readVerifiedObservationIdentities(b);

		// THE REQUIRED CONTRACT: the volatile occurrence decoration must not
		// buy novelty. Same delivered content -> same stable identity.
		expect(idA).toEqual([digestObservation(raw)]);
		expect(idB).toEqual([digestObservation(raw)]);
		expect(idA).toEqual(idB);
	});

	it("STILL distinguishes a genuine change of the delivered content", async () => {
		const first = createShellTool(hostExecutor("unchanged file content", "cmd_probe_1"));
		const second = createShellTool(hostExecutor("CHANGED file content", "cmd_probe_1"));

		const a = await first.execute({ commands: ["grep -n x src/app.ts"] }, CONTEXT);
		const b = await second.execute({ commands: ["grep -n x src/app.ts"] }, CONTEXT);

		expect(readVerifiedObservationIdentities(a)).not.toEqual(
			readVerifiedObservationIdentities(b),
		);
	});

	it("PRESERVES the display bytes and the command-job reference in the tool result", async () => {
		const raw = "unchanged file content";
		const tool = createShellTool(hostExecutor(raw, "cmd_probe_1"));
		const result = await tool.execute({ commands: ["grep -n x src/app.ts"] }, CONTEXT);

		// The job-id line is NOT deleted from the tool result to hide the bug:
		// the `command-job:<jobId>` evidence reference must stay resolvable.
		expect(JSON.stringify(result)).toContain("[command-job-id] cmd_probe_1");
		expect(JSON.stringify(result)).toContain(raw);
	});

	it("PRESERVES real stdout that itself contains a literal [command-job-id] line", async () => {
		const raw = "greeting\n[command-job-id] user_supplied_text";
		const tool = createShellTool(hostExecutor(raw, "cmd_probe_9"));
		const result = await tool.execute({ commands: ["cat notes.txt"] }, CONTEXT);

		// The wrapper is distinguished from the content AT THE PRODUCER, never
		// by guessing in the consumer: the literal line is part of the content.
		expect(readVerifiedObservationIdentities(result)).toEqual([
			digestObservation(raw),
		]);
	});
});

describe("ESPC-03-C1 / R-C02 — a running handoff is not a positive terminal observation", () => {
	it("emits NO fact for the background RUNNING handoff envelope", async () => {
		const runningPayload = JSON.stringify({
			status: "running",
			jobId: "cmd_probe_3",
			elapsedMs: 12,
			deadlineRemainingMs: 88000,
			outputTruncated: false,
			stdout: "partial output so far",
			await: {
				tool: "command_status",
				jobId: "cmd_probe_3",
				waitMs: 30000,
				instruction:
					"The command is still running; its terminal outcome is not established yet.",
			},
		});
		// The RUNNING path resolves WITHOUT reporting: terminality is not
		// established.
		const tool = createShellTool(vi.fn(async () => runningPayload));
		const result = await tool.execute({ commands: ["grep -rn x src"] }, CONTEXT);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});

	it("emits NO fact for a foreground DETACH (non-terminal text)", async () => {
		const detached =
			"[Command detached to background log: /tmp/cmd.log]\npartial output";
		const tool = createShellTool(vi.fn(async () => detached));
		const result = await tool.execute({ commands: ["grep -rn x src"] }, CONTEXT);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});

	it("emits NO fact for an UNOBSERVED / unknown completion", async () => {
		const tool = createShellTool(
			vi.fn(async () => {
				throw new CommandExitError(
					1,
					"[Command completion could not be observed; the command may still be running and must not be assumed to have succeeded.]\npartial",
				);
			}),
		);
		const result = await tool.execute({ commands: ["grep -rn x src"] }, CONTEXT);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});

	it("emits NO fact when the host executor reports none (fail closed for an unproven producer)", async () => {
		// A generic shell producer that CANNOT prove a positive, complete
		// terminal observation reports nothing. Absence is "not established".
		const tool = createShellTool(vi.fn(async () => "some output"));
		const result = await tool.execute({ commands: ["ls -1"] }, CONTEXT);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});

	it("still emits NO fact for a non-inspection command even when the host reports one", async () => {
		const raw = "removed";
		const tool = createShellTool(hostExecutor(raw, "cmd_probe_7"));
		const result = await tool.execute({ commands: ["rm -rf build"] }, CONTEXT);
		// The producer owns the read-only classification: an execution command
		// can never carry an inspection observation.
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});
});
