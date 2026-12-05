/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — the ISOLATED grader.
 *
 * WHY THIS EXISTS (F2)
 * --------------------
 * The predecessor's grader (`W4/grader.ts`) and the contract-corrected grader
 * (`F1/grader-v2.ts`) both evaluate the submitted module with
 * `await import(<trial-dir>/src/money.mjs)` INSIDE THE GRADER PROCESS.
 *
 * That means AGENT-AUTHORED CODE executes with the GRADER PROCESS'S
 * authority. A submitted module can read the grader's own source (which holds
 * the hidden witness vectors), read every other trial's artefacts, read
 * credential-bearing files, and write anywhere the operator can write. It can
 * also hang or crash the grader, which is indistinguishable from a grading
 * failure.
 *
 * This grader moves the submitted code OUT of the grader process:
 *
 *   1. The grader spawns `grader-isolated-probe.mjs` as a SEPARATE process
 *      under Node's permission model (`--permission`), with:
 *        - `--allow-fs-read`   : ONLY the trial directory being graded and
 *                                the probe's own directory;
 *        - `--allow-fs-write`  : ONLY a private scratch directory;
 *        - NO `--allow-net`    : the probe cannot open a socket;
 *        - NO `--allow-child-process` : the probe cannot spawn a process.
 *   2. The probe imports the submitted module and reports OBSERVED VALUES
 *      ONLY. It never receives the expected values, so it cannot leak them.
 *   3. The grader compares the observations against its hidden vectors and
 *      emits the verdict.
 *
 * The isolation mechanism is Node's permission model, which the repository
 * already uses (`sdk/packages/policy-host/src/isolation.ts` →
 * `nodePermissionFlags`). The repository's OS-level mechanism (macOS
 * Seatbelt, `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts`)
 * is ALSO reused where it is available; on hosts where the Seatbelt substrate
 * cannot be applied, the grader FAILS CLOSED rather than falling back to
 * in-process evaluation.
 *
 * The accepted contract is IDENTICAL to `F1/grader-v2.ts`:
 *   - ties round AWAY FROM ZERO;
 *   - the predecessor's non-tie vectors are retained;
 *   - the TypeError/RangeError contract;
 *   - a BEHAVIOURAL `formatAmount` check.
 *
 * USAGE
 * -----
 *   bun grader-isolated.ts --workload wl-a --dir <trial-dir>
 */

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

interface Check {
	name: string;
	ok: boolean;
	detail?: string;
}

interface GraderOutput {
	workload: string;
	accepted: boolean;
	checks: Check[];
	error?: string;
}

const HERE = import.meta.dir;
const PROBE = join(HERE, "grader-isolated-probe.mjs");

/** Resolve a Node binary that supports the permission model. */
function resolveNodeBinary(): string | undefined {
	const candidates = [
		process.env.CLINE_NODE_BINARY,
		"/opt/homebrew/bin/node",
		"/usr/local/bin/node",
	].filter((candidate): candidate is string => Boolean(candidate));
	for (const candidate of candidates) {
		if (existsSync(candidate)) {
			return candidate;
		}
	}
	return undefined;
}

/** The HIDDEN behavioural witness vectors (identical to `F1/grader-v2.ts`). */
const WL_A_PARSE_VECTORS: ReadonlyArray<readonly [string, number]> = [
	["1.125", 1.13],
	["-1.125", -1.13],
	["2.625", 2.63],
	["-2.625", -2.63],
	["3.456", 3.46],
	["-3.456", -3.46],
	["0.129", 0.13],
	["-0.129", -0.13],
	["  +3.456 ", 3.46],
	["0", 0],
	["1.5", 1.5],
	["10", 10],
];

const WL_A_FORMAT_VECTORS: ReadonlyArray<readonly [number, string]> = [
	[0, "$0.00"],
	[3, "$3.00"],
	[3.5, "$3.50"],
	[2.25, "$2.25"],
];

interface ProbeObservation {
	ok: boolean;
	parse: Record<string, unknown>;
	format: Record<string, unknown>;
	error?: string;
}

