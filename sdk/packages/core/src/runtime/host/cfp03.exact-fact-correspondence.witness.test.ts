/**
 * ACT-CLINEMM-VTK-CFP-03 — W3 CONNECTED PRODUCTION-SEAM EXACT-FACT WITNESS.
 *
 * SYNTHETIC_REAL_PRODUCTION_SEAM. Every hop is the REAL production path over a
 * REAL disposable local store; the summarizer is a deterministic double (no
 * live provider, NOT LIVE):
 *
 *   independent canonical source (fixture tool-call/result events)
 *     -> createSessionCompactionStateAwarePrepareTurn (host-installed seam)
 *       -> real saveState -> persistActiveSessionCompactionState
 *         -> enqueueCompactionStateWrite -> persistSessionCompactionState
 *           -> FileSessionService atomic durable file
 *     -> readSessionCompactionState (real read/parse path)
 *     -> projectSessionCompactionState (deterministic consumer projection)
 *     -> independent comparison of EXACT canonical facts
 *
 * EXACT-FACT DOMAIN (bounded, declared — see EXACT-FACT-DOMAIN.json):
 *   class EvidenceAndVerification, scope = conversation/session, two distinct
 *   verified tool-outcome identities. Compared fields per fact: alias order
 *   (publication-local `ev-N`), published tool label, verified status, subject
 *   classifications, command count. The canonical tool-call id / provenance is
 *   DELIBERATELY NOT carried (publication-local alias by design) and is labelled
 *   unrecoverable from the carried section; canonical facts are conserved in
 *   the canonical transcript (T(s)) instead.
 *
 * This bounds what the carried section can be claimed to correspond to exactly;
 * it is NOT a claim about arbitrary narrative semantics or all fact classes.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MessageWithMetadata } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileSessionService } from "../../session/services/file-session-service";
import {
	canonicalSourceMessages,
	parseSessionCompactionState,
	projectSessionCompactionState,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import { extractVerifiedToolOutcomes } from "../../extensions/context/evidence-continuity";
import type { CoreSessionConfig } from "../../types/config";
import { LocalRuntimeHost as RuntimeHostUnderTest } from "./local-runtime-host";
import { type StartSessionInput, splitCoreSessionConfig } from "./runtime-host";

const distinctId = "cfp03-exact-fact-correspondence";

/** The exact carried-fact record this domain compares. */
interface CarriedFact {
	readonly alias: string;
	readonly toolLabel: string;
	readonly status: string;
	readonly subjects: readonly string[];
	readonly commandCount: number;
}

/**
 * Parse emitted evidence lines from an actual summary text (a precise parser
 * tied to the DOCUMENTED emitted headings; it does NOT call the renderer, so it
 * is independent of the implementation under test).
 */
