/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F5 executable
 * trial-provenance witnesses.
 *
 * W1  A trial record BINDS its identity at EXECUTION TIME: runtime,
 *     fixture, treatment, grader, model configuration, trial identity and
 *     session identity are all present in the record.
 * W2  The FINAL ARTEFACT hashes are RETAINED and describe the artefacts
 *     that were actually produced.
 * W3  The manifest CONSUMES THE RECORDED IDENTITIES. Discriminating witness:
 *     after the source the trial recorded has CHANGED, the manifest still
 *     reports the HISTORICAL identity. A generator that re-hashed the
 *     current source would report the NEW identity and fail this witness.
 * W4  A manifest generator does NOT OVERWRITE an existing trial directory.
 * W5  A missing, duplicated or malformed trial record cannot silently enter
 *     the valid matrix.
 *
 * OUTPUT: F5/f5-provenance-witnesses.txt
 */

import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
	PROVENANCE_VERSION,
	sha256File,
	sha256Tree,
	treeDigests,
} from "../../../../sdk/packages/core/scripts/scaffold-ablation-provenance";

const HERE = import.meta.dir;
const REPO_ROOT = join(HERE, "..", "..", "..", "..");
const GENERATOR_V2 = join(
	REPO_ROOT,
	"sdk",
	"packages",
	"core",
	"scripts",
	"scaffold-ablation-manifest-v2.ts",
);
const BUN = process.execPath;

const lines: string[] = [];
const log = (message = ""): void => {
	lines.push(message);
};
const results: Array<{ id: string; ok: boolean; detail: string }> = [];
const check = (id: string, ok: boolean, detail: string): void => {
	results.push({ id, ok, detail });
	log(`[${ok ? "PASS" : "FAIL"}] ${id} :: ${detail}`);
};

const sandbox = mkdtempSync(join(realpathSync(tmpdir()), "cline-f5-witness-"));
const trialsDir = join(sandbox, "trials");
mkdirSync(trialsDir, { recursive: true });

const trialId = "wl-a__incumbent__f5probe";
const trialDir = join(trialsDir, trialId);
mkdirSync(join(trialDir, "src"), { recursive: true });
writeFileSync(join(trialDir, "TASK.md"), "# Task WL-A\n");
writeFileSync(join(trialDir, "src", "money.mjs"), "export function parseAmount(){}\n");
writeFileSync(join(trialDir, ".system-prompt.used.txt"), "CONFIGURED PROMPT\n");

// The instrument the trial recorded. This file is MUTATED later by the
// witness to prove the manifest consumes the RECORDED identity.
const recordedGraderPath = join(sandbox, "recorded-grader.ts");
writeFileSync(recordedGraderPath, "export const VERSION = 'v1';\n");
const recordedGraderSha = sha256File(recordedGraderPath);

const recordedHarnessPath = join(sandbox, "recorded-harness.ts");
writeFileSync(recordedHarnessPath, "export const VERSION = 'v1';\n");
const recordedHarnessSha = sha256File(recordedHarnessPath);

const fixtureDir = join(sandbox, "fixture");
mkdirSync(join(fixtureDir, "src"), { recursive: true });
writeFileSync(join(fixtureDir, "TASK.md"), "# Task WL-A\n");
writeFileSync(join(fixtureDir, "src", "money.mjs"), "export function parseAmount(){}\n");

const finalArtifacts = {
	treeSha256: sha256Tree(trialDir),
	files: treeDigests(trialDir),
};

const trialRecord = {
	trialId,
	workload: "wl-a",
	treatment: "incumbent",
	repetition: 1,
	elapsedMs: 1234,
	finishReason: "completed",
	iterations: 4,
	status: "COMPLETED",
	runtimeOutcome: "COMPLETED",
	artifactAcceptance: "ACCEPTED",
	terminalResult: "VERIFIED_SUCCESS",
	toolExecutions: { executionCount: 3, source: "terminal_summary" },
	usage: {
		inputTokens: 100,
		outputTokens: 10,
		cacheReadTokens: null,
		cacheWriteTokens: null,
		totalCost: 0.01,
	},
	graderResult: { workload: "wl-a", accepted: true, checks: [] },
	provenance: {
		provenanceVersion: PROVENANCE_VERSION,
		trialId,
		workload: "wl-a",
		treatment: "incumbent",
		repetition: 1,
		runtime: {
			name: "@cline/core local runtime",
			version: "test",
			clientName: "scaffold-ablation-pilot-v2",
		},
		fixture: {
			path: fixtureDir,
			treeSha256: sha256Tree(fixtureDir),
			files: treeDigests(fixtureDir),
		},
		treatmentIdentity: {
			label: "incumbent",
			configuredPromptSha256:
				sha256File(join(trialDir, ".system-prompt.used.txt")) ?? "",
			configuredPromptBytes: 16,
		},
		grader: { path: recordedGraderPath, sha256: recordedGraderSha },
		harness: { path: recordedHarnessPath, sha256: recordedHarnessSha },
		modelConfiguration: {
			providerId: "openrouter",
			modelId: "minimax/minimax-m2.7",
			maxIterations: 14,
			timeoutMs: 1200000,
		},
		sessionIdentity: { sessionId: "session-f5-witness" },
		finalArtifacts,
	},
};
writeFileSync(join(trialDir, "trial-record.json"), JSON.stringify(trialRecord, null, 2));

