/**
 * ACT-CLINEMM-DHP-03-05-SESSION-ARTIFACT-VERSIONING-AND-MIGRATION-CONSERVATION-01
 *
 * W3 — REAL-SEAM WITNESSES R1–R6 for the selected canonical session-artifact
 * family `<sessionId>.messages.json`.
 *
 * Seams exercised (REAL PRODUCTION CODE, disposable isolated directories only):
 *   - WRITER: `buildMessagesFilePayload` / `writeEmptyMessagesFile`
 *     (sdk/packages/core/src/services/session-data.ts)
 *   - READER / CODEC BOUNDARY: `decodePersistedMessagesFile` and
 *     `readPersistedMessagesFile`
 *     (sdk/packages/core/src/runtime/host/runtime-host-support.ts)
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (deterministic inert
 * fixtures; no real user session directory, no provider/model call, no tool
 * execution, no automatic resumption, no DSH execution).
 *
 * Historical migration chain: NOT_APPLICABLE within bounded evidence. The
 * incumbent writer has always emitted `version: 1`; the only earlier supported
 * shape is the pre-versioned bare JSON array, which the reader still
 * interprets WITHOUT a format advance. Therefore there is no admitted
 * version transition to migrate and `readPersistedMessagesFile` preserves
 * committed bytes unchanged.
 */
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MessageWithMetadata } from "@cline/llms";
import {
	buildMessagesFilePayload,
	writeEmptyMessagesFile,
} from "../../services/session-data";
import { describe, expect, it } from "vitest";
import {
	decodePersistedMessagesFile,
	readPersistedMessagesFile,
} from "./runtime-host-support";

const dirs: string[] = [];

async function isolatedDir(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "dhp0305-witness-"));
	dirs.push(dir);
	return dir;
}

async function cleanup(): Promise<void> {
	await Promise.allSettled(
		dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
	);
}

function digest(bytes: Buffer | string): string {
	return createHash("sha256").update(bytes).digest("hex");
}

const CONTEXT = {
	agent: "lead" as const,
	sessionId: "dhp0305-session",
	origin: { source: "core", mode: "user", sessionId: "dhp0305-session" },
};

const MESSAGES: MessageWithMetadata[] = [
	{
		id: "msg_user_1",
		role: "user",
		content: [{ type: "text", text: "inspect the README" }],
	},
	{
		id: "msg_assistant_1",
		role: "assistant",
		ts: 1745343730123,
		modelInfo: { id: "claude-sonnet-4-6", provider: "anthropic" },
		content: [
			{ type: "tool_use", id: "tool-call-1", name: "read_files", input: {} },
		],
	},
	{
		id: "msg_user_2",
		role: "user",
		content: [
			{
				type: "tool_result",
				tool_use_id: "tool-call-1",
				content: "ok",
			},
		],
	},
] as MessageWithMetadata[];

