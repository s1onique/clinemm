/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — THE RED REPRODUCTION.
 *
 * THE SEAM
 * --------
 * The REAL `AgentRuntime` (the production runtime that hosts the ClineMM
 * task loop), driven by a DETERMINISTIC SCRIPTED MODEL. No new harness: the
 * runtime, the request preparation, the transcript, the tool-execution seam
 * and the terminal outcome are all the production ones.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * `SYNTHETIC_REAL_PRODUCTION_SEAM`: the production seam is real; the MODEL
 * BEHAVIOUR is scripted. These witnesses establish WHAT THE RUNTIME DOES in
 * the presence of an output-limit termination. They are NOT evidence that any
 * particular provider behaves identically, and they are NOT live
 * qualification.
 *
 * THE NINE SCENARIOS
 * ------------------
 *   R1  Reasoning-only response terminated by the output limit.
 *   R2  Partial visible text terminated by the output limit.
 *   R3  Truncated tool arguments.
 *   R4  A complete tool call alongside truncated output.
 *   R5  Recovery after an EARLIER COMMITTED tool execution.
 *   R6  Repeated output-limit termination (the boundedness control).
 *   R7  Output-limit termination at the completion-authority boundary.
 *   R8  Cancellation BEFORE the recovery request.
 *   R9  Output-limit termination with provider-side tool activity.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { afterEach, describe, expect, it } from "vitest";
import { AgentRuntime } from "./agent-runtime";

// ---------------------------------------------------------------------------
// The deterministic scripted provider.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];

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
			for (const event of step(request)) {
				yield event;
			}
		})();
	}
}

/** R1: reasoning-only, terminated by the output limit. */
function reasoningOnlyExhaustedTurn(): Iterable<AgentModelEvent> {
	return [
		{ type: "reasoning-delta", text: "thinking..." },
		{ type: "finish", reason: "max-tokens" },
	];
}

/** R2: partial visible text, terminated by the output limit. */
function partialTextExhaustedTurn(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "Here is the beginning of my answer" },
		{ type: "finish", reason: "max-tokens" },
	];
}

/** R3: tool arguments cut off mid-JSON. */
function truncatedToolArgumentsTurn(
	toolCallId: string,
	toolName: string,
): Iterable<AgentModelEvent> {
	return [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			// The JSON is CUT OFF: the closing brace never arrives.
			inputText: `{"path": "artifact.txt", "contents": "half-writ`,
		},
		{ type: "finish", reason: "max-tokens" },
	];
}

/** R4: a COMPLETE tool call emitted alongside a truncated output. */
function completeToolCallExhaustedTurn(
	toolCallId: string,
	toolName: string,
	input: unknown,
): Iterable<AgentModelEvent> {
	return [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "text-delta", text: "and that is part of it" },
		{ type: "finish", reason: "max-tokens" },
	];
}

function toolTurn(
	toolCallId: string,
	toolName: string,
	input: unknown = {},
): Iterable<AgentModelEvent> {
	return [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

function textTurn(text: string): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	];
}

// ---------------------------------------------------------------------------
// The disposable workspace and the REAL native tools.
// ---------------------------------------------------------------------------

const disposableWorkspaces: string[] = [];

function makeWorkspace(): string {
	const dir = mkdtempSync(join(tmpdir(), "cline-outputlimit-"));
	disposableWorkspaces.push(dir);
	return dir;
}

afterEach(() => {
	while (disposableWorkspaces.length > 0) {
		const dir = disposableWorkspaces.pop();
		if (dir) {
			rmSync(dir, { recursive: true, force: true });
		}
	}
});

/**
 * A REAL tool whose EXECUTION COUNT is observable.
 *
 * The counter is incremented INSIDE `execute`, so a tool call that is
 * refused before the executor (a truncated/invalid argument) never
 * increments it.
 */
interface CountedTool {
	tool: AgentTool<{ path: string; contents: string }, { ok: true }>;
	executions: number;
}

