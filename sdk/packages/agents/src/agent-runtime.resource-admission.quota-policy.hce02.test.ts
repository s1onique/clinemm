/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W2).
 *
 * QUOTA POLICY and DEFAULT OFF.
 *
 * Two decisions are deliberately SEPARATE:
 *   - automatic RETRY SUPPRESSION (always on): a provider-DECLARED quota /
 *     credit / plan exhaustion is never blindly re-issued;
 *   - standing ADMISSION CONTAINMENT (only when the operator enabled
 *     containment): the same fact denies further admission until an explicit
 *     operator clearance.
 *
 * With limits DISABLED, incumbent behaviour is preserved apart from the
 * narrowly authorized "do not retry a confirmed exhaustion" change.
 *
 * ZERO provider requests: deterministic scripted models.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime, ResourceAdmissionEnvelope } from "./index";

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	constructor(private readonly turns: Array<() => AgentModelEvent[]>) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const turn = this.turns.shift();
		if (!turn) {
			throw new Error(
				`UNAUTHORIZED DISPATCH: model request #${this.requests.length}`,
			);
		}
		return (async function* () {
			yield* turn();
		})();
	}
}

const echoTool = (): AgentTool<{ text: string }, { echoed: string }> => ({
	name: "echo",
	description: "Echo",
	inputSchema: { type: "object" },
	async execute(input) {
		return { echoed: input.text };
	},
});

const okTurn = () => (): AgentModelEvent[] => [
	{ type: "text-delta", text: "ok" },
	{ type: "finish", reason: "stop" },
];

const errorTurn =
	(error: unknown, retryable: boolean) =>
	(): AgentModelEvent[] => [
		{
			type: "finish",
			reason: "error",
			error: error as never,
			errorClass: "unknown",
			errorRetryable: retryable,
		},
	];

function runtimeWith(
	model: AgentModel,
	options: {
		resourceLimits?: { maxLogicalRequests?: number };
		resourceBudget?: ResourceAdmissionEnvelope;
	} = {},
) {
	return new AgentRuntime({
		model,
		tools: [echoTool()],
		...options,
	} as never);
}

describe("W2 — quota policy and DEFAULT OFF", () => {
	const throttle = {
		status: 429,
		message: "rate limit exceeded, please retry later",
	};

	it("temporary throttling is retried and recovers (DEFAULT OFF)", async () => {
		const model = new ScriptedModel([errorTurn(throttle, true), okTurn()]);
		const result = await runtimeWith(model).run("go");
		expect(model.requests).toHaveLength(2);
		expect(result.status).toBe("completed");
	}, 20_000);

	it("a temporary REQUEST quota is not account exhaustion and is retried", async () => {
		const temporaryRequestQuota = {
			status: 429,
			code: "rate_limit_exceeded",
			message: "temporary request quota exceeded for this minute",
		};
		const model = new ScriptedModel([
			errorTurn(temporaryRequestQuota, true),
			okTurn(),
		]);
		const result = await runtimeWith(model).run("go");
		expect(model.requests).toHaveLength(2);
		expect(result.status).toBe("completed");
	}, 20_000);

	it("confirmed account exhaustion is NOT retried (DEFAULT OFF) and does not silently deny later continuation", async () => {
		const model = new ScriptedModel([
			errorTurn("You exceeded your current quota, please check your plan", true),
			okTurn(),
		]);
		const runtime = runtimeWith(model);
		const first = await runtime.run("go");
		// Retry suppression is independent of containment: exactly one dispatch.
		expect(model.requests).toHaveLength(1);
		expect(first.status).toBe("failed");
		// DEFAULT OFF preserves incumbent behaviour: no standing blocker denies
		// an explicit later continuation.
		const second = await runtime.run("continue");
		expect(model.requests).toHaveLength(2);
		expect(second.status).toBe("completed");
	}, 20_000);

	it("unknown retryable errors keep the incumbent bounded retry (DEFAULT OFF)", async () => {
		const unavailable = { status: 503, message: "upstream unavailable" };
		const model = new ScriptedModel(
			Array.from({ length: 6 }, () => errorTurn(unavailable, true)),
		);
		const result = await runtimeWith(model).run("go");
		// initial dispatch + PROVIDER_ERROR_MAX_RETRIES (3) retries.
		expect(model.requests).toHaveLength(4);
		expect(result.status).toBe("failed");
	}, 30_000);

	it("with containment enabled a confirmed exhaustion is a standing blocker until explicit operator clearance", async () => {
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 10 });
		const model = new ScriptedModel([
			errorTurn({ status: 402, message: "payment required" }, true),
			okTurn(),
			okTurn(),
		]);
		const runtime = runtimeWith(model, { resourceBudget: envelope });
		const first = await runtime.run("go");
		expect(model.requests).toHaveLength(1);
		expect(first.status).toBe("failed");
		expect(envelope.snapshot().providerQuotaExhausted).toBe(true);
		// Standing containment: unchanged conditions dispatch nothing.
		const second = await runtime.run("continue");
		expect(model.requests).toHaveLength(1);
		expect(second.status).toBe("failed");
		// Explicit OPERATOR recovery is the only way to resume.
		envelope.clearProviderQuotaBlocker();
		const third = await runtime.run("continue");
		expect(model.requests).toHaveLength(2);
		expect(third.status).toBe("completed");
	}, 20_000);
});
