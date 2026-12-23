/**
 * ACT-CLINEMM-HAA-05-03-C1-CONTRIBUTION-GRANULARITY-AND-CONTROL-CONSERVATION-01
 *
 * W4 — EXECUTED model-to-production correspondence for the managed
 * contribution granularity of the `afterTool` stage.
 *
 * THREE SEPARATELY ATTRIBUTABLE ELEMENTS per row:
 *   1. INDEPENDENT expected outcome (hand-derived from the contract, below);
 *   2. MODEL outcome from EXECUTING the verified Dafny composition
 *      (`haa0503c1.correspondence-harness.dfy` over
 *      `haa0503c1.contribution-granularity.dfy`, which includes the parent
 *      `haa0503.host-mediated-extension-hook-contract.dfy`);
 *   3. PRODUCTION outcome from the REAL composition/consumer:
 *      `SessionRuntime.createRuntimeHooks().afterTool(ctx)` — the host-owned
 *      admission seam plus the typed merger `mergeRuntimeHooks` and the
 *      orchestrator's own effective-result consumer.
 *
 * The oracle path is supplied by the runner (`HAA0503C1_ORACLE_PATH`). Without
 * it this suite SKIPS (honest skip count); the runner asserts ZERO skipped
 * tests, and an empty roster never counts as PASS.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (benign local
 * fixtures; no live plugin, no external service, no sensitive data).
 */
import { readFileSync } from "node:fs";
import {
	type AgentConfig,
	type AgentExtension,
	type AgentRuntimeHooks,
	isManagedAfterToolRoute,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	SessionRuntime,
	type SessionRuntimeOrchestratorDeps,
} from "./session-runtime-orchestrator";

const ORACLE_PATH = (process.env.HAA0503C1_ORACLE_PATH ?? "").trim();
const hasOracle = ORACLE_PATH.length > 0;

const PRE = "benign-pre-hook-output";
const POST = "benign-post-hook-output";
const HOST = "host-core-output";
const CTX = "benign-hook-context";

const noopDeps: SessionRuntimeOrchestratorDeps = {
	createAgentRuntimeImpl: () =>
		({
			async run() {
				throw new Error("the agent runtime is not exercised here");
			},
			async continue() {
				throw new Error("the agent runtime is not exercised here");
			},
			abort() {},
			subscribe() {
				return () => {};
			},
			snapshot: () => ({ agentId: "agent_fake", runId: "run_fake", status: "running" as const }),
		}) as never,
};

function makeAgentConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
	return {
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		...overrides,
	};
}

function resultContext() {
	return {
		snapshot: { agentId: "agent_fake", runId: "run_fake", status: "running" as const, iteration: 1 },
		tool: { name: "echo" },
		toolCall: { toolCallId: "call-1", toolName: "echo", input: {} },
		input: {},
		result: { output: PRE, isError: false },
		startedAt: new Date(0),
		endedAt: new Date(0),
		durationMs: 0,
	} as never;
}

function runtimeHooksOf(session: SessionRuntime): AgentRuntimeHooks {
	return (
		session as unknown as { createRuntimeHooks(): AgentRuntimeHooks }
	).createRuntimeHooks();
}

type DecisionCase =
	| "admitted"
	| "operator_grant_absent"
	| "operator_denied"
	| "lifecycle_disabled"
	| "hook_absent";

interface RowSpec {
	readonly key: string;
	readonly route: "managed" | "legacy";
	readonly reason: DecisionCase;
	readonly host: { readonly stop: boolean; readonly transform: boolean; readonly append: boolean };
	readonly ext: { readonly stop: boolean; readonly transform: boolean; readonly append: boolean };
	readonly expected: {
		readonly effective: "pre_existing" | "host_core" | "extension";
		readonly stopped: boolean;
		readonly appended: boolean;
		readonly deliveredTransform: boolean;
		readonly deliveredStop: boolean;
		readonly deliveredAppended: boolean;
	};
}

const NONE = { stop: false, transform: false, append: false } as const;
const TRANSFORM = { stop: false, transform: true, append: false } as const;
const APPEND = { stop: false, transform: false, append: true } as const;
const STOP = { stop: true, transform: false, append: false } as const;
const STOP_APPEND = { stop: true, transform: false, append: true } as const;
const MIXED = { stop: false, transform: true, append: true } as const;
const HOST_STOP_TRANSFORM = { stop: true, transform: true, append: false } as const;

const spec = (
	key: string,
	route: RowSpec["route"],
	reason: DecisionCase,
	host: RowSpec["host"],
	ext: RowSpec["ext"],
	expected: RowSpec["expected"],
): RowSpec => ({ key, route, reason, host, ext, expected });

/**
 * INDEPENDENT expected outcomes — hand-derived from the contract:
 *  - the managed capability is the RESULT TRANSFORMATION dimension only;
 *  - a scope decline (`operator_grant_absent` / `operator_denied`) withholds
 *    ONLY the transformation and conserves `stop`/`appendContext`;
 *  - a structural / life-cycle decline grants no invocation at all;
 *  - the host core layer is never filtered; host core runs FIRST and `stop`
 *    short-circuits.
 */
