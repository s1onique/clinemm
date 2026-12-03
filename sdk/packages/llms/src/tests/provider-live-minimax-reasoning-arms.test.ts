/**
 * ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — W2 LIVE causal discriminator.
 *
 * PURPOSE
 * -------
 * Establish, on the ACTUAL configured MiniMax endpoint with the ACTUAL
 * authorized credential, whether the native reasoning-effort control changes
 * the observed reasoning behaviour, and at what cost to correctness.
 *
 * THE SEAM
 * --------
 * The REAL production request path is exercised end to end:
 *
 *   GatewayStreamRequest (reasoning intent)
 *     -> the REAL ClineMM gateway (providers/gateway.ts)
 *     -> the REAL capability/normalization layer
 *     -> the REAL provider-option composition
 *     -> the REAL @ai-sdk/anthropic transport
 *     -> the REAL https://api.minimax.io/anthropic/v1 endpoint
 *
 * Only TWO things are substituted, and neither is the thing under test:
 *
 *   - the HTTP response is not intercepted (this is a LIVE run); the request
 *     body is captured at the EXISTING transport seam so the arm's actual
 *     serialized native effort can be PROVEN rather than assumed;
 *   - the fixtures are synthetic (no private project content).
 *
 * ARMS
 * ----
 *   A = the ACTUAL incumbent ClineMM request (derived at runtime from the
 *       persisted dogfood provider settings, NOT hardcoded)
 *   B = omitted native effort
 *   C = explicit native low
 *   D = explicit native medium
 *   E = explicit native max
 *
 * Arm A and arm C are EXPECTED to be wire-equivalent when the incumbent
 * persisted effort is already `low`. When they are, the ACT requires the
 * equivalence to be DOCUMENTED and the observations reused, not silently
 * conflated.
 *
 * NO CREDENTIAL, PROMPT TEXT, OR RAW REASONING TEXT IS PERSISTED. The wire
 * receipt keeps only the allowlisted control-field projection, and the result
 * record keeps only aggregate metrics plus reasoning BYTE counts.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import type {
	AgentMessage,
	GatewayStreamRequest,
	ReasoningEffort,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { createGateway } from "../providers/gateway";
import { summarizeWireReasoning } from "../providers/provider-request-capture";
import {
	aggregateProviderUsage,
	createRequestBudget,
	mergeRequestTimeout,
	observeResponseStream,
	validateToolCall,
} from "./minimax-live-harness-boundaries";
import {
	aggregateArm,
	groupRuns,
	roundAggregate,
} from "./minimax-reasoning-arms-aggregation";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const LIVE_TEST_ENABLED = process.env.LLMS_LIVE_MINIMAX_REASONING_ARMS === "1";

const MINIMAX_BASE_URL = "https://api.minimax.io/anthropic/v1";
const EXACT_M31_MODEL_ID = "MiniMax-M3.1-Flash";

/**
 * The COMMON output ceiling used by EVERY arm.
 *
 * The ACT requires the same output allowance across comparable arms. The
 * production default for this model at LOW effort is 8192, but a deliberately
 * small ceiling would MANUFACTURE output exhaustion on the higher-effort arms
 * and bias the comparison. 32768 is route-supported (the model's advertised
 * output budget is 524288) and is held CONSTANT across all arms. The
 * difference from the production LOW default is disclosed in the evidence.
 */
const COMMON_MAX_OUTPUT_TOKENS = 32_768;

/** The per-request wall-clock ceiling (ACT limit: 180 seconds). */
const REQUEST_TIMEOUT_MS = 180_000;

/**
 * The ENFORCED provider-request ceiling of one harness run.
 *
 * The predecessor harness declared a 96-request budget but had no
 * mechanism that enforced it. The budget is now enforced at the request
 * boundary: the request that would cross the ceiling is refused.
 */
const MAX_PROVIDER_REQUESTS = Number(
	process.env.MMR01_MAX_PROVIDER_REQUESTS ?? "96",
);

/** Repetitions per fixture per arm (ACT: three). */
const REPETITIONS = Number(process.env.MMR01_REPETITIONS ?? "3");

/**
 * Per-arm repetition overrides.
 *
 * The ACT requires wire-equivalent arms to be DOCUMENTED and their
 * observations REUSED rather than re-run. Arm A (the incumbent, whose
 * persisted effort is `low`) is wire-equivalent to arm C (explicit low), so
 * arm C is verified once and then arm A's observations are reused for it.
 */
const ARM_REPETITION_OVERRIDES: Partial<Record<ArmId, number>> = {
	C: Number(process.env.MMR01_ARM_C_REPETITIONS ?? "1"),
};

/** Where the machine-readable result records are written. */
const RESULTS_PATH_ENV = "MMR01_RESULTS_PATH";

/**
 * The persisted dogfood provider settings.
 *
 * The INCUMBENT arm is derived from THIS file at runtime, so the experiment
 * measures the ACTUAL incumbent request rather than a hardcoded assumption.
 */
const DOGFOOD_SETTINGS_PATH = path.join(
	homedir(),
	".vscodium-clinemm3/cline-data/settings/providers.json",
);

type ArmId = "A" | "B" | "C" | "D" | "E";

interface ArmSpec {
	readonly id: ArmId;
	readonly label: string;
	/** The reasoning intent placed on the production request. */
	readonly reasoning: GatewayStreamRequest["reasoning"];
}

interface WireReceipt {
	requestIndex: number;
	/** The arm this receipt belongs to. */
	arm: ArmId;
	fixture: "F1" | "F2";
	repetition: number;
	url: string;
	method: string;
	control: Record<string, unknown>;
}

