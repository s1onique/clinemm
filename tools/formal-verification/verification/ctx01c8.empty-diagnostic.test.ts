// ACT-CLINEMM-CTX-01-C8 — E01 controls for the EMPTY DIAGNOSTIC STREAM.
//
// SYNTHETIC_REAL: the REAL exported contract helpers driven over REAL
// zero-length diagnostic bytes. These controls execute NO Dafny, publish NO
// acceptance and add NO variant to the frozen 46-mutant corpus.
//
// THE DEFECT THESE FENCE: a successful child may emit NO stderr — that is
// normal, not a failure. The receiving contract refused the zero-length
// diagnostic binding structurally (`ARTIFACT_BYTES_INVALID`) AND independently
// on the disk re-read (`ARTIFACT_EMPTY`), so the writer never finalised a
// schema-2 manifest and a correct, correctly captured segment was inadmissible.
//
// THE REPAIR ADMITS a PRESENT EMPTY diagnostic stderr ONLY for the typed
// diagnostic roles (`segment.rawStderr`, `${armId}.rawStderr`), and ONLY with
// the exact empty-byte digest and an exact zero length independently confirmed.
// Every other artifact keeps its positive-length requirement, and every
// inconsistency (declared 0 but non-empty, declared positive but empty, wrong
// digest, absent/duplicate/escaped path) is still refused.
import { describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	ctx01c5BuildPlan,
	ctx01c6BuildSegmentManifest,
	ctx01c6ReadArtifactBinding,
	ctx01c6ReadArtifactBindingFromView,
	ctx01c6Sha256Bytes,
	ctx01c6ValidateArtifactBinding,
	ctx01c6ValidateSegmentEvidenceFromDisk,
	ctx01c6ValidateSegmentEvidenceFromView,
	type Ctx01c6ArtifactBinding,
	type Ctx01c6EvidenceView,
	type Ctx01c6ToolchainIdentity,
} from "./ctx01c5.model-segments.ts";

const PLAN = ctx01c5BuildPlan({
	executionOwnerAct:
		"ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01",
	subjectId: "ctx01c2.bounded-context-accounting",
	scope: "CTX01_C2_BOUNDED_LIFETIME_COVERAGE_CAPACITY_AND_NATIVE_CURRENT_COMPOSED_QUALIFICATION",
	qualifyingCommit: "1".repeat(40),
	qualifyingTree: "2".repeat(40),
	closureFingerprint: "3".repeat(64),
});

const TOOLCHAIN: Ctx01c6ToolchainIdentity = {
	dafny: "4.11.0",
	z3: "Z3 version 4.16.0 - 64 bit",
	node: "v22.22.3",
	bun: "1.4.4",
	nixpkgsRev: "8c91a71d13451abc40eb9dae8910f972f979852f",
	flakeLockSha256: "28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
};

/** The digest of the empty byte stream, DERIVED here, never pasted as a receipt. */
const EMPTY_BYTES = Buffer.alloc(0);
const EMPTY_SHA = ctx01c6Sha256Bytes(EMPTY_BYTES);

interface Fixture {
	readonly dir: string;
	readonly manifest: Record<string, unknown>;
	readonly cleanup: () => void;
}

type SegmentStderrMode = "empty" | "nonempty" | "positive-claim" | "wrong-digest";

/**
 * One coherent, OTHERWISE-VALID schema-2 segment whose diagnostic stderr is a
 * REAL retained zero-length artifact. Everything that is not under test is held
 * correct: timestamps, measured toolchain, before/after closure, arm outcomes,
 * model hashes, mutation targets, requested/executed ids and the substantive
 * stdout bytes.
 */
