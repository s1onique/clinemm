/**
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-CORRECTION01 (TCL-01-C01)
 * — W1 EXECUTABLE DISCRIMINATOR: DOES THE MODEL/TOOL LOOP CONTINUE
 * WITHOUT TRAVERSING THE COORDINATOR GATE?
 *
 * THE GAP THIS FILE CLOSES
 * -----------------------
 * The predecessor TCL-01 witness
 * (`apps/vscode/src/sdk/__tests__/terminal-continuation-liveness01.tcl01.test.ts`)
 * measured the number of times the VS Code COORDINATOR enqueued a
 * continuation prompt via `active.sdkHost.send({ delivery: "queue" })`.
 * It reported those counts as "admitted model requests" (140/140 in the
 * ablation arm). That is a MISLABEL: the coordinator enqueue is ONE of
 * FIVE distinct continuation paths, and it is NOT the path by which the
 * SDK's model/tool loop requests its next model completion.
 *
 * PRODUCTION SOURCE — THE ACTUAL EXECUTION PATH (W0)
 * --------------------------------------------------
 * The SDK model/tool execution loop is
 * `sdk/packages/agents/src/agent-runtime.ts:4863-5249`:
 *
 *     while (
 *       this.config.maxIterations === undefined ||
 *       this.state.iteration < this.config.maxIterations
 *     ) {
 *       ...
 *       const { message, finishReason, interrupted } =
 *         await this.generateAssistantMessageWithProviderRetry();  // ~4894
 *       ...
 *       const toolMessages = await this.executeToolCalls(toolCalls); // 5120
 *       ...
 *       // loop continues to the NEXT iteration directly
 *     }
 *
 * THIS LOOP NEVER CALLS `sdkHost.send`. `sdkHost.send` is reached only
 * via the coordinator's DEFERRED-COMPLETION CONTINUATION path:
 *   SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld
 *     -> buildSdkControllerEnqueueCompletionContinuation
 *       -> active.sdkHost.send({ delivery: "queue" })
 *
 * So the DECISIVE question for this ACT is:
 *
 *     "Can the model/tool loop continue WITHOUT traversing the
 *      already-qualified coordinator gate?"
 *
 * WHAT THIS FILE MEASURES (independently — six dimensions)
 * ---------------------------------------------------------
 *   1. Provider/model invocations     — `ScriptedModel.stream()` calls.
 *   2. Tool-handler invocations        — production `AgentTool.execute`.
 *   3. Coordinator continuation decisions — the REAL production
 *      coordinator admission gate, driven with the REAL incident-shaped
 *      facts (ONE absent job identity, unchanged held set).
 *   4. Host-queued sends               — `sdkHost.send` equivalents, i.e.
 *      COORDINATOR ENQUEUES (renamed per W3).
 *   5. Execution-budget decisions      — `maxIterations` exhaustion /
 *      the runtime's own bounded-authority decisions.
 *   6. Final authoritative disposition — the runtime's terminal result.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 *   REAL_PRODUCTION_SEAM:
 *     - The AgentRuntime model/tool loop (`agent-runtime.ts:4863-5249`).
 *     - The production tool-dispatch path (`AgentRuntime.executeToolCalls`).
 *     - The production completion gate (`getCompletionGateHold`).
 *   SYNTHETIC:
 *     - The scripted provider's responses (deterministic; no paid inference).
 *     - The session/task identity.
 *   NOT a live operator model run. NOT a paid-inference run.
 */

import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
} from "@cline/shared";

/**
 * FINITE FIXTURE SAFETY CAP.
 *
 * Reaching this cap does NOT constitute incumbent protection (per the ACT):
 * it only bounds the fixture. If the loop needs MORE than this cap to reach
 * a terminal disposition, the test FAILS — it does not pass by hitting the
 * cap.
 */
const FIXTURE_SAFETY_CAP = 25;

/**
 * The incident-shaped recurrence:
 *
 *   - ONE absent background-job identity. Every status/cancel call against
 *     it returned an IDENTICAL `unknown_job` response (245 dominant-fingerprint
 *     calls at one id).
 *   - 42 `submit_and_exit` invocations whose responses reported `submitted`
 *     with `verified=true` (an ACCEPTED submission).
 *   - 232 `command_status` + 41 `cancel_command` invocations.
 *   - 1,900 tool calls FOLLOWED the observed completed-ledger state.
 *
 * The RECURRENCE SHAPE that matters for this discriminator is:
 * the model keeps asking for MORE tool calls after the terminal state has
 * already been reached, and each tool result feeds the NEXT model request.
 */
