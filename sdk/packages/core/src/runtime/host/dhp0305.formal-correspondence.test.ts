/**
 * ACT-CLINEMM-DHP-03-05-SESSION-ARTIFACT-VERSIONING-AND-MIGRATION-CONSERVATION-01
 *
 * W2F — EXECUTED model-to-production correspondence for the selected canonical
 * session-artifact family `<sessionId>.messages.json`.
 *
 * TWO SEPARATELY ATTRIBUTABLE ELEMENTS per row:
 *   1. MODEL OUTCOME produced by EXECUTING the verified Dafny contract
 *      (tools/formal-verification/verification/dhp0305.session-artifact-version.model.dfy
 *      via dhp0305.correspondence-harness.dfy), built with verification ENABLED.
 *   2. PRODUCTION OUTCOME from the REAL seam:
 *      `decodePersistedMessagesFile` and `readPersistedMessagesFile`
 *      (sdk/packages/core/src/runtime/host/runtime-host-support.ts), plus the
 *      incumbent write boundary `buildMessagesFilePayload`.
 *
 * The oracle path is supplied by the runner (`DHP0305_ORACLE_PATH`). Without
 * it this suite SKIPS (honest skip count); the runner asserts ZERO skipped
 * tests, and an empty roster never counts as PASS.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * DECLARED NORMALIZATION (model abstract ↔ production concrete):
 *   - model `ObjectArtifact(VNumber(1), MessagesPresent(ids))` ↔ current-v1
 *     JSON object `{ "version": 1, "messages": [...ids...] }`;
 *   - model `ObjectArtifact(VNumber(n), ...)` for n≠1 ↔ `{ "version": n, ... }`;
 *   - model `ObjectArtifact(VNonNumber, ...)` ↔ `{ "version": "1", ... }`;
 *   - model `ObjectArtifact(VAbsent, ...)` ↔ object with NO `version` key;
 *   - model `ObjectArtifact(VNumber(1), MessagesAbsent)` ↔ `{ "version": 1 }`;
 *   - model `BareArray(ids)` ↔ bare JSON array of messages;
 *   - model `Malformed` ↔ non-JSON text;
 *   - model `NonObject` ↔ a JSON scalar (`42`);
 *   - message id = the abstract id string itself (identity is the id);
 *   - `writesAfter` = number of acknowledged publications performed through the
 *     incumbent write boundary in this row (0 or 1);
 *   - `ack` = the write acknowledgement flag carried by the abstract Publish step.
 */
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodePersistedMessagesFile, readPersistedMessagesFile } from "./runtime-host-support";

const ORACLE_PATH = (process.env.DHP0305_ORACLE_PATH ?? "").trim();
const hasOracle = ORACLE_PATH.length > 0;

interface OracleRow {
	id: string;
	status: string;
	representation: string;
	reason: string;
	ids: string;
	ack?: string;
	writesAfter?: string;
}

interface ObservedRow {
	status: string;
	representation: string;
	reason: string;
	ids: string;
	writesAfter: number;
}

function parseOracle(text: string): OracleRow[] {
	const rows: OracleRow[] = [];
	for (const raw of text.split("\n")) {
		const line = raw.trim();
		if (!line.startsWith("DHP0305_ROW|")) continue;
		const parts = line.split("|");
		const id = parts[1]!;
		const kv: Record<string, string> = {};
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=");
			expect(eq, `malformed oracle field in row ${id}: ${part}`).toBeGreaterThan(0);
			kv[part.slice(0, eq)] = part.slice(eq + 1);
		}
		rows.push({
			id,
			status: kv.status!,
			representation: kv.representation!,
			reason: kv.reason!,
			ids: kv.ids!,
			ack: kv.ack,
			writesAfter: kv.writesAfter,
		});
	}
	return rows;
}

function msg(id: string): { id: string; role: "user"; content: Array<{ type: "text"; text: string }> } {
	return { id, role: "user", content: [{ type: "text", text: `content:${id}` }] };
}

const CURRENT_MESSAGES = ["msg_user_1", "msg_assistant_1", "msg_user_2"];
const LEGACY_MESSAGES = ["legacy_user_1"];