const ROWS: readonly RowSpec[] = [
	spec("m01-admitted-transform", "managed", "admitted", NONE, TRANSFORM, {
		effective: "extension", stopped: false, appended: false,
		deliveredTransform: true, deliveredStop: false, deliveredAppended: false,
	}),
	spec("m02-grant-absent-transform", "managed", "operator_grant_absent", NONE, TRANSFORM, {
		effective: "pre_existing", stopped: false, appended: false,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: false,
	}),
	spec("m03-denied-transform", "managed", "operator_denied", NONE, TRANSFORM, {
		effective: "pre_existing", stopped: false, appended: false,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: false,
	}),
	spec("m04-grant-absent-append", "managed", "operator_grant_absent", NONE, APPEND, {
		effective: "pre_existing", stopped: false, appended: true,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m05-denied-append", "managed", "operator_denied", NONE, APPEND, {
		effective: "pre_existing", stopped: false, appended: true,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m06-admitted-append", "managed", "admitted", NONE, APPEND, {
		effective: "pre_existing", stopped: false, appended: true,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m07-grant-absent-stop", "managed", "operator_grant_absent", NONE, STOP, {
		effective: "pre_existing", stopped: true, appended: false,
		deliveredTransform: false, deliveredStop: true, deliveredAppended: false,
	}),
	spec("m08-grant-absent-stop-append", "managed", "operator_grant_absent", NONE, STOP_APPEND, {
		effective: "pre_existing", stopped: true, appended: true,
		deliveredTransform: false, deliveredStop: true, deliveredAppended: true,
	}),
	spec("m09-admitted-stop-append", "managed", "admitted", NONE, STOP_APPEND, {
		effective: "pre_existing", stopped: true, appended: true,
		deliveredTransform: false, deliveredStop: true, deliveredAppended: true,
	}),
	spec("m10-grant-absent-mixed", "managed", "operator_grant_absent", NONE, MIXED, {
		effective: "pre_existing", stopped: false, appended: true,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m11-denied-mixed", "managed", "operator_denied", NONE, MIXED, {
		effective: "pre_existing", stopped: false, appended: true,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m12-admitted-mixed", "managed", "admitted", NONE, MIXED, {
		effective: "extension", stopped: false, appended: true,
		deliveredTransform: true, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m13-disabled-mixed", "managed", "lifecycle_disabled", NONE, MIXED, {
		effective: "pre_existing", stopped: false, appended: false,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: false,
	}),
	spec("m14-hook-absent-mixed", "managed", "hook_absent", NONE, MIXED, {
		effective: "pre_existing", stopped: false, appended: false,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: false,
	}),
	spec("m15-disabled-stop-append", "managed", "lifecycle_disabled", NONE, STOP_APPEND, {
		effective: "pre_existing", stopped: false, appended: false,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: false,
	}),
	spec("m16-grant-absent-mixed-with-host", "managed", "operator_grant_absent", TRANSFORM, MIXED, {
		effective: "host_core", stopped: false, appended: true,
		deliveredTransform: false, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m17-admitted-mixed-with-host", "managed", "admitted", TRANSFORM, MIXED, {
		effective: "extension", stopped: false, appended: true,
		deliveredTransform: true, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m18-host-stop-shortcircuits", "managed", "admitted", HOST_STOP_TRANSFORM, MIXED, {
		effective: "host_core", stopped: true, appended: false,
		deliveredTransform: true, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m19-grant-absent-stop-with-host", "managed", "operator_grant_absent", TRANSFORM, STOP, {
		effective: "pre_existing", stopped: true, appended: false,
		deliveredTransform: false, deliveredStop: true, deliveredAppended: false,
	}),
	spec("m20-legacy-mixed", "legacy", "operator_grant_absent", NONE, MIXED, {
		effective: "extension", stopped: false, appended: true,
		deliveredTransform: true, deliveredStop: false, deliveredAppended: true,
	}),
	spec("m21-legacy-stop-append", "legacy", "lifecycle_disabled", NONE, STOP_APPEND, {
		effective: "pre_existing", stopped: true, appended: true,
		deliveredTransform: false, deliveredStop: true, deliveredAppended: true,
	}),
];

function contributionFrom(
	dim: {
		readonly stop: boolean;
		readonly transform: boolean;
		readonly append: boolean;
	},
	output: string,
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	if (dim.stop) {
		out.stop = true;
		out.reason = "benign-stop";
	}
	if (dim.transform) out.result = { output, isError: false };
	if (dim.append) out.appendContext = CTX;
	return out;
}

function hasAny(dim: { stop: boolean; transform: boolean; append: boolean }): boolean {
	return dim.stop || dim.transform || dim.append;
}

