/**
 * ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01
 *
 * NARROW INDEPENDENT VALIDATION ADAPTER (evidence-only, read-only).
 *
 * It never executes the runner and never trusts a top-level verdict: it feeds
 * the real receipt + ACTUAL artifact bytes to the typed family validator in two
 * INDEPENDENT views —
 *   WORKTREE  : the files as they exist on disk;
 *   COMMITTED : the bytes read from the immutable Git execution subject
 *               (`git show <commit>:<path>`), never the working copy;
 * plus temp-copy tamper controls that never edit the sealed raw bytes.
 *
 * Run with: bun <this file> <commit> <tree>
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	parseSdt02ComposedReceipt,
	type Sdt02ComposedEvidenceView,
	type Sdt02ComposedProvenance,
} from "../../../tools/formal-verification/status/sdt02.composed.receipt.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const ROOT_REL = ".factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01/campaign";
const sha = (text: string): string => createHash("sha256").update(text).digest("hex");

const git = (args: readonly string[]): string =>
	execFileSync("git", [...args], { cwd: REPO, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

function gitProvenance(commit: string, tree: string): Sdt02ComposedProvenance {
	return {
		resolveTree: (c) => {
			try {
				return git(["rev-parse", `${c}^{tree}`]).trim();
			} catch {
				return null;
			}
		},
		readBlobSha256: (c, path) => {
			try {
				return sha(git(["show", `${c}:${path}`]));
			} catch {
				return null;
			}
		},
		readBlobText: (c, path) => {
			try {
				return git(["show", `${c}:${path}`]);
			} catch {
				return null;
			}
		},
	};
}

function worktreeEvidence(): Sdt02ComposedEvidenceView {
	return {
		readText: (rel) => {
			const abs = join(REPO, rel);
			return existsSync(abs) ? readFileSync(abs, "utf8") : null;
		},
		sha256: (rel) => {
			const abs = join(REPO, rel);
			return existsSync(abs) ? sha(readFileSync(abs, "utf8")) : null;
		},
	};
}

function committedEvidence(commit: string): Sdt02ComposedEvidenceView {
	const cache = new Map<string, string | null>();
	const text = (rel: string): string | null => {
		if (cache.has(rel)) return cache.get(rel)!;
		let value: string | null = null;
		try {
			value = git(["show", `${commit}:${rel}`]);
		} catch {
			value = null;
		}
		cache.set(rel, value);
		return value;
	};
	return {
		readText: (rel) => text(rel),
		sha256: (rel) => {
			const t = text(rel);
			return t === null ? null : sha(t);
		},
	};
}

/** Temp-copy tamper evidence: the real bytes except for ONE substituted artifact. */
function tamperEvidence(
	base: Sdt02ComposedEvidenceView,
	tamperedPath: string,
	tamperedContent: string,
): Sdt02ComposedEvidenceView {
	return {
		readText: (rel) => (rel === tamperedPath ? tamperedContent : base.readText(rel)),
		sha256: (rel) => (rel === tamperedPath ? sha(tamperedContent) : base.sha256(rel)),
	};
}

/** Re-bind one artifact's declared digest in a TEMP COPY of the receipt JSON. */
function rebindDigest(receiptText: string, artifactPath: string, newContent: string): string {
	const receipt = JSON.parse(receiptText) as {
		phases: Array<{ artifacts: Array<{ path: string; sha256: string }> }>;
	};
	for (const phase of receipt.phases) {
		for (const artifact of phase.artifacts) {
			if (artifact.path === artifactPath) artifact.sha256 = sha(newContent);
		}
	}
	return JSON.stringify(receipt, null, 2);
}

function summarize(label: string, valid: boolean, codes: readonly string[], extra: Record<string, unknown>) {
	return { label, acceptanceValid: valid, reasonCodes: codes, ...extra };
}