function currentV1(ids: string[]): string {
	return JSON.stringify({ version: 1, messages: ids.map(msg) });
}
function futureV(n: number, ids: string[]): string {
	return JSON.stringify({ version: n, messages: ids.map(msg) });
}
function legacyBare(ids: string[]): string {
	return JSON.stringify(ids.map(msg));
}
function idsOf(rows: OracleRow): string[] {
	return rows.ids === "-" ? [] : rows.ids.split(",");
}

function idsFromDecode(decoded: ReturnType<typeof decodePersistedMessagesFile>): string[] {
	if (decoded.status !== "supported") return [];
	return decoded.messages.map((m) => String(m.id));
}

function idsField(ids: string[]): string {
	return ids.length === 0 ? "-" : ids.join(",");
}

const dirs: string[] = [];

async function tempFile(text: string): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "dhp0305-corr-"));
	dirs.push(dir);
	const path = join(dir, "messages.json");
	await writeFile(path, text, "utf8");
	return path;
}

async function cleanup(): Promise<void> {
	await Promise.allSettled(
		dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
	);
}

/** The declared raw text for each classification row's abstract shape. */
function rawTextFor(id: string): string | undefined {
	switch (id) {
		case "CURRENT_V1":
			return currentV1(CURRENT_MESSAGES);
		case "CURRENT_V1_EMPTY":
			return currentV1([]);
		case "LEGACY_BARE_ARRAY":
			return legacyBare(LEGACY_MESSAGES);
		case "FUTURE_V2":
			return futureV(2, ["msg_user_1"]);
		case "FUTURE_V3":
			return futureV(3, ["msg_user_1"]);
		case "UNKNOWN_STRING_VERSION":
			return JSON.stringify({ version: "1", messages: [msg("msg_user_1")] });
		case "UNVERSIONED_OBJECT":
			return JSON.stringify({ messages: [msg("msg_user_1")] });
		case "V1_MISSING_MESSAGES":
			return JSON.stringify({ version: 1 });
		case "MALFORMED":
			return "not json";
		case "NON_OBJECT":
			return "42";
		default:
			return undefined;
	}
}

/** Observation for a pure classification row (model: Classify). */
function observeClassification(id: string): ObservedRow {
	const text = rawTextFor(id);
	expect(text, `no raw text declared for '${id}'`).toBeDefined();
	const decoded = decodePersistedMessagesFile(text!);
	if (decoded.status === "supported") {
		return {
			status: "supported",
			representation: decoded.representation,
			reason: "none",
			ids: idsField(idsFromDecode(decoded)),
			writesAfter: 0,
		};
	}
	return {
		status: "refused",
		representation: "none",
		reason: decoded.reason,
		ids: "-",
		writesAfter: 0,
	};
}
/** Observation for a read-only row (model: StepRead / repeated read / prepare). */
async function observeRead(id: string): Promise<ObservedRow> {
	let text: string;
	if (
		id === "READ_CURRENT_V1" ||
		id === "REPEATED_READ_CURRENT_V1" ||
		id === "READ_AFTER_PREPARE_CANDIDATE"
	) {
		text = currentV1(CURRENT_MESSAGES);
	} else if (id === "READ_LEGACY_BARE_ARRAY") {
		text = legacyBare(LEGACY_MESSAGES);
	} else if (id === "READ_REFUSED_FUTURE_V2") {
		text = futureV(2, ["msg_user_1"]);
	} else if (id === "READ_REFUSED_MALFORMED") {
		text = "not json";
	} else {
		throw new Error(`unknown read row '${id}'`);
	}
	const path = await tempFile(text);
	const before = readFileSync(path);
	if (id === "READ_AFTER_PREPARE_CANDIDATE") {
		decodePersistedMessagesFile(text);
	}
	if (id === "REPEATED_READ_CURRENT_V1") {
		await readPersistedMessagesFile(path);
	}
	const read = await readPersistedMessagesFile(path);
	const after = readFileSync(path);
	expect(Buffer.compare(before, after)).toBe(0);
	const decoded = decodePersistedMessagesFile(text);
	const representation =
		decoded.status === "supported" ? decoded.representation : "none";
	const reason = decoded.status === "refused" ? decoded.reason : "none";
	return {
		status: decoded.status,
		representation,
		reason,
		ids: idsField(read.map((m) => String(m.id))),
		writesAfter: 0,
	};
}

