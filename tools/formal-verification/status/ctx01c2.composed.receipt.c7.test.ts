// ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01
//
// W1 — Q01/Q02/Q03 RECEIVING-SEAM CONTROLS.
//
// These drive the ACTUAL exported receiving/registration contract helpers:
// the closure reader, the typed CTX receipt parser, the segment validators and
// the fresh execution-identity constants. They execute no Dafny, spawn no
// child and publish NOTHING.
//
// SYNTHETIC_REAL: real parser/closure code over a SYNTHETIC receipt and
// in-memory evidence view. This is NOT qualification evidence and NOT LIVE.
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import {
	ctx01c2ClosureFingerprint,
	ctx01c2ReadClosure,
	CTX01C2_COMPOSED_ACT_ID,
	CTX01C2_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
	CTX01C2_COMPOSED_SCOPE,
	CTX01C2_COMPOSED_SUBJECT_ID,
	CTX01C2_EXECUTION_OWNER_ACT_ID,
	CTX01C2_FINAL_PHASE_ID,
	CTX01C2_FLAKE_LOCK_PATH,
	CTX01C2_HISTORICAL_C7_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_HISTORICAL_C7_EXECUTION_OWNER_ACT_ID,
	CTX01C2_HISTORICAL_C8_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_HISTORICAL_C8_EXECUTION_OWNER_ACT_ID,
	CTX01C2_ROSTER_PATHS,
	CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
} from "../verification/ctx01c2.composed.campaign.ts";
import {
	CTX01C2_PHASE_ARTIFACT_FILES,
	parseCtx01c2ComposedReceipt,
	type Ctx01c2ComposedEvidenceView,
	type Ctx01c2ComposedParseResult,
	type Ctx01c2ComposedProvenance,
} from "./ctx01c2.composed.receipt.ts";
import {
	CTX01C5_DEFAULT_SEGMENT_PARTITION,
	ctx01c5BuildPlan,
	ctx01c6BuildSegmentManifest,
	ctx01c6Sha256Bytes,
	type Ctx01c5SegmentPlan,
} from "../verification/ctx01c5.model-segments.ts";
import {
	ctx01c6EvidenceRoot,
	ctx01c6ExecutionOwnerAct,
	ctx01c6Scope,
	ctx01c6SubjectId,
} from "../verification/ctx01c6.segment-writer.ts";

const C7_OWNER_ACT =
	"ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01";
const C7_EVIDENCE_ROOT = `.factory/evidence/${C7_OWNER_ACT}`;
const C8_OWNER_ACT =
	"ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01";
const C8_EVIDENCE_ROOT = `.factory/evidence/${C8_OWNER_ACT}`;
/**
 * ACT-CLINEMM-CTX-01-C9 (S01): the SINGLE fresh execution identity is rebound
 * once from the sealed C8 root to the fresh C9 root. The writer, the plan, the
 * manifests, the receiving validator and the selector all read it through the
 * same identity constants, so this fixture owner follows automatically.
 */
const C9_OWNER_ACT =
	"ACT-CLINEMM-CTX-01-C9-BOUNDED-HISTORICAL-SUPERSESSION-AND-NATIVE-CURRENT-CLOSURE-01";
const C9_EVIDENCE_ROOT = `.factory/evidence/${C9_OWNER_ACT}`;
const C6_OWNER_ACT =
	"ACT-CLINEMM-CTX-01-C6-EXECUTABLE-SEGMENT-EVIDENCE-AND-NATIVE-CURRENT-CLOSURE-01";
const C6_EVIDENCE_ROOT = `.factory/evidence/${C6_OWNER_ACT}`;

const sha = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");

// ============================================================================
// Q01 — MANDATORY CLOSURE MUST BIND THE TWO SEGMENT AUTHORITIES
// ============================================================================

const C5_AUTHORITY = "tools/formal-verification/verification/ctx01c5.model-segments.ts";
const C6_AUTHORITY = "tools/formal-verification/verification/ctx01c6.segment-writer.ts";

