/**
 * ACT-CLINEMM-IWAD-01-C19 — W1b executable probe.
 *
 * Runs the FIVE incumbent Vitest suites that supply Q01..Q12 evidence with the
 * machine-readable reporter, then derives the Q rows through the REAL
 * buildIwad01QCoverage() seam and reports the MET/UNMET status of every row.
 * SYNTHETIC probe harness; canonical execution evidence is the W3 campaign.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	IWAD01_Q_TEST_FILES,
	buildIwad01QCoverage,
} from "../../../../tools/formal-verification/verification/iwad01.composed.campaign.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../../..");
const OUT_DIR = join(HERE, "vitest-results");
mkdirSync(OUT_DIR, { recursive: true });

const BUN = `${process.env.HOME}/.bun/bin/bun`;
const NODE_PATH = join(REPO_ROOT, "tools/formal-verification/node_modules");

const suites: Array<{ file: string; artifact: string }> = [
	{ file: IWAD01_Q_TEST_FILES.c3, artifact: "q-c3-composed-first-turn.vitest.json" },
	{ file: IWAD01_Q_TEST_FILES.iwad01, artifact: "q-iwad01.vitest.json" },
	{ file: IWAD01_Q_TEST_FILES.iwa01, artifact: "q-iwa01.vitest.json" },
	{ file: IWAD01_Q_TEST_FILES.c5, artifact: "q-c5-reachable-history.vitest.json" },
	{ file: IWAD01_Q_TEST_FILES.c6Supplemental, artifact: "q-c6-supplemental.vitest.json" },
	{ file: IWAD01_Q_TEST_FILES.c8, artifact: "q-c8-runtime-correspondence.vitest.json" },
];

const runLog: Array<Record<string, unknown>> = [];
for (const suite of suites) {
	const outPath = join(OUT_DIR, suite.artifact);
	const r = spawnSync(
		BUN,
		[
			"x",
			"vitest",
			"run",
			suite.file.split("/").pop()!,
			"--reporter=json",
			"--outputFile",
			outPath,
		],
		{ cwd: join(REPO_ROOT, "apps/vscode"), encoding: "utf8", env: { ...process.env, NODE_PATH } },
	);
	runLog.push({ artifact: suite.artifact, file: suite.file, exit: r.status });
}

const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
const coverage = buildIwad01QCoverage({
	repoRoot: REPO_ROOT,
	phaseArtifactRel: (fileName) => `.factory/evidence/ACT-CLIENMM-IWAD-01-C19.../phases/CORRESPONDENCE_WITNESS/${fileName}`,
	phaseArtifactText: (fileName) => {
		try {
			return readFileSync(join(OUT_DIR, fileName), "utf8");
		} catch {
			return null;
		}
	},
	sha256Text: sha256,
});

const report = {
	probe: "SYNTHETIC_W1B_Q_PROBE",
	note: "canonical evidence is the W3 native campaign invocation",
	runs: runLog,
	rows: coverage.rows.map((r) => ({
		id: r.id,
		status: r.status,
		reason: r.reason,
		caseCount: r.cases.length,
		evidenceClasses: [...new Set(r.cases.map((c) => c.evidenceClass))],
		historicalEvidenceClass: r.historical === null ? null : "HISTORICAL_CAUSAL",
	})),
	metCount: coverage.rows.filter((r) => r.status === "MET").length,
	unmet: coverage.unmet,
};
writeFileSync(join(HERE, "w1b-q-probe-result.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(`met=${report.metCount}/12 unmet=${report.unmet.length}`);
for (const r of report.rows) console.log(`  ${r.id} ${r.status} ${r.reason ?? ""}`);
