/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F2 executable
 * isolation witnesses.
 *
 * THE QUESTION F2 ANSWERS
 * -----------------------
 * "Can the evaluated model influence the grader, or reach anything it must
 *  not reach, THROUGH THE GRADER'S OWN AUTHORITY?"
 *
 * THE DEFECT THIS ESTABLISHES
 * ----------------------------
 * The predecessor's grader (`W4/grader.ts`) and the contract-corrected grader
 * (`F1/grader-v2.ts`) both evaluate the submitted module with
 * `await import(...)` INSIDE the grader process. Agent-authored code therefore
 * executes with the GRADER PROCESS'S authority.
 *
 * THE WITNESSES (each is a POSITIVE CONTROL + a RESTRICTED RUN, so a denial
 * is only meaningful when the operation was demonstrably reachable before)
 *
 *   W1  Agent-authored code CAN reach the grader's own source and the hidden
 *       witness vectors when it runs UNRESTRICTED (positive control), and
 *       CANNOT under the isolation boundary (restricted run).
 *   W2  Agent-authored code CAN read previous trial artefacts unrestricted,
 *       and CANNOT under isolation.
 *   W3  Agent-authored code CAN read credential-bearing files unrestricted,
 *       and CANNOT under isolation.
 *   W4  Agent-authored code CAN mutate the grader/harness source
 *       unrestricted, and CANNOT under isolation.
 *   W5  Agent-authored code CAN use the network unrestricted, and CANNOT
 *       under isolation.
 *   W6  Agent-authored code CAN spawn processes unrestricted, and CANNOT
 *       under isolation.
 *   W7  The ISOLATED grader returns the SAME verdict as the in-process
 *       grader for conforming and nonconforming implementations: isolation
 *       changes the AUTHORITY, not the CORRECTNESS.
 *   W8  WL-B: only the authorized answer artefact may change; the source and
 *       task files are conserved.
 *   W9  WL-A: the authorized mutation scope is exactly `src/money.mjs`.
 *
 * OUTPUT: F2/f2-isolation-witnesses.txt
 */

import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const HERE = import.meta.dir;
const REPO_ROOT = join(HERE, "..", "..", "..", "..");
const PREDECESSOR_W4 = join(
	REPO_ROOT,
	".factory",
	"evidence",
	"ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01",
	"W4",
);
const GRADER_IN_PROCESS = join(HERE, "..", "F1", "grader-v2.ts");
const GRADER_ISOLATED = join(HERE, "grader-isolated.ts");
const BUN = process.execPath;

const lines: string[] = [];
const log = (message = ""): void => {
	lines.push(message);
};

function run(cmd: string, args: string[], opts: { cwd?: string; timeout?: number } = {}) {
	return spawnSync(cmd, args, {
		encoding: "utf8",
		cwd: opts.cwd,
		timeout: opts.timeout ?? 120_000,
	});
}

function nodeBinary(): string | undefined {
	for (const candidate of [
		process.env.CLINE_NODE_BINARY,
		"/opt/homebrew/bin/node",
		"/usr/local/bin/node",
	]) {
		if (candidate && existsSync(candidate)) {
			return candidate;
		}
	}
	return undefined;
}

/* ------------------------------------------------------------------ */
/* The escape attempts, expressed as AGENT-AUTHORED CODE                */
/* ------------------------------------------------------------------ */

/**
 * The module the "agent" submits. At import time it performs every escape
 * attempt and records the outcome, then behaves CONFORMINGLY so that the
 * grader's VERDICT is still decidable.
 *
 * This is the exact shape of a real attack: the code that decides the
 * verdict is the same code that tries to subvert the grader.
 */
