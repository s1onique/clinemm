// ACT-CLINEMM-CTX-01-C5-BOUNDED-SEGMENT-QUALIFICATION-AND-NATIVE-CURRENT-CLOSURE-01
//
// B04 — CHEAP CANDIDATE-HANDOFF DISCRIMINATOR (qualification-only).
//
// The CTX campaign runner records each phase artifact by its BARE filename
// (`writeArtifact(outRoot, name, text)` returns `{ path: name }`), while the
// typed parser re-reads the ACTUAL bytes at `${invocationRoot}/${requiredFile}`.
// The shared candidate-evidence overlay in `selective-requalify.ts` keys the
// overlaid bytes by `normalizeRelativePath(artifact.path)` — a repo-root
// relative path — so a BARE CTX filename becomes a repo-root lookup that does
// not exist. These controls drive the REAL typed parser through a REAL
// `FixtureSnapshot` (the same overlay mechanism the candidate path uses) to
// establish whether the candidate snapshot can actually observe CTX bytes.
//
// SYNTHETIC_REAL: the ACTUAL parser and the ACTUAL overlay mechanism over a
// SYNTHETIC receipt. This is NOT qualification evidence and publishes nothing.
import { createHash } from "node:crypto";
import { describe, expect, it } from "bun:test";
import { FixtureSnapshot, composedEvidenceView } from "./freshness-status.ts";
import {
	CTX01C2_PHASE_ARTIFACT_FILES,
	parseCtx01c2ComposedReceipt,
	type Ctx01c2ComposedEvidenceView,
	type Ctx01c2ComposedParseResult,
	type Ctx01c2ComposedProvenance,
} from "./ctx01c2.composed.receipt.ts";
import {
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
	CTX01C2_ROSTER_PATHS,
	CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
} from "../verification/ctx01c2.composed.campaign.ts";
import {
	ctx01c7CoherentSegmentEvidence,
	ctx01c7RecordedModelRowsJson,
} from "./ctx01c7.segment-fixture.ts";

const sha256Text = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");

const COMMIT = "1".repeat(40);
const TREE = "2".repeat(40);
const OUT_DIR = `${CTX01C2_COMPOSED_EVIDENCE_ROOT}/c5-b04-control-fixture`;
const LOCK_SHA = "a".repeat(64);
const NIXPKGS_REV = "b".repeat(40);

const VALID_TOOLS = {
	dafny: "4.11.0",
	solver_version: "4.16.0",
	solver_kind: "z3",
	node: "22.22.3",
} as const;
const VALID_ENV = { nixpkgs_rev: NIXPKGS_REV, flake_lock_sha256: LOCK_SHA } as const;

const blobDigest = (path: string): string => sha256Text(`blob:${path}`);
const closureFingerprint = (paths: readonly string[]): string => {
	const lines = paths
		.map((p) => `${p}\0${blobDigest(p)}\n`)
		.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
	return sha256Text(lines.join(""));
};

/** The artifact bodies the fixture "run" produced, keyed by BARE filename. */
function artifactBodies(): Map<string, string> {
	const bodies = new Map<string, string>();
	for (const phaseId of CTX01C2_COMPOSED_PHASE_ROSTER) {
		for (const name of (CTX01C2_PHASE_ARTIFACT_FILES as Record<string, readonly string[]>)[
			phaseId
		]!) {
			bodies.set(name, `synthetic:${name}\n`);
		}
	}
	// ACT-CLINEMM-CTX-01-C7: the native MUTANT_ROSTER records the validated
	// aggregate (14/14); a fresh C7 acceptance requires it plus coherent segment
	// evidence (held fixed in `candidateEvidenceView`).
	bodies.set("c1-model-mutants.json", ctx01c7RecordedModelRowsJson());
	bodies.set(
		CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
		`${JSON.stringify(
			{
				recordedTools: VALID_TOOLS,
				recordedPinnedEnv: VALID_ENV,
				invocationEvidence: { "dafny.output": "Dafny 4.11.0" },
				failures: [],
			},
			null,
			2,
		)}\n`,
	);
	return bodies;
}

/** Build the receipt text exactly as the CTX runner emits it (BARE paths). */
function receiptText(): string {
	const bodies = artifactBodies();
	const artifactsFor = (phaseId: string) =>
		(CTX01C2_PHASE_ARTIFACT_FILES as Record<string, readonly string[]>)[phaseId]!.map((name) => ({
			path: name,
			sha256: sha256Text(bodies.get(name) ?? ""),
		}));
	const phases = [...CTX01C2_COMPOSED_PHASE_ROSTER].map((phaseId) => ({
		phaseId,
		status: "PASS",
		exitCode: 0,
		artifacts: artifactsFor(phaseId),
	}));
	// The probe artifact is bound into the FIRST required phase (as the runner
	// does) so the parser genuinely re-reads it.
	phases[0]!.artifacts.push({
		path: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
		sha256: sha256Text(bodies.get(CTX01C2_TOOLCHAIN_PROBE_ARTIFACT) ?? ""),
	});
	const receipt = {
		schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: CTX01C2_COMPOSED_ACT_ID,
		campaignDefinitionAct: CTX01C2_COMPOSED_ACT_ID,
		executionOwnerAct: CTX01C2_EXECUTION_OWNER_ACT_ID,
		subject: { id: CTX01C2_COMPOSED_SUBJECT_ID, scope: CTX01C2_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: CTX01C2_FINAL_PHASE_ID,
		invocation: {
			runner: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
			startedAt: "2027-01-01T00:00:00.000Z",
			argv: ["--ref", COMMIT, "--out-dir", OUT_DIR],
		},
		qualifyingSubject: {
			requestedRef: COMMIT,
			head: COMMIT,
			tree: TREE,
			headAfter: COMMIT,
			treeAfter: TREE,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
			unexpectedEntries: [],
		},
		sourceInputs: {
			before: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: blobDigest(p) })),
			after: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: blobDigest(p) })),
			drift: [],
			failures: [],
			closureFingerprintBefore: closureFingerprint(CTX01C2_ROSTER_PATHS),
			closureFingerprintAfter: closureFingerprint(CTX01C2_ROSTER_PATHS),
		},
		recordedTools: { ...VALID_TOOLS },
		recordedPinnedEnv: { ...VALID_ENV },
		toolchain: {
			probeArtifact: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
			probeArtifactSha256: sha256Text(bodies.get(CTX01C2_TOOLCHAIN_PROBE_ARTIFACT) ?? ""),
			conservedBeforeAfter: true,
			invocationEvidence: { "bun.executable": "/fixture/bun", "bun.version": "1.4.4" },
		},
		phases,
	};
	return `${JSON.stringify(receipt, null, 2)}\n`;
}