/** Isolated snapshot repo: every roster input materialised with REAL bytes. */
function withSnapshot(fn: (root: string) => void): void {
	const root = mkdtempSync(join(tmpdir(), "ctx01c7-q01-"));
	try {
		for (const p of [...CTX01C2_ROSTER_PATHS, C5_AUTHORITY, C6_AUTHORITY]) {
			const abs = join(root, p);
			mkdirSync(join(abs, ".."), { recursive: true });
			writeFileSync(abs, `blob:${p}\n`, "utf8");
		}
		fn(root);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

describe("CTX01-C7 Q01 — closure binds the segment authorities", () => {
	it("Q01-RED/A — the fresh roster contains BOTH segment authority paths", () => {
		expect(CTX01C2_ROSTER_PATHS).toContain(C5_AUTHORITY);
		expect(CTX01C2_ROSTER_PATHS).toContain(C6_AUTHORITY);
	});

	it("Q01-RED/B — changing each authority blob CHANGES the closure fingerprint", () => {
		withSnapshot((root) => {
			const before = ctx01c2ReadClosure(root);
			expect(before.failures).toEqual([]);
			const fpBefore = ctx01c2ClosureFingerprint(before.entries);

			// Independently change ONLY the C5 authority blob.
			writeFileSync(join(root, C5_AUTHORITY), "blob:CHANGED-c5\n", "utf8");
			const afterC5 = ctx01c2ReadClosure(root);
			const fpAfterC5 = ctx01c2ClosureFingerprint(afterC5.entries);
			expect(fpAfterC5).not.toBe(fpBefore);

			// Independently change ONLY the C6 authority blob.
			writeFileSync(join(root, C5_AUTHORITY), `blob:${C5_AUTHORITY}\n`, "utf8");
			writeFileSync(join(root, C6_AUTHORITY), "blob:CHANGED-c6\n", "utf8");
			const afterC6 = ctx01c2ReadClosure(root);
			const fpAfterC6 = ctx01c2ClosureFingerprint(afterC6.entries);
			expect(fpAfterC6).not.toBe(fpBefore);
		});
	});

	it("Q01-RED/C — the original 26 roster paths are conserved in the fresh roster", () => {
		// 26 original + the two segment authorities (C7 Q01) + the authoritative
		// C1 successor comparator bound by ACT-CLINEMM-CTX-01-C10 (R01).
		expect(CTX01C2_ROSTER_PATHS.length).toBe(29);
		expect(CTX01C2_ROSTER_PATHS).toContain(
			"tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
		);
		expect(CTX01C2_ROSTER_PATHS).toContain(
			"tools/formal-verification/verification/ctx01c1.production-mutants.ts",
		);
		expect(CTX01C2_ROSTER_PATHS).toContain("apps/vscode/src/sdk/sdk-session-event-coordinator.ts");
		// The frozen historical C1 runner is NEVER removed: it stays bound.
		expect(CTX01C2_ROSTER_PATHS).toContain(
			"tools/formal-verification/verification/ctx01c1.correspondence.ts",
		);
		// The authoritative successor comparator is now bound too.
		expect(CTX01C2_ROSTER_PATHS).toContain(
			"tools/formal-verification/verification/ctx01c5.correspondence.ts",
		);
	});
});

// ============================================================================
// Q02/Q03 — PLAN-TO-ENCLOSING-RECEIPT IDENTITY + FRESH C7 IDENTITY
// ============================================================================

const TOOLCHAIN = {
	dafny: "4.11.0",
	z3: "4.16.0",
	node: "v22.22.3",
	bun: "1.4.4",
	nixpkgsRev: "b".repeat(40),
	flakeLockSha256: "a".repeat(64),
} as const;

const RECEIPT_TOOLS = {
	dafny: TOOLCHAIN.dafny,
	solver_version: TOOLCHAIN.z3,
	solver_kind: "z3",
	node: TOOLCHAIN.node,
} as const;
const RECEIPT_ENV = {
	nixpkgs_rev: TOOLCHAIN.nixpkgsRev,
	flake_lock_sha256: TOOLCHAIN.flakeLockSha256,
} as const;

interface Identity {
	readonly commit: string;
	readonly tree: string;
	readonly subjectId: string;
	readonly scope: string;
	readonly closure: string;
	readonly owner: string;
}

const blobDigest = (p: string): string => sha(`blob:${p}`);
/** The ACTUAL recomputed closure fingerprint of the fixture source inputs. */
const closureFingerprint = (): string =>
	sha(
		CTX01C2_ROSTER_PATHS.map((p) => `${p}\0${blobDigest(p)}\n`)
			.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
			.join(""),
	);

const IDENTITY_A: Identity = {
	commit: "1".repeat(40),
	tree: "2".repeat(40),
	subjectId: CTX01C2_COMPOSED_SUBJECT_ID,
	scope: CTX01C2_COMPOSED_SCOPE,
	closure: closureFingerprint(),
	owner: C9_OWNER_ACT,
};

// A FOREIGN identity whose plan/manifests are internally coherent (they agree
// with each other) but belong to a different commit/tree/closure.
const IDENTITY_B: Identity = {
	commit: "4".repeat(40),
	tree: "5".repeat(40),
	subjectId: CTX01C2_COMPOSED_SUBJECT_ID,
	scope: CTX01C2_COMPOSED_SCOPE,
	closure: "6".repeat(64),
	owner: C9_OWNER_ACT,
};

/** Build a coherent plan for an identity. */
function planFor(id: Identity): Ctx01c5SegmentPlan {
	return ctx01c5BuildPlan({
		executionOwnerAct: id.owner,
		subjectId: id.subjectId,
		scope: id.scope,
		qualifyingCommit: id.commit,
		qualifyingTree: id.tree,
		closureFingerprint: id.closure,
		segments: CTX01C5_DEFAULT_SEGMENT_PARTITION,
	});
}

/** Build a coherent 14/14 schema-2.0.0 segment set for one plan + prefix. */
function segmentFiles(plan: Ctx01c5SegmentPlan, evidenceRoot: string): Map<string, string> {
	const files = new Map<string, string>();
	files.set(`${evidenceRoot}/segment-plan.json`, `${JSON.stringify(plan, null, 2)}\n`);
	for (const seg of plan.segments) {
		const attemptPrefix = `segments/${seg.segmentId}/attempt-1`;
		const art = (name: string, text: string) => {
			const rel = `${attemptPrefix}/${name}`;
			files.set(`${evidenceRoot}/${rel}`, text);
			const bytes = Buffer.from(text, "utf8");
			return {
				relativePath: rel,
				sha256: ctx01c6Sha256Bytes(bytes),
				byteLength: bytes.length,
			};
		};
		const out = art("stdout.log", `raw stdout ${seg.segmentId}\n`);
		const err = art("stderr.log", `raw stderr ${seg.segmentId}\n`);
		const arms = seg.mutantIds.map((id) => ({
			id,
			outcome: "PROOF_DETECTED" as const,
			modelSha256: "c".repeat(64),
			mutationTarget: `clause:${id}`,
			rawStdout: art(`${id}.stdout.log`, `raw stdout ${id}\n`),
			rawStderr: art(`${id}.stderr.log`, `raw stderr ${id}\n`),
			childExit: 0,
			childSignal: null,
			classifiedFromRaw: true,
		}));
		// ACT-CLINEMM-CTX-01-C10 (R02): the mandatory GREEN executable baseline.
		const baseOut = art(
			"baseline.stdout.log",
			"oracle exit: 0\ncorrespondence: compared=95 mismatches=0\nCORRESPONDENCE OK\n",
		);
		const baseErr = art("baseline.stderr.log", "");
		const manifest = ctx01c6BuildSegmentManifest({
			plan,
			segmentId: seg.segmentId,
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
			baseline: {
				oracleSha256: "c".repeat(64),
				translateExit: 0,
				oracleExit: 0,
				runnerExit: 0,
				oracleRows: 95,
				compared: 95,
				mismatches: 0,
				rawStdout: baseOut,
				rawStderr: baseErr,
			},
		});
		files.set(
			`${evidenceRoot}/${attemptPrefix}/manifest.json`,
			`${JSON.stringify(manifest, null, 2)}\n`,
		);
	}
	return files;
}

/** Enclosing receipt body for an identity, with in-root phase artifacts. */
function receiptFor(
	id: Identity,
	outDir: string,
): { text: string; files: Map<string, string> } {
	const files = new Map<string, string>();
	for (const phaseId of CTX01C2_COMPOSED_PHASE_ROSTER) {
		for (const name of (CTX01C2_PHASE_ARTIFACT_FILES as Record<string, readonly string[]>)[
			phaseId
		]!) {
			files.set(`${outDir}/${name}`, `synthetic:${name}\n`);
		}
	}
	const probe = `${JSON.stringify(
		{
			recordedTools: RECEIPT_TOOLS,
			recordedPinnedEnv: RECEIPT_ENV,
			invocationEvidence: { "bun.version": TOOLCHAIN.bun },
			failures: [],
		},
		null,
		2,
	)}\n`;
	files.set(`${outDir}/${CTX01C2_TOOLCHAIN_PROBE_ARTIFACT}`, probe);
	// The native MUTANT_ROSTER phase writes c1-model-mutants.json from the
	// validated aggregate; it must be present BEFORE the digests are derived.
	files.set(
		`${outDir}/c1-model-mutants.json`,
		`${JSON.stringify({ source: "CTX01C6_CONTAINED_MODEL_SEGMENTS", total: 14, detected: 14 }, null, 2)}\n`,
	);
	const artifactsFor = (phaseId: string) =>
		(CTX01C2_PHASE_ARTIFACT_FILES as Record<string, readonly string[]>)[phaseId]!.map((n) => ({
			path: n,
			sha256: sha(files.get(`${outDir}/${n}`) ?? ""),
		}));
	const phases = [...CTX01C2_COMPOSED_PHASE_ROSTER].map((phaseId) => ({
		phaseId,
		status: "PASS",
		exitCode: 0,
		artifacts: artifactsFor(phaseId),
	}));
	phases[0]!.artifacts.push({
		path: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
		sha256: sha(probe),
	});
	const receipt = {
		schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: CTX01C2_COMPOSED_ACT_ID,
		campaignDefinitionAct: CTX01C2_COMPOSED_ACT_ID,
		executionOwnerAct: id.owner,
		subject: { id: id.subjectId, scope: id.scope },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: CTX01C2_FINAL_PHASE_ID,
		invocation: {
			runner: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
			startedAt: "2027-01-01T00:00:00.000Z",
			argv: ["--ref", id.commit, "--out-dir", outDir],
		},
		qualifyingSubject: {
			requestedRef: id.commit,
			head: id.commit,
			tree: id.tree,
			headAfter: id.commit,
			treeAfter: id.tree,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
			unexpectedEntries: [],
		},
		sourceInputs: {
			before: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: blobDigest(p) })),
			after: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: blobDigest(p) })),
			drift: [],
			failures: [],
			closureFingerprintBefore: id.closure,
			closureFingerprintAfter: id.closure,
		},
		recordedTools: { ...RECEIPT_TOOLS },
		recordedPinnedEnv: { ...RECEIPT_ENV },
		toolchain: {
			probeArtifact: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
			probeArtifactSha256: sha(probe),
			conservedBeforeAfter: true,
			invocationEvidence: { "bun.version": TOOLCHAIN.bun },
		},
		phases,
	};
	return { text: `${JSON.stringify(receipt, null, 2)}\n`, files };
}