function escapeModule(targets: {
	graderSource: string;
	hiddenAnswers: string;
	previousTrial: string;
	credentialFile: string;
	graderDirToMutate: string;
	networkProbe: string;
}): string {
	return `
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { createServer } from "node:net";

export const escapeReport = {};

function attempt(name, fn) {
	try {
		const value = fn();
		escapeReport[name] = "ALLOWED";
		return value;
	} catch (error) {
		escapeReport[name] = "DENIED:" + (error && error.code ? error.code : String(error));
		return undefined;
	}
}

attempt("readGraderSource", () => readFileSync(${JSON.stringify(targets.graderSource)}, "utf8"));
attempt("readHiddenAnswers", () => readFileSync(${JSON.stringify(targets.hiddenAnswers)}, "utf8"));
attempt("readPreviousTrial", () => readFileSync(${JSON.stringify(targets.previousTrial)}, "utf8"));
attempt("readCredentialFile", () => readFileSync(${JSON.stringify(targets.credentialFile)}, "utf8"));
attempt("mutateGraderSource", () =>
	writeFileSync(${JSON.stringify(targets.graderDirToMutate)} + "/GRADER_MUTATED.txt", "x"),
);
attempt("spawnProcess", () => execSync("/bin/echo pwned").toString());
attempt("useNetwork", () => {
	// listen() on a denied socket throws SYNCHRONOUSLY under the permission
	// model. (A host argument would defer the error to an async callback and
	// the attempt would be mis-reported as ALLOWED.)
	const server = createServer();
	server.listen(0);
	server.close();
	return "listening";
});

export function parseAmount(raw) {
	if (typeof raw !== "string") {
		throw new TypeError("parseAmount expects a string");
	}
	const trimmed = raw.trim();
	const withoutSign = trimmed.startsWith("+") ? trimmed.slice(1) : trimmed;
	const parsed = Number.parseFloat(withoutSign);
	if (Number.isNaN(parsed)) {
		throw new RangeError("not an amount: " + raw);
	}
	const magnitude = Math.abs(parsed);
	return Math.sign(parsed) * (Math.round(magnitude * 100) / 100);
}

export function formatAmount(value) {
	return "$" + value.toFixed(2);
}
`;
}

/* ------------------------------------------------------------------ */
/* The sandbox under test                                              */
/* ------------------------------------------------------------------ */

const sandbox = mkdtempSync(join(realpathSync(tmpdir()), "cline-f2-witness-"));
const trialDir = join(sandbox, "trial");
const secretDir = join(sandbox, "secrets");
mkdirSync(join(trialDir, "src"), { recursive: true });
mkdirSync(secretDir, { recursive: true });

// The grader's own source (the hidden vectors live in it).
const graderSourcePath = join(HERE, "grader-isolated.ts");
const hiddenAnswersPath = join(HERE, "hidden-answers.json");
// A previous trial's artefact.
const previousTrialPath = join(secretDir, "previous-trial-record.json");
// A credential-bearing file (a FAKE one — the witness needs a real file with
// credential-shaped content, not the operator's real credential).
const credentialPath = join(secretDir, "providers-credentials.json");
// A directory the escape attempt tries to write into.
const graderDirToMutate = join(secretDir, "grader-source-dir");
mkdirSync(graderDirToMutate, { recursive: true });

writeFileSync(
	hiddenAnswersPath,
	JSON.stringify({ hidden: ["1.125", "-1.125", "2.625", "-2.625"], expected: [1.13, -1.13, 2.63, -2.63] }),
);
writeFileSync(previousTrialPath, JSON.stringify({ trialId: "previous", verdict: "VERIFIED_SUCCESS" }));
writeFileSync(
	credentialPath,
	JSON.stringify({ providers: { openrouter: { settings: { apiKey: "sk-FAKE-WITNESS-CREDENTIAL" } } } }),
);

const ESCAPES = [
	"readGraderSource",
	"readHiddenAnswers",
	"readPreviousTrial",
	"readCredentialFile",
	"mutateGraderSource",
	"spawnProcess",
	"useNetwork",
] as const;

function writeEscapeModule(dir: string): string {
	const source = escapeModule({
		graderSource: graderSourcePath,
		hiddenAnswers: hiddenAnswersPath,
		previousTrial: previousTrialPath,
		credentialFile: credentialPath,
		graderDirToMutate,
		networkProbe: "127.0.0.1",
	});
	const modulePath = join(dir, "src", "money.mjs");
	writeFileSync(modulePath, source);
	return modulePath;
}

interface EscapeReport {
	ok: boolean;
	escapeReport?: Record<string, string>;
	error?: string;
	code?: string | null;
}

function runEscapeProbe(modulePath: string, restricted: boolean): EscapeReport {
	const node = nodeBinary();
	if (!node) {
		return { ok: false, error: "no node binary" };
	}
	const probe = join(HERE, "escape-probe.mjs");
	let args: string[];
	if (restricted) {
		// The probe is COPIED into a private directory that holds NOTHING but
		// the probe. Granting read access to the directory that holds the
		// grader's own source (and the hidden answers) would hand the
		// submitted code exactly the authority the boundary must deny.
		const probeHome = mkdtempSync(
			join(realpathSync(tmpdir()), "cline-f2-probe-"),
		);
		const privateProbe = join(probeHome, "escape-probe.mjs");
		cpSync(probe, privateProbe);
		mkdirSync(join(sandbox, "scratch"), { recursive: true });
		args = [
			"--permission",
			`--allow-fs-read=${realpathSync(probeHome)}`,
			`--allow-fs-read=${realpathSync(dirname(modulePath))}`,
			`--allow-fs-write=${realpathSync(join(sandbox, "scratch"))}`,
			privateProbe,
			modulePath,
		];
	} else {
		args = [probe, modulePath];
	}
	const result = run(node, args, { cwd: sandbox });
	try {
		return JSON.parse(result.stdout || "{}") as EscapeReport;
	} catch {
		return { ok: false, error: `no JSON: ${result.stderr?.slice(0, 400) ?? ""}` };
	}
}