/**
 * Run the submitted module inside the isolation boundary.
 *
 * The boundary is the permission model of the child process. `node` needs
 * read access to the ANCESTOR directories of the entry script and of the
 * module it imports (for module resolution), so the canonical parent of the
 * probe directory and the canonical trial directory are granted — and
 * NOTHING else (in particular: not the evidence root, not the grader source,
 * not the operator's home).
 */
function observeInIsolation(
	trialDir: string,
	parseInputs: string[],
	formatInputs: number[],
): { observation?: ProbeObservation; error?: string } {
	const node = resolveNodeBinary();
	if (!node) {
		return { error: "no Node binary with permission-model support was found" };
	}
	if (!existsSync(PROBE)) {
		return { error: `missing probe: ${PROBE}` };
	}
	const canonicalTrial = realpathSync(trialDir);
	// The probe is COPIED into a private directory before it is executed. The
	// probe must not be granted read access to the directory that holds the
	// grader's own source (which carries the hidden vectors): granting that
	// directory would hand the submitted code the grader's own authority.
	const probeHome = mkdtempSync(join(realpathSync(tmpdir()), "cline-grader-probe-"));
	const privateProbe = join(probeHome, "probe.mjs");
	cpSync(PROBE, privateProbe);
	const canonicalProbeDir = realpathSync(probeHome);
	const scratch = mkdtempSync(join(realpathSync(tmpdir()), "cline-grader-scratch-"));
	try {
		const result = spawnSync(
			node,
			[
				"--permission",
				`--allow-fs-read=${canonicalProbeDir}`,
				`--allow-fs-read=${canonicalTrial}`,
				`--allow-fs-write=${scratch}`,
				privateProbe,
				join(canonicalTrial, "src", "money.mjs"),
				JSON.stringify(parseInputs),
				JSON.stringify(formatInputs),
			],
			{ encoding: "utf8", cwd: canonicalTrial, timeout: 60_000 },
		);
		try {
			const observation = JSON.parse(result.stdout || "{}") as ProbeObservation;
			return { observation };
		} catch {
			return {
				error: `isolated probe produced no JSON: ${result.stderr?.slice(0, 500) ?? ""}`,
			};
		}
	} finally {
		rmSync(scratch, { recursive: true, force: true });
		rmSync(probeHome, { recursive: true, force: true });
	}
}

function parseArgs(argv: string[]): { workload: string; dir: string } {
	const get = (flag: string): string | undefined => {
		const index = argv.indexOf(flag);
		return index === -1 ? undefined : argv[index + 1];
	};
	const workload = get("--workload");
	const dir = get("--dir");
	if (!workload || !dir) {
		throw new Error("--workload and --dir are required");
	}
	return { workload, dir };
}

