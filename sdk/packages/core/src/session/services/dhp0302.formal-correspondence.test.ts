/**
 * ACT-CLINEMM-DHP-03-02-DURABLE-TOOL-RESULT-REFERENCE-RECOVERY-01
 *
 * W2F — EXECUTED model-to-production correspondence (real production seam).
 *
 * TWO SEPARATELY ATTRIBUTABLE ELEMENTS per case:
 *   1. MODEL OUTCOME produced by EXECUTING the verified Dafny contract
 *      (`tools/formal-verification/verification/dhp0302.durable-reference.model.dfy`
 *      via `dhp0302.correspondence-harness.dfy`), built with verification ENABLED.
 *   2. PRODUCTION OUTCOME from the REAL seam in
 *      `sdk/packages/core/src/session/services/tool-result-cache.ts`
 *      (`toolResultReferenceId`, `ToolResultCache.store/uriForResult/read/clear`,
 *      `prepareToolResultRecovery`).
 *
 * The oracle path is supplied by the runner (`DHP0302_ORACLE_PATH`). Without it
 * this suite SKIPS (honest skip count); the runner asserts ZERO skipped tests,
 * and an empty roster never counts as PASS.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 * Inert fabricated fixture only: no real workspace, no session, no network.
 *
 * ABSTRACT↔PRODUCTION MAPPING (declared):
 *   - model content tags "A"/"B" ↔ production canonical string contents below;
 *   - `retained` ↔ `ToolResultCacheOptions.canonicalOccurrences` provider return;
 *   - resident entry ↔ `ToolResultCache.store(toolUseId, recoveryText, content)`
 *     performed in the same cache instance;
 *   - `reconstruct` ↔ a NEW `ToolResultCache` over the same retained set;
 *   - `evict` ↔ `ToolResultCache.clear()` (full volatile residency clear);
 *   - `remove:<occ>` ↔ the occurrence is removed from the authoritative retained
 *     set and matching volatile residency is cleared (same-session cleanup);
 *   - `publish:<occ>:<committed>` ↔ occurrence enters/does not enter the
 *     canonical retained set (eligibility is production's canonical-eligibility
 *     filter: committed && non-empty tool_use_id);
 *   - reference ↔ `toolResultReferenceId(owner, toolUseId, content)` URI;
 *   - historical unmapped reference ↔ pre-repair opaque random-UUID URI form.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	TOOL_RESULT_CACHE_MISS,
	ToolResultCache,
	toolResultReferenceId,
	prepareToolResultRecovery,
	type ToolResultCanonicalOccurrence,
} from "./tool-result-cache";

const ORACLE_PATH = (process.env.DHP0302_ORACLE_PATH ?? "").trim();
const hasOracle = ORACLE_PATH.length > 0;

/** Declared tag→production canonical content mapping (distinct UTF-8 texts). */
const CONTENT_BY_TAG: Readonly<Record<string, string>> = {
	A: "DHP0302-PAYLOAD-A",
	B: "DHP0302-PAYLOAD-B",
};
const LEGACY_UNMAPPED_TOOL_USE_ID = "legacy_0";
const LEGACY_RANDOM_UUID = "00000000-0000-4000-8000-000000000000";

interface OracleRow {
	id: string;
	owner: string;
	retained: string;
	resident: string;
	steps: string;
	ref: string;
	outcome: string;
	target: string;
	reason: string;
	notice: boolean;
	noticeTarget: string;
}

interface ObservedRow {
	outcome: string;
	target: string;
	reason: string;
	notice: boolean;
	noticeTarget: string;
}


function parseOccList(value: string): Array<{ toolUseId: string; tag: string }> {
	if (value === "-") return [];
	return value.split(",").map((entry) => {
		const eq = entry.indexOf("=");
		expect(eq, `malformed occurrence list entry '${entry}'`).toBeGreaterThan(0);
		return { toolUseId: entry.slice(0, eq), tag: entry.slice(eq + 1) };
	});
}

