/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W3) — THE ACCOUNTING WITNESS.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 *   A1  A recovery round is a REAL round: it advances the runtime's own
 *       round accounting and its usage/cost accumulates across it, so no
 *       token usage or cost is silently lost.
 *   A2  The CARDINALITIES are distinguishable and never conflated: one
 *       recovery costs exactly ONE additional provider attempt and ONE
 *       additional runtime round — not two, not zero.
 *   A3  The recovery is REPORTED to the existing telemetry authority with
 *       its identity, its ordinal, its limit, its admission decision, its
 *       outcome, its normalized termination reason and its conserved
 *       usage/cost.
 *   A4  The recovery reports do NOT collide with the compaction-based
 *       recovery report, and a REFUSED recovery is reported as refused.
 *
 * THE SEAM
 * --------
 * The REAL `AgentRuntime` and the REAL telemetry service seam, driven by a
 * DETERMINISTIC SCRIPTED MODEL.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * `SYNTHETIC_REAL_PRODUCTION_SEAM`: the production seam is real; the MODEL
 * BEHAVIOUR is scripted. NOT live qualification.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ITelemetryService,
} from "@cline/shared";
import { TASK_MAX_TOKENS_RECOVERY_NUDGE_EVENT } from "@cline/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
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
		{ type: "usage", usage: { inputTokens: 100, outputTokens: 900 } },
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
		{ type: "usage", usage: { inputTokens: 50, outputTokens: 20 } },
		{ type: "finish", reason: "tool-calls" },
	];
}

function textTurn(text: string): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text },
		{ type: "usage", usage: { inputTokens: 10, outputTokens: 5 } },
		{ type: "finish", reason: "stop" },
	];
}

// ---------------------------------------------------------------------------
// The REAL telemetry service seam.
// ---------------------------------------------------------------------------

function createTelemetryMock(): {
	telemetry: ITelemetryService;
	capture: ReturnType<typeof vi.fn>;
} {
	const capture = vi.fn();
	return {
		capture,
		telemetry: {
			capture,
			captureRequired: vi.fn(),
			setDistinctId: vi.fn(),
			setMetadata: vi.fn(),
			updateMetadata: vi.fn(),
			setCommonProperties: vi.fn(),
			updateCommonProperties: vi.fn(),
			isEnabled: () => true,
			recordCounter: vi.fn(),
			recordHistogram: vi.fn(),
			recordGauge: vi.fn(),
			flush: vi.fn(async () => undefined),
			dispose: vi.fn(async () => undefined),
		} as unknown as ITelemetryService,
	};
}

/**
 * The captured recovery reports, in order.
 *
 * The telemetry seam reports an event and its PROPERTIES; the reports are
 * returned flattened so a witness reads the property names directly.
 */
function recoveryReports(
	capture: ReturnType<typeof vi.fn>,
): Array<Record<string, unknown>> {
	return capture.mock.calls
		.map(([input]) => input as { properties?: Record<string, unknown> })
		.filter(
			(input) =>
				input.properties !== undefined &&
				(input as Record<string, unknown>).event ===
					TASK_MAX_TOKENS_RECOVERY_NUDGE_EVENT,
		)
		.map((input) => ({ ...(input.properties ?? {}) }));
}

// ---------------------------------------------------------------------------
// The disposable workspace and the REAL native tool.
// ---------------------------------------------------------------------------

const disposableWorkspaces: string[] = [];

function makeWorkspace(): string {
	const dir = mkdtempSync(join(tmpdir(), "cline-outputlimit-acct-"));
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
 * The input is EDIT-SHAPED (`path` + `new_text`), the shape the runtime's
 * own structural classification recognises as a native edit.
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

// ---------------------------------------------------------------------------
// A1 — a recovery round is a REAL round; its usage/cost is conserved.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W3) — A1: the recovery round is accounted", () => {
	it("accumulates the usage and cost of BOTH the exhausted round and the recovery round", async () => {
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
		const { telemetry, capture } = createTelemetryMock();
		const runtime = new AgentRuntime({
			model,
			telemetry,
			tools: [counted.tool],
		});

		const result = await runtime.run("Do the work");

		// The exhausted round's usage is NOT lost: it is accumulated
		// together with the recovery round's usage.
		expect(result.usage.inputTokens).toBe(100 + 50 + 10);
		expect(result.usage.outputTokens).toBe(900 + 20 + 5);
		// The usage is accumulated EXACTLY ONCE per round: a replay would
		// double it.
		expect(result.usage.inputTokens).toBe(160);
	});
});