function parseCarriedFactsFromText(text: string): {
	found: boolean;
	facts: CarriedFact[];
} {
	const begin = text.indexOf("<!-- cline-evidence:begin -->");
	const end = text.indexOf("<!-- cline-evidence:end -->");
	if (begin === -1 || end === -1 || end < begin) {
		return { found: false, facts: [] };
	}
	const body = text.slice(begin + "<!-- cline-evidence:begin -->".length, end);
	const facts: CarriedFact[] = [];
	for (const raw of body.split("\n")) {
		const m = /^-\s+(.+?)\s+\((ev-\d+)\):\s+(\w+)(?:\s+—\s+(.*))?$/.exec(raw.trim());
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

/** The EXACT comparison used by every acceptance scenario (and its controls). */
function compareExactFacts(
	expected: readonly CarriedFact[],
	actual: readonly CarriedFact[],
): { equal: boolean; differences: string[] } {
	const differences: string[] = [];
	if (expected.length !== actual.length) {
		differences.push(`count: expected ${expected.length}, actual ${actual.length}`);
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
		if (e.alias !== a.alias) differences.push(`[${i}] alias expected ${e.alias}, actual ${a.alias}`);
		if (e.toolLabel !== a.toolLabel)
			differences.push(`[${i}] toolLabel expected ${e.toolLabel}, actual ${a.toolLabel}`);
		if (e.status !== a.status) differences.push(`[${i}] status expected ${e.status}, actual ${a.status}`);
		if (e.commandCount !== a.commandCount)
			differences.push(`[${i}] commandCount expected ${e.commandCount}, actual ${a.commandCount}`);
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
function toolCall(id: string, name: string, input: Record<string, unknown>): MessageWithMetadata {
	return { role: "assistant", content: [{ type: "tool_use", id, name, input }] };
}
function toolResult(toolUseId: string, name: string, content: unknown): MessageWithMetadata {
	return {
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolUseId, name, content } as never],
	};
}
/** One canonical successful tool call/result pair (produces a verified outcome). */
function successfulPair(id: string, command: string): MessageWithMetadata[] {
	return [
		toolCall(id, "run_commands", { commands: [command] }),
		toolResult(id, "run_commands", [{ query: command, result: "ok", success: true }]),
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

function createConfig(overrides: Partial<CoreSessionConfig> = {}): CoreSessionConfig {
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
	input: Omit<StartSessionInput, "config" | "localRuntime"> & { config: CoreSessionConfig },
): StartSessionInput {
	const split = splitCoreSessionConfig(input.config);
	return { ...input, ...split };
}

type HeldBackend = {
	readonly backend: FileSessionService;
	readonly attempts: () => number;
	readonly attempted: (count?: number) => Promise<void>;
	readonly release: () => void;
	readonly holdNext: () => void;
	readonly compactionPath: (sessionId: string) => string;
};
function createHeldBackend(sessionsDir: string): HeldBackend {
	const real = new FileSessionService(sessionsDir);
	let gate = createGate();
	const arrivals: Array<() => void> = [];
	let attempts = 0;
	let released = false;
	const original = real.persistSessionCompactionState.bind(real);
	(real as unknown as { persistSessionCompactionState: unknown }).persistSessionCompactionState = async (
		sessionId: string,
		state: unknown,
	) => {
		attempts += 1;
		for (const notify of arrivals.splice(0, arrivals.length)) notify();
		if (!released) await gate.wait;
		await original(sessionId, state as never);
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
		release: () => {
			released = true;
			gate.open();
		},
		holdNext: () => {
			released = false;
			gate = createGate();
		},
		compactionPath: (sessionId) => join(sessionsDir, sessionId, `${sessionId}.compaction.json`),
	};
}

type ProductionPrepareTurn = (context: Record<string, unknown>) => Promise<Record<string, unknown>>;
type HostHarness = {
	readonly manager: RuntimeHostUnderTest;
	readonly liveMessages: MessageWithMetadata[];
	readonly createAgent: ReturnType<typeof vi.fn>;
};
function createHostHarness(backend: FileSessionService): HostHarness {
	const liveMessages: MessageWithMetadata[] = [];
	const createAgent = vi.fn(() => ({
		run: vi.fn(),
		continue: vi.fn(),
		abort: vi.fn(),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		canStartRun: vi.fn().mockReturnValue(true),
		getAgentId: vi.fn().mockReturnValue("agent-cfp03"),
		getConversationId: vi.fn().mockReturnValue("conv-cfp03"),
		restore: vi.fn(),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn(() => liveMessages),
		messages: liveMessages,
		prepareProviderMessagesForApi: vi.fn(async (messages: MessageWithMetadata[]) => messages),
	}));
	const manager = new RuntimeHostUnderTest({
		distinctId,
		sessionService: backend,
		runtimeBuilder: { build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }) } as never,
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
		agentId: "agent-cfp03",
		conversationId: input.sessionId,
		parentAgentId: null,
		iteration: 1,
		messages: input.messages,
		apiMessages: input.messages,
		abortSignal: input.abortSignal,
		systemPrompt: "You are a test agent",
		tools: [],
		model: { id: "mock-model", provider: "mock-provider", info: { id: "mock-model", maxInputTokens: 400 } },
		emitStatusNotice: input.emitStatusNotice ?? (() => {}),
	};
}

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
		(m) => (m.metadata as { kind?: string } | undefined)?.kind === "compaction_summary",
	);
	const fromMeta = (summary?.metadata as { summary?: string } | undefined)?.summary;
	if (typeof fromMeta === "string" && fromMeta.length > 0) return fromMeta;
	const content = summary?.content;
	if (Array.isArray(content)) {
		return content
			.map((b) => ((b as { text?: string }).text ?? ""))
			.join("\n");
	}
	return "";
}

describe("ACT-CLINEMM-VTK-CFP-03 — W3 connected durable + consumer exact-fact correspondence", () => {
	let sessionsDir: string;
	let host: RuntimeHostUnderTest | undefined;

	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "cline-cfp03-"));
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
					compaction: { enabled: true, strategy: "basic", compact: input.compact as never },
				}),
				initialMessages: input.messages,
				interactive: true,
			}),
		);
		const prepareTurn = harness.createAgent.mock.calls[0]?.[0]?.prepareTurn as
			| ProductionPrepareTurn
			| undefined;
		if (!prepareTurn) throw new Error("production prepareTurn seam unavailable");
		return { prepareTurn, harness };
	}

	// Independent canonical fixture: 6 canonical messages, two distinct verified
	// tool outcomes with DISTINCT canonical payloads (subjects "echo" and "ls").
	const h0: MessageWithMetadata[] = [
		userTurn("Correlate the cfp03 findings."),
		...successfulPair("call_cfp03_a", "echo alpha"),
		...successfulPair("call_cfp03_b", "ls"),
		assistantTurn("continuing " + "z".repeat(4000)),
	];
	// INDEPENDENT EXPECTED carried facts (derived from the fixture's own
	// canonical events, not from the renderer under test):
	const EXPECTED_H0: CarriedFact[] = [
		{ alias: "ev-0", toolLabel: "run_commands", status: "succeeded", subjects: ["echo"], commandCount: 1 },
		{ alias: "ev-1", toolLabel: "run_commands", status: "succeeded", subjects: ["ls"], commandCount: 1 },
	];

	it("C01 — normal compaction: real durable commit + readback + consumer exact fact equality", async () => {
		const sessionId = "cfp03-c01-normal";
		const held = createHeldBackend(sessionsDir);
		let compactCalls = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				compactCalls += 1;
				return { messages: [compactionSummaryMessage("C01 summary: findings correlated.")] };
			},
		});
		const before = JSON.stringify(h0);
		const controller = new AbortController();
		const installation = prepareTurn(
			buildPrepareTurnContext({
				sessionId,
				messages: h0,
				abortSignal: controller.signal,
				emitStatusNotice: (message, metadata) => notices.push({ message, metadata }),
			}),
		);
		await held.attempted();
		held.release();
		await installation;
		expect(compactCalls).toBe(1);
		expect(notices.filter((n) => n.message.endsWith("compacted"))).toHaveLength(1);

		// REAL durable readback through the production reader + parser.
		const persisted = await held.backend.readSessionCompactionState(sessionId);
		expect(persisted).toBeDefined();
		const parsed = parseSessionCompactionState(persisted);
		expect(parsed).toBeDefined();
		const onDisk = parseSessionCompactionState(
			JSON.parse(readFileSync(held.compactionPath(sessionId), "utf8")),
		);
		expect(onDisk).toBeDefined();
		expect(parsed!.conversation_id).toBe(sessionId);
		expect(parsed!.source_message_count).toBe(6);

		// Independent authority reader: canonical outcome identities (source record semantics).
		const canonicalOutcomes = extractVerifiedToolOutcomes(canonicalSourceMessages(h0));
		expect(canonicalOutcomes.outcomes.map((o) => o.toolUseId)).toEqual([
			"call_cfp03_a",
			"call_cfp03_b",
		]);

		// ACTUAL carried facts from the persisted sidecar, via the precise parser.
		const actual = parseCarriedFactsFromText(sidecarSummaryText(parsed!));
		expect(actual.found).toBe(true);
		const cmp = compareExactFacts(EXPECTED_H0, actual.facts);
		expect(cmp.differences).toEqual([]);
		expect(cmp.equal).toBe(true);

		// CONSUMER: the production projector over the durable sidecar.
		const projected = projectSessionCompactionState(parsed!, h0);
		expect(projected).toBeDefined();
		const consumerState: SessionCompactionState = { ...parsed!, messages: projected! };
		const consumer = parseCarriedFactsFromText(sidecarSummaryText(consumerState));
		expect(consumer.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H0, consumer.facts).equal).toBe(true);

		// Canonical transcript T(s) unchanged by the compaction-only step.
		expect(JSON.stringify(h0)).toBe(before);
	});

	it("C02 — second genuine compaction after legitimate append: earlier facts conserved exactly, new fact expected separately", async () => {
		const sessionId = "cfp03-c02-two-compactions";
		const held = createHeldBackend(sessionsDir);
		let compactCalls = 0;
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const { prepareTurn } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => {
				compactCalls += 1;
				return { messages: [compactionSummaryMessage(`C02 summary ${compactCalls}: distinct narrative`)] };
			},
		});
		const controller = new AbortController();
		const notice = (message: string, metadata?: Record<string, unknown>) => notices.push({ message, metadata });

		// First compaction over h0 (canonical 6).
		const first = prepareTurn(
			buildPrepareTurnContext({ sessionId, messages: h0, abortSignal: controller.signal, emitStatusNotice: notice }),
		);
		await held.attempted();
		held.release();
		await first;
		const state1 = parseSessionCompactionState(await held.backend.readSessionCompactionState(sessionId))!;
		expect(state1.source_message_count).toBe(6);

		// Second compaction over h1 (legitimate canonical append; canonical 8).
		const h1: MessageWithMetadata[] = [...h0, ...successfulPair("call_cfp03_c", "pwd")];
		held.holdNext();
		const second = prepareTurn(
			buildPrepareTurnContext({ sessionId, messages: h1, abortSignal: controller.signal, emitStatusNotice: notice }),
		);
		await held.attempted(2);
		held.release();
		await second;
		expect(compactCalls).toBe(2);
		expect(notices.filter((n) => n.message.endsWith("compacted"))).toHaveLength(2);

		const state2 = parseSessionCompactionState(await held.backend.readSessionCompactionState(sessionId))!;
		expect(state2.source_message_count).toBe(8);
		expect(state2.conversation_id).toBe(sessionId);
		expect(state2.source_prefix_hash).not.toBe(state1.source_prefix_hash);

		const EXPECTED_H1: CarriedFact[] = [
			...EXPECTED_H0,
			{ alias: "ev-2", toolLabel: "run_commands", status: "succeeded", subjects: ["pwd"], commandCount: 1 },
		];
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(h1)).outcomes.map((o) => o.toolUseId),
		).toEqual(["call_cfp03_a", "call_cfp03_b", "call_cfp03_c"]);

		const actual = parseCarriedFactsFromText(sidecarSummaryText(state2));
		expect(actual.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H1, actual.facts).differences).toEqual([]);
		// Earlier facts conserved exactly across the second episode.
		expect(compareExactFacts(EXPECTED_H0, actual.facts.slice(0, 2)).equal).toBe(true);

		// Consumer projection over h1 carries the same three facts.
		const projected = projectSessionCompactionState(state2, h1)!;
		const consumer = parseCarriedFactsFromText(
			sidecarSummaryText({ ...state2, messages: projected }),
		);
		expect(consumer.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H1, consumer.facts).equal).toBe(true);
	});

	it("C03 — contradictory/omitting narrative: deterministic carried facts still exact, canonical source unchanged", async () => {
		const sessionId = "cfp03-c03-adverse-narrative";
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h0,
			compact: async () => ({
				messages: [compactionSummaryMessage("C03 narrative: ls was NOT_EXECUTED and echo failed.")],
			}),
		});
		const before = JSON.stringify(h0);
		const controller = new AbortController();
		const installation = prepareTurn(
			buildPrepareTurnContext({ sessionId, messages: h0, abortSignal: controller.signal }),
		);
		await held.attempted();
		held.release();
		await installation;
		const parsed = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		// The incumbent accepts the untrusted narrative prose;
		expect(sidecarSummaryText(parsed)).toContain("NOT_EXECUTED");
		// ... but the deterministic carried facts are STILL exact (acceptance of
		// the narrative is NOT typed corruption of the verified fact).
		const actual = parseCarriedFactsFromText(sidecarSummaryText(parsed));
		expect(actual.found).toBe(true);
		expect(compareExactFacts(EXPECTED_H0, actual.facts).differences).toEqual([]);
		// Canonical source unchanged; canonical outcome identities still present.
		expect(JSON.stringify(h0)).toBe(before);
		expect(
			extractVerifiedToolOutcomes(canonicalSourceMessages(h0)).outcomes.map((o) => o.toolUseId),
		).toEqual(["call_cfp03_a", "call_cfp03_b"]);
	});

	it("C04 — comparator negative controls: same-count identity/payload and missing-fact differences are distinguished", () => {
		// The SAME comparator used by C01–C03 must distinguish these controls.
		expect(compareExactFacts(EXPECTED_H0, EXPECTED_H0).equal).toBe(true);

		// (a) Same count, CHANGED IDENTITY (alias swap): distinguished.
		const swappedAlias: CarriedFact[] = [
			{ ...EXPECTED_H0[0]!, alias: "ev-1" },
			{ ...EXPECTED_H0[1]!, alias: "ev-0" },
		];
		expect(compareExactFacts(EXPECTED_H0, swappedAlias).equal).toBe(false);

		// (b) Same identity, WRONG canonical payload: distinguished.
		const wrongPayload: CarriedFact[] = [
			EXPECTED_H0[0]!,
			{ ...EXPECTED_H0[1]!, subjects: ["pwd"] },
		];
		expect(compareExactFacts(EXPECTED_H0, wrongPayload).equal).toBe(false);

		// (c) Same identity, WRONG status: distinguished.
		const wrongStatus: CarriedFact[] = [
			EXPECTED_H0[0]!,
			{ ...EXPECTED_H0[1]!, status: "failed" },
		];
		expect(compareExactFacts(EXPECTED_H0, wrongStatus).equal).toBe(false);

		// (d) A MISSING fact (count differs): distinguished.
		expect(compareExactFacts(EXPECTED_H0, EXPECTED_H0.slice(0, 1)).equal).toBe(false);

		// The precise emitted-format parser + comparator together distinguish a
		// same-count identity mutation in the documented rendered format.
		const emitted = [
			"## Verified tool outcomes (canonical record)",
			"<!-- cline-evidence:begin -->",
			"- run_commands (ev-0): succeeded — echo",
			"- run_commands (ev-1): succeeded — ls",
			"<!-- cline-evidence:end -->",
		].join("\n");
		expect(compareExactFacts(EXPECTED_H0, parseCarriedFactsFromText(emitted).facts).equal).toBe(true);
		const duplicatedIdentity = emitted.replace("(ev-1)", "(ev-0)");
		expect(
			compareExactFacts(EXPECTED_H0, parseCarriedFactsFromText(duplicatedIdentity).facts).equal,
		).toBe(false);
	});
});
