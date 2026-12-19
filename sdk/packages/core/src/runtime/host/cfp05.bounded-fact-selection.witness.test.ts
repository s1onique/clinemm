/**
 * ACT-CLINEMM-VTK-CFP-05 — CAPACITY, OVERFLOW AND ADVERSARIAL FACT SELECTION.
 *
 * SYNTHETIC_REAL_PRODUCTION_SEAM. Every hop is the REAL production path over a
 * REAL disposable local store; the summarizer is a deterministic double (no
 * live provider, NOT LIVE). This fixture REUSES the CFP-03 exact-fact
 * comparator (`parseCarriedFactsFromText`/`compareExactFacts`) and the CFP-04
 * connected local host / FileSessionService harness builders.
 *
 * EXACT-FACT DOMAIN (bounded, frozen in CFP05-SELECTION-CONTRACT.md):
 *   class EvidenceAndVerification, verified tool-outcome records. Compared
 *   fields: publication-local alias (`ev-N`), published tool label, status,
 *   subject classifications, command count. Canonical `toolUseId` is NOT
 *   carried; canonical identities are aligned through the fixture id map.
 *
 * Cap: MAX_CARRIED_OUTCOMES = 12 (K). B01 exercises K-1 / K / K+1 (11/12/13).
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MessageWithMetadata } from "@cline/shared";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileSessionService } from "../../session/services/file-session-service";
import {
	canonicalSourceMessages,
	createSessionCompactionState,
	parseSessionCompactionState,
	projectSessionCompactionState,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import {
	applyVerifiedEvidenceToCompactedMessages,
	extractVerifiedToolOutcomes,
	MAX_CARRIED_OUTCOMES,
} from "../../extensions/context/evidence-continuity";
import type { CoreSessionConfig } from "../../types/config";
import { LocalRuntimeHost as RuntimeHostUnderTest } from "./local-runtime-host";
import { type StartSessionInput, splitCoreSessionConfig } from "./runtime-host";

const distinctId = "cfp05-bounded-fact-selection";
/** Frozen contract K = 12 (independent literal; CFP05-SELECTION-CONTRACT.md §3). */
const K = 12;

/** The exact carried-fact record this domain compares (same as CFP-03/04). */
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

/** CFP-03's EXACT comparator (reused by every acceptance scenario + control). */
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

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex");
}

// ---------------------------------------------------------------- fixtures

interface FixtureFact {
	readonly id: string;
	readonly command: string;
	readonly subject: string;
}

/**
 * 15 distinct eligible fixture facts (distinct canonical ids + distinct
 * allowlist subjects) so wrong ordering / eviction / payload cannot hide.
 */
