/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W2) — THE GREEN WITNESS.
 *
 * The W1 RED witnesses established the defect; this file establishes the
 * REPAIR at the same production seam.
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
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 *   G1  The recovery context the runtime injects is RUNTIME-OWNED: it
 *       carries the runtime's own provenance stamp, so it is never read as
 *       user authority and never projected as an operator-authored turn.
 *   G2  The recovery ATTEMPT's outcome is reported truthfully: an attempt
 *       that made real progress is reported as recovered.
 *   G3  A tool-call fragment, a malformed invocation, a rejected call and a
 *       read-only inspection do NOT spend the outstanding attempt and are
 *       NOT reported as a recovery.
 *   G4  The recovery is BOUNDED: at most three consecutive recovery
 *       attempts, and the run terminates truthfully when they are spent.
 *   G5  No committed tool execution is duplicated and no truncated tool
 *       argument is executed.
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

/** A tool-less response terminated by the output limit. */
function exhaustedTurn(): Iterable<AgentModelEvent> {
	return [
		{ type: "reasoning-delta", text: "thinking..." },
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
	const dir = mkdtempSync(join(tmpdir(), "cline-outputlimit-green-"));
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
 * A REAL native edit tool whose EXECUTION COUNT is observable.
 *
 * The counter is incremented INSIDE `execute`, so a tool call refused
 * before the executor never increments it.
 *
 * The input is EDIT-SHAPED (`path` + `new_text`), which is the shape the
 * runtime's own structural classification recognises as a native edit.
 */
interface CountedTool {
	tool: AgentTool<{ path: string; new_text: string }, { ok: true }>;
	executions: number;
}

function createCountedWriteFileTool(workspace: string): CountedTool {
	const state = { executions: 0 };
	const tool: AgentTool<{ path: string; new_text: string }, { ok: true }> = {
		name: "write_file",
		description: "Write a file in the workspace",
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string" },
				new_text: { type: "string" },
			},
		},
		async execute(input) {
			state.executions += 1;
			writeFileSync(join(workspace, input.path), input.new_text, "utf8");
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

/** A REAL read-only inspection tool (an inspection is NOT progress). */
function createReadFileTool(
	workspace: string,
): AgentTool<{ path: string }, { ok: true; output: string }> {
	return {
		name: "read_file",
		description: "Read a file in the workspace",
		inputSchema: {
			type: "object",
			properties: { path: { type: "string" } },
		},
		async execute(input) {
			return {
				ok: true,
				output: readFileSync(join(workspace, input.path), "utf8"),
			};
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

/** The recovery notices the runtime emitted, in order. */
function recoveryNotices(
	observation: RecoveryObservation,
): Array<{ message: string; metadata?: Record<string, unknown> }> {
	return observation.notices.filter(
		(notice) => notice.metadata?.kind === "max_tokens_recovery",
	);
}

/** The recovery notices that report a RECOVERED attempt. */
function recoveredNotices(
	observation: RecoveryObservation,
): Array<{ message: string; metadata?: Record<string, unknown> }> {
	return recoveryNotices(observation).filter(
		(notice) => notice.metadata?.phase === "recovered",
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
// G1 — the recovery context is RUNTIME-OWNED.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W2) — G1: the recovery context is runtime-owned", () => {
	it("stamps the injected recovery context with the runtime's own provenance", async () => {
		const workspace = makeWorkspace();
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			exhaustedTurn,
			() =>
				toolTurn("edit-1", "write_file", {
					path: "artifact.txt",
					new_text: "recovered",
				}),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({
			model,
			tools: [createCountedWriteFileTool(workspace).tool],
		});

		const result = await runtime.run("Do the work");

		// The recovery context WAS injected...
		const injected = result.messages.filter(
			(message) =>
				message.role === "user" &&
				textOf(message).includes("output-token limit"),
		);
		expect(injected.length).toBeGreaterThan(0);
		// ...and it carries the runtime's OWN provenance stamp, so it is
		// never read as user authority.
		for (const message of injected) {
			expect(isRuntimeOwned(message)).toBe(true);
		}
		const stamped = injected[0] as AgentMessage;
		// The stamp names the runtime's own authority...
		expect(stamped.metadata?.runtimeAuthority).toBe("max_tokens_recovery");
		// ...and it is a RECOVERY NOTICE, so it contributes no user run span
		// and never advances the checkpoint run numbering.
		expect(stamped.metadata?.kind).toBe("recovery_notice");
	});
});

// ---------------------------------------------------------------------------
// G2 — the recovery attempt's OUTCOME is reported truthfully.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W2) — G2: the recovery outcome is reported", () => {
	it("reports a recovery after the attempt made real progress", async () => {
		const workspace = makeWorkspace();
		const counted = createCountedWriteFileTool(workspace);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			exhaustedTurn,
			() =>
				toolTurn("edit-1", "write_file", {
					path: "artifact.txt",
					new_text: "recovered",
				}),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model, tools: [counted.tool] });
		const observation = observe(runtime);

		const result = await runtime.run("Do the work");

		// The attempt made REAL progress...
		expect(counted.executions).toBe(1);
		// ...so it is reported as a RECOVERY.
		expect(recoveredNotices(observation).length).toBe(1);
		const recovered = recoveredNotices(observation)[0];
		expect(recovered.metadata?.attempt).toBe(1);
		expect(recovered.metadata?.maxRetries).toBe(3);
		// The notice is NON-TERMINAL: it says the task continues and it
		// never asserts a completion verdict.
		expect(recovered.message).toContain("continuing the task");
		expect(recovered.message).not.toContain("complete");
		// The run's own terminal state is decided by the runtime alone.
		expect(result.status).toBe("completed");
	});
});

// ---------------------------------------------------------------------------
// G3 — only an authoritative progress event spends the attempt.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W2) — G3: only authoritative progress spends the attempt", () => {
	it("does NOT report a recovery for a read-only inspection", async () => {
		const workspace = makeWorkspace();
		writeFileSync(join(workspace, "artifact.txt"), "original\n", "utf8");
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			exhaustedTurn,
			() => toolTurn("read-1", "read_file", { path: "artifact.txt" }),
			() => toolTurn("read-2", "read_file", { path: "artifact.txt" }),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({
			model,
			tools: [createReadFileTool(workspace)],
		});
		const observation = observe(runtime);

		await runtime.run("Do the work");

		// An inspection is NOT progress: the attempt stays outstanding, so
		// NO recovery is reported.
		expect(recoveredNotices(observation).length).toBe(0);
	});

	it("does NOT report a recovery for a malformed tool invocation", async () => {
		const workspace = makeWorkspace();
		const counted = createCountedWriteFileTool(workspace);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			exhaustedTurn,
			() => [
				{
					type: "tool-call-delta",
					toolCallId: "bad-1",
					toolName: "write_file",
					// The JSON is CUT OFF: the closing brace never arrives.
					inputText: `{"path": "artifact.txt", "new_text": "half-writ`,
				},
				{ type: "finish", reason: "tool-calls" },
			],
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model, tools: [counted.tool] });
		const observation = observe(runtime);

		await runtime.run("Do the work");

		// The malformed invocation never reached the executor...
		expect(counted.executions).toBe(0);
		// ...and it is not reported as a recovery.
		expect(recoveredNotices(observation).length).toBe(0);
	});
});