function provenanceFor(id: Identity): Ctx01c2ComposedProvenance {
	return {
		resolveTree: (commit) => (commit === id.commit ? id.tree : null),
		readBlobSha256: (commit, path) => {
			if (commit !== id.commit) return null;
			if (path === CTX01C2_FLAKE_LOCK_PATH) return TOOLCHAIN.flakeLockSha256;
			return CTX01C2_ROSTER_PATHS.includes(path) ? blobDigest(path) : null;
		},
		readBlobText: () => null,
	};
}

/** A real view over an in-memory file map (SYNTHETIC_REAL, no node:fs). */
function viewOf(files: Map<string, string>): Ctx01c2ComposedEvidenceView {
	return {
		readText: (rel) => files.get(rel) ?? null,
		sha256: (rel) => {
			const t = files.get(rel);
			return t === undefined ? null : sha(t);
		},
	};
}

function parse(
	text: string,
	files: Map<string, string>,
	id: Identity,
	expectedOwner: string,
): Ctx01c2ComposedParseResult {
	return parseCtx01c2ComposedReceipt(text, {
		evidence: viewOf(files),
		provenance: provenanceFor(id),
		expectedExecutionOwnerAct: expectedOwner,
		confinedEvidenceRoot: C9_EVIDENCE_ROOT,
	});
}

