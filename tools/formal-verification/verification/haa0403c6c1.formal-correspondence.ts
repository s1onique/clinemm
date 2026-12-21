// ACT-CLINEMM-HAA-04-03-C6-C1 — FAIL-CLOSED TRANSLATED-ORACLE CORRESPONDENCE RUNNER.
//
// Proves nothing itself. It:
//   1. binds the invocation subject (HEAD/TREE);
//   2. statically rejects a model/harness bypass construct (assume / axiom /
//      verify false / expect / extern);
//   3. translates the verified C6-C1 harness with verification ENABLED
//      (`dafny translate js --include-runtime`, never --no-verify) into a clean
//      disposable directory and EXECUTES it under bun, capturing the canonical
//      decision rows (SCOPE|, GATE|, COMPOSE|);
//   4. runs the vitest correspondence suite
//      (src/sdk/__tests__/haa0403c6c1-scope-comparability-oracle-correspondence.test.ts)
//      with HAA0403C6C1_ORACLE_PATH pointed at those rows and requires a JSON
//      report with ZERO failed tests, ZERO skipped tests and the exact roster
//      population (oracle rows + the ORACLE_ROSTER test);
//   5. emits a receipt only when every check records PASS.
//
// Run from the repository root:
//   DAFNY_BIN=/run/current-system/sw/bin/dafny \
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0403c6c1.formal-correspondence.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03-C6-C1
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const APPS = join(REPO, "apps/vscode");
const MODEL = join(HERE, "haa0403c6c1.scope-comparability.dfy");
const HARNESS = join(HERE, "haa0403c6c1.harness.dfy");
const TEST_REL = "src/sdk/__tests__/haa0403c6c1-scope-comparability-oracle-correspondence.test.ts";
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun");
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun");

function resolveDafny(): string {
	if (process.env.DAFNY_BIN !== undefined && process.env.DAFNY_BIN.length > 0) return process.env.DAFNY_BIN;
	for (const c of ["/run/current-system/sw/bin/dafny", "/opt/homebrew/bin/dafny", "/usr/local/bin/dafny"]) {
		if (existsSync(c)) return c;
	}
	return "dafny";
}
const DAFNY = resolveDafny();

function resolveNodeModules(): string {
	const local = join(REPO, "tools/formal-verification/node_modules");
	if (existsSync(join(local, "bignumber.js"))) return local;
	const bun = join(REPO, "node_modules/.bun/bignumber.js@9.3.1/node_modules");
	if (existsSync(join(bun, "bignumber.js"))) return bun;
	return local;
}

function arg(name: string): string | null {
	const i = process.argv.indexOf(name);
	return i >= 0 && i + 1 < process.argv.length ? (process.argv[i + 1] as string) : null;
}
const outDirRaw = arg("--out-dir");

const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex");

interface ToolResult {
	status: number | null;
	out: string;
}
function run(cmd: string[], cwd: string, timeout = 900_000, env: NodeJS.ProcessEnv = process.env): ToolResult {
	const [head, ...args] = cmd;
	if (head === undefined) throw new Error("empty command");
	const proc = spawnSync(head, args, { cwd, encoding: "utf8", timeout, env });
	return { status: proc.status, out: `${proc.stdout ?? ""}${proc.stderr ?? ""}` };
}

const failures: string[] = [];
const check = (ok: boolean, message: string): void => {
	if (!ok) failures.push(message);
};

// ---- 1. subject identity -------------------------------------------------
const git = (args: string[]): string => {
	const r = run(["git", ...args], REPO, 30_000);
	return r.status === 0 ? r.out.trim() : "";
};
const subjectHead = git(["rev-parse", "HEAD"]);
const subjectTree = git(["rev-parse", "HEAD^{tree}"]);
check(/^[0-9a-f]{40}$/.test(subjectHead), `SUBJECT_HEAD: ${subjectHead}`);
check(/^[0-9a-f]{40}$/.test(subjectTree), `SUBJECT_TREE: ${subjectTree}`);