const provenance: Ctx01c2ComposedProvenance = {
	resolveTree: (commit) => (commit === COMMIT ? TREE : null),
	readBlobSha256: (commit, path) => {
		if (commit !== COMMIT) return null;
		if (path === CTX01C2_FLAKE_LOCK_PATH) return LOCK_SHA;
		return CTX01C2_ROSTER_PATHS.includes(path) ? blobDigest(path) : null;
	},
	readBlobText: () => null,
};

/**
 * The candidate overlay exactly as `selective-requalify.ts` builds it: the
 * evidence bytes are keyed by the repository-relative KEY the overlay computes
 * from the recorded `artifact.path`, and are read from the working tree.
 *
 * `keyOf` models `normalizeRelativePath(artifact.path)`:
 *   - current shared behaviour: `(bare) => bare`  (a repo-root relative key)
 *   - corrected CTX behaviour:  `(bare) => `${OUT_DIR}/${bare}``
 */
function candidateEvidenceView(
	keyOf: (artifactPath: string) => string | null,
): Ctx01c2ComposedEvidenceView {
	const bodies = artifactBodies();
	const overrides: Record<string, { replaceText: string }> = {};
	for (const [bare, text] of bodies) {
		const key = keyOf(bare);
		if (key !== null) overrides[key] = { replaceText: text };
	}
	// ACT-CLINEMM-CTX-01-C7 (Q03): a FRESH C7 acceptance requires coherent
	// segment evidence at the canonical ACT root. It is held FIXED here so this
	// control still discriminates ONLY the B04 artifact-path handoff.
	for (const [key, text] of ctx01c7CoherentSegmentEvidence({
		evidenceRoot: CTX01C2_COMPOSED_EVIDENCE_ROOT,
		ownerAct: CTX01C2_EXECUTION_OWNER_ACT_ID,
		subjectId: CTX01C2_COMPOSED_SUBJECT_ID,
		scope: CTX01C2_COMPOSED_SCOPE,
		qualifyingCommit: COMMIT,
		qualifyingTree: TREE,
		closureFingerprint: closureFingerprint(CTX01C2_ROSTER_PATHS),
		toolchain: {
			dafny: VALID_TOOLS.dafny,
			z3: VALID_TOOLS.solver_version,
			node: VALID_TOOLS.node,
			bun: "1.4.4",
			nixpkgsRev: NIXPKGS_REV,
			flakeLockSha256: LOCK_SHA,
		},
	})) {
		overrides[key] = { replaceText: text };
	}
	const snapshot = new FixtureSnapshot(null, overrides);
	return composedEvidenceView(snapshot);
}

function parse(text: string, evidence: Ctx01c2ComposedEvidenceView): Ctx01c2ComposedParseResult {
	return parseCtx01c2ComposedReceipt(text, { evidence, provenance });
}

const codes = (r: Ctx01c2ComposedParseResult): string[] => r.acceptanceReasons.map((x) => x.code);

describe("CTX01-C5 B04 — candidate artifact-path handoff discriminator", () => {
	it("B04-RED — bare-name overlay keys (current selective-requalify behaviour) are NOT observable by the typed parser", () => {
		// This mirrors `normalizeRelativePath(artifact.path)` over a BARE name:
		// the overlay key is the bare filename, NOT `<invocationRoot>/<name>`.
		const evidence = candidateEvidenceView((bare) => bare);
		const parsed = parse(receiptText(), evidence);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codes(parsed)).toContain("CTX01C2_PHASE_ARTIFACT_UNREADABLE");
	});

	it("B04-GREEN — invocation-root-prefixed overlay keys are observable and yield a valid acceptance", () => {
		const evidence = candidateEvidenceView((bare) => `${OUT_DIR}/${bare}`);
		const parsed = parse(receiptText(), evidence);
		expect(codes(parsed)).not.toContain("CTX01C2_PHASE_ARTIFACT_UNREADABLE");
		expect(parsed.acceptanceValid).toBe(true);
	});

	it("B04-NEG — a repo-root decoy at the bare name never satisfies the invocation-root read", () => {
		// A decoy file placed at the repo root under the bare name must not make
		// the receipt readable: the parser only reads the invocation root.
		const evidence = candidateEvidenceView((bare) => bare);
		const parsed = parse(receiptText(), evidence);
		expect(codes(parsed)).toContain("CTX01C2_PHASE_ARTIFACT_UNREADABLE");
		expect(parsed.acceptanceValid).toBe(false);
	});
});
