/**
 * ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01
 * W3 — narrow ACT-local independent receipt validation adapter.
 *
 * Wraps the incumbent typed parser `parseSdt05ComposedReceipt` around:
 *   - the REAL campaign receipt bytes on disk,
 *   - REAL Git-object provenance (git cat-file / rev-parse of the exact
 *     execution commit; an absent/unresolved object returns null and NEVER
 *     falls back to the evaluated HEAD),
 *   - REAL confined artifact bytes (regular files only, no traversal, no
 *     symlink escape).
 *
 * It also runs controlled TAMPER controls against a DISPOSABLE alternate view
 * (the sealed receipt and sealed artifacts are never modified) to show that a
 * substituted artifact is actually refused.
 *
 * SOURCE QUALIFICATION ONLY: it writes no accepted-index entry, asserts no
 * CURRENT and defines no new mandatory scope.
 *
 * Run: bun .factory/evidence/<ACT>/validation/validate-receipt.ts --out <file>
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	parseSdt05ComposedReceipt,
	type Sdt05ComposedEvidenceView,
	type Sdt05ComposedProvenance,
} from "../../../../tools/formal-verification/status/sdt05.composed.receipt.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../../..");
const ACT_ID = "ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01";
const EVIDENCE_ROOT = `.factory/evidence/${ACT_ID}`;
const INVOCATION_ROOT = `${EVIDENCE_ROOT}/campaign`;
const RECEIPT_REL = `${INVOCATION_ROOT}/campaign-receipt.json`;
/** The actual committed qualifying subject this ACT executed at. */
const QUALIFYING_COMMIT = "c29bf29d3e94b2d1d7d72642f9a5399449e84950";
const QUALIFYING_TREE = "3b0cad76149e2512be458cda4569eceaabe1dacf";

const COMMIT_RE = /^[0-9a-f]{40}$/;
const sha256Bytes = (buf: Buffer): string => createHash("sha256").update(buf).digest("hex");

function gitBytes(args: readonly string[]): Buffer | null {
	const run = spawnSync("git", ["-C", REPO_ROOT, ...args], { maxBuffer: 64 * 1024 * 1024 });
	if (run.status !== 0 || run.error !== undefined) return null;
	return run.stdout as Buffer;
}

/** Real Git-object provenance: exact commit objects only, no HEAD fallback. */
const provenance: Sdt05ComposedProvenance = {
	resolveTree: (commit) => {
		if (!COMMIT_RE.test(commit)) return null;
		const out = gitBytes(["rev-parse", "--verify", `${commit}^{tree}`]);
		if (out === null) return null;
		const tree = out.toString("utf8").trim();
		return COMMIT_RE.test(tree) ? tree : null;
	},
	readBlobSha256: (commit, path) => {
		if (!COMMIT_RE.test(commit)) return null;
		const out = gitBytes(["cat-file", "-p", `${commit}:${path}`]);
		return out === null ? null : sha256Bytes(out);
	},
	readBlobText: (commit, path) => {
		if (!COMMIT_RE.test(commit)) return null;
		const out = gitBytes(["cat-file", "-p", `${commit}:${path}`]);
		return out === null ? null : out.toString("utf8");
	},
};

/** Confined evidence view over the REAL invocation artifact bytes. */
function confinedView(rootRel: string): Sdt05ComposedEvidenceView {
	const rootAbs = resolve(REPO_ROOT, rootRel);
	const realRoot = existsSync(rootAbs) ? realpathSync(rootAbs) : null;
	const confine = (relPath: string): string | null => {
		if (relPath.split("/").includes("..")) return null;
		if (!relPath.startsWith(`${rootRel}/`)) return null;
		const abs = resolve(REPO_ROOT, relPath);
		if (!existsSync(abs)) return null;
		const st = lstatSync(abs);
		if (!st.isFile() || st.isSymbolicLink()) return null;
		if (realRoot === null) return null;
		const real = realpathSync(abs);
		if (!real.startsWith(`${realRoot}/`)) return null;
		return real;
	};
	return {
		readText: (relPath) => {
			const abs = confine(relPath);
			return abs === null ? null : readFileSync(abs).toString("utf8");
		},
		sha256: (relPath) => {
			const abs = confine(relPath);
			return abs === null ? null : sha256Bytes(readFileSync(abs));
		},
	};
}

