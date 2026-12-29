/**
 * ACT-CLINEMM-ACE-02-STRUCTURED-COMMAND-ADMISSION-AND-EXECUTION-AUTHORITY-CONSERVATION-01
 * W1 — DIRECT-ARGV ADMISSION witness at the REAL production seams:
 *
 *   createShellTool (real `run_commands` registration)
 *     -> the REAL registered model-visible schema (JSON schema + validator)
 *     -> AgentRuntime (REAL @cline/agents): normalizeInput -> validateInput
 *        -> requestToolApproval -> execute
 *     -> normalizeRunCommandsInput + coalesceAdjacentStringHeredocs (REAL)
 *     -> executeShellCommands per-command plan correlation (REAL)
 *     -> the recording executor (the ONLY place a command would start)
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. The model is a deterministic scripted
 * fixture and the executor only RECORDS the received invocation — it starts
 * no process, so OS_STARTS=NOT_OBSERVED and FIXTURE_STARTS is the recorded
 * executor invocation count.
 */

import { appendFileSync } from "node:fs";
import { AgentRuntime } from "@cline/agents";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	AgentToolContext,
} from "@cline/shared";
import { resetSdkErrorRateLimiterForTests } from "@cline/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { createShellTool } from "./definitions";

beforeEach(() => {
	resetSdkErrorRateLimiterForTests();
});

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			throw new Error("No scripted model step available");
		}
		return (async function* () {
			for await (const ev of step(request)) yield ev;
		})();
	}
}