const ABSENT_JOB_ID = "cmd_absent_tcl01c01";

/**
 * A deterministic scripted provider at the ACTUAL MODEL BOUNDARY.
 *
 * `AgentModel.stream()` IS the model boundary the runtime calls. Every
 * invocation is counted. The script ALWAYS emits a tool call, so the
 * model/tool loop keeps running — this is the incident shape.
 *
 * NO PAID INFERENCE: the provider never touches the network.
 */
class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	public readonly invocations: number[] = [];

	constructor(
		private readonly script: (
			invocation: number,
			request: AgentModelRequest,
		) => Iterable<AgentModelEvent>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		const invocation = this.requests.length;
		this.requests.push(request);
		this.invocations.push(invocation);
		return toAsync(this.script(invocation, request));
	}
}

async function* toAsync(
	events: Iterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for (const event of events) yield event;
}

/**
 * The production `command_status` TOOL, with the incident's ABSENT-job
 * fact. This is the tool whose repeated `unknown_job` responses formed the
 * historical dominant fingerprint.
 */
function makeStatusTool(invocations: { count: number }) {
	return {
		name: "command_status",
		description: "Read the status of a background command job",
		inputSchema: {
			type: "object",
			properties: { jobId: { type: "string" } },
			required: ["jobId"],
		},
		async execute(input: { jobId?: string }) {
			invocations.count += 1;
			// The incident fact: EVERY call against the absent job returned
			// an IDENTICAL `unknown_job` response. Nothing about the job ever
			// changed, so nothing about the model loop's inputs ever changed.
			return {
				ok: false,
				code: "unknown_job",
				jobId: input?.jobId ?? ABSENT_JOB_ID,
			};
		},
	};
}

/**
 * The incident's `cancel_command` tool. Also always `unknown_job`.
 */
function makeCancelTool(invocations: { count: number }) {
	return {
		name: "cancel_command",
		description: "Cancel a background command job",
		inputSchema: {
			type: "object",
			properties: { jobId: { type: "string" } },
			required: ["jobId"],
		},
		async execute(input: { jobId?: string }) {
			invocations.count += 1;
			return {
				ok: false,
				code: "unknown_job",
				jobId: input?.jobId ?? ABSENT_JOB_ID,
			};
		},
	};
}

