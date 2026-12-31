/**
 * ACT-CLINEMM-IEBC-01-C9-C3 — W1a RED probe (READ-ONLY, in-memory).
 *
 * Uses the GENUINE accepted C9-C2 receipt + the REAL committed phase artifacts
 * through the REAL independent typed receiver, with independent Git-object
 * provenance. Then clones the candidate IN MEMORY ONLY and applies the authoring
 * R01 tamper: change the F01-absent oracle row argv ["F01","ABSENT"] -> ["F01","2"],
 * recompute its argvSha256 and update the declared oracle.json artifact digest to
 * the real altered bytes. Collector, projected producer, oracle decision, the
 * recorded oracle command argv and the comparator are untouched.
 *
 * No accepted evidence is written; no candidate is published.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseIebc01C9ComposedReceipt } from "../../../../tools/formal-verification/status/iebc01c9c1.composed.receipt.ts";

const REPO = process.cwd();
const RECEIPT_PATH =
	".factory/evidence/ACT-CLINEMM-IEBC-01-C9-C2-EXECUTABLE-CORRESPONDENCE-INTEGRITY-AND-NATIVE-CURRENT-CLOSURE-01/invocation-d837fa39c742/campaign-receipt.json";

const sha256 = (value: Buffer | string): string =>
	createHash("sha256").update(value).digest("hex");

function git(args: string[]): Buffer {
	return execFileSync("git", args, { cwd: REPO, maxBuffer: 64 * 1024 * 1024 });
}

const provenance = {
	resolveTree: (commit: string): string | null => {
		try {
			return git(["rev-parse", `${commit}^{tree}`]).toString("utf8").trim();
		} catch {
			return null;
		}
	},
	readBlobSha256: (commit: string, path: string): string | null => {
		try {
			return sha256(git(["cat-file", "blob", `${commit}:${path}`]));
		} catch {
			return null;
		}
	},
	readBlobText: (commit: string, path: string): string | null => {
		try {
			return git(["cat-file", "blob", `${commit}:${path}`]).toString("utf8");
		} catch {
			return null;
		}
	},
};

function evidence(overrides: Record<string, string> = {}) {
	return {
		readText: (relPath: string): string | null => {
			if (Object.prototype.hasOwnProperty.call(overrides, relPath)) {
				return overrides[relPath] as string;
			}
			try {
				return readFileSync(`${REPO}/${relPath}`, "utf8");
			} catch {
				return null;
			}
		},
		sha256: (relPath: string): string | null => {
			if (Object.prototype.hasOwnProperty.call(overrides, relPath)) {
				return sha256(overrides[relPath] as string);
			}
			try {
				return sha256(readFileSync(`${REPO}/${relPath}`));
			} catch {
				return null;
			}
		},
	};
}

const receiptText = readFileSync(`${REPO}/${RECEIPT_PATH}`, "utf8");
const receipt = JSON.parse(receiptText) as {
	invocation: { argv: string[] };
	phases: Array<{
		phaseId: string;
		artifacts: Array<{ path: string; sha256: string }>;
	}>;
};

const invocationRoot = receipt.invocation.argv[3]!;
const oraclePath = `${invocationRoot}/phases/X/oracle.json`;

// ---------------------------------------------------------------- baseline ---
const baseline = parseIebc01C9ComposedReceipt(receiptText, {
	evidence: evidence(),
	provenance,
});

// ----------------------------------------------------------------- candidate -
const oracleText = readFileSync(`${REPO}/${oraclePath}`, "utf8");
const OLD_ARGV_SHA = sha256(JSON.stringify(["F01", "ABSENT"]));
const NEW_ARGV_SHA = sha256(JSON.stringify(["F01", "2"]));
const needle = `"key": "F01-absent",\n      "argv": [\n        "F01",\n        "ABSENT"\n      ],\n      "argvSha256": "${OLD_ARGV_SHA}"`;
const repl = `"key": "F01-absent",\n      "argv": [\n        "F01",\n        "2"\n      ],\n      "argvSha256": "${NEW_ARGV_SHA}"`;
if (!oracleText.includes(needle)) {
	throw new Error("PROBE_NEEDLE_ABSENT");
}
const tamperedOracle = oracleText.replace(needle, repl);
const tamperedOracleSha = sha256(tamperedOracle);

const candidateReceipt = JSON.parse(receiptText) as typeof receipt;
const xPhase = candidateReceipt.phases.find((p) => p.phaseId === "X")!;
const oracleArtifact = xPhase.artifacts.find((a) => a.path === oraclePath)!;
oracleArtifact.sha256 = tamperedOracleSha;

const candidate = parseIebc01C9ComposedReceipt(
	JSON.stringify(candidateReceipt),
	{
		evidence: evidence({ [oraclePath]: tamperedOracle }),
		provenance,
	},
);

const report = {
	receiptPath: RECEIPT_PATH,
	receiptSha256: sha256(receiptText),
	invocationRoot,
	baseline: {
		acceptanceValid: baseline.acceptanceValid,
		reasons: baseline.acceptanceReasons,
		artifactCount: baseline.artifactCount,
		executionCommit: baseline.executionCommit,
	},
	candidate: {
		oraclePath,
		tamperedOracleSha256: tamperedOracleSha,
		acceptanceValid: candidate.acceptanceValid,
		reasons: candidate.acceptanceReasons,
		artifactCount: candidate.artifactCount,
		executionCommit: candidate.executionCommit,
	},
	collectorArtifactDeclared: xPhase.artifacts.some((a) =>
		a.path.endsWith("producer-collector.json"),
	),
};
console.log(JSON.stringify(report, null, 2));