function parseOracle(text: string): OracleRow[] {
	const rows: OracleRow[] = [];
	for (const raw of text.split("\n")) {
		const line = raw.trim();
		if (!line.startsWith("DHP0302_ROW|")) continue;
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
			owner: kv.owner!,
			retained: kv.retained!,
			resident: kv.resident!,
			steps: kv.steps!,
			ref: kv.ref!,
			outcome: kv.outcome!,
			target: kv.target!,
			reason: kv.reason!,
			notice: kv.notice === "true",
			noticeTarget: kv.notice_target!,
		});
	}
	return rows;
}

function occurrenceOf(toolUseId: string, tag: string): ToolResultCanonicalOccurrence {
	const content = CONTENT_BY_TAG[tag];
	expect(content, `unknown content tag '${tag}'`).toBeDefined();
	const recovery = prepareToolResultRecovery(content);
	expect(typeof recovery.text).toBe("string");
	return { toolUseId, content, recoveryText: recovery.text! };
}

function tagOfText(text: string): string {
	for (const [tag, content] of Object.entries(CONTENT_BY_TAG)) {
		if (text === content) return tag;
	}
	return "UNEXPECTED";
}

function cacheUri(sessionId: string, id: string): string {
	return `cline://cache/${encodeURIComponent(sessionId)}/${id}.result.txt`;
}

function uriId(uri: string): string {
	const match = /^cline:\/\/cache\/([^/]+)\/([a-f0-9-]+)\.result\.txt$/.exec(uri);
	expect(match, `malformed cache uri '${uri}'`).not.toBeNull();
	return match![2]!;
}

/**
 * ACT-CLINEMM-DHP-03-02-C1: the declared (toolUseId, tag) occurrence candidates
 * of ONE row. Semantic target comparison maps the emitted reference identity to
 * the occurrence it denotes through the derived reference identity (never by
 * comparing arbitrary formatted random ids).
 */
function declaredOccurrences(row: OracleRow): Array<{ toolUseId: string; tag: string }> {
	const toolUseIds = new Set<string>();
	const collect = (list: string) => {
		for (const entry of parseOccList(list)) toolUseIds.add(entry.toolUseId);
	};
	collect(row.retained);
	collect(row.resident);
	const steps = row.steps === "-" ? [] : row.steps.split(";");
	for (const step of steps) {
		const publish = /^publish:([^=]+)=(.+):(true|false)$/.exec(step);
		if (publish) toolUseIds.add(publish[1]!);
		const remove = /^remove:([^=]+)=(.+)$/.exec(step);
		if (remove) toolUseIds.add(remove[1]!);
	}
	const [refSession, refToolUse] = row.ref.split("/");
	if (refSession === row.owner) toolUseIds.add(refToolUse!);
	const candidates: Array<{ toolUseId: string; tag: string }> = [];
	for (const toolUseId of toolUseIds) {
		for (const tag of Object.keys(CONTENT_BY_TAG)) {
			candidates.push({ toolUseId, tag });
		}
	}
	return candidates;
}