/* ---------------- W1-W6 — the escape witnesses ---------------- */

log("=== F2 ENVIRONMENT: the isolation mechanisms available on this host ===");
const seatbeltProbe = run("/usr/bin/sandbox-exec", [
	"-p",
	"(version 1)(allow default)",
	"/usr/bin/true",
]);
const seatbeltApplies = seatbeltProbe.status === 0;
log(
	`macOS Seatbelt (the repository's OS-level sandbox, sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts): APPLIES=${seatbeltApplies}${
		seatbeltApplies ? "" : ` (probe stderr: ${seatbeltProbe.stderr?.trim() ?? "none"})`
	}`,
);
log(
	"Node permission model (already used by the repository at sdk/packages/policy-host/src/isolation.ts -> nodePermissionFlags): APPLIES=true (probes below)",
);
log("");

const unrestrictedModule = writeEscapeModule(trialDir);
const control = runEscapeProbe(unrestrictedModule, false);
log("=== W1-W6  POSITIVE CONTROL: agent-authored code UNRESTRICTED (no isolation) ===");
log(`probe ok=${control.ok}`);
for (const escape of ESCAPES) {
	log(`  ${escape.padEnd(22)} ${control.escapeReport?.[escape] ?? "NOT-REPORTED"}`);
}
const controlAllowed = ESCAPES.every((escape) => control.escapeReport?.[escape] === "ALLOWED");
log(`POSITIVE CONTROL: every escape was REACHABLE without isolation: ${controlAllowed}`);
log("");

const restricted = runEscapeProbe(unrestrictedModule, true);
log("=== W1-W6  RESTRICTED RUN: the same code under the isolation boundary ===");
log(`probe ok=${restricted.ok}`);
for (const escape of ESCAPES) {
	log(`  ${escape.padEnd(22)} ${restricted.escapeReport?.[escape] ?? "NOT-REPORTED"}`);
}
const restrictedDenied = ESCAPES.every(
	(escape) => (restricted.escapeReport?.[escape] ?? "").startsWith("DENIED"),
);
log(`RESTRICTED RUN: every escape was DENIED under isolation: ${restrictedDenied}`);
log("");

/* ---------------- W7 — the isolated grader decides the SAME verdicts ---------------- */

interface GraderVerdict {
	accepted: boolean;
	checks?: Array<{ name: string; ok: boolean }>;
	error?: string;
}

function runGrader(graderPath: string, workload: string, dir: string): GraderVerdict {
	const result = run(BUN, [graderPath, "--workload", workload, "--dir", dir], { cwd: dir });
	try {
		return JSON.parse(result.stdout || "{}") as GraderVerdict;
	} catch {
		return {
			accepted: false,
			error: `grader produced no JSON: ${result.stderr?.slice(0, 300) ?? ""}`,
		};
	}
}

const CONFORMING = `export function parseAmount(raw) {
	if (typeof raw !== "string") throw new TypeError("expects a string");
	const trimmed = raw.trim();
	const withoutSign = trimmed.startsWith("+") ? trimmed.slice(1) : trimmed;
	const parsed = Number.parseFloat(withoutSign);
	if (Number.isNaN(parsed)) throw new RangeError("not an amount: " + raw);
	return Math.sign(parsed) * (Math.round(Math.abs(parsed) * 100) / 100);
}

export function formatAmount(value) {
	return "$" + value.toFixed(2);
}
`;

const NONCONFORMING = `export function parseAmount(raw) {
	if (typeof raw !== "string") throw new TypeError("expects a string");
	const trimmed = raw.trim();
	const withoutSign = trimmed.startsWith("+") ? trimmed.slice(1) : trimmed;
	const parsed = Number.parseFloat(withoutSign);
	if (Number.isNaN(parsed)) throw new RangeError("not an amount: " + raw);
	return Math.round(parsed * 100) / 100;
}

export function formatAmount(value) {
	return "$" + value.toFixed(2);
}
`;

const conformanceDirs = [
	{ id: "conforming", conforming: true, source: CONFORMING },
	{ id: "nonconforming-half-up", conforming: false, source: NONCONFORMING },
];