const FACTS: readonly FixtureFact[] = [
	{ id: "call_cfp05_01", command: "echo cfp05_01", subject: "echo" },
	{ id: "call_cfp05_02", command: "ls cfp05_02", subject: "ls" },
	{ id: "call_cfp05_03", command: "pwd cfp05_03", subject: "pwd" },
	{ id: "call_cfp05_04", command: "cat cfp05_04", subject: "cat" },
	{ id: "call_cfp05_05", command: "grep cfp05_05", subject: "grep" },
	{ id: "call_cfp05_06", command: "rg cfp05_06", subject: "rg" },
	{ id: "call_cfp05_07", command: "find cfp05_07", subject: "find" },
	{ id: "call_cfp05_08", command: "sed cfp05_08", subject: "sed" },
	{ id: "call_cfp05_09", command: "git status", subject: "git status" },
	{
		id: "call_cfp05_10",
		command: "helm template cfp05_10",
		subject: "helm template",
	},
	{
		id: "call_cfp05_11",
		command: "kubectl get cfp05_11",
		subject: "kubectl get",
	},
	{ id: "call_cfp05_12", command: "make test", subject: "make test" },
	{ id: "call_cfp05_13", command: "npm test", subject: "npm test" },
	{ id: "call_cfp05_14", command: "docker ps", subject: "docker ps" },
	{ id: "call_cfp05_15", command: "git log", subject: "git log" },
];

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
function successfulPair(fact: FixtureFact): MessageWithMetadata[] {
	return [
		toolCall(fact.id, "run_commands", { commands: [fact.command] }),
		toolResult(fact.id, "run_commands", [
			{ query: fact.command, result: "ok", success: true },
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

/** A canonical fixture: user turn, N eligible pairs, then a large assistant turn
 * (the large tail makes the real compaction seam eligible to compact). */
function makeCanonical(facts: readonly FixtureFact[]): MessageWithMetadata[] {
	return [
		userTurn("Correlate the cfp05 capacity findings."),
		...facts.flatMap((fact) => successfulPair(fact)),
		assistantTurn("continuing " + "z".repeat(4000)),
	];
}

// --------------------------------------------- independent oracles (frozen)

/** Frozen independent expected selector (CFP05-SELECTION-CONTRACT §7, K=12). */
function expectedCarried(facts: readonly FixtureFact[]): CarriedFact[] {
	const kept = facts.length <= K ? facts : facts.slice(facts.length - K);
	return kept.map((fact, index) => ({
		alias: `ev-${index}`,
		toolLabel: "run_commands",
		status: "succeeded",
		subjects: [fact.subject],
		commandCount: 1,
	}));
}
function expectedOmitted(facts: readonly FixtureFact[]): FixtureFact[] {
	return facts.length <= K ? [] : facts.slice(0, facts.length - K);
}

/**
 * Independent canonical-eligibility oracle (hand-coded from frozen §4; it
 * NEVER calls the production extractor).
 */
function canonicalEligibleIds(
	messages: readonly MessageWithMetadata[],
): string[] {
	const canonical = canonicalSourceMessages(messages);
	const callCount = new Map<string, number>();
	const callName = new Map<string, string>();
	const callIndex = new Map<string, number>();
	const resultCount = new Map<string, number>();
	const records: Array<{
		id: string;
		name?: string;
		index: number;
		ok: boolean;
	}> = [];
	canonical.forEach((message, index) => {
		if (!Array.isArray(message.content)) return;
		for (const block of message.content as Array<Record<string, unknown>>) {
			if (block.type === "tool_use" && typeof block.id === "string") {
				callCount.set(block.id, (callCount.get(block.id) ?? 0) + 1);
				if (!callName.has(block.id)) {
					callName.set(block.id, String(block.name));
					callIndex.set(block.id, index);
				}
			} else if (
				block.type === "tool_result" &&
				typeof block.tool_use_id === "string"
			) {
				const id = block.tool_use_id;
				resultCount.set(id, (resultCount.get(id) ?? 0) + 1);
				const content = Array.isArray(block.content)
					? (block.content as Array<Record<string, unknown>>)
					: [];
				const everyPayloadSignals =
					content.length > 0 &&
					content.every(
						(payload) =>
							payload.success === true && payload.isError !== true,
					);
				const ok = block.is_error !== true && everyPayloadSignals;
				records.push({
					id,
					name:
						typeof block.name === "string" ? block.name : undefined,
					index,
					ok,
				});
			}
		}
	});
	const eligible: Array<{ id: string; callIdx: number; order: number }> = [];
	records.forEach((record, order) => {
		const cCount = callCount.get(record.id) ?? 0;
		const rCount = resultCount.get(record.id) ?? 0;
		if (cCount !== 1 || rCount !== 1) return;
		const name = callName.get(record.id);
		if (record.name !== undefined && record.name !== name) return;
		const cIdx = callIndex.get(record.id) ?? -1;
		if (record.index < cIdx) return;
		if (!record.ok) return;
		eligible.push({ id: record.id, callIdx: cIdx, order });
	});
	eligible.sort((a, b) => a.callIdx - b.callIdx || a.order - b.order);
	return eligible.map((entry) => entry.id);
}

// ------------------------------------------------- shared local-host harness

function createGate(): { readonly wait: Promise<void>; readonly open: () => void } {
	let open!: () => void;
	const wait = new Promise<void>((resolve) => {
		open = resolve;
	});
	return { wait, open };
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
	input: Omit<StartSessionInput, "config" | "localRuntime"> & {
		config: CoreSessionConfig;
	},
): StartSessionInput {
	const split = splitCoreSessionConfig(input.config);
	return { ...input, ...split };
}

type HeldBackend = {
	readonly backend: FileSessionService;
	readonly attempts: () => number;
	readonly attempted: (count?: number) => Promise<void>;
	readonly requested: () => Array<{ sessionId: string; state: SessionCompactionState }>;
	readonly release: () => void;
	readonly holdNext: () => void;
	readonly compactionPath: (sessionId: string) => string;
};
function createHeldBackend(sessionsDir: string): HeldBackend {
	const real = new FileSessionService(sessionsDir);
	let gate = createGate();
	const requested: Array<{ sessionId: string; state: SessionCompactionState }> = [];
	const arrivals: Array<() => void> = [];
	let attempts = 0;
	let released = false;
	const original = real.persistSessionCompactionState.bind(real);
	(real as unknown as { persistSessionCompactionState: unknown }).persistSessionCompactionState =
		async (sessionId: string, state: unknown) => {
			attempts += 1;
			requested.push({ sessionId, state: state as SessionCompactionState });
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
		requested: () => requested.slice(),
		release: () => {
			released = true;
			gate.open();
		},
		holdNext: () => {
			released = false;
			gate = createGate();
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
	const createAgent = vi.fn(() => ({
		run: vi.fn(),
		continue: vi.fn(),
		abort: vi.fn(),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		canStartRun: vi.fn().mockReturnValue(true),
		getAgentId: vi.fn().mockReturnValue("agent-cfp05"),
		getConversationId: vi.fn().mockReturnValue("conv-cfp05"),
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
		agentId: "agent-cfp05",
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

/** The summary text stamped onto the compaction_summary message of a sidecar. */
function sidecarSummaryText(state: SessionCompactionState): string {
	const summary = state.messages.find(
		(m) =>
			(m.metadata as { kind?: string } | undefined)?.kind === "compaction_summary",
	);
	const fromMeta = (summary?.metadata as { summary?: string } | undefined)?.summary;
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
			(m.metadata as { kind?: string } | undefined)?.kind === "compaction_summary",
	);
	const text = (() => {
		if (!summary) return "";
		const fromMeta = (summary.metadata as { summary?: string } | undefined)?.summary;
		if (typeof fromMeta === "string" && fromMeta.length > 0) return fromMeta;
		const content = summary.content;
		return Array.isArray(content)
			? content.map((b) => ((b as { text?: string }).text ?? "")).join("\n")
			: "";
	})();
	return parseCarriedFactsFromText(text);
}

// ------------------------------------------------- observations (evidence)

const observations: Record<string, unknown> = {};
afterAll(() => {
	const path = process.env.CFP05_OBSERVATIONS_PATH;
	if (path) {
		writeFileSync(
			path,
			`${JSON.stringify(
				{
					act: "ACT-CLINEMM-VTK-CFP-05",
					entryHead: "c9a64fac267a670267c0751d99fabc0d38c0bf10",
					entryTree: "fab759acb494e8fb94f757d5114cea2a84c8ff20",
					evidenceClass: "SYNTHETIC_REAL_PRODUCTION_SEAM",
					frozenContract: {
						capK: 12,
						capAnchor: "evidence-continuity.ts MAX_CARRIED_OUTCOMES",
						selector:
							"stable ascending sort by tool-call sourceIndex; keep last K eligible outcomes; drop oldest",
						aliases: "per-publication ev-0.. in kept order; publication-local, not durable identity",
						overflowField: "none observed (structural absence; see B04)",
						requiredSet: "undefined in current source (contract gap)",
					},
					observations,
				},
				null,
				2,
			)}\n`,
			"utf8",
		);
	}
});

describe("ACT-CLINEMM-VTK-CFP-05 — bounded fact selection and overflow", () => {
	let sessionsDir: string;
	let host: RuntimeHostUnderTest | undefined;

	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "cline-cfp05-"));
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
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: input.compact as never,
					},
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

	async function compactOnce(input: {
		prepareTurn: ProductionPrepareTurn;
		held: HeldBackend;
		sessionId: string;
		messages: MessageWithMetadata[];
		abortSignal: AbortSignal;
		notice?: (message: string, metadata?: Record<string, unknown>) => void;
		attempt: number;
	}): Promise<void> {
		input.held.holdNext();
		const pending = input.prepareTurn(
			buildPrepareTurnContext({
				sessionId: input.sessionId,
				messages: input.messages,
				abortSignal: input.abortSignal,
				emitStatusNotice: input.notice ?? (() => {}),
			}),
		);
		await input.held.attempted(input.attempt);
		input.held.release();
		await pending;
	}

	function readDurableState(
		held: HeldBackend,
		sessionId: string,
	): SessionCompactionState {
		const raw = readFileSync(held.compactionPath(sessionId), "utf8");
		const parsed = parseSessionCompactionState(JSON.parse(raw));
		expect(parsed).toBeDefined();
		return parsed!;
	}

	function anchorCheck(): void {
		// Frozen contract value (independent literal), not read back as expected.
		expect(MAX_CARRIED_OUTCOMES).toBe(12);
	}

	// ─────────────────────────────────────────────────────────────────────
	// B01 — Boundary triplet: K-1 (11), K (12), K+1 (13).
	// ─────────────────────────────────────────────────────────────────────

	async function runBoundaryCase(input: {
		observationKey: string;
		sessionId: string;
		factCount: number;
	}): Promise<void> {
		anchorCheck();
		const facts = FACTS.slice(0, input.factCount);
		const canonical = makeCanonical(facts);
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn } = await startCompactingSession({
			sessionId: input.sessionId,
			backend: held.backend,
			messages: canonical,
			compact: async () => ({
				messages: [compactionSummaryMessage(`B01 ${input.observationKey} summary`)],
			}),
		});
		await held.backend.persistSessionMessages(
			input.sessionId,
			canonical,
			"You are a test agent",
		);
		const controller = new AbortController();
		await compactOnce({
			prepareTurn,
			held,
			sessionId: input.sessionId,
			messages: canonical,
			abortSignal: controller.signal,
			attempt: 1,
		});
		const state = readDurableState(held, input.sessionId);
		expect(state.source_message_count).toBe(canonical.length);
		expect(state.conversation_id).toBe(input.sessionId);

		const expected = expectedCarried(facts);
		const actual = parseCarriedFactsFromText(sidecarSummaryText(state));
		expect(actual.found).toBe(true);
		expect(compareExactFacts(expected, actual.facts).differences).toEqual([]);
		expect(actual.facts.length).toBe(Math.min(input.factCount, K));

		const readback = await (host as RuntimeHostUnderTest).readSessionMessages(
			input.sessionId,
		);
		expect(readback).toHaveLength(canonical.length);
		const eligibleIds = canonicalEligibleIds(readback);
		expect(eligibleIds).toEqual(facts.map((f) => f.id));
		const extractor = extractVerifiedToolOutcomes(canonicalSourceMessages(readback));
		const keptFacts = facts.length <= K ? facts : facts.slice(facts.length - K);
		expect(extractor.outcomes.map((o) => o.toolUseId)).toEqual(
			keptFacts.map((f) => f.id),
		);

		const projected = projectSessionCompactionState(state, readback);
		expect(projected).toBeDefined();
		const consumer = factsOfProjection(projected!);
		expect(consumer.found).toBe(true);
		expect(compareExactFacts(expected, consumer.facts).differences).toEqual([]);
		const tail = projected!.slice(state.messages.length);
		expect(tail).toHaveLength(0);

		const omitted = expectedOmitted(facts);
		const canonicalJson = JSON.stringify(readback);
		for (const fact of omitted) expect(canonicalJson).toContain(fact.id);

		const rawBytes = readFileSync(held.compactionPath(input.sessionId));
		observations[input.observationKey] = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId: input.sessionId,
			factCount: input.factCount,
			canonicalMessageCount: canonical.length,
			boundary: {
				source_message_count: state.source_message_count,
				source_prefix_hash: state.source_prefix_hash,
				conversation_id: state.conversation_id,
			},
			eligibleCanonicalIds: eligibleIds,
			expectedCarried: expected,
			observedCarried: actual.facts,
			omittedCanonicalIds: omitted.map((f) => f.id),
			canonicalTailLength: tail.length,
			consumerCarriedMatch: compareExactFacts(expected, consumer.facts).equal,
			sidecarBytesSha256After: sha256(rawBytes),
		};
	}

	it("B01a — K-1 (11 eligible): exact carried facts, no eviction, canonical readback + projector exact", async () => {
		await runBoundaryCase({
			observationKey: "B01_K_MINUS_1",
			sessionId: "cfp05-b01-k-minus-1",
			factCount: 11,
		});
	});

	it("B01b — K (12 eligible): exact carried facts, no eviction, canonical readback + projector exact", async () => {
		await runBoundaryCase({
			observationKey: "B01_K",
			sessionId: "cfp05-b01-k",
			factCount: 12,
		});
	});

	it("B01c — K+1 (13 eligible): exact selected K, oldest omitted, omitted still canonical, no overflow field", async () => {
		await runBoundaryCase({
			observationKey: "B01_K_PLUS_1",
			sessionId: "cfp05-b01-k-plus-1",
			factCount: 13,
		});
		const obs = observations.B01_K_PLUS_1 as {
			omittedCanonicalIds: string[];
			observedCarried: CarriedFact[];
		};
		// Omitted record is the OLDEST (fact 1, subject "echo").
		expect(obs.omittedCanonicalIds).toEqual(["call_cfp05_01"]);
		// Carried aliases are renumbered ev-0..ev-11 over the kept records.
		expect(obs.observedCarried[0]).toEqual({
			alias: "ev-0",
			toolLabel: "run_commands",
			status: "succeeded",
			subjects: ["ls"],
			commandCount: 1,
		});
		expect(obs.observedCarried[11]).toEqual({
			alias: "ev-11",
			toolLabel: "run_commands",
			status: "succeeded",
			subjects: ["npm test"],
			commandCount: 1,
		});
	});

	// ─────────────────────────────────────────────────────────────────────
	// B02 — Successive over-cap compactions and lawful append.
	// ─────────────────────────────────────────────────────────────────────

	it("B02 — lawful append + successive over-cap compactions: selection shifts, aliases renumber, canonical T conserved", async () => {
		anchorCheck();
		const sessionId = "cfp05-b02-successive";
		const held = createHeldBackend(sessionsDir);
		const facts12 = FACTS.slice(0, 12);
		const h12 = makeCanonical(facts12);
		let compactCall = 0;
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: h12,
			compact: async () => {
				compactCall += 1;
				return {
					messages: [
						compactionSummaryMessage(`B02 episode ${compactCall} narrative`),
					],
				};
			},
		});
		await held.backend.persistSessionMessages(sessionId, h12, "You are a test agent");
		const controller = new AbortController();
		const notices: Array<{ message: string; metadata?: unknown }> = [];
		const notice = (message: string, metadata?: Record<string, unknown>) =>
			notices.push({ message, metadata });

		const episodeFacts: Array<{ expected: CarriedFact[]; omitted: FixtureFact[] }> = [];

		async function runEpisode(input: {
			attempt: number;
			canonical: MessageWithMetadata[];
			eligibleFacts: readonly FixtureFact[];
		}): Promise<void> {
			await compactOnce({
				prepareTurn,
				held,
				sessionId,
				messages: input.canonical,
				abortSignal: controller.signal,
				notice,
				attempt: input.attempt,
			});
			const state = readDurableState(held, sessionId);
			expect(state.source_message_count).toBe(input.canonical.length);
			const expected = expectedCarried(input.eligibleFacts);
			const actual = parseCarriedFactsFromText(sidecarSummaryText(state));
			expect(actual.found).toBe(true);
			expect(compareExactFacts(expected, actual.facts).differences).toEqual([]);
			const omitted = expectedOmitted(input.eligibleFacts);

			const readback = await harness.manager.readSessionMessages(sessionId);
			expect(readback).toHaveLength(input.canonical.length);
			const eligibleIds = canonicalEligibleIds(readback);
			expect(eligibleIds).toEqual(input.eligibleFacts.map((f) => f.id));
			const canonicalJson = JSON.stringify(readback);
			for (const fact of omitted) expect(canonicalJson).toContain(fact.id);

			const projected = projectSessionCompactionState(state, readback);
			expect(projected).toBeDefined();
			const consumer = factsOfProjection(projected!);
			expect(consumer.found).toBe(true);
			expect(compareExactFacts(expected, consumer.facts).differences).toEqual([]);

			episodeFacts.push({ expected, omitted });
			observations[`B02_EPISODE_${input.attempt}`] = {
				classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
				sessionId,
				canonicalMessageCount: input.canonical.length,
				boundary: {
					source_message_count: state.source_message_count,
					source_prefix_hash: state.source_prefix_hash,
				},
				eligibleCanonicalIds: eligibleIds,
				expectedCarried: expected,
				observedCarried: actual.facts,
				omittedCanonicalIds: omitted.map((f) => f.id),
				consumerCarriedMatch: compareExactFacts(expected, consumer.facts).equal,
			};
		}

		// EPISODE 1: exactly K eligible facts, no eviction.
		await runEpisode({ attempt: 1, canonical: h12, eligibleFacts: facts12 });
		expect(episodeFacts[0]!.omitted).toEqual([]);
		expect(episodeFacts[0]!.expected[0]!.subjects).toEqual(["echo"]);

		// LEGITIMATE APPEND 1: fact 13 via the real canonical persistence path.
		const h13 = [...h12, ...successfulPair(FACTS[12]!)];
		await held.backend.persistSessionMessages(sessionId, h13, "You are a test agent");
		harness.liveMessages.push(...successfulPair(FACTS[12]!));
		await runEpisode({
			attempt: 2,
			canonical: h13,
			eligibleFacts: FACTS.slice(0, 13),
		});
		// Selection shifted: fact 1 omitted, fact 13 included, aliases renumbered.
		expect(episodeFacts[1]!.omitted.map((f) => f.id)).toEqual(["call_cfp05_01"]);
		expect(episodeFacts[1]!.expected[0]).toEqual({
			alias: "ev-0",
			toolLabel: "run_commands",
			status: "succeeded",
			subjects: ["ls"],
			commandCount: 1,
		});
		expect(episodeFacts[1]!.expected[11]!.subjects).toEqual(["npm test"]);
		// The previously-carried fact 1 alias ev-0 is REUSED for fact 2 (a
		// different canonical id); the canonical identity of fact 2
		// (call_cfp05_02) did not change and fact 1 stays canonical/omitted.
		expect(FACTS[0]!.id).toBe("call_cfp05_01");
		expect(FACTS[1]!.id).toBe("call_cfp05_02");

		// LEGITIMATE APPEND 2: fact 14.
		const h14 = [...h13, ...successfulPair(FACTS[13]!)];
		await held.backend.persistSessionMessages(sessionId, h14, "You are a test agent");
		harness.liveMessages.push(...successfulPair(FACTS[13]!));
		await runEpisode({
			attempt: 3,
			canonical: h14,
			eligibleFacts: FACTS.slice(0, 14),
		});
		expect(episodeFacts[2]!.omitted.map((f) => f.id)).toEqual([
			"call_cfp05_01",
			"call_cfp05_02",
		]);
		expect(episodeFacts[2]!.expected[0]!.subjects).toEqual(["pwd"]);
		expect(episodeFacts[2]!.expected[11]!.subjects).toEqual(["docker ps"]);

		// APPEND 3: a non-eligible narrative append (no new eligible fact).
		const h14n = [
			...h14,
			userTurn("B02 follow-up narrative with no new eligible outcome"),
		];
		await held.backend.persistSessionMessages(sessionId, h14n, "You are a test agent");
		await runEpisode({
			attempt: 4,
			canonical: h14n,
			eligibleFacts: FACTS.slice(0, 14),
		});
		// Eligible universe unchanged => selection unchanged, even though the
		// boundary advanced by one canonical message.
		expect(episodeFacts[3]!.omitted.map((f) => f.id)).toEqual([
			"call_cfp05_01",
			"call_cfp05_02",
		]);
		expect(episodeFacts[3]!.expected[0]!.subjects).toEqual(["pwd"]);

		expect(compactCall).toBe(4);
		expect(notices.filter((n) => n.message.endsWith("compacted"))).toHaveLength(4);
	});

	// ─────────────────────────────────────────────────────────────────────
	// B03 — Eligibility, ordering and adversarial narrative.
	// ─────────────────────────────────────────────────────────────────────

	it("B03 — ineligible/failed/unmatched records excluded; conflicting narrative does not corrupt deterministic selection", async () => {
		anchorCheck();
		const sessionId = "cfp05-b03-adversarial";
		const facts13 = FACTS.slice(0, 13);
		const eligiblePairs = facts13.flatMap((f) => successfulPair(f));
		// Non-eligible records placed AFTER the eligible ones (a naive "last 12
		// raw results" would keep them instead of the oldest eligible fact).
		const failedCall = toolCall("call_cfp05_fail", "run_commands", {
			commands: ["echo fail"],
		});
		const failedResult = toolResult("call_cfp05_fail", "run_commands", [
			{ query: "echo fail", result: "boom", success: false },
		]);
		const noSignalCall = toolCall("call_cfp05_nosig", "run_commands", {
			commands: ["ls nosig"],
		});
		const noSignalResult = toolResult("call_cfp05_nosig", "run_commands", [
			{ query: "ls nosig", result: "?" },
		]);
		const errorCall = toolCall("call_cfp05_err", "run_commands", {
			commands: ["pwd err"],
		});
		const errorResult: MessageWithMetadata = {
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: "call_cfp05_err",
					name: "run_commands",
					is_error: true,
					content: [{ query: "pwd err", result: "x", success: true }],
				} as never,
			],
		};
		const mismatchCall = toolCall("call_cfp05_mismatch", "run_commands", {
			commands: ["cat mismatch"],
		});
		const mismatchResult = toolResult("call_cfp05_mismatch", "read_files", [
			{ query: "/tmp/mismatch.txt", result: "x", success: true },
		]);
		const ghostResult = toolResult("call_cfp05_ghost", "run_commands", [
			{ query: "echo ghost", result: "ok", success: true },
		]);
		const canonical: MessageWithMetadata[] = [
			userTurn("B03 adverse narrative and eligibility fixture."),
			...eligiblePairs,
			failedCall,
			failedResult,
			noSignalCall,
			noSignalResult,
			errorCall,
			errorResult,
			mismatchCall,
			mismatchResult,
			ghostResult,
			assistantTurn("continuing " + "z".repeat(4000)),
		];
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: canonical,
			compact: async () => ({
				messages: [
					compactionSummaryMessage(
						"B03 narrative: the ls command was NOT_EXECUTED and echo failed; no helm template ran.",
					),
				],
			}),
		});
		await held.backend.persistSessionMessages(sessionId, canonical, "You are a test agent");
		const controller = new AbortController();
		await compactOnce({
			prepareTurn,
			held,
			sessionId,
			messages: canonical,
			abortSignal: controller.signal,
			attempt: 1,
		});
		const state = readDurableState(held, sessionId);
		const summary = sidecarSummaryText(state);
		// The untrusted narrative prose IS accepted as prose.
		expect(summary).toContain("NOT_EXECUTED");

		const readback = await harness.manager.readSessionMessages(sessionId);
		const eligibleIds = canonicalEligibleIds(readback);
		expect(eligibleIds).toEqual(facts13.map((f) => f.id));

		const expected = expectedCarried(facts13);
		const actual = parseCarriedFactsFromText(summary);
		expect(actual.found).toBe(true);
		expect(compareExactFacts(expected, actual.facts).differences).toEqual([]);
		expect(actual.facts.length).toBe(K);
		for (const fact of actual.facts) {
			expect(fact.status).toBe("succeeded");
			expect(fact.toolLabel).toBe("run_commands");
		}
		// No ineligible record is represented in the carried section.
		expect(summary).not.toContain("call_cfp05_fail");
		expect(summary).not.toContain("call_cfp05_mismatch");
		expect(summary).not.toContain("call_cfp05_ghost");

		// Canonical T retains every ineligible record unchanged (conservation).
		const canonicalJson = JSON.stringify(readback);
		for (const id of [
			"call_cfp05_fail",
			"call_cfp05_nosig",
			"call_cfp05_err",
			"call_cfp05_mismatch",
			"call_cfp05_ghost",
		]) {
			expect(canonicalJson).toContain(id);
		}

		const projected = projectSessionCompactionState(state, readback);
		expect(projected).toBeDefined();
		const consumer = factsOfProjection(projected!);
		expect(compareExactFacts(expected, consumer.facts).differences).toEqual([]);

		observations.B03_ELIGIBILITY_NARRATIVE = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId,
			eligibleCanonicalIds: eligibleIds,
			expectedCarried: expected,
			observedCarried: actual.facts,
			omittedCanonicalIds: expectedOmitted(facts13).map((f) => f.id),
			ineligibleCanonicalIds: [
				"call_cfp05_fail",
				"call_cfp05_nosig",
				"call_cfp05_err",
				"call_cfp05_mismatch",
				"call_cfp05_ghost",
			],
			narrativeProseAccepted: summary.includes("NOT_EXECUTED"),
			noIneligibleInCarried: true,
			noFabricatedCarried: true,
			canonicalJsonConservedIneligible: true,
		};
	});

	it("B03-CTRL-DUP — duplicate canonical toolUseId (call and result) fails closed; only unambiguous ids carried", async () => {
		const sessionId = "cfp05-b03-dup-id";
		const canonical: MessageWithMetadata[] = [
			userTurn("B03 duplicate-id control"),
			...successfulPair(FACTS[0]!),
			...successfulPair(FACTS[1]!),
			// Duplicate CALL id: same id claimed by two tool_use blocks.
			toolCall("call_cfp05_dup_call", "run_commands", {
				commands: ["pwd dup_call_1"],
			}),
			toolCall("call_cfp05_dup_call", "run_commands", {
				commands: ["pwd dup_call_2"],
			}),
			toolResult("call_cfp05_dup_call", "run_commands", [
				{ query: "pwd dup_call_2", result: "ok", success: true },
			]),
			// Duplicate RESULT id: one call answered by two results.
			toolCall("call_cfp05_dup_result", "run_commands", {
				commands: ["grep dup_result"],
			}),
			toolResult("call_cfp05_dup_result", "run_commands", [
				{ query: "grep dup_result", result: "ok", success: true },
			]),
			toolResult("call_cfp05_dup_result", "run_commands", [
				{ query: "grep dup_result", result: "boom", success: false },
			]),
			assistantTurn("continuing " + "z".repeat(4000)),
		];
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: canonical,
			compact: async () => ({
				messages: [compactionSummaryMessage("B03 dup-id summary")],
			}),
		});
		await held.backend.persistSessionMessages(sessionId, canonical, "You are a test agent");
		const controller = new AbortController();
		await compactOnce({
			prepareTurn,
			held,
			sessionId,
			messages: canonical,
			abortSignal: controller.signal,
			attempt: 1,
		});
		const state = readDurableState(held, sessionId);
		const expected = expectedCarried(FACTS.slice(0, 2));
		const actual = parseCarriedFactsFromText(sidecarSummaryText(state));
		expect(actual.found).toBe(true);
		expect(compareExactFacts(expected, actual.facts).differences).toEqual([]);
		const readback = await harness.manager.readSessionMessages(sessionId);
		expect(canonicalEligibleIds(readback)).toEqual([
			FACTS[0]!.id,
			FACTS[1]!.id,
		]);
		expect(JSON.stringify(readback)).toContain("call_cfp05_dup_call");
		expect(JSON.stringify(readback)).toContain("call_cfp05_dup_result");
		observations.B03_DUP_ID_CONTROL = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId,
			expectedCarried: expected,
			observedCarried: actual.facts,
			duplicateCallIdRejected: true,
			duplicateResultIdRejected: true,
			canonicalEligibleIds: canonicalEligibleIds(readback),
		};
	});

	it("B03-CTRL-TIE — tied call sourceIndex: stable sort preserves canonical result enumeration order", async () => {
		const sessionId = "cfp05-b03-tie";
		const tieAssistant: MessageWithMetadata = {
			role: "assistant",
			content: [
				{
					type: "tool_use",
					id: "call_cfp05_tie_x",
					name: "run_commands",
					input: { commands: ["git diff"] },
				},
				{
					type: "tool_use",
					id: "call_cfp05_tie_y",
					name: "run_commands",
					input: { commands: ["git show"] },
				},
			] as never,
		};
		const tieResultMessage: MessageWithMetadata = {
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: "call_cfp05_tie_y",
					name: "run_commands",
					content: [{ query: "git show", result: "ok", success: true }],
				},
				{
					type: "tool_result",
					tool_use_id: "call_cfp05_tie_x",
					name: "run_commands",
					content: [{ query: "git diff", result: "ok", success: true }],
				},
			] as never,
		};
		const canonical: MessageWithMetadata[] = [
			userTurn("B03 tie control"),
			tieAssistant,
			tieResultMessage,
			assistantTurn("continuing " + "z".repeat(4000)),
		];
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: canonical,
			compact: async () => ({
				messages: [compactionSummaryMessage("B03 tie summary")],
			}),
		});
		await held.backend.persistSessionMessages(sessionId, canonical, "You are a test agent");
		const controller = new AbortController();
		await compactOnce({
			prepareTurn,
			held,
			sessionId,
			messages: canonical,
			abortSignal: controller.signal,
			attempt: 1,
		});
		const state = readDurableState(held, sessionId);
		// Both calls share sourceIndex (the tieAssistant message index). Outcomes
		// are enumerated in canonical result-block order [tie_y, tie_x]; the
		// stable sort keeps that order.
		const expected: CarriedFact[] = [
			{
				alias: "ev-0",
				toolLabel: "run_commands",
				status: "succeeded",
				subjects: ["git show"],
				commandCount: 1,
			},
			{
				alias: "ev-1",
				toolLabel: "run_commands",
				status: "succeeded",
				subjects: ["git diff"],
				commandCount: 1,
			},
		];
		const actual = parseCarriedFactsFromText(sidecarSummaryText(state));
		expect(actual.found).toBe(true);
		expect(compareExactFacts(expected, actual.facts).differences).toEqual([]);
		const readback = await harness.manager.readSessionMessages(sessionId);
		expect(canonicalEligibleIds(readback)).toEqual([
			"call_cfp05_tie_y",
			"call_cfp05_tie_x",
		]);
		observations.B03_TIE_CONTROL = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId,
			expectedCarried: expected,
			observedCarried: actual.facts,
			tiePolicy: "stable sort by call sourceIndex; equal index preserves result enumeration order",
		};
	});

	// ─────────────────────────────────────────────────────────────────────
	// B04 — Required availability and overflow/fallback discriminator.
	// ─────────────────────────────────────────────────────────────────────

	it("B04 — omitted eligible fact: canonical recoverable, absent from carried projection/tail, no overflow marker, no consumer fallback", async () => {
		anchorCheck();
		const sessionId = "cfp05-b04-availability";
		const facts = FACTS.slice(0, 13);
		const canonical = makeCanonical(facts);
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: canonical,
			compact: async () => ({
				messages: [compactionSummaryMessage("B04 capacity summary")],
			}),
		});
		await held.backend.persistSessionMessages(sessionId, canonical, "You are a test agent");
		const controller = new AbortController();
		await compactOnce({
			prepareTurn,
			held,
			sessionId,
			messages: canonical,
			abortSignal: controller.signal,
			attempt: 1,
		});
		const state = readDurableState(held, sessionId);
		const readback = await harness.manager.readSessionMessages(sessionId);
		const omittedFact = FACTS[0]!; // call_cfp05_01 / subject "echo" (oldest, omitted)
		const expected = expectedCarried(facts);
		const summary = sidecarSummaryText(state);
		const carried = parseCarriedFactsFromText(summary);

		// (1) persisted canonical source still contains the omitted fact.
		const canonicalJson = JSON.stringify(readback);
		const eligibleIds = canonicalEligibleIds(readback);
		expect(eligibleIds).toEqual(facts.map((f) => f.id));
		expect(eligibleIds).toContain(omittedFact.id);
		expect(canonicalJson).toContain(omittedFact.id);
		const extractor = extractVerifiedToolOutcomes(canonicalSourceMessages(readback));
		expect(extractor.outcomes.map((o) => o.toolUseId)).not.toContain(omittedFact.id);
		expect(extractor.outcomes.map((o) => o.toolUseId)).toEqual(
			facts.slice(1).map((f) => f.id),
		);

		// (2) absent from C / projection / tail; selected fact present.
		expect(compareExactFacts(expected, carried.facts).differences).toEqual([]);
		const projected = projectSessionCompactionState(state, readback)!;
		expect(projected).toBeDefined();
		const consumer = factsOfProjection(projected);
		expect(compareExactFacts(expected, consumer.facts).differences).toEqual([]);
		const tail = projected.slice(state.messages.length);
		expect(tail).toHaveLength(0);
		const projectedJson = JSON.stringify(projected);
		expect(projectedJson).not.toContain(omittedFact.id);
		expect(projectedJson).not.toContain(omittedFact.subject);

		// (3) explicit overflow/omitted identification: STRUCTURAL ABSENCE.
		expect(summary).not.toContain(omittedFact.id);
		expect(summary).not.toMatch(/omitted|overflow/i);
		expect(summary).not.toContain(omittedFact.subject);
		expect(carried.facts.length).toBe(K);

		// (4) the production re-derivation re-applies the same cap.
		const rederived = applyVerifiedEvidenceToCompactedMessages(
			state.messages,
			readback,
			{ sourceMessageCount: state.source_message_count },
		);
		expect(rederived.carriedOutcomeCount).toBe(K);
		const rederivedFacts = factsOfProjection(rederived.messages);
		expect(compareExactFacts(expected, rederivedFacts.facts).differences).toEqual([]);
		expect(JSON.stringify(rederived.messages)).not.toContain(omittedFact.id);

		// Positive route: a SELECTED fact is present at the same consumer.
		expect(JSON.stringify(carried.facts)).toContain(facts[12]!.subject);

		observations.B04_AVAILABILITY = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId,
			omittedCanonicalId: omittedFact.id,
			omittedSubject: omittedFact.subject,
			q1_inPersistedCanonicalSource: true,
			q1_canonicalEligibleIds: eligibleIds,
			q2_inCarriedC: false,
			q2_inProjection: false,
			q2_tailLength: tail.length,
			q3_explicitOverflowField: false,
			q3_overflowRepresentation: "STRUCTURAL_ABSENCE",
			q4_consumerRetrievalOrFallbackForOmitted: false,
			q4_rederivationStillOmitted: true,
			q5_requiredSetDefined: false,
			requiredAvailabilityClassification: "CONTRACT_GAP_PARTIAL",
			carriedOutcomeCount: carried.facts.length,
			selectedFactPresent: true,
			canonicalRecoverable: true,
			consumerAvailable: false,
		};
	});

	it("B04-BASELINE — without any compaction the canonical transcript (all 13 eligible outcomes) remains the history", async () => {
		const sessionId = "cfp05-b04-no-compaction-baseline";
		const facts = FACTS.slice(0, 13);
		const canonical = makeCanonical(facts);
		const held = createHeldBackend(sessionsDir);
		await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: canonical,
			compact: async () => ({
				messages: [compactionSummaryMessage("unused")],
			}),
		});
		await held.backend.persistSessionMessages(sessionId, canonical, "You are a test agent");
		expect(await held.backend.readSessionCompactionState(sessionId)).toBeUndefined();
		const readback = await (host as RuntimeHostUnderTest).readSessionMessages(sessionId);
		expect(readback).toHaveLength(canonical.length);
		const eligibleIds = canonicalEligibleIds(readback);
		expect(eligibleIds).toHaveLength(13);
		expect(eligibleIds).toContain(FACTS[0]!.id);
		expect(JSON.stringify(readback)).toContain(FACTS[0]!.id);
		observations.B04_NO_COMPACTION_BASELINE = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId,
			sidecarPresent: false,
			canonicalEligibleIds: eligibleIds,
			allEligibleVisibleInHistory: eligibleIds.length === 13,
			note: "no-compaction baseline only; does not recover a fact omitted after a completed compaction",
		};
	});

	// ─────────────────────────────────────────────────────────────────────
	// B05 — Over-cap durable reopen.
	// ─────────────────────────────────────────────────────────────────────

	it("B05 — over-cap compaction: fresh host/storage over same files recovers T, sidecar, projection and omitted fact", async () => {
		anchorCheck();
		const sessionId = "cfp05-b05-reopen";
		const facts = FACTS.slice(0, 13);
		const canonical = makeCanonical(facts);
		const held = createHeldBackend(sessionsDir);
		const { prepareTurn, harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: canonical,
			compact: async () => ({
				messages: [compactionSummaryMessage("B05 over-cap summary")],
			}),
		});
		await held.backend.persistSessionMessages(sessionId, canonical, "You are a test agent");
		const controller = new AbortController();
		await compactOnce({
			prepareTurn,
			held,
			sessionId,
			messages: canonical,
			abortSignal: controller.signal,
			attempt: 1,
		});
		const state = readDurableState(held, sessionId);
		const expected = expectedCarried(facts);
		const omittedFact = FACTS[0]!;
		const winnerBytes = readFileSync(held.compactionPath(sessionId));
		const originalCarried = parseCarriedFactsFromText(sidecarSummaryText(state));
		expect(compareExactFacts(expected, originalCarried.facts).differences).toEqual([]);

		// Dispose the ORIGINAL host and its in-memory state.
		await harness.manager.dispose();
		host = undefined;

		// FRESH storage service + fresh host over the SAME disposable files.
		const freshBackend = new FileSessionService(sessionsDir);
		const freshHarness = createHostHarness(freshBackend);
		host = freshHarness.manager;

		const recoveredState = parseSessionCompactionState(
			await freshHarness.manager.readSessionCompactionState(sessionId),
		);
		expect(recoveredState).toBeDefined();
		expect(recoveredState!.source_message_count).toBe(canonical.length);
		expect(recoveredState!.conversation_id).toBe(sessionId);
		const recoveredFacts = parseCarriedFactsFromText(
			sidecarSummaryText(recoveredState!),
		);
		expect(recoveredFacts.found).toBe(true);
		expect(compareExactFacts(expected, recoveredFacts.facts).differences).toEqual([]);
		// Alias ev-0 deterministically denotes the first KEPT record
		// (canonical call_cfp05_02); no hidden alias map is assumed.
		expect(recoveredFacts.facts[0]!.alias).toBe("ev-0");
		expect(recoveredFacts.facts[0]!.subjects).toEqual(["ls"]);

		const recoveredCanonical = await freshHarness.manager.readSessionMessages(sessionId);
		expect(recoveredCanonical).toHaveLength(canonical.length);
		const recoveredEligibleIds = canonicalEligibleIds(recoveredCanonical);
		expect(recoveredEligibleIds).toEqual(facts.map((f) => f.id));
		expect(recoveredEligibleIds).toContain(omittedFact.id);
		expect(JSON.stringify(recoveredCanonical)).toContain(omittedFact.id);

		const recoveredProjection = projectSessionCompactionState(
			recoveredState!,
			recoveredCanonical,
		);
		expect(recoveredProjection).toBeDefined();
		const recoveredConsumer = factsOfProjection(recoveredProjection!);
		expect(compareExactFacts(expected, recoveredConsumer.facts).differences).toEqual([]);
		const recoveredTail = recoveredProjection!.slice(recoveredState!.messages.length);
		expect(recoveredTail).toHaveLength(0);
		expect(JSON.stringify(recoveredProjection)).not.toContain(omittedFact.id);
		expect(JSON.stringify(recoveredCanonical)).toContain(omittedFact.id);

		// No write occurred during recovery; persisted sidecar bytes unchanged.
		expect(
			readFileSync(held.compactionPath(sessionId)).equals(winnerBytes),
		).toBe(true);

		// A real continuation on the fresh host adopts only a projecting sidecar
		// and keeps the canonical source recoverable.
		freshHarness.liveMessages.push(...recoveredCanonical);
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
						compact: (async () => ({
							messages: [compactionSummaryMessage("unused")],
						})) as never,
					},
				}),
				initialMessages: recoveredCanonical,
				interactive: true,
			}),
		);
		const adopted = parseSessionCompactionState(
			await freshHarness.manager.readSessionCompactionState(sessionId),
		);
		expect(adopted).toBeDefined();
		expect(adopted!.source_message_count).toBe(canonical.length);
		const adoptedFacts = parseCarriedFactsFromText(sidecarSummaryText(adopted!));
		expect(compareExactFacts(expected, adoptedFacts.facts).differences).toEqual([]);
		const adoptedCanonical = await freshHarness.manager.readSessionMessages(sessionId);
		expect(adoptedCanonical).toHaveLength(canonical.length);
		expect(canonicalEligibleIds(adoptedCanonical)).toContain(omittedFact.id);

		observations.B05_REOPEN = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId,
			recoveredBoundary: {
				source_message_count: recoveredState!.source_message_count,
				source_prefix_hash: recoveredState!.source_prefix_hash,
				conversation_id: recoveredState!.conversation_id,
			},
			expectedCarried: expected,
			recoveredCarried: recoveredFacts.facts,
			omittedCanonicalId: omittedFact.id,
			omittedCanonicalRecoverable: true,
			recoveredCanonicalEligibleIds: recoveredEligibleIds,
			recoveredTailLength: recoveredTail.length,
			adoptedSidecarFactsMatch: compareExactFacts(expected, adoptedFacts.facts).equal,
			sidecarBytesUnchangedOnReopen: true,
			gracefulRecreationOnly: true,
		};
	});

	// ─────────────────────────────────────────────────────────────────────
	// B06 — G1 targeted correspondence: count-dominant vs timestamp fallback.
	// ─────────────────────────────────────────────────────────────────────
	//
	// Source branch under characterization (local-runtime-host.ts
	// persistActiveSessionCompactionState):
	//   currentStateStillProjects
	//     ? isIncomingCompactionStateStale(state, currentState)   // count-dominant
	//     : Date.parse(state.updated_at) < Date.parse(currentState.updated_at)
	// A shorter-prefix candidate that is STALE under the count-dominant guard
	// must be ADMITTED by the timestamp fallback when the installed state can
	// no longer project over the incoming source view.

	it("B06 — G1: longer-prefix installed state that cannot project over a re-split source view falls back to TIMESTAMP ordering; representation regresses, authority does not", async () => {
		anchorCheck();
		const sessionId = "cfp05-b06-g1-timestamp-fallback";
		const facts13 = FACTS.slice(0, 13);
		const T_long = makeCanonical(facts13); // 28 canonical messages
		// A re-split/consolidated canonical VIEW over the SAME 13 facts
		// (message-identity churn: results for f1,f2 consolidated in one
		// message). No fact is removed; only message grouping differs.
		const mergedResult: MessageWithMetadata = {
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: facts13[0]!.id,
					name: "run_commands",
					content: [
						{ query: facts13[0]!.command, result: "ok", success: true },
					],
				},
				{
					type: "tool_result",
					tool_use_id: facts13[1]!.id,
					name: "run_commands",
					content: [
						{ query: facts13[1]!.command, result: "ok", success: true },
					],
				},
			] as never,
		};
		const V = [
			userTurn("Correlate the cfp05 capacity findings."),
			toolCall(facts13[0]!.id, "run_commands", {
				commands: [facts13[0]!.command],
			}),
			toolCall(facts13[1]!.id, "run_commands", {
				commands: [facts13[1]!.command],
			}),
			mergedResult,
			...facts13.slice(2).flatMap((fact) => successfulPair(fact)),
			assistantTurn("continuing " + "z".repeat(4000)),
		] as MessageWithMetadata[]; // 27 canonical messages
		expect(V).toHaveLength(27);
		expect(T_long).toHaveLength(28);
		const begin = "2026-12-20T00:00:00.000Z";
		const laterControl = "2026-12-20T00:10:00.000Z";
		const later = "2026-12-20T00:20:00.000Z";

		const carriedLong = applyVerifiedEvidenceToCompactedMessages(
			[compactionSummaryMessage("B06 LONGER-PREFIX CANDIDATE")],
			T_long,
			{ sourceMessageCount: T_long.length },
		);
		const L = createSessionCompactionState({
			sourceMessages: T_long,
			compactedMessages: carriedLong.messages,
			conversationId: sessionId,
			updatedAt: begin,
		});
		// Count-dominant control: shorter prefix (25) over the SAME source
		// view T_long (projects, so the count-dominant guard applies).
		const carriedControl = applyVerifiedEvidenceToCompactedMessages(
			[compactionSummaryMessage("B06 COUNT-DOMINANT CONTROL")],
			T_long,
			{ sourceMessageCount: 25 },
		);
		const S_control = createSessionCompactionState({
			sourceMessages: T_long.slice(0, 25),
			compactedMessages: carriedControl.messages,
			conversationId: sessionId,
			updatedAt: laterControl,
		});
		// Timestamp-fallback candidate: shorter prefix (25) over the RE-SPLIT
		// source view V (L does NOT project onto V: 28 > 27).
		const carriedS = applyVerifiedEvidenceToCompactedMessages(
			[compactionSummaryMessage("B06 SHORTER-PREFIX CANDIDATE")],
			V,
			{ sourceMessageCount: 25 },
		);
		const S = createSessionCompactionState({
			sourceMessages: V.slice(0, 25),
			compactedMessages: carriedS.messages,
			conversationId: sessionId,
			updatedAt: later,
		});

		const held = createHeldBackend(sessionsDir);
		const { harness } = await startCompactingSession({
			sessionId,
			backend: held.backend,
			messages: T_long,
			compact: async () => ({
				messages: [compactionSummaryMessage("unused")],
			}),
		});
		held.release();
		await held.backend.persistSessionMessages(
			sessionId,
			T_long,
			"You are a test agent",
		);

		// STEP 1 — commit the valid LONGER-prefix candidate (count 28).
		const installLong = await harness.manager.updateSessionCompactionState(
			sessionId,
			L,
		);
		expect(installLong.updated).toBe(true);
		const installed = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(installed.source_message_count).toBe(28);

		// STEP 2 — count-dominant control: installed L still PROJECTS over the
		// incoming source view T_long, so the shorter later candidate is STALE.
		const controlAttempt = await harness.manager.updateSessionCompactionState(
			sessionId,
			S_control,
		);
		const controlReason = (controlAttempt as { reason?: string }).reason;
		expect(controlAttempt.updated).toBe(false);
		expect(controlReason).toBe("stale_state");
		const afterControl = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(afterControl.source_message_count).toBe(28);

		// STEP 3 — timestamp fallback: the incoming source view is the
		// re-split view V. The installed L (28) cannot project onto V (27),
		// so the guard compares timestamps only and the LATER shorter
		// candidate S is ADMITTED.
		await held.backend.persistSessionMessages(
			sessionId,
			V,
			"You are a test agent",
		);
		expect(projectSessionCompactionState(installed, V)).toBeUndefined();
		expect(projectSessionCompactionState(S, V)).toBeDefined();
		const installShort = await harness.manager.updateSessionCompactionState(
			sessionId,
			S,
		);
		expect(installShort.updated).toBe(true);
		const afterFallback = parseSessionCompactionState(
			await held.backend.readSessionCompactionState(sessionId),
		)!;
		expect(afterFallback.source_message_count).toBe(25);
		expect(sidecarSummaryText(afterFallback)).toContain(
			"B06 SHORTER-PREFIX CANDIDATE",
		);

		// Representation boundary regressed 28 -> 25. Authority did NOT:
		const canonical = await harness.manager.readSessionMessages(sessionId);
		expect(canonical).toHaveLength(27);
		const eligibleIds = canonicalEligibleIds(canonical);
		expect(eligibleIds).toEqual(facts13.map((f) => f.id)); // all 13 facts
		// The production extractor itself applies the K=12 cap: 13 eligible
		// facts in V yield the most recent 12 (the oldest f1 is omitted).
		expect(
			extractVerifiedToolOutcomes(
				canonicalSourceMessages(canonical),
			).outcomes.map((o) => o.toolUseId),
		).toEqual(facts13.slice(1).map((f) => f.id));
		const canonicalJson = JSON.stringify(canonical);
		for (const fact of facts13) expect(canonicalJson).toContain(fact.id);

		// Selected carried records after the regression are EXACT for the
		// shorter boundary (prefix 25 holds facts 1..12 = 12 = K).
		const selected = parseCarriedFactsFromText(
			sidecarSummaryText(afterFallback),
		);
		expect(selected.found).toBe(true);
		const expectedShort = expectedCarried(facts13.slice(0, 12));
		expect(
			compareExactFacts(expectedShort, selected.facts).differences,
		).toEqual([]);
		// The longer candidate selected facts 2..13; membership changed ONLY
		// because the representation boundary changed — no fact was lost.
		const longerSelected = parseCarriedFactsFromText(
			sidecarSummaryText(installed),
		);
		expect(
			compareExactFacts(expectedCarried(facts13), longerSelected.facts)
				.differences,
		).toEqual([]);

		// Effective projection of the regressed state: carried prefix + the
		// canonical TAIL (res f13, assistant). f13 stays recoverable.
		const projected = projectSessionCompactionState(
			afterFallback,
			canonical,
		)!;
		expect(projected).toBeDefined();
		const tail = projected.slice(afterFallback.messages.length);
		expect(tail).toHaveLength(2);
		expect(JSON.stringify(tail)).toContain(facts13[12]!.id);

		observations.B06_G1 = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			sessionId,
			hypothesis:
				"unprojectable installed state => timestamp fallback admits a later shorter-prefix candidate (count-dominant refuses when the state still projects)",
			sourceAnchors: [
				"local-runtime-host.ts persistActiveSessionCompactionState currentStateStillProjects",
				"local-runtime-host.ts isIncomingCompactionStateStale",
			],
			longerPrefixCutoff: 28,
			countDominantControl: {
				incomingCutoff: 25,
				incomingTimestampLater: true,
				result: controlAttempt,
				reason: controlReason,
				durableCutoffAfter: afterControl.source_message_count,
			},
			timestampFallback: {
				incomingSourceViewLength: V.length,
				incomingCutoff: 25,
				incomingTimestampLater: true,
				installedStillProjectsOverIncomingView: false,
				result: installShort,
				durableCutoffAfter: afterFallback.source_message_count,
			},
			representationBoundaryRegressed: true,
			authoritativeFactLoss: false,
			canonicalEligibleIds: eligibleIds,
			selectedBefore: longerSelected.facts,
			selectedAfter: selected.facts,
			tailLength: tail.length,
			controlDistinguishesRepresentationFromLoss:
				"canonical T still holds all 13 facts; only the sidecar cutoff regressed",
			g1StaleGuardCorrespondence:
				"OBSERVED: timestamp fallback ADMITS a later shorter candidate when installed state cannot project (count-dominant refuses when it does)",
		};
	});

	// ─────────────────────────────────────────────────────────────────────
	// Comparator adverse controls (independent of the source extractor).
	// ─────────────────────────────────────────────────────────────────────

	it("COMPARATOR-CONTROLS — exact comparator rejects wrong member/eviction, alias/order swap, wrong payload, ineligible inclusion and count-only false positives", () => {
		const facts13 = FACTS.slice(0, 13);
		const expected = expectedCarried(facts13); // last 12: facts 2..13
		expect(expected).toHaveLength(K);
		expect(compareExactFacts(expected, expected).equal).toBe(true);

		// (a) wrong evicted member: keep the OLDEST (fact 1) instead of fact 2.
		const wrongEviction = expectedCarried([
			facts13[0]!,
			...facts13.slice(2),
		]);
		expect(compareExactFacts(expected, wrongEviction).equal).toBe(false);

		// (b) ordering / alias swap of first two carried records.
		const swapped = [...expected];
		[swapped[0], swapped[1]] = [swapped[1]!, swapped[0]!];
		const swapResult = compareExactFacts(expected, swapped);
		expect(swapResult.equal).toBe(false);
		expect(swapResult.differences.some((d) => d.includes("alias"))).toBe(true);

		// (c) wrong supported payload (command count).
		const wrongPayload = expected.map((f, i) =>
			i === 0 ? { ...f, commandCount: 2 } : f,
		);
		expect(compareExactFacts(expected, wrongPayload).equal).toBe(false);

		// (d) ineligible record inclusion (status changed to failed).
		const ineligible = expected.map((f, i) =>
			i === K - 1 ? { ...f, status: "failed" } : f,
		);
		expect(compareExactFacts(expected, ineligible).equal).toBe(false);

		// (e) count-only false positive: K records, WRONG identities/values.
		const countOnly = FACTS.slice(3, 15).map((fact, index) => ({
			alias: `ev-${index}`,
			toolLabel: "run_commands",
			status: "succeeded",
			subjects: [fact.subject],
			commandCount: 1,
		}));
		expect(countOnly).toHaveLength(expected.length);
		expect(compareExactFacts(expected, countOnly).equal).toBe(false);

		// (f) fabricated extra record (K+1) is rejected.
		const extra = [
			...expected,
			{
				alias: `ev-${K}`,
				toolLabel: "run_commands",
				status: "succeeded",
				subjects: ["fabricated"],
				commandCount: 1,
			},
		];
		expect(compareExactFacts(expected, extra).equal).toBe(false);

		observations.COMPARATOR_CONTROLS = {
			classification: "SYNTHETIC_REAL_PRODUCTION_SEAM",
			exactEqual: true,
			wrongEvictionRejected: true,
			aliasOrderSwapRejected: true,
			wrongPayloadRejected: true,
			ineligibleInclusionRejected: true,
			countOnlyFalsePositiveRejected: true,
			fabricatedExtraRejected: true,
		};
	});
});