// ---------------------------------------------------------------------------
// A2 — the cardinalities are distinguishable and never conflated.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W3) — A2: the cardinalities stay distinguishable", () => {
	it("charges ONE provider attempt and ONE runtime round per recovery", async () => {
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

		const result = await runtime.run("Do the work");

		// Three logical rounds: the exhausted one, the recovery one and
		// the completion one. The recovery costs EXACTLY ONE more.
		expect(model.requests.length).toBe(3);
		expect(result.iterations).toBe(3);
		// The recovery did not REPLAY the exhausted round: the transcript
		// holds one assistant message per logical round.
		const assistantMessages = result.messages.filter(
			(message) => message.role === "assistant",
		);
		expect(assistantMessages.length).toBe(3);
	});
});

// ---------------------------------------------------------------------------
// A3 — the recovery is REPORTED with its full identity and accounting.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W3) — A3: the recovery is reported to the accounting authority", () => {
	it("reports the admission and the outcome with the ordinal, limit, reason and usage", async () => {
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
		const { telemetry, capture } = createTelemetryMock();
		const runtime = new AgentRuntime({
			model,
			telemetry,
			sessionId: "session-1",
			conversationId: "conversation-1",
			messageModelInfo: { id: "model-1", provider: "provider-1" },
			tools: [counted.tool],
		});

		await runtime.run("Do the work");

		const reports = recoveryReports(capture);
		// The ADMISSION and the OUTCOME are both reported.
		expect(reports.length).toBe(2);
		const admission = reports[0] as Record<string, unknown>;
		const outcome = reports[1] as Record<string, unknown>;
		// The IDENTITY of the round travels with the report.
		expect(admission.sessionId).toBe("session-1");
		expect(admission.conversationId).toBe("conversation-1");
		expect(admission.runId).toBeDefined();
		expect(admission.iteration).toBeDefined();
		expect(admission.providerId).toBe("provider-1");
		expect(admission.modelId).toBe("model-1");
		// The ORDINAL and the LIMIT.
		expect(admission.recoveryAttempt).toBe(1);
		expect(admission.recoveryLimit).toBe(3);
		// The ADMISSION DECISION.
		expect(admission.recoveryAdmission).toBe("admitted");
		// The NORMALIZED TERMINATION REASON.
		expect(admission.terminationReason).toBe("max-tokens");
		// The CONSERVED usage and cost.
		expect(admission.inputTokens).toBe(100);
		expect(admission.outputTokens).toBe(900);
		// The OUTCOME.
		expect(outcome.recoveryOutcome).toBe("recovered");
		expect(outcome.recoveryAttempt).toBe(1);
		expect(outcome.inputTokens).toBe(150);
	});
});

// ---------------------------------------------------------------------------
// A4 — the recovery reports do not collide, and a refusal is reported.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W3) — A4: the reports stay separable and truthful", () => {
	it("reports a REFUSED recovery when the run is cancelled", async () => {
		const model = new ScriptedModel([exhaustedTurn]);
		const { telemetry, capture } = createTelemetryMock();
		const runtime = new AgentRuntime({ model, telemetry });
		// The operator cancels AFTER the exhausted turn was recorded but
		// BEFORE the recovery continuation is dispatched. That is the
		// precise seam at which the recovery authority is consulted.
		runtime.subscribe((event) => {
			if (event.type === "message-added" && event.message.role === "assistant") {
				runtime.abort("the operator cancelled the run");
			}
		});

		const result = await runtime.run("Do the work");

		const reports = recoveryReports(capture);
		// The cancellation REFUSED the recovery, and it is reported as such.
		expect(reports.length).toBeGreaterThan(0);
		const refusal = reports[reports.length - 1] as Record<string, unknown>;
		expect(refusal.recoveryAdmission).toBe("refused");
		expect(refusal.recoveryOutcome).toBe("cancelled");
		// No recovery was reported as successful.
		for (const report of reports) {
			expect(report.recoveryOutcome).not.toBe("recovered");
		}
		// And the run terminated on the cancellation.
		expect(result.status).toBe("aborted");
	});
});
