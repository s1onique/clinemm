/**
 * ACT-CLINEMM-OPD-01-C9-C2-C3-P-INTERACTION-OWNERSHIP-AND-RECEIPT-IDENTITY-CLOSURE-01 --
 * FRESH C3 R/H RECEIPT RUNNER (qualification-only, PRODUCTION_DELTA=NONE).
 *
 * Requalifies ONLY the receipt path of the frozen R/H semantics on the C3
 * committed subject: it FRESHLY rebuilds the frozen C2 JS oracle, re-runs the
 * real-seam witness, re-runs the frozen C2 comparator + controls + mutants, and
 * emits a FULL C3 admission envelope (every identity bound). The fresh receipt
 * is then adjudicated by the hardened admission layer (`admit()`); the runner's
 * exit is the ADMISSION verdict, never a self-declared GREEN.
 *
 * The frozen C2 model/harness/comparator/controls/mutants/witness/config bytes
 * are reused UNCHANGED. No proof redesign, no repeated R/H ablations.
 *
 * Usage: bun opd01c9c2c3.rh-receipt-runner.ts <scratch-dir> <out-receipt.json>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import {
	ADMISSION_VERSION,
	admit,
	C2_SOURCES,
	computeActualIdentity,
	computeIncludeClosure,
	countRows,
	readActualSubject,
} from "./opd01c9c2c3.receipt-admission.ts";

const [scratchArg, outPath] = process.argv.slice(2);
if (!scratchArg || !outPath) {
	console.error(
		"usage: bun opd01c9c2c3.rh-receipt-runner.ts <scratch-dir> <out-receipt.json>",
	);
	process.exit(2);
}
const SCRATCH = resolve(scratchArg);
mkdirSync(SCRATCH, { recursive: true });

const REPO = resolve(import.meta.dir, "../../..");
const VER = join(REPO, "tools/formal-verification/verification");
const HARNESS = join(VER, "opd01c9c2c2.rh-resume.harness.dfy");
const MODEL = join(VER, "opd01c9c2c2.rh-resume.dfy");
const COMPARATOR = join(VER, "opd01c9c2c2.rh-resume.strict-correspondence.ts");
const CONTROLS = join(VER, "opd01c9c2c2.rh-resume.comparator-controls.ts");
const MUTANTS = join(VER, "opd01c9c2c2.rh-resume.mutants.ts");
const BUN = process.env.BUN ?? join(process.env.HOME ?? "", ".bun/bin/bun");

const sha256File = (p: string) =>
	createHash("sha256").update(readFileSync(p)).digest("hex");
const sha256Text = (t: string) =>
	createHash("sha256").update(t).digest("hex");

/** Subject identity captured BEFORE the run (pre/post unchanged check). */
const preSubject = readActualSubject(REPO);

// --- 1. fresh build + Node run inside the pinned nix shell -----------------
const JS = join(SCRATCH, "opd01c9c2c2.js");
const nixScript = [
	`cd '${REPO}'`,
	`export NODE_PATH='${REPO}/tools/formal-verification/node_modules'`,
	`dafny --version > '${SCRATCH}/dafny-version.txt' 2>&1`,
	`z3 --version > '${SCRATCH}/z3-version.txt' 2>&1`,
	`node --version > '${SCRATCH}/node-version.txt' 2>&1`,
	`dafny build --target:js '${HARNESS}' -o '${JS}' > '${SCRATCH}/build.log' 2>&1`,
	`echo $? > '${SCRATCH}/build-exit.txt'`,
	`node '${JS}' > '${SCRATCH}/raw-expected.txt' 2> '${SCRATCH}/node-stderr.txt'`,
	`echo $? > '${SCRATCH}/node-exit.txt'`,
].join(" ; ");
spawnSync(
	"nix",
	["develop", `path:${REPO}/tools/formal-verification`, "--command", "bash", "-c", nixScript],
	{
		encoding: "utf8",
		env: {
			...process.env,
			XDG_CACHE_HOME: process.env.XDG_CACHE_HOME ?? join(SCRATCH, "xdg-cache"),
			XDG_STATE_HOME: process.env.XDG_STATE_HOME ?? join(SCRATCH, "xdg-state"),
		},
	},
);
const buildExit = Number(
	existsSync(join(SCRATCH, "build-exit.txt"))
		? readFileSync(join(SCRATCH, "build-exit.txt"), "utf8").trim()
		: "99",
);
const nodeExit = Number(
	existsSync(join(SCRATCH, "node-exit.txt"))
		? readFileSync(join(SCRATCH, "node-exit.txt"), "utf8").trim()
		: "99",
);
const rawExpectedPath = join(SCRATCH, "raw-expected.txt");
const expectedRaw = existsSync(rawExpectedPath)
	? readFileSync(rawExpectedPath, "utf8")
	: "";