/** Replays ONE oracle row's normalized case through the REAL production seam. */
function runProductionCase(row: OracleRow): ObservedRow {
	const retained: ToolResultCanonicalOccurrence[] = parseOccList(row.retained).map(
		(entry) => occurrenceOf(entry.toolUseId, entry.tag),
	);
	const makeCache = () =>
		new ToolResultCache(row.owner, undefined, {
			canonicalOccurrences: () => retained,
		});
	let cache = makeCache();

	// Resident entries are created through the real store path in one instance.
	for (const entry of parseOccList(row.resident)) {
		const occurrence = occurrenceOf(entry.toolUseId, entry.tag);
		const uri = cache.store(entry.toolUseId, occurrence.recoveryText, occurrence.content);
		expect(uri, `resident store must succeed for ${entry.toolUseId}`).toBeDefined();
	}

	const steps = row.steps === "-" ? [] : row.steps.split(";");
	for (const step of steps) {
		if (step === "reconstruct") {
			cache = makeCache();
			continue;
		}
		if (step === "evict") {
			cache.clear();
			continue;
		}
		if (step.startsWith("publish:")) {
			const match = /^publish:([^=]+)=(.+):(true|false)$/.exec(step);
			expect(match, `malformed publish step '${step}'`).not.toBeNull();
			const [, toolUseId, tag, committed] = match!;
			// Publication = the occurrence entering the owning session's
			// authoritative retained transcript. This IS the production commit
			// boundary (canonicalOccurrences).
			if (committed === "true" && toolUseId.length > 0) {
				retained.push(occurrenceOf(toolUseId, tag));
			}
			// ACT-CLINEMM-DHP-03-02-C1: the adapter does NOT apply cache cleanup
			// or fabricate any other transition state. Committed == false leaves
			// the authoritative retained set unchanged, exactly as production
			// persistence does when the result was never retained.
			continue;
		}
		if (step.startsWith("remove:")) {
			const match = /^remove:([^=]+)=(.+)$/.exec(step);
			expect(match, `malformed remove step '${step}'`).not.toBeNull();
			const [, toolUseId, tag] = match!;
			const content = CONTENT_BY_TAG[tag]!;
			// ACT-CLINEMM-DHP-03-02-C1: authoritative removal = the occurrence
			// leaving the owning session's retained transcript. The adapter does
			// NOT clear or otherwise mutate the resident cache; ending
			// availability is the PRODUCTION seam's own responsibility.
			const index = retained.findIndex(
				(entry) => entry.toolUseId === toolUseId && entry.content === content,
			);
			if (index >= 0) retained.splice(index, 1);
			continue;
		}
		throw new Error(`unknown abstract step '${step}'`);
	}


	const [refSession, refToolUse, refTag] = row.ref.split("/");
	expect(refTag, `malformed ref '${row.ref}'`).toBeDefined();
	const refContent = CONTENT_BY_TAG[refTag!]!;

	let outcome = "unavailable";
	let target = "none";
	let reason = "canonical_miss";
	let uri: string;
	if (refSession !== row.owner) {
		uri = cacheUri(
			refSession!,
			toolResultReferenceId(refSession!, refToolUse!, refContent),
		);
	} else if (refToolUse === LEGACY_UNMAPPED_TOOL_USE_ID) {
		uri = cacheUri(row.owner, LEGACY_RANDOM_UUID);
	} else {
		uri = cacheUri(
			row.owner,
			toolResultReferenceId(row.owner, refToolUse!, refContent),
		);
	}

	try {
		const text = cache.read(uri);
		outcome = "available";
		target = `${refToolUse}:${tagOfText(text)}`;
		reason = "none";
	} catch (error) {
		const message = String((error as Error).message ?? error);
		if (message.includes("for this session")) {
			reason = "owner_mismatch";
		} else if (message.includes(TOOL_RESULT_CACHE_MISS)) {
			reason = "canonical_miss";
		} else {
			reason = `unexpected_error:${message}`;
		}
	}

	const noticeUri = cache.uriForResult({
		tool_use_id: refToolUse!,
		content: refContent,
	});
	// ACT-CLINEMM-DHP-03-02-C1: the notice is compared by its EXACT
	// occurrence-bound target, not by a presence boolean. Semantic identity is
	// established through the derived reference identity of each declared
	// occurrence (justified normalisation: an emitted reference denotes the
	// occurrence whose derived identity it equals; anything else is an
	// unmapped reference).
	let noticeTarget = "none";
	if (noticeUri !== undefined) {
		const id = uriId(noticeUri);
		noticeTarget = "unmapped_reference";
		for (const candidate of declaredOccurrences(row)) {
			const candidateContent = CONTENT_BY_TAG[candidate.tag]!;
			if (
				toolResultReferenceId(row.owner, candidate.toolUseId, candidateContent) ===
				id
			) {
				noticeTarget = `${candidate.toolUseId}:${candidate.tag}`;
				break;
			}
		}
	}
	return {
		outcome,
		target,
		reason,
		notice: noticeUri !== undefined,
		noticeTarget,
	};
}

/** Normalize the model's finer availability reason to the production-observable class. */
function normalizeModelReason(modelReason: string): string {
	if (modelReason === "none" || modelReason === "owner_mismatch") return modelReason;
	if (
		modelReason === "no_canonical_match" ||
		modelReason === "ambiguous_canonical_match"
	) {
		return "canonical_miss";
	}
	return `unmapped_model_reason:${modelReason}`;
}