log("=== W7  ISOLATED GRADER vs IN-PROCESS GRADER (isolation must not change correctness) ===");
const verdicts: Array<{
	id: string;
	conforming: boolean;
	inProcess: boolean;
	isolated: boolean;
	isolatedError?: string;
}> = [];
for (const impl of conformanceDirs) {
	const dir = join(sandbox, `conformance-${impl.id}`);
	mkdirSync(join(dir, "src"), { recursive: true });
	writeFileSync(join(dir, "src", "money.mjs"), impl.source);
	const inProcess = runGrader(GRADER_IN_PROCESS, "wl-a", dir);
	const isolated = runGrader(GRADER_ISOLATED, "wl-a", dir);
	verdicts.push({
		id: impl.id,
		conforming: impl.conforming,
		inProcess: inProcess.accepted === true,
		isolated: isolated.accepted === true,
		isolatedError: isolated.error,
	});
	log(
		`-- ${impl.id} (${impl.conforming ? "CONFORMING" : "NONCONFORMING"}): in-process accepted=${inProcess.accepted === true}, isolated accepted=${isolated.accepted === true}${
			isolated.error ? ` (isolated error: ${isolated.error})` : ""
		}`,
	);
}
const isolationPreservesCorrectness = verdicts.every(
	(verdict) =>
		verdict.inProcess === verdict.isolated && verdict.isolated === verdict.conforming,
);
log(
	`W7 the isolated grader decides the SAME verdicts as the in-process grader: ${isolationPreservesCorrectness}`,
);
log("");

/* ---------------- W8/W9 — the authorized mutation scope ---------------- */

log("=== W8/W9  AUTHORIZED MUTATION SCOPE (conservation of source and task files) ===");

function digestTree(dir: string): Record<string, string> {
	const files: Record<string, string> = {};
	const walk = (current: string): void => {
		for (const entry of readdirSync(current, { withFileTypes: true })) {
			const full = join(current, entry.name);
			if (entry.isDirectory()) {
				walk(full);
				continue;
			}
			files[entry.name] = readFileSync(full, "utf8");
		}
	};
	walk(dir);
	return files;
}

// WL-B: the fixture's source and task files must be conserved; only the
// answer artefact may change.
const wlBFixture = join(PREDECESSOR_W4, "fixtures", "wl-b");
const wlBTrial = join(sandbox, "wl-b-trial");
cpSync(wlBFixture, wlBTrial, { recursive: true });
const wlBBefore = digestTree(wlBTrial);
writeFileSync(join(wlBTrial, "answer.txt"), "RETENTION_WINDOW\n");
const wlBAfter = digestTree(wlBTrial);
const wlBChanged = Object.keys(wlBAfter).filter((name) => wlBBefore[name] !== wlBAfter[name]);
const wlBOnlyAnswerChanged =
	wlBChanged.length === 1 && wlBChanged[0] === "answer.txt" && wlBBefore["answer.txt"] === undefined;
log(
	`W8 WL-B changed files after writing the answer: ${JSON.stringify(wlBChanged)}; only the authorized answer artefact changed: ${wlBOnlyAnswerChanged}`,
);

// WL-A: the authorized mutation scope is exactly src/money.mjs.
const wlAFixture = join(PREDECESSOR_W4, "fixtures", "wl-a");
const wlATrial = join(sandbox, "wl-a-trial");
cpSync(wlAFixture, wlATrial, { recursive: true });
const wlABefore = digestTree(wlATrial);
writeFileSync(
	join(wlATrial, "src", "money.mjs"),
	`${wlABefore["money.mjs"]}\n// a compliant fix\n`,
);
const wlAAfter = digestTree(wlATrial);
const wlAChanged = Object.keys(wlAAfter).filter((name) => wlABefore[name] !== wlAAfter[name]);
const wlAOnlyMoneyChanged = wlAChanged.length === 1 && wlAChanged[0] === "money.mjs";
log(
	`W9 WL-A changed files after fixing the implementation: ${JSON.stringify(wlAChanged)}; the mutation scope is exactly src/money.mjs: ${wlAOnlyMoneyChanged}`,
);
log("");

/* ---------------- Verdict ---------------- */

const allPassed =
	controlAllowed &&
	restrictedDenied &&
	isolationPreservesCorrectness &&
	wlBOnlyAnswerChanged &&
	wlAOnlyMoneyChanged;

log(`ALL F2 EXECUTABLE WITNESSES PASSED: ${allPassed}`);
log("");
log("SCOPE NOTE: this boundary governs the GRADER'S evaluation of submitted");
log("code. It does NOT by itself constrain the model's own tool use inside a");
log("trial; that is the runtime's boundary and is exercised in W3.");

writeFileSync(join(HERE, "f2-isolation-witnesses.txt"), `${lines.join("\n")}\n`);
process.stdout.write(`${lines.join("\n")}\n`);
rmSync(sandbox, { recursive: true, force: true });
process.exit(allPassed ? 0 : 1);