/** PRODUCTION outcome of ONE row, read from the REAL consumer. */
async function productionOutcome(row: RowSpec): Promise<{
	route: "managed" | "legacy";
	reason: string | null;
	effective: "pre_existing" | "host_core" | "extension";
	stopped: boolean;
	appended: boolean;
}> {
	const policyFor: Record<DecisionCase, unknown> = {
		admitted: { afterToolResultTransform: { "ext-a": { admitted: true } } },
		operator_grant_absent: { afterToolResultTransform: {} },
		operator_denied: { afterToolResultTransform: { "ext-a": { admitted: false } } },
		lifecycle_disabled: { afterToolResultTransform: { "ext-a": { admitted: true } } },
		hook_absent: { afterToolResultTransform: { "ext-a": { admitted: true } } },
	};
	const policy = row.route === "legacy" ? undefined : (policyFor[row.reason] as never);

	const extensionHooks: Record<string, unknown> = {};
	if (row.reason !== "hook_absent") {
		extensionHooks.afterTool = () => contributionFrom(row.ext, POST);
	}
	const extension = {
		name: "ext-a",
		manifest: { capabilities: ["hooks"] },
		hooks: extensionHooks,
		...(row.reason === "lifecycle_disabled" ? { disabled: true } : {}),
	} as unknown as AgentExtension;

	const session = new SessionRuntime(
		makeAgentConfig({
			...(hasAny(row.host)
				? { hooks: { afterTool: () => contributionFrom(row.host, HOST) } }
				: {}),
			extensions: [extension],
			...(policy !== undefined ? { extensionHookAdmission: policy } : {}),
		}),
		noopDeps,
	);

	const control = await runtimeHooksOf(session).afterTool?.(resultContext());
	const output = (control?.result as { output?: string } | undefined)?.output;
	const effective =
		output === POST ? "extension" : output === HOST ? "host_core" : "pre_existing";
	const diagnostics = session.getExtensionHookAdmissionDiagnostics();
	return {
		route: isManagedAfterToolRoute(policy as never) ? "managed" : "legacy",
		reason: diagnostics.length > 0 ? (diagnostics[0]?.reason ?? null) : null,
		effective,
		stopped: control?.stop === true,
		appended: control?.appendContext === CTX,
	};
}

interface OracleRow {
	readonly key: string;
	readonly route?: string;
	readonly reason?: string;
	readonly effective?: string;
	readonly stopped?: string;
	readonly appended?: string;
	readonly delivered_transform?: string;
	readonly delivered_stop?: string;
	readonly delivered_appended?: string;
}

function parseOracle(text: string): Map<string, OracleRow> {
	const rows = new Map<string, OracleRow>();
	for (const raw of text.split("\n")) {
		const line = raw.trim();
		if (!line.startsWith("HAA0503C1_ROW|")) continue;
		const parts = line.split("|");
		const key = parts[1];
		if (key === undefined) continue;
		const fields: Record<string, string> = {};
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=");
			if (eq > 0) fields[part.slice(0, eq)] = part.slice(eq + 1);
		}
		rows.set(key, { key, ...fields } as OracleRow);
	}
	return rows;
}

const oracleRows: Map<string, OracleRow> = hasOracle
	? parseOracle(readFileSync(ORACLE_PATH, "utf8"))
	: new Map();

const b = (v: boolean): string => (v ? "true" : "false");

describe.skipIf(!hasOracle)(
	"HAA-05-03-C1 executed Dafny oracle <-> independent expectation <-> REAL production composition",
	() => {
		it("ORACLE_ROSTER: the executed oracle covers EXACTLY the declared row roster", () => {
			expect(oracleRows.size).toBe(ROWS.length);
			for (const row of ROWS) {
				expect(oracleRows.has(row.key)).toBe(true);
			}
		});

		for (const row of ROWS) {
			it(`${row.key}: model, expectation and REAL consumer agree`, async () => {
				const oracle = oracleRows.get(row.key);
				expect(oracle, `missing oracle row ${row.key}`).toBeDefined();
				if (!oracle) return;

				// (1) executed Dafny oracle vs (2) independent expectation
				expect(oracle.route).toBe(row.route);
				expect(oracle.effective).toBe(row.expected.effective);
				expect(oracle.stopped).toBe(b(row.expected.stopped));
				expect(oracle.appended).toBe(b(row.expected.appended));
				expect(oracle.delivered_transform).toBe(b(row.expected.deliveredTransform));
				expect(oracle.delivered_stop).toBe(b(row.expected.deliveredStop));
				expect(oracle.delivered_appended).toBe(b(row.expected.deliveredAppended));

				// (3) REAL production composition/consumer vs expectation
				const prod = await productionOutcome(row);
				expect(prod.route).toBe(row.route);
				expect(prod.effective).toBe(row.expected.effective);
				expect(prod.stopped).toBe(row.expected.stopped);
				expect(prod.appended).toBe(row.expected.appended);
				if (row.route === "managed") {
					expect(prod.reason).toBe(row.reason);
				} else {
					expect(prod.reason).toBeNull();
				}
			});
		}
	},
);



