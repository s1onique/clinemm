/**
 * ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01 --
 * BOUNDED ACT-OWNED FRESH-BUILD R/H ORACLE RECEIPT (qualification-only).
 *
 * FRESHLY regenerates EVERY oracle input (never reuses outputs as inputs):
 *   - rebuilds the JS oracle from the committed harness inside the pinned nix
 *     shell (Dafny/Z3/Node) and runs it with Node for the EXPECTED raw stream;
 *   - re-runs the REAL-SEAM witness (bunx vitest) and extracts the fresh
 *     OBSERVED payloads (one per route);
 *   - runs the strict comparator, the corruption controls and the Dafny
 *     transition mutants against those fresh bytes;
 *   - binds the subject head/tree, every qualification-source hash, the
 *     transitive include closure, the compiled artifact size/hash, the raw
 *     streams and every gate exit.
 *
 * Usage: bun .../opd01c9c2c2.rh-resume-receipt.ts <scratch-dir> <out-receipt.json>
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

const [scratchArg, outPath] = process.argv.slice(2);
if (!scratchArg || !outPath) {
	console.error(
		"usage: bun opd01c9c2c2.rh-resume-receipt.ts <scratch-dir> <out-receipt.json>",
	);
	process.exit(2);
}
const SCRATCH = resolve(scratchArg);
mkdirSync(SCRATCH, { recursive: true });

const REPO = resolve(import.meta.dir, "../../..");
const VER = join(REPO, "tools/formal-verification/verification");
const HARNESS_NAME = "opd01c9c2c2.rh-resume.harness.dfy";
const HARNESS = join(VER, HARNESS_NAME);
const MODEL = join(VER, "opd01c9c2c2.rh-resume.dfy");
const COMPARATOR = join(VER, "opd01c9c2c2.rh-resume.strict-correspondence.ts");
const CONTROLS = join(
	VER,
	"opd01c9c2c2.rh-resume.comparator-controls.ts",
);
const MUTANTS = join(VER, "opd01c9c2c2.rh-resume.mutants.ts");
const WITNESS = join(
	REPO,
	"apps/vscode/src/sdk/__tests__/opd01c9c2c2.rh-resume-correspondence.test.ts",
);
const CONFIG = join(REPO, "apps/vscode/vitest.config.opd01c9c2c2.ts");
const BUN = process.env.BUN ?? join(process.env.HOME ?? "", ".bun/bin/bun");

const sha256 = (p: string) =>
	createHash("sha256").update(readFileSync(p)).digest("hex");
const sha256Text = (t: string) =>
	createHash("sha256").update(t).digest("hex");

/** Transitive include closure (loaded DUPLICATE-FREE). */
function includeClosure(): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	const add = (f: string) => {
		if (seen.has(f)) return;
		seen.add(f);
		out.push(f);
	};
	add(HARNESS_NAME);
	for (let i = 0; i < out.length; i += 1) {
		const text = readFileSync(join(VER, out[i]!), "utf8");
		for (const m of text.matchAll(/^include "([^"]+)"/gm)) add(m[1]!);
	}
	return out;
}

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
	[
		"develop",
		`path:${REPO}/tools/formal-verification`,
		"--command",
		"bash",
		"-c",
		nixScript,
	],
	{
		encoding: "utf8",
		env: {
			...process.env,
			XDG_CACHE_HOME: process.env.XDG_CACHE_HOME ?? "/tmp/c2c2-xdg-cache",
			XDG_STATE_HOME: process.env.XDG_STATE_HOME ?? "/tmp/c2c2-xdg-state",
		},
	},
);
const buildExit = Number(
	readFileSync(join(SCRATCH, "build-exit.txt"), "utf8").trim(),
);
const nodeExit = Number(
	readFileSync(join(SCRATCH, "node-exit.txt"), "utf8").trim(),
);
const expectedRawPath = join(SCRATCH, "raw-expected.txt");
const expectedRaw = existsSync(expectedRawPath)
	? readFileSync(expectedRawPath, "utf8")
	: "";
const expectedRows = expectedRaw
	.split("\n")
	.filter((l) => l.startsWith("RH_")).length;
writeFileSync(
	join(SCRATCH, "model-rows.txt"),
	expectedRaw
		.split("\n")
		.filter((l) => l.startsWith("RH_"))
		.join("\n") + "\n",
);
const modelRowsPath = join(SCRATCH, "model-rows.txt");

// --- 2. FRESH observed payloads: re-run the real-seam witness --------------
const witnessRun = spawnSync(
	BUN,
	["x", "vitest", "run", "--config", "vitest.config.opd01c9c2c2.ts"],
	{ cwd: join(REPO, "apps/vscode"), encoding: "utf8", env: process.env },
);
writeFileSync(
	join(SCRATCH, "witness.log"),
	`${witnessRun.stdout ?? ""}${witnessRun.stderr ?? ""}`,
);
writeFileSync(
	join(SCRATCH, "witness-exit.txt"),
	`${witnessRun.status ?? -1}\n`,
);
const witnessLog = `${witnessRun.stdout ?? ""}${witnessRun.stderr ?? ""}`;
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