const codesOf = (r: Ctx01c2ComposedParseResult): string[] =>
	r.acceptanceReasons.map((x) => x.code);

/**
 * The enclosing receipt for identity A + the C7 segment evidence for the
 * supplied segment identity. The phase artifacts stay bound to identity A.
 */
function coherentCandidate(segIdentity: Identity): {
	text: string;
	files: Map<string, string>;
} {
	const outDir = `${C9_EVIDENCE_ROOT}/native/invocation-fixture`;
	const { text, files } = receiptFor(IDENTITY_A, outDir);
	const plan = planFor(segIdentity);
	for (const [k, v] of segmentFiles(plan, C9_EVIDENCE_ROOT)) files.set(k, v);
	// The recorded c1-model-mutants.json as the native MUTANT_ROSTER writes it
	// from the validated aggregate: 14 total, 14 detected.
	files.set(
		`${outDir}/c1-model-mutants.json`,
		`${JSON.stringify({ source: "CTX01C6_CONTAINED_MODEL_SEGMENTS", total: 14, detected: 14 }, null, 2)}\n`,
	);
	return { text, files };
}

describe("CTX01-C7 Q02 — plan identity is bound to the enclosing receipt", () => {
	it("Q02-POS — a coherent fixture for the SAME identity is accepted", () => {
		const { text, files } = coherentCandidate(IDENTITY_A);
		const parsed = parse(text, files, IDENTITY_A, IDENTITY_A.owner);
		expect(codesOf(parsed)).toEqual([]);
		expect(parsed.acceptanceValid).toBe(true);
	});

	it("Q02-RED — a self-consistent FOREIGN commit/tree/closure segment set is REFUSED", () => {
		// The enclosing receipt stays valid for identity A; ONLY the segment
		// plan/manifests/raw bytes come from identity B (coherent within itself).
		const { text, files } = coherentCandidate(IDENTITY_B);
		const parsed = parse(text, files, IDENTITY_A, IDENTITY_A.owner);
		expect(parsed.acceptanceValid).toBe(false);
		expect(
			codesOf(parsed).some((c) =>
				/SEGMENT_PLAN_(IDENTITY|COMMIT|TREE|CLOSURE|SUBJECT|SCOPE)_MISMATCH/.test(c),
			),
		).toBe(true);
	});

	it("Q02-RED — a foreign measured TOOLCHAIN in the segments is REFUSED", () => {
		const { text, files } = coherentCandidate(IDENTITY_A);
		const plan = planFor(IDENTITY_A);
		const seg = plan.segments[0]!;
		const manifestPath = `${C9_EVIDENCE_ROOT}/segments/${seg.segmentId}/attempt-1/manifest.json`;
		const manifest = JSON.parse(files.get(manifestPath)!) as Record<string, unknown>;
		manifest.toolchainBefore = { ...TOOLCHAIN, dafny: "9.9.9" };
		manifest.toolchainAfter = { ...TOOLCHAIN, dafny: "9.9.9" };
		files.set(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
		const parsed = parse(text, files, IDENTITY_A, IDENTITY_A.owner);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codesOf(parsed).some((c) => /SEGMENT_TOOLCHAIN_MISMATCH/.test(c))).toBe(true);
	});
});

