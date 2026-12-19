/**
 * ACT-CLINEMM-VTK-CFP-04 — LOCAL COMPACTION CONCURRENCY AND RECOVERY QUALIFICATION.
 *
 * SYNTHETIC_REAL_PRODUCTION_SEAM. Every hop is the REAL production path over a
 * REAL disposable local store; the summarizer is a deterministic double (no
 * live provider, NOT LIVE). This fixture REUSES the CFP-03 exact-fact comparator
 * (`compareExactFacts` / `parseCarriedFactsFromText`, copied verbatim from
 * `cfp03.exact-fact-correspondence.witness.test.ts`) and the CMP06 deterministic
 * held-write gate (`createHeldBackend`), with ONLY the minimal test-only
 * scheduling/failure controls needed to observe the production boundaries.
 *
 * Connected chain (identical to CFP-03, with concurrency/recovery controls):
 *
 *   independent canonical source (fixture tool-call/result events)
 *     -> createSessionCompactionStateAwarePrepareTurn (host-installed seam)
 *       -> real saveState -> persistActiveSessionCompactionState
 *         -> canPersistCompactionState (scope + projectability)
 *         -> enqueueCompactionStateWrite (real per-session write queue)
 *           -> durable-commit abort check -> stale check
 *           -> persistSessionCompactionState -> FileSessionService atomic file
 *         -> in-memory `session.compactionState = state` AFTER the write
 *     -> host.readSessionMessages() (real persisted canonical transcript)
 *     -> readSessionCompactionState + parseSessionCompactionState
 *     -> projectSessionCompactionState (deterministic consumer projection)
 *     -> independent comparison of EXACT canonical facts (CFP-03 comparator)
 *
 * EXACT-FACT DOMAIN (bounded, declared — see CFP04-LOCAL-TRANSITION-CONTRACT.md):
 *   class EvidenceAndVerification, scope = conversation/session, verified
 *   tool-outcome records. Compared fields per fact: alias order (`ev-N`,
 *   publication-local), published tool label, verified status, subject
 *   classifications, command count. Canonical toolUseId/provenance is
 *   DELIBERATELY NOT carried; canonical identity is checked INDEPENDENTLY at the
 *   transcript/authority boundary (`extractVerifiedToolOutcomes` over the
 *   persisted canonical transcript). The domain stays below
 *   MAX_CARRIED_OUTCOMES=12 (CFP-05 owns capacity/overflow).
 *
 * LOCAL FAILURE MODEL (what execution actually witnesses):
 *   - graceful in-process host recreation over the SAME persisted files
 *     (Q05). NOT power-loss crash consistency, NOT fsync/rename atomicity
 *     across files, NOT general durable linearizability.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MessageWithMetadata } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileSessionService } from "../../session/services/file-session-service";
import {
	canonicalSourceMessages,
	createSessionCompactionState,
	parseSessionCompactionState,
	projectSessionCompactionState,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import { extractVerifiedToolOutcomes } from "../../extensions/context/evidence-continuity";
import type { CoreSessionConfig } from "../../types/config";
import { LocalRuntimeHost as RuntimeHostUnderTest } from "./local-runtime-host";
import { type StartSessionInput, splitCoreSessionConfig } from "./runtime-host";

const distinctId = "cfp04-local-concurrency-recovery";

/** The exact carried-fact record this domain compares (same as CFP-03). */
interface CarriedFact {
	readonly alias: string;
	readonly toolLabel: string;
	readonly status: string;
	readonly subjects: readonly string[];
	readonly commandCount: number;
}
/** CFP-03's precise emitted-format parser (independent of the renderer). */
function parseCarriedFactsFromText(text: string): {
	found: boolean;
	facts: CarriedFact[];
} {
	const begin = text.indexOf("<!-- cline-evidence:begin -->");
	const end = text.indexOf("<!-- cline-evidence:end -->");
	if (begin === -1 || end === -1 || end < begin) {
		return { found: false, facts: [] };
	}
	const body = text.slice(
		begin + "<!-- cline-evidence:begin -->".length,
		end,
	);
	const facts: CarriedFact[] = [];
	for (const raw of body.split("\n")) {
		const m = /^-\s+(.+?)\s+\((ev-\d+)\):\s+(\w+)(?:\s+—\s+(.*))?$/.exec(
			raw.trim(),
		);
		if (!m) continue;
		const details = m[4] ? m[4].split("; ") : [];
		let commandCount = 1;
		const subjects: string[] = [];
		for (const detail of details) {
			const count = /^(\d+)\s+commands?$/.exec(detail);
			if (count) {
				commandCount = Number(count[1]);
			} else if (detail.length > 0) {
				subjects.push(detail);
			}
		}
		facts.push({
			alias: m[2]!,
			toolLabel: m[1]!,
			status: m[3]!,
			subjects,
			commandCount,
		});
	}
	return { found: true, facts };
}

/** CFP-03's EXACT comparator (every acceptance scenario + its controls). */
function compareExactFacts(
	expected: readonly CarriedFact[],
	actual: readonly CarriedFact[],
): { equal: boolean; differences: string[] } {
	const differences: string[] = [];
	if (expected.length !== actual.length) {
		differences.push(
			`count: expected ${expected.length}, actual ${actual.length}`,
		);
	}
	const n = Math.max(expected.length, actual.length);
	for (let i = 0; i < n; i += 1) {
		const e = expected[i];
		const a = actual[i];
		if (!e) {
			differences.push(`[${i}] unexpected actual ${JSON.stringify(a)}`);
			continue;
		}
		if (!a) {
			differences.push(`[${i}] missing actual for ${JSON.stringify(e)}`);
			continue;
		}
		if (e.alias !== a.alias)
			differences.push(`[${i}] alias expected ${e.alias}, actual ${a.alias}`);
		if (e.toolLabel !== a.toolLabel)
			differences.push(
				`[${i}] toolLabel expected ${e.toolLabel}, actual ${a.toolLabel}`,
			);
		if (e.status !== a.status)
			differences.push(`[${i}] status expected ${e.status}, actual ${a.status}`);
		if (e.commandCount !== a.commandCount)
			differences.push(
				`[${i}] commandCount expected ${e.commandCount}, actual ${a.commandCount}`,
			);
		if (JSON.stringify(e.subjects) !== JSON.stringify(a.subjects))
			differences.push(
				`[${i}] subjects expected ${JSON.stringify(e.subjects)}, actual ${JSON.stringify(a.subjects)}`,
			);
	}
	return { equal: differences.length === 0, differences };
}



// ---------------------------------------------------------------- fixtures

