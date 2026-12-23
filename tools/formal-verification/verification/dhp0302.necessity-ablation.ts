/**
 * ACT-CLINEMM-DHP-03-02 — ISOLATED NECESSITY ABLATION / CAUSAL COMPARISON.
 *
 * Controlled comparison at the SAME real production seam
 * (`sdk/packages/core/src/session/services/tool-result-cache.ts`):
 *
 *   A. REPAIRED: occurrence-bound identity derived from the canonical persisted
 *      content + the canonical occurrence authority supplied to a FRESH cache
 *      instance (the reconstruction path).
 *   B. AUTHORITY ABLATION: identical repaired identity, but the fresh instance
 *      receives NO canonical occurrence authority (the incumbent
 *      runtime-instance-only mapping). The original reference must MISS and no
 *      notice may be offered.
 *   C. IDENTITY ABLATION: the incumbent opaque random identity is issued
 *      (store without canonical content) while the fresh instance DOES have
 *      canonical authority. The ORIGINAL opaque reference must still MISS and
 *      the issued reference must not equal the occurrence-bound one.
 *
 * No alternate implementation is introduced: every branch calls the real
 * production `ToolResultCache`, `toolResultReferenceId` and
 * `prepareToolResultRecovery`. Deterministic synthetic text only; no network,
 * no provider, no filesystem.
 *
 * Run: bun tools/formal-verification/verification/dhp0302.necessity-ablation.ts
 */
import { createHash } from "node:crypto";
import {
	prepareToolResultRecovery,
	TOOL_RESULT_CACHE_MISS,
	ToolResultCache,
	toolResultReferenceId,
} from "../../../sdk/packages/core/src/session/services/tool-result-cache";

const SESSION_ID = "dhp0302-necessity-ablation";
const ROWS = 900;
const syntheticRow = (index: number) =>
	`row_${String(index).padStart(4, "0")}: DHP0302 synthetic tool result payload`;
const SYNTHETIC_TEXT = Array.from({ length: ROWS }, (_, index) =>
	syntheticRow(index + 1),
).join("\n");
const digest = (text: string) =>
	createHash("sha256").update(text, "utf8").digest("hex");

const recovery = prepareToolResultRecovery(SYNTHETIC_TEXT);
if (typeof recovery.text !== "string") {
	throw new Error("test bug: synthetic text has no recovery representation");
}
const occurrence = {
	toolUseId: "t1",
	content: SYNTHETIC_TEXT,
	recoveryText: recovery.text,
};
const expectedDerivedId = toolResultReferenceId(
	SESSION_ID,
	"t1",
	SYNTHETIC_TEXT,
);

function readOutcome(
	cache: ToolResultCache,
	uri: string,
): {
	outcome: "available" | "unavailable";
	textDigest: string | null;
	reason: string | null;
} {
	try {
		const text = cache.read(uri);
		return { outcome: "available", textDigest: digest(text), reason: null };
	} catch (error) {
		const message = String((error as Error).message ?? error);
		return {
			outcome: "unavailable",
			textDigest: null,
			reason: message.includes(TOOL_RESULT_CACHE_MISS)
				? "TOOL_RESULT_CACHE_MISS"
				: message,
		};
	}
}


// ---- A. REPAIRED ---------------------------------------------------------
const repairedIssuer = new ToolResultCache(SESSION_ID, undefined, {
	canonicalOccurrences: () => [occurrence],
});
const repairedUri = repairedIssuer.store(
	"t1",
	occurrence.recoveryText,
	occurrence.content,
);
if (!repairedUri) throw new Error("repaired store must issue a reference");
const repairedReconstructed = new ToolResultCache(SESSION_ID, undefined, {
	canonicalOccurrences: () => [occurrence],
});
const repairedRead = readOutcome(repairedReconstructed, repairedUri);
const repairedNotice = repairedReconstructed.uriForResult({
	tool_use_id: "t1",
	content: occurrence.content,
});

