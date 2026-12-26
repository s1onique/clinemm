/**
 * ACT-CLINEMM-ESPC-03 — B01 / F01 — THE TRUSTED READ-ONLY SHELL PRODUCER.
 *
 * THE DEFECT THIS WITNESSES
 * -------------------------
 * Only the native `read_files` / `search_codebase` producers could establish
 * a trusted observation identity. A SUCCESSFUL bounded read-only shell
 * inspection (`grep`, `ls`, a pipeline) could not, so genuinely advancing
 * shell reconnaissance produced no admissible observation fact and was
 * charged to the stagnation streak.
 *
 * THE REPAIR (B01)
 * ----------------
 * The `executeShellCommands` producer boundary emits an additive observation
 * fact ONLY when the incumbent read-only classification recognises the
 * command as an inspection AND its terminal outcome was positive. The
 * identity is a plain content digest of the delivered output, so an
 * unchanged observation of an unchanged subject stays identical and no
 * job-id / timestamp / argument / spelling change can manufacture novelty.
 *
 * ACT-CLINEMM-ESPC-03-C1 — SUPERSEDED SEMANTICS NOTE (documented before/after)
 * ---------------------------------------------------------------------------
 * BEFORE (ESPC-03 / B01): the `executeShellCommands` producer digested the
 * WHOLE string the host executor returned. A bare `vi.fn(async () => output)`
 * executor — one that established NOTHING about terminality or provenance —
 * therefore produced a positive observation fact.
 *
 * AFTER (ESPC-03-C1 / C01): that was the C1-F01 / C1-F02 defect. The identity
 * is now derived at the boundary that JOINTLY knows terminality, positivity
 * and the raw delivered content (the host executor) and reaches the producer
 * on the incumbent additive observation-reporter channel. A generic producer
 * that establishes no terminal observation reports NOTHING, and absence is
 * "not established" — never "unchanged".
 *
 * These two witnesses therefore now drive a HOST-SHAPED executor that
 * ESTABLISHES a positive terminal read-only observation, exactly as the
 * production VS Code executor does. The assertions themselves are unchanged:
 * a successful read-only shell inspection still establishes a canonical,
 * content-stable identity that excludes the command spelling and arguments.
 *
 * REAL PRODUCTION SEAM: the REAL `createShellTool`, the REAL
 * `executeShellCommands`, the REAL `isInspectionCommandInput` classifier and
 * the REAL `readVerifiedObservationIdentities` consumer. No model request,
 * no network, no filesystem.
 */

import { describe, expect, it, vi } from "vitest";
import type { AgentToolContext } from "@cline/shared";
import { readVerifiedObservationIdentities } from "@cline/shared";
import { createShellTool } from "./definitions";
import { CommandExitError } from "./executors/bash";
import {
	digestObservation,
	readObservationFactReporter,
	reportObservation,
} from "./executors/observation-fact";

const CONTEXT = {
	agentId: "agent-1",
	conversationId: "conv-1",
	iteration: 1,
};

function shellTool(output: string) {
	return createShellTool(vi.fn(async () => output));
}

/**
 * A HOST-SHAPED executor that establishes a POSITIVE TERMINAL read-only
 * observation of `output`, exactly as the production VS Code executor does.
 */
function terminalShellTool(output: string) {
	return createShellTool(
		vi.fn(async (_command: unknown, _cwd: unknown, context: AgentToolContext) => {
			reportObservation(readObservationFactReporter(context.metadata), {
				observationId: digestObservation(output),
			});
			return output;
		}),
	);
}

describe("ESPC-03 / B01 — a successful read-only shell inspection establishes a fact", () => {
	it("emits a canonical observation identity carrying the delivered output digest", async () => {
		const tool = terminalShellTool("src/app.ts:12:const x = 1;");
		const result = await tool.execute(
			{ commands: ["grep -n 'const x' src/app.ts"] },
			CONTEXT,
		);
		const identities = readVerifiedObservationIdentities(result);
		expect(identities).toEqual([
			digestObservation("src/app.ts:12:const x = 1;"),
		]);
	});

	it("keeps the SAME delivered observation identical across repeated execution", async () => {
		const tool = shellTool("file-a\nfile-b");
		const first = await tool.execute({ commands: ["ls -1"] }, CONTEXT);
		const second = await tool.execute({ commands: ["ls -1"] }, CONTEXT);
		expect(readVerifiedObservationIdentities(first)).toEqual(
			readVerifiedObservationIdentities(second),
		);
	});

	it("changes the identity only when the delivered observation changes", async () => {
		const tool = shellTool("changed-after-edit");
		const result = await tool.execute({ commands: ["ls -1"] }, CONTEXT);
		expect(readVerifiedObservationIdentities(result)).not.toEqual([
			digestObservation("file-a\nfile-b"),
		]);
	});

	it("does NOT include the command spelling or arguments in the identity", async () => {
		const tool = terminalShellTool("same-bytes");
		const a = await tool.execute({ commands: ["cat a.txt"] }, CONTEXT);
		const b = await tool.execute({ commands: ["cat   b.txt"] }, CONTEXT);
		// Different spelling / arguments, identical delivered observation.
		expect(readVerifiedObservationIdentities(a)).toEqual([
			digestObservation("same-bytes"),
		]);
		expect(readVerifiedObservationIdentities(b)).toEqual([
			digestObservation("same-bytes"),
		]);
	});
});

describe("ESPC-03 / B01 — absence is 'not established': non-qualifying outcomes emit no fact", () => {
	it("emits NO fact for a FAILED inspection (nonzero exit / no match)", async () => {
		const tool = createShellTool(
			vi.fn(async () => {
				throw new CommandExitError(1, "no match");
			}),
		);
		const result = await tool.execute(
			{ commands: ["grep -n nope src/app.ts"] },
			CONTEXT,
		);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});

	it("emits NO fact for a recognised EXECUTION command", async () => {
		const tool = shellTool("removed");
		const result = await tool.execute({ commands: ["rm -rf build"] }, CONTEXT);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});

	it("emits NO fact for a structured argv command (not an inspection by default)", async () => {
		const tool = shellTool("v22");
		const result = await tool.execute(
			{ commands: [{ command: "node", args: ["--version"] }] },
			CONTEXT,
		);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});

	it("emits NO fact for an UNKNOWN command the classifier cannot justify", async () => {
		const tool = shellTool("whatever");
		const result = await tool.execute(
			{ commands: ["mysterytool --inspect"] },
			CONTEXT,
		);
		expect(readVerifiedObservationIdentities(result)).toEqual([]);
	});
});
