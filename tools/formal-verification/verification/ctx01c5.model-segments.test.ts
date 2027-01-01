// ACT-CLINEMM-CTX-01-C5 — QUALIFICATION-ONLY receiver controls for the B03
// source-bound C1 model mutant segment contract. These drive the REAL exported
// contract helpers; they execute no Dafny and publish no acceptance.
import { describe, expect, it } from "bun:test";
import {
	CTX01C5_C1_MODEL_ROSTER,
	CTX01C5_DEFAULT_SEGMENT_PARTITION,
	ctx01c5AggregateAcceptedSegments,
	ctx01c5BuildPlan,
	ctx01c6BuildSegmentManifest,
	ctx01c5ValidatePlanCoverage,
	ctx01c5ValidateSegmentManifest,
	type Ctx01c5SegmentManifest,
	type Ctx01c6SegmentManifest,
} from "./ctx01c5.model-segments.ts";

const PLAN = ctx01c5BuildPlan({
	executionOwnerAct: "ACT-CLINEMM-CTX-01-C5-TEST",
	subjectId: "ctx01c2.bounded-context-accounting",
	scope: "SCOPE",
	qualifyingCommit: "1".repeat(40),
	qualifyingTree: "2".repeat(40),
	closureFingerprint: "3".repeat(64),
});

const SHA = "a".repeat(64);

// ACT-CLINEMM-CTX-01-C6: the C5 fixture was LABEL-ONLY (schema 1.x). The
// evidence-bound 2.x shape is now required, so the coherent fixture carries a
// measured toolchain, conserved closure and per-arm raw artifact bytes.
const TOOLCHAIN = {
	dafny: "4.11.0",
	z3: "Z3 version 4.16.0 - 64 bit",
	node: "v22.22.3",
	bun: "1.4.4",
	nixpkgsRev: "8c91a71d13451abc40eb9dae8910f972f979852f",
	flakeLockSha256: SHA,
};

const ART = (name: string) => ({ relativePath: `seg/${name}`, sha256: SHA, byteLength: 128 });

const COMMAND = {
	argv: ["bun", "ctx01c1.mutation-campaign.ts", "out.json", "M01"],
	cwd: ".",
};

function armFor(id: string) {
	return {
		id,
		outcome: "DIFFERENTIAL_DETECTED" as const,
		modelSha256: SHA,
		mutationTarget: `clause:${id}`,
		rawStdout: ART(`${id}.stdout`),
		rawStderr: ART(`${id}.stderr`),
		childExit: 0,
		childSignal: null,
		classifiedFromRaw: true,
	};
}

/** A coherent EVIDENCE-BOUND manifest for ONE plan segment (SYNTHETIC_REAL). */
function manifestFor(segmentId: string, over: Partial<Ctx01c6SegmentManifest> = {}) {
	const seg = PLAN.segments.find((s) => s.segmentId === segmentId)!;
	return ctx01c6BuildSegmentManifest({
		plan: PLAN,
		segmentId,
		attemptId: "attempt-1",
		command: COMMAND,
		requestedIds: [...seg.mutantIds],
		executedIds: [...seg.mutantIds],
		startedAt: "2027-01-01T00:00:00.000Z",
		finishedAt: "2027-01-01T00:01:00.000Z",
		childExit: 0,
		childSignal: null,
		toolchainBefore: TOOLCHAIN,
		toolchainAfter: TOOLCHAIN,
		rawStdout: ART("segment.stdout"),
		rawStderr: ART("segment.stderr"),
		arms: seg.mutantIds.map((id) => armFor(id)),
		...over,
	});
}

const ALL = CTX01C5_DEFAULT_SEGMENT_PARTITION.map((s) => manifestFor(s.segmentId));