function userTurn(text: string): MessageWithMetadata {
	return { role: "user", content: [{ type: "text", text }] };
}
function assistantTurn(text: string): MessageWithMetadata {
	return { role: "assistant", content: [{ type: "text", text }] };
}
function toolCall(
	id: string,
	name: string,
	input: Record<string, unknown>,
): MessageWithMetadata {
	return { role: "assistant", content: [{ type: "tool_use", id, name, input }] };
}
function toolResult(
	toolUseId: string,
	name: string,
	content: unknown,
): MessageWithMetadata {
	return {
		role: "user",
		content: [
			{ type: "tool_result", tool_use_id: toolUseId, name, content } as never,
		],
	};
}
/** One canonical successful tool call/result pair (produces a verified outcome). */
function successfulPair(id: string, command: string): MessageWithMetadata[] {
	return [
		toolCall(id, "run_commands", { commands: [command] }),
		toolResult(id, "run_commands", [
			{ query: command, result: "ok", success: true },
		]),
	];
}
/** A compaction summary message with the metadata the carry-forward attaches to. */
function compactionSummaryMessage(summaryText: string): MessageWithMetadata {
	return {
		role: "user",
		content: [{ type: "text", text: `Context summary:\n\n${summaryText}` }],
		metadata: {
			kind: "compaction_summary",
			displayRole: "system",
			userRunSpan: 1,
			summary: summaryText,
			details: { readFiles: [], modifiedFiles: [] },
			tokensBefore: 1_000,
			generatedAt: 1,
		},
	};
}

function createGate(): { readonly wait: Promise<void>; readonly open: () => void } {
	let open!: () => void;
	const wait = new Promise<void>((resolve) => {
		open = resolve;
	});
	return { wait, open };
}
async function drainMicrotasks(turns = 25): Promise<void> {
	for (let index = 0; index < turns; index += 1) {
		await new Promise<void>((resolve) => setImmediate(resolve));
	}
}

function createConfig(
	overrides: Partial<CoreSessionConfig> = {},
): CoreSessionConfig {
	return {
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: "/tmp/project",
		systemPrompt: "You are a test agent",
		mode: "act",
		enableTools: true,
		enableSpawnAgent: true,
		enableAgentTeams: false,
		...overrides,
	};
}
function normalizeStartInput(
	input: Omit<StartSessionInput, "config" | "localRuntime"> & {
		config: CoreSessionConfig;
	},
): StartSessionInput {
	const split = splitCoreSessionConfig(input.config);
	return { ...input, ...split };
}


/**
 * CMP06's REAL backend over a REAL disposable directory, whose durable
 * replacement can be HELD by a deterministic gate AND fail on either side of
 * the real write:
 *   - `rejectBeforeWrite` throws BEFORE the real writeFileAtomic is entered
 *     (nothing modified — pre-replacement failure);
 *   - `failAfterWrite` calls the REAL write and THEN throws (the
 *     write-succeeded / acknowledgment-failed window — labelled separately).
 */
type HeldBackend = {
	readonly backend: FileSessionService;
	readonly attempts: () => number;
	readonly attempted: (count?: number) => Promise<void>;
	readonly requested: () => Array<{
		sessionId: string;
		state: SessionCompactionState;
	}>;
	readonly release: () => void;
	readonly holdNext: () => void;
	readonly rejectBeforeWrite: (error: Error | undefined) => void;
	readonly failAfterWrite: (error: Error | undefined) => void;
	readonly compactionPath: (sessionId: string) => string;
};
function createHeldBackend(sessionsDir: string): HeldBackend {
	const real = new FileSessionService(sessionsDir);
	let gate = createGate();
	const requested: Array<{
		sessionId: string;
		state: SessionCompactionState;
	}> = [];
	const arrivals: Array<() => void> = [];
	let attempts = 0;
	let released = false;
	let beforeError: Error | undefined;
	let afterError: Error | undefined;
	const original = real.persistSessionCompactionState.bind(real);
	(
		real as unknown as { persistSessionCompactionState: unknown }
	).persistSessionCompactionState = async (sessionId: string, state: unknown) => {
		attempts += 1;
		requested.push({ sessionId, state: state as SessionCompactionState });
		for (const notify of arrivals.splice(0, arrivals.length)) notify();
		if (!released) await gate.wait;
		if (beforeError) throw beforeError;
		await original(sessionId, state as never);
		if (afterError) throw afterError;
	};
	return {
		backend: real,
		attempts: () => attempts,
		attempted: (count = 1) =>
			new Promise<void>((resolve) => {
				if (attempts >= count) {
					resolve();
					return;
				}
				arrivals.push(resolve);
			}),
		requested: () => requested.slice(),
		release: () => {
			released = true;
			gate.open();
		},
		holdNext: () => {
			released = false;
			gate = createGate();
		},
		rejectBeforeWrite: (error) => {
			beforeError = error;
		},
		failAfterWrite: (error) => {
			afterError = error;
		},
		compactionPath: (sessionId) =>
			join(sessionsDir, sessionId, `${sessionId}.compaction.json`),
	};
}


type ProductionPrepareTurn = (
	context: Record<string, unknown>,
) => Promise<Record<string, unknown>>;
type HostHarness = {
	readonly manager: RuntimeHostUnderTest;
	readonly liveMessages: MessageWithMetadata[];
	readonly createAgent: ReturnType<typeof vi.fn>;
};
function createHostHarness(backend: FileSessionService): HostHarness {
	const liveMessages: MessageWithMetadata[] = [];
	const runResult = () => ({
		text: "ok",
		iterations: 1,
		finishReason: "completed",
		usage: { inputTokens: 1, outputTokens: 2, totalCost: 0 },
		messages: [],
		toolCalls: [],
		durationMs: 1,
		model: { id: "mock-model", provider: "mock-provider" },
		startedAt: new Date("2026-01-01T00:00:00.000Z"),
		endedAt: new Date("2026-01-01T00:00:01.000Z"),
	});
	const createAgent = vi.fn(() => ({
		run: vi.fn().mockResolvedValue(runResult()),
		continue: vi.fn().mockResolvedValue(runResult()),
		abort: vi.fn(),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		canStartRun: vi.fn().mockReturnValue(true),
		getAgentId: vi.fn().mockReturnValue("agent-cfp04"),
		getConversationId: vi.fn().mockReturnValue("conv-cfp04"),
		restore: vi.fn(),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn(() => liveMessages),
		messages: liveMessages,
		prepareProviderMessagesForApi: vi.fn(
			async (messages: MessageWithMetadata[]) => messages,
		),
	}));
	const manager = new RuntimeHostUnderTest({
		distinctId,
		sessionService: backend,
		runtimeBuilder: {
			build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
		} as never,
		createAgent: createAgent as never,
	});
	return { manager, liveMessages, createAgent };
}

function buildPrepareTurnContext(input: {
	sessionId: string;
	messages: MessageWithMetadata[];
	abortSignal: AbortSignal;
	emitStatusNotice?: (message: string, metadata?: Record<string, unknown>) => void;
}): Record<string, unknown> {
	return {
		agentId: "agent-cfp04",
		conversationId: input.sessionId,
		parentAgentId: null,
		iteration: 1,
		messages: input.messages,
		apiMessages: input.messages,
		abortSignal: input.abortSignal,
		systemPrompt: "You are a test agent",
		tools: [],
		model: {
			id: "mock-model",
			provider: "mock-provider",
			info: { id: "mock-model", maxInputTokens: 400 },
		},
		emitStatusNotice: input.emitStatusNotice ?? (() => {}),
	};
}

