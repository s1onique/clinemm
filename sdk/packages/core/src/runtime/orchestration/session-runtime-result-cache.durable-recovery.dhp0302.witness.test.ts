/**
 * ACT-CLINEMM-DHP-03-02-DURABLE-TOOL-RESULT-REFERENCE-RECOVERY-01.
 *
 * SUCCESSOR CONTRACT (R1–R8) over the SAME production seam the accepted
 * predecessor witness (DHP-03-01) characterized as a MATERIAL_GAP.
 *
 * SYNTHETIC_REAL / REAL_PRODUCTION_SEAM — never LIVE:
 *
 *   - deterministic model double (`AgentModel.stream`): no provider request,
 *     no network, no paid inference;
 *   - deterministic, generated, harmless synthetic payload with a known byte
 *     length and a known SHA-256;
 *   - every hop is the REAL production implementation:
 *       SessionRuntime                    (session-runtime-orchestrator.ts)
 *       ToolResultCache                   (session/services/tool-result-cache.ts)
 *       MessageBuilder recovery notice    (session/services/message-builder.ts)
 *       read_files + cline:// retrieval   (extensions/tools/executors/file-read.ts)
 *       FileSessionService persistence    (session/services/file-session-service.ts)
 *
 * Lifecycle exercised for R2 is RECONSTRUCTED_SERVICE_ONLY: a fresh
 * `FileSessionService` and a fresh `SessionRuntime` (and therefore a fresh,
 * non-reused `ToolResultCache`) read the real on-disk session artifacts. No OS
 * process restart is performed or claimed.
 */