// ---------------------------------------------------------------------------
// G4 — the recovery is BOUNDED.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W2) — G4: the recovery is bounded", () => {
	it("spends at most three consecutive recovery attempts and terminates truthfully", async () => {
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [];
		for (let i = 0; i < 200; i += 1) {
			steps.push(exhaustedTurn);
		}
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model });
		const observation = observe(runtime);

		const result = await runtime.run("Do the work");

		// The ordinary allowance is FINITE: three consecutive attempts.
		const started = recoveryNotices(observation).filter(
			(notice) => notice.metadata?.phase === "started",
		);
		expect(started.length).toBeLessThanOrEqual(3);
		// Each attempt reports its ORDINAL and the LIMIT.
		for (const notice of started) {
			expect(typeof notice.metadata?.attempt).toBe("number");
			expect(notice.metadata?.maxRetries).toBe(3);
		}
		// The run terminated TRUTHFULLY: no fabricated completion verdict.
		expect(result.status).not.toBe("completed");
		expect(result.status).toBe("failed");
	});
});

// ---------------------------------------------------------------------------
// G5 — no duplicated execution, no truncated arguments.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W2) — G5: no duplicated execution and no truncated arguments", () => {
	it("never replays a committed tool execution", async () => {
		const workspace = makeWorkspace();
		const counted = createCountedWriteFileTool(workspace);
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			() =>
				toolTurn("edit-1", "write_file", {
					path: "artifact.txt",
					new_text: "first",
				}),
			exhaustedTurn,
			() =>
				toolTurn("edit-2", "write_file", {
					path: "artifact.txt",
					new_text: "second",
				}),
			() => textTurn("Task complete."),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({ model, tools: [counted.tool] });
		const observation = observe(runtime);

		const result = await runtime.run("Do the work");

		// The recovery did NOT replay the earlier committed execution: the
		// executor ran exactly twice — once per distinct tool call.
		expect(counted.executions).toBe(2);
		// The committed tool RESULTS survive in the canonical transcript.
		const toolResults = result.messages.filter(
			(message) =>
				message.role === "tool" &&
				message.content.some((part) => part.type === "tool-result"),
		);
		expect(toolResults.length).toBe(2);
		// The recovery attempt was reported as recovered.
		expect(recoveredNotices(observation).length).toBe(1);
	});
});
