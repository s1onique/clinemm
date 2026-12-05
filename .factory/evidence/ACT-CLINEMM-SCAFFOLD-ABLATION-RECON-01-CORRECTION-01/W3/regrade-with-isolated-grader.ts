/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — W3 REGRADE.
 *
 * WHAT IT DOES
 * ------------
 * Re-grades the preserved requalification trial artefacts with the ISOLATED
 * grader (F2) and re-classifies the outcome with the shared classifier (F4).
 *
 * WHY A REGRADE EXISTS
 * --------------------
 * The first requalification attempt (`rep3`) exposed a harness defect: the
 * grader was launched with the literal name "bun", which is not on PATH in
 * every environment, so the grader process never started and the trial was
 * correctly classified as ARTIFACT_NOT_EVALUATED (an INSTRUMENT failure, not
 * a model-correctness failure). The model execution had already completed and
 * its ARTEFACTS were preserved.
 *
 * The artefacts are re-graded OFFLINE, with NO new model inference: the
 * artefacts that the model produced are re-submitted to the corrected grader.
 * This is the SAME discipline F1 applied to the predecessor's artefacts:
 * the historical verdict is PRESERVED and the corrected verdict is recorded
 * SEPARATELY. This script NEVER overwrites a trial-record.json.
 *
 * OUTPUT
 * ------
 *   W3/requalification-regrade.json   (machine-readable)
 *   W3/requalification-regrade.txt     (human-readable transcript)
 */

import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	writeFileSync,
} from "node:fs";
import { realpathSync, tmpdir } from "node:os";
import { join } from "node:path";

import {
	classifyTrialOutcome,
} from "../../../../sdk/packages/core/scripts/scaffold-ablation-outcome";

const HERE = import.meta.dir;
const REPO_ROOT = join(HERE, "..", "..", "..", "..");
const TRIALS_DIR = join(HERE, "trials");
const GRADER = join(
	REPO_ROOT,
	".factory",
	"evidence",
	"ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01",
	"F2",
	"grader-isolated.ts",
);

const lines: string[] = [];
const log = (message = ""): void => {
	lines.push(message);
};

interface TrialRecord {
	trialId?: string;
	workload?: string;
	treatment?: string;
	repetition?: number;
	finishReason?: string;
	elapsedMs?: number;
	iterations?: number;
	toolExecutions?: { executionCount?: number; source?: string };
	usage?: Record<string, unknown>;
	runtimeOutcome?: string;
	artifactAcceptance?: string;
	terminalResult?: string;
	graderResult?: unknown;
	provenance?: Record<string, unknown>;
}

interface Verdict {
	accepted: boolean;
	checks?: Array<{ name: string; ok: boolean; detail?: string }>;
	error?: string;
}

const regraded: Array<Record<string, unknown>> = [];

log("=== W3 REGRADE with the ISOLATED grader (no new model inference) ===");
log(`grader: ${GRADER}`);
log(`trials: ${TRIALS_DIR}`);
log("");

for (const entry of readdirSync(TRIALS_DIR, { withFileTypes: true })) {
	if (!entry.isDirectory()) {
		continue;
	}
	const trialDir = join(TRIALS_DIR, entry.name);
	const recordPath = join(trialDir, "trial-record.json");
	if (!existsSync(recordPath)) {
		log(`-- ${entry.name}: NO TRIAL RECORD (the execution did not complete) — RETAINED as an incomplete trial, NOT pooled`);
		regraded.push({
			trialId: entry.name,
			admitted: false,
			reason: "NO_TRIAL_RECORD",
			originalVerdict: "INCOMPLETE_EXECUTION",
		});
		continue;
	}
	const record = JSON.parse(readFileSync(recordPath, "utf8")) as TrialRecord;
	const workload = record.workload ?? "wl-a";
	const result = spawnSync(
		process.execPath,
		[GRADER, "--workload", workload, "--dir", trialDir],
		{ encoding: "utf8" },
	);
	let verdict: Verdict;
	try {
		verdict = JSON.parse(result.stdout || "{}") as Verdict;
	} catch {
		verdict = { accepted: false, error: `grader produced no JSON: ${(result.stderr ?? "").slice(0, 300)}` };
	}
	const outcome = classifyTrialOutcome({
		finishReason: record.finishReason,
		graderResult: verdict,
		graderExitCode: result.status ?? undefined,
		graderStderr: result.stderr ?? undefined,
	});
	log(`-- ${entry.name}`);
	log(
		`   original verdict: runtime=${record.runtimeOutcome}, acceptance=${record.artifactAcceptance}, terminal=${record.terminalResult}`,
	);
	log(
		`   regraded verdict: runtime=${outcome.runtimeOutcome}, acceptance=${outcome.artifactAcceptance}, terminal=${outcome.terminalResult}`,
	);
	for (const check of verdict.checks ?? []) {
		log(`     [${check.ok ? "ok  " : "FAIL"}] ${check.name}${check.detail ? ` :: ${check.detail}` : ""}`);
	}
	regraded.push({
		trialId: entry.name,
		admitted: true,
		workload: record.workload,
		treatment: record.treatment,
		repetition: record.repetition,
		elapsedMs: record.elapsedMs,
		iterations: record.iterations,
		toolExecutions: record.toolExecutions,
		usage: record.usage,
		originalVerdict: {
			runtimeOutcome: record.runtimeOutcome,
			artifactAcceptance: record.artifactAcceptance,
			terminalResult: record.terminalResult,
		},
		regradedVerdict: {
			runtimeOutcome: outcome.runtimeOutcome,
			artifactAcceptance: outcome.artifactAcceptance,
			terminalResult: outcome.terminalResult,
			notes: outcome.notes,
		},
		grader: { path: GRADER, exitCode: result.status },
		provenance: record.provenance,
	});
	log("");
}

const payload = {
	act: "ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01",
	artifact: "W3 bounded requalification — regrade with the isolated grader",
	note:
		"The ORIGINAL verdict recorded in each trial record is PRESERVED. The corrected verdict is recorded here, separately. No trial-record.json was overwritten, and NO new model inference was performed for this regrade.",
	trials: regraded,
};
writeFileSync(join(HERE, "requalification-regrade.json"), `${JSON.stringify(payload, null, 2)}\n`);
writeFileSync(join(HERE, "requalification-regrade.txt"), `${lines.join("\n")}\n`);
process.stdout.write(`${lines.join("\n")}\n`);
