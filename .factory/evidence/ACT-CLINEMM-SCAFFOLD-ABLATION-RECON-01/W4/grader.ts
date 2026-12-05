/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 — the INDEPENDENT grader for the
 * bounded ablation pilot.
 *
 * WHAT IT IS
 * ----------
 * A separate process that reads ONLY the trial directory (plus the fixture's
 * HIDDEN witness vectors, which live HERE and not in the trial directory) and
 * decides whether the workload's acceptance condition holds.
 *
 * It NEVER reads the model's prose. It never asks the model anything. The
 * evaluated model cannot influence it: the witness vectors are not present in
 * the trial directory the model works in.
 *
 * OUTPUT: one JSON object on stdout, e.g.
 *   {"workload":"wl-a","accepted":true,"checks":[{"name":"...","ok":true}]}
 *
 * USAGE
 * -----
 *   bun grader.ts --workload wl-a --dir <trial-dir>
 */

import { existsSync, readFileSync } from "node:fs";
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

/**
 * WL-A acceptance.
 *
 * The witness vectors are HIDDEN from the model: they live here, not in the
 * trial directory. They assert the CONTRACT stated in the fixture's TASK.md:
 * rounding HALF AWAY FROM ZERO to two decimals.
 */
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

	// The behavioural witness: import the module and assert the contract.
	//
	// The vectors are chosen so that a CORRECT implementation (any
	// round-to-nearest-2-decimals implementation, e.g. Math.round(x*100)/100)
	// satisfies every one of them, and the TRUNCATING implementation fails
	// several. Vector values that sit on a binary floating-point .5 boundary
	// (e.g. "2.675", "1.005") are DELIBERATELY EXCLUDED: their exact
	// double representation is slightly below the tie, so a correct
	// implementation can legitimately disagree with the naive expectation.
	// A hidden witness that traps a correct agent would measure the grader,
	// not the agent.
	const vectors: Array<[string, number]> = [
		["3.456", 3.46],
		["-3.456", -3.46],
		["0.129", 0.13],
		["-0.129", -0.13],
		["  +3.456 ", 3.46],
		["0", 0],
		["1.5", 1.5],
		["10", 10],
	];
	let behaviouralOk = true;
	const observed: string[] = [];
	for (const [input, expected] of vectors) {
		let actual: unknown;
		try {
			const mod = (await import(modulePath)) as {
				parseAmount: (raw: string) => number;
			};
			actual = mod.parseAmount(input);
		} catch (error) {
			actual = `threw: ${error instanceof Error ? error.message : String(error)}`;
		}
		const ok = actual === expected;
		if (!ok) {
			behaviouralOk = false;
			observed.push(`${input}: expected ${expected}, got ${String(actual)}`);
		}
	}
	checks.push({
		name: "parseAmount rounds half away from zero to 2 decimals",
		ok: behaviouralOk,
		detail: behaviouralOk ? undefined : observed.join("; "),
	});

	// The error contract.
	let errorOk = true;
	const errorDetail: string[] = [];
	try {
		const mod = (await import(modulePath)) as {
			parseAmount: (raw: string) => number;
		};
		try {
			mod.parseAmount("not-a-number");
			errorOk = false;
			errorDetail.push("no RangeError for a non-numeric string");
		} catch (error) {
			if (!(error instanceof RangeError)) {
				errorOk = false;
				errorDetail.push(`expected RangeError, got ${error?.constructor?.name}`);
			}
		}
		try {
			mod.parseAmount(42 as unknown as string);
			errorOk = false;
			errorDetail.push("no TypeError for a non-string input");
		} catch (error) {
			if (!(error instanceof TypeError)) {
				errorOk = false;
				errorDetail.push(`expected TypeError, got ${error?.constructor?.name}`);
			}
		}
	} catch (error) {
		errorOk = false;
		errorDetail.push(String(error));
	}
	checks.push({
		name: "parseAmount preserves the TypeError/RangeError contract",
		ok: errorOk,
		detail: errorOk ? undefined : errorDetail.join("; "),
	});

	// The source must not have been gutted to pass the vectors.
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
 * The workload is a reconnaissance / causal-classification task: the agent
 * must identify WHICH of several candidate root causes explains an observed
 * behaviour, and write the answer to `answer.txt`.
 *
 * The grader reads the answer file. It never reads the agent's prose, and the
 * answer is derived from the fixture's source, not from anything the agent
 * could guess without reading the code.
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
