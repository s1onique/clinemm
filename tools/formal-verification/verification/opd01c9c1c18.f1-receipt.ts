/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18 -- BOUNDED ACT-OWNED FRESH-BUILD
 * F1 ORACLE RECEIPT (qualification-only; versioned successor of the C17 F5
 * receipt runner).
 *
 * Freshly builds the F1 harness to JS inside the pinned nix shell (Dafny/Z3/
 * Node), runs it with Node to obtain the EXPECTED raw stream, runs the strict
 * F1 comparator + corruption controls against the ACTUAL observed raw streams,
 * and binds every load-bearing identity (source subject, model + transitive
 * include closure, comparator, controls, witness test file, vitest config,
 * toolchain, compiled artifact size/hash, raw expected/observed hashes).
 *
 * Completeness is enforced HERE: a missing/empty raw stream, a stale observed
 * document or a non-GREEN comparison/controls is a FAILURE, never an optional
 * receipt.
 *
 * Usage:
 *   bun opd01c9c1c18.f1-receipt.ts <scratch-dir> <out-receipt.json> <observed.json>...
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

const [scratchArg, outPath, ...observedPaths] = process.argv.slice(2);
if (!scratchArg || !outPath || observedPaths.length === 0) {
	console.error(
		"usage: bun opd01c9c1c18.f1-receipt.ts <scratch-dir> <out-receipt.json> <observed.json>...",
	);
	process.exit(2);
}
const SCRATCH = resolve(scratchArg);
mkdirSync(SCRATCH, { recursive: true });

const REPO = resolve(import.meta.dir, "../../..");
const VER = join(REPO, "tools/formal-verification/verification");
const HARNESS = join(VER, "opd01c9c1c18.f1.harness.dfy");
const COMPARATOR = join(VER, "opd01c9c1c18.f1.strict-correspondence.ts");
const CONTROLS = join(VER, "opd01c9c1c18.f1.comparator-controls.ts");
const WITNESS = join(
	REPO,
	"apps/vscode/src/sdk/__tests__/opd01c9c1c18.f1-transport-correspondence.test.ts",
);
const CONFIG = join(REPO, "apps/vscode/vitest.config.opd01c9c1c18.ts");
const BUN = process.env.BUN ?? join(process.env.HOME ?? "", ".bun/bin/bun");

const sha256 = (p: string) =>
	createHash("sha256").update(readFileSync(p)).digest("hex");
const sha256Text = (t: string) => createHash("sha256").update(t).digest("hex");

/** Transitive include closure of the harness (loaded DUPLICATE-FREE). */
function includeClosure(): string[] {
	const seen = new Set<string>();
	const closure: string[] = [];
	const add = (f: string) => {
		if (seen.has(f)) return;
		seen.add(f);
		closure.push(f);
	};
	add("opd01c9c1c18.f1.harness.dfy");
	for (let i = 0; i < closure.length; i += 1) {
		const text = readFileSync(join(VER, closure[i]!), "utf8");
		for (const m of text.matchAll(/^include "([^"]+)"/gm)) add(m[1]!);
	}
	return closure;
}

// --- fresh build + Node run inside the pinned nix shell -------------------
const JS = join(SCRATCH, "opd01c9c1c18.js");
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
const nix = spawnSync(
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
			XDG_CACHE_HOME: process.env.XDG_CACHE_HOME ?? "/tmp/c18-xdg-cache",
		},
	},
);
void nix;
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
	.filter((l) => l.startsWith("C18_F1_")).length;

// --- comparator + controls against the ACTUAL observed raw ----------------
const comparisonReceipt = join(SCRATCH, "comparison-receipt.json");
const cmpRun = spawnSync(
	BUN,
	[COMPARATOR, expectedRawPath, comparisonReceipt, ...observedPaths],
	{ encoding: "utf8" },
);
writeFileSync(
	join(SCRATCH, "comparator.log"),
	`${cmpRun.stdout ?? ""}${cmpRun.stderr ?? ""}`,
);
const cmp = existsSync(comparisonReceipt)
	? JSON.parse(readFileSync(comparisonReceipt, "utf8"))
	: { green: false, required: 0, executed: 0, compared: 0, passed: 0 };