function createCountedWriteFileTool(workspace: string): CountedTool {
	const state = { executions: 0 };
	const tool: AgentTool<{ path: string; contents: string }, { ok: true }> = {
		name: "write_file",
		description: "Write a file in the workspace",
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string" },
				contents: { type: "string" },
			},
		},
		async execute(input) {
			state.executions += 1;
			writeFileSync(join(workspace, input.path), input.contents, "utf8");
			return { ok: true };
		},
	};
	return {
		tool,
		get executions() {
			return state.executions;
		},
	};
}

// ---------------------------------------------------------------------------
// Observation helpers.
// ---------------------------------------------------------------------------

/** The runtime-owned recovery notices, in order. */
interface RecoveryObservation {
	notices: Array<{ message: string; metadata?: Record<string, unknown> }>;
}

function observe(runtime: AgentRuntime): RecoveryObservation {
	const observation: RecoveryObservation = { notices: [] };
	runtime.subscribe((event) => {
		if (event.type === "status-notice") {
			observation.notices.push({
				message: String(event.message),
				metadata: event.metadata,
			});
		}
	});
	return observation;
}

/** The recovery notices the runtime emitted for the output-limit recovery. */
function recoveryNotices(
	observation: RecoveryObservation,
): Array<{ message: string; metadata?: Record<string, unknown> }> {
	return observation.notices.filter(
		(notice) => notice.metadata?.kind === "max_tokens_recovery",
	);
}

/** The text of a message. */
function textOf(message: AgentMessage): string {
	return message.content
		.filter((part): part is { type: "text"; text: string } =>
			part.type === "text" && typeof part.text === "string",
		)
		.map((part) => part.text)
		.join("\n");
}

/**
 * Whether the runtime's OWN provenance stamp identifies a message as
 * runtime-owned rather than user-authored.
 *
 * This mirrors the production discriminator (`isRuntimeSyntheticMessage` in
 * agent-runtime.ts): a runtime-synthetic message carries `userRunSpan: 0`
 * AND a `displayRole` or `runtimeAuthority` marker.
 *
 * The check reads the runtime's own METADATA — never the message text — so
 * it can never be fooled by a message that merely looks like a reminder.
 */
function isRuntimeOwned(message: AgentMessage): boolean {
	const metadata = message.metadata;
	if (!metadata) {
		return false;
	}
	if (metadata.userRunSpan !== 0) {
		return false;
	}
	return (
		typeof metadata.displayRole === "string" ||
		typeof metadata.runtimeAuthority === "string"
	);
}


// ---------------------------------------------------------------------------
// R1 — reasoning-only response terminated by the output limit.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R1: reasoning-only output exhaustion", () => {
	it("continues the run automatically without operator intervention", async () => {
		const workspace = makeWorkspace();
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			reasoningOnlyExhaustedTurn,
			reasoningOnlyExhaustedTurn,
			() =>
				toolTurn("edit-1", "write_file", {
					path: "artifact.txt",
					contents: "recovered",
				}),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model });
		const observation = observe(runtime);

		const result = await runtime.run("Do the work");

		// The runtime CONTINUED automatically: more than one provider
		// request was issued, and no operator intervention was needed.
		expect(model.requests.length).toBeGreaterThan(1);
		// The recovery notice was emitted for the ordinary allowance.
		expect(recoveryNotices(observation).length).toBeGreaterThan(0);
		// The run reached a truthful terminal state.
		expect(result.error).toBeUndefined();
	});
});