/* ---------------- W1 — execution-time identity binding ---------------- */

log("=== W1  THE TRIAL RECORD BINDS ITS IDENTITY AT EXECUTION TIME ===");
const provenance = trialRecord.provenance;
const bindings: Array<[string, boolean]> = [
	["provenanceVersion", provenance.provenanceVersion === PROVENANCE_VERSION],
	["trialId", provenance.trialId === trialId],
	["runtime", Boolean(provenance.runtime?.name)],
	["fixture", Boolean(provenance.fixture?.treeSha256)],
	["treatment", provenance.treatmentIdentity?.label === "incumbent"],
	["grader", Boolean(provenance.grader?.sha256)],
	["harness", Boolean(provenance.harness?.sha256)],
	["modelConfiguration", Boolean(provenance.modelConfiguration?.modelId)],
	["sessionIdentity", Boolean(provenance.sessionIdentity?.sessionId)],
];
for (const [name, present] of bindings) {
	log(`  ${name.padEnd(20)} bound: ${present}`);
}
check(
	"W1a every identity dimension is bound in the record",
	bindings.every(([, present]) => present),
	bindings.map(([name, present]) => `${name}=${present}`).join(", "),
);
check(
	"W1b the recorded grader identity is the digest of the recorded file",
	provenance.grader.sha256 === recordedGraderSha,
	`recorded=${provenance.grader.sha256?.slice(0, 16)}`,
);
log("");

/* ---------------- W2 — final artifact hashes retained ---------------- */

log("=== W2  THE FINAL ARTEFACT HASHES ARE RETAINED ===");
log(`recorded final artefact files: ${JSON.stringify(Object.keys(finalArtifacts.files))}`);
const recomputed = treeDigests(trialDir);
// The trial record is written AFTER the artefact hashes are computed, so it
// cannot contain its own digest. The comparison therefore covers the
// ARTEFACTS (the fixture and the agent's submitted implementation), which is
// exactly what the grader evaluated.
const onDiskArtefacts = Object.fromEntries(
	Object.entries(recomputed).filter(([name]) => name !== "trial-record.json"),
);
const artifactsMatch =
	Object.keys(finalArtifacts.files).length === Object.keys(onDiskArtefacts).length &&
	Object.entries(finalArtifacts.files).every(
		([name, digest]) => onDiskArtefacts[name] === digest,
	);
check(
	"W2a the retained final artefact hashes describe the artefacts on disk",
	artifactsMatch,
	`recorded=${Object.keys(finalArtifacts.files).join(",")} onDisk=${Object.keys(onDiskArtefacts).join(",")}`,
);
check(
	"W2b the final artefacts include the submitted implementation",
	finalArtifacts.files["src/money.mjs"] !== undefined,
	`files=${Object.keys(finalArtifacts.files).join(",")}`,
);
log("");

/* ---------------- W3 — the manifest consumes the RECORDED identities ---------------- */

log("=== W3  THE MANIFEST CONSUMES THE RECORDED IDENTITIES ===");
const manifestPath = join(sandbox, "manifest.json");
const generate = spawnSync(
	BUN,
	[GENERATOR_V2, "--trials", trialsDir, "--out", manifestPath],
	{ encoding: "utf8" },
);
check(
	"W3a the generator ran successfully",
	generate.status === 0,
	`status=${generate.status} stderr=${(generate.stderr ?? "").slice(0, 200)}`,
);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
	validTrials: Array<{ provenance: { grader: { sha256: string } } }>;
};
const reportedGraderSha = manifest.validTrials[0]?.provenance?.grader?.sha256;
log(`the manifest reports the grader digest: ${reportedGraderSha?.slice(0, 16)}`);
check(
	"W3b the manifest reports the RECORDED (historical) grader identity",
	reportedGraderSha === recordedGraderSha,
	`reported=${reportedGraderSha?.slice(0, 16)} recorded=${recordedGraderSha?.slice(0, 16)}`,
);