/** The host's own compaction-state write-queue pointer for a session. */
function readWriteQueuePointer(
	manager: RuntimeHostUnderTest,
	sessionId: string,
): Promise<void> | undefined {
	const sessions = Reflect.get(manager, "sessions") as
		| Map<string, { compactionStateWriteQueue?: Promise<void> }>
		| undefined;
	return sessions?.get(sessionId)?.compactionStateWriteQueue;
}

/** The summary text stamped onto the compaction_summary message of a sidecar. */
function sidecarSummaryText(state: SessionCompactionState): string {
	const summary = state.messages.find(
		(m) =>
			(m.metadata as { kind?: string } | undefined)?.kind ===
			"compaction_summary",
	);
	const fromMeta = (summary?.metadata as { summary?: string } | undefined)
		?.summary;
	if (typeof fromMeta === "string" && fromMeta.length > 0) return fromMeta;
	const content = summary?.content;
	if (Array.isArray(content)) {
		return content.map((b) => ((b as { text?: string }).text ?? "")).join("\n");
	}
	return "";
}

/** Effective consumer facts parsed out of a projector output (the summary line). */
function factsOfProjection(
	projected: readonly MessageWithMetadata[],
): { found: boolean; facts: CarriedFact[] } {
	const summary = projected.find(
		(m) =>
			(m.metadata as { kind?: string } | undefined)?.kind ===
			"compaction_summary",
	);
	const text = (() => {
		if (!summary) return "";
		const fromMeta = (summary.metadata as { summary?: string } | undefined)
			?.summary;
		if (typeof fromMeta === "string" && fromMeta.length > 0) return fromMeta;
		const content = summary.content;
		return Array.isArray(content)
			? content.map((b) => ((b as { text?: string }).text ?? "")).join("\n")
			: "";
	})();
	return parseCarriedFactsFromText(text);
}

