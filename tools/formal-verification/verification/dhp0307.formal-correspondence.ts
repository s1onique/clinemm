// ACT-CLINEMM-DHP-03-07-SESSION-FORK-POINT-AND-HISTORY-CONSERVATION-01
// W2F — FAIL-CLOSED EXECUTED FORMAL-TO-PRODUCTION CORRESPONDENCE RUNNER.
//
// This runner proves nothing itself. It:
//   1. binds the invocation subject (HEAD/TREE, clean tracked tree);
//   2. statically scans the model + harness for bypass constructs;
//   3. verifies the Dafny model and harness (verification ENABLED);
//   4. compiles the verified model's EXECUTABLE harness
//      (`dafny translate js --include-runtime`, never --no-verify) into a
//      clean disposable directory and EXECUTES it under bun, capturing the
//      model decision rows;
//   5. runs the core-package vitest correspondence suite with
//      `DHP0307_ORACLE_PATH` set to those rows, requiring a JSON report with
//      ZERO failed tests and ZERO skipped tests and the exact roster population;
//   6. emits a receipt only when every decision records PASS.
//
// Run from the repository root:
//   DAFNY_BIN=<dafny> DHP0307_EVIDENCE_OUT=<fresh dir> \
//     bun tools/formal-verification/verification/dhp0307.formal-correspondence.ts
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const CORE = join(REPO, "sdk/packages/core");
const MODEL = join(HERE, "dhp0307.session-fork-cut.model.dfy");
const HARNESS = join(HERE, "dhp0307.correspondence-harness.dfy");
const CORRESPONDENCE_TEST = "src/session/dhp0307.formal-correspondence.test.ts";
const EXPECTED_ORACLE_ROWS = 12;
const EXPECTED_TESTS = 7;
const DAFNY = process.env.DAFNY_BIN ?? "dafny";
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun");
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun");

const outDirRaw = (process.env.DHP0307_EVIDENCE_OUT ?? "").trim();
if (outDirRaw.length === 0) {
	process.stderr.write("DHP0307_EVIDENCE_OUT is required (fresh evidence directory)\n");
	process.exit(2);
}
const outDir = resolve(outDirRaw);
if (existsSync(outDir) && readdirSync(outDir).length > 0) {
	process.stderr.write(`DHP0307_EVIDENCE_OUT '${outDir}' already holds evidence: refusing to overwrite\n`);
	process.exit(2);
}
mkdirSync(join(outDir, "raw"), { recursive: true });

const sha256 = (value: string | Buffer): string =>
	createHash("sha256").update(value).digest("hex");

interface ToolResult {
	status: number | null;
	out: string;
}
function run(
	cmd: string[],
	cwd: string,
	timeout = 900_000,
	env: NodeJS.ProcessEnv = process.env,
): ToolResult {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: "utf8", timeout, env });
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
const trackedDirty = git(["status", "--porcelain", "--untracked-files=no"]);
check(/^[0-9a-f]{40}$/.test(subjectHead), `SUBJECT_HEAD: ${subjectHead}`);
check(/^[0-9a-f]{40}$/.test(subjectTree), `SUBJECT_TREE: ${subjectTree}`);
check(
	trackedDirty.length === 0,
	`TRACKED_WORKTREE_DIRTY: ${trackedDirty.split("\n")[0] ?? ""}`,
);