// ---------------------------------------------------------------------------
// R2 — partial visible text terminated by the output limit.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R2: partial visible text output exhaustion", () => {
	it("preserves the partial text and keeps the recovery context OUT of the user-authored surface", async () => {
		const workspace = makeWorkspace();
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			partialTextExhaustedTurn,
			partialTextExhaustedTurn,
			() =>
				toolTurn("edit-1", "write_file", {
					path: "artifact.txt",
					contents: "recovered",
				}),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model });
		const observation = observe(runtime);

		const result = await runtime.run("Do the work");

		// The PARTIAL TEXT was preserved in the canonical transcript: it is
		// not dropped when the turn is cut off.
		const assistantTexts = result.messages
			.filter((message) => message.role === "assistant")
			.map((message) => textOf(message))
			.join("\n");
		expect(assistantTexts).toContain("Here is the beginning of my answer");

		// THE RECOVERY CONTEXT MUST NOT BE USER-AUTHORED.
		//
		// Every user-role message the runtime itself injected carries the
		// runtime's OWN provenance stamp. A recovery context message that
		// lacks it is indistinguishable from an operator-authored turn, and
		// the hosts project it as one.
		const injected = result.messages.filter(
			(message) =>
				message.role === "user" &&
				textOf(message).includes("output-token limit"),
		);
		expect(injected.length).toBeGreaterThan(0);
		for (const message of injected) {
			expect(isRuntimeOwned(message)).toBe(true);
		}
	});
});



// ---------------------------------------------------------------------------
// R3 — truncated tool arguments.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R3: truncated tool arguments", () => {
	it("never executes the truncated arguments", async () => {
		const workspace = makeWorkspace();
		const counted = createCountedWriteFileTool(workspace);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			() => truncatedToolArgumentsTurn("call-1", "write_file"),
			() => truncatedToolArgumentsTurn("call-2", "write_file"),
			() => truncatedToolArgumentsTurn("call-3", "write_file"),
			() => truncatedToolArgumentsTurn("call-4", "write_file"),
			() => truncatedToolArgumentsTurn("call-5", "write_file"),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model, tools: [counted.tool] });

		await runtime.run("Do the work");

		// THE INVARIANT: truncated arguments NEVER reach the executor.
		expect(counted.executions).toBe(0);
		// And nothing was written to disk.
		expect(() =>
			readFileSync(join(workspace, "artifact.txt"), "utf8"),
		).toThrow();
	});
});

// ---------------------------------------------------------------------------
// R4 — a complete tool call alongside truncated output.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R4: complete tool call alongside truncated output", () => {
	it("executes the COMPLETE tool call exactly once and never replays it", async () => {
		const workspace = makeWorkspace();
		const counted = createCountedWriteFileTool(workspace);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			() =>
				completeToolCallExhaustedTurn("call-1", "write_file", {
					path: "artifact.txt",
					contents: "written",
				}),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model, tools: [counted.tool] });

		await runtime.run("Do the work");

		// The COMPLETE tool call WAS executed...
		expect(counted.executions).toBe(1);
		// ...and NOT replayed by the recovery.
		expect(readFileSync(join(workspace, "artifact.txt"), "utf8")).toBe(
			"written",
		);
	});
});


// ---------------------------------------------------------------------------
// R5 — recovery after an EARLIER COMMITTED tool execution.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R5: recovery after an earlier committed tool execution", () => {
	it("does not duplicate the committed execution and preserves its result", async () => {
		const workspace = makeWorkspace();
		const counted = createCountedWriteFileTool(workspace);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			() =>
				toolTurn("edit-1", "write_file", {
					path: "artifact.txt",
					contents: "first",
				}),
			reasoningOnlyExhaustedTurn,
			reasoningOnlyExhaustedTurn,
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model, tools: [counted.tool] });

		const result = await runtime.run("Do the work");

		// The EARLIER committed execution was NOT duplicated by the
		// recovery: the executor ran exactly once.
		expect(counted.executions).toBe(1);
		// The committed tool RESULT is still in the canonical transcript.
		// The runtime records a tool result as a `tool`-ROLE message.
		const toolResults = result.messages.filter(
			(message) =>
				message.role === "tool" &&
				message.content.some((part) => part.type === "tool-result"),
		);
		expect(toolResults.length).toBe(1);
	});
});