function main(): void {
	const commit = process.argv[2];
	const tree = process.argv[3];
	// The evidence-only commit that carries the receipt + artifacts. It is a
	// local DESCENDANT of the source qualifying commit; the receipt's recorded
	// qualifyingSubject stays the source subject. Never the working copy.
	const evidenceCommit = process.argv[4] ?? commit;
	if (commit === undefined || tree === undefined) {
		process.stderr.write("usage: bun independent-validator.ts <commit> <tree> [evidenceCommit]\n");
		process.exit(2);
	}
	const provenance = gitProvenance(commit, tree);
	const results: Array<Record<string, unknown>> = [];
	const worktree = worktreeEvidence();
	const receiptText = worktree.readText(`${ROOT_REL}/campaign-receipt.json`);
	if (receiptText === null) {
		process.stderr.write("receipt absent in worktree\n");
		process.exit(1);
	}

	// --- 1. WORKTREE view over the real sealed files ---------------------------
	const worktreeResult = parseSdt02ComposedReceipt(receiptText, {
		evidence: worktree,
		provenance,
		expectedExecutionSubject: { commit, tree },
	});
	results.push(
		summarize("WORKTREE_REAL_RECEIPT", worktreeResult.acceptanceValid, worktreeResult.acceptanceReasons.map((r) => r.code), {
			artifacts: worktreeResult.artifactCount,
			commit: worktreeResult.executionCommit,
			tree: worktreeResult.executionTree,
			invocationRoot: worktreeResult.invocationRoot,
			receiptSha256: sha(receiptText),
		}),
	);

	// --- 2. COMMITTED view over the immutable Git objects ---------------------
	const committed = committedEvidence(evidenceCommit);
	const committedReceiptText = committed.readText(`${ROOT_REL}/campaign-receipt.json`);
	if (committedReceiptText === null) {
		results.push({ label: "COMMITTED_REAL_RECEIPT", acceptanceValid: false, reasonCodes: ["RECEIPT_NOT_COMMITTED_AT_SUBJECT"] });
	} else {
		const committedResult = parseSdt02ComposedReceipt(committedReceiptText, {
			evidence: committed,
			provenance,
			expectedExecutionSubject: { commit, tree },
		});
		results.push(
			summarize("COMMITTED_REAL_RECEIPT", committedResult.acceptanceValid, committedResult.acceptanceReasons.map((r) => r.code), {
				artifacts: committedResult.artifactCount,
				commit: committedResult.executionCommit,
				tree: committedResult.executionTree,
				receiptSha256: sha(committedReceiptText),
			}),
		);
	}

	// --- 3. TAMPER controls (temp copies; sealed bytes never edited) -----------
	const tmp = mkdtempSync(join(tmpdir(), "sdt02-tamper-"));
	try {
		mkdirSync(join(tmp, "receipts"), { recursive: true });
		const tamperCases: Array<{ label: string; path: string; content: string; file: string; substituteBytes: boolean }> = [
			{
				label: "TAMPER_CHANGED_DIGEST",
				path: `${ROOT_REL}/phases/ADVERSE/summary.json`,
				content: "TAMPERED-BYTES-NOT-PRESENT\n",
				file: "a-digest.json",
				substituteBytes: false,
			},
			{
				label: "TAMPER_SELF_CONSISTENT_SEMANTIC_VERIFY_COUNT",
				path: `${ROOT_REL}/phases/MODEL_VERIFY_AUDIT/c1.verify.log`,
				content: "Dafny program verifier finished with 42 verified, 0 errors\n",
				file: "b-verify-semantic.json",
				substituteBytes: true,
			},
			{
				label: "TAMPER_SELF_CONSISTENT_SEMANTIC_ORACLE",
				path: `${ROOT_REL}/phases/ORACLE_GENERATION/c1.rows.txt`,
				content: `${[
					`${(worktree.readText(`${ROOT_REL}/phases/ORACLE_GENERATION/c1.rows.txt`) ?? "").split("\n")[0]!}|mutated`,
					...(worktree.readText(`${ROOT_REL}/phases/ORACLE_GENERATION/c1.rows.txt`) ?? "").trimEnd().split("\n").slice(1),
				].join("\n")}\n`,
				file: "c-oracle-semantic.json",
				substituteBytes: true,
			},
		];
		for (const tc of tamperCases) {
			const receiptCopy = rebindDigest(receiptText, tc.path, tc.content);
			writeFileSync(join(tmp, "receipts", tc.file), receiptCopy);
			// The FIRST case keeps the REAL bytes (declared digest only changed);
			// the semantic cases substitute the bytes too, so their digests stay
			// self-consistent and ONLY the semantic re-parse can refuse them.
			const evidence = tc.substituteBytes ? tamperEvidence(worktree, tc.path, tc.content) : worktree;
			const result = parseSdt02ComposedReceipt(receiptCopy, {
				evidence,
				provenance,
				expectedExecutionSubject: { commit, tree },
			});
			results.push(summarize(tc.label, result.acceptanceValid, result.acceptanceReasons.map((r) => r.code), { expectRefusal: true }));
		}
		// a failed witness row with a self-consistent re-bound digest
		const reportPath = `${ROOT_REL}/phases/CORRESPONDENCE_WITNESS/witness-report.json`;
		const report = JSON.parse(worktree.readText(reportPath) ?? "{}") as {
			testResults: Array<{ assertionResults: Array<{ title: string; status: string }> }>;
		};
		report.testResults[0]!.assertionResults[0]!.status = "failed";
		const reportTampered = `${JSON.stringify(report, null, 2)}\n`;
		const reportCopy = rebindDigest(receiptText, reportPath, reportTampered);
		writeFileSync(join(tmp, "receipts", "d-witness-semantic.json"), reportCopy);
		const reportResult = parseSdt02ComposedReceipt(reportCopy, {
			evidence: tamperEvidence(worktree, reportPath, reportTampered),
			provenance,
			expectedExecutionSubject: { commit, tree },
		});
		results.push(
			summarize(
				"TAMPER_SELF_CONSISTENT_SEMANTIC_WITNESS",
				reportResult.acceptanceValid,
				reportResult.acceptanceReasons.map((r) => r.code),
				{ expectRefusal: true },
			),
		);
	} finally {
		rmSync(tmp, { recursive: true, force: true });
	}

	process.stdout.write(`${JSON.stringify({ commit, tree, results }, null, 2)}\n`);
	const ok = results.every((r) => (r.expectRefusal === true ? r.acceptanceValid === false : r.acceptanceValid === true));
	process.exit(ok ? 0 : 1);
}

if (import.meta.main) main();