// ---- B. AUTHORITY ABLATION (same identity, no canonical authority) ------
const authorityIssuer = new ToolResultCache(SESSION_ID, undefined, {
	canonicalOccurrences: () => [occurrence],
});
const authorityUri = authorityIssuer.store(
	"t1",
	occurrence.recoveryText,
	occurrence.content,
);
if (!authorityUri) throw new Error("authority ablation store must issue");
const authorityAblatedReconstructed = new ToolResultCache(SESSION_ID);
const authorityRead = readOutcome(
	authorityAblatedReconstructed,
	authorityUri,
);
const authorityNotice = authorityAblatedReconstructed.uriForResult({
	tool_use_id: "t1",
	content: occurrence.content,
});

// ---- C. IDENTITY ABLATION (incumbent opaque identity, authority present) --
const identityIssuer = new ToolResultCache(SESSION_ID, undefined, {
	canonicalOccurrences: () => [occurrence],
});
const identityUri = identityIssuer.store("t1", occurrence.recoveryText);
if (!identityUri) throw new Error("identity ablation store must issue");
const identityReconstructed = new ToolResultCache(SESSION_ID, undefined, {
	canonicalOccurrences: () => [occurrence],
});
const identityRead = readOutcome(identityReconstructed, identityUri);
const identityNotice = identityReconstructed.uriForResult({
	tool_use_id: "t1",
	content: occurrence.content,
});

const receipt = {
	label: "DHP0302_NECESSITY_ABLATION",
	seam: "sdk/packages/core/src/session/services/tool-result-cache.ts",
	evidenceClass: "SYNTHETIC_REAL / REAL_PRODUCTION_SEAM",
	synthetic: {
		rows: ROWS,
		bytes: Buffer.byteLength(SYNTHETIC_TEXT, "utf8"),
		digest: digest(SYNTHETIC_TEXT),
	},
	expectedDerivedId,
	repaired: {
		uri: repairedUri,
		uriDerivedFromOccurrence: repairedUri.includes(expectedDerivedId),
		read: repairedRead,
		noticePresent: repairedNotice !== undefined,
		noticeUriEqualsIssued: repairedNotice === repairedUri,
	},
	authorityAblation: {
		uri: authorityUri,
		sameIdentityAsRepaired: authorityUri === repairedUri,
		read: authorityRead,
		noticePresent: authorityNotice !== undefined,
	},
	identityAblation: {
		uri: identityUri,
		equalsDerivedIdentity: identityUri.includes(expectedDerivedId),
		readOfOriginalOpaqueReference: identityRead,
		noticeAfterReentry: identityNotice ?? null,
		noticeYieldsDifferentReference:
			identityNotice !== undefined && identityNotice !== identityUri,
	},
};

const ok =
	receipt.repaired.read.outcome === "available" &&
	receipt.repaired.read.textDigest === digest(SYNTHETIC_TEXT) &&
	receipt.repaired.noticePresent &&
	receipt.repaired.noticeUriEqualsIssued &&
	receipt.authorityAblation.sameIdentityAsRepaired &&
	receipt.authorityAblation.read.outcome === "unavailable" &&
	receipt.authorityAblation.read.reason === "TOOL_RESULT_CACHE_MISS" &&
	!receipt.authorityAblation.noticePresent &&
	!receipt.identityAblation.equalsDerivedIdentity &&
	receipt.identityAblation.readOfOriginalOpaqueReference.outcome ===
		"unavailable" &&
	receipt.identityAblation.readOfOriginalOpaqueReference.reason ===
		"TOOL_RESULT_CACHE_MISS" &&
	receipt.identityAblation.noticeYieldsDifferentReference;

console.log(JSON.stringify(receipt, null, 2));
console.log(`DHP0302_NECESSITY_ABLATION=${ok ? "PASS" : "FAIL"}`);
process.exit(ok ? 0 : 1);