const expectedRows = countRows(expectedRaw);
const modelRowsPath = join(SCRATCH, "model-rows.txt");
writeFileSync(
	modelRowsPath,
	`${expectedRaw
		.split("\n")
		.filter((l) => l.trim().startsWith("RH_"))
		.join("\n")}\n`,
);

// --- 2. FRESH observed payloads: re-run the real-seam witness --------------
const witnessRun = spawnSync(
	BUN,
	["x", "vitest", "run", "--config", "vitest.config.opd01c9c2c2.ts"],
	{ cwd: join(REPO, "apps/vscode"), encoding: "utf8", env: process.env },
);
const witnessLog = `${witnessRun.stdout ?? ""}${witnessRun.stderr ?? ""}`;
writeFileSync(join(SCRATCH, "witness.log"), witnessLog);
const witnessExit = witnessRun.status ?? 99;
writeFileSync(join(SCRATCH, "witness-exit.txt"), `${witnessExit}\n`);
const observedPayloads = [
	...witnessLog.matchAll(/OPD01C9C2C2_RH_OBSERVED=(\{.*\})/g),
].map((m) => m[1]!);
const observedPaths = observedPayloads.map((payload, index) => {
	const p = join(SCRATCH, `observed-${index + 1}.json`);
	writeFileSync(p, `${payload}\n`);
	return p;
});
const probes = [
	...witnessLog.matchAll(/OPD01C9C2C2_RH_TERMINAL_BOUNDARY_PROBE=(\{.*\})/g),
].map((m) => m[1]!);
writeFileSync(
	join(SCRATCH, "boundary-probes.json"),
	`${JSON.stringify(probes, null, 2)}\n`,
);

// --- 3. frozen strict comparator over the FRESH bytes ----------------------
const comparisonReceipt = join(SCRATCH, "comparison-receipt.json");
const cmpRun = spawnSync(
	BUN,
	[COMPARATOR, modelRowsPath, comparisonReceipt, ...observedPaths],
	{ encoding: "utf8" },
);
writeFileSync(
	join(SCRATCH, "comparator.log"),
	`${cmpRun.stdout ?? ""}${cmpRun.stderr ?? ""}`,
);
const cmp = existsSync(comparisonReceipt)
	? JSON.parse(readFileSync(comparisonReceipt, "utf8"))
	: { green: false, required: 0, executed: 0, compared: 0, passed: 0, expectedCompared: 0, problems: [], mismatches: [] };

// --- 4. frozen corruption controls -----------------------------------------
const controlsDir = join(SCRATCH, "controls");
const ctlRun = spawnSync(
	BUN,
	[CONTROLS, modelRowsPath, controlsDir, ...observedPaths],
	{ encoding: "utf8" },
);
writeFileSync(
	join(SCRATCH, "controls.log"),
	`${ctlRun.stdout ?? ""}${ctlRun.stderr ?? ""}`,
);
const controlsSummaryPath = join(controlsDir, "controls-summary.json");
const controlsSummary = existsSync(controlsSummaryPath)
	? JSON.parse(readFileSync(controlsSummaryPath, "utf8"))
	: { allOk: false, controlsTotal: 0, controlsPassed: 0 };

// --- 5. frozen Dafny transition mutants -------------------------------------
const mutantsSummaryPath = join(SCRATCH, "mutants-summary.json");
const mutRun = spawnSync(
	BUN,
	[MUTANTS, join(SCRATCH, "mutants"), mutantsSummaryPath],
	{ encoding: "utf8", env: process.env },
);
writeFileSync(
	join(SCRATCH, "mutants.log"),
	`${mutRun.stdout ?? ""}${mutRun.stderr ?? ""}`,
);
const mutantsSummary = existsSync(mutantsSummaryPath)
	? JSON.parse(readFileSync(mutantsSummaryPath, "utf8"))
	: { allRejected: false, mutantsTotal: 0, mutantsRejected: 0 };

// --- 6. subject + FULL identity binding ------------------------------------
const postSubject = readActualSubject(REPO);
const actual = computeActualIdentity(REPO);
const closure = computeIncludeClosure(REPO, C2_SOURCES.harness);
const observedRaws = observedPaths.map((p) => readFileSync(p, "utf8"));
const versionOf = (f: string) =>
	existsSync(join(SCRATCH, f))
		? readFileSync(join(SCRATCH, f), "utf8").trim()
		: "unknown";

const requiredComplete =
	buildExit === 0 &&
	nodeExit === 0 &&
	expectedRows === 12 &&
	observedPaths.length === 2 &&
	witnessExit === 0 &&
	cmp.green === true &&
	cmp.required === 12 &&
	cmp.executed === 12 &&
	cmp.compared === 180 &&
	cmp.passed === 180 &&
	Array.isArray(cmp.problems) &&
	cmp.problems.length === 0 &&
	Array.isArray(cmp.mismatches) &&
	cmp.mismatches.length === 0 &&
	controlsSummary.allOk === true &&
	controlsSummary.controlsTotal === controlsSummary.controlsPassed &&
	mutantsSummary.allRejected === true &&
	mutantsSummary.mutantsRejected === mutantsSummary.mutantsTotal;