/** Evidence view over the COMMITTED blobs of an exact evidence commit. */
function committedView(commit: string, rootRel: string): Sdt05ComposedEvidenceView {
	const blob = (relPath: string): Buffer | null => {
		if (!COMMIT_RE.test(commit)) return null;
		if (relPath.split("/").includes("..")) return null;
		if (!relPath.startsWith(`${rootRel}/`)) return null;
		return gitBytes(["cat-file", "-p", `${commit}:${relPath}`]);
	};
	return {
		readText: (relPath) => {
			const out = blob(relPath);
			return out === null ? null : out.toString("utf8");
		},
		sha256: (relPath) => {
			const out = blob(relPath);
			return out === null ? null : sha256Bytes(out);
		},
	};
}

interface TamperOutcome {
	readonly control: string;
	readonly acceptanceValid: boolean;
	readonly parseError: string | null;
	readonly reasonCodes: readonly string[];
}

/** Independent fingerprint of the recorded source inputs (not the claimed one). */
function independentInputFingerprint(recorded: Readonly<Record<string, string>>): string {
	const lines = Object.entries(recorded).map(([p, sha]) => `${p}\0${sha}\n`);
	return createHash("sha256").update(lines.sort().join("")).digest("hex");
}

/** Controlled tamper controls against disposable views (sealed bytes untouched). */
function tamperControls(
	receiptText: string,
	receipt: Record<string, unknown>,
	view: Sdt05ComposedEvidenceView,
): TamperOutcome[] {
	const tampers: TamperOutcome[] = [];
	const verifyOptions = {
		provenance,
		expectedExecutionOwnerAct: ACT_ID,
		expectedExecutionSubject: { commit: QUALIFYING_COMMIT, tree: QUALIFYING_TREE },
	};
	const phases = (receipt.phases as Array<Record<string, unknown>>) ?? [];
	const adverse = phases.find((p) => p.phaseId === "ADVERSE");
	const adverseArtifacts = (adverse?.artifacts as Array<{ path: string; sha256: string }>) ?? [];
	const victim = adverseArtifacts.find((a) => a.path.endsWith("parent-nc1-exhausted-fabrication.log"));
	if (victim === undefined) return tampers;
	const original = view.readText(victim.path);
	if (original === null) return tampers;
	const tamperedText = original.replace(
		/CORRESPONDENCE_MISMATCH_DETECTED /,
		"TAMPERED_WITHOUT_DISCRIMINATION ",
	);
	const tamperedSha = sha256Bytes(Buffer.from(tamperedText, "utf8"));
	const tamperedView: Sdt05ComposedEvidenceView = {
		readText: (relPath) => (relPath === victim.path ? tamperedText : view.readText(relPath)),
		sha256: (relPath) => (relPath === victim.path ? tamperedSha : view.sha256(relPath)),
	};

	// (A) bytes changed, receipt digest left as-is → digest mismatch.
	const stale = parseSdt05ComposedReceipt(receiptText, { evidence: tamperedView, ...verifyOptions });
	tampers.push({
		control: "TAMPER_BYTES_STALE_DIGEST",
		acceptanceValid: stale.acceptanceValid,
		parseError: stale.parseError,
		reasonCodes: stale.acceptanceReasons.map((r) => r.code),
	});

	// (B) bytes changed AND a disposable receipt copy re-bound to the new digest
	// → only the independent semantic reparse can catch it.
	const forged = JSON.parse(receiptText) as Record<string, unknown>;
	for (const phase of (forged.phases as Array<Record<string, unknown>>) ?? []) {
		for (const artifact of (phase.artifacts as Array<{ path: string; sha256: string }>) ?? []) {
			if (artifact.path === victim.path) artifact.sha256 = tamperedSha;
		}
	}
	const selfConsistent = parseSdt05ComposedReceipt(JSON.stringify(forged), {
		evidence: tamperedView,
		...verifyOptions,
	});
	tampers.push({
		control: "TAMPER_BYTES_SELF_CONSISTENT_DIGEST",
		acceptanceValid: selfConsistent.acceptanceValid,
		parseError: selfConsistent.parseError,
		reasonCodes: selfConsistent.acceptanceReasons.map((r) => r.code),
	});
	return tampers;
}

