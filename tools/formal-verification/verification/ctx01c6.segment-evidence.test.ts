// ACT-CLINEMM-CTX-01-C6 — B03 COMPLETION: receiving controls for the
// EVIDENCE-BOUND C1 model segment contract.
//
// These drive the REAL exported contract helpers. They execute no Dafny and
// publish no acceptance. Fixtures are labeled SYNTHETIC_REAL.
//
// The RED this file establishes: the C5 validator accepted a LABEL-ONLY
// aggregate (schema + labels + a 64-hex model hash FORMAT + childExit 0) with
// invalid timestamps, no measured toolchain, no before/after closure and no raw
// artifact bytes. See the ACT §1.1 control.
import { describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	CTX01C5_C1_MODEL_ROSTER,
	CTX01C5_DEFAULT_SEGMENT_PARTITION,
	ctx01c5AggregateAcceptedSegments,
	ctx01c5BuildPlan,
	ctx01c5BuildSegmentManifest,
	ctx01c5ValidatePlanCoverage,
	ctx01c5ValidateSegmentManifest,
	ctx01c6BuildSegmentManifest,
	ctx01c6Sha256Bytes,
	ctx01c6ValidateSegmentEvidenceFromDisk,
	type Ctx01c5SegmentManifest,
} from "./ctx01c5.model-segments.ts";

const PLAN = ctx01c5BuildPlan({
	executionOwnerAct: "ACT-CLINEMM-CTX-01-C6-TEST",
	subjectId: "ctx01c2.bounded-context-accounting",
	scope: "SCOPE",
	qualifyingCommit: "1".repeat(40),
	qualifyingTree: "2".repeat(40),
	closureFingerprint: "3".repeat(64),
});

const SHA = "a".repeat(64);

/**
 * THE §1.1 CONTROL — a label-only manifest. Exactly what the C5 validator
 * accepted: valid schema/labels/format/childExit, but INVALID timestamps, no
 * measured toolchain, no before/after closure, and no raw artifact bytes.
 */
function labelOnlyManifest(segmentId: string): Record<string, unknown> {
	const seg = PLAN.segments.find((s) => s.segmentId === segmentId)!;
	return {
		schema: "CTX01C5_C1_MODEL_SEGMENT_MANIFEST",
		schemaVersion: "1.0.0",
		planId: PLAN.planId,
		segmentId,
		requestedIds: [...seg.mutantIds],
		executedIds: [...seg.mutantIds],
		executionOwnerAct: PLAN.executionOwnerAct,
		subjectId: PLAN.subjectId,
		scope: PLAN.scope,
		qualifyingCommit: PLAN.qualifyingCommit,
		qualifyingTree: PLAN.qualifyingTree,
		closureFingerprint: PLAN.closureFingerprint,
		startedAt: "NOT-A-TIMESTAMP",
		finishedAt: "ALSO-NOT-A-TIMESTAMP",
		childExit: 0,
		childSignal: null,
		arms: seg.mutantIds.map((id) => ({
			id,
			outcome: "PROOF_DETECTED",
			modelSha256: SHA,
		})),
	};
}

const ALL_LABEL_ONLY = CTX01C5_DEFAULT_SEGMENT_PARTITION.map((s) =>
	labelOnlyManifest(s.segmentId),
);

describe("CTX01-C6 B03 — the label-only aggregate is REFUSED", () => {
	it("refuses the §1.1 label-only manifest (no toolchain, no closure, no raw bytes, invalid timestamps)", () => {
		const v = ctx01c5ValidateSegmentManifest(labelOnlyManifest("seg-01"), PLAN);
		expect(v.ok).toBe(false);
	});

	it("refuses the §1.1 label-only aggregate and derives NO aggregate rows", () => {
		const agg = ctx01c5AggregateAcceptedSegments(ALL_LABEL_ONLY, PLAN);
		expect(agg.ok).toBe(false);
		expect(agg.aggregate).toBeNull();
	});

	it("names the missing evidence explicitly rather than inventing a blanket reason", () => {
		const reasons = ctx01c5ValidateSegmentManifest(labelOnlyManifest("seg-01"), PLAN).reasons;
		// Timestamp order/shape, measured toolchain and raw artifact bytes are
		// independently refused — not collapsed into one unknown code.
		expect(reasons.some((r) => /TIMESTAMP|ISO8601/i.test(r))).toBe(true);
		expect(reasons.some((r) => /TOOLCHAIN/i.test(r))).toBe(true);
		expect(reasons.some((r) => /ARTIFACT|RAW/i.test(r))).toBe(true);
	});
});

describe("CTX01-C6 B03 — frozen plan coverage is conserved (C5 B03)", () => {
	it("the default partition still covers the frozen roster exactly once", () => {
		expect(ctx01c5ValidatePlanCoverage(PLAN)).toEqual({ ok: true, reasons: [] });
		expect(CTX01C5_C1_MODEL_ROSTER.length).toBe(14);
	});
});

// Keep the C5 builder import referenced so a future edit cannot silently drop it.
void ctx01c5BuildSegmentManifest;
void (null as unknown as Ctx01c5SegmentManifest);

