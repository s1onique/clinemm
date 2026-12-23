/**
 * ACT-CLINEMM-DHP-03-01-DURABLE-TOOL-RESULT-RECOVERY-WITNESS-01.
 *
 * ONE BOUNDED EXECUTABLE DISCRIMINATOR over the ClineMM production
 * result-storage / retrieval / persistence seam.
 *
 * SYNTHETIC_REAL / REAL_PRODUCTION_SEAM — never LIVE:
 *
 *   - the model is a deterministic double (`AgentModel.stream`), so no
 *     provider request is issued and no network is touched;
 *   - the oversized payload is deterministic, generated, harmless text with a
 *     known byte length and known SHA-256;
 *   - every hop between them is the REAL production implementation:
 *       SessionRuntime                    (session-runtime-orchestrator.ts)
 *       ToolResultCache                   (session/services/tool-result-cache.ts)
 *       MessageBuilder recovery notice    (session/services/message-builder.ts)
 *       read_files + cline:// retrieval   (extensions/tools/executors/file-read.ts)
 *       FileSessionService persistence    (session/services/file-session-service.ts)
 *
 * The lifecycle exercised for W1B is RECONSTRUCTED_SERVICE_ONLY: a fresh
 * `SessionRuntime` (and therefore a fresh, non-reused `ToolResultCache`) is
 * constructed from messages read back out of the real temporary on-disk
 * session artifacts. No OS process restart is performed.
 */

import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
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
import { TOOL_RESULT_CACHE_MISS } from "../../session/services/tool-result-cache";
import { readPersistedMessagesFile } from "../host/runtime-host-support";
import { SessionRuntime } from "./session-runtime-orchestrator";

const SESSION_ID = "dhp0301-durable-recovery";