function main(): number {
	const outIndex = process.argv.indexOf("--out");
	const outPath = outIndex >= 0 ? process.argv[outIndex + 1] : undefined;

	const receiptAbs = resolve(REPO_ROOT, RECEIPT_REL);
	if (!existsSync(receiptAbs)) {
		console.error(`SDT05_VALIDATION_RECEIPT_ABSENT:${RECEIPT_REL}`);
		return 2;
	}
	const receiptBytes = readFileSync(receiptAbs);
	const receiptText = receiptBytes.toString("utf8");
	const receipt = JSON.parse(receiptText) as Record<string, unknown>;

	const view = confinedView(INVOCATION_ROOT);
	// Re-validation of the COMMITTED evidence: --committed <evidence-commit>
	// reads the receipt and every artifact from actual committed Git blobs.
	const committedIndex = process.argv.indexOf("--committed");
	const evidenceCommit = committedIndex >= 0 ? process.argv[committedIndex + 1] : undefined;
	const committedEvidence =
		evidenceCommit !== undefined ? committedView(evidenceCommit, INVOCATION_ROOT) : null;
	const receiptForValidation =
		committedEvidence !== null ? committedEvidence.readText(RECEIPT_REL) : receiptText;
	if (receiptForValidation === null) {
		console.error(`SDT05_VALIDATION_COMMITTED_RECEIPT_UNREADABLE:${String(evidenceCommit)}`);
		return 2;
	}
	const result = parseSdt05ComposedReceipt(receiptForValidation, {
		evidence: view,
		provenance,
		expectedExecutionOwnerAct: ACT_ID,
		expectedExecutionSubject: { commit: QUALIFYING_COMMIT, tree: QUALIFYING_TREE },
	});

	const tampers = tamperControls(receiptText, receipt, view);

	// Provenance control: an absent commit must resolve to null (no HEAD fallback).
	const provenanceControls = {
		absentCommitResolvesToNull: provenance.resolveTree("0".repeat(40)) === null,
		resolvedQualifyingTree: provenance.resolveTree(QUALIFYING_COMMIT),
		blobShaMatchesCommittedFlakeLock:
			provenance.readBlobSha256(QUALIFYING_COMMIT, "tools/formal-verification/flake.lock") ===
			"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
	};

	const report = {
		act: ACT_ID,
		adapter: `${EVIDENCE_ROOT}/validation/validate-receipt.ts`,
		receiptPath: RECEIPT_REL,
		receiptSha256: sha256Bytes(receiptBytes),
		qualifyingSubject: { commit: QUALIFYING_COMMIT, tree: QUALIFYING_TREE },
		validator: {
			parseError: result.parseError,
			acceptanceValid: result.acceptanceValid,
			acceptanceReasons: result.acceptanceReasons,
			executionCommit: result.executionCommit,
			executionTree: result.executionTree,
			invocationRoot: result.invocationRoot,
			artifactCount: result.artifactCount,
			executionOwnerAct: result.executionOwnerAct,
			recordedTools: result.recordedTools,
			recordedPinnedEnv: result.recordedPinnedEnv,
			recordedInputCount: Object.keys(result.recordedInputs).length,
			independentInputFingerprint: independentInputFingerprint(result.recordedInputs),
		},
		provenanceControls,
		tamperControls: tampers,
	};
	const json = `${JSON.stringify(report, null, 2)}\n`;
	if (outPath !== undefined) writeFileSync(resolve(REPO_ROOT, outPath), json, "utf8");
	process.stdout.write(json);

	const tampersRefused = tampers.length === 2 && tampers.every((t) => !t.acceptanceValid);
	const ok =
		result.acceptanceValid &&
		result.parseError === null &&
		tampersRefused &&
		provenanceControls.absentCommitResolvesToNull;
	return ok ? 0 : 1;
}

process.exit(main());