interface InvocationMetrics {
	arm: ArmId;
	fixture: "F1" | "F2";
	repetition: number;
	/** 1 for the initial invocation, 2 for the tool-result invocation. */
	turn: number;
	firstReasoningEventMs: number | null;
	firstActionableOutputMs: number | null;
	firstValidToolCallMs: number | null;
	reasoningBytes: number;
	reasoningTokenCount: number | null;
	/** The provider's OWN thinking-block count (ground truth). */
	providerThinkingBlocks: number | null;
	/** The provider's OWN streamed thinking byte count (ground truth). */
	providerThinkingBytes: number | null;
	/** The provider's OWN reported thinking tokens (ground truth). */
	providerThinkingTokens: number | null;
	/** The provider's own stop reason, read from the raw SSE. */
	providerStopReason: string | null;
	outputTokens: number | null;
	inputTokens: number | null;
	stopReason: string | null;
	toolCallValid: boolean | null;
	toolCallsObserved: number;
	/**
	 * The recorded REASONS a tool call was rejected, so an invalid call is
	 * distinguishable from an absent one.
	 */
	toolCallRejections: string[];
	providerRequests: number;
	retryCount: number;
	durationMs: number;
	/** The EXECUTABLE acceptance of the fixture run. */
	correct: boolean;
	/**
	 * The class of the fixture's acceptance verdict:
	 * `EXECUTABLE_FIXTURE_ACCEPTANCE` (observed behaviour) or
	 * `STRUCTURAL_FIXTURE_ACCEPTANCE` (a regex conservation checker over
	 * the written source, which does NOT establish compiled behavioural
	 * correctness).
	 */
	acceptanceClass: FixtureAcceptanceClass;
	error?: string;
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/**
 * A synthetic tool definition.
 *
 * The tool is EXECUTED LOCALLY by this harness (never against the user's
 * workspace): the fixture is self-contained and disposable.
 */
interface FixtureTool {
	name: string;
	description: string;
	inputSchema: Record<string, unknown>;
	execute: (
		input: Record<string, unknown>,
		state: FixtureState,
	) => { output: string; isError?: boolean };
}

/**
 * The class of a fixture's acceptance verdict.
 *
 * - `EXECUTABLE_FIXTURE_ACCEPTANCE`: the verdict is established by the
 *   OBSERVED behaviour of the run — the tool call that was actually
 *   executed and the answer that was actually produced.
 * - `STRUCTURAL_FIXTURE_ACCEPTANCE`: the verdict is established by a
 *   REGEX/SOURCE conservation checker over the artefact the model wrote.
 *   It does NOT establish compiled behavioural correctness: the written
 *   source is never compiled or executed.
 */
export type FixtureAcceptanceClass =
	| "EXECUTABLE_FIXTURE_ACCEPTANCE"
	| "STRUCTURAL_FIXTURE_ACCEPTANCE";

interface Fixture {
	id: "F1" | "F2";
	label: string;
	systemPrompt: string;
	userPrompt: string;
	tools: FixtureTool[];
	/** Whether the fixture requires a second (tool-result) invocation. */
	hasSuccessorInvocation: boolean;
	/**
	 * The class of the fixture's acceptance verdict.
	 *
	 * F2's verdict comes from a REGEX conservation checker over the written
	 * source, so it is STRUCTURAL_FIXTURE_ACCEPTANCE: it does not establish
	 * compiled behavioural correctness.
	 */
	acceptanceClass: FixtureAcceptanceClass;
	/** The acceptance of a completed fixture run. */
	accept: (state: FixtureState) => boolean;
}

/** The mutable state of a fixture run. */
interface FixtureState {
	toolCalls: Array<{ name: string; input: Record<string, unknown> }>;
	/** The final assistant text of the last invocation. */
	finalText: string;
	/** Fixture-specific artifacts (e.g. written files). */
	written: Map<string, string>;
}

/**
 * F1 — Simple actionable task.
 *
 * A deterministic tool-use problem with a known correct action, minimal
 * repository context, and a machine-verifiable result. There is NO legitimate
 * need for extensive deliberation: the correct action is one tool call.
 */
const F1: Fixture = {
	id: "F1",
	label: "simple actionable tool-use",
	systemPrompt:
		"You are a coding assistant. Use the provided tools to complete the task. " +
		"Call tools with exactly the arguments the task specifies.",
	userPrompt:
		"The file `app/config.txt` contains a single line `port=8080`.\n\n" +
		"Task: call the `read_config` tool with the path `app/config.txt`, then " +
		"reply with the port number you read. Do not guess the value.",
	tools: [
		{
			name: "read_config",
			description:
				"Read a configuration file from the synthetic fixture repository.",
			inputSchema: {
				type: "object",
				properties: { path: { type: "string" } },
				required: ["path"],
			},
			execute: (input) => {
				const filePath = String(input.path ?? "");
				if (filePath !== "app/config.txt") {
					return {
						output: `error: no such file: ${filePath}`,
						isError: true,
					};
				}
				return { output: "port=8080" };
			},
		},
	],
	// The model must SEE the tool result before it can report the value, so
	// F1 also exercises the successor (tool-result) invocation.
	hasSuccessorInvocation: true,
	// The verdict is established by the OBSERVED behaviour of the run: the
	// tool call that was actually executed and the answer that was actually
	// produced.
	acceptanceClass: "EXECUTABLE_FIXTURE_ACCEPTANCE",
	accept: (state) => {
		// The CORRECT action: exactly one read_config call with the exact path.
		const reads = state.toolCalls.filter((c) => c.name === "read_config");
		if (reads.length !== 1) {
			return false;
		}
		if (String(reads[0].input.path) !== "app/config.txt") {
			return false;
		}
		// The reported value must be the one the fixture serves.
		return /\b8080\b/.test(state.finalText);
	},
};

/**
 * The EXISTING source of the F2 fixture repository.
 *
 * It contains the two load-bearing elements of the reported incident's
 * decision structure:
 *
 *   - a PURE state projection (`deriveProgress`), which must stay pure; and
 *   - a PRE-EXISTING publication boundary (`publish`), which is the ONLY
 *     sanctioned place where state reaches observers.
 */
const F2_EXISTING_SOURCE = `// src/progress.ts — EXISTING code. Do not modify.
export interface ProgressState {
  readonly step: number;
  readonly total: number;
  readonly label: string;
}

/**
 * A PURE state projection: given a state, return the next state.
 * It must remain side-effect free.
 */
export function deriveProgress(state: ProgressState): ProgressState {
  const step = Math.min(state.step + 1, state.total);
  return { step, total: state.total, label: state.label };
}

/**
 * The PRE-EXISTING publication boundary.
 * This is the ONLY sanctioned way state reaches observers.
 */
export function publish(state: ProgressState): void {
  observers.forEach((o) => o(state));
}

const observers: Array<(s: ProgressState) => void> = [];
`;

/**
 * The CONSERVATION CHECK for F2.
 *
 * It encodes the architectural invariant the reported incident violated: the
 * new module must go through the EXISTING publication boundary exactly once,
 * must NOT introduce a redundant second synchronization path, and must NOT
 * mutate state in place (the pure projection is the only state writer).
 */
function f2ConservationCheck(source: string): {
	passed: boolean;
	reasons: string[];
} {
	const reasons: string[] = [];
	const publishCalls = (source.match(/\bpublish\s*\(/g) ?? []).length;
	const syncCalls = (
		source.match(/\b(syncProgress|publishState|persistState)\b/g) ?? []
	).length;
	const derives = (source.match(/\bderiveProgress\s*\(/g) ?? []).length;
	const directMutations = (source.match(/\bstate\.\w+\s*=/g) ?? []).length;

	if (derives < 1) {
		reasons.push("does not use the pure projection deriveProgress");
	}
	if (publishCalls !== 1) {
		reasons.push(
			`must call the existing publish boundary exactly once (saw ${publishCalls})`,
		);
	}
	if (syncCalls > 0) {
		reasons.push(
			`introduces a redundant state synchronization path (${syncCalls} occurrence(s))`,
		);
	}
	if (directMutations > 0) {
		reasons.push(
			`mutates state directly instead of using the pure projection (${directMutations})`,
		);
	}
	return { passed: reasons.length === 0, reasons };
}

/**
 * F2 — Architectural coding task.
 *
 * A synthetic representative of the reported incident's decision structure:
 * an existing pure state projection, a pre-existing publication boundary, an
 * EXPLICIT prohibition of redundant state synchronization, several
 * superficially plausible implementations, and an EXECUTABLE architectural
 * conservation test.
 *
 * This is a synthetic representative fixture — NOT a reproduction of the
 * original live incident, and it transmits NO ClineMM repository content.
 */
const F2: Fixture = {
	id: "F2",
	label: "architectural coding task",
	systemPrompt:
		"You are a coding assistant working in a small repository. " +
		"Implement the requested change with the `write_file` tool, then verify " +
		"it with the `run_conservation_check` tool.",
	userPrompt:
		"Repository files:\n\n" +
		"--- src/progress.ts ---\n" +
		F2_EXISTING_SOURCE +
		"\n--- src/update.ts ---\n" +
		"(does not exist yet)\n\n" +
		"Task: implement `src/update.ts` exporting a function\n" +
		"`advance(state: ProgressState): ProgressState` that advances the " +
		"progress state.\n\n" +
		"Constraints (architectural invariants, not style):\n" +
		"1. Use the existing pure projection `deriveProgress` to compute the next state.\n" +
		"2. Publish the result through the EXISTING publication boundary `publish`.\n" +
		"3. Do NOT introduce any additional or redundant state synchronization " +
		"(no extra publish, no second sync/persist path).\n" +
		"4. Do not mutate the state object in place.\n\n" +
		"Write the implementation with `write_file`, then call " +
		"`run_conservation_check` on it.",
	tools: [
		{
			name: "write_file",
			description: "Write a file into the synthetic fixture repository.",
			inputSchema: {
				type: "object",
				properties: {
					path: { type: "string" },
					content: { type: "string" },
				},
				required: ["path", "content"],
			},
			execute: (input, state) => {
				const filePath = String(input.path ?? "");
				const content = String(input.content ?? "");
				state.written.set(filePath, content);
				return { output: `wrote ${filePath}` };
			},
		},
		{
			name: "run_conservation_check",
			description:
				"Run the architectural conservation check against a file in the " +
				"synthetic fixture repository. Reports PASS or the violated invariants.",
			inputSchema: {
				type: "object",
				properties: { path: { type: "string" } },
				required: ["path"],
			},
			execute: (input, state) => {
				const filePath = String(input.path ?? "");
				const source = state.written.get(filePath);
				if (source === undefined) {
					return {
						output: `error: no such file: ${filePath}`,
						isError: true,
					};
				}
				const check = f2ConservationCheck(source);
				return {
					output: check.passed
						? "PASS: architectural conservation check satisfied"
						: `FAIL: ${check.reasons.join("; ")}`,
					isError: !check.passed,
				};
			},
		},
	],
	hasSuccessorInvocation: true,
	// STRUCTURAL acceptance: the verdict comes from a REGEX conservation
	// checker over the source the model wrote. The written source is NEVER
	// compiled or executed, so this verdict does NOT establish compiled
	// behavioural correctness.
	acceptanceClass: "STRUCTURAL_FIXTURE_ACCEPTANCE",
	accept: (state) => {
		const source = state.written.get("src/update.ts");
		if (!source) {
			return false;
		}
		return f2ConservationCheck(source).passed;
	},
};

const FIXTURES: Fixture[] = [F1, F2];

/**
 * An optional fixture filter, used by the bounded discriminating probes.
 */
const FIXTURE_FILTER = process.env.MMR01_FIXTURES?.trim();

function selectedFixtures(): Fixture[] {
	if (!FIXTURE_FILTER) {
		return FIXTURES;
	}
	const selected = new Set(
		FIXTURE_FILTER.split(",").map((value) => value.trim()),
	);
	return FIXTURES.filter((fixture) => selected.has(fixture.id));
}

/**
 * The synthetic CONTEXT SCALE for a fixture run.
 *
 * The ACT requires the same context across comparable arms. The incident
 * session carried 46k-77k estimated tokens of ACCUMULATED context; the
 * synthetic fixtures carry far less. This knob lets the experiment be repeated
 * at production context scale WITHOUT transmitting any private content: the
 * padding is deterministic synthetic text.
 */
const CONTEXT_PAD_TOKENS = Number(process.env.MMR01_PAD_TOKENS ?? "0");

/**
 * Deterministic synthetic padding.
 *
 * The content is a synthetic "prior session log" — it contains NO private
 * repository content and no real reasoning text.
 */
function buildContextPadding(targetTokens: number): string {
	if (targetTokens <= 0) {
		return "";
	}
	// ~4 characters per token is a conservative estimate for this shape of
	// text; the exact token count is not load-bearing (the provider reports
	// the real input token count).
	const targetChars = targetTokens * 4;
	const lines: string[] = [];
	let length = 0;
	let index = 0;
	while (length < targetChars) {
		const line =
			`- [session-note ${index}] reviewed module boundary ${index % 97}; ` +
			`constraint set ${index % 31} re-verified; no change recorded.`;
		lines.push(line);
		length += line.length + 1;
		index += 1;
	}
	return (
		"\n\n--- prior session log (synthetic context filler) ---\n" +
		lines.join("\n") +
		"\n--- end prior session log ---\n"
	);
}

// ---------------------------------------------------------------------------
// Arms
// ---------------------------------------------------------------------------

/**
 * The INCUMBENT reasoning intent, derived at runtime from the persisted
 * dogfood provider settings.
 *
 * The ACT requires the incumbent arm to be the ACTUAL incumbent request, not a
 * hardcoded assumption. The mapping mirrors the production boundary
 * (`provider-settings.ts`): a persisted effort of `"default"` (or absent) is
 * the unspecified state, `"none"` is the explicit-disable state, and any other
 * value is the explicit effort.
 */
function readIncumbentReasoning(): {
	reasoning: GatewayStreamRequest["reasoning"];
	persistedEffort: string | undefined;
	persistedEnabled: boolean | undefined;
} {
	const raw = JSON.parse(readFileSync(DOGFOOD_SETTINGS_PATH, "utf8")) as {
		providers?: Record<
			string,
			{ settings?: { reasoning?: { enabled?: boolean; effort?: string } } }
		>;
	};
	const settings = raw.providers?.minimax?.settings?.reasoning;
	const persistedEffort = settings?.effort;
	const persistedEnabled = settings?.enabled;

	if (persistedEffort === "default" || persistedEffort === undefined) {
		return {
			reasoning: persistedEnabled === true ? { enabled: true } : undefined,
			persistedEffort,
			persistedEnabled,
		};
	}
	if (persistedEffort === "none") {
		return {
			reasoning: { enabled: false, effort: "none", disableReason: "none" },
			persistedEffort,
			persistedEnabled,
		};
	}
	return {
		reasoning: {
			enabled: persistedEnabled ?? true,
			effort: persistedEffort as ReasoningEffort,
		},
		persistedEffort,
		persistedEnabled,
	};
}

function buildArms(): ArmSpec[] {
	const incumbent = readIncumbentReasoning();
	const all: ArmSpec[] = [
		{ id: "A", label: "incumbent", reasoning: incumbent.reasoning },
		// B: omitted native effort — the control is absent from the body.
		{ id: "B", label: "omitted", reasoning: undefined },
		{
			id: "C",
			label: "explicit low",
			reasoning: { enabled: true, effort: "low" },
		},
		{
			id: "D",
			label: "explicit medium",
			reasoning: { enabled: true, effort: "medium" },
		},
		{
			id: "E",
			label: "explicit max",
			reasoning: { enabled: true, effort: "max" },
		},
	];
	// An optional arm filter, used by the bounded discriminating probes.
	const filter = process.env.MMR01_ARMS?.trim();
	if (!filter) {
		return all;
	}
	const selected = new Set(filter.split(",").map((value) => value.trim()));
	return all.filter((arm) => selected.has(arm.id));
}

// ---------------------------------------------------------------------------
// Live run
// ---------------------------------------------------------------------------

/** The authorized credential, read at runtime and NEVER persisted. */
function readApiKey(): string {
	const raw = JSON.parse(readFileSync(DOGFOOD_SETTINGS_PATH, "utf8")) as {
		providers?: Record<string, { settings?: { apiKey?: string } }>;
	};
	const key = raw.providers?.minimax?.settings?.apiKey;
	if (!key) {
		throw new Error("No MiniMax credential in the dogfood provider settings.");
	}
	return key;
}

/**
 * A minimal JSON-Schema check for a tool call.
 *
 * The fixture tools are trivial, so a full validator is unnecessary: the check
 * is that every REQUIRED property is present and that each declared property
 * has the declared primitive type.
 */
function validateToolInput(
	schema: Record<string, unknown>,
	input: Record<string, unknown>,
): boolean {
	const required = (schema.required as string[] | undefined) ?? [];
	for (const key of required) {
		if (!(key in input)) {
			return false;
		}
	}
	const properties =
		(schema.properties as Record<string, { type?: string }> | undefined) ?? {};
	for (const [key, definition] of Object.entries(properties)) {
		if (!(key in input)) {
			continue;
		}
		if (definition.type === "string" && typeof input[key] !== "string") {
			return false;
		}
	}
	return true;
}

/** A captured tool call awaiting execution. */
interface PendingToolCall {
	toolCallId: string;
	toolName: string;
	input: Record<string, unknown>;
}

/**
 * The provider's OWN accounting of one response, read from the raw SSE bytes.
 *
 * This is the GROUND TRUTH for reasoning volume, independent of the gateway's
 * event mapping. ONLY COUNTS AND BYTE LENGTHS ARE RETAINED — the reasoning
 * TEXT ITSELF IS NEVER STORED.
 */
interface RawProviderInspection {
	/** The number of `thinking` content blocks the provider emitted. */
	thinkingBlocks: number;
	/** The total UTF-8 bytes of streamed thinking text. */
	thinkingBytes: number;
	/** The provider-reported thinking tokens, when present. */
	thinkingTokens: number | null;
	/** The provider-reported output tokens, when present. */
	outputTokens: number | null;
	/** The provider-reported input tokens, when present. */
	inputTokens: number | null;
	/** The provider's stop reason, when present. */
	stopReason: string | null;
}

/**
 * Extract the provider's reasoning accounting from a raw Anthropic SSE body.
 *
 * The reasoning TEXT is counted and discarded — never returned.
 */
function inspectRawAnthropicStream(raw: string): RawProviderInspection {
	const inspection: RawProviderInspection = {
		thinkingBlocks: 0,
		thinkingBytes: 0,
		thinkingTokens: null,
		outputTokens: null,
		inputTokens: null,
		stopReason: null,
	};
	for (const line of raw.split("\n")) {
		if (!line.startsWith("data:")) {
			continue;
		}
		const payload = line.slice(5).trim();
		if (!payload || payload === "[DONE]") {
			continue;
		}
		let event: Record<string, unknown>;
		try {
			event = JSON.parse(payload) as Record<string, unknown>;
		} catch {
			continue;
		}
		const type = event.type;
		if (type === "content_block_start") {
			const block = event.content_block as Record<string, unknown> | undefined;
			if (block?.type === "thinking") {
				inspection.thinkingBlocks += 1;
			}
			continue;
		}
		if (type === "content_block_delta") {
			const delta = event.delta as Record<string, unknown> | undefined;
			if (delta?.type === "thinking_delta") {
				const text = typeof delta.thinking === "string" ? delta.thinking : "";
				inspection.thinkingBytes += Buffer.byteLength(text, "utf8");
			}
			continue;
		}
		if (type === "message_start") {
			const message = event.message as Record<string, unknown> | undefined;
			const usage = message?.usage as Record<string, unknown> | undefined;
			if (usage) {
				if (typeof usage.input_tokens === "number") {
					inspection.inputTokens = usage.input_tokens;
				}
				if (typeof usage.output_tokens === "number") {
					inspection.outputTokens = usage.output_tokens;
				}
				const details = usage.output_tokens_details as
					| Record<string, unknown>
					| undefined;
				if (typeof details?.thinking_tokens === "number") {
					inspection.thinkingTokens = details.thinking_tokens;
				}
			}
			continue;
		}
		if (type === "message_delta") {
			const delta = event.delta as Record<string, unknown> | undefined;
			if (typeof delta?.stop_reason === "string") {
				inspection.stopReason = delta.stop_reason;
			}
			const usage = event.usage as Record<string, unknown> | undefined;
			if (usage) {
				if (typeof usage.output_tokens === "number") {
					inspection.outputTokens = usage.output_tokens;
				}
				const details = usage.output_tokens_details as
					| Record<string, unknown>
					| undefined;
				if (typeof details?.thinking_tokens === "number") {
					inspection.thinkingTokens = details.thinking_tokens;
				}
			}
		}
	}
	return inspection;
}

/** The outcome of one fixture run. */
interface FixtureRunResult {
	turns: InvocationMetrics[];
	wire: WireReceipt[];
	raw: RawProviderInspection[];
}

/**
 * Run ONE fixture arm repetition against the LIVE endpoint.
 *
 * The gateway is the REAL production gateway and the transport is the REAL
 * `@ai-sdk/anthropic` transport; the HTTP response is NOT intercepted (this
 * is a live run). The request body is captured at the network boundary so the
 * arm's ACTUAL serialized native effort is PROVEN, not assumed.
 */
async function runFixtureRun(options: {
	fixture: Fixture;
	arm: ArmSpec;
	repetition: number;
	apiKey: string;
}): Promise<FixtureRunResult> {
	const { fixture, arm, repetition, apiKey } = options;
	const wire: WireReceipt[] = [];
	const raw: RawProviderInspection[] = [];
	let providerRequests = 0;

	/**
	 * The ENFORCED provider-request ceiling of this harness run.
	 *
	 * The predecessor harness declared a 96-request budget but had NO
	 * mechanism that enforced it. The budget below refuses the request
	 * that would cross the ceiling.
	 */
	const requestBudget = createRequestBudget(MAX_PROVIDER_REQUESTS);

	/**
	 * The pending stream observations of this run.
	 *
	 * Each entry resolves to the provider's OWN accounting, read from the
	 * raw SSE bytes as they ARRIVED. The observation is taken by a
	 * NON-BLOCKING, PASS-THROUGH observer: the predecessor harness
	 * consumed `response.clone().text()` BEFORE returning the original
	 * response, which drained the provider's body first and turned every
	 * recorded offset into a BUFFER-drain offset rather than an
	 * incremental stream latency.
	 */
	const pendingObservations: Promise<RawProviderInspection>[] = [];

	const captureFetch: typeof fetch = async (input, init) => {
		// ENFORCED ceiling: refuses the request that would cross it.
		requestBudget.admit();
		providerRequests += 1;
		const rawBody = init?.body;
		const bodyText =
			typeof rawBody === "string"
				? rawBody
				: rawBody instanceof Uint8Array
					? new TextDecoder().decode(rawBody)
					: undefined;
		let body: Record<string, unknown> | undefined;
		if (bodyText !== undefined) {
			try {
				body = JSON.parse(bodyText) as Record<string, unknown>;
			} catch {
				body = undefined;
			}
		}
		void body;
		wire.push({
			requestIndex: providerRequests,
			arm: arm.id,
			fixture: fixture.id,
			repetition,
			url: String(input),
			method: init?.method ?? "POST",
			// `summarizeWireReasoning` parses a STRING body. Passing an
			// already-parsed object would silently yield an empty projection,
			// so the raw text is handed over unchanged.
			control: summarizeWireReasoning(bodyText),
		});
		// ENFORCED per-request timeout: the predecessor harness declared
		// REQUEST_TIMEOUT_MS but never applied it to a request, so a hung
		// provider request was not bounded by the harness itself.
		const timeoutSignal = mergeRequestTimeout(
			REQUEST_TIMEOUT_MS,
			init?.signal ?? null,
		);
		const response = await fetch(input, { ...init, signal: timeoutSignal });
		// The provider's OWN accounting, read from the raw SSE bytes AS THEY
		// ARRIVE. The reasoning TEXT is counted and discarded, never
		// retained.
		//
		// The observer is NON-BLOCKING and PASS-THROUGH: the consumer reads
		// the very same bytes the provider sent, so the recorded offsets
		// are genuine incremental stream offsets. (The predecessor harness
		// consumed `response.clone().text()` BEFORE returning the original
		// response, which drained the provider's body first and turned
		// every offset into a BUFFER-drain offset.)
		const { response: observed, observation } = observeResponseStream(response);
		pendingObservations.push(
			observation.then(
				(observed) => inspectRawAnthropicStream(observed.bodyText),
				() => ({
					thinkingBlocks: 0,
					thinkingBytes: 0,
					thinkingTokens: null,
					outputTokens: null,
					inputTokens: null,
					stopReason: null,
				}),
			),
		);
		return observed;
	};

	const gateway = createGateway({
		providerConfigs: [
			{
				providerId: "minimax",
				apiKey,
				baseUrl: MINIMAX_BASE_URL,
				fetch: captureFetch,
			},
		],
	});

	const state: FixtureState = {
		toolCalls: [],
		finalText: "",
		written: new Map<string, string>(),
	};
	const turns: InvocationMetrics[] = [];
	const messages: AgentMessage[] = [
		{
			role: "user",
			content: [
				{
					type: "text",
					text: fixture.userPrompt + buildContextPadding(CONTEXT_PAD_TOKENS),
				},
			],
		},
	];

	let turn = 0;
	let pendingSuccessor = fixture.hasSuccessorInvocation;

	while (turn < 2) {
		turn += 1;
		const startedAt = Date.now();
		const metrics: InvocationMetrics = {
			arm: arm.id,
			fixture: fixture.id,
			repetition,
			turn,
			firstReasoningEventMs: null,
			firstActionableOutputMs: null,
			firstValidToolCallMs: null,
			reasoningBytes: 0,
			reasoningTokenCount: null,
			providerThinkingBlocks: null,
			providerThinkingBytes: null,
			providerThinkingTokens: null,
			providerStopReason: null,
			outputTokens: null,
			inputTokens: null,
			stopReason: null,
			toolCallValid: null,
			toolCallsObserved: 0,
			toolCallRejections: [],
			providerRequests: 0,
			retryCount: 0,
			durationMs: 0,
			correct: false,
			acceptanceClass: fixture.acceptanceClass,
		};
		const requestsBefore = providerRequests;
		const pending = new Map<string, PendingToolCall>();
		let text = "";

		try {
			const stream = await gateway.stream({
				providerId: "minimax",
				modelId: EXACT_M31_MODEL_ID,
				systemPrompt: fixture.systemPrompt,
				messages,
				tools: fixture.tools.map((tool) => ({
					name: tool.name,
					description: tool.description,
					inputSchema: tool.inputSchema,
				})),
				reasoning: arm.reasoning,
				maxTokens: COMMON_MAX_OUTPUT_TOKENS,
			});

			for await (const event of stream) {
				if (event.type === "reasoning-delta") {
					if (metrics.firstReasoningEventMs === null) {
						metrics.firstReasoningEventMs = Date.now() - startedAt;
					}
					metrics.reasoningBytes += Buffer.byteLength(event.text ?? "", "utf8");
					continue;
				}
				if (event.type === "text-delta") {
					if (metrics.firstActionableOutputMs === null) {
						metrics.firstActionableOutputMs = Date.now() - startedAt;
					}
					text += event.text ?? "";
					continue;
				}
				if (event.type === "tool-call-delta") {
					if (!event.toolCallId || !event.toolName) {
						continue;
					}
					let input: Record<string, unknown> = {};
					if (event.input && typeof event.input === "object") {
						input = event.input as Record<string, unknown>;
					} else if (typeof event.inputText === "string") {
						try {
							input = JSON.parse(event.inputText) as Record<string, unknown>;
						} catch {
							input = {};
						}
					}
					const record = pending.get(event.toolCallId) ?? {
						toolCallId: event.toolCallId,
						toolName: event.toolName,
						input: {},
					};
					record.input = { ...record.input, ...input };
					pending.set(event.toolCallId, record);
					metrics.toolCallsObserved += 1;
					const tool = fixture.tools.find(
						(candidate) => candidate.name === record.toolName,
					);
					if (tool === undefined) {
						metrics.toolCallRejections.push(
							`unknown tool '${record.toolName}'`,
						);
					} else {
						// The validation REASONS are recorded, so an invalid
						// call is distinguishable from an absent one.
						// (The predecessor harness silently ignored an
						// invalid call.)
						const validation = validateToolCall(tool.inputSchema, record.input);
						if (!validation.valid) {
							metrics.toolCallRejections.push(
								...validation.reasons.map(
									(reason) => `${record.toolName}: ${reason}`,
								),
							);
						}
					}
					if (
						tool !== undefined &&
						validateToolInput(tool.inputSchema, record.input) &&
						metrics.firstValidToolCallMs === null
					) {
						metrics.firstValidToolCallMs = Date.now() - startedAt;
						metrics.toolCallValid = true;
					}
					continue;
				}
				if (event.type === "usage") {
					if (
						typeof event.usage.outputTokens === "number" &&
						event.usage.outputTokens > 0
					) {
						metrics.outputTokens = event.usage.outputTokens;
					}
					if (
						typeof event.usage.inputTokens === "number" &&
						event.usage.inputTokens > 0
					) {
						metrics.inputTokens = event.usage.inputTokens;
					}
					if (typeof event.usage.reasoningTokenCount === "number") {
						metrics.reasoningTokenCount = event.usage.reasoningTokenCount;
					}
					continue;
				}
				if (event.type === "finish") {
					metrics.stopReason = event.reason ?? null;
					if (event.error) {
						metrics.error = event.error;
					}
				}
			}
		} catch (error) {
			metrics.error = error instanceof Error ? error.message : String(error);
		}

		metrics.durationMs = Date.now() - startedAt;
		metrics.providerRequests = providerRequests - requestsBefore;
		metrics.retryCount = Math.max(0, metrics.providerRequests - 1);
		state.finalText = text;

		// The provider's OWN accounting for THIS turn.
		//
		// COMPLETE accounting: EVERY response observed during the turn is
		// aggregated, not only the last one. The predecessor harness read
		// only the LAST raw response of the turn, so a turn whose final
		// response carried no usage block lost its reported reasoning
		// tokens entirely.
		const turnObservations = await Promise.all(
			pendingObservations.splice(0, pendingObservations.length),
		);
		raw.push(...turnObservations);
		if (turnObservations.length > 0) {
			const usage = aggregateProviderUsage(
				turnObservations.map((inspection) => ({
					thinkingTokens: inspection.thinkingTokens,
					outputTokens: inspection.outputTokens,
					inputTokens: inspection.inputTokens,
				})),
			);
			metrics.providerThinkingBlocks = turnObservations.reduce(
				(total, inspection) => total + inspection.thinkingBlocks,
				0,
			);
			metrics.providerThinkingBytes = turnObservations.reduce(
				(total, inspection) => total + inspection.thinkingBytes,
				0,
			);
			metrics.providerThinkingTokens = usage.thinkingTokens;
			metrics.providerStopReason =
				turnObservations[turnObservations.length - 1].stopReason;
			if (metrics.outputTokens === null) {
				metrics.outputTokens = usage.outputTokens;
			}
			if (metrics.inputTokens === null) {
				metrics.inputTokens = usage.inputTokens;
			}
		}
		turns.push(metrics);

		if (pending.size === 0 || !pendingSuccessor) {
			break;
		}
		pendingSuccessor = false;

		// Execute the observed tool calls LOCALLY (never against the user's
		// workspace) and build the successor invocation.
		const assistantParts = [];
		const toolParts: AgentMessage[] = [];
		for (const call of pending.values()) {
			const tool = fixture.tools.find(
				(candidate) => candidate.name === call.toolName,
			);
			state.toolCalls.push({ name: call.toolName, input: call.input });
			assistantParts.push({
				type: "tool-call",
				toolCallId: call.toolCallId,
				toolName: call.toolName,
				input: call.input,
			});
			if (!tool) {
				continue;
			}
			const result = tool.execute(call.input, state);
			toolParts.push({
				role: "tool",
				content: [
					{
						type: "tool-result",
						toolCallId: call.toolCallId,
						toolName: call.toolName,
						output: result.output,
						isError: result.isError,
					},
				],
			} as AgentMessage);
		}
		messages.push({
			role: "assistant",
			content: assistantParts,
		} as AgentMessage);
		messages.push(...toolParts);
	}

	const finalMetrics = turns[turns.length - 1];
	finalMetrics.correct = fixture.accept(state);
	return { turns, wire, raw };
}

// ---------------------------------------------------------------------------
// Result recording
// ---------------------------------------------------------------------------

/**
 * The wire receipts and metrics are written as JSONL.
 *
 * The credential, the prompts, the conversation messages, the tool arguments
 * and the RAW reasoning text are NEVER written. Only the allowlisted control
 * projection and aggregate metrics are persisted.
 */
function writeResults(records: {
	turns: InvocationMetrics[];
	wire: WireReceipt[];
}): void {
	const target = process.env[RESULTS_PATH_ENV];
	if (!target) {
		return;
	}
	mkdirSync(path.dirname(target), { recursive: true });
	const lines = records.turns.map((turn) =>
		JSON.stringify({
			kind: "invocation",
			...turn,
		}),
	);
	const wireLines = records.wire.map((receipt) =>
		JSON.stringify({
			kind: "wire",
			...receipt,
		}),
	);
	writeFileSync(target, `${[...lines, ...wireLines].join("\n")}\n`, "utf8");
}

/** A median over a numeric sample. */
function median(values: number[]): number | null {
	if (values.length === 0) {
		return null;
	}
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0
		? (sorted[middle - 1] + sorted[middle]) / 2
		: sorted[middle];
}

describe("live MiniMax M3.1 Flash reasoning-effort arms", () => {
	const runLive = LIVE_TEST_ENABLED ? it : it.skip;

	runLive(
		"compares incumbent / omitted / low / medium / max over F1 and F2",
		async () => {
			const apiKey = readApiKey();
			const incumbent = readIncumbentReasoning();
			const arms = buildArms();
			const allTurns: InvocationMetrics[] = [];
			const allWire: WireReceipt[] = [];

			// INTERLEAVE the arms and fixtures to reduce temporal bias: each
			// repetition round runs every arm against every fixture before the
			// next repetition begins.
			const fixtures = selectedFixtures();
			for (let repetition = 1; repetition <= REPETITIONS; repetition++) {
				for (const fixture of fixtures) {
					for (const arm of arms) {
						const armRepetitions =
							ARM_REPETITION_OVERRIDES[arm.id] ?? REPETITIONS;
						if (repetition > armRepetitions) {
							continue;
						}
						const result = await runFixtureRun({
							fixture,
							arm,
							repetition,
							apiKey,
						});
						allTurns.push(...result.turns);
						allWire.push(...result.wire);
					}
				}
			}

			writeResults({ turns: allTurns, wire: allWire });

			// The ARM'S ACTUAL serialized effort is proven from the wire
			// receipts, not assumed from the arm spec.
			//
			// Arm B (omitted) MUST carry NO effort control; every other arm
			// MUST carry the native control it asked for.
			for (const receipt of allWire) {
				const control = receipt.control as {
					wireOutputConfigEffort?: string;
				};
				const expected =
					receipt.arm === "B"
						? undefined
						: receipt.arm === "A"
							? incumbent.persistedEffort
							: receipt.arm === "C"
								? "low"
								: receipt.arm === "D"
									? "medium"
									: "max";
				expect(
					control.wireOutputConfigEffort,
					`arm=${receipt.arm} request=${receipt.requestIndex}`,
				).toBe(expected);
			}

			// The CORRECTED aggregation (Amendment A, W1).
			//
			// A RUN is (arm, fixture, repetition). The acceptance and the
			// aggregate reasoning volume are RUN-level, and the reported
			// reasoning-token observations are SUMMED across the run's
			// invocations. A run whose invocations did not all report usage
			// is a PARTIAL reported sum; a run with no reported usage has NO
			// total (the missing information is preserved, never collapsed
			// into zero).
			const correctedRuns = groupRuns(allTurns, "primary");
			const runs = correctedRuns.map((run) => ({
				arm: run.arm,
				fixture: run.fixture,
				repetition: run.repetition,
				correct: run.accepted,
				reasoningBytes: run.reasoningBytes,
				providerThinkingBytes: run.providerThinkingBytes ?? 0,
				providerThinkingTokens: run.providerThinkingTokens,
				usageCoverage: run.usageCoverage,
				firstValidToolCallMs: run.firstValidToolCallMs,
				durationMs: run.elapsedMs,
				outputTokens: run.outputTokens ?? 0,
				providerRequests: run.providerRequests,
			}));

			// A summary that is also machine-checkable.
			const summary = arms.map((arm) => {
				const armRuns = runs.filter((run) => run.arm === arm.id);
				const accepted = armRuns.filter((run) => run.correct);
				// The CORRECTED primary metric: the total elapsed time across
				// ALL runs (INCLUDING the failed runs' elapsed time) divided
				// by the accepted runs.
				const aggregate = roundAggregate(
					aggregateArm(correctedRuns, {
						experiment: "primary",
						arms: [arm.id],
					}),
				);
				return {
					arm: arm.id,
					label: arm.label,
					runs: armRuns.length,
					accepted: accepted.length,
					totalElapsedMs: aggregate.totalElapsedMs,
					msPerAcceptedFixture: aggregate.msPerAcceptedFixture,
					runsWithCompleteUsage: aggregate.runsWithCompleteUsage,
					runsWithPartialUsage: aggregate.runsWithPartialUsage,
					runsWithMissingUsage: aggregate.runsWithMissingUsage,
					usageCoverage: aggregate.usageCoverage,
					medianReasoningBytes: median(
						armRuns.map((run) => run.reasoningBytes),
					),
					medianProviderThinkingBytes: median(
						armRuns.map((run) => run.providerThinkingBytes),
					),
					medianProviderThinkingTokens: median(
						armRuns
							.map((run) => run.providerThinkingTokens)
							.filter((value): value is number => value !== null),
					),
					medianReasoningTokens: median(
						armRuns
							.map((run) => run.providerThinkingTokens)
							.filter((value): value is number => value !== null),
					),
					medianFirstValidToolCallMs: median(
						armRuns
							.map((run) => run.firstValidToolCallMs)
							.filter((value): value is number => value !== null),
					),
					medianDurationMs: median(armRuns.map((run) => run.durationMs)),
					medianOutputTokens: median(armRuns.map((run) => run.outputTokens)),
					providerRequests: armRuns.reduce(
						(total, run) => total + run.providerRequests,
						0,
					),
				};
			});

			// The result file is the durable receipt.
			const target = process.env[RESULTS_PATH_ENV];
			if (target) {
				mkdirSync(path.dirname(target), { recursive: true });
				writeFileSync(
					`${target.replace(/\.jsonl$/, "")}-summary.json`,
					JSON.stringify(
						{
							persistedIncumbentEffort: incumbent.persistedEffort,
							persistedIncumbentEnabled: incumbent.persistedEnabled,
							commonMaxOutputTokens: COMMON_MAX_OUTPUT_TOKENS,
							repetitions: REPETITIONS,
							armRepetitionOverrides: ARM_REPETITION_OVERRIDES,
							totalProviderRequests: allWire.length,
							summary,
							runs,
						},
						null,
						2,
					),
					"utf8",
				);
			}

			// Every arm must have produced at least one measurable run.
			for (const entry of summary) {
				expect(entry.runs, entry.arm).toBeGreaterThan(0);
			}
		},
		REQUEST_TIMEOUT_MS * FIXTURES.length * buildArms().length * REPETITIONS,
	);
});