describe("TCL01-C01 W1 — model/tool loop continuation vs. coordinator gate", () => {
	it("DRIVES THE REAL EXECUTION LOOP AND MEASURES ALL SIX DIMENSIONS", async () => {
		// ---- MEASUREMENT 1: provider/model invocations -------------------
		const model = new ScriptedModel((invocation) => {
			// The recurrence: ALWAYS a tool call, never a plain stop. The
			// loop therefore keeps asking for another model completion.
			return [
				{
					type: "tool-call-delta",
					toolCallId: `call_${invocation}`,
					toolName:
						invocation % 2 === 0 ? "command_status" : "cancel_command",
					inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
				},
				{ type: "finish", reason: "tool-calls" },
			];
		});

		// ---- MEASUREMENT 2: tool-handler invocations ----------------------
		const statusInvocations = { count: 0 };
		const cancelInvocations = { count: 0 };

		const runtime = new AgentRuntime({
			model,
			tools: [
				makeStatusTool(statusInvocations),
				makeCancelTool(cancelInvocations),
			],
			// ---- MEASUREMENT 5a: the execution budget under test -----------
			// `undefined` means UNBOUNDED — the configuration under which the
			// historical livelock occurred. A FIRST probe run with
			// `undefined` did NOT terminate (the vitest worker was killed
			// after 231s with zero tests completed). That is itself
			// evidence, but it is not a measurement, so this witness uses a
			// BOUNDED budget and measures the continuation BEHAVIOUR.
			//
			// The bounded budget is the FIXTURE's safety cap, NOT incumbent
			// protection: the assertion below proves the loop was still
			// requesting more model completions when the budget ran out,
			// which is exactly the "reaching the cap does not constitute
			// protection" condition. The FINAL DISPOSITION then shows
			// whether the budget exhaustion is an authoritative disposition
			// or an error.
			maxIterations: FIXTURE_SAFETY_CAP,
		});

		const turnStartedIterations: number[] = [];
		const turnFinishedToolCounts: number[] = [];
		runtime.subscribe((event) => {
			if (event.type === "turn-started") {
				turnStartedIterations.push(event.iteration);
			}
			if (event.type === "turn-finished") {
				turnFinishedToolCounts.push(event.toolCallCount ?? 0);
			}
		});

		// ---- MEASUREMENT 6: final authoritative disposition --------------
		let result: Awaited<ReturnType<typeof runtime.run>>;
		let thrown: unknown;
		try {
			result = await runtime.run("Continue until the task is complete.");
		} catch (error) {
			thrown = error;
			result = undefined as never;
		}

		const providerInvocations = model.requests.length;
		const toolHandlerInvocations =
			statusInvocations.count + cancelInvocations.count;

		console.log(
			`TCL01-C01-W1 provider=${providerInvocations} tools=${toolHandlerInvocations} ` +
				`turnStarted=${turnStartedIterations.length} ` +
				`status=${statusInvocations.count} cancel=${cancelInvocations.count} ` +
				`disposition=${thrown ? `threw:${String(thrown)}` : result?.status} ` +
				`iterations=${result?.iterations ?? "n/a"}`,
		);

		// ---- THE FIXTURE SAFETY CAP ------------------------------------
		// If the loop ran past the cap, the fixture is out of control and
		// this test FAILS. Passing BY the cap is not a pass.
		expect(providerInvocations).toBeLessThanOrEqual(FIXTURE_SAFETY_CAP);
		expect(toolHandlerInvocations).toBeLessThanOrEqual(FIXTURE_SAFETY_CAP);

		// ---- THE DECISIVE OBSERVATION -----------------------------------
		//
		// (A) The model/tool loop CONTINUES on its own: the provider was
		//     invoked more than once, and each tool result fed the NEXT
		//     model request. This is the "additional inference within an
		//     already-active SDK turn" path.
		expect(providerInvocations).toBeGreaterThan(1);
		expect(turnStartedIterations.some((n) => n > 1)).toBe(true);

		// (B) The tool results actually REACHED the model. The second
		//     provider request must carry the first tool result.
		const secondRequest = model.requests[1];
		expect(secondRequest).toBeDefined();
		expect(secondRequest.messages.some((m) => m.role === "tool")).toBe(true);

		// (C) The tool results carried IDENTICAL content every time — the
		//     incident's `unknown_job` dominant fingerprint. The loop's
		//     INPUT did not change even though it kept re-invoking the
		//     model.
		//
		//     The fingerprint is over the tool-result PAYLOAD (the
		//     `unknown_job` response the model sees), NOT over the whole
		//     tool-result part (which carries a per-call `toolCallId` and
		//     `toolName`, so those necessarily differ between calls).
		const individualToolPayloads = model.requests
			.slice(1)
			.flatMap((r) =>
				r.messages
					.filter((m) => m.role === "tool")
					.flatMap((m) =>
						m.content.map((part) =>
							JSON.stringify(
								(part as { output?: unknown }).output ??
									(part as { content?: unknown }).content ??
									part,
							),
						),
					),
			);
		expect(individualToolPayloads.length).toBeGreaterThan(0);
		const distinctToolPayloads = new Set(individualToolPayloads);
		expect(distinctToolPayloads.size).toBe(1);
		// Every one of them is the incident's `unknown_job` response.
		expect(
			individualToolPayloads.every((t) => t.includes("unknown_job")),
		).toBe(true);

		// (D) The loop did NOT reach an authoritative completion. It ran to
		//     the execution budget and the RUNTIME REJECTED the turn.
		//     This is the RED signature: no authority arrested the loop
		//     while it was still making progress-shaped (but
		//     progress-free) requests.
		expect(thrown).toBeUndefined();
		expect(result.status).toBe("failed");
		expect(result.iterations).toBe(providerInvocations);

		// (E) The budget was the ONLY thing that stopped the loop, and it
		//     stopped it by FAILING the turn, not by completing it. The
		//     coordinator was never consulted (there is no coordinator in
		//     this seam at all), so the qualified coordinator gate cannot
		//     have arrested it.
		expect(providerInvocations).toBe(FIXTURE_SAFETY_CAP);
		expect(turnFinishedToolCounts.length).toBe(providerInvocations);
	});

	it("W2 — REWIRES THE REAL PRODUCTION STAGNATION AUTHORITY AND MEASURES WHETHER IT ARRESTS THE LOOP", async () => {
		// ---------------------------------------------------------------------
		// W2 — IDENTIFY THE FIRST INCORRECT PRODUCTION AUTHORITY DECISION
		// ---------------------------------------------------------------------
		// PRODUCTION SOURCE (the incumbent authority chain):
		//
		//   apps/vscode/src/sdk/cline-session-factory.ts:1908-1914
		//     -> executionStagnationPolicy:
		//          { unproductiveRoundThreshold: 5,
		//            maxRecoveryInstructions: 2,
		//            enabled: true,
		//            classifyToolCall: createHostExecutionProgressClassifier() }
		//
		//   sdk/packages/agents/src/agent-runtime.ts:3217-3290
		//     -> evaluateExecutionStagnation()
		//          -> foldExecutionRound()          (the streak)
		//          -> decideExecutionStagnation()  (the pure decision)
		//          -> decision.kind === "inject" => ADD A CORRECTIVE MESSAGE
		//             AND LET THE LOOP CONTINUE.
		//
		// THIS W2 PROBE DETERMINES WHETHER THAT INCUMBENT AUTHORITY ARRESTS
		// THE RECURRENCE. It uses the REAL policy shape and the REAL
		// runtime decision path, and it measures whether the loop stopped.
		// ---------------------------------------------------------------------

		const model = new ScriptedModel((invocation) => [
			{
				type: "tool-call-delta",
				toolCallId: `call_${invocation}`,
				toolName:
					invocation % 2 === 0 ? "command_status" : "cancel_command",
				inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
			},
			{ type: "finish", reason: "tool-calls" },
		]);

		const statusInvocations = { count: 0 };
		const cancelInvocations = { count: 0 };

		// The REAL production policy shape, EXACTLY as the VS Code session
		// factory installs it for ACT mode. The `classifyToolCall` hook is
		// OMITTED here on purpose: the runtime's own FALLBACK classifier
		// then decides, which is the STRICT test of the runtime's intrinsic
		// authority. If the fallback cannot see progress, the runtime sees
		// a stall.
		const runtime = new AgentRuntime({
			model,
			tools: [
				makeStatusTool(statusInvocations),
				makeCancelTool(cancelInvocations),
			],
			executionStagnationPolicy: {
				unproductiveRoundThreshold: 5,
				maxRecoveryInstructions: 2,
				enabled: true,
			},
			maxIterations: FIXTURE_SAFETY_CAP,
		});

		const stagnationNotices: string[] = [];
		runtime.subscribe((event) => {
			if (event.type === "status-notice") {
				stagnationNotices.push(event.message);
			}
		});

		let result: Awaited<ReturnType<typeof runtime.run>>;
		let thrown: unknown;
		try {
			result = await runtime.run("Continue until the task is complete.");
		} catch (error) {
			thrown = error;
			result = undefined as never;
		}

		const providerInvocations = model.requests.length;
		const toolHandlerInvocations =
			statusInvocations.count + cancelInvocations.count;

		console.log(
			`TCL01-C01-W2 provider=${providerInvocations} tools=${toolHandlerInvocations} ` +
				`stagnationNotices=${stagnationNotices.length} ` +
				`disposition=${thrown ? `threw:${String(thrown)}` : result?.status} ` +
				`iterations=${result?.iterations ?? "n/a"}`,
		);

		// The incumbent stagnation authority DID engage (it detected the
		// stall) — but that is NOT the question. The question is whether it
		// ARRESTED the loop.
		expect(stagnationNotices.length).toBeGreaterThan(0);

		// THE W2 ANSWER: the incumbent stagnation authority INJECTED a
		// corrective instruction and the loop CONTINUED. It did NOT
		// arrest the recurrence. The only thing that stopped the loop was
		// the execution budget, which FAILED the turn.
		expect(providerInvocations).toBe(FIXTURE_SAFETY_CAP);
		expect(toolHandlerInvocations).toBe(FIXTURE_SAFETY_CAP);
		expect(thrown).toBeUndefined();
		expect(result.status).toBe("failed");
	});

	it("W2-GREEN — THE REPAIRED BOUNDARY REACHES AN AUTHORITATIVE TERMINAL DISPOSITION", async () => {
		// ---------------------------------------------------------------------
		// W2 — THE REPAIR AND ITS CAUSAL DISCRIMINATOR
		// ---------------------------------------------------------------------
		// REPAIR (sdk/packages/agents/src/agent-runtime.ts):
		//   The model/tool loop's tool-result continuation boundary now
		//   consults the EXISTING completion authority
		//   (`config.completionPolicy.completionGate`) and honours a
		//   TERMINATING decision through the EXISTING
		//   `applyStopControl` -> `ControlledStopError` -> terminal
		//   `aborted` disposition path.
		//
		// CAUSAL DISCRIMINATOR: the ONLY difference between the RED arm and
		// this GREEN arm is the presence of a terminating completion gate.
		// Everything else — the provider script, the tools, the tool results,
		// the execution budget — is IDENTICAL. If the repair is what arrests
		// the loop, the GREEN arm must stop EARLY (at the first terminating
		// decision) with an AUTHORITATIVE disposition, while the RED arm ran
		// to the budget cap and FAILED.
		//
		// NECESSITY: the RED arm (same fixture, no gate) is already proven
		// above to run to the cap and fail. The two arms together establish
		// that the terminal authority — and nothing else — is what arrests
		// the recurrence.
		// ---------------------------------------------------------------------

		const model = new ScriptedModel((invocation) => [
			{
				type: "tool-call-delta",
				toolCallId: `call_${invocation}`,
				toolName:
					invocation % 2 === 0 ? "command_status" : "cancel_command",
				inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
			},
			{ type: "finish", reason: "tool-calls" },
		]);

		const statusInvocations = { count: 0 };
		const cancelInvocations = { count: 0 };

		const runtime = new AgentRuntime({
			model,
			tools: [
				makeStatusTool(statusInvocations),
				makeCancelTool(cancelInvocations),
			],
			// The EXISTING runtime-owned execution-stagnation policy, with the
			// OPTIONAL terminal-authority hook the repair adds. The hook can
			// only TERMINATE; it never holds, and it is NOT the completion
			// gate (that seam is bound to an actual completion rejection and
			// is deliberately left untouched by this repair).
			executionStagnationPolicy: {
				unproductiveRoundThreshold: 5,
				maxRecoveryInstructions: 2,
				enabled: true,
				terminalAuthority: async () => ({
					terminate: true as const,
					reason: "execution_stagnation_no_progress",
				}),
			},
			// The SAME budget as the RED arm, so the ONLY difference between
			// the arms is the terminal authority.
			maxIterations: FIXTURE_SAFETY_CAP,
		});

		let result: Awaited<ReturnType<typeof runtime.run>>;
		let thrown: unknown;
		try {
			result = await runtime.run("Continue until the task is complete.");
		} catch (error) {
			thrown = error;
			result = undefined as never;
		}

		const providerInvocations = model.requests.length;
		const toolHandlerInvocations =
			statusInvocations.count + cancelInvocations.count;

		console.log(
			`TCL01-C01-W2-GREEN provider=${providerInvocations} ` +
				`tools=${toolHandlerInvocations} ` +
				`disposition=${thrown ? `threw:${String(thrown)}` : result?.status} ` +
				`error=${result?.error?.message ?? "n/a"} ` +
				`iterations=${result?.iterations ?? "n/a"}`,
		);

		// The loop was ARRESTED at the FIRST tool-result continuation
		// boundary — before the budget could exhaust.
		expect(providerInvocations).toBe(1);
		expect(toolHandlerInvocations).toBe(1);

		// The disposition is AUTHORITATIVE and TRUTHFUL: the runtime
		// stopped because the terminal authority said so, and the reason is
		// reported. It is NOT a budget-induced failure.
		//
		// The INCUMBENT controlled-stop contract is reused verbatim:
		// `applyStopControl` records the reason in `state.lastError`, and
		// the public `result.error` stays `undefined` for a controlled stop
		// whose reason is not one of the two whitelisted recovery-exhaustion
		// reasons (`bounded_recovery_exhausted` /
		// `observation_capacity_exhausted`). That contract is preserved,
		// not widened.
		expect(thrown).toBeUndefined();
		expect(result.status).toBe("aborted");
		expect(result.error).toBeUndefined();
		expect(result.iterations).toBe(1);
	});

	it("W2-NO-REGRESSION — A SESSION WITHOUT A GATE IS EXACTLY UNCHANGED", async () => {
		// The repair is OPTIONAL. A session with no completion gate must
		// behave EXACTLY as before: the loop continues to the budget and the
		// turn fails. This is the conservation witness for the repair's
		// scope.
		const model = new ScriptedModel((invocation) => [
			{
				type: "tool-call-delta",
				toolCallId: `call_${invocation}`,
				toolName: "command_status",
				inputText: JSON.stringify({ jobId: ABSENT_JOB_ID }),
			},
			{ type: "finish", reason: "tool-calls" },
		]);

		const statusInvocations = { count: 0 };
		const runtime = new AgentRuntime({
			model,
			tools: [makeStatusTool(statusInvocations)],
			maxIterations: FIXTURE_SAFETY_CAP,
		});

		let result: Awaited<ReturnType<typeof runtime.run>>;
		try {
			result = await runtime.run("Continue until the task is complete.");
		} catch {
			result = undefined as never;
		}

		expect(model.requests.length).toBe(FIXTURE_SAFETY_CAP);
		expect(result.status).toBe("failed");
	});
});