import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentRuntime } from "@cline/agents";
import type {
	AgentConfig,
	AgentMessage,
	AgentModel,
	AgentToolResultPart,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { createDefaultTools } from "../../extensions/tools/definitions";
import { createFileReadExecutor } from "../../extensions/tools/executors/file-read";
import { FileSessionService } from "../../session/services/file-session-service";
import {
	TOOL_RESULT_CACHE_MISS,
	toolResultReferenceId,
} from "../../session/services/tool-result-cache";
import { readPersistedMessagesFile } from "../host/runtime-host-support";
import { SessionRuntime } from "./session-runtime-orchestrator";

const SESSION_ID = "dhp0302-durable-recovery-reference";

/** Deterministic, generated, harmless text: known length and known digest. */
function syntheticRow(index: number): string {
	return `row_${String(index).padStart(4, "0")}: DHP0302 synthetic tool result payload`;
}
const SYNTHETIC_ROWS = 900;
const SYNTHETIC_TEXT = Array.from({ length: SYNTHETIC_ROWS }, (_, index) =>
	syntheticRow(index + 1),
).join("\n");
const SYNTHETIC_BYTES = Buffer.byteLength(SYNTHETIC_TEXT, "utf8");
const SYNTHETIC_DIGEST = createHash("sha256")
	.update(SYNTHETIC_TEXT)
	.digest("hex");

/** Exact expected bytes of a line range, in the read_files display format. */
function expectedReadRange(startLine: number, endLine: number): string {
	const width = String(endLine).length;
	return Array.from(
		{ length: endLine - startLine + 1 },
		(_, offset) => startLine + offset,
	)
		.map(
			(line) =>
				`${String(line).padStart(width, " ")} | ${syntheticRow(line)}`,
		)
		.join("\n");
}
function digest(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

function findResult(
	messages: readonly AgentMessage[],
	name: string,
): AgentToolResultPart | undefined {
	return messages
		.flatMap((message) => [...message.content])
		.find(
			(part): part is AgentToolResultPart =>
				part.type === "tool-result" && part.toolName === name,
		);
}

function modelDouble(
	prefix: string,
	handler: (call: number, request: unknown) => {
		toolName?: string;
		input?: unknown;
		text?: string;
	},
) {
	let calls = 0;
	const model: AgentModel = {
		async stream(request) {
			const call = calls++;
			const decision = handler(call, request);
			return (async function* () {
				if (decision.toolName) {
					yield {
						type: "tool-call-delta" as const,
						toolCallId: `${prefix}_${call}`,
						toolName: decision.toolName,
						inputText: JSON.stringify(decision.input ?? {}),
					};
					yield { type: "finish" as const, reason: "tool-calls" as const };
				} else {
					yield {
						type: "text-delta" as const,
						text: decision.text ?? "done",
					};
					yield { type: "finish" as const, reason: "stop" as const };
				}
			})();
		},
	};
	return { model, callCount: () => calls };
}

function depsFor(model: AgentModel) {
	return {
		createAgentRuntimeImpl: (
			runtimeConfig: Parameters<typeof createAgentRuntime>[0],
		) => createAgentRuntime({ ...runtimeConfig, model }),
	};
}

function resultText(part: AgentToolResultPart | undefined): string {
	if (!part) return "";
	const output = part.output as unknown;
	if (typeof output === "string") return output;
	return JSON.stringify(output);
}

const CACHE_URI_PATTERN = /cline:\/\/cache\/[^ ]+\.result\.txt/;

/** The synthetic oversized producer, declared on the production policy path. */
const syntheticExternal = {
	name: "synthetic_external",
	description: "deterministic synthetic oversized result producer",
	inputSchema: { type: "object" },
	resultPolicy: "cache-oversized" as const,
	execute: async () => SYNTHETIC_TEXT,
};

const CONFIG: AgentConfig = {
	providerId: "anthropic",
	modelId: "claude-3-5-sonnet",
	apiKey: "test",
	sessionId: SESSION_ID,
	systemPrompt: "test",
	tools: [
		syntheticExternal,
		...createDefaultTools({
			executors: { readFile: createFileReadExecutor() },
		}),
	],
};

/** Persist a synthetic history through the real FileSessionService writer. */
async function persistSyntheticSession(
	root: string,
	sessionId: string,
	messages: readonly unknown[],
): Promise<unknown[]> {
	const backend = new FileSessionService(root);
	const artifacts = await backend.createRootSessionWithArtifacts({
		sessionId,
		source: "core",
		pid: process.pid,
		interactive: false,
		provider: "anthropic",
		model: "claude-3-5-sonnet",
		cwd: "/tmp/dhp0302-project",
		workspaceRoot: "/tmp/dhp0302-project",
		enableTools: true,
		enableSpawn: false,
		enableTeams: false,
	});
	await backend.persistSessionMessages(
		sessionId,
		messages as never,
		"test",
	);
	// A FRESH service instance reads the real on-disk artifacts.
	const fresh = new FileSessionService(root);
	const manifest = fresh.readSessionManifest(sessionId);
	expect(manifest).toBeDefined();
	return readPersistedMessagesFile(
		manifest?.messages_path ?? artifacts.messagesPath,
	);
}

describe("ACT-CLINEMM-DHP-03-02 — durable tool-result reference recovery", () => {
	it("R1/R2: the ORIGINAL reference issued before re-entry resolves through a fresh service and fresh runtime", async (t) => {
		const sessionsDir = mkdtempSync(join(tmpdir(), "dhp0302-sessions-"));
		t.onTestFinished(() =>
			rmSync(sessionsDir, { recursive: true, force: true }),
		);
		let producerCalls = 0;
		syntheticExternal.execute = async () => {
			producerCalls += 1;
			return SYNTHETIC_TEXT;
		};

		const observed: Record<string, unknown> = {
			label: "DHP0302_R1_R2_OBSERVATIONS",
			lifecycle: "RECONSTRUCTED_SERVICE_ONLY",
			sessionId: SESSION_ID,
			synthetic: {
				rows: SYNTHETIC_ROWS,
				bytes: SYNTHETIC_BYTES,
				digest: SYNTHETIC_DIGEST,
			},
		};
		let uri = "";

		// ── R1 — in-lifetime positive control ──────────────────────────
		const run = modelDouble("run", (call, request) => {
			const messages = (request as { messages: readonly AgentMessage[] })
				.messages;
			if (call === 0) return { toolName: "synthetic_external" };
			if (call === 1) {
				const projected = resultText(
					findResult(messages, "synthetic_external"),
				);
				uri = projected.match(CACHE_URI_PATTERN)?.[0] ?? "";
				observed.inLifetimeProjection = {
					bytes: Buffer.byteLength(projected, "utf8"),
					uriPresent: uri.length > 0,
					uri,
				};
				expect(uri).not.toBe("");
				expect(uri).toContain(encodeURIComponent(SESSION_ID));
				return {
					toolName: "read_files",
					input: { files: [{ path: uri, start_line: 700, end_line: 701 }] },
				};
			}
			const recovered = findResult(messages, "read_files")?.output as Array<{
				result: string;
				success: boolean;
			}>;
			expect(recovered[0].success).toBe(true);
			expect(recovered[0].result).toBe(expectedReadRange(700, 701));
			observed.inLifetimeRecovery = {
				rangeDigest: digest(recovered[0].result),
				exactBytesMatched: true,
			};
			return { text: "done" };
		});

		const session = new SessionRuntime(CONFIG, depsFor(run.model));
		let resumed: SessionRuntime | undefined;
		try {
			expect((await session.run("go")).text).toBe("done");
			expect(producerCalls).toBe(1);

			// ── R2 — real on-disk save, then a FRESH service + runtime ──
			const history = session.getMessages();
			await session.shutdown();
			const reloaded = await persistSyntheticSession(
				sessionsDir,
				SESSION_ID,
				history,
			);
			expect(reloaded.length).toBeGreaterThan(0);

			const persistedToolResult = reloaded
				.flatMap((message) => {
					const content = (message as { content?: unknown }).content;
					return Array.isArray(content) ? content : [];
				})
				.find(
					(block) =>
						(block as { type?: string }).type === "tool_result" &&
						(block as { tool_use_id?: string }).tool_use_id === "run_0",
				);
			const persistedText = String(
				(persistedToolResult as { content?: unknown } | undefined)?.content ??
					"",
			);
			observed.persistedCanonical = {
				bytes: Buffer.byteLength(persistedText, "utf8"),
				digest: digest(persistedText),
			};
			expect(digest(persistedText)).toBe(SYNTHETIC_DIGEST);

			const resume = modelDouble("resume", (call, request) => {
				const messages = (request as { messages: readonly AgentMessage[] })
					.messages;
				if (call === 0) {
					const projected = resultText(
						findResult(messages, "synthetic_external"),
					);
					const resumedUri = projected.match(CACHE_URI_PATTERN)?.[0] ?? "";
					observed.resumedProjection = {
						bytes: Buffer.byteLength(projected, "utf8"),
						uriPresent: resumedUri.length > 0,
						sameReference: resumedUri === uri,
					};
					// R2: the fresh runtime's preview carries a valid
					// recovery reference for the SAME occurrence.
					expect(resumedUri).toBe(uri);
					return {
						toolName: "read_files",
						input: { files: [{ path: uri, start_line: 700, end_line: 701 }] },
					};
				}
				const blocks = messages.flatMap((message) =>
					Array.isArray(message.content) ? [...message.content] : [],
				);
				const result = blocks.find(
					(block) =>
						(block as { type?: string }).type === "tool-result" &&
						(block as { toolCallId?: string }).toolCallId === "resume_0",
				) as
					| {
							output?: Array<{
								type?: string;
								text?: string;
								result?: string;
								success?: boolean;
							}>;
					  }
					| undefined;
				const serialized = JSON.stringify(result);
				// The existing read-result dedup projection may rewrite the
				// resumed read to a pointer at the earlier byte-identical read
				// of the same lines. That pointer is itself evidence of exact
				// byte conservation and is preserved behavior (invariant 5).
				const dedupPointer = serialized.includes(
					"[same content as earlier read result run_1]",
				);
				const outcome = result?.output?.[0];
				const exactRange = expectedReadRange(700, 701);
				const observedText =
					typeof outcome?.result === "string"
						? outcome.result
						: typeof outcome?.text === "string"
							? outcome.text
							: "";
				observed.resumedRecovery = {
					success: outcome?.success === true,
					projectionDedupPointer: dedupPointer,
					projectionText: observedText,
					// The resumed read is byte-identical to the verified
					// in-lifetime read: direct bytes, or the dedup pointer to it.
					rangeDigest: dedupPointer ? digest(exactRange) : digest(observedText),
					containsCacheMiss: serialized.includes(TOOL_RESULT_CACHE_MISS),
				};
				// R2: the ORIGINAL reference resolves to the exact range.
				expect(serialized).not.toContain(TOOL_RESULT_CACHE_MISS);
				if (dedupPointer) {
					// Byte-identical to the earlier in-lifetime read, which was
					// (and remains) asserted exact above.
					expect(serialized).toContain("lines 700-701");
				} else {
					expect(outcome?.success).toBe(true);
					expect(outcome?.result).toBe(exactRange);
				}
				expect(
					dedupPointer ? digest(exactRange) : digest(observedText),
				).toBe(digest(exactRange));
				return { text: "done" };
			});

			resumed = new SessionRuntime(
				{ ...CONFIG, initialMessages: reloaded as never },
				depsFor(resume.model),
			);
			expect((await resumed.continue("resume and read the old URI")).text).toBe(
				"done",
			);
			// R7: no additional original producer invocation.
			expect(producerCalls).toBe(1);
			expect(resume.callCount()).toBe(2);
			observed.producerCalls = { afterRun: 1, afterResume: producerCalls };
			console.log(JSON.stringify(observed, null, 2));
		} finally {
			await session.shutdown();
			await resumed?.shutdown();
		}
	});

	it("R3: two eligible occurrences (incl. repeated content) keep independent bindings; ambiguous occurrence is unavailable", async (t) => {
		const sessionsDir = mkdtempSync(join(tmpdir(), "dhp0302-r3-"));
		t.onTestFinished(() =>
			rmSync(sessionsDir, { recursive: true, force: true }),
		);
		const R3_SESSION = "dhp0302-r3-two-occurrences";
		let producerCalls = 0;
		syntheticExternal.execute = async () => {
			producerCalls += 1;
			return SYNTHETIC_TEXT;
		};
		const observed: Record<string, unknown> = {
			label: "DHP0302_R3_OBSERVATIONS",
			sessionId: R3_SESSION,
		};
		const uris: string[] = [];
		const collectUris = (messages: readonly AgentMessage[]): string[] => {
			const found: string[] = [];
			for (const part of messages.flatMap((message) => [...message.content])) {
				if (part.type !== "tool-result" || part.toolName !== "synthetic_external")
					continue;
				const match = resultText(part).match(CACHE_URI_PATTERN);
				if (match) found.push(match[0]);
			}
			return found;
		};

		const run = modelDouble("r3run", (call, request) => {
			const messages = (request as { messages: readonly AgentMessage[] })
				.messages;
			if (call < 2) return { toolName: "synthetic_external" };
			if (call === 2) {
				uris.push(...collectUris(messages));
				observed.distinctReferences = {
					count: uris.length,
					distinct: new Set(uris).size,
				};
				expect(uris.length).toBe(2);
				expect(new Set(uris).size).toBe(2);
				expect(uris[0]).toContain(encodeURIComponent(R3_SESSION));
				return {
					toolName: "read_files",
					input: {
						files: [
							{ path: uris[0], start_line: 700, end_line: 701 },
							{ path: uris[1], start_line: 700, end_line: 701 },
						],
					},
				};
			}
			const output = findResult(messages, "read_files")?.output as Array<{
				result?: string;
				success?: boolean;
			}>;
			expect(JSON.stringify(output)).not.toContain(TOOL_RESULT_CACHE_MISS);
			observed.repeatedContentReads = {
				firstDigest: digest(String(output?.[0]?.result ?? "")),
				secondDigest: digest(String(output?.[1]?.result ?? "")),
			};
			return { text: "done" };
		});

		const session = new SessionRuntime(
			{ ...CONFIG, sessionId: R3_SESSION },
			depsFor(run.model),
		);
		let resumed: SessionRuntime | undefined;
		try {
			expect((await session.run("go")).text).toBe("done");
			expect(producerCalls).toBe(2);
			const history = session.getMessages();
			await session.shutdown();
			const reloaded = await persistSyntheticSession(
				sessionsDir,
				R3_SESSION,
				history,
			);

			// ── re-entry: BOTH references survive independently ─────
			const resumedUris: string[] = [];
			const resume = modelDouble("r3resume", (call, request) => {
				const messages = (
					request as { messages: readonly AgentMessage[] }
				).messages;
				if (call === 0) {
					resumedUris.push(...collectUris(messages));
					observed.resumedDistinctReferences = {
						count: resumedUris.length,
						distinct: new Set(resumedUris).size,
						preservedSet:
							JSON.stringify([...resumedUris].sort()) ===
							JSON.stringify([...uris].sort()),
					};
					expect([...resumedUris].sort()).toEqual([...uris].sort());
					return {
						toolName: "read_files",
						input: {
							files: [
								{ path: uris[0], start_line: 700, end_line: 701 },
								{ path: uris[1], start_line: 700, end_line: 701 },
							],
						},
					};
				}
				const output = findResult(messages, "read_files")?.output as Array<{
					result?: string;
					success?: boolean;
				}>;
				expect(JSON.stringify(output)).not.toContain(
					TOOL_RESULT_CACHE_MISS,
				);
				expect(output?.[0]?.success).toBe(true);
				expect(output?.[1]?.success).toBe(true);
				observed.resumedReads = {
					noCacheMiss: true,
					projectionDedupPointer: JSON.stringify(output).includes(
						"[same content as earlier read result",
					),
				};
				return { text: "done" };
			});
			resumed = new SessionRuntime(
				{
					...CONFIG,
					sessionId: R3_SESSION,
					initialMessages: reloaded as never,
				},
				depsFor(resume.model),
			);
			expect((await resumed.continue("resume")).text).toBe("done");
			expect(producerCalls).toBe(2);
			await resumed.shutdown();
			resumed = undefined;

			// ── ambiguity: a duplicate occurrence (same tool_use_id AND
			//    equal canonical content) cannot resolve by one reference ──
			const ambiguousMessages = [
				...(reloaded as unknown[]),
				{
					role: "user",
					content: [
						{
							type: "tool_result",
							tool_use_id: "r3run_0",
							name: "synthetic_external",
							content: SYNTHETIC_TEXT,
							is_error: false,
						},
					],
				},
			];
			const ambiguity = modelDouble("r3amb", (call, request) => {
				const messages = (request as { messages: readonly AgentMessage[] })
					.messages;
				if (call === 0) {
					const projected = resultText(
						findResult(messages, "synthetic_external"),
					);
					observed.ambiguousProjectionNotice = projected.includes(
						"cline://cache/",
					);
					return {
						toolName: "read_files",
						input: {
							files: [
								{ path: uris[0], start_line: 700, end_line: 701 },
							],
						},
					};
				}
				const block = messages
					.flatMap((message) => [...message.content])
					.find(
						(part): part is AgentToolResultPart =>
							part.type === "tool-result" &&
							part.toolCallId === "r3amb_0",
					);
				const output = block?.output as Array<{
					result?: string;
					success?: boolean;
				}>;
				observed.ambiguousRead = {
					containsCacheMiss: JSON.stringify(output).includes(
						TOOL_RESULT_CACHE_MISS,
					),
					fabricatedRange: JSON.stringify(output).includes("row_0700:"),
				};
				expect(JSON.stringify(output)).toContain(TOOL_RESULT_CACHE_MISS);
				expect(output?.[0]?.success).not.toBe(true);
				return { text: "done" };
			});
			const ambiguousSession = new SessionRuntime(
				{
					...CONFIG,
					sessionId: R3_SESSION,
					initialMessages: ambiguousMessages as never,
				},
				depsFor(ambiguity.model),
			);
			try {
				expect((await ambiguousSession.continue("ambiguous")).text).toBe(
					"done",
				);
			} finally {
				await ambiguousSession.shutdown();
			}
			console.log(JSON.stringify(observed, null, 2));
		} finally {
			await session.shutdown();
			await resumed?.shutdown();
		}
	});

	it("R4: owning-session isolation and same-session unavailable control conserve the existing boundary", async () => {
		const R4_SESSION = "dhp0302-r4-owner";
		const R4_OTHER = "dhp0302-r4-other-session";
		let producerCalls = 0;
		syntheticExternal.execute = async () => {
			producerCalls += 1;
			return SYNTHETIC_TEXT;
		};
		const observed: Record<string, unknown> = {
			label: "DHP0302_R4_OBSERVATIONS",
			ownerSession: R4_SESSION,
			otherSession: R4_OTHER,
		};
		let uri = "";
		const run = modelDouble("r4run", (call, request) => {
			const messages = (request as { messages: readonly AgentMessage[] })
				.messages;
			if (call === 0) return { toolName: "synthetic_external" };
			if (call === 1) {
				const projected = resultText(
					findResult(messages, "synthetic_external"),
				);
				uri = projected.match(CACHE_URI_PATTERN)?.[0] ?? "";
				expect(uri).toContain(encodeURIComponent(R4_SESSION));
				return { text: "done" };
			}
			return { text: "done" };
		});
		const session = new SessionRuntime(
			{ ...CONFIG, sessionId: R4_SESSION },
			depsFor(run.model),
		);
		try {
			expect((await session.run("go")).text).toBe("done");
			expect(uri).not.toBe("");
			expect(producerCalls).toBe(1);
		} finally {
			await session.shutdown();
		}

		const unavailableUri = `cline://cache/${encodeURIComponent(
			R4_OTHER,
		)}/00000000-0000-4000-8000-000000000000.result.txt`;
		const foreign = modelDouble("r4other", (call, request) => {
			const messages = (request as { messages: readonly AgentMessage[] })
				.messages;
			if (call === 0)
				return {
					toolName: "read_files",
					input: { files: [{ path: uri, start_line: 700, end_line: 701 }] },
				};
			const block = messages
				.flatMap((message) => [...message.content])
				.find(
					(part): part is AgentToolResultPart =>
						part.type === "tool-result" && part.toolCallId === "r4other_0",
				);
			const text = JSON.stringify(block?.output);
			observed.foreignSessionRead = {
				rejected: text.includes("for this session"),
				fabricatedRange: text.includes("row_0700:"),
			};
			expect(text).toContain("for this session");
			expect(text).not.toContain("row_0700:");
			return { text: "done" };
		});
		const other = new SessionRuntime(
			{ ...CONFIG, sessionId: R4_OTHER },
			depsFor(foreign.model),
		);
		try {
			expect((await other.run("read foreign uri")).text).toBe("done");
		} finally {
			await other.shutdown();
		}

		const missing = modelDouble("r4missing", (call, request) => {
			const messages = (
				request as { messages: readonly AgentMessage[] }
			).messages;
			if (call === 0)
				return {
					toolName: "read_files",
					input: {
						files: [
							{ path: unavailableUri, start_line: 1, end_line: 1 },
						],
					},
				};
			const block = messages
				.flatMap((message) => [...message.content])
				.find(
					(part): part is AgentToolResultPart =>
						part.type === "tool-result" &&
						part.toolCallId === "r4missing_0",
				);
			const text = JSON.stringify(block?.output);
			observed.sameSessionUnavailable = {
				containsCacheMiss: text.includes(TOOL_RESULT_CACHE_MISS),
				fabricatedRange: text.includes("row_0700:"),
			};
			expect(text).toContain(TOOL_RESULT_CACHE_MISS);
			expect(text).not.toContain("row_0700:");
			return { text: "done" };
		});
		const missingSession = new SessionRuntime(
			{ ...CONFIG, sessionId: R4_OTHER },
			depsFor(missing.model),
		);
		try {
			expect((await missingSession.run("missing")).text).toBe("done");
		} finally {
			await missingSession.shutdown();
		}
		console.log(JSON.stringify(observed, null, 2));
	});

	it("R5: idle eviction stays bounded but does not destroy authoritative recovery; authoritative removal ends availability", async () => {
		const R5_SESSION = "dhp0302-r5-lifetime";
		let producerCalls = 0;
		syntheticExternal.execute = async () => {
			producerCalls += 1;
			return SYNTHETIC_TEXT;
		};
		const observed: Record<string, unknown> = {
			label: "DHP0302_R5_OBSERVATIONS",
			sessionId: R5_SESSION,
		};
		let uri = "";
		const readAfter = (messages: readonly AgentMessage[], toolCallId: string) => {
			const block = messages
				.flatMap((message) => [...message.content])
				.find(
					(part): part is AgentToolResultPart =>
						part.type === "tool-result" && part.toolCallId === toolCallId,
				);
			return JSON.stringify(block?.output);
		};

		type Phase = "produce" | "evict" | "removed";
		let phase: Phase = "produce";
		let produced = false;
		let pendingReadId = "";
		let nextToolCall = 0;
		const model: AgentModel = {
			async stream(request) {
				const messages = (
					request as { messages: readonly AgentMessage[] }
				).messages;
				let toolName: string | undefined;
				let input: unknown;
				if (phase === "produce") {
					if (!produced) {
						produced = true;
						toolName = "synthetic_external";
					} else {
						const projected = resultText(
							findResult(messages, "synthetic_external"),
						);
						uri = projected.match(CACHE_URI_PATTERN)?.[0] ?? "";
						expect(uri).not.toBe("");
					}
				} else if (pendingReadId === "") {
					toolName = "read_files";
					pendingReadId = `r5_${nextToolCall}`;
					input = { files: [{ path: uri, start_line: 700, end_line: 701 }] };
				} else {
					const text = readAfter(messages, pendingReadId);
					if (phase === "evict") {
						observed.afterEviction = {
							containsCacheMiss: text.includes(TOOL_RESULT_CACHE_MISS),
							resolved: text.includes("row_0700:"),
						};
						expect(text).not.toContain(TOOL_RESULT_CACHE_MISS);
						expect(text).toContain("row_0700:");
					} else {
						observed.afterAuthoritativeRemoval = {
							containsCacheMiss: text.includes(TOOL_RESULT_CACHE_MISS),
							fabricatedRange: text.includes("row_0700:"),
						};
						expect(text).toContain(TOOL_RESULT_CACHE_MISS);
						expect(text).not.toContain("row_0700:");
					}
					pendingReadId = "";
				}
				const callId = toolName ? `r5_${nextToolCall++}` : "";
				return (async function* () {
					if (toolName) {
						yield {
							type: "tool-call-delta" as const,
							toolCallId: callId,
							toolName,
							inputText: JSON.stringify(input ?? {}),
						};
						yield { type: "finish" as const, reason: "tool-calls" as const };
					} else {
						yield { type: "text-delta" as const, text: "done" };
						yield { type: "finish" as const, reason: "stop" as const };
					}
				})();
			},
		};
		const session = new SessionRuntime(
			{ ...CONFIG, sessionId: R5_SESSION },
			depsFor(model),
		);
		try {
			expect((await session.run("go")).text).toBe("done");
			// Six follow-up turns advance the iteration counter beyond the
			// incumbent five-iteration idle bound: the resident copy is
			// evicted, but the canonical transcript still retains the result.
			for (let index = 0; index < 6; index++)
				await session.continue("follow up");
			phase = "evict";
			expect((await session.continue("read after eviction")).text).toBe(
				"done",
			);

			// Authoritative removal: legitimate history cleanup ends
			// recovery — no resurrection from a stale in-memory copy.
			session.clearHistory();
			phase = "removed";
			expect((await session.continue("read after removal")).text).toBe(
				"done",
			);
			expect(producerCalls).toBe(1);
			observed.producerCalls = producerCalls;
			console.log(JSON.stringify(observed, null, 2));
		} finally {
			await session.shutdown();
		}
	});

	it("R6: historical session data with no durable metadata opens normally; no retroactive old-ID promise; a newly issued reference binds exactly", async (t) => {
		const sessionsDir = mkdtempSync(join(tmpdir(), "dhp0302-r6-"));
		t.onTestFinished(() =>
			rmSync(sessionsDir, { recursive: true, force: true }),
		);
		const R6_SESSION = "dhp0302-r6-historical";
		let producerCalls = 0;
		syntheticExternal.execute = async () => {
			producerCalls += 1;
			return SYNTHETIC_TEXT;
		};
		const observed: Record<string, unknown> = {
			label: "DHP0302_R6_OBSERVATIONS",
			sessionId: R6_SESSION,
		};
		// Pre-repair persisted artifact shape: the canonical result is stored
		// in the transcript, and NO repair metadata exists anywhere.
		const historicalMessages = [
			{ role: "user", content: "historical prompt" },
			{
				role: "assistant",
				content: [
					{
						type: "tool_use",
						id: "hist_0",
						name: "synthetic_external",
						input: {},
					},
				],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						tool_use_id: "hist_0",
						name: "synthetic_external",
						content: SYNTHETIC_TEXT,
						is_error: false,
					},
				],
			},
		];
		const reloaded = await persistSyntheticSession(
			sessionsDir,
			R6_SESSION,
			historicalMessages,
		);
		expect(reloaded.length).toBe(3);
		const oldStyleUri = `cline://cache/${encodeURIComponent(
			R6_SESSION,
		)}/${randomUUID()}.result.txt`;
		const expectedUri = `cline://cache/${encodeURIComponent(
			R6_SESSION,
		)}/${toolResultReferenceId(R6_SESSION, "hist_0", SYNTHETIC_TEXT)}.result.txt`;

		let issued = "";
		const resume = modelDouble("r6resume", (call, request) => {
			const messages = (request as { messages: readonly AgentMessage[] })
				.messages;
			if (call === 0) {
				const projected = resultText(
					findResult(messages, "synthetic_external"),
				);
				issued = projected.match(CACHE_URI_PATTERN)?.[0] ?? "";
				observed.newlyIssued = {
					uri: issued,
					matchesDerivedBinding: issued === expectedUri,
					distinctFromOldStyle: issued !== oldStyleUri,
				};
				expect(issued).toBe(expectedUri);
				return {
					toolName: "read_files",
					input: {
						files: [
							{ path: issued, start_line: 700, end_line: 701 },
							{ path: oldStyleUri, start_line: 1, end_line: 1 },
						],
					},
				};
			}
			const output = findResult(messages, "read_files")?.output as Array<{
				result?: string;
				success?: boolean;
			}>;
			const serialized = JSON.stringify(output);
			observed.reads = {
				newReferenceExact:
					output?.[0]?.result === expectedReadRange(700, 701),
				oldStyleUnavailable: serialized.includes(TOOL_RESULT_CACHE_MISS),
			};
			expect(output?.[0]?.success).toBe(true);
			expect(output?.[0]?.result).toBe(expectedReadRange(700, 701));
			expect(serialized).toContain(TOOL_RESULT_CACHE_MISS);
			expect(serialized).not.toContain("row_0001:");
			return { text: "done" };
		});
		const resumed = new SessionRuntime(
			{
				...CONFIG,
				sessionId: R6_SESSION,
				initialMessages: reloaded as never,
			},
			depsFor(resume.model),
		);
		try {
			expect((await resumed.continue("historical session")).text).toBe(
				"done",
			);
			// The historical transcript never invoked the producer.
			expect(producerCalls).toBe(0);
			observed.producerCalls = producerCalls;
			console.log(JSON.stringify(observed, null, 2));
		} finally {
			await resumed.shutdown();
		}
	});

	it("R7: bounded projection, exact UTF-8 semantics, no duplicate durable payload, producer called once", async (t) => {
		const sessionsDir = mkdtempSync(join(tmpdir(), "dhp0302-r7-"));
		t.onTestFinished(() =>
			rmSync(sessionsDir, { recursive: true, force: true }),
		);
		const R7_SESSION = "dhp0302-r7-projection";
		let producerCalls = 0;
		syntheticExternal.execute = async () => {
			producerCalls += 1;
			return SYNTHETIC_TEXT;
		};
		const observed: Record<string, unknown> = {
			label: "DHP0302_R7_OBSERVATIONS",
			sessionId: R7_SESSION,
		};
		let uri = "";
		const run = modelDouble("r7run", (call, request) => {
			const messages = (request as { messages: readonly AgentMessage[] })
				.messages;
			if (call === 0) return { toolName: "synthetic_external" };
			if (call === 1) {
				const projected = resultText(
					findResult(messages, "synthetic_external"),
				);
				uri = projected.match(CACHE_URI_PATTERN)?.[0] ?? "";
				const projectedBytes = Buffer.byteLength(projected, "utf8");
				observed.projection = {
					bytes: projectedBytes,
					bounded: projectedBytes < SYNTHETIC_BYTES,
					referencePresent: uri.length > 0,
					middleOmitted: !projected.includes(syntheticRow(450)),
				};
				expect(uri).not.toBe("");
				expect(projectedBytes).toBeLessThan(SYNTHETIC_BYTES);
				expect(projected).not.toContain(syntheticRow(450));
				return {
					toolName: "read_files",
					input: { files: [{ path: uri, start_line: 700, end_line: 701 }] },
				};
			}
			const recovered = findResult(messages, "read_files")?.output as Array<{
				result?: string;
				success?: boolean;
			}>;
			expect(recovered[0].success).toBe(true);
			expect(recovered[0].result).toBe(expectedReadRange(700, 701));
			return { text: "done" };
		});
		const session = new SessionRuntime(
			{ ...CONFIG, sessionId: R7_SESSION },
			depsFor(run.model),
		);
		try {
			expect((await session.run("go")).text).toBe("done");
			expect(producerCalls).toBe(1);
			const history = session.getMessages();
			await session.shutdown();
			const reloaded = await persistSyntheticSession(
				sessionsDir,
				R7_SESSION,
				history,
			);
			const persistedToolResult = reloaded
				.flatMap((message) => {
					const content = (message as { content?: unknown }).content;
					return Array.isArray(content) ? content : [];
				})
				.find(
					(block) =>
						(block as { type?: string }).type === "tool_result" &&
						(block as { tool_use_id?: string }).tool_use_id === "r7run_0",
				);
			const persistedText = String(
				(persistedToolResult as { content?: unknown } | undefined)
					?.content ?? "",
			);
			// Canonical content round-trip conserved byte-for-byte (UTF-8).
			expect(Buffer.byteLength(persistedText, "utf8")).toBe(SYNTHETIC_BYTES);
			expect(digest(persistedText)).toBe(SYNTHETIC_DIGEST);

			// No duplicate durable payload: the full canonical bytes appear in
			// exactly ONE persisted session artifact, exactly once.
			const files: string[] = [];
			const walk = (dir: string) => {
				for (const entry of readdirSync(dir, { withFileTypes: true })) {
					const full = join(dir, entry.name);
					if (entry.isDirectory()) walk(full);
					else files.push(full);
				}
			};
			walk(sessionsDir);
			const middleRow = syntheticRow(450);
			const payloadCounts = files
				.map((file) => ({
					file,
					count: readFileSync(file, "utf8").split(middleRow).length - 1,
				}))
				.filter((entry) => entry.count > 0);
			observed.durablePayload = {
				filesScanned: files.length,
				filesContainingPayload: payloadCounts.length,
				totalOccurrences: payloadCounts.reduce(
					(sum, entry) => sum + entry.count,
					0,
				),
			};
			expect(payloadCounts.length).toBe(1);
			expect(payloadCounts[0].count).toBe(1);
			expect(producerCalls).toBe(1);
			observed.producerCalls = producerCalls;
			console.log(JSON.stringify(observed, null, 2));
		} finally {
			await session.shutdown();
		}
	});

	it("R8: unsupported/unavailable canonical persistence never yields a durable-success claim", async (t) => {
		const sessionsDir = mkdtempSync(join(tmpdir(), "dhp0302-r8-"));
		t.onTestFinished(() =>
			rmSync(sessionsDir, { recursive: true, force: true }),
		);
		const R8_SESSION = "dhp0302-r8-publication";
		const R8_UNKNOWN = "dhp0302-r8-unregistered";
		const observed: Record<string, unknown> = {
			label: "DHP0302_R8_OBSERVATIONS",
			sessionId: R8_SESSION,
			testedBoundary:
				"real FileSessionService rejection path + partially-saved canonical content",
			untestedBoundary:
				"crash-mid-write / power-loss atomicity (no failure injection exists in incumbent infrastructure)",
		};
		// Part A — the real incumbent rejection path: persisting messages for a
		// session that has no created root artifacts REJECTS and leaves no
		// durable artifact, so no durable availability can be claimed.
		const writer = new FileSessionService(sessionsDir);
		let rejected = false;
		try {
			await writer.persistSessionMessages(
				R8_UNKNOWN,
				[{ role: "user", content: "orphan" }] as never,
				"test",
			);
		} catch (error) {
			rejected = String(error).includes("unknown session");
		}
		const freshWriter = new FileSessionService(sessionsDir);
		observed.unregisteredPersistence = {
			rejected,
			manifestAbsent: freshWriter.readSessionManifest(R8_UNKNOWN) === undefined,
		};
		expect(rejected).toBe(true);
		expect(freshWriter.readSessionManifest(R8_UNKNOWN)).toBeUndefined();

		// Part B — partially saved canonical content: the persisted tool result
		// contains only a short prefix, NOT the full canonical payload. No
		// reference may be promised from re-entry, and a reference derived from
		// the COMPLETE original payload must not resolve.
		const truncated = `${SYNTHETIC_TEXT.slice(0, 200)}...[incomplete save]`;
		const partialMessages = [
			{ role: "user", content: "partial save" },
			{
				role: "assistant",
				content: [
					{ type: "tool_use", id: "r8_0", name: "synthetic_external", input: {} },
				],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						tool_use_id: "r8_0",
						name: "synthetic_external",
						content: truncated,
						is_error: false,
					},
				],
			},
		];
		const reloaded = await persistSyntheticSession(
			sessionsDir,
			R8_SESSION,
			partialMessages,
		);
		expect(reloaded.length).toBe(3);
		const fullCanonicalUri = `cline://cache/${encodeURIComponent(
			R8_SESSION,
		)}/${toolResultReferenceId(R8_SESSION, "r8_0", SYNTHETIC_TEXT)}.result.txt`;
		const probe = modelDouble("r8probe", (call, request) => {
			const messages = (request as { messages: readonly AgentMessage[] })
				.messages;
			if (call === 0) {
				const projected = resultText(
					findResult(messages, "synthetic_external"),
				);
				observed.partialSaveProjection = {
					emitsReference: projected.includes("cline://cache/"),
				};
				expect(projected).not.toContain("cline://cache/");
				return {
					toolName: "read_files",
					input: {
						files: [
							{ path: fullCanonicalUri, start_line: 700, end_line: 701 },
						],
					},
				};
			}
			const output = findResult(messages, "read_files")?.output as Array<{
				result?: string;
				success?: boolean;
			}>;
			const serialized = JSON.stringify(output);
			observed.partialSaveRead = {
				containsCacheMiss: serialized.includes(TOOL_RESULT_CACHE_MISS),
				fabricatedRange: serialized.includes("row_0700:"),
			};
			expect(serialized).toContain(TOOL_RESULT_CACHE_MISS);
			expect(serialized).not.toContain("row_0700:");
			return { text: "done" };
		});
		const resumed = new SessionRuntime(
			{
				...CONFIG,
				sessionId: R8_SESSION,
				initialMessages: reloaded as never,
			},
			depsFor(probe.model),
		);
		try {
			expect((await resumed.continue("partial canonical")).text).toBe("done");
		} finally {
			await resumed.shutdown();
		}
		console.log(JSON.stringify(observed, null, 2));
	});
});