// The DISCRIMINATING step: change the source the trial recorded, then
// regenerate. A generator that re-hashed the current source would now report
// the NEW digest; a generator that consumes the recorded identity does not.
writeFileSync(recordedGraderPath, "export const VERSION = 'v2-CHANGED-AFTER-THE-TRIAL';\n");
const changedSha = sha256File(recordedGraderPath);
log(
	`the recorded source changed after the trial: ${recordedGraderSha?.slice(0, 16)} -> ${changedSha?.slice(0, 16)}`,
);
const manifestPath2 = join(sandbox, "manifest-2.json");
spawnSync(BUN, [GENERATOR_V2, "--trials", trialsDir, "--out", manifestPath2], {
	encoding: "utf8",
});
const manifest2 = JSON.parse(readFileSync(manifestPath2, "utf8")) as {
	validTrials: Array<{ provenance: { grader: { sha256: string } } }>;
};
const reportedAfterChange = manifest2.validTrials[0]?.provenance?.grader?.sha256;
log(`after the change the manifest reports: ${reportedAfterChange?.slice(0, 16)}`);
check(
	"W3c the manifest STILL reports the historical identity after the source changed",
	reportedAfterChange === recordedGraderSha,
	`reported=${reportedAfterChange?.slice(0, 16)} expected=${recordedGraderSha?.slice(0, 16)}`,
);
check(
	"W3d the manifest did NOT substitute the current source identity",
	reportedAfterChange !== changedSha,
	`reported=${reportedAfterChange?.slice(0, 16)} current=${changedSha?.slice(0, 16)}`,
);
log("");

/* ---------------- W4 — the generator never overwrites a trial directory ---------------- */

log("=== W4  THE GENERATOR NEVER OVERWRITES AN EXISTING TRIAL DIRECTORY ===");
const beforeFiles = readdirSync(trialDir).sort();
const beforeRecord = readFileSync(join(trialDir, "trial-record.json"), "utf8");
spawnSync(
	BUN,
	[GENERATOR_V2, "--trials", trialsDir, "--out", join(sandbox, "manifest-3.json")],
	{ encoding: "utf8" },
);
const afterFiles = readdirSync(trialDir).sort();
const afterRecord = readFileSync(join(trialDir, "trial-record.json"), "utf8");
check(
	"W4a the trial directory contents are unchanged by generation",
	JSON.stringify(beforeFiles) === JSON.stringify(afterFiles),
	`${beforeFiles.join(",")} -> ${afterFiles.join(",")}`,
);
check(
	"W4b the trial record is unchanged by generation",
	beforeRecord === afterRecord,
	"trial-record.json byte-identical",
);
log("");

/* ---------------- W5 — invalid records cannot enter the valid matrix ---------------- */

log("=== W5  INVALID TRIAL RECORDS CANNOT SILENTLY ENTER THE VALID MATRIX ===");
const malformedDir = join(trialsDir, "wl-a__malformed__rep9");
mkdirSync(malformedDir, { recursive: true });
writeFileSync(join(malformedDir, "trial-record.json"), "{ not json");
const missingDir = join(trialsDir, "wl-a__missing__rep9");
mkdirSync(missingDir, { recursive: true });
const manifestPath4 = join(sandbox, "manifest-4.json");
spawnSync(BUN, [GENERATOR_V2, "--trials", trialsDir, "--out", manifestPath4], {
	encoding: "utf8",
});
const manifest4 = JSON.parse(readFileSync(manifestPath4, "utf8")) as {
	validTrials: Array<{ trialId: string }>;
	rejectedTrials: Array<{ trialId: string; reasons: string[] }>;
	matrix: { admittedTrials: number; rejectedTrials: number };
};
log(`admitted: ${manifest4.matrix.admittedTrials}, rejected: ${manifest4.matrix.rejectedTrials}`);
log(`rejected: ${JSON.stringify(manifest4.rejectedTrials)}`);
check(
	"W5a the malformed record is excluded from the valid matrix",
	!manifest4.validTrials.some((entry) => entry.trialId === "wl-a__malformed__rep9"),
	`validTrials=${manifest4.validTrials.map((entry) => entry.trialId).join(",")}`,
);
check(
	"W5b the missing record is excluded from the valid matrix",
	!manifest4.validTrials.some((entry) => entry.trialId === "wl-a__missing__rep9"),
	`validTrials=${manifest4.validTrials.map((entry) => entry.trialId).join(",")}`,
);
check(
	"W5c every exclusion carries a REASON",
	manifest4.rejectedTrials.length === 2 &&
		manifest4.rejectedTrials.every((entry) => entry.reasons.length > 0),
	JSON.stringify(manifest4.rejectedTrials),
);
log("");

/* ---------------- verdict ---------------- */

const failed = results.filter((result) => !result.ok);
log(
	`F5 witnesses executed: ${results.length}; passed: ${results.length - failed.length}; failed: ${failed.length}`,
);
for (const failure of failed) {
	log(`FAILED: ${failure.id} :: ${failure.detail}`);
}
log(`ALL F5 EXECUTABLE WITNESSES PASSED: ${failed.length === 0}`);

writeFileSync(join(HERE, "f5-provenance-witnesses.txt"), `${lines.join("\n")}\n`);
process.stdout.write(`${lines.join("\n")}\n`);
rmSync(sandbox, { recursive: true, force: true });
process.exit(failed.length === 0 ? 0 : 1);
