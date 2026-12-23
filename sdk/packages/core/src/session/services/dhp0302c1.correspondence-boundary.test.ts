/**
 * ACT-CLINEMM-DHP-03-02-C1-REFERENCE-CONSERVATION-CORRESPONDENCE-CLOSURE-01
 *
 * W1 — BOUNDED REAL-SEAM DISCRIMINATOR for the two P0 correspondence/admission
 * boundaries the parent ACT (DHP-03-02) left unestablished:
 *
 *   (A) IDENTITY / PROJECTION. The formal model's notice decision
 *       (`NoticeAvailable`) requires the FULL occurrence-bound reference
 *       binding `Reference(owner, toolUseId, content)` to be resident. The
 *       production resident fast path (`ToolResultCache.uriForResult`) selects
 *       a resident reference by `tool_use_id` alone. This discriminator
 *       compares the EXACT occurrence identity of the emitted reference to the
 *       occurrence the projection asked about — not presence/absence alone.
 *
 *   (B) LIFETIME / PUBLICATION. The formal model synchronises authoritative
 *       removal with resident invalidation (`RemoveAuthoritative`). Real
 *       production transitions must be observed directly instead of the
 *       correspondence adapter performing the cleanup itself.
 *
 * SYNTHETIC_REAL / REAL_PRODUCTION_SEAM — never LIVE. Deterministic harmless
 * synthetic content only; no workspace, no network, no provider.
 */
import { describe, expect, it } from "vitest";
import {
	TOOL_RESULT_CACHE_MISS,
	ToolResultCache,
	prepareToolResultRecovery,
	toolResultReferenceId,
	type ToolResultCanonicalOccurrence,
} from "./tool-result-cache";

const OWNER = "dhp0302c1-owner-session";

/** Deterministic, harmless, oversized content (distinct occurrences). */
function syntheticContent(tag: string): string {
	return Array.from(
		{ length: 200 },
		(_, index) => `row_${String(index + 1).padStart(4, "0")}: ${tag} synthetic payload`,
	).join("\n");
}
const CONTENT_A = syntheticContent("A");
const CONTENT_B = syntheticContent("B");

function occurrence(
	toolUseId: string,
	content: string,
): ToolResultCanonicalOccurrence {
	const recovery = prepareToolResultRecovery(content);
	expect(typeof recovery.text).toBe("string");
	return { toolUseId, content, recoveryText: recovery.text! };
}

function uriId(uri: string): string {
	const match = /^cline:\/\/cache\/([^/]+)\/([a-f0-9-]+)\.result\.txt$/.exec(uri);
	expect(match, `malformed cache uri '${uri}'`).not.toBeNull();
	return match![2]!;
}

describe("ACT-CLINEMM-DHP-03-02-C1 — real-seam correspondence boundary discriminators", () => {
	it("A1: the projection's emitted reference denotes the queried occurrence, not a different resident one", () => {
		const occA = occurrence("t1", CONTENT_A);
		const cache = new ToolResultCache(OWNER, undefined, {
			canonicalOccurrences: () => [occA],
		});
		const residentUriA = cache.store("t1", occA.recoveryText, CONTENT_A);
		expect(residentUriA).toBeDefined();

		// Model `NoticeAvailable(State(owner, [occA], [entry(occA)], 0),
		// Occurrence("t1", B))`: the resident binding is Reference(owner,"t1",A),
		// which is NOT the queried occurrence's reference -> no resident hit, and
		// the canonical match count for (owner,"t1",B) is 0 -> notice unavailable.
		const emitted = cache.uriForResult({
			tool_use_id: "t1",
			content: CONTENT_B,
		});
		expect(
			emitted,
			"notice for occurrence (t1, B) must be unavailable: only (t1, A) is retained/resident",
		).toBeUndefined();

		// Exact-target form of the same claim: whatever is emitted must denote
		// the queried occurrence identity.
		if (emitted !== undefined) {
			expect(uriId(emitted)).toBe(
				toolResultReferenceId(OWNER, "t1", CONTENT_B),
			);
		}
	});

	it("A2: the existing read interface never serves a different occurrence for the queried binding", () => {
		const occA = occurrence("t1", CONTENT_A);
		const cache = new ToolResultCache(OWNER, undefined, {
			canonicalOccurrences: () => [occA],
		});
		const residentUriA = cache.store("t1", occA.recoveryText, CONTENT_A) ?? "";
		expect(cache.read(residentUriA)).toBe(CONTENT_A);

		// A reference derived for the QUERIED occurrence (t1, B) must not resolve:
		// the authoritative retained set holds only (t1, A).
		const queriedUri = `cline://cache/${encodeURIComponent(OWNER)}/${toolResultReferenceId(OWNER, "t1", CONTENT_B)}.result.txt`;
		expect(() => cache.read(queriedUri)).toThrow(TOOL_RESULT_CACHE_MISS);
	});

	it("B1: after the authoritative retained set drops an occurrence, no stale resident copy keeps it available", () => {
		let retained: ToolResultCanonicalOccurrence[] = [
			occurrence("t1", CONTENT_A),
		];
		const cache = new ToolResultCache(OWNER, undefined, {
			canonicalOccurrences: () => retained,
		});
		const uri = cache.store("t1", retained[0]!.recoveryText, CONTENT_A) ?? "";
		expect(uri).not.toBe("");

		// Authoritative removal: the owning session no longer retains the
		// occurrence (its canonical transcript no longer contains it).
		retained = [];
		expect(
			cache.uriForResult({ tool_use_id: "t1", content: CONTENT_A }),
			"an authoritatively removed occurrence must not still be projected as available",
		).toBeUndefined();
		expect(
			() => cache.read(uri),
			"an authoritatively removed occurrence must not resolve from a stale resident copy",
		).toThrow(TOOL_RESULT_CACHE_MISS);
	});

	it("B2: an uncommitted occurrence is never published as a durable-success reference", () => {
		// No canonical occurrence is retained (the persistence/commit boundary
		// did not record it), yet the in-lifetime result was stored.
		const occA = occurrence("t1", CONTENT_A);
		const cache = new ToolResultCache(OWNER, undefined, {
			canonicalOccurrences: () => [],
		});
		const uri = cache.store("t1", occA.recoveryText, CONTENT_A) ?? "";
		expect(uri).not.toBe("");
		// Model `Publish(occ, committed=false)` is a no-op: durable availability
		// must not be claimed for an uncommitted occurrence.
		expect(
			cache.uriForResult({ tool_use_id: "t1", content: CONTENT_A }),
			"an uncommitted occurrence must not be published as durably recoverable",
		).toBeUndefined();
	});
});