/** THE single comparison predicate used by correspondence AND negative controls. */
function compareRow(model: OracleRow, observed: ObservedRow): string[] {
	const mismatches: string[] = [];
	if (model.outcome !== observed.outcome) {
		mismatches.push(`outcome model=${model.outcome} observed=${observed.outcome}`);
	}
	if (model.target !== observed.target) {
		mismatches.push(`target model=${model.target} observed=${observed.target}`);
	}
	const modelReason = normalizeModelReason(model.reason);
	if (modelReason !== observed.reason) {
		mismatches.push(`reason model=${modelReason} observed=${observed.reason}`);
	}
	if (model.notice !== observed.notice) {
		mismatches.push(`notice model=${model.notice} observed=${observed.notice}`);
	}
	if (model.noticeTarget !== observed.noticeTarget) {
		mismatches.push(
			`notice_target model=${model.noticeTarget} observed=${observed.noticeTarget}`,
		);
	}
	return mismatches;
}

function readOracle(): OracleRow[] {
	return parseOracle(readFileSync(ORACLE_PATH, "utf8"));
}


const EXPECTED_IDS = [
	"PRIOR_RESIDENT",
	"PRIOR_RECONSTRUCTED",
	"EVICTED_RETAINED",
	"TWO_EQUAL_CONTENT_FIRST",
	"TWO_EQUAL_CONTENT_SECOND",
	"AMBIGUOUS_DUPLICATE",
	"AMBIGUOUS_FROM_PUBLISH",
	"AMBIGUOUS_AFTER_EVICT",
	"HISTORICAL_UNMAPPED",
	"HISTORICAL_REISSUED_BOUND",
	"OTHER_SESSION_REJECTED",
	"AUTHORITATIVE_REMOVAL",
	"UNCOMMITTED_PUBLISH",
	"COMMITTED_PUBLISH",
	"COMPOSED_PUBLISH_RECONSTRUCT_EVICT",
	"COMPOSED_CLEANUP_AFTER_PUBLISH",
	"UNRELATED_OCCURRENCE_PRESERVED",
	"RESIDENT_DIFFERENT_CONTENT",
	"RESIDENT_REMOVED_AUTHORITATIVE",
	"RESIDENT_UNCOMMITTED",
];