// ---- 2. no-bypass static scan (model + harness) -------------------------
const modelSource = readFileSync(MODEL, "utf8");
const harnessSource = readFileSync(HARNESS, "utf8");
const modelSha = sha256(modelSource);
const harnessSha = sha256(harnessSource);
const forbidden: ReadonlyArray<readonly [RegExp, string]> = [
	[/\bassume\b/, "assume"],
	[/\{:axiom\b/, "axiom"],
	[/\{:verify\s+false\b/, "verify false"],
	[/\bexpect\b/, "expect"],
	[/\{:extern\b/, "extern"],
];
for (const [label, source] of [
	["model", modelSource],
	["harness", harnessSource],
] as const) {
	const stripped = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
	for (const [re, name] of forbidden) {
		check(!re.test(stripped), `NO_BYPASS: forbidden construct '${name}' in ${label}`);
	}
}

// ---- 3. Dafny verification (model + harness) -----------------------------
const verify = run([DAFNY, "verify", MODEL, HARNESS], HERE, 900_000);
writeFileSync(join(outDir, "raw", "01-dafny-verify.log"), `${verify.out}\nVERIFY_EXIT=${String(verify.status)}\n`);
check(verify.status === 0, `VERIFY: dafny verify exited ${String(verify.status)}`);
const verifyMatch = /(\d+) verified, (\d+) errors?/.exec(verify.out);
const verifiedCount = verifyMatch ? Number(verifyMatch[1]) : -1;
const errorCount = verifyMatch ? Number(verifyMatch[2]) : -1;
check(errorCount === 0, `VERIFY: error count=${String(errorCount)}`);

// ---- 4. execute the verified model harness -------------------------------
const dafnyVersion = run([DAFNY, "--version"], REPO, 60_000).out.trim();
const harnessDir = mkdtempSync(join(tmpdir(), "dhp0307-harness-"));
let translateExit: number | null = null;
let harnessRunExit: number | null = null;
let artifactSha: string | null = null;
let oracleRows: string[] = [];
let harnessLog = "";
try {
	const translate = run(
		[DAFNY, "translate", "js", "--include-runtime", HARNESS, "-o", join(harnessDir, "dhp0307witness")],
		HERE,
		900_000,
	);
	translateExit = translate.status;
	harnessLog += `TRANSLATE_EXIT=${String(translate.status)}\n${translate.out}\n`;
	check(translate.status === 0, `HARNESS: dafny translate js exited ${String(translate.status)}`);
	const built = join(harnessDir, "dhp0307witness.js");
	check(existsSync(built), "HARNESS: translated artifact missing");
	if (existsSync(built)) {
		const bytes = readFileSync(built);
		artifactSha = sha256(bytes);
		harnessLog += `ARTIFACT_SHA256=${artifactSha}\nARTIFACT_BYTES=${String(bytes.length)}\n`;
		const bunStore = join(REPO, "node_modules", ".bun");
		const bigNumDir = existsSync(bunStore)
			? readdirSync(bunStore).find((e) => e.startsWith("bignumber.js@"))
			: undefined;
		if (bigNumDir) {
			mkdirSync(join(harnessDir, "node_modules"), { recursive: true });
			try {
				symlinkSync(
					join(bunStore, bigNumDir, "node_modules", "bignumber.js"),
					join(harnessDir, "node_modules", "bignumber.js"),
					"dir",
				);
			} catch {
				// best effort; execution will fail closed below if unresolved
			}
		}
		const executed = run([BUN, built], harnessDir, 180_000);
		harnessRunExit = executed.status;
		harnessLog += `RUN_EXIT=${String(executed.status)}\n${executed.out}\n`;
		check(executed.status === 0, `HARNESS: emitted artifact exited ${String(executed.status)}`);
		oracleRows = executed.out
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.startsWith("DHP0307_ROW|"));
	}
} finally {
	rmSync(harnessDir, { recursive: true, force: true });
}
writeFileSync(join(outDir, "raw", "02-harness-translate-run.log"), harnessLog);
writeFileSync(join(outDir, "model-oracle-rows.txt"), `${oracleRows.join("\n")}\n`);
check(
	oracleRows.length === EXPECTED_ORACLE_ROWS,
	`ORACLE: rows=${String(oracleRows.length)} expected=${EXPECTED_ORACLE_ROWS}`,
);

// ---- 5. production-side correspondence (vitest, real seam) ---------------
const oraclePath = join(outDir, "model-oracle-rows.txt");
const reportPath = join(outDir, "raw", "03-correspondence-vitest.json");
const vitest = run(
	[
		BUN,
		"x",
		"vitest",
		"run",
		"--config",
		"vitest.config.ts",
		"--reporter=json",
		"--outputFile",
		reportPath,
		CORRESPONDENCE_TEST,
	],
	CORE,
	600_000,
	{ ...process.env, DHP0307_ORACLE_PATH: oraclePath },
);
writeFileSync(join(outDir, "raw", "03-correspondence-vitest.log"), `${vitest.out}\nVITEST_EXIT=${String(vitest.status)}\n`);
check(vitest.status === 0, `VITEST: exit ${String(vitest.status)}`);

interface VitestReport {
	numTotalTests?: number;
	numPassedTests?: number;
	numFailedTests?: number;
	numPendingTests?: number;
	numSkippedTests?: number;
	testResults?: Array<{
		name?: string;
		status?: string;
		assertionResults?: Array<{ fullName?: string; status?: string }>;
	}>;
}
let vitestTotal = -1;
let vitestPassed = -1;
let vitestFailed = -1;
let vitestSkipped = -1;
let vitestReportedTests = -1;
if (existsSync(reportPath)) {
	const report = JSON.parse(readFileSync(reportPath, "utf8")) as VitestReport;
	vitestTotal = report.numTotalTests ?? -1;
	vitestPassed = report.numPassedTests ?? -1;
	vitestFailed = report.numFailedTests ?? -1;
	vitestSkipped = (report.numPendingTests ?? 0) + (report.numSkippedTests ?? 0);
	const assertions = (report.testResults ?? []).flatMap((r) => r.assertionResults ?? []);
	vitestReportedTests = assertions.length;
	const notPassed = assertions
		.filter((a) => a.status !== "passed")
		.map((a) => `${a.fullName ?? "?"}:${a.status ?? "?"}`);
	check(notPassed.length === 0, `VITEST: non-passing assertions: ${notPassed.join("; ")}`);
} else {
	check(false, "VITEST: JSON report missing");
}
check(vitestFailed === 0, `VITEST: failed=${String(vitestFailed)}`);
check(vitestSkipped === 0, `VITEST: skipped=${String(vitestSkipped)} (skipped suite is not PASS)`);
check(
	vitestTotal > 0 && vitestTotal === vitestPassed,
	`VITEST: total=${String(vitestTotal)} passed=${String(vitestPassed)}`,
);
check(
	vitestReportedTests === vitestTotal,
	`VITEST: reported assertions=${String(vitestReportedTests)} total=${String(vitestTotal)}`,
);
check(vitestTotal === EXPECTED_TESTS, `VITEST: total=${String(vitestTotal)} expected=${EXPECTED_TESTS}`);

// ---- 6. receipt ----------------------------------------------------------
const pass = failures.length === 0;
const kv = [
	`DHP0307_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`,
	`SUBJECT_HEAD=${subjectHead}`,
	`SUBJECT_TREE=${subjectTree}`,
	`MODEL_SHA256=${modelSha}`,
	`HARNESS_SHA256=${harnessSha}`,
	`DAFNY_VERSION=${dafnyVersion}`,
	`VERIFY_EXIT=${String(verify.status)}`,
	`VERIFIED_COUNT=${String(verifiedCount)}`,
	`VERIFY_ERRORS=${String(errorCount)}`,
	`TRANSLATE_EXIT=${String(translateExit)}`,
	`HARNESS_RUN_EXIT=${String(harnessRunExit)}`,
	`HARNESS_ARTIFACT_SHA256=${artifactSha ?? ""}`,
	`ORACLE_ROWS=${String(oracleRows.length)}`,
	`VITEST_TOTAL=${String(vitestTotal)}`,
	`VITEST_PASSED=${String(vitestPassed)}`,
	`VITEST_FAILED=${String(vitestFailed)}`,
	`VITEST_SKIPPED=${String(vitestSkipped)}`,
	`FAILURES=${String(failures.length)}`,
];
writeFileSync(join(outDir, "dhp0307-correspondence-receipt.txt"), `${kv.join("\n")}\n`, "utf8");
if (failures.length > 0) {
	writeFileSync(join(outDir, "FAILURES.txt"), `${failures.join("\n")}\n`, "utf8");
}
process.stdout.write(`${kv.join("\n")}\n`);
for (const f of failures) process.stdout.write(`FAILURE: ${f}\n`);
process.exit(pass ? 0 : 1);