// ============================================================================
// RECEIVING RAW-BYTE RE-READ (SYNTHETIC_REAL: real bytes on a real temp root)
// ============================================================================

const TOOLCHAIN = {
	dafny: "4.11.0",
	z3: "Z3 version 4.16.0 - 64 bit",
	node: "v22.22.3",
	bun: "1.4.4",
	nixpkgsRev: "8c91a71d13451abc40eb9dae8910f972f979852f",
	flakeLockSha256: SHA,
};

function withTempRoot(fn: (root: string) => void): void {
	const root = mkdtempSync(join(tmpdir(), "ctx01c6-"));
	try {
		fn(root);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

/** Write ACTUAL bytes and return the binding derived FROM those bytes. */
function writeArtifact(root: string, relativePath: string, text: string) {
	const abs = join(root, relativePath);
	const bytes = Buffer.from(text, "utf8");
	writeFileSync(abs, bytes);
	return {
		binding: { relativePath, sha256: ctx01c6Sha256Bytes(bytes), byteLength: bytes.length },
		abs,
	};
}

function evidenceManifest(root: string, segmentId = "seg-01") {
	const seg = PLAN.segments.find((s) => s.segmentId === segmentId)!;
	const out = writeArtifact(root, "seg.stdout", "raw segment stdout bytes");
	const err = writeArtifact(root, "seg.stderr", "raw segment stderr bytes");
	const arms = seg.mutantIds.map((id) => {
		const so = writeArtifact(root, `${id}.stdout`, `raw ${id} stdout`);
		const se = writeArtifact(root, `${id}.stderr`, `raw ${id} stderr`);
		return {
			id,
			outcome: "PROOF_DETECTED" as const,
			modelSha256: SHA,
			mutationTarget: `clause:${id}`,
			rawStdout: so.binding,
			rawStderr: se.binding,
			childExit: 0,
			childSignal: null,
			classifiedFromRaw: true,
		};
	});
	return ctx01c6BuildSegmentManifest({
		plan: PLAN,
		segmentId,
		attemptId: "attempt-1",
		command: {
			argv: ["bun", "ctx01c1.mutation-campaign.ts", "out.json", seg.mutantIds.join(",")],
			cwd: ".",
		},
		requestedIds: [...seg.mutantIds],
		executedIds: [...seg.mutantIds],
		startedAt: "2027-01-01T00:00:00.000Z",
		finishedAt: "2027-01-01T00:01:00.000Z",
		childExit: 0,
		childSignal: null,
		toolchainBefore: TOOLCHAIN,
		toolchainAfter: TOOLCHAIN,
		rawStdout: out.binding,
		rawStderr: err.binding,
		arms,
		baseline: baselineEvidence(root),
	});
}

/**
 * ACT-CLINEMM-CTX-01-C10 (R02): the MANDATORY green executable baseline
 * evidence, with ACTUAL retained bytes carrying the measured green facts.
 */
function baselineEvidence(root: string) {
	const stdout = writeArtifact(
		root,
		"baseline.stdout",
		"oracle exit: 0\ncorrespondence: compared=95 mismatches=0\nCORRESPONDENCE OK\n",
	);
	const stderr = writeArtifact(root, "baseline.stderr", "");
	return {
		oracleSha256: SHA,
		translateExit: 0,
		oracleExit: 0,
		runnerExit: 0,
		oracleRows: 95,
		compared: 95,
		mismatches: 0,
		rawStdout: stdout.binding,
		rawStderr: stderr.binding,
	};
}

describe("CTX01-C6 B03 — receiving raw-byte re-read", () => {
	it("accepts a segment whose bound artifacts re-read byte-identically", () => {
		withTempRoot((root) => {
			const m = evidenceManifest(root);
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(m, PLAN, root);
			expect(v.reasons).toEqual([]);
			expect(v.ok).toBe(true);
			expect(v.manifestOk).toBe(true);
		});
	});

	it("refuses a MODIFIED artifact (digest re-derived from the actual bytes)", () => {
		withTempRoot((root) => {
			const m = evidenceManifest(root);
			writeFileSync(join(root, "M01.stdout"), "TAMPERED BYTES", "utf8");
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(m, PLAN, root);
			expect(v.ok).toBe(false);
			expect(v.reasons.some((r) => r.startsWith("ARTIFACT_SHA_MISMATCH:M01.rawStdout"))).toBe(
				true,
			);
		});
	});

	it("refuses a MISSING artifact", () => {
		withTempRoot((root) => {
			const m = evidenceManifest(root);
			rmSync(join(root, "seg.stdout"));
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(m, PLAN, root);
			expect(v.ok).toBe(false);
			expect(v.reasons.some((r) => r.startsWith("ARTIFACT_UNREADABLE:segment.rawStdout"))).toBe(
				true,
			);
		});
	});

	it("still refuses the §1.1 label-only manifest at the disk seam", () => {
		withTempRoot((root) => {
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(labelOnlyManifest("seg-01"), PLAN, root);
			expect(v.ok).toBe(false);
			expect(v.manifestOk).toBe(false);
		});
	});
});