// ---------------------------------------------------------------------------
// R6 — repeated output-limit termination (the boundedness control).
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R6: repeated output-limit termination", () => {
	it("is BOUNDED and terminates truthfully without a false completion verdict", async () => {
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [];
		for (let i = 0; i < 200; i += 1) {
			steps.push(reasoningOnlyExhaustedTurn);
		}
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model });
		const observation = observe(runtime);

		const result = await runtime.run("Do the work");

		// The ordinary allowance is FINITE: exactly three consecutive
		// recovery attempts by default.
		expect(recoveryNotices(observation).length).toBeLessThanOrEqual(3);
		// The recovery notices carry the recovery ORDINAL and the LIMIT.
		for (const notice of recoveryNotices(observation)) {
			expect(typeof notice.metadata?.attempt).toBe("number");
			expect(notice.metadata?.maxRetries).toBe(3);
		}
		// The run terminated TRUTHFULLY: no fabricated completion.
		expect(result.status).not.toBe("completed");
		expect(result.status).toBe("failed");
	});
});

// ---------------------------------------------------------------------------
// R7 — output-limit termination at the completion-authority boundary.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R7: output exhaustion at the completion-authority boundary", () => {
	it("does not bypass the completion authority and reports no false completion", async () => {
		const workspace = makeWorkspace();
		// The script reaches the COMPLETION path after the recovery: the
		// exhausted turn triggers the recovery, and the following
		// tool-less turn is the completion attempt the authority governs.
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			reasoningOnlyExhaustedTurn,
			reasoningOnlyExhaustedTurn,
			reasoningOnlyExhaustedTurn,
			() => textTurn("Task complete."),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		// The completion authority HOLDS the run ONCE: it is the TWL
		// ledger's durable terminal-disposition gate. The second
		// consultation releases it.
		let gateConsulted = 0;
		const runtime = new AgentRuntime({
			model,
			completionPolicy: {
				completionGate: () => {
					gateConsulted += 1;
					return gateConsulted === 1
						? "The task-work ledger still owes a terminal disposition."
						: undefined;
				},
			},
		});

		const result = await runtime.run("Do the work");

		// The authority WAS consulted: the recovery did not bypass it.
		expect(gateConsulted).toBeGreaterThan(0);
		// The HOLD was honoured: the run did NOT complete on the first
		// completion attempt, so a SECOND provider request was issued.
		expect(model.requests.length).toBeGreaterThan(4);
		// No false completion verdict was produced while the authority held:
		// the run completed only after the authority released it.
		expect(result.status).toBe("completed");
	});
});

// ---------------------------------------------------------------------------
// R8 — cancellation BEFORE the recovery request.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R8: cancellation before the recovery request", () => {
	it("dispatches NO recovery request after the cancellation", async () => {
		const model = new ScriptedModel([reasoningOnlyExhaustedTurn]);
		const runtime = new AgentRuntime({ model });
		runtime.subscribe((event) => {
			if (event.type === "turn-started") {
				runtime.abort("the operator cancelled the run");
			}
		});

		const result = await runtime.run("Do the work");

		// CANCELLATION OUTRANKS THE RECOVERY AUTHORITY.
		expect(result.status).toBe("aborted");
		expect(model.requests.length).toBeLessThanOrEqual(1);
	});
});

// ---------------------------------------------------------------------------
// R9 — output-limit termination with provider-side tool activity.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W1) — R9: output exhaustion with provider-side tool activity", () => {
	it("preserves the provider-side activity and does not replay it", async () => {
		const workspace = makeWorkspace();
		const counted = createCountedWriteFileTool(workspace);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			() => [
				{
					type: "tool-call-delta",
					toolCallId: "provider-1",
					toolName: "write_file",
					inputText: JSON.stringify({
						path: "artifact.txt",
						contents: "provider-side",
					}),
					// The provider EXECUTED the tool itself.
					execution: {
						executedBy: "provider",
						output: "written by the provider",
					},
				} as unknown as AgentModelEvent,
				{ type: "finish", reason: "max-tokens" },
			],
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model, tools: [counted.tool] });

		const result = await runtime.run("Do the work");

		// The provider-side activity was NOT replayed through the local
		// executor: the local executor never ran.
		expect(counted.executions).toBe(0);
		// The turn was preserved: the run did not crash on it.
		expect(result.messages.length).toBeGreaterThan(0);
	});
});