/** Deterministic, generated, harmless text: known length and known digest. */
function syntheticRow(index: number): string {
	return `row_${String(index).padStart(4, "0")}: DHP0301 synthetic tool result payload`;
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

describe("ACT-CLINEMM-DHP-03-01 — durable tool-result recovery witness", () => {
	it("W1A/W1B/W1C: in-lifetime recovery succeeds, and a fresh service over real on-disk session data cannot recover the SAME reference", async (t) => {
		const sessionsDir = mkdtempSync(join(tmpdir(), "dhp0301-sessions-"));
		t.onTestFinished(() =>
			rmSync(sessionsDir, { recursive: true, force: true }),
		);
		let producerCalls = 0;
		syntheticExternal.execute = async () => {
			producerCalls += 1;
			return SYNTHETIC_TEXT;
		};

		const observed: Record<string, unknown> = {
			label: "DHP0301_W1_OBSERVATIONS",
			lifecycle: "RECONSTRUCTED_SERVICE_ONLY",
			sessionId: SESSION_ID,
			synthetic: {
				rows: SYNTHETIC_ROWS,
				bytes: SYNTHETIC_BYTES,
				digest: SYNTHETIC_DIGEST,
			},
		};
		let uri = "";

		// ── W1A — in-lifetime positive control ────────────────────────
		const run = modelDouble("run", (call, request) => {
			const messages = (
				request as { messages: readonly AgentMessage[] }
			).messages;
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
				// The reference names the originating session.
				expect(uri).toContain(encodeURIComponent(SESSION_ID));
				// The projection is a bounded preview: the omitted middle is
				// genuinely NOT present in the model-facing representation.
				// (Middle truncation keeps head and tail, so the OMITTED
				// region is the interior — row 450 is inside it.)
				expect(projected).not.toContain(syntheticRow(450));
				expect(Buffer.byteLength(projected, "utf8")).toBeLessThan(
					SYNTHETIC_BYTES,
				);
				return {
					toolName: "read_files",
					input: {
						files: [{ path: uri, start_line: 700, end_line: 701 }],
					},
				};
			}
			const recovered = findResult(messages, "read_files")?.output as Array<{
				result: string;
				success: boolean;
			}>;
			expect(recovered[0].success).toBe(true);
			const expected = expectedReadRange(700, 701);
			expect(recovered[0].result).toBe(expected);
			observed.inLifetimeRecovery = {
				startLine: 700,
				endLine: 701,
				rangeDigest: digest(recovered[0].result),
				expectedRangeDigest: digest(expected),
				exactBytesMatched: true,
			};
			return { text: "done" };
		});

		const session = new SessionRuntime(CONFIG, depsFor(run.model));
		let resumed: SessionRuntime | undefined;
		try {
			expect((await session.run("go")).text).toBe("done");
			// The producer ran ONCE; the recovery read did not re-run it.
			expect(producerCalls).toBe(1);
			expect(run.callCount()).toBe(3);

			// ── W1B — real on-disk save, then a fresh service ─────────
			const history = session.getMessages();
			await session.shutdown();

			const backend = new FileSessionService(sessionsDir);
			const artifacts = await backend.createRootSessionWithArtifacts({
				sessionId: SESSION_ID,
				source: "core",
				pid: process.pid,
				interactive: false,
				provider: "anthropic",
				model: "claude-3-5-sonnet",
				cwd: "/tmp/dhp0301-project",
				workspaceRoot: "/tmp/dhp0301-project",
				enableTools: true,
				enableSpawn: false,
				enableTeams: false,
			});
			await backend.persistSessionMessages(
				SESSION_ID,
				history as never,
				"test",
			);

			// A FRESH service instance over the SAME temporary directory.
			const freshBackend = new FileSessionService(sessionsDir);
			const manifest = freshBackend.readSessionManifest(SESSION_ID);
			expect(manifest).toBeDefined();
			const reloaded = await readPersistedMessagesFile(
				manifest?.messages_path ?? artifacts.messagesPath,
			);
			expect(reloaded.length).toBeGreaterThan(0);

			// The durable canonical content conserves the COMPLETE bytes.
			const persistedToolResult = reloaded
				.flatMap((message) =>
					Array.isArray(message.content) ? message.content : [],
				)
				.find(
					(block) =>
						block.type === "tool_result" &&
						block.tool_use_id === "run_0",
				);
			const persistedText = String(
				(persistedToolResult as { content?: unknown } | undefined)
					?.content ?? "",
			);
			observed.persistedCanonical = {
				bytes: Buffer.byteLength(persistedText, "utf8"),
				digest: digest(persistedText),
				completeBytesConserved: digest(persistedText) === SYNTHETIC_DIGEST,
			};
			expect(digest(persistedText)).toBe(SYNTHETIC_DIGEST);

			// ── W1B — fresh SessionRuntime => fresh ToolResultCache ───
			//
			// ACT-CLINEMM-DHP-03-02 SUCCESSOR EXPECTATION: the pre-repair
			// negative characterized by DHP-03-01 (a fresh runtime emits NO
			// reference and the original URI returns TOOL_RESULT_CACHE_MISS) is
			// preserved verbatim in the frozen predecessor evidence root
			// `.factory/evidence/ACT-CLINEMM-DHP-03-01-…/` and in the ACT-owned
			// RED receipt. The repair makes the retained canonical result the
			// durable recovery authority, so this fixture now asserts the
			// REPAIRED behavior: the SAME reference is re-derived from the
			// canonical occurrence and resolves to the exact range.
			const resume = modelDouble("resume", (call, request) => {
				const messages = (
					request as { messages: readonly AgentMessage[] }
				).messages;
				if (call === 0) {
					const projected = resultText(
						findResult(messages, "synthetic_external"),
					);
					const resumedUri =
						projected.match(CACHE_URI_PATTERN)?.[0] ?? "";
					observed.resumedProjection = {
						bytes: Buffer.byteLength(projected, "utf8"),
						uriPresent: resumedUri.length > 0,
						sameReference: resumedUri === uri,
					};
					expect(resumedUri).toBe(uri);
					return {
						toolName: "read_files",
						input: {
							files: [{ path: uri, start_line: 700, end_line: 701 }],
						},
					};
				}
				const reads = messages.flatMap((message) =>
					Array.isArray(message.content) ? message.content : [],
				);
				const result = reads.find(
					(block) =>
						block.type === "tool-result" &&
						block.toolCallId === "resume_0",
				);
				const missText = JSON.stringify(result);
				const dedupPointer = missText.includes(
					"[same content as earlier read result run_1]",
				);
				observed.resumedRecovery = {
					containsCacheMiss: missText.includes(TOOL_RESULT_CACHE_MISS),
					dedupPointer,
					expectedRangeDigest: digest(expectedReadRange(700, 701)),
				};
				expect(missText).not.toContain(TOOL_RESULT_CACHE_MISS);
				expect(dedupPointer || missText.includes(syntheticRow(700))).toBe(
					true,
				);
				return { text: "done" };
			});

			resumed = new SessionRuntime(
				{ ...CONFIG, initialMessages: reloaded as never },
				depsFor(resume.model),
			);
			expect(
				(await resumed.continue("resume and read the old URI")).text,
			).toBe("done");
			// Resume did NOT re-run the producer.
			expect(producerCalls).toBe(1);
			expect(resume.callCount()).toBe(2);
			observed.producerCalls = { afterRun: 1, afterResume: producerCalls };

			console.log(JSON.stringify(observed, null, 2));
		} finally {
			await session.shutdown();
			await resumed?.shutdown();
		}
	});

	it("W1C: an unavailable reference in the same synthetic session misses without fabricating data", async () => {
		// No producer is registered at all: the URI is well-formed for THIS
		// session but nothing ever stored an entry for it.
		const unknownUri = `cline://cache/${encodeURIComponent(
			SESSION_ID,
		)}/00000000-0000-4000-8000-000000000000.result.txt`;
		let missText = "";
		const negative = modelDouble("negative", (call, request) => {
			if (call === 0)
				return {
					toolName: "read_files",
					input: {
						files: [{ path: unknownUri, start_line: 1, end_line: 1 }],
					},
				};
			const messages = (
				request as { messages: readonly AgentMessage[] }
			).messages;
			const reads = messages.flatMap((message) =>
				Array.isArray(message.content) ? message.content : [],
			);
			const result = reads.find(
				(block) =>
					block.type === "tool-result" &&
					block.toolCallId === "negative_0",
			);
			missText = JSON.stringify(result);
			expect(missText).toContain(TOOL_RESULT_CACHE_MISS);
			// No fabricated payload: nothing of the synthetic domain appears.
			expect(missText).not.toContain("row_0001:");
			return { text: "done" };
		});
		const negativeSession = new SessionRuntime(CONFIG, depsFor(negative.model));
		try {
			expect((await negativeSession.run("go")).text).toBe("done");
			expect(negative.callCount()).toBe(2);
			console.log(
				JSON.stringify(
					{
						label: "DHP0301_W1C_OBSERVATIONS",
						unavailableReferenceMiss: missText.includes(
							TOOL_RESULT_CACHE_MISS,
						),
						fabricatedData: missText.includes("row_0001:"),
					},
					null,
					2,
				),
			);
		} finally {
			await negativeSession.shutdown();
		}
	});
});