function toolCallStep(
	toolCallId: string,
	input: unknown,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: "run_commands",
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

function finalTextStep(): (
	request: AgentModelRequest,
) => Iterable<AgentModelEvent> {
	return () => [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

type ReceivedCommand = string | { command: string; args?: readonly string[] };

interface Executed {
	command: ReceivedCommand;
	cwd: string;
	notifyOnCompletion: unknown;
}

interface ProbeResult {
	executed: Executed[];
	approvals: Array<{ input: unknown }>;
	toolResultTexts: string[];
	requestedSchemas: Record<string, unknown>[];
}

async function drive(
	inputs: readonly unknown[],
	options: { directArgvAdmission?: boolean; approve?: boolean } = {},
): Promise<ProbeResult> {
	const executed: Executed[] = [];
	const approvals: Array<{ input: unknown }> = [];
	const steps: Array<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	> = inputs.map((input, index) => toolCallStep(`ace02-${index}`, input));
	steps.push(finalTextStep());

	const tool = createShellTool(
		async (command, cwd, context: AgentToolContext) => {
			executed.push({
				command: command as ReceivedCommand,
				cwd,
				notifyOnCompletion: context.metadata?.notifyOnCompletion,
			});
			return "ok";
		},
		{
			cwd: process.cwd(),
			...(options.directArgvAdmission === true
				? { directArgvAdmission: true }
				: {}),
		},
	) as unknown as AgentTool<unknown, unknown>;

	const model = new ScriptedModel(steps);
	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		toolPolicies: { run_commands: { enabled: true, autoApprove: false } },
		requestToolApproval: async (request) => {
			approvals.push({ input: request.input });
			return { approved: options.approve !== false };
		},
	});
	const result = await runtime.run("probe");

	const toolResultTexts: string[] = [];
	for (const message of result.messages) {
		for (const part of message.content) {
			if (part.type !== "tool-result") continue;
			toolResultTexts.push(
				typeof part.output === "string"
					? part.output
					: JSON.stringify(part.output),
			);
		}
	}

	const requestedSchemas = model.requests.map((request) => {
		const definition = request.tools.find((t) => t.name === "run_commands");
		return (definition?.inputSchema ?? {}) as Record<string, unknown>;
	});

	return { executed, approvals, toolResultTexts, requestedSchemas };
}

function advertisedCommandsItemSchema(
	probe: ProbeResult,
): Record<string, unknown> {
	const schema = probe.requestedSchemas[0] as {
		properties?: { commands?: { items?: unknown } };
	};
	const items = schema.properties?.commands?.items;
	if (items === null || typeof items !== "object") {
		throw new Error("no advertised `commands` item schema");
	}
	return items as Record<string, unknown>;
}

function receivedArgv(command: ReceivedCommand): readonly string[] | null {
	if (typeof command === "string") return null;
	return command.args ?? [];
}

describe("ACE-02 W1 — direct-argv admission at the real run_commands seam", () => {
	describe("P01 — explicit argv admitted on the eligible route, refused at default registration", () => {
		it("admits {command, args} and delivers the exact executable + ordered argv", async () => {
			const probe = await drive(
				[{ commands: [{ command: "git", args: ["status", "--short"] }] }],
				{ directArgvAdmission: true },
			);

			const items = advertisedCommandsItemSchema(probe);
			expect(JSON.stringify(items)).toContain("args");

			expect(probe.approvals).toHaveLength(1);
			expect(probe.approvals[0]!.input).toEqual({
				commands: [{ command: "git", args: ["status", "--short"] }],
			});

			expect(probe.executed).toHaveLength(1);
			expect(probe.executed[0]!.command).toEqual({
				command: "git",
				args: ["status", "--short"],
			});
			expect(receivedArgv(probe.executed[0]!.command)).toEqual([
				"status",
				"--short",
			]);
			expect(probe.toolResultTexts.join("\n")).not.toContain(
				"Invalid input for tool",
			);
		});

		it("BASELINE DISCRIMINATOR: the same payload is rejected on the default registration", async () => {
			const probe = await drive([
				{ commands: [{ command: "git", args: ["status", "--short"] }] },
			]);

			const items = advertisedCommandsItemSchema(probe);
			expect(JSON.stringify(items)).not.toContain("args");

			expect(probe.executed).toHaveLength(0);
			expect(probe.approvals).toHaveLength(0);
			expect(probe.toolResultTexts.join("\n")).toContain(
				"Invalid input for tool run_commands",
			);
		});
	});

	describe("P02 — empty args is a distinct argv; missing args is not promoted to argv", () => {
		it("preserves args: [] as an own empty argv", async () => {
			const probe = await drive(
				[{ commands: [{ command: "git", args: [] }] }],
				{ directArgvAdmission: true },
			);
			expect(probe.executed).toHaveLength(1);
			const received = probe.executed[0]!.command;
			expect(typeof received).toBe("object");
			expect(
				Object.keys(received as Record<string, unknown>).sort(),
			).toEqual(["args", "command"]);
			expect(receivedArgv(received)).toEqual([]);
		});

		it("preserves an explicit empty STRING argument distinctly", async () => {
			const probe = await drive(
				[{ commands: [{ command: "git", args: [""] }] }],
				{ directArgvAdmission: true },
			);
			expect(probe.executed).toHaveLength(1);
			expect(receivedArgv(probe.executed[0]!.command)).toEqual([""]);
		});

		it("a command-only legacy object keeps its INCUMBENT canonicalization to a shell string", async () => {
			const probe = await drive([{ commands: [{ command: "git status" }] }], {
				directArgvAdmission: true,
			});
			expect(probe.executed).toHaveLength(1);
			expect(probe.executed[0]!.command).toBe("git status");
			expect(probe.approvals[0]!.input).toEqual({ commands: ["git status"] });
		});
	});

	describe("P03 — legacy shell contract and notifyOnCompletion are unchanged", () => {
		it("executes a legacy string command identically on both registrations", async () => {
			const legacy = await drive([{ commands: ["ls -la"] }]);
			const direct = await drive([{ commands: ["ls -la"] }], {
				directArgvAdmission: true,
			});
			expect(legacy.executed.map((e) => e.command)).toEqual(["ls -la"]);
			expect(direct.executed.map((e) => e.command)).toEqual(["ls -la"]);
			expect(direct.approvals).toEqual(legacy.approvals);
		});

		it("preserves notifyOnCompletion through the direct-argv registration", async () => {
			const probe = await drive(
				[
					{
						commands: [{ command: "git", args: ["status"] }],
						notifyOnCompletion: true,
					},
				],
				{ directArgvAdmission: true },
			);
			expect(probe.executed).toHaveLength(1);
			expect(probe.executed[0]!.notifyOnCompletion).toBe(true);
		});
	});

	describe("P04 — batch order and per-entry dispatch", () => {
		it("preserves entry order across a mixed string/typed batch", async () => {
			const probe = await drive(
				[
					{
						commands: [
							"ls -la",
							{ command: "git", args: ["status", "--short"] },
							{ command: "git", args: ["log", "-1"] },
						],
					},
				],
				{ directArgvAdmission: true },
			);
			expect(probe.executed.map((e) => e.command)).toEqual([
				"ls -la",
				{ command: "git", args: ["status", "--short"] },
				{ command: "git", args: ["log", "-1"] },
			]);
		});

		it("does not reorder or shell-convert a structured entry", async () => {
			const probe = await drive(
				[{ commands: [{ command: "git", args: ["status", "--short"] }] }],
				{ directArgvAdmission: true },
			);
			expect(typeof probe.executed[0]!.command).toBe("object");
		});
	});

	describe("N01 — malformed / forged shapes are not silently stripped into an allowed subject", () => {
		const rejected: Array<[string, unknown]> = [
			[
				"unknown entry field",
				{ commands: [{ command: "git", args: ["status"], cwd: "/etc" }] },
			],
			[
				"forged env",
				{ commands: [{ command: "git", args: ["status"], env: { A: "1" } }] },
			],
			[
				"forged grant",
				{ commands: [{ command: "git", args: ["status"], grant: "ALL" }] },
			],
			[
				"forged shell",
				{ commands: [{ command: "git", args: ["status"], shell: "bash" }] },
			],
			["non-array args", { commands: [{ command: "git", args: "status" }] }],
			["non-string args", { commands: [{ command: "git", args: [1] }] }],
			["empty command", { commands: [{ command: "", args: [] }] }],
			["unknown top-level field", { commands: ["ls"], timeout: 30 }],
			["ambiguous bare typed object", { command: "git", args: ["status"] }],
		];

		it.each(rejected)(
			"refuses %s before approval or dispatch",
			async (_label, payload) => {
				const probe = await drive([payload], { directArgvAdmission: true });
				expect(probe.executed).toHaveLength(0);
				expect(probe.approvals).toHaveLength(0);
				expect(probe.toolResultTexts.join("\n")).toContain(
					"Invalid input for tool run_commands",
				);
			},
		);
	});

	describe("N02 — distinct argv with identical lossy joined display are NOT collapsed", () => {
		it("one argument with an embedded space differs from two arguments at the receiving boundary", async () => {
			const oneArg = await drive(
				[{ commands: [{ command: "git", args: ["status --short"] }] }],
				{ directArgvAdmission: true },
			);
			const twoArgs = await drive(
				[{ commands: [{ command: "git", args: ["status", "--short"] }] }],
				{ directArgvAdmission: true },
			);
			expect(receivedArgv(oneArg.executed[0]!.command)).toEqual([
				"status --short",
			]);
			expect(receivedArgv(twoArgs.executed[0]!.command)).toEqual([
				"status",
				"--short",
			]);
			expect(oneArg.executed[0]!.command).not.toEqual(
				twoArgs.executed[0]!.command,
			);
		});

		it("literal metacharacters are preserved as literal argv", async () => {
			const probe = await drive(
				[
					{
						commands: [
							{
								command: "git",
								args: ["--grep", "a b; rm -rf /", "", "x'y"],
							},
						],
					},
				],
				{ directArgvAdmission: true },
			);
			expect(receivedArgv(probe.executed[0]!.command)).toEqual([
				"--grep",
				"a b; rm -rf /",
				"",
				"x'y",
			]);
		});
	});

	describe("N06/N07 — execution-plan binding fails closed on identity drift", () => {
		function recordingTool(executed: unknown[]) {
			return createShellTool(
				async (command) => {
					executed.push(command);
					return "ok";
				},
				{ cwd: process.cwd(), directArgvAdmission: true },
			) as unknown as AgentTool<unknown, unknown>;
		}

		it("refuses when the plan entry binds the lossy display text of a distinct argv", async () => {
			const executed: unknown[] = [];
			const tool = recordingTool(executed);
			const context = {
				commandExecutionPlan: {
					commands: [
						{ commandIndex: 0, hardenedCommand: "git status --short" },
					],
				},
			} as unknown as AgentToolContext;

			await expect(
				Promise.resolve(
					tool.execute(
						{ commands: [{ command: "git", args: ["status --short"] }] },
						context,
					),
				),
			).rejects.toThrow("command_execution_plan_correlation_failed");
			expect(executed).toHaveLength(0);
		});

		it("refuses when the plan cardinality does not match the batch", async () => {
			const executed: unknown[] = [];
			const tool = recordingTool(executed);
			const context = {
				commandExecutionPlan: { commands: [] },
			} as unknown as AgentToolContext;

			await expect(
				Promise.resolve(
					tool.execute(
						{ commands: [{ command: "git", args: ["status"] }] },
						context,
					),
				),
			).rejects.toThrow("command_execution_plan_correlation_failed");
			expect(executed).toHaveLength(0);
		});
	});

	describe("N08 — refusal of approval produces zero starts", () => {
		it("does not dispatch an admitted typed invocation when approval is declined", async () => {
			const probe = await drive(
				[{ commands: [{ command: "git", args: ["status"] }] }],
				{ directArgvAdmission: true, approve: false },
			);
			expect(probe.executed).toHaveLength(0);
			expect(probe.approvals).toHaveLength(1);
		});
	});
});

/* ---------------------------------------------------------------------- *
 * ACE-02-C7 W1 — Q1_N01 capture at the REAL registered-tool boundary.
 *
 * ADDITIVE and default OFF: emits only when ACE02C7_W1_Q1_OUT is set.
 * Each value is a measured observation of this seam:
 *   - validation feedback  = tool-result text produced by the REAL
 *     AgentRuntime validateInput path (not inferred from a literal),
 *   - authority evaluations = requestToolApproval calls actually made,
 *   - fixture starts       = recorded executor invocations (this fixture
 *     starts no OS process, so OS_STARTS is NOT_OBSERVED).
 * Fields that this seam cannot observe are reported as null with an
 * explicit reason, never as a zero.
 * ---------------------------------------------------------------------- */

const C7_W1_Q1_OUT = process.env.ACE02C7_W1_Q1_OUT

function recordC7Q1(caseId: string, probe: ProbeResult, input: unknown): void {
	if (C7_W1_Q1_OUT === undefined || C7_W1_Q1_OUT === "") return
	const joined = probe.toolResultTexts.join("\n")
	const validationFeedbackEvents = probe.toolResultTexts.filter((t) =>
		t.includes("Invalid input for tool run_commands"),
	).length
	const fields = {
		caseId,
		inputShape: JSON.stringify(input),
		modelSubmissions: 1,
		validationFeedbackEvents,
		rejectionClass:
			validationFeedbackEvents > 0
				? "schema_invalid_input"
				: probe.approvals.length > 0
					? "authority_evaluated"
					: "<absent>",
		rejectionSource:
			validationFeedbackEvents > 0 ? "agent_runtime_validateInput" : "<absent>",
		authorityApprovalRequests: probe.approvals.length,
		authorityDecisionKind: probe.approvals.length > 0 ? "ask" : "<absent>",
		receivingAdmissions: null,
		receivingAdmissionsReason: "not separately observable in this seam; fixtureStarts is the recorded executor invocation count",
		prepareAttempts: null,
		prepareAttemptsReason: "this seam starts no process; prepare is not implemented in the recording executor",
		fixtureStarts: probe.executed.length,
		terminalOutputs: probe.toolResultTexts.length,
		toolResultFirst: probe.toolResultTexts[0]?.slice(0, 120) ?? "<none>",
		validControlAdmitted: probe.executed.length > 0,
	}
	appendFileSync(C7_W1_Q1_OUT, `${JSON.stringify({ key: caseId, family: "N01", fields })}\n`)
}

describe("ACE-02-C7 W1 — Q1_N01 capture at the registered tool validation boundary", () => {
	const cases: Array<[string, unknown]> = [
		["N01_missing_required_command", { commands: [{ args: ["status"] }] }],
		["N01_missing_required_commands", { timeout: 30 }],
		["N01_malformed_nonarray_commands", { commands: "git status" }],
		["N01_extra_field_cwd", { commands: [{ command: "git", args: ["status"], cwd: "/etc" }] }],
		["N01_forged_grant", { commands: [{ command: "git", args: ["status"], grant: "ALL" }] }],
		["N01_forged_env", { commands: [{ command: "git", args: ["status"], env: { A: "1" } }] }],
		["N01_VALID_CONTROL", { commands: [{ command: "git", args: ["status"] }] }],
	]

	it.each(cases)("captures %s", async (caseId, payload) => {
		if (C7_W1_Q1_OUT === undefined || C7_W1_Q1_OUT === "") return
		const probe = await drive([payload], { directArgvAdmission: true })
		recordC7Q1(caseId, probe, payload)
	})
})



/* ---------------------------------------------------------------------- *
 * ACE-02-C7 W1 — Q2_N06 binding refusal at the REAL receiver.
 *
 * ADDITIVE and default OFF: emits only when ACE02C7_W1_Q2_OUT is set.
 * A genuinely mismatched per-command authorization plan (a stale/foreign
 * binding: the plan entry hardenedCommand is the LOSSY DISPLAY of a distinct
 * argv, and a plan whose cardinality does not match the batch) is presented to
 * the real registered tool receiver, alongside a MATCHED control plan on the
 * same route. The receiver's own refusal is what is recorded.
 * ---------------------------------------------------------------------- */

const C7_W1_Q2_OUT = process.env.ACE02C7_W1_Q2_OUT

function c7RecordingTool(executed: unknown[]) {
	return createShellTool(
		async (command) => {
			executed.push(command);
			return "ok";
		},
		{ cwd: process.cwd(), directArgvAdmission: true },
	) as unknown as AgentTool<unknown, unknown>;
}

function recordC7Q2(
	caseId: string,
	bindingKind: string,
	planCommands: unknown[],
	input: unknown,
	executed: unknown[],
	rejection: string | null,
): void {
	if (C7_W1_Q2_OUT === undefined || C7_W1_Q2_OUT === "") return
	const fields = {
		caseId,
		bindingKind,
		planEntryCount: planCommands.length,
		planEntry0HardenedCommand:
			(planCommands[0] as { hardenedCommand?: string } | undefined)?.hardenedCommand ?? "<none>",
		inputShape: JSON.stringify(input),
		decisionKind: rejection === null ? "allow" : "deny",
		decisionSource: rejection === null ? "<none>" : rejection,
		rejectionBoundary: rejection === null ? "none" : "command_execution_plan_correlation",
		additionalAdmissions: executed.length,
		additionalPrepares: null,
		additionalStarts: executed.length,
		firstLegitimateStart: executed.length,
		matchedControlAdmitted: rejection === null && executed.length === 1,
	};
	appendFileSync(C7_W1_Q2_OUT, `${JSON.stringify({ key: caseId, family: "N06/Q3", fields })}\n`)
}

describe("ACE-02-C7 W1 — Q2_N06 binding refusal at the real receiver", () => {
	it("captures the stale/foreign display binding, the cardinality mismatch and the matched control", async () => {
		if (C7_W1_Q2_OUT === undefined || C7_W1_Q2_OUT === "") return;

		const staleExecuted: unknown[] = [];
		let staleRejection: string | null = null;
		try {
			await Promise.resolve(
				c7RecordingTool(staleExecuted).execute(
					{ commands: [{ command: "git", args: ["status --short"] }] },
					{
						commandExecutionPlan: {
							commands: [{ commandIndex: 0, hardenedCommand: "git status --short" }],
						},
					} as unknown as AgentToolContext,
				),
			);
		} catch (error) {
			staleRejection = (error as Error).message;
		}
		recordC7Q2(
			"N06_stale_display_binding",
			"stale_or_foreign",
			[{ commandIndex: 0, hardenedCommand: "git status --short" }],
			{ commands: [{ command: "git", args: ["status --short"] }] },
			staleExecuted,
			staleRejection,
		);

		const cardinalityExecuted: unknown[] = [];
		let cardinalityRejection: string | null = null;
		try {
			await Promise.resolve(
				c7RecordingTool(cardinalityExecuted).execute(
					{ commands: [{ command: "git", args: ["status"] }] },
					{
						commandExecutionPlan: { commands: [] },
					} as unknown as AgentToolContext,
				),
			);
		} catch (error) {
			cardinalityRejection = (error as Error).message;
		}
		recordC7Q2(
			"N06_plan_cardinality_mismatch",
			"foreign_occurrence",
			[],
			{ commands: [{ command: "git", args: ["status"] }] },
			cardinalityExecuted,
			cardinalityRejection,
		);

		const matchedExecuted: unknown[] = [];
		let matchedRejection: string | null = null;
		try {
			await Promise.resolve(
				c7RecordingTool(matchedExecuted).execute(
					{ commands: [{ command: "git", args: ["status", "--short"] }] },
					{
						commandExecutionPlan: {
							commands: [
								{
									commandIndex: 0,
									hardenedCommand: { command: "git", args: ["status", "--short"] },
								},
							],
						},
					} as unknown as AgentToolContext,
				),
			);
		} catch (error) {
			matchedRejection = (error as Error).message;
		}
		recordC7Q2(
			"N06_matched_control",
			"matched",
			[{ commandIndex: 0, hardenedCommand: { command: "git", args: ["status", "--short"] } }],
			{ commands: [{ command: "git", args: ["status", "--short"] }] },
			matchedExecuted,
			matchedRejection,
		);
	});
})