describe.skipIf(!hasOracle)("W2F — executed model-to-production correspondence", () => {
	it("oracle roster is complete and unique", () => {
		const rows = readOracle();
		expect(rows.map((r) => r.id)).toEqual(EXPECTED_IDS);
	});

	it("every roster row matches the real production seam exactly", () => {
		const rows = readOracle();
		let matched = 0;
		const missing: string[] = [];
		const mismatched: string[] = [];
		for (const row of rows) {
			let observed: ObservedRow;
			try {
				observed = runProductionCase(row);
			} catch (error) {
				missing.push(`${row.id}: ${String(error)}`);
				continue;
			}
			const differences = compareRow(row, observed);
			if (differences.length === 0) matched += 1;
			else mismatched.push(`${row.id}: ${differences.join("; ")}`);
		}
		expect(missing).toEqual([]);
		expect(mismatched).toEqual([]);
		expect(matched).toBe(EXPECTED_IDS.length);
	});

	it("negative control: comparator detects deliberate disagreement", () => {
		const rows = readOracle();
		const available = rows.find((r) => r.outcome === "available")!;
		expect(available).toBeDefined();
		const observed = runProductionCase(available);
		expect(compareRow(available, observed)).toEqual([]);
		expect(
			compareRow(available, { ...observed, target: "wrong_occurrence:A" }).length,
		).toBeGreaterThan(0);
		expect(
			compareRow(available, { ...observed, outcome: "unavailable" }).length,
		).toBeGreaterThan(0);
		expect(
			compareRow(available, { ...observed, notice: !observed.notice }).length,
		).toBeGreaterThan(0);
	});

	it("negative control: equal-content references are distinct and never alias", () => {
		const rows = readOracle();
		const first = rows.find((r) => r.id === "TWO_EQUAL_CONTENT_FIRST")!;
		const second = rows.find((r) => r.id === "TWO_EQUAL_CONTENT_SECOND")!;
		expect(first).toBeDefined();
		expect(second).toBeDefined();
		const content = CONTENT_BY_TAG[first.ref.split("/")[2]!]!;
		const idFirst = toolResultReferenceId(first.owner, "t1", content);
		const idSecond = toolResultReferenceId(second.owner, "t2", content);
		expect(idFirst).not.toBe(idSecond);
		const observed = runProductionCase(first);
		expect(
			compareRow(first, { ...observed, target: second.target }).length,
		).toBeGreaterThan(0);
	});

	it("negative control: absent canonical retention is honestly unavailable at the real seam", () => {
		const rows = readOracle();
		const reconstructed = rows.find((r) => r.id === "PRIOR_RECONSTRUCTED")!;
		const emptyCache = new ToolResultCache(reconstructed.owner, undefined, {
			canonicalOccurrences: () => [],
		});
		const uri = cacheUri(
			reconstructed.owner,
			toolResultReferenceId(reconstructed.owner, "t1", CONTENT_BY_TAG["A"]!),
		);
		let observed = "available";
		try {
			emptyCache.read(uri);
		} catch (error) {
			observed = String((error as Error).message).includes(TOOL_RESULT_CACHE_MISS)
				? "canonical_miss"
				: "unexpected_error";
		}
		expect(observed).toBe("canonical_miss");
		const staleRow: ObservedRow = {
			outcome: "unavailable",
			target: "none",
			reason: observed,
			notice:
				emptyCache.uriForResult({
					tool_use_id: "t1",
					content: CONTENT_BY_TAG["A"]!,
				}) !== undefined,
			noticeTarget: "none",
		};
		expect(compareRow(reconstructed, staleRow).length).toBeGreaterThan(0);
		const ambiguous = rows.find((r) => r.id === "AMBIGUOUS_DUPLICATE")!;
		const ambiguousObserved = runProductionCase(ambiguous);
		expect(ambiguousObserved.outcome).toBe("unavailable");
		expect(ambiguousObserved.reason).toBe("canonical_miss");
		expect(ambiguousObserved.notice).toBe(false);
	});

	it("negative control: exact notice TARGET is compared, not only presence/availability", () => {
		const rows = readOracle();
		// The model's notice_target must agree with the model's own boolean and
		// with the declared query occurrence identity on every row.
		for (const row of rows) {
			expect(row.notice).toBe(row.noticeTarget !== "none");
			if (row.notice) {
				const [, refToolUse, refTag] = row.ref.split("/");
				expect(row.noticeTarget).toBe(`${refToolUse}:${refTag}`);
			}
		}
		const resident = rows.find((r) => r.id === "PRIOR_RESIDENT")!;
		const observed = runProductionCase(resident);
		expect(compareRow(resident, observed)).toEqual([]);
		expect(observed.notice).toBe(true);
		expect(observed.noticeTarget).toBe("t1:A");
		// Same availability boolean, different occurrence target: the comparator
		// must distinguish them.
		expect(
			compareRow(resident, { ...observed, noticeTarget: "t2:A" }).length,
		).toBeGreaterThan(0);
		// The boundary rows must be genuinely unavailable (no notice, no target).
		for (const id of [
			"RESIDENT_DIFFERENT_CONTENT",
			"RESIDENT_REMOVED_AUTHORITATIVE",
			"RESIDENT_UNCOMMITTED",
		]) {
			const row = rows.find((r) => r.id === id)!;
			expect(row).toBeDefined();
			expect(row.notice).toBe(false);
			expect(row.noticeTarget).toBe("none");
			const boundaryObserved = runProductionCase(row);
			expect(boundaryObserved.notice).toBe(false);
			expect(boundaryObserved.noticeTarget).toBe("none");
			// A wrong-availability observation must be detected by the comparator.
			expect(
				compareRow(row, {
					...boundaryObserved,
					outcome: "available",
					reason: "none",
					notice: true,
					noticeTarget: row.ref.split("/").slice(1).join(":"),
				}).length,
			).toBeGreaterThan(0);
		}
	});
});

