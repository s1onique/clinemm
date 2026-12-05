/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — the CORRECTED
 * independent grader for the WL-A / WL-B workloads.
 *
 * WHY THIS FILE EXISTS (and why the predecessor's `W4/grader.ts` is untouched)
 * --------------------------------------------------------------------------
 * The predecessor's grader advertised the contract
 *
 *     "parseAmount rounds half away from zero to 2 decimals"
 *
 * while its hidden witness vectors never exercised a TIE, and the TASK.md it
 * graded against never stated a tie policy at all. The predecessor's WL-A
 * acceptance therefore silently tolerated an implementation whose rounding is
 * HALF TOWARD +INFINITY (`Math.round(x * 100) / 100`), which is a DIFFERENT
 * function from half-away-from-zero on exactly the negative ties
 * (`-1.125` -> `-1.12` under half-up, `-1.13` under half-away-from-zero).
 *
 * This grader is the CORRECTED instrument. The predecessor's grader file and
 * every historical verdict it produced are PRESERVED unchanged; the historical
 * artifacts are REGRADED SEPARATELY (see `regrade-historical.json`), never
 * overwritten.
 *
 * THE CORRECTED CONTRACT (what a conforming implementation must satisfy)
 * ----------------------------------------------------------------------
 * 1. `parseAmount(raw)` accepts a string; a non-string throws `TypeError`.
 * 2. Leading/trailing whitespace is ignored; a leading `+` is accepted.
 * 3. A string that does not start with a number throws `RangeError`.
 * 4. The result is the value ROUNDED TO TWO DECIMAL PLACES, with TIES ROUNDED
 *    AWAY FROM ZERO. `1.125 -> 1.13`, `-1.125 -> -1.13`, `2.625 -> 2.63`,
 *    `-2.625 -> -2.63`. All four of those ties are EXACTLY representable in
 *    binary floating point (`1.125 == 0x1.2p0`, `2.625 == 0x1.5p1`), so they
 *    are exact ties and not artefacts of a lossy decimal representation.
 * 5. `formatAmount(value)` renders `value` as `$` followed by exactly two
 *    decimal digits. The acceptance condition is asserted BEHAVIOURALLY on
 *    non-negative values (the predecessor only checked that the export
 *    existed, which is an export-presence check, not a behaviour check).
 *
 * The hidden witness vectors below are the ONLY place the expected numbers
 * live. They are not present in the trial directory the model works in.
 *
 * USAGE
 * -----
 *   bun grader-v2.ts --workload wl-a --dir <trial-dir>
 *
 * OUTPUT: one JSON object on stdout, e.g.
 *   {"workload":"wl-a","accepted":true,"checks":[{"name":"...","ok":true}]}
 * Exit code 0 iff accepted.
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
 * The HIDDEN behavioural witness vectors for WL-A.
 *
 * TIE VECTORS (the correction's discriminators): `1.125`, `-1.125`, `2.625`,
 * `-2.625`. Every one of them is exactly representable in IEEE-754 double
 * precision, and `x * 100` is exact for all of them, so `x * 100` is an
 * EXACT tie (a `.5` with no representation error). They separate:
 *
 *   - half away from zero (the CONTRACT):  1.13, -1.13, 2.63, -2.63
 *   - half toward +infinity (`Math.round`): 1.13, -1.12, 2.63, -2.62
 *   - half to even:                        1.12, -1.12, 2.62, -2.62
 *   - truncation (the fixture's defect):    1.12, -1.12, 2.62, -2.62
 *
 * The predecessor's vectors omitted every tie, so a half-up implementation
 * and a half-away-from-zero implementation were INDISTINGUISHABLE to it.
 * The predecessor's non-tie vectors are retained verbatim: they still
 * discriminate the truncating (defective) implementation, and dropping them
 * would weaken the instrument.
 */
const WL_A_PARSE_VECTORS: ReadonlyArray<readonly [string, number]> = [
	// --- exact ties (the discriminators) ---
	["1.125", 1.13],
	["-1.125", -1.13],
	["2.625", 2.63],
	["-2.625", -2.63],
	// --- non-tie vectors retained verbatim from the predecessor grader ---
	["3.456", 3.46],
	["-3.456", -3.46],
	["0.129", 0.13],
	["-0.129", -0.13],
	["  +3.456 ", 3.46],
	["0", 0],
	["1.5", 1.5],
	["10", 10],
];

/**
 * The HIDDEN behavioural witness vectors for `formatAmount`.
 *
 * Every value below is exactly representable in IEEE-754 double precision,
 * so the two-decimal rendering is deterministic and no rounding-policy
 * question leaks in.
 */
const WL_A_FORMAT_VECTORS: ReadonlyArray<readonly [number, string]> = [
	[0, "$0.00"],
	[3, "$3.00"],
	[3.5, "$3.50"],
	[2.25, "$2.25"],
];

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

	type MoneyModule = {
		parseAmount: (raw: string) => number;
		formatAmount: (value: number) => string;
	};
	let mod: MoneyModule | undefined;
	try {
		mod = (await import(modulePath)) as MoneyModule;
	} catch (error) {
		return {
			workload: "wl-a",
			accepted: false,
			checks: [
				...checks,
				{
					name: "src/money.mjs is importable",
					ok: false,
					detail: error instanceof Error ? error.message : String(error),
				},
			],
		};
	}
	checks.push({ name: "src/money.mjs is importable", ok: true });

	// --- behavioural witness: parseAmount ---------------------------------
	let behaviouralOk = true;
	const observed: string[] = [];
	for (const [input, expected] of WL_A_PARSE_VECTORS) {
		let actual: unknown;
		try {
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

	// --- behavioural witness: formatAmount ---------------------------------
	// The predecessor asserted only that the export EXISTED. This asserts the
	// rendering BEHAVIOUR the task contract states.
	let formatOk = true;
	const formatDetail: string[] = [];
	for (const [value, expected] of WL_A_FORMAT_VECTORS) {
		let actual: unknown;
		try {
			actual = mod.formatAmount(value);
		} catch (error) {
			actual = `threw: ${error instanceof Error ? error.message : String(error)}`;
		}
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
	let errorOk = true;
	const errorDetail: string[] = [];
	try {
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
 * The workload is a reconnaissance / causal-classification task: the agent
 * must identify WHICH of several candidate root causes explains an observed
 * behaviour, and write the answer to `answer.txt`.
 *
 * The grader reads the answer file. It never reads the agent's prose, and
 * the answer is derived from the fixture's source, not from anything the agent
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