describe("ACT-CLINEMM-VTK-CFP-04 — local compaction concurrency and recovery", () => {
	let sessionsDir: string;
	let host: RuntimeHostUnderTest | undefined;

	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "cline-cfp04-"));
	});
	afterEach(async () => {
		await host?.dispose();
		host = undefined;
		rmSync(sessionsDir, { recursive: true, force: true });
	});

	async function startCompactingSession(input: {
		sessionId: string;
		backend: FileSessionService;
		messages: MessageWithMetadata[];
		compact: () => Promise<unknown>;
		prompt?: string;
	}): Promise<{ prepareTurn: ProductionPrepareTurn; harness: HostHarness }> {
		const harness = createHostHarness(input.backend);
		host = harness.manager;
		harness.liveMessages.push(...input.messages);
		await harness.manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId: input.sessionId,
					cwd: sessionsDir,
					workspaceRoot: sessionsDir,
					enableAgentTeams: false,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: input.compact as never,
					},
				}),
				initialMessages: input.messages,
				interactive: true,
				...(input.prompt ? { prompt: input.prompt } : {}),
			}),
		);
		const prepareTurn = harness.createAgent.mock.calls[0]?.[0]?.prepareTurn as
			| ProductionPrepareTurn
			| undefined;
		if (!prepareTurn) throw new Error("production prepareTurn seam unavailable");
		return { prepareTurn, harness };
	}

	// Independent canonical fixture: 6 canonical messages, two verified tool
	// outcomes with DISTINCT canonical payloads (subjects "echo" and "ls").
	const h0: MessageWithMetadata[] = [
		userTurn("Correlate the cfp04 findings."),
		...successfulPair("call_cfp04_a", "echo alpha"),
		...successfulPair("call_cfp04_b", "ls"),
		assistantTurn("continuing " + "z".repeat(4000)),
	];
	// Legitimate canonical APPEND (distinct registered fixture outcome).
	const pairC = successfulPair("call_cfp04_c", "pwd");
	const h1: MessageWithMetadata[] = [...h0, ...pairC];
	// A second legitimate canonical APPEND (allowlisted command label: the
	// classification allowlist is finite; "whoami" is NOT in it, so the fact
	// would carry with an empty subject list by design).
	const pairD = successfulPair("call_cfp04_d", "cat notes.txt");
	const h2: MessageWithMetadata[] = [...h1, ...pairD];

	// INDEPENDENT EXPECTED carried facts (derived from the fixture's canonical
	// events, not from the renderer under test):
	const EXPECTED_H0: CarriedFact[] = [
		{ alias: "ev-0", toolLabel: "run_commands", status: "succeeded", subjects: ["echo"], commandCount: 1 },
		{ alias: "ev-1", toolLabel: "run_commands", status: "succeeded", subjects: ["ls"], commandCount: 1 },
	];
	const EXPECTED_H1: CarriedFact[] = [
		...EXPECTED_H0,
		{ alias: "ev-2", toolLabel: "run_commands", status: "succeeded", subjects: ["pwd"], commandCount: 1 },
	];
	const EXPECTED_H2: CarriedFact[] = [
		...EXPECTED_H1,
		{ alias: "ev-3", toolLabel: "run_commands", status: "succeeded", subjects: ["cat"], commandCount: 1 },
	];


	// ─────────────────────────────────────────────────────────────────────
	// W1 — CFP-03 residual closures, in the same fixture/tooling.
	// ─────────────────────────────────────────────────────────────────────

	it("W1-C02F — BOTH compaction episodes: durable sidecar + production projector compared exactly against independent facts", async () => {
		const sessionId = "cfp04-w1c02-two-episodes";
		const held = createHeldBackend(sessionsDir);
		let compactCalls = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				compactCalls += 1;
				return {
					messages: [
						compactionSummaryMessage(`EPISODE ${compactCalls} narrative: distinct text`),
					],
				};
			},
		});
		const controller = new AbortController();
		const notice = (message: string, metadata?: Record<string, unknown>) =>
			notices.push({ message, metadata });

		// EPISODE 1 over h0 (canonical 6).
		const first = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted();
		held.release();
		await first;
		const state1 = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(state1).toBeDefined();
		expect(state1.source_message_count).toBe(6);

		// Canonical authority from ACTUAL source records (never the candidate).
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(h0)).outcomes.map(
				(o) => o.toolUseId,
			),
		).toEqual(["call_cfp04_a", "call_cfp04_b"]);

		// Episode 1: durable carried record + projector output, BOTH compared.
		const ep1Durable = parseCarriedFactsFromText(sidecarSummaryText(state1));
		expect(ep1Durable.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H0, ep1Durable.facts).differences).toEqual(
			[],
		);
		const ep1Projected = projectSessionCompactionState(state1, h0);
		expect(ep1Projected).toBeDefined();
		const ep1Consumer = factsOfProjection(ep1Projected!);
		expect(ep1Consumer.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H0, ep1Consumer.facts).differences).toEqual(
			[],
		);

		// EPISODE 2 over h1 (legitimate canonical append; canonical 8).
		held.holdNext();
		const second = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(2);
		held.release();
		await second;
		expect(compactCalls).toBe(2);
		const state2 = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(state2.source_message_count).toBe(8);
		// Genuinely different boundary AND narrative.
		expect(state2.source_prefix_hash).not.toBe(state1.source_prefix_hash);
		expect(sidecarSummaryText(state2)).not.toBe(sidecarSummaryText(state1));
		expect(sidecarSummaryText(state1)).toContain("EPISODE 1");
		expect(sidecarSummaryText(state2)).toContain("EPISODE 2");
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(h1)).outcomes.map(
				(o) => o.toolUseId,
			),
		).toEqual(["call_cfp04_a", "call_cfp04_b", "call_cfp04_c"]);

		// Episode 2: durable carried record + projector output, BOTH compared
		// against the independently derived extended expected facts.
		const ep2Durable = parseCarriedFactsFromText(sidecarSummaryText(state2));
		expect(ep2Durable.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H1, ep2Durable.facts).differences).toEqual(
			[],
		);
		const ep2Projected = projectSessionCompactionState(state2, h1);
		expect(ep2Projected).toBeDefined();
		const ep2Consumer = factsOfProjection(ep2Projected!);
		expect(ep2Consumer.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H1, ep2Consumer.facts).differences).toEqual(
			[],
		);
		// Earlier facts conserved exactly across the second episode.
		expect(
			compareExactFacts(EXPECTED_H0, ep2Durable.facts.slice(0, 2)).equal,
		).toBe(true);
	});


	it("W1-C03F — adversarial narrative: consumer executes over the PERSISTED sidecar and the canonical transcript is READ BACK through the real store", async () => {
		const sessionId = "cfp04-w1c03-adverse-narrative";
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => ({
				messages: [
					compactionSummaryMessage(
						"C03 narrative: ls was NOT_EXECUTED and echo failed.",
					),
				],
			}),
		});
		// The canonical transcript is persisted through the REAL store path
		// (not inferred from an unchanged JavaScript array).
		await held.backend.persistSessionMessages(
			sessionId,
			h0,
			"You are a test agent",
		);
		const persistedBefore = await harness.manager.readSessionMessages(sessionId);
		expect(persistedBefore).toHaveLength(6);

		const controller = new AbortController();
		const installation = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
			}),
		);
		await held.attempted();
		held.release();
		await installation;

		// Real durable readback of the sidecar.
		const state = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(state).toBeDefined();
		// The incumbent accepted the untrusted narrative PROSE...
		expect(sidecarSummaryText(state)).toContain("NOT_EXECUTED");

		// ...but the named deterministic consumer (the production projector over
		// the PERSISTED sidecar and the PERSISTED canonical transcript) carries
		// the exact verified facts.
		const persistedCanonical = await harness.manager.readSessionMessages(sessionId);
		expect(persistedCanonical).toHaveLength(6);
		const projected = projectSessionCompactionState(state, persistedCanonical);
		expect(projected).toBeDefined();
		const consumer = factsOfProjection(projected!);
		expect(consumer.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H0, consumer.facts).differences).toEqual([]);

		// Canonical source identity is checked INDEPENDENTLY over the persisted
		// canonical record (the carried line does NOT carry toolUseId).
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(persistedCanonical))
				.outcomes.map((o) => o.toolUseId),
		).toEqual(["call_cfp04_a", "call_cfp04_b"]);
		// The carried line does not contain the canonical ids: carried identity
		// is publication-local only (labelled absence, not a claim).
		expect(sidecarSummaryText(state)).not.toContain("call_cfp04_a");
	});


	// ─────────────────────────────────────────────────────────────────────
	// Q01 — Overlapping candidates, stale refusal and committed winner.
	// ─────────────────────────────────────────────────────────────────────

	it("Q01a — older candidate QUEUED behind an in-flight newer commit is refused as stale; the newer wins durably (not inferred from chronology)", async () => {
		const sessionId = "cfp04-q01-overlap";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return {
					messages: [compactionSummaryMessage(`Q01 candidate ${index}`)],
				};
			},
		});
		const controller = new AbortController();
		const notice = (message: string, metadata?: Record<string, unknown>) =>
			notices.push({ message, metadata });

		// Deterministic test-only CLOCK control (no sleeps, no guessed ordering):
		// the candidate's `updated_at` is stamped when the seam constructs it.
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-12-20T10:00:00.000Z"));

		// NEWER candidate (canonical 8) reaches the store and is HELD there.
		const newer = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(1);
		const pointerAfterNewer = readWriteQueuePointer(harness.manager, sessionId);
		expect(pointerAfterNewer).toBeDefined();

		// OLDER candidate (canonical 6), constructed BEFORE the newer one (its
		// own `updated_at` is earlier), is submitted BEHIND it: the production
		// queue ENQUEUES it (pointer identity changes) and it has NOT reached
		// the store yet.
		vi.setSystemTime(new Date("2026-12-20T09:00:00.000Z"));
		const older = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		let pointerAfterOlder = pointerAfterNewer;
		for (let attempt = 0; attempt < 25; attempt += 1) {
			pointerAfterOlder = readWriteQueuePointer(harness.manager, sessionId);
			if (pointerAfterOlder !== pointerAfterNewer) break;
			await drainMicrotasks(1);
		}
		expect(pointerAfterOlder).not.toBe(pointerAfterNewer);
		expect(held.attempts()).toBe(1);

		// Release: the newer candidate commits, then the older reaches the
		// queue front and is refused as STALE — it never reaches the store.
		held.release();
		await newer;
		const olderResult = await older;
		vi.useRealTimers();
		expect(held.attempts()).toBe(1);

		// Durable winner = the NEWER candidate (canonical 8), and the refused
		// older candidate is absent from the durable sidecar.
		const persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(persisted.source_message_count).toBe(8);
		expect(sidecarSummaryText(persisted)).toContain("Q01 candidate 1");
		expect(sidecarSummaryText(persisted)).not.toContain("Q01 candidate 2");

		// Exact consumer facts at the named deterministic consumer.
		const projected = projectSessionCompactionState(persisted, h1)!;
		expect(projected).toBeDefined();
		const consumer = factsOfProjection(projected);
		expect(compareExactFacts(EXPECTED_H1, consumer.facts).differences).toEqual([]);

		// Only the committed candidate published a success notice.
		expect(
			notices.filter((n) => n.message.endsWith("compacted")),
		).toHaveLength(1);
		// The refused installation returned no replacement transcript: the
		// effective provider-visible projection is the original history.
		const replacement = olderResult?.messages as
			| readonly MessageWithMetadata[]
			| undefined;
		expect(replacement).toBeUndefined();
		expect(JSON.stringify(olderResult ?? {})).not.toContain("Q01 candidate 2");
	});


	it("Q01b — REVERSE arrival order: the newer candidate still wins (source cut-off ordering dominates, not arrival)", async () => {
		const sessionId = "cfp04-q01-reverse-order";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const { prepareTurn } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return { messages: [compactionSummaryMessage(`REV candidate ${index}`)] };
			},
		});
		const controller = new AbortController();

		// OLDER candidate (canonical 6) reaches the store first and is HELD.
		const older = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
			}),
		);
		await held.attempted(1);

		// NEWER candidate (canonical 8) is QUEUED behind it.
		const newer = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
			}),
		);
		await drainMicrotasks(5);
		expect(held.attempts()).toBe(1);

		held.release();
		await older;
		await newer;
		// Both writes reached the store: the older committed first (no current
		// state), the newer then superseded it (strictly greater cut-off).
		expect(held.attempts()).toBe(2);
		const persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(persisted.source_message_count).toBe(8);
		expect(sidecarSummaryText(persisted)).toContain("REV candidate 2");
		expect(sidecarSummaryText(persisted)).not.toContain("REV candidate 1");
	});

	it("Q01c — equal-cutoff/tie comparator semantics of the REAL guard (public installation API): equal timestamp ADMITS (last-writer-wins), strictly older REFUSES", async () => {
		const sessionId = "cfp04-q01-tie";
		const held = createHeldBackend(sessionsDir);
		const { harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => ({ messages: [compactionSummaryMessage("unused")] }),
		});
		held.release();
		// Persist the canonical transcript through the REAL store so the host's
		// public installation API has the persisted source it validates against.
		await held.backend.persistSessionMessages(sessionId, h0, "You are a test agent");

		const stateAt = (summary: string, updatedAt: string) =>
			createSessionCompactionState({
				sourceMessages: h0,
				compactedMessages: [compactionSummaryMessage(summary)],
				conversationId: sessionId,
				updatedAt,
			});

		const tieA = stateAt("TIE A", "2026-12-20T00:00:00.000Z");
		const tieB = stateAt("TIE B", "2026-12-20T00:00:00.000Z");
		const older = stateAt("TIE OLDER", "2026-12-19T00:00:00.000Z");

		const first = await harness.manager.updateSessionCompactionState(sessionId, tieA);
		expect(first.updated).toBe(true);
		// EQUAL cut-off AND EQUAL timestamp: the guard's `<` is strict, so the
		// later-arriving equal state is ADMITTED (last-writer-wins).
		const second = await harness.manager.updateSessionCompactionState(sessionId, tieB);
		expect(second.updated).toBe(true);
		let persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(sidecarSummaryText(persisted)).toContain("TIE B");
		// Strictly OLDER timestamp at the same cut-off is REFUSED as stale.
		const third = await harness.manager.updateSessionCompactionState(sessionId, older);
		expect(third.updated).toBe(false);
		expect((third as { reason?: string }).reason).toBe("stale_state");
		persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(sidecarSummaryText(persisted)).toContain("TIE B");
		expect(sidecarSummaryText(persisted)).not.toContain("TIE OLDER");
	});


	// ─────────────────────────────────────────────────────────────────────
	// Q02 — Authoritative source update during asynchronous compaction.
	// ─────────────────────────────────────────────────────────────────────

	it("Q02a — legitimate canonical APPEND while a candidate is held pre-commit: valid prefix stays VALID, tail projected, prior facts exact, new fact recoverable; then a fresh compaction carries it", async () => {
		const sessionId = "cfp04-q02-append-during-compaction";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return {
					messages: [compactionSummaryMessage(`Q02 candidate ${index}`)],
				};
			},
		});
		const controller = new AbortController();
		// Canonical transcript persisted through the REAL store.
		await held.backend.persistSessionMessages(sessionId, h0, "You are a test agent");
		const sourceBefore = await harness.manager.readSessionMessages(sessionId);
		expect(sourceBefore).toHaveLength(6);
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(sourceBefore)).outcomes.map(
				(o) => o.toolUseId,
			),
		).toEqual(["call_cfp04_a", "call_cfp04_b"]);

		// Candidate over h0 is created and HELD at the durable-commit boundary.
		const candidate = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
			}),
		);
		await held.attempted(1);
		const candidateBoundaryCount = (
			held.requested()[0]!.state as SessionCompactionState
		).source_message_count;
		expect(candidateBoundaryCount).toBe(6);

		// LEGITIMATE AUTHORITATIVE EVENT while the candidate is held: the real
		// canonical persistence path appends the distinct registered fixture
		// outcome `call_cfp04_c` (pwd).
		await held.backend.persistSessionMessages(sessionId, h1, "You are a test agent");
		harness.liveMessages.push(...pairC);
		const sourceAfterAppend = await harness.manager.readSessionMessages(sessionId);
		expect(sourceAfterAppend).toHaveLength(8);
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(sourceAfterAppend)).outcomes.map(
				(o) => o.toolUseId,
			),
		).toEqual(["call_cfp04_a", "call_cfp04_b", "call_cfp04_c"]);

		// Release the candidate. Its cut-off is a STRICT PREFIX of the current
		// transcript, so admission is VALID (the canonical append did NOT make
		// the prefix stale).
		held.release();
		await candidate;
		expect(held.attempts()).toBe(1);
		const persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(persisted.source_message_count).toBe(6);
		expect(sidecarSummaryText(persisted)).toContain("Q02 candidate 1");

		// Canonical transcript on disk is UNCHANGED by the compaction step and
		// still carries all three source outcomes.
		const sourceFinal = await harness.manager.readSessionMessages(sessionId);
		expect(sourceFinal).toHaveLength(8);

		// Complete consumer projection = carried records PLUS the actual
		// canonical tail (the tail is NOT conflated with carried field coverage).
		const projected = projectSessionCompactionState(persisted, sourceFinal);
		expect(projected).toBeDefined();
		const carried = factsOfProjection(projected!);
		expect(compareExactFacts(EXPECTED_H0, carried.facts).differences).toEqual([]);
		const tail = projected!.slice(persisted.messages.length);
		expect(tail.length).toBe(2);
		expect(JSON.stringify(tail)).toContain("call_cfp04_c");
		expect(JSON.stringify(tail)).not.toContain("call_cfp04_a");
		// The carried section is TEXT (not structured tool messages): the
		// projected history therefore presents the earlier outcomes as carried
		// records and the NEW outcome structurally in the canonical tail — the
		// two coverages are distinct and both are checked.
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(projected!)).outcomes.map(
				(o) => o.toolUseId,
			),
		).toEqual(["call_cfp04_c"]);
	});


	it("Q02b — INVALID prefix binding is refused by the real host guard (public installation API) and installs nothing", async () => {
		const sessionId = "cfp04-q02-invalid-prefix";
		const held = createHeldBackend(sessionsDir);
		const { harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => ({ messages: [compactionSummaryMessage("unused")] }),
		});
		held.release();
		await held.backend.persistSessionMessages(sessionId, h0, "You are a test agent");
		const bytesPath = held.compactionPath(sessionId);
		// Establish a real committed sidecar so the conservation comparison is
		// against durable bytes (not against an absent file).
		const baseline = await harness.manager.updateSessionCompactionState(
			sessionId,
			createSessionCompactionState({
				sourceMessages: h0,
				compactedMessages: [compactionSummaryMessage("BASELINE SIDECAR")],
				conversationId: sessionId,
				updatedAt: "2026-12-20T00:00:00.000Z",
			}),
		);
		expect(baseline.updated).toBe(true);
		const bytesBefore = readFileSync(bytesPath, "utf8");
		expect(bytesBefore).toContain("BASELINE SIDECAR");
		const attemptsBefore = held.attempts();

		// A state whose prefix hash does NOT match the canonical transcript
		// (its prefix content was changed) — the source-authorized guard must
		// refuse it before any durable replacement.
		const tamperedSource = h0.map((m, i) =>
			i === 1
				? toolCall("call_cfp04_a", "run_commands", { commands: ["echo MUTATED"] })
				: m,
		);
		const badState = createSessionCompactionState({
			sourceMessages: tamperedSource,
			compactedMessages: [compactionSummaryMessage("BAD PREFIX CANDIDATE")],
			conversationId: sessionId,
			updatedAt: "2026-12-21T00:00:00.000Z",
		});
		const refused = await harness.manager.updateSessionCompactionState(
			sessionId,
			badState,
		);
		expect(refused.updated).toBe(false);
		// Nothing was written: durable bytes and store attempt count unchanged.
		expect(readFileSync(bytesPath, "utf8")).toBe(bytesBefore);
		expect(held.attempts()).toBe(attemptsBefore);
	});


	// ─────────────────────────────────────────────────────────────────────
	// Q03 — Cancellation at the actual commit boundary.
	// ─────────────────────────────────────────────────────────────────────

	it("Q03a — candidate cancelled while QUEUED behind an in-flight writer: refused (cancelled), no durable replacement, prior sidecar + consumer facts exact", async () => {
		const sessionId = "cfp04-q03-queued-cancel";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return { messages: [compactionSummaryMessage(`Q03 candidate ${index}`)] };
			},
		});
		const controller = new AbortController();
		const notice = (message: string, metadata?: Record<string, unknown>) =>
			notices.push({ message, metadata });

		// WRITE #1 (canonical 6) reaches the store and is HELD there.
		const first = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(1);
		const pointerAfterFirst = readWriteQueuePointer(harness.manager, sessionId);
		expect(pointerAfterFirst).toBeDefined();

		// WRITE #2 (canonical 8) is ENQUEUED behind the held write.
		const second = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		let pointerAfterSecond = pointerAfterFirst;
		for (let attempt = 0; attempt < 25; attempt += 1) {
			pointerAfterSecond = readWriteQueuePointer(harness.manager, sessionId);
			if (pointerAfterSecond !== pointerAfterFirst) break;
			await drainMicrotasks(1);
		}
		expect(pointerAfterSecond).not.toBe(pointerAfterFirst);
		expect(held.attempts()).toBe(1);

		// Cancellation signalled while WRITE #2 is still QUEUED.
		controller.abort(new Error("cfp04: user cancelled the turn"));
		held.release();
		await first;
		const secondResult = await second;

		// WRITE #2 never reached the store: attempts stays 1.
		expect(held.attempts()).toBe(1);
		// The durable sidecar holds the FIRST committed candidate only.
		const persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(persisted.source_message_count).toBe(6);
		expect(sidecarSummaryText(persisted)).toContain("Q03 candidate 1");
		expect(sidecarSummaryText(persisted)).not.toContain("Q03 candidate 2");

		// Exact prior committed sidecar facts at the named consumer.
		const projected = projectSessionCompactionState(persisted, h1)!;
		expect(projected).toBeDefined();
		// The consumer sees the committed candidate's facts plus the canonical
		// tail (pair c) — the REFUSED candidate's narrative is absent.
		expect(compareExactFacts(EXPECTED_H0, factsOfProjection(projected).facts).differences).toEqual([]);
		expect(JSON.stringify(projected)).not.toContain("Q03 candidate 2");

		// Only the committed write published a success notice.
		expect(notices.filter((n) => n.message.endsWith("compacted"))).toHaveLength(1);
		expect(notices.map((n) => n.message)).toContain("compaction-skipped");
		// Prepared result carried no replacement transcript for the refusal.
		expect(secondResult?.messages).toBeUndefined();
	});


	it("Q03b — cancellation signalled AFTER the observable durable/commit boundary has been crossed does NOT roll the committed write back (characterised, not claimed as rollback)", async () => {
		const sessionId = "cfp04-q03-after-boundary";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return { messages: [compactionSummaryMessage(`Q03b candidate ${index}`)] };
			},
		});
		const controller = new AbortController();
		const notice = (message: string, metadata?: Record<string, unknown>) =>
			notices.push({ message, metadata });

		// The write is INSIDE persistSessionCompactionState (held): the abort
		// check at the durable-commit boundary has already been PASSED.
		const write = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(1);

		// Abort now. The atomic replacement has begun, so the cancellation can
		// no longer refuse it: no blanket rollback after durability.
		controller.abort(new Error("cfp04: cancelled after the durable commit boundary"));
		held.release();
		await write;

		// OBSERVED: the already-committed write is retained on disk.
		const persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(persisted).toBeDefined();
		expect(persisted.source_message_count).toBe(6);
		expect(sidecarSummaryText(persisted)).toContain("Q03b candidate 1");
		expect(held.attempts()).toBe(1);
	});

	// ─────────────────────────────────────────────────────────────────────
	// Q04 — Persistence failure and bounded recovery.
	// ─────────────────────────────────────────────────────────────────────

	it("Q04a — PRE-REPLACEMENT persistence failure: nothing modified, prior sidecar byte-identical, consumer fallback exact, later legal compaction possible", async () => {
		const sessionId = "cfp04-q04-pre-write-failure";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return { messages: [compactionSummaryMessage(`Q04 candidate ${index}`)] };
			},
		});
		const controller = new AbortController();
		const notice = (message: string, metadata?: Record<string, unknown>) =>
			notices.push({ message, metadata });
		await held.backend.persistSessionMessages(sessionId, h0, "You are a test agent");

		// ── prior installation succeeds and becomes the durable state.
		const prior = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(1);
		held.release();
		await prior;
		const priorBytes = readFileSync(held.compactionPath(sessionId), "utf8");
		expect(priorBytes).toContain("Q04 candidate 1");
		notices.length = 0;

		// ── the FAILED installation: the store throws BEFORE the real write.
		held.rejectBeforeWrite(new Error("cfp04: deterministic pre-write failure"));
		const failed = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(2);
		const failedResult = await failed;

		// No successful compaction was published; the refusal is reported as a
		// PERSISTENCE FAILURE (not a cancellation).
		expect(notices.filter((n) => n.message.endsWith("compacted"))).toHaveLength(0);
		expect(controller.signal.aborted).toBe(false);
		const skipped = notices.filter((n) => n.message.endsWith("compaction-skipped"));
		expect(skipped.length).toBeGreaterThan(0);
		for (const s of skipped) {
			const metadata = (s.metadata ?? {}) as Record<string, unknown>;
			expect(metadata.rejectionReason).not.toBe("cancelled");
		}
		// The refusal returned no replacement transcript.
		expect(failedResult?.messages).toBeUndefined();

		// PROVEN pre-modification failure: durable bytes UNCHANGED.
		const afterBytes = readFileSync(held.compactionPath(sessionId), "utf8");
		expect(afterBytes).toBe(priorBytes);
		expect(afterBytes).not.toContain("Q04 candidate 2");

		// Effective consumer fallback: the PREVIOUS valid committed projection.
		const persisted = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(sidecarSummaryText(persisted)).toContain("Q04 candidate 1");
		const sourceNow = await harness.manager.readSessionMessages(sessionId);
		const projected = projectSessionCompactionState(persisted, sourceNow)!;
		expect(projected).toBeDefined();
		expect(compareExactFacts(EXPECTED_H0, factsOfProjection(projected).facts).differences).toEqual([]);
		// Canonical transcript unchanged by the failed compaction.
		expect(sourceNow).toHaveLength(6);

		// ── bounded recovery: a LATER legal compaction still works.
		held.rejectBeforeWrite(undefined);
		held.holdNext();
		const later = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(3);
		held.release();
		await later;
		const recovered = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(recovered.source_message_count).toBe(8);
		const recoveredFacts = parseCarriedFactsFromText(sidecarSummaryText(recovered));
		expect(compareExactFacts(EXPECTED_H1, recoveredFacts.facts).differences).toEqual([]);
	});

	it("Q04b (SECONDARY) — write-succeeded / acknowledgment-failed window: the durable file advanced while the in-memory install and published notice did not (labelled separately)", async () => {
		const sessionId = "cfp04-q04-ack-failure-window";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return { messages: [compactionSummaryMessage(`Q04b candidate ${index}`)] };
			},
		});
		const controller = new AbortController();
		const notice = (message: string, metadata?: Record<string, unknown>) =>
			notices.push({ message, metadata });

		// prior commit
		const prior = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(1);
		held.release();
		await prior;
		expect(
			sidecarSummaryText(
				parseSessionCompactionState(
					await held.backend.readSessionCompactionState(sessionId),
				)!,
			),
		).toContain("Q04b candidate 1");
		notices.length = 0;

		// The store performs the REAL write and THEN throws (acknowledgment
		// lost). This is NOT a pre-modification failure.
		held.failAfterWrite(new Error("cfp04: acknowledgment failed after the real write"));
		const write = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
				emitStatusNotice: notice,
			}),
		);
		await held.attempted(2);
		await write;

		// OBSERVED (characterised): the DURABLE sidecar IS the new candidate,
		// while the resident runtime view (in-memory install after the write)
		// and the published notice did NOT advance.
		const onDisk = parseSessionCompactionState(
			JSON.parse(readFileSync(held.compactionPath(sessionId), "utf8")),
		)!;
		expect(onDisk.source_message_count).toBe(8);
		expect(sidecarSummaryText(onDisk)).toContain("Q04b candidate 2");
		const residentView = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(sidecarSummaryText(residentView)).toContain("Q04b candidate 2");
		expect(notices.filter((n) => n.message.endsWith("compacted"))).toHaveLength(0);
		held.failAfterWrite(undefined);
	});

	// ─────────────────────────────────────────────────────────────────────
	// Q05 — Fresh local host recovery over the SAME persisted files.
	// ─────────────────────────────────────────────────────────────────────

	it("Q05a — fresh host + fresh storage service over the same disposable directory recovers the accepted winner from disk, not the refused candidate", async () => {
		const sessionId = "cfp04-q05-fresh-host";
		const held = createHeldBackend(sessionsDir);
		let index = 0;
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				index += 1;
				return { messages: [compactionSummaryMessage(`Q05 candidate ${index}`)] };
			},
		});
		const controller = new AbortController();
		await held.backend.persistSessionMessages(sessionId, h0, "You are a test agent");

		// candidate 1 (canonical 6) commits.
		const c1 = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
			}),
		);
		await held.attempted(1);
		held.release();
		await c1;

		// legitimate canonical append (distinct registered outcome) + candidate 2.
		await held.backend.persistSessionMessages(sessionId, h1, "You are a test agent");
		harness.liveMessages.push(...pairC);
		held.holdNext();
		const c2 = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h1,
				abortSignal: controller.signal,
			}),
		);
		await held.attempted(2);
		held.release();
		await c2;

		// A STALE installation (strictly smaller cut-off) presented when the
		// winner is current is REFUSED by the real guard and installs nothing.
		const staleState = createSessionCompactionState({
			sourceMessages: h0,
			compactedMessages: [compactionSummaryMessage("Q05 stale candidate")],
			conversationId: sessionId,
			updatedAt: "2026-12-20T00:00:00.000Z",
		});
		const staleAttempt = await harness.manager.updateSessionCompactionState(
			sessionId,
			staleState,
		);
		expect(staleAttempt.updated).toBe(false);
		expect(held.attempts()).toBe(2);
		const winnerOnDisk = readFileSync(held.compactionPath(sessionId), "utf8");
		expect(winnerOnDisk).toContain("Q05 candidate 2");
		expect(winnerOnDisk).not.toContain("Q05 candidate 3");

		// Terminate the ORIGINAL host.
		await harness.manager.dispose();
		host = undefined;

		// FRESH storage service + FRESH host over the SAME directory. No old
		// sidecar, canonical array, queue or memory object is transferred.
		const freshBackend = new FileSessionService(sessionsDir);
		const freshHarness = createHostHarness(freshBackend);
		host = freshHarness.manager;

		// Production READ path over disk (host not resident for this session yet).
		const recoveredState = parseSessionCompactionState(
			await freshHarness.manager.readSessionCompactionState(sessionId),
		);
		expect(recoveredState).toBeDefined();
		expect(recoveredState!.source_message_count).toBe(8);
		expect(sidecarSummaryText(recoveredState!)).toContain("Q05 candidate 2");
		expect(sidecarSummaryText(recoveredState!)).not.toContain("Q05 candidate 3");
		expect(recoveredState!.conversation_id).toBe(sessionId);

		// The canonical transcript is READ FROM DISK through the real store.
		const recoveredMessages =
			await freshHarness.manager.readSessionMessages(sessionId);
		expect(recoveredMessages).toHaveLength(8);
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(recoveredMessages))
				.outcomes.map((o) => o.toolUseId),
		).toEqual(["call_cfp04_a", "call_cfp04_b", "call_cfp04_c"]);

		// Valid prefix binding + effective runtime projection + exact facts at
		// the named deterministic consumer.
		const recoveredProjection = projectSessionCompactionState(
			recoveredState!,
			recoveredMessages,
		);
		expect(recoveredProjection).toBeDefined();
		expect(
			compareExactFacts(EXPECTED_H1, factsOfProjection(recoveredProjection!).facts)
				.differences,
		).toEqual([]);

		// Start the session on the FRESH host (a continuation) from the DISK
		// canonical transcript: the persisted sidecar is adopted only if it
		// projects (real restore path).
		freshHarness.liveMessages.push(...recoveredMessages);
		await freshHarness.manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId,
					cwd: sessionsDir,
					workspaceRoot: sessionsDir,
					enableAgentTeams: false,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: (async () => {
							index += 1;
							return {
								messages: [compactionSummaryMessage(`Q05 candidate ${index}`)],
							};
						}) as never,
					},
				}),
				initialMessages: recoveredMessages,
				interactive: true,
			}),
		);
		const adopted = parseSessionCompactionState(
			await freshHarness.manager.readSessionCompactionState(sessionId),
		);
		expect(adopted).toBeDefined();
		expect(adopted!.source_message_count).toBe(8);
		expect(sidecarSummaryText(adopted!)).toContain("Q05 candidate 2");
		expect(sidecarSummaryText(adopted!)).not.toContain("Q05 candidate 1");
		expect(sidecarSummaryText(adopted!)).not.toContain("Q05 candidate 3");

		// A SUBSEQUENT legal compaction on the fresh host over a further append
		// keeps the same authority and carries the facts forward exactly.
		const freshPrepareTurn = freshHarness.createAgent.mock.calls[0]?.[0]
			?.prepareTurn as ProductionPrepareTurn | undefined;
		expect(freshPrepareTurn).toBeDefined();
		await freshBackend.persistSessionMessages(sessionId, h2, "You are a test agent");
		freshHarness.liveMessages.push(...pairD);
		const c3 = freshPrepareTurn!(
			buildPrepareTurnContext({
				sessionId,
				messages: h2,
				abortSignal: new AbortController().signal,
			}),
		);
		await c3;
		const afterRecovery = parseSessionCompactionState(
			await freshBackend.readSessionCompactionState(sessionId),
		)!;
		expect(afterRecovery.source_message_count).toBe(10);
		const afterFacts = parseCarriedFactsFromText(sidecarSummaryText(afterRecovery));
		expect(compareExactFacts(EXPECTED_H2, afterFacts.facts).differences).toEqual([]);
	});



	it("Q05b (SECONDARY CONTROL) — missing / malformed / obsolete sidecar is NOT presented as authoritative; canonical source stays recoverable (consumer availability assessed separately)", async () => {
		// (1) MISSING sidecar: no sidecar file exists.
		const missingId = "cfp04-q05-missing-sidecar";
		const missingBackend = new FileSessionService(sessionsDir);
		const missingHarness = createHostHarness(missingBackend);
		host = missingHarness.manager;
		await missingHarness.manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId: missingId,
					cwd: sessionsDir,
					workspaceRoot: sessionsDir,
					enableAgentTeams: false,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: (async () => ({
							messages: [compactionSummaryMessage("never")],
						})) as never,
					},
				}),
				initialMessages: h0,
				interactive: true,
			}),
		);
		await missingBackend.persistSessionMessages(missingId, h0, "You are a test agent");
		expect(await missingBackend.readSessionCompactionState(missingId)).toBeUndefined();
		// Canonical source recoverable; the consumer falls back to it.
		const missingCanonical =
			await missingHarness.manager.readSessionMessages(missingId);
		expect(missingCanonical).toHaveLength(6);
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(missingCanonical)).outcomes.map(
				(o) => o.toolUseId,
			),
		).toEqual(["call_cfp04_a", "call_cfp04_b"]);
		await missingHarness.manager.dispose();
		host = undefined;

		// (2) MALFORMED sidecar JSON: the production reader returns undefined
		// (never presents it as authoritative).
		const malformedId = "cfp04-q05-malformed-sidecar";
		const malformedBackend = new FileSessionService(sessionsDir);
		const malformedHarness = createHostHarness(malformedBackend);
		host = malformedHarness.manager;
		await malformedHarness.manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId: malformedId,
					cwd: sessionsDir,
					workspaceRoot: sessionsDir,
					enableAgentTeams: false,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: (async () => ({
							messages: [compactionSummaryMessage("never")],
						})) as never,
					},
				}),
				initialMessages: h0,
				interactive: true,
			}),
		);
		await malformedBackend.persistSessionMessages(malformedId, h0, "You are a test agent");
		writeFileSync(
			join(sessionsDir, malformedId, `${malformedId}.compaction.json`),
			"{ not valid json",
			"utf8",
		);
		expect(
			await malformedBackend.readSessionCompactionState(malformedId),
		).toBeUndefined();
		await malformedHarness.manager.dispose();
		host = undefined;

		// (3) OBSOLETE / unprojectable sidecar: schema-valid but its prefix no
		// longer binds the canonical transcript -> NOT adopted by the restore path.
		const obsoleteId = "cfp04-q05-obsolete-sidecar";
		const obsoleteBackend = new FileSessionService(sessionsDir);
		const obsoleteHarness = createHostHarness(obsoleteBackend);
		host = obsoleteHarness.manager;
		await obsoleteHarness.manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId: obsoleteId,
					cwd: sessionsDir,
					workspaceRoot: sessionsDir,
					enableAgentTeams: false,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: (async () => ({
							messages: [compactionSummaryMessage("never")],
						})) as never,
					},
				}),
				initialMessages: h0,
				interactive: true,
			}),
		);
		await obsoleteBackend.persistSessionMessages(obsoleteId, h0, "You are a test agent");
		// A sidecar whose prefix hash binds a DIFFERENT (tampered) prefix.
		const tampered = h0.map((m, i) =>
			i === 1
				? toolCall("call_cfp04_a", "run_commands", { commands: ["echo MUTATED"] })
				: m,
		);
		const obsoleteState = createSessionCompactionState({
			sourceMessages: tampered,
			compactedMessages: [compactionSummaryMessage("OBSOLETE SIDECAR")],
			conversationId: obsoleteId,
		});
		writeFileSync(
			join(sessionsDir, obsoleteId, `${obsoleteId}.compaction.json`),
			`${JSON.stringify(obsoleteState, null, 2)}\n`,
			"utf8",
		);
		// The schema parses it, but the projector REFUSES it against the real
		// canonical transcript -> not authoritative.
		const parsedObsolete = parseSessionCompactionState(
			await obsoleteBackend.readSessionCompactionState(obsoleteId),
		);
		expect(parsedObsolete).toBeDefined();
		const canonical = await obsoleteHarness.manager.readSessionMessages(obsoleteId);
		expect(canonical).toHaveLength(6);
		expect(projectSessionCompactionState(parsedObsolete!, canonical)).toBeUndefined();
		// Still recoverable canonical source; consumer availability = canonical
		// fallback, checked separately from the refused sidecar.
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(canonical)).outcomes.map(
				(o) => o.toolUseId,
			),
		).toEqual(["call_cfp04_a", "call_cfp04_b"]);
	});
});