// --- 3. strict comparator over the FRESH bytes ----------------------------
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
	: { green: false, required: 0, executed: 0, compared: 0, passed: 0 };

// --- 4. corruption controls ------------------------------------------------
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

// --- 5. Dafny transition mutants ------------------------------------------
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

// --- 6. subject + identity binding ----------------------------------------
const git = (args: string[]) =>
	spawnSync("git", ["-C", REPO, ...args], { encoding: "utf8" }).stdout.trim();
const subjectHead = git(["rev-parse", "HEAD"]);
const subjectTree = git(["rev-parse", "HEAD^{tree}"]);
const statusShort = git(["status", "--short"]);

const closure = includeClosure().map((f) => ({
	file: f,
	sha256: sha256(join(VER, f)),
}));
const observedRaws = observedPaths.map((p) => readFileSync(p, "utf8"));
const observedRawJoined = observedRaws.join("\n");

const witnessExit = Number(
	readFileSync(join(SCRATCH, "witness-exit.txt"), "utf8").trim(),
);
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

const versionOf = (f: string) =>
	existsSync(join(SCRATCH, f))
		? readFileSync(join(SCRATCH, f), "utf8").trim()
		: "unknown";

const receipt = {
	actId:
		"ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01",
	generatedAt: new Date().toISOString(),
	authority: "bounded ACT-owned runner (no global canonical admission)",
	subject: {
		head: subjectHead,
		tree: subjectTree,
		worktreeStatusShort: statusShort,
	},
	toolchain: {
		dafny: versionOf("dafny-version.txt"),
		z3: versionOf("z3-version.txt"),
		node: versionOf("node-version.txt"),
		bun: spawnSync(BUN, ["--version"], { encoding: "utf8" }).stdout.trim(),
	},
	expectedOracle: {
		harness: `tools/formal-verification/verification/${HARNESS_NAME}`,
		harnessSha256: sha256(HARNESS),
		modelSha256: sha256(MODEL),
		includeClosure: closure,
		buildExit,
		nodeExit,
		compiledJsSize: existsSync(JS) ? statSync(JS).size : 0,
		compiledJsSha256: existsSync(JS) ? sha256(JS) : null,
		rawExpectedSha256: sha256Text(expectedRaw),
		rawExpectedRows: expectedRows,
	},
	observedOracle: {
		witness:
			"apps/vscode/src/sdk/__tests__/opd01c9c2c2.rh-resume-correspondence.test.ts",
		witnessSha256: sha256(WITNESS),
		vitestConfig: "apps/vscode/vitest.config.opd01c9c2c2.ts",
		vitestConfigSha256: sha256(CONFIG),
		witnessExit,
		observedDocuments: observedPaths.map((p, i) => ({
			file: p,
			sha256: sha256Text(observedRaws[i]!),
		})),
		rawObservedSha256: sha256Text(observedRawJoined),
		boundaryProbes: probes.length,
	},
	comparator: {
		file: "tools/formal-verification/verification/opd01c9c2c2.rh-resume.strict-correspondence.ts",
		sha256: sha256(COMPARATOR),
		exit: cmpRun.status ?? -1,
		green: cmp.green,
		required: cmp.required,
		executed: cmp.executed,
		compared: cmp.compared,
		passed: cmp.passed,
		expectedCompared: cmp.expectedCompared,
		problemCount: Array.isArray(cmp.problems) ? cmp.problems.length : null,
		mismatchCount: Array.isArray(cmp.mismatches) ? cmp.mismatches.length : null,
		rowResults: cmp.rowResults,
	},
	controls: {
		file: "tools/formal-verification/verification/opd01c9c2c2.rh-resume.comparator-controls.ts",
		sha256: sha256(CONTROLS),
		exit: ctlRun.status ?? -1,
		allOk: controlsSummary.allOk,
		total: controlsSummary.controlsTotal,
		passed: controlsSummary.controlsPassed,
		baselineRestoredGreen: controlsSummary.baselineRestoredGreen,
	},
	mutants: {
		file: "tools/formal-verification/verification/opd01c9c2c2.rh-resume.mutants.ts",
		sha256: sha256(MUTANTS),
		exit: mutRun.status ?? -1,
		allRejected: mutantsSummary.allRejected,
		total: mutantsSummary.mutantsTotal,
		rejected: mutantsSummary.mutantsRejected,
		baselineClean: mutantsSummary.baselineClean,
	},
	requiredComplete,
};
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
console.log(
	`OPD01C9C2C2_RH_RECEIPT=${JSON.stringify({
		requiredComplete,
		buildExit,
		nodeExit,
		expectedRows,
		observedDocs: observedPaths.length,
		witnessExit,
		green: cmp.green,
		compared: cmp.compared,
		passed: cmp.passed,
		controlsAllOk: controlsSummary.allOk,
		controls: `${controlsSummary.controlsPassed}/${controlsSummary.controlsTotal}`,
		mutants: `${mutantsSummary.mutantsRejected}/${mutantsSummary.mutantsTotal}`,
		subjectHead: subjectHead.slice(0, 12),
	})}`,
);
process.exit(requiredComplete ? 0 : 1);