function coherentFixture(
	segmentId: string,
	options: {
		readonly segmentStderr?: SegmentStderrMode;
		readonly armStderr?: "empty" | "nonempty";
		readonly omitSegmentStderrFile?: boolean;
	} = {},
): Fixture {
	const dir = mkdtempSync(join(tmpdir(), "ctx01c8-empty-"));
	const seg = PLAN.segments.find((s) => s.segmentId === segmentId)!;
	const attemptRel = `segments/${segmentId}/attempt-1`;
	mkdirSync(join(dir, attemptRel, "raw"), { recursive: true });

	const write = (rel: string, bytes: Buffer): Ctx01c6ArtifactBinding => {
		writeFileSync(join(dir, rel), bytes);
		return { relativePath: rel, sha256: ctx01c6Sha256Bytes(bytes), byteLength: bytes.length };
	};

	const out = write(
		`${attemptRel}/campaign.stdout.bin`,
		Buffer.from(`raw stdout ${segmentId}\n`),
	);

	const stderrRel = `${attemptRel}/campaign.stderr.bin`;
	const stderrBytes =
		options.segmentStderr === "nonempty" ? Buffer.from("diagnostic\n") : EMPTY_BYTES;
	if (options.omitSegmentStderrFile !== true) {
		writeFileSync(join(dir, stderrRel), stderrBytes);
	}
	let err: Ctx01c6ArtifactBinding = {
		relativePath: stderrRel,
		sha256: ctx01c6Sha256Bytes(stderrBytes),
		byteLength: stderrBytes.length,
	};
	if (options.segmentStderr === "positive-claim") {
		// Declares a positive length while the actual bytes are empty.
		err = { ...err, byteLength: 7 };
	}
	if (options.segmentStderr === "wrong-digest") {
		// A well-formed NON-EMPTY digest claimed for an empty stream.
		err = { ...err, sha256: "a".repeat(64) };
	}

	const arms = seg.mutantIds.map((id) => {
		const armStdout = write(
			`${attemptRel}/raw/${id}.stdout.bin`,
			Buffer.from(`runner stdout ${id}\n`),
		);
		const armStderr =
			options.armStderr === "empty"
				? write(`${attemptRel}/raw/${id}.stderr.bin`, EMPTY_BYTES)
				: write(`${attemptRel}/raw/${id}.stderr.bin`, Buffer.from(`MISMATCH Q24#1:\n${id}\n`));
		return {
			id,
			outcome: "DIFFERENTIAL_DETECTED" as const,
			modelSha256: "c".repeat(64),
			mutationTarget: `clause:${id}`,
			rawStdout: armStdout,
			rawStderr: armStderr,
			childExit: 0,
			childSignal: null,
			classifiedFromRaw: true,
		};
	});

	const manifest = ctx01c6BuildSegmentManifest({
		plan: PLAN,
		segmentId,
		attemptId: "attempt-1",
		command: { argv: ["bun", "ctx01c1.mutation-campaign.ts"], cwd: "." },
		requestedIds: [...seg.mutantIds],
		executedIds: [...seg.mutantIds],
		startedAt: "2027-01-01T00:00:00.000Z",
		finishedAt: "2027-01-01T00:01:00.000Z",
		childExit: 0,
		childSignal: null,
		toolchainBefore: TOOLCHAIN,
		toolchainAfter: TOOLCHAIN,
		rawStdout: out,
		rawStderr: err,
		arms,
	});

	return {
		dir,
		manifest: manifest as unknown as Record<string, unknown>,
		cleanup: () => rmSync(dir, { recursive: true, force: true }),
	};
}