const receipt = {
	actId:
		"ACT-CLINEMM-OPD-01-C9-C2-C3-P-INTERACTION-OWNERSHIP-AND-RECEIPT-IDENTITY-CLOSURE-01",
	admissionVersion: ADMISSION_VERSION,
	subject: {
		head: postSubject.head,
		tree: postSubject.tree,
		worktreeStatusShort: postSubject.statusShort,
	},
	toolchain: {
		dafny: versionOf("dafny-version.txt"),
		z3: versionOf("z3-version.txt"),
		node: versionOf("node-version.txt"),
		bun: spawnSync(BUN, ["--version"], { encoding: "utf8" }).stdout.trim(),
	},
	expectedOracle: {
		harness: C2_SOURCES.harness,
		harnessSha256: actual.sources.harness,
		model: C2_SOURCES.model,
		modelSha256: actual.sources.model,
		includeClosure: closure,
		buildExit,
		nodeExit,
		compiledJsPath: JS,
		compiledJsSize: existsSync(JS) ? statSync(JS).size : 0,
		compiledJsSha256: existsSync(JS) ? sha256File(JS) : "",
		rawExpectedPath,
		rawExpectedSha256: sha256Text(expectedRaw),
		rawExpectedRows: expectedRows,
	},
	observedOracle: {
		witness: C2_SOURCES.witness,
		witnessSha256: actual.sources.witness,
		vitestConfig: C2_SOURCES.config,
		vitestConfigSha256: actual.sources.config,
		witnessExit,
		observedDocuments: observedPaths.map((p, i) => ({
			file: p,
			sha256: sha256Text(observedRaws[i]!),
		})),
		rawObservedSha256: sha256Text(observedRaws.join("\n")),
		boundaryProbes: probes.length,
	},
	coreArtifact: { entries: actual.coreArtifacts },
	comparator: {
		file: C2_SOURCES.comparator,
		sha256: actual.sources.comparator,
		exit: cmpRun.status ?? 99,
		green: cmp.green === true,
		required: cmp.required ?? 0,
		executed: cmp.executed ?? 0,
		compared: cmp.compared ?? 0,
		passed: cmp.passed ?? 0,
		expectedCompared: cmp.expectedCompared ?? 0,
		problemCount: Array.isArray(cmp.problems) ? cmp.problems.length : 0,
		mismatchCount: Array.isArray(cmp.mismatches) ? cmp.mismatches.length : 0,
	},
	controls: {
		file: C2_SOURCES.controls,
		sha256: actual.sources.controls,
		exit: ctlRun.status ?? 99,
		allOk: controlsSummary.allOk === true,
		total: controlsSummary.controlsTotal ?? 0,
		passed: controlsSummary.controlsPassed ?? 0,
	},
	mutants: {
		file: C2_SOURCES.mutants,
		sha256: actual.sources.mutants,
		exit: mutRun.status ?? 99,
		allRejected: mutantsSummary.allRejected === true,
		total: mutantsSummary.mutantsTotal ?? 0,
		rejected: mutantsSummary.mutantsRejected ?? 0,
	},
	runner: { file: C2_SOURCES.runner, sha256: actual.sources.runner },
	admissionVerifier: {
		file: C2_SOURCES.admissionVerifier,
		sha256: actual.sources.admissionVerifier,
	},
	admissionControls: {
		file: C2_SOURCES.admissionControls,
		sha256: actual.sources.admissionControls,
	},
	requiredComplete,
};
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);

// --- 7. HARDENED ADMISSION verdict (never a self-declared GREEN) ------------
const admissionResult = admit({
	repoRoot: REPO,
	scratchDir: SCRATCH,
	receiptPath: outPath,
	classification: "authoritative-qualification",
	preHead: preSubject.head,
	preTree: preSubject.tree,
});
console.log(
	`OPD01C9C2C3_RH_RECEIPT_RUNNER=${JSON.stringify({
		requiredComplete,
		buildExit,
		nodeExit,
		expectedRows,
		observedDocs: observedPaths.length,
		witnessExit,
		green: cmp.green,
		compared: cmp.compared,
		passed: cmp.passed,
		controls: `${controlsSummary.controlsPassed}/${controlsSummary.controlsTotal}`,
		mutants: `${mutantsSummary.mutantsRejected}/${mutantsSummary.mutantsTotal}`,
		subjectHead: postSubject.head.slice(0, 12),
		admitted: admissionResult.admitted,
		qualifying: admissionResult.qualifying,
		rowsConsumed: admissionResult.rowsConsumed,
		admissionConditions: admissionResult.conditions.map((c) => c.condition),
	})}`,
);
for (const c of admissionResult.conditions) {
	if (c.condition !== "admitted") {
		console.error(`  ADMISSION-REJECT ${c.condition}: ${c.detail}`);
	}
}
process.exit(admissionResult.qualifying ? 0 : 1);
