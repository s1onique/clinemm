/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W0) — THE RECOVERY
 * LIFECYCLE CONSERVATION WITNESS.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 *   L1  Every ADMITTED recovery attempt is settled EXACTLY ONCE, and the
 *       settlement is causally correlated with its admission (same ordinal).
 *   L2  An admitted recovery that is ITSELF exhausted is settled as
 *       "exhausted" BEFORE the next recovery is admitted — the outstanding
 *       attempt identity is never overwritten without a settlement.
 *   L3  The FINAL admitted recovery, whose exhaustion ends the run, is
 *       settled as "exhausted" — the run does not end with an unsettled
 *       admission.
 *   L4  A cancellation while a recovery is OUTSTANDING settles it as
 *       "cancelled".
 *   L5  A successful recovery after AUTHORITATIVE PROGRESS is settled as
 *       "recovered".
 *   L6  The conserved usage/cost are carried by the settlement, with a
 *       NONZERO synthetic cost, and the cumulative semantics are preserved.
 *
 * THE SEAM
 * --------
 * The REAL `AgentRuntime` and the REAL telemetry capture seam, driven by a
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

/**
 * A tool-less response terminated by the output limit, with a real cost.
 *
 * The parameter is deliberately NOT the request: the scripted step is
 * invoked with the request, and a cost-shaped parameter would silently
 * receive it.
 */
function exhaustedTurn(): Iterable<AgentModelEvent> {
	return [
		{ type: "reasoning-delta", text: "thinking..." },
		{
			type: "usage",
			usage: { inputTokens: 100, outputTokens: 900, totalCost: 0.5 },
		},
		{ type: "finish", reason: "max-tokens" },
	];
}

function toolTurn(
	toolCallId: string,
	toolName: string,
	input: unknown = {},
	cost = 0.25,
): Iterable<AgentModelEvent> {
	return [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{
			type: "usage",
			usage: { inputTokens: 50, outputTokens: 20, totalCost: cost },
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

function textTurn(text: string): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text },
		{
			type: "usage",
			usage: { inputTokens: 10, outputTokens: 5, totalCost: 0.125 },
		},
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

interface RecoveryReport {
	phase?: string;
	recoveryAttempt?: number;
	recoveryLimit?: number;
	recoveryAdmission?: string;
	recoveryOutcome?: string;
	terminationReason?: string;
	inputTokens?: number;
	outputTokens?: number;
	totalCost?: number;
}

function recoveryReports(
	capture: ReturnType<typeof vi.fn>,
): RecoveryReport[] {
	return capture.mock.calls
		.map(([input]) => input as { properties?: RecoveryReport })
		.filter(
			(input) =>
				input.properties !== undefined &&
				(input as unknown as { event?: string }).event ===
					TASK_MAX_TOKENS_RECOVERY_NUDGE_EVENT,
		)
		.map((input) => ({ ...(input.properties ?? {}) }));
}

/** The ADMISSIONS: the reports that created an attempt identity. */
function admissions(reports: RecoveryReport[]): RecoveryReport[] {
	return reports.filter(
		(report) =>
			report.recoveryAdmission === "admitted" && report.phase === "started",
	);
}

/** The SETTLEMENTS: the reports that closed an admitted attempt. */
function settlements(reports: RecoveryReport[]): RecoveryReport[] {
	return reports.filter(
		(report) =>
			report.recoveryAdmission === "admitted" &&
			report.phase !== undefined &&
			report.phase !== "started",
	);
}

/** The REFUSALS: the reports that never created an attempt identity. */
function refusals(reports: RecoveryReport[]): RecoveryReport[] {
	return reports.filter((report) => report.recoveryAdmission === "refused");
}

// ---------------------------------------------------------------------------
// The disposable workspace and the REAL native tool.
// ---------------------------------------------------------------------------

const disposableWorkspaces: string[] = [];

function makeWorkspace(): string {
	const dir = mkdtempSync(join(tmpdir(), "cline-outputlimit-lifecycle-"));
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

function createCountedWriteFileTool(workspace: string): AgentTool<
	{ path: string; new_text: string },
	{ ok: true }
> {
	return {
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
			writeFileSync(join(workspace, input.path), input.new_text, "utf8");
			return { ok: true };
		},
	};
}

// ---------------------------------------------------------------------------
// L1 — the conservation invariant, asserted for EVERY scenario.
// ---------------------------------------------------------------------------

function expectConservation(reports: RecoveryReport[]): void {
	const admitted = admissions(reports);
	const settled = settlements(reports);

	// Every admission is settled EXACTLY ONCE.
	expect(settled.length).toBe(admitted.length);
	for (const admission of admitted) {
		const matching = settled.filter(
			(report) => report.recoveryAttempt === admission.recoveryAttempt,
		);
		expect(matching.length).toBe(1);
		expect(["recovered", "exhausted", "cancelled"] as string[]).toContain(
			matching[0]?.recoveryOutcome,
		);
		// The settlement is causally correlated with the admission.
		expect(matching[0]?.recoveryLimit).toBe(admission.recoveryLimit);
		expect(matching[0]?.terminationReason).toBe("max-tokens");
	}
	// No settlement exists without an admission.
	for (const settlement of settled) {
		expect(
			admitted.some(
				(admission) => admission.recoveryAttempt === settlement.recoveryAttempt,
			),
		).toBe(true);
	}
	// A refusal never masquerades as an admission or a settlement.
	for (const refusal of refusals(reports)) {
		expect(refusal.phase).toBe("refused");
		expect(refusal.recoveryOutcome).not.toBe("recovered");
	}
}

// ---------------------------------------------------------------------------
// L2 — an admitted recovery that is itself exhausted.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W0) — L2", () => {
	it("settles the exhausted attempt BEFORE the next recovery is admitted", async () => {
		const workspace = makeWorkspace();
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [
			exhaustedTurn,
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
			tools: [createCountedWriteFileTool(workspace)],
		});

		await runtime.run("Do the work");

		const reports = recoveryReports(capture);
		expectConservation(reports);

		const admitted = admissions(reports);
		expect(admitted.map((report) => report.recoveryAttempt)).toEqual([1, 2]);
		// The FIRST attempt was itself exhausted, and it was settled BEFORE
		// the second attempt was admitted.
		const firstSettlementIndex = reports.findIndex(
			(report) =>
				report.recoveryAdmission === "admitted" &&
				report.recoveryAttempt === 1 &&
				report.phase !== "started",
		);
		const secondAdmissionIndex = reports.findIndex(
			(report) =>
				report.recoveryAdmission === "admitted" &&
				report.recoveryAttempt === 2 &&
				report.phase === "started",
		);
		expect(firstSettlementIndex).toBeGreaterThanOrEqual(0);
		expect(secondAdmissionIndex).toBeGreaterThanOrEqual(0);
		expect(firstSettlementIndex).toBeLessThan(secondAdmissionIndex);
		expect(reports[firstSettlementIndex]?.recoveryOutcome).toBe("exhausted");
	});
});

