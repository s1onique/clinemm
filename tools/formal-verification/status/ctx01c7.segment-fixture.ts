// ACT-CLINEMM-CTX-01-C7 — SHARED COHERENT SEGMENT-EVIDENCE FIXTURE.
//
// SYNTHETIC_REAL: real contract builders over synthetic bytes. It exists so
// the incumbent CTX receipt controls (C4 toolchain discriminators, C5 B04
// handoff control) can hold the SEGMENT condition fixed while they isolate the
// condition each control owns. It publishes nothing and executes no Dafny.
import { createHash } from "node:crypto";
import {
	CTX01C5_DEFAULT_SEGMENT_PARTITION,
	ctx01c5BuildPlan,
	ctx01c6BuildSegmentManifest,
	ctx01c6Sha256Bytes,
} from "../verification/ctx01c5.model-segments.ts";

const sha = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");

export interface Ctx01c7SegmentFixtureIdentity {
	readonly evidenceRoot: string;
	readonly ownerAct: string;
	readonly subjectId: string;
	readonly scope: string;
	readonly qualifyingCommit: string;
	readonly qualifyingTree: string;
	readonly closureFingerprint: string;
	readonly toolchain: {
		readonly dafny: string;
		readonly z3: string;
		readonly node: string;
		readonly bun: string;
		readonly nixpkgsRev: string;
		readonly flakeLockSha256: string;
	};
}

/**
 * The exact segment evidence the CTX receiving parser reads, keyed by the
 * repo-relative path the parser asks for: the frozen plan, every segment's
 * accepted attempt manifest and every raw artifact it binds.
 */
export function ctx01c7CoherentSegmentEvidence(
	id: Ctx01c7SegmentFixtureIdentity,
): Map<string, string> {
	const files = new Map<string, string>();
	const plan = ctx01c5BuildPlan({
		executionOwnerAct: id.ownerAct,
		subjectId: id.subjectId,
		scope: id.scope,
		qualifyingCommit: id.qualifyingCommit,
		qualifyingTree: id.qualifyingTree,
		closureFingerprint: id.closureFingerprint,
		segments: CTX01C5_DEFAULT_SEGMENT_PARTITION,
	});
	files.set(`${id.evidenceRoot}/segment-plan.json`, `${JSON.stringify(plan, null, 2)}\n`);
	for (const seg of plan.segments) {
		const attemptRel = `segments/${seg.segmentId}/attempt-1`;
		const art = (name: string, text: string) => {
			const rel = `${attemptRel}/${name}`;
			files.set(`${id.evidenceRoot}/${rel}`, text);
			const bytes = Buffer.from(text, "utf8");
			return {
				relativePath: rel,
				sha256: ctx01c6Sha256Bytes(bytes),
				byteLength: bytes.length,
			};
		};
		const out = art("campaign.stdout.bin", `raw stdout ${seg.segmentId}\n`);
		const err = art("campaign.stderr.bin", `raw stderr ${seg.segmentId}\n`);
		const arms = seg.mutantIds.map((mutantId) => ({
			id: mutantId,
			outcome: "PROOF_DETECTED" as const,
			modelSha256: "c".repeat(64),
			mutationTarget: `clause:${mutantId}`,
			rawStdout: art(`raw/${mutantId}.stdout.bin`, `raw stdout ${mutantId}\n`),
			rawStderr: art(`raw/${mutantId}.stderr.bin`, `raw stderr ${mutantId}\n`),
			childExit: 0,
			childSignal: null,
			classifiedFromRaw: true,
		}));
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
			toolchainBefore: id.toolchain,
			toolchainAfter: id.toolchain,
			rawStdout: out,
			rawStderr: err,
			arms,
		});
		files.set(
			`${id.evidenceRoot}/${attemptRel}/manifest.json`,
			`${JSON.stringify(manifest, null, 2)}\n`,
		);
	}
	return files;
}

/** The recorded `c1-model-mutants.json` the native MUTANT_ROSTER phase writes. */
export function ctx01c7RecordedModelRowsJson(): string {
	return `${JSON.stringify(
		{ source: "CTX01C6_CONTAINED_MODEL_SEGMENTS", total: 14, detected: 14 },
		null,
		2,
	)}\n`;
}

/** Convenience: a coherent evidence view over an exact-path text map. */
export function ctx01c7ExactPathView(
	texts: ReadonlyMap<string, string>,
): {
	readText(rel: string): string | null;
	sha256(rel: string): string | null;
} {
	return {
		readText: (rel) => texts.get(rel) ?? null,
		sha256: (rel) => {
			const t = texts.get(rel);
			return t === undefined ? null : sha(t);
		},
	};
}