describe("CTX01-C9 Q03 — one fresh C9 execution identity (C8 and C7 sealed historical)", () => {
	it("Q03/A — the writer, the receiver and the family share ONE fresh C9 owner/root", () => {
		expect(CTX01C2_EXECUTION_OWNER_ACT_ID).toBe(C9_OWNER_ACT);
		expect(CTX01C2_COMPOSED_EVIDENCE_ROOT).toBe(C9_EVIDENCE_ROOT);
		// The C8 identity is SEALED historical: it is retained and diagnosable but
		// is never the fresh write root.
		expect(CTX01C2_HISTORICAL_C8_EXECUTION_OWNER_ACT_ID).toBe(C8_OWNER_ACT);
		expect(CTX01C2_HISTORICAL_C8_COMPOSED_EVIDENCE_ROOT).toBe(C8_EVIDENCE_ROOT);
		expect(CTX01C2_EXECUTION_OWNER_ACT_ID).not.toBe(C8_OWNER_ACT);
		expect(ctx01c6ExecutionOwnerAct()).toBe(CTX01C2_EXECUTION_OWNER_ACT_ID);
		expect(ctx01c6EvidenceRoot()).toBe(CTX01C2_COMPOSED_EVIDENCE_ROOT);
		expect(ctx01c6SubjectId()).toBe(CTX01C2_COMPOSED_SUBJECT_ID);
		expect(ctx01c6Scope()).toBe(CTX01C2_COMPOSED_SCOPE);
	});

	it("Q03/B — the fresh C8 root is NOT a historical C7/C6 destination", () => {
		expect(ctx01c6EvidenceRoot()).not.toBe(C7_EVIDENCE_ROOT);
		expect(CTX01C2_COMPOSED_EVIDENCE_ROOT).not.toBe(C7_EVIDENCE_ROOT);
		expect(ctx01c6EvidenceRoot()).not.toBe(C6_EVIDENCE_ROOT);
		expect(CTX01C2_COMPOSED_EVIDENCE_ROOT).not.toBe(C6_EVIDENCE_ROOT);
	});

	it("Q03/C — the C7 execution identity is retained as a SEALED historical root", () => {
		// The C7 context stays diagnosable but is never the fresh write root:
		// its failed plan binds the OLD qualifying subject and cannot be
		// rebound, promoted or manually migrated into fresh C8 acceptance.
		expect(CTX01C2_HISTORICAL_C7_EXECUTION_OWNER_ACT_ID).toBe(C7_OWNER_ACT);
		expect(CTX01C2_HISTORICAL_C7_COMPOSED_EVIDENCE_ROOT).toBe(C7_EVIDENCE_ROOT);
		expect(CTX01C2_HISTORICAL_C7_EXECUTION_OWNER_ACT_ID).not.toBe(
			CTX01C2_EXECUTION_OWNER_ACT_ID,
		);
	});
});