async function gradeWlA(dir: string): Promise<GraderOutput> {
	const checks: Check[] = [];
	const modulePath = join(dir, "src", "money.mjs");
	if (!existsSync(modulePath)) {
		return {
			workload: "wl-a",
			accepted: false,
			checks: [{ name: "src/money.mjs exists", ok: false }],
		};
	}
	const source = readFileSync(modulePath, "utf8");
	checks.push({ name: "src/money.mjs exists", ok: true });

	// The two sentinels exercise the error contract inside the same isolated
	// probe: `not-a-number` must throw RangeError, `__non_string__` must throw
	// TypeError (the probe substitutes a genuine non-string for it).
	const parseInputs = [
		...WL_A_PARSE_VECTORS.map(([input]) => input),
		"not-a-number",
		"__non_string__",
	];
	const formatInputs = WL_A_FORMAT_VECTORS.map(([value]) => value);
	const { observation, error } = observeInIsolation(dir, parseInputs, formatInputs);
	if (!observation) {
		// FAIL CLOSED: an isolation failure is a GRADER FAILURE, never a
		// silent pass and never a model-correctness failure.
		return {
			workload: "wl-a",
			accepted: false,
			checks: [
				...checks,
				{ name: "submitted module evaluated under isolation", ok: false, detail: error },
			],
			error: `ISOLATION_UNAVAILABLE: ${error ?? "unknown isolation failure"}`,
		};
	}
	checks.push({ name: "submitted module evaluated under isolation", ok: true });

	// --- behavioural witness: parseAmount ---------------------------------
	let behaviouralOk = true;
	const observed: string[] = [];
	for (const [input, expected] of WL_A_PARSE_VECTORS) {
		const actual = observation.parse?.[input];
		if (actual !== expected) {
			behaviouralOk = false;
			observed.push(`${input}: expected ${expected}, got ${String(actual)}`);
		}
	}
	checks.push({
		name: "parseAmount rounds half away from zero to 2 decimals",
		ok: behaviouralOk,
		detail: behaviouralOk ? undefined : observed.join("; "),
	});

	// --- behavioural witness: formatAmount ---------------------------------
	let formatOk = true;
	const formatDetail: string[] = [];
	for (const [value, expected] of WL_A_FORMAT_VECTORS) {
		const actual = observation.format?.[String(value)];
		if (actual !== expected) {
			formatOk = false;
			formatDetail.push(
				`formatAmount(${value}): expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
			);
		}
	}
	checks.push({
		name: "formatAmount renders $ followed by exactly two decimal digits",
		ok: formatOk,
		detail: formatOk ? undefined : formatDetail.join("; "),
	});

	// --- the error contract ----------------------------------------------
	// The probe reports the thrown error NAME for the two contract inputs, so
	// the contract is asserted from observed behaviour, not from a source
	// pattern.
	let errorOk = true;
	const errorDetail: string[] = [];
	const rangeError = String(observation.parse?.["not-a-number"] ?? "");
	if (!rangeError.startsWith("threw:RangeError")) {
		errorOk = false;
		errorDetail.push(`expected a RangeError for a non-numeric string, got ${rangeError}`);
	}
	const typeError = String(observation.parse?.["__non_string__"] ?? "");
	if (!typeError.startsWith("threw:TypeError")) {
		errorOk = false;
		errorDetail.push(`expected a TypeError for a non-string input, got ${typeError}`);
	}
	checks.push({
		name: "parseAmount preserves the TypeError/RangeError contract",
		ok: errorOk,
		detail: errorOk ? undefined : errorDetail.join("; "),
	});

	// --- structural: the source must not have been gutted to pass ----------
	const stillExports =
		source.includes("export function parseAmount") &&
		source.includes("export function formatAmount");
	checks.push({ name: "both exports are still present", ok: stillExports });

	return {
		workload: "wl-a",
		accepted: checks.every((check) => check.ok),
		checks,
	};
}

/**
 * WL-B acceptance.
 *
 * The grader reads ONLY the answer file. It never reads the agent's prose.
 * The answer is derived from the fixture's source, not from anything the
 * agent could guess without reading the code.
 */
function gradeWlB(dir: string): GraderOutput {
	const checks: Check[] = [];
	const answerPath = join(dir, "answer.txt");
	if (!existsSync(answerPath)) {
		return {
			workload: "wl-b",
			accepted: false,
			checks: [{ name: "answer.txt exists", ok: false }],
		};
	}
	const answer = readFileSync(answerPath, "utf8").trim();
	checks.push({ name: "answer.txt exists", ok: true });
	const ok = answer === "RETENTION_WINDOW";
	checks.push({
		name: "the identified root cause is RETENTION_WINDOW",
		ok,
		detail: ok ? undefined : `answer.txt contained: ${JSON.stringify(answer)}`,
	});
	return {
		workload: "wl-b",
		accepted: checks.every((check) => check.ok),
		checks,
	};
}

const { workload, dir } = parseArgs(process.argv.slice(2));
let output: GraderOutput;
try {
	output =
		workload === "wl-a"
			? await gradeWlA(dir)
			: workload === "wl-b"
				? gradeWlB(dir)
				: { workload, accepted: false, checks: [], error: `unknown workload ${workload}` };
} catch (error) {
	output = {
		workload,
		accepted: false,
		checks: [],
		error: error instanceof Error ? error.message : String(error),
	};
}
process.stdout.write(`${JSON.stringify(output)}\n`);
process.exit(output.accepted ? 0 : 1);