describe("ACT-CLINEMM-DHP-03-05 version boundary witness", () => {
	it("R1 current artifact written by the incumbent writer opens through the real reader; read-only open preserves bytes", async () => {
		const dir = await isolatedDir();
		const path = join(dir, "s1.messages.json");
		const payload = buildMessagesFilePayload({
			updatedAt: "2026-07-31T00:00:00.000Z",
			context: CONTEXT,
			messages: MESSAGES,
			systemPrompt: "you are a helpful agent",
		});
		await writeFile(path, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

		const committedBefore = await readFile(path);
		const decoded = decodePersistedMessagesFile(committedBefore.toString("utf8"));
		expect(decoded.status).toBe("supported");
		if (decoded.status !== "supported") return;
		expect(decoded.representation).toBe("current-v1");

		const read = await readPersistedMessagesFile(path);
		expect(read.map((m) => m.id)).toEqual([
			"msg_user_1",
			"msg_assistant_1",
			"msg_user_2",
		]);
		expect(read.map((m) => m.role)).toEqual(["user", "assistant", "user"]);

		const committedAfter = await readFile(path);
		expect(digest(committedAfter)).toBe(digest(committedBefore));
		await cleanup();
	});

	it("R1 empty artifact written by writeEmptyMessagesFile is a supported current v1 artifact", async () => {
		const dir = await isolatedDir();
		const path = join(dir, "s2.messages.json");
		writeEmptyMessagesFile(path, "2026-07-31T00:00:00.000Z", CONTEXT);

		const decoded = decodePersistedMessagesFile(await readFile(path, "utf8"));
		expect(decoded.status).toBe("supported");
		if (decoded.status !== "supported") return;
		expect(decoded.representation).toBe("current-v1");
		expect(await readPersistedMessagesFile(path)).toEqual([]);
		await cleanup();
	});

	it("R2 legacy bare-array shape is supported WITHOUT a format advance (no migration)", async () => {
		const dir = await isolatedDir();
		const path = join(dir, "legacy.messages.json");
		const legacy = JSON.stringify([{ role: "user", content: "hi" }]);
		await writeFile(path, legacy, "utf8");

		const decoded = decodePersistedMessagesFile(legacy);
		expect(decoded.status).toBe("supported");
		if (decoded.status !== "supported") return;
		expect(decoded.representation).toBe("legacy-bare-array");

		const before = await readFile(path);
		const read = await readPersistedMessagesFile(path);
		expect(read).toEqual([{ role: "user", content: "hi" }]);
		const after = await readFile(path);
		expect(digest(after)).toBe(digest(before));
		// No version was fabricated or persisted by interpretation.
		expect(JSON.parse(after.toString("utf8"))).toEqual([
			{ role: "user", content: "hi" },
		]);
		await cleanup();
	});
	it("R3 unknown/newer version and malformed input are refused (distinguishable from current); modern current is the positive control", async () => {
		const dir = await isolatedDir();
		const current = buildMessagesFilePayload({
			updatedAt: "2026-07-31T00:00:00.000Z",
			context: CONTEXT,
			messages: MESSAGES,
		});

		const future = { ...current, version: 2 };
		const futureReshaped = {
			version: 2,
			sessionId: "s",
			timeline: [{ id: "new", role: "user", content: [] }],
			messages: [{ id: "legacy", role: "assistant", content: [] }],
		};
		const unknownStringVersion = { ...current, version: "1" };
		const unversionedObject = { ...current } as Record<string, unknown>;
		delete unversionedObject.version;

		const rows: Array<[string, unknown]> = [
			["future", future],
			["futureReshaped", futureReshaped],
			["unknownStringVersion", unknownStringVersion],
			["unversionedObject", unversionedObject],
		];

		for (const [name, value] of rows) {
			const path = join(dir, `${name}.messages.json`);
			const text = JSON.stringify(value);
			await writeFile(path, text, "utf8");
			const before = await readFile(path);

			const decoded = decodePersistedMessagesFile(text);
			expect(decoded.status, `case ${name}`).toBe("refused");
			if (decoded.status === "refused") {
				expect(decoded.reason, `case ${name}`).not.toBe("malformed");
			}
			// Refusal is observable as an empty read, never as the current projection.
			expect(await readPersistedMessagesFile(path), `case ${name}`).toEqual([]);
			// The refused artifact is preserved byte-for-byte (no destructive publication).
			expect(digest(await readFile(path)), `case ${name}`).toBe(digest(before));
		}

		const malformedPath = join(dir, "malformed.messages.json");
		await writeFile(malformedPath, "{not json", "utf8");
		const malformedDecoded = decodePersistedMessagesFile("{not json");
		expect(malformedDecoded).toEqual({ status: "refused", reason: "malformed" });
		expect(await readPersistedMessagesFile(malformedPath)).toEqual([]);

		// Positive control: the modern current representation still opens.
		const currentPath = join(dir, "current.messages.json");
		await writeFile(currentPath, `${JSON.stringify(current, null, 2)}\n`);
		expect(
			decodePersistedMessagesFile(await readFile(currentPath, "utf8")).status,
		).toBe("supported");
		expect((await readPersistedMessagesFile(currentPath)).length).toBe(
			MESSAGES.length,
		);
		await cleanup();
	});

	it("R4 identity, ordering and content are conserved exactly across the read boundary", async () => {
		const dir = await isolatedDir();
		const path = join(dir, "identity.messages.json");
		const payload = buildMessagesFilePayload({
			updatedAt: "2026-07-31T00:00:00.000Z",
			context: CONTEXT,
			messages: MESSAGES,
		});
		await writeFile(path, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

		const read = await readPersistedMessagesFile(path);
		expect(read.length).toBe(3);
		expect(read.map((m) => m.id)).toEqual([
			"msg_user_1",
			"msg_assistant_1",
			"msg_user_2",
		]);
		const toolUse = (read[1].content as Array<{ type: string; id?: string }>).find(
			(block) => block.type === "tool_use",
		);
		expect(toolUse?.id).toBe("tool-call-1");
		const toolResult = (
			read[2].content as Array<{ type: string; tool_use_id?: string }>
		).find((block) => block.type === "tool_result");
		expect(toolResult?.tool_use_id).toBe("tool-call-1");
		await cleanup();
	});

	it("R5 read-only interpretation never rewrites the artifact; repetition is idempotent (R6)", async () => {
		const dir = await isolatedDir();
		const path = join(dir, "idempotent.messages.json");
		const payload = buildMessagesFilePayload({
			updatedAt: "2026-07-31T00:00:00.000Z",
			context: CONTEXT,
			messages: MESSAGES,
		});
		await writeFile(path, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
		const before = await readFile(path);

		const first = await readPersistedMessagesFile(path);
		const second = await readPersistedMessagesFile(path);
		const third = await readPersistedMessagesFile(path);

		expect(second).toEqual(first);
		expect(third).toEqual(first);
		const after = await readFile(path);
		expect(digest(after)).toBe(digest(before));
		// The current format is never spuriously bumped by reading.
		const parsedAfter = JSON.parse(after.toString("utf8")) as { version: number };
		expect(parsedAfter.version).toBe(1);
		await cleanup();
	});

	it("R5 refused artifact stays byte-identical across repeated reads (no rewrite, no fabricated success)", async () => {
		const dir = await isolatedDir();
		const path = join(dir, "refused.messages.json");
		const text = JSON.stringify({
			version: 3,
			sessionId: "s",
			messages: [{ id: "m1", role: "user", content: [] }],
		});
		await writeFile(path, text, "utf8");
		const before = await readFile(path);

		expect(await readPersistedMessagesFile(path)).toEqual([]);
		expect(await readPersistedMessagesFile(path)).toEqual([]);
		expect(digest(await readFile(path))).toBe(digest(before));
		expect(await readFile(path, "utf8")).toBe(text);
		await cleanup();
	});
});