// ---------------------------------------------------------------------------
// L3 — the final admitted recovery, whose exhaustion ends the run.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W0) — L3", () => {
	it("settles the last admitted attempt when its exhaustion ends the run", async () => {
		const workspace = makeWorkspace();
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [exhaustedTurn, exhaustedTurn, exhaustedTurn, exhaustedTurn];
		const model = new ScriptedModel(steps);
		const { telemetry, capture } = createTelemetryMock();
		const runtime = new AgentRuntime({
			model,
			telemetry,
			tools: [createCountedWriteFileTool(workspace)],
		});

		const result = await runtime.run("Do the work");

		const reports = recoveryReports(capture);
		expectConservation(reports);
		// The run ended on the output limit, and the admitted attempts were
		// ALL settled.
		expect(result.status).toBe("failed");
		const admitted = admissions(reports);
		expect(admitted.length).toBe(3);
		const settled = settlements(reports);
		expect(settled.map((report) => report.recoveryAttempt)).toEqual([1, 2, 3]);
		expect(
			settled.every((report) => report.recoveryOutcome === "exhausted"),
		).toBe(true);
	});
});

// ---------------------------------------------------------------------------
// L4 — cancellation while a recovery is outstanding.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W0) — L4", () => {
	it("settles the outstanding attempt as cancelled", async () => {
		const workspace = makeWorkspace();
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [exhaustedTurn, exhaustedTurn];
		const model = new ScriptedModel(steps);
		const { telemetry, capture } = createTelemetryMock();
		const runtime = new AgentRuntime({
			model,
			telemetry,
			tools: [createCountedWriteFileTool(workspace)],
		});
		// The operator cancels while the first recovery is OUTSTANDING: the
		// cancellation lands after the recovery was admitted and before the
		// recovery round could make progress.
		runtime.subscribe((event) => {
			if (event.type === "turn-started" && event.iteration === 2) {
				runtime.abort("the operator cancelled the run");
			}
		});

		const result = await runtime.run("Do the work");

		const reports = recoveryReports(capture);
		expectConservation(reports);
		expect(result.status).toBe("aborted");
		const settled = settlements(reports);
		expect(settled.length).toBe(1);
		expect(settled[0]?.recoveryAttempt).toBe(1);
		expect(settled[0]?.recoveryOutcome).toBe("cancelled");
	});
});

// ---------------------------------------------------------------------------
// L5 + L6 — the successful recovery, and the conserved usage/cost.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 (W0) — L5/L6", () => {
	it("settles the successful attempt as recovered and conserves the usage/cost", async () => {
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
		const { telemetry, capture } = createTelemetryMock();
		const runtime = new AgentRuntime({
			model,
			telemetry,
			tools: [createCountedWriteFileTool(workspace)],
		});

		const result = await runtime.run("Do the work");

		const reports = recoveryReports(capture);
		expectConservation(reports);
		const settled = settlements(reports);
		expect(settled.length).toBe(1);
		expect(settled[0]?.recoveryOutcome).toBe("recovered");
		expect(settled[0]?.recoveryAttempt).toBe(1);
		// The conserved usage is CUMULATIVE: the exhausted round AND the
		// recovery round are both accounted.
		expect(settled[0]?.inputTokens).toBe(150);
		expect(settled[0]?.outputTokens).toBe(920);
		// The conserved cost is NONZERO.
		expect(settled[0]?.totalCost).toBeGreaterThan(0);
		// And the run's own accounting agrees.
		expect(result.usage.totalCost).toBeGreaterThan(0);
	});
});