// ---- 2. no-bypass static scan (model + harness) --------------------------
const modelSource = readFileSync(MODEL, "utf8");
const harnessSource = readFileSync(HARNESS, "utf8");
for (const [label, source] of [
	["model", modelSource],
	["harness", harnessSource],
] as const) {
	const stripped = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
	for (const [re, name] of [
		[/\bassume\b/, "assume"],
		[/\{:axiom\b/, "axiom"],
		[/\{:verify\s+false\b/, "verify false"],
		[/\bexpect\b/, "expect"],
		[/\{:extern\b/, "extern"],
	] as const) {
		check(!re.test(stripped), `NO_BYPASS: forbidden construct '${name}' in ${label}`);
	}
}
// ---- 3. translate + execute the verified model harness -------------------
const harnessDir = mkdtempSync(join(tmpdir(), "haa0403c6c1-correspondence-"));
let translateExit: number | null = null;
let harnessRunExit: number | null = null;
let artifactSha: string | null = null;
let oracleRows: string[] = [];
let harnessLog = "";
try {
	symlinkSync(resolveNodeModules(), join(harnessDir, "node_modules"), "dir");
	const translate = run(
		[DAFNY, "translate", "js", "--include-runtime", HARNESS, "-o", join(harnessDir, "harness")],
		HERE,
	);
	translateExit = translate.status;
	harnessLog += `TRANSLATE_EXIT=${String(translate.status)}\n${translate.out}\n`;
	check(translate.status === 0, `HARNESS: dafny translate js exited ${String(translate.status)}`);
	const built = join(harnessDir, "harness.js");
	check(existsSync(built), "HARNESS: translated artifact missing");
	if (existsSync(built)) {
		const bytes = readFileSync(built);
		artifactSha = sha256(bytes);
		harnessLog += `ARTIFACT_SHA256=${artifactSha}\nARTIFACT_BYTES=${String(bytes.length)}\n`;
		const executed = run([BUN, built], harnessDir, 180_000);
		harnessRunExit = executed.status;
		harnessLog += `RUN_EXIT=${String(executed.status)}\n${executed.out}\n`;
		check(executed.status === 0, `HARNESS: emitted artifact exited ${String(executed.status)}`);
		oracleRows = executed.out
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => /^(SCOPE|GATE|COMPOSE)\|/.test(l));
	}
} finally {
	rmSync(harnessDir, { recursive: true, force: true });
}
check(oracleRows.length > 0, "ORACLE: no model rows produced (empty roster is not PASS)");

// ---- 4. production-side correspondence (vitest, real seams) --------------
const oracleText = `${oracleRows.join("\n")}\n`;
let reportPath: string;
if (outDirRaw !== null) {
	const outDir = resolve(REPO, outDirRaw);
	mkdirSync(outDir, { recursive: true });
	writeFileSync(join(outDir, "raw-correspondence-harness-translate-run.log"), harnessLog);
	writeFileSync(join(outDir, "haa0403c6c1-model-oracle-rows.txt"), oracleText);
	reportPath = join(outDir, "raw-correspondence-vitest.json");
	const vitest = run(
		[BUN, "x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", "--outputFile", reportPath, TEST_REL],
		APPS,
		600_000,
		{ ...process.env, HAA0403C6C1_ORACLE_PATH: join(outDir, "haa0403c6c1-model-oracle-rows.txt") },
	);
	writeFileSync(join(outDir, "raw-correspondence-vitest.log"), `${vitest.out}\nVITEST_EXIT=${String(vitest.status)}\n`);
	check(vitest.status === 0, `VITEST: exit ${String(vitest.status)}`);
} else {
	writeFileSync(join(tmpdir(), "haa0403c6c1-oracle-rows.txt"), oracleText);
	reportPath = join(tmpdir(), "haa0403c6c1-correspondence-vitest.json");
	const vitest = run(
		[BUN, "x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", "--outputFile", reportPath, TEST_REL],
		APPS,
		600_000,
		{ ...process.env, HAA0403C6C1_ORACLE_PATH: join(tmpdir(), "haa0403c6c1-oracle-rows.txt") },
	);
	check(vitest.status === 0, `VITEST: exit ${String(vitest.status)}`);
}
interface VitestReport {
	numTotalTests?: number;
	numPassedTests?: number;
	numFailedTests?: number;
	numPendingTests?: number;
	numSkippedTests?: number;
	testResults?: Array<{ assertionResults?: Array<{ fullName?: string; status?: string }> }>;
}
let vitestTotal = -1;
let vitestPassed = -1;
let vitestFailed = -1;
let vitestSkipped = -1;
let vitestReported = -1;
if (existsSync(reportPath)) {
	const report = JSON.parse(readFileSync(reportPath, "utf8")) as VitestReport;
	vitestTotal = report.numTotalTests ?? -1;
	vitestPassed = report.numPassedTests ?? -1;
	vitestFailed = report.numFailedTests ?? -1;
	vitestSkipped = (report.numPendingTests ?? 0) + (report.numSkippedTests ?? 0);
	const assertions = (report.testResults ?? []).flatMap((r) => r.assertionResults ?? []);
	vitestReported = assertions.length;
	const notPassed = assertions
		.filter((a) => a.status !== "passed")
		.map((a) => `${a.fullName ?? "?"}:${a.status ?? "?"}`);
	check(notPassed.length === 0, `VITEST: non-passing assertions: ${notPassed.join("; ")}`);
} else {
	check(false, "VITEST: JSON report missing");
}
check(vitestFailed === 0, `VITEST: failed=${String(vitestFailed)}`);
check(vitestSkipped === 0, `VITEST: skipped=${String(vitestSkipped)} (a skipped suite is not PASS)`);
check(
	vitestTotal > 0 && vitestTotal === vitestPassed,
	`VITEST: total=${String(vitestTotal)} passed=${String(vitestPassed)}`,
);
check(
	vitestReported === vitestTotal,
	`VITEST: reported assertions=${String(vitestReported)} total=${String(vitestTotal)}`,
);
check(
	oracleRows.length === vitestTotal - 1,
	`VITEST: roster rows=${String(oracleRows.length)} expected total-1=${String(vitestTotal - 1)}`,
);

// ---- 5. receipt ----------------------------------------------------------
const dafnyVersion = run([DAFNY, "--version"], REPO, 60_000).out.trim();
const pass = failures.length === 0;
const kv = [
	`HAA0403C6C1_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`,
	`SUBJECT_HEAD=${subjectHead}`,
	`SUBJECT_TREE=${subjectTree}`,
	`MODEL_SHA256=${sha256(modelSource)}`,
	`HARNESS_SHA256=${sha256(harnessSource)}`,
	`TEST_SHA256=${sha256(readFileSync(join(APPS, TEST_REL), "utf8"))}`,
	`DAFNY_VERSION=${dafnyVersion}`,
	`TRANSLATE_EXIT=${String(translateExit)}`,
	`HARNESS_RUN_EXIT=${String(harnessRunExit)}`,
	`HARNESS_ARTIFACT_SHA256=${artifactSha ?? ""}`,
	`ORACLE_ROWS=${String(oracleRows.length)}`,
	`VITEST_TOTAL=${String(vitestTotal)}`,
	`VITEST_PASSED=${String(vitestPassed)}`,
	`VITEST_FAILED=${String(vitestFailed)}`,
	`VITEST_SKIPPED=${String(vitestSkipped)}`,
	`FAILURES=${String(failures.length)}`,
].join("\n");
if (outDirRaw !== null) {
	const outDir = resolve(REPO, outDirRaw);
	writeFileSync(join(outDir, "haa0403c6c1-correspondence-receipt.txt"), `${kv}\n`, "utf8");
	if (failures.length > 0) {
		writeFileSync(join(outDir, "FAILURES-correspondence.txt"), `${failures.join("\n")}\n`, "utf8");
	}
}
process.stdout.write(`${kv}\n`);
for (const f of failures) process.stdout.write(`FAILURE: ${f}\n`);
process.exit(pass ? 0 : 1);