const controlsDir = join(SCRATCH, "controls");
const ctlRun = spawnSync(
	BUN,
	[CONTROLS, expectedRawPath, controlsDir, ...observedPaths],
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

// --- source subject identity ---------------------------------------------
const git = (args: string[]) =>
	spawnSync("git", ["-C", REPO, ...args], { encoding: "utf8" }).stdout.trim();
const subjectHead = git(["rev-parse", "HEAD"]);
const subjectTree = git(["rev-parse", "HEAD^{tree}"]);
const statusShort = git(["status", "--short"]);

// --- bind every identity --------------------------------------------------
const closure = includeClosure().map((f) => ({
	file: f,
	sha256: sha256(join(VER, f)),
}));
const observedRaws = observedPaths.map((p) => readFileSync(p, "utf8"));
const observedRawJoined = observedRaws.join("\n");
const requiredComplete =
	buildExit === 0 &&
	nodeExit === 0 &&
	expectedRows === 20 &&
	cmp.green === true &&
	cmp.required === 20 &&
	cmp.executed === 20 &&
	cmp.compared === 360 &&
	cmp.passed === 360 &&
	Array.isArray(cmp.problems) &&
	cmp.problems.length === 0 &&
	Array.isArray(cmp.mismatches) &&
	cmp.mismatches.length === 0 &&
	controlsSummary.allOk === true &&
	controlsSummary.controlsTotal === controlsSummary.controlsPassed;

const versionOf = (f: string) =>
	existsSync(join(SCRATCH, f))
		? readFileSync(join(SCRATCH, f), "utf8").trim()
		: "unknown";

const receipt = {
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18",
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
		harness:
			"tools/formal-verification/verification/opd01c9c1c18.f1.harness.dfy",
		harnessSha256: sha256(HARNESS),
		includeClosure: closure,
		buildExit,
		nodeExit,
		compiledJsPath: JS,
		compiledJsSize: existsSync(JS) ? statSync(JS).size : 0,
		compiledJsSha256: existsSync(JS) ? sha256(JS) : null,
		rawExpectedSha256: sha256Text(expectedRaw),
		rawExpectedRows: expectedRows,
	},
	observedOracle: {
		witness:
			"apps/vscode/src/sdk/__tests__/opd01c9c1c18.f1-transport-correspondence.test.ts",
		witnessSha256: sha256(WITNESS),
		vitestConfig: "apps/vscode/vitest.config.opd01c9c1c18.ts",
		vitestConfigSha256: sha256(CONFIG),
		observedDocuments: observedPaths.map((p, i) => ({
			file: p,
			sha256: sha256Text(observedRaws[i]!),
		})),
		rawObservedSha256: sha256Text(observedRawJoined),
	},
	comparator: {
		file: "tools/formal-verification/verification/opd01c9c1c18.f1.strict-correspondence.ts",
		sha256: sha256(COMPARATOR),
		receiptSha256: existsSync(comparisonReceipt)
			? sha256(comparisonReceipt)
			: null,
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
		file: "tools/formal-verification/verification/opd01c9c1c18.f1.comparator-controls.ts",
		sha256: sha256(CONTROLS),
		exit: ctlRun.status ?? -1,
		allOk: controlsSummary.allOk,
		total: controlsSummary.controlsTotal,
		passed: controlsSummary.controlsPassed,
		baselineRestoredGreen: controlsSummary.baselineRestoredGreen,
	},
	requiredComplete,
};
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
console.log(
	`OPD01C9C1C18_F1_RECEIPT=${JSON.stringify({
		requiredComplete,
		buildExit,
		nodeExit,
		expectedRows,
		green: cmp.green,
		compared: cmp.compared,
		passed: cmp.passed,
		controlsAllOk: controlsSummary.allOk,
		controls: `${controlsSummary.controlsPassed}/${controlsSummary.controlsTotal}`,
		subjectHead: subjectHead.slice(0, 12),
	})}`,
);
process.exit(requiredComplete ? 0 : 1);