/** A receiving view serving the SAME bytes the fixture wrote, exactly. */
function viewOverFixture(dir: string): Ctx01c6EvidenceView {
	const bytes = (rel: string): Buffer | null => {
		try {
			return readFileSync(join(dir, rel.replace(/^\.\//, "")));
		} catch {
			return null;
		}
	};
	return {
		readText(rel: string): string | null {
			const b = bytes(rel);
			return b === null ? null : b.toString("utf8");
		},
		sha256(rel: string): string | null {
			const b = bytes(rel);
			return b === null ? null : ctx01c6Sha256Bytes(b);
		},
	};
}

describe("CTX01-C8 E01 — the empty-byte digest is DERIVED, not assumed", () => {
	it("the empty stream digest equals the known SHA-256 of zero bytes", () => {
		expect(EMPTY_BYTES.length).toBe(0);
		expect(EMPTY_SHA).toBe(
			"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
		);
	});
});

describe("CTX01-C8 E01b — a PRESENT EMPTY diagnostic stderr is ADMISSIBLE", () => {
	it("the structural binding accepts 0 bytes with the exact empty digest", () => {
		const f = coherentFixture("seg-01");
		try {
			const binding = (f.manifest as { rawStderr: Ctx01c6ArtifactBinding }).rawStderr;
			expect(binding.byteLength).toBe(0);
			expect(binding.sha256).toBe(EMPTY_SHA);
			expect(
				ctx01c6ValidateArtifactBinding(binding, "segment.rawStderr", "diagnostic-stderr"),
			).toEqual([]);
		} finally {
			f.cleanup();
		}
	});

	it("the DISK receiving check accepts the coherent zero-length diagnostic stderr", () => {
		const f = coherentFixture("seg-01");
		try {
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(f.manifest, PLAN, f.dir);
			expect(v.reasons).toEqual([]);
			expect(v.ok).toBe(true);
			expect(v.manifestOk).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("records the ACTUAL zero length and empty digest as observed evidence", () => {
		const f = coherentFixture("seg-01");
		try {
			const binding = (f.manifest as { rawStderr: Ctx01c6ArtifactBinding }).rawStderr;
			const read = ctx01c6ReadArtifactBinding(
				binding,
				f.dir,
				"segment.rawStderr",
				"diagnostic-stderr",
			);
			expect(read.ok).toBe(true);
			expect(read.observedByteLength).toBe(0);
			expect(read.observedSha256).toBe(EMPTY_SHA);
			expect(read.bytes?.length).toBe(0);
		} finally {
			f.cleanup();
		}
	});

	it("the VIEW receiving check independently proves presence and the empty digest", () => {
		const f = coherentFixture("seg-01");
		try {
			const v = ctx01c6ValidateSegmentEvidenceFromView(
				f.manifest,
				PLAN,
				viewOverFixture(f.dir),
				"",
			);
			expect(v.reasons).toEqual([]);
			expect(v.ok).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("does NOT weaken the substantive requirements: stdout stays positive-length", () => {
		const f = coherentFixture("seg-01");
		try {
			const binding = (f.manifest as { rawStdout: Ctx01c6ArtifactBinding }).rawStdout;
			expect(binding.byteLength).toBeGreaterThan(0);
			// A zero-length SUBSTANTIVE artifact is still refused.
			expect(
				ctx01c6ValidateArtifactBinding(
					{ ...binding, byteLength: 0, sha256: EMPTY_SHA },
					"segment.rawStdout",
				),
			).toContain("ARTIFACT_BYTES_INVALID:segment.rawStdout");
		} finally {
			f.cleanup();
		}
	});

	it("accepts an empty ARM diagnostic stderr as the registered arm role", () => {
		const f = coherentFixture("seg-01", { armStderr: "empty" });
		try {
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(f.manifest, PLAN, f.dir);
			expect(v.ok).toBe(true);
			expect(v.reasons).toEqual([]);
		} finally {
			f.cleanup();
		}
	});
});


describe("CTX01-C8 E01d — absence is NOT emptiness (no implicit empty fallback)", () => {
	it("refuses a MISSING zero-length diagnostic artifact", () => {
		const f = coherentFixture("seg-01", { omitSegmentStderrFile: true });
		try {
			const binding = (f.manifest as { rawStderr: Ctx01c6ArtifactBinding }).rawStderr;
			const read = ctx01c6ReadArtifactBinding(
				binding,
				f.dir,
				"segment.rawStderr",
				"diagnostic-stderr",
			);
			expect(read.ok).toBe(false);
			expect(read.reasons.some((r) => r.startsWith("ARTIFACT_UNREADABLE"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses a DELETED zero-length diagnostic artifact on the view path too", () => {
		const f = coherentFixture("seg-01");
		try {
			const binding = (f.manifest as { rawStderr: Ctx01c6ArtifactBinding }).rawStderr;
			unlinkSync(join(f.dir, binding.relativePath));
			const view = viewOverFixture(f.dir);
			expect(view.sha256(binding.relativePath)).toBeNull();
			const read = ctx01c6ReadArtifactBindingFromView(
				binding,
				view,
				"",
				"segment.rawStderr",
				"diagnostic-stderr",
			);
			expect(read.ok).toBe(false);
			expect(read.reasons.some((r) => r.startsWith("ARTIFACT_UNREADABLE"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses a DIRECTORY where the diagnostic artifact should be", () => {
		const f = coherentFixture("seg-01", { omitSegmentStderrFile: true });
		try {
			const binding = (f.manifest as { rawStderr: Ctx01c6ArtifactBinding }).rawStderr;
			mkdirSync(join(f.dir, binding.relativePath), { recursive: true });
			const read = ctx01c6ReadArtifactBinding(
				binding,
				f.dir,
				"segment.rawStderr",
				"diagnostic-stderr",
			);
			expect(read.ok).toBe(false);
			expect(read.reasons.some((r) => r.startsWith("ARTIFACT_NOT_A_FILE"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses an ESCAPED path even when it claims empty bytes", () => {
		const reasons = ctx01c6ValidateArtifactBinding(
			{ relativePath: "../outside.stderr.bin", sha256: EMPTY_SHA, byteLength: 0 },
			"segment.rawStderr",
		);
		expect(reasons.some((r) => r.startsWith("ARTIFACT_PATH_NOT_CONFINED"))).toBe(true);
	});
});

describe("CTX01-C8 E01e — every empty/length/digest INCONSISTENCY is refused", () => {
	it("refuses declared 0 length against NON-EMPTY actual bytes", () => {
		const f = coherentFixture("seg-01", { segmentStderr: "nonempty" });
		try {
			const binding = (f.manifest as { rawStderr: Ctx01c6ArtifactBinding }).rawStderr;
			// Claim zero while the real bytes are non-empty.
			const lying: Ctx01c6ArtifactBinding = { ...binding, byteLength: 0, sha256: EMPTY_SHA };
			const read = ctx01c6ReadArtifactBinding(lying, f.dir, "segment.rawStderr");
			expect(read.ok).toBe(false);
		} finally {
			f.cleanup();
		}
	});

	it("refuses declared POSITIVE length against actual EMPTY bytes", () => {
		const f = coherentFixture("seg-01", { segmentStderr: "positive-claim" });
		try {
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(f.manifest, PLAN, f.dir);
			expect(v.ok).toBe(false);
			expect(v.reasons.some((r) => r.startsWith("ARTIFACT_BYTE_LENGTH_MISMATCH"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses declared POSITIVE length against empty bytes on the VIEW path", () => {
		const f = coherentFixture("seg-01", { segmentStderr: "positive-claim" });
		try {
			const v = ctx01c6ValidateSegmentEvidenceFromView(
				f.manifest,
				PLAN,
				viewOverFixture(f.dir),
				"",
			);
			expect(v.ok).toBe(false);
		} finally {
			f.cleanup();
		}
	});

	it("refuses a well-formed NON-EMPTY digest claimed for an empty stream", () => {
		const f = coherentFixture("seg-01", { segmentStderr: "wrong-digest" });
		try {
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(f.manifest, PLAN, f.dir);
			expect(v.ok).toBe(false);
			// Refused by the explicit empty-digest rule (which fires before the
			// digest comparison) or by the comparison itself: either way a
			// well-formed NON-EMPTY digest never binds an empty stream.
			expect(
				v.reasons.some(
					(r) =>
						r.startsWith("ARTIFACT_EMPTY_DIGEST_MISMATCH") ||
						r.startsWith("ARTIFACT_SHA_MISMATCH"),
				),
			).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses negative, fractional, non-finite and non-number lengths", () => {
		for (const byteLength of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "0", null]) {
			const reasons = ctx01c6ValidateArtifactBinding(
				{
					relativePath: "segments/seg-01/attempt-1/campaign.stderr.bin",
					sha256: EMPTY_SHA,
					byteLength,
				},
				"segment.rawStderr",
			);
			expect(reasons).toContain("ARTIFACT_BYTES_INVALID:segment.rawStderr");
		}
	});

	it("refuses a DUPLICATE artifact path within one segment", () => {
		const f = coherentFixture("seg-01");
		try {
			const m = f.manifest as {
				rawStdout: Ctx01c6ArtifactBinding;
				rawStderr: Ctx01c6ArtifactBinding;
			};
			// Point stdout at the stderr path: one physical artifact, two roles.
			const aliased = { ...m, rawStdout: { ...m.rawStderr } };
			const v = ctx01c6ValidateSegmentEvidenceFromDisk(aliased, PLAN, f.dir);
			expect(v.ok).toBe(false);
			expect(v.reasons.some((r) => r.startsWith("DUPLICATE_ARTIFACT_PATH"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});
});


describe("CTX01-C8 E01f — an empty stream never itself credits anything", () => {
	it("refuses an arm whose outcome is not an actual semantic detection", () => {
		const f = coherentFixture("seg-01");
		try {
			const m = f.manifest as { arms: Record<string, unknown>[] };
			const arms = m.arms.map((a, i) => (i === 0 ? { ...a, outcome: "INVALID_ARM" } : a));
			const v = ctx01c6ValidateSegmentEvidenceFromDisk({ ...m, arms }, PLAN, f.dir);
			expect(v.ok).toBe(false);
			expect(v.reasons.some((r) => r.startsWith("ARM_NOT_DETECTED"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses an arm not classified from its own raw bytes", () => {
		const f = coherentFixture("seg-01");
		try {
			const m = f.manifest as { arms: Record<string, unknown>[] };
			const arms = m.arms.map((a, i) => (i === 0 ? { ...a, classifiedFromRaw: false } : a));
			const v = ctx01c6ValidateSegmentEvidenceFromDisk({ ...m, arms }, PLAN, f.dir);
			expect(v.ok).toBe(false);
			expect(v.reasons.some((r) => r.startsWith("ARM_NOT_CLASSIFIED_FROM_RAW"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses a signalled or non-zero-exit arm", () => {
		const f = coherentFixture("seg-01");
		try {
			const m = f.manifest as { arms: Record<string, unknown>[] };
			const signalled = m.arms.map((a, i) => (i === 0 ? { ...a, childSignal: "SIGTERM" } : a));
			const v1 = ctx01c6ValidateSegmentEvidenceFromDisk({ ...m, arms: signalled }, PLAN, f.dir);
			expect(v1.reasons.some((r) => r.startsWith("ARM_CHILD_SIGNALLED"))).toBe(true);
			const nonzero = m.arms.map((a, i) => (i === 0 ? { ...a, childExit: 2 } : a));
			const v2 = ctx01c6ValidateSegmentEvidenceFromDisk({ ...m, arms: nonzero }, PLAN, f.dir);
			expect(v2.reasons.some((r) => r.startsWith("ARM_CHILD_EXIT_NONZERO"))).toBe(true);
		} finally {
			f.cleanup();
		}
	});

	it("refuses a zero-length SUBSTANTIVE arm stdout", () => {
		const f = coherentFixture("seg-01");
		try {
			const m = f.manifest as { arms: Record<string, unknown>[] };
			const arms = m.arms.map((a, i) =>
				i === 0
					? {
							...a,
							rawStdout: {
								...(a.rawStdout as Ctx01c6ArtifactBinding),
								byteLength: 0,
								sha256: EMPTY_SHA,
							},
						}
					: a,
			);
			const v = ctx01c6ValidateSegmentEvidenceFromDisk({ ...m, arms }, PLAN, f.dir);
			expect(v.ok).toBe(false);
			expect(v.reasons.some((r) => /ARTIFACT_BYTES_INVALID:M01\.rawStdout/.test(r))).toBe(
				true,
			);
		} finally {
			f.cleanup();
		}
	});
});