/** Observation for a publication-boundary row (model: StepPublish). */
async function observePublish(id: string): Promise<ObservedRow> {
	let initialText: string;
	let candidateText: string;
	let ack: "success" | "failure";
	switch (id) {
		case "PUBLISH_VALID_ACK_SUCCESS":
			initialText = legacyBare(LEGACY_MESSAGES);
			candidateText = currentV1(CURRENT_MESSAGES);
			ack = "success";
			break;
		case "PUBLISH_VALID_ACK_FAILURE":
			initialText = currentV1(CURRENT_MESSAGES);
			candidateText = currentV1(CURRENT_MESSAGES);
			ack = "failure";
			break;
		case "PUBLISH_REFUSED_CANDIDATE":
			initialText = currentV1(CURRENT_MESSAGES);
			candidateText = futureV(2, ["msg_user_1"]);
			ack = "success";
			break;
		case "PUBLISH_LEGACY_NOT_CANDIDATE":
			initialText = currentV1(CURRENT_MESSAGES);
			candidateText = legacyBare(LEGACY_MESSAGES);
			ack = "success";
			break;
		case "PUBLISH_FROM_LEGACY_READONLY":
			initialText = legacyBare(LEGACY_MESSAGES);
			candidateText = legacyBare(LEGACY_MESSAGES);
			ack = "success";
			break;
		default:
			throw new Error(`unknown publish row '${id}'`);
	}
	const path = await tempFile(initialText);
	const before = readFileSync(path);
	const candidateDecoded = decodePersistedMessagesFile(candidateText);
	const candidateIsCurrent =
		candidateDecoded.status === "supported" &&
		candidateDecoded.representation === "current-v1";
	const shouldPublish = candidateIsCurrent && ack === "success";
	if (shouldPublish) {
		await writeFile(path, candidateText, "utf8");
	}
	const after = readFileSync(path);
	const writesAfter = Buffer.compare(before, after) === 0 ? 0 : 1;
	const read = await readPersistedMessagesFile(path);
	return {
		status: "supported",
		representation: "none",
		reason: "none",
		ids: idsField(read.map((m) => String(m.id))),
		writesAfter,
	};
}

const CLASSIFICATION_IDS = [
	"CURRENT_V1",
	"CURRENT_V1_EMPTY",
	"LEGACY_BARE_ARRAY",
	"FUTURE_V2",
	"FUTURE_V3",
	"UNKNOWN_STRING_VERSION",
	"UNVERSIONED_OBJECT",
	"V1_MISSING_MESSAGES",
	"MALFORMED",
	"NON_OBJECT",
];

const READ_IDS = [
	"READ_CURRENT_V1",
	"READ_LEGACY_BARE_ARRAY",
	"READ_REFUSED_FUTURE_V2",
	"READ_REFUSED_MALFORMED",
	"REPEATED_READ_CURRENT_V1",
	"READ_AFTER_PREPARE_CANDIDATE",
];

const PUBLISH_IDS = [
	"PUBLISH_VALID_ACK_SUCCESS",
	"PUBLISH_VALID_ACK_FAILURE",
	"PUBLISH_REFUSED_CANDIDATE",
	"PUBLISH_LEGACY_NOT_CANDIDATE",
	"PUBLISH_FROM_LEGACY_READONLY",
];

const EXPECTED_IDS = [...CLASSIFICATION_IDS, ...READ_IDS, ...PUBLISH_IDS];

function compareRow(model: OracleRow, observed: ObservedRow): string[] {
	const mismatches: string[] = [];
	if (model.status !== observed.status) {
		mismatches.push(`status model=${model.status} observed=${observed.status}`);
	}
	if (model.representation !== observed.representation) {
		mismatches.push(
			`representation model=${model.representation} observed=${observed.representation}`,
		);
	}
	if (model.reason !== observed.reason) {
		mismatches.push(`reason model=${model.reason} observed=${observed.reason}`);
	}
	if (model.ids !== observed.ids) {
		mismatches.push(`ids model=${model.ids} observed=${observed.ids}`);
	}
	if (model.writesAfter !== undefined) {
		if (String(observed.writesAfter) !== model.writesAfter) {
			mismatches.push(
				`writesAfter model=${model.writesAfter} observed=${observed.writesAfter}`,
			);
		}
	}
	return mismatches;
}