describe("CTX01-C5 B03 — frozen plan coverage", () => {
	it("the default partition covers the frozen roster exactly once", () => {
		expect(ctx01c5ValidatePlanCoverage(PLAN)).toEqual({ ok: true, reasons: [] });
		expect(CTX01C5_C1_MODEL_ROSTER.length).toBe(14);
	});

	it("refuses a duplicated roster member across segments", () => {
		const bad = ctx01c5BuildPlan({
			executionOwnerAct: "A",
			subjectId: "S",
			scope: "C",
			qualifyingCommit: "1".repeat(40),
			qualifyingTree: "2".repeat(40),
			closureFingerprint: "3".repeat(64),
			segments: [
				{ segmentId: "s1", mutantIds: ["M01", "M01"] },
				{ segmentId: "s2", mutantIds: [...CTX01C5_C1_MODEL_ROSTER].filter((m) => m !== "M01") },
			],
		});
		const v = ctx01c5ValidatePlanCoverage(bad);
		expect(v.ok).toBe(false);
		expect(v.reasons).toContain("DUPLICATE_ROSTER_MEMBER:M01");
	});

	it("refuses a roster member left unassigned", () => {
		const bad = ctx01c5BuildPlan({
			executionOwnerAct: "A",
			subjectId: "S",
			scope: "C",
			qualifyingCommit: "1".repeat(40),
			qualifyingTree: "2".repeat(40),
			closureFingerprint: "3".repeat(64),
			segments: [{ segmentId: "s1", mutantIds: [...CTX01C5_C1_MODEL_ROSTER].slice(0, 13) }],
		});
		const v = ctx01c5ValidatePlanCoverage(bad);
		expect(v.ok).toBe(false);
		expect(v.reasons).toContain("ROSTER_MEMBER_UNASSIGNED:M14");
	});
});

describe("CTX01-C5 B03 — segment manifest validation", () => {
	it("accepts a coherent, detected, conserving segment", () => {
		expect(ctx01c5ValidateSegmentManifest(manifestFor("seg-01"), PLAN)).toEqual({
			ok: true,
			reasons: [],
		});
	});

	it("refuses a SIGNALLED (interrupted) segment", () => {
		const m = manifestFor("seg-01", { childSignal: "SIGTERM" });
		expect(ctx01c5ValidateSegmentManifest(m, PLAN).reasons).toContain("CHILD_SIGNALLED");
	});

	it("refuses a nonzero child exit", () => {
		const m = manifestFor("seg-01", { childExit: 2 });
		expect(ctx01c5ValidateSegmentManifest(m, PLAN).reasons).toContain("CHILD_EXIT_NONZERO");
	});

	it("refuses an incomplete arm set and an undetected arm", () => {
		const m = manifestFor("seg-01", {
			arms: [{ id: "M01", outcome: "SURVIVED", modelSha256: SHA }],
		});
		const r = ctx01c5ValidateSegmentManifest(m, PLAN).reasons;
		expect(r).toContain("ARM_NOT_DETECTED:M01:SURVIVED");
		expect(r.some((x) => x.startsWith("MISSING_ARM_ROW:"))).toBe(true);
	});

	it("refuses an INVALID_ARM (a tool failure is never a kill)", () => {
		const m = manifestFor("seg-01", {
			arms: [{ id: "M01", outcome: "INVALID_ARM", modelSha256: SHA }],
		});
		expect(
			ctx01c5ValidateSegmentManifest(m, PLAN).reasons.some((r) =>
				r.startsWith("ARM_NOT_DETECTED:M01:INVALID_ARM"),
			),
		).toBe(true);
	});

	it("refuses a foreign owner / subject / scope / commit / closure", () => {
		// The builder DERIVES these from the plan, so a foreign manifest is one
		// whose recorded provenance was produced by a DIFFERENT plan/subject.
		const withForeign = (patch: Partial<Ctx01c5SegmentManifest>) =>
			ctx01c5ValidateSegmentManifest({ ...manifestFor("seg-01"), ...patch }, PLAN).reasons;
		expect(withForeign({ executionOwnerAct: "OTHER" })).toContain("OWNER_MISMATCH");
		expect(withForeign({ subjectId: "other" })).toContain("SUBJECT_MISMATCH");
		expect(withForeign({ scope: "other" })).toContain("SCOPE_MISMATCH");
		expect(withForeign({ qualifyingCommit: "9".repeat(40) })).toContain("COMMIT_MISMATCH");
		expect(withForeign({ closureFingerprint: "9".repeat(64) })).toContain("CLOSURE_MISMATCH");
		expect(withForeign({ planId: "9".repeat(64) })).toContain("PLAN_ID_MISMATCH");
	});

	it("refuses an unregistered segment id", () => {
		expect(ctx01c5ValidateSegmentManifest(manifestFor("seg-01", { segmentId: "seg-99" }), PLAN).reasons)
			.toContain("UNREGISTERED_SEGMENT");
	});
});