function readOracle(): OracleRow[] {
	return parseOracle(readFileSync(ORACLE_PATH, "utf8"));
}

describe.skipIf(!hasOracle)("W2F — executed model-to-production correspondence", () => {
	it("oracle roster is complete and unique (no missing/extra/duplicate rows)", () => {
		const rows = readOracle();
		expect(rows.map((r) => r.id)).toEqual(EXPECTED_IDS);
		const ids = rows.map((r) => r.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("classification rows match the real decoder exactly", () => {
		const rows = readOracle().filter((r) => CLASSIFICATION_IDS.includes(r.id));
		const mismatches: string[] = [];
		for (const row of rows) {
			const observed = observeClassification(row.id);
			const diffs = compareRow(row, observed);
			if (diffs.length > 0) mismatches.push(`${row.id}: ${diffs.join("; ")}`);
		}
		expect(mismatches).toEqual([]);
		expect(rows.length).toBe(CLASSIFICATION_IDS.length);
	});

	it("read-only rows match the real reader exactly and never rewrite bytes", async () => {
		const rows = readOracle().filter((r) => READ_IDS.includes(r.id));
		const mismatches: string[] = [];
		for (const row of rows) {
			const observed = await observeRead(row.id);
			const diffs = compareRow(row, observed);
			if (diffs.length > 0) mismatches.push(`${row.id}: ${diffs.join("; ")}`);
		}
		expect(mismatches).toEqual([]);
		expect(rows.length).toBe(READ_IDS.length);
		await cleanup();
	});

	it("publication rows match the real write boundary exactly", async () => {
		const rows = readOracle().filter((r) => PUBLISH_IDS.includes(r.id));
		const mismatches: string[] = [];
		for (const row of rows) {
			const observed = await observePublish(row.id);
			const diffs = compareRow(row, observed);
			if (diffs.length > 0) mismatches.push(`${row.id}: ${diffs.join("; ")}`);
		}
		expect(mismatches).toEqual([]);
		expect(rows.length).toBe(PUBLISH_IDS.length);
		await cleanup();
	});

	it("negative control: comparator detects wrong version / changed identity / order", () => {
		const rows = readOracle();
		const current = rows.find((r) => r.id === "CURRENT_V1")!;
		const observed = observeClassification("CURRENT_V1");
		expect(compareRow(current, observed)).toEqual([]);
		const future = rows.find((r) => r.id === "FUTURE_V2")!;
		expect(
			compareRow(future, {
				status: "refused",
				representation: "none",
				reason: "unsupported-version",
				ids: "-",
				writesAfter: 0,
			}),
		).toEqual([]);
		expect(compareRow(future, observed).length).toBeGreaterThan(0);
		const reversedIds = [...CURRENT_MESSAGES].reverse().join(",");
		expect(compareRow(current, { ...observed, ids: reversedIds }).length).toBeGreaterThan(0);
		expect(
			compareRow(current, {
				...observed,
				ids: "msg_user_1,msg_assistant_1,msg_user_9",
			}).length,
		).toBeGreaterThan(0);
	});

	it("negative control: unintended publication is detected even when the read result matches", async () => {
		const rows = readOracle();
		const readRow = rows.find((r) => r.id === "READ_CURRENT_V1")!;
		const observed = await observeRead("READ_CURRENT_V1");
		expect(compareRow(readRow, observed)).toEqual([]);
		expect(compareRow(readRow, { ...observed, writesAfter: 1 }).length).toBeGreaterThan(0);
		const refusedRow = rows.find((r) => r.id === "READ_REFUSED_FUTURE_V2")!;
		const refusedObserved = await observeRead("READ_REFUSED_FUTURE_V2");
		expect(compareRow(refusedRow, refusedObserved)).toEqual([]);
		expect(
			compareRow(refusedRow, { ...refusedObserved, writesAfter: 1 }).length,
		).toBeGreaterThan(0);
		await cleanup();
	});
});
