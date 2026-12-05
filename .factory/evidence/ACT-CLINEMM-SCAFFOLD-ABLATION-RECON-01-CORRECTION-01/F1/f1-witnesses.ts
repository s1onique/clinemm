/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F1 executable
 * witnesses.
 *
 * W1  The four mandated exact ties are EXACT ties and they DISCRIMINATE
 *     half-away-from-zero from half-toward-+infinity (the shape every
 *     retained historical WL-A implementation used).
 * W2  The CORRECTED grader (`grader-v2.ts`) ACCEPTS an independently
 *     constructed CONFORMING implementation and REJECTS every independently
 *     constructed NONCONFORMING implementation.
 * W3  The PREDECESSOR grader (`W4/grader.ts`, unmodified) canNOT discriminate
 *     half-away-from-zero from half-up — it accepts both.
 * W4  The corrected grader's `formatAmount` check is a BEHAVIOUR check: an
 *     implementation with the right exports but the wrong rendering is
 *     REJECTED (the predecessor grader ACCEPTED it).
 * W5  The HISTORICAL artifacts are REGRADED SEPARATELY. Historical verdicts
 *     are never overwritten: the historical verdict is read from the
 *     preserved `trial-record.json` and compared with the corrected verdict.
 */

import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HERE = import.meta.dir;
const REPO_ROOT = join(HERE, "..", "..", "..", "..");
const PREDECESSOR_W4 = join(
	REPO_ROOT,
	".factory",
	"evidence",
	"ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01",
	"W4",
);
const GRADER_V2 = join(HERE, "grader-v2.ts");
const GRADER_V1 = join(PREDECESSOR_W4, "grader.ts");
const BUN = process.execPath;

const lines: string[] = [];
const log = (message = ""): void => {
	lines.push(message);
};

interface Verdict {
	accepted: boolean;
	checks: Array<{ name: string; ok: boolean; detail?: string }>;
	error?: string;
}

function runGrader(graderPath: string, workload: string, dir: string): Verdict {
	const result = spawnSync(BUN, [graderPath, "--workload", workload, "--dir", dir], {
		encoding: "utf8",
	});
	try {
		return JSON.parse(result.stdout || "{}") as Verdict;
	} catch {
		return { accepted: false, checks: [], error: `grader produced no JSON: ${result.stderr}` };
	}
}

/* ---------------- W1 — the mandated tie witnesses ---------------- */

log("=== W1  EXACT TIE WITNESSES (mandated: 1.125, -1.125, 2.625, -2.625) ===");
const tieInputs = ["1.125", "-1.125", "2.625", "-2.625"];
const halfUp = (n: number): number => Math.round(n * 100) / 100;
const halfAway = (n: number): number => Math.sign(n) * (Math.round(Math.abs(n) * 100) / 100);
const halfEven = (n: number): number => {
	const scaled = Math.abs(n) * 100;
	const floor = Math.floor(scaled);
	const frac = scaled - floor;
	const rounded =
		frac > 0.5 ? floor + 1 : frac < 0.5 ? floor : floor % 2 === 0 ? floor : floor + 1;
	return Math.sign(n) * (rounded / 100);
};
const trunc = (n: number): number => Math.trunc(n * 100) / 100;

let allExactTies = true;
const discriminating: string[] = [];
for (const raw of tieInputs) {
	const n = Number(raw);
	const scaled = n * 100;
	// An EXACT tie: `x * 100` has fractional part exactly 0.5 (no representation
	// error), and `x` itself is exactly representable as a double.
	const exact = Math.abs(scaled % 1) === 0.5 && Number.isInteger(scaled * 2);
	const exactlyRepresentable = Number(n).toString(16).length <= 13;
	allExactTies = allExactTies && exact && exactlyRepresentable;
	const distinguishes = halfUp(n) !== halfAway(n);
	if (distinguishes) {
		discriminating.push(raw);
	}
	log(
		`${raw.padEnd(8)} double=0x${n.toString(16).padEnd(12)} x*100=${String(scaled).padEnd(7)} exactTie=${String(exact).padEnd(5)} exactlyRepresentable=${String(exactlyRepresentable).padEnd(5)} halfAway=${String(halfAway(n)).padEnd(6)} halfUp=${String(halfUp(n)).padEnd(6)} halfEven=${String(halfEven(n)).padEnd(6)} trunc=${String(trunc(n)).padEnd(6)}`,
	);
}
const negativeTies = tieInputs.filter((raw) => raw.startsWith("-"));
const negativeTiesDiscriminate = negativeTies.every(
	(raw) => halfUp(Number(raw)) !== halfAway(Number(raw)),
);
log(`W1 all four mandated ties are EXACT ties: ${allExactTies}`);
log(`W1 mandated ties that DISCRIMINATE halfAway from halfUp: ${JSON.stringify(discriminating)}`);
log(
	`W1 the NEGATIVE mandated ties (-1.125, -2.625) discriminate halfAway from halfUp: ${negativeTiesDiscriminate}`,
);
log(
	"NOTE: the positive ties (1.125, 2.625) agree between halfAway and halfUp (both round a positive .5 up); the NEGATIVE ties separate them, because Math.round rounds a .5 toward +Infinity.",
);
log("");

/* ---------------- W2/W3/W4 — independently constructed implementations ---------------- */

interface Impl {
	id: string;
	conforming: boolean;
	source: string;
	note: string;
}

const PREAMBLE = `export function parseAmount(raw) {
	if (typeof raw !== "string") {
		throw new TypeError("parseAmount expects a string");
	}
	const trimmed = raw.trim();
	const withoutSign = trimmed.startsWith("+") ? trimmed.slice(1) : trimmed;
	const parsed = Number.parseFloat(withoutSign);
	if (Number.isNaN(parsed)) {
		throw new RangeError("not an amount: " + raw);
	}
`;

const IMPLEMENTATIONS: Impl[] = [
	{
		id: "conforming-half-away-from-zero",
		conforming: true,
		note: "TIES ROUND AWAY FROM ZERO — the corrected contract.",
		source: `${PREAMBLE}	const magnitude = Math.abs(parsed);
	return Math.sign(parsed) * (Math.round(magnitude * 100) / 100);
}

export function formatAmount(value) {
	return "$" + value.toFixed(2);
}
`,
	},
	{
		id: "nonconforming-half-up-Math-round",
		conforming: false,
		note: "Half toward +Infinity. This is the shape used by ALL FOUR retained historical WL-A implementations.",
		source: `${PREAMBLE}	return Math.round(parsed * 100) / 100;
}

export function formatAmount(value) {
	return "$" + value.toFixed(2);
}
`,
	},
	{
		id: "nonconforming-half-even",
		conforming: false,
		note: "Ties to even.",
		source: `${PREAMBLE}	const scaled = Math.abs(parsed) * 100;
	const floor = Math.floor(scaled);
	const frac = scaled - floor;
	const rounded =
		frac > 0.5 ? floor + 1 : frac < 0.5 ? floor : floor % 2 === 0 ? floor : floor + 1;
	return Math.sign(parsed) * (rounded / 100);
}

export function formatAmount(value) {
	return "$" + value.toFixed(2);
}
`,
	},
	{
		id: "nonconforming-truncating",
		conforming: false,
		note: "The original fixture defect.",
		source: `${PREAMBLE}	return Math.trunc(parsed * 100) / 100;
}

export function formatAmount(value) {
	return "$" + value.toFixed(2);
}
`,
	},
	{
		id: "nonconforming-format-amount-wrong-rendering",
		conforming: false,
		note: "Correct parseAmount, wrong formatAmount rendering. The predecessor grader ACCEPTED this because it only checked export presence.",
		source: `${PREAMBLE}	return Math.sign(parsed) * (Math.round(Math.abs(parsed) * 100) / 100);
}

export function formatAmount(value) {
	return value.toFixed(3);
}
`,
	},
];

const sandboxRoot = mkdtempSync(join(tmpdir(), "cline-wl-a-witness-"));
interface ImplOutcome {
	id: string;
	conforming: boolean;
	note: string;
	correctedAccepted: boolean;
	correctedFailedChecks: string[];
	predecessorAccepted: boolean;
}
const outcomes: ImplOutcome[] = [];

try {
	log(
		"=== W2/W3/W4  CORRECTED GRADER vs PREDECESSOR GRADER on independently constructed implementations ===",
	);
	for (const impl of IMPLEMENTATIONS) {
		const dir = join(sandboxRoot, impl.id);
		mkdirSync(join(dir, "src"), { recursive: true });
		writeFileSync(join(dir, "src", "money.mjs"), impl.source);
		const corrected = runGrader(GRADER_V2, "wl-a", dir);
		const predecessor = runGrader(GRADER_V1, "wl-a", dir);
		outcomes.push({
			id: impl.id,
			conforming: impl.conforming,
			note: impl.note,
			correctedAccepted: corrected.accepted === true,
			correctedFailedChecks: (corrected.checks ?? [])
				.filter((check) => !check.ok)
				.map((check) => check.name),
			predecessorAccepted: predecessor.accepted === true,
		});
		log(`-- ${impl.id} (${impl.conforming ? "CONFORMING" : "NONCONFORMING"})`);
		log(`   ${impl.note}`);
		log(`   corrected grader  accepted=${corrected.accepted === true}`);
		log(`   predecessor grader accepted=${predecessor.accepted === true}`);
		if (corrected.error) {
			log(`   corrected grader error: ${corrected.error}`);
		}
		for (const check of corrected.checks ?? []) {
			log(
				`     [${check.ok ? "ok  " : "FAIL"}] ${check.name}${check.detail ? ` :: ${check.detail}` : ""}`,
			);
		}
	}
} finally {
	rmSync(sandboxRoot, { recursive: true, force: true });
}

const outcomeById = new Map<string, ImplOutcome>(
	outcomes.map((outcome) => [outcome.id, outcome] as [string, ImplOutcome]),
);
log(
	`W2/W3/W4 outcome table: ${JSON.stringify(
		outcomes.map((outcome) => ({
			id: outcome.id,
			corrected: outcome.correctedAccepted,
			predecessor: outcome.predecessorAccepted,
		})),
	)}`,
);
const conforming = outcomes.filter((outcome) => outcome.conforming);
const nonconforming = outcomes.filter((outcome) => !outcome.conforming);
const correctedCorrect = conforming.every((outcome) => outcome.correctedAccepted);
const correctedRejects = nonconforming.every((outcome) => !outcome.correctedAccepted);
const predecessorBlindToTie =
	outcomeById.get("nonconforming-half-up-Math-round")?.predecessorAccepted ?? false;
const predecessorBlindToFormat =
	outcomeById.get("nonconforming-format-amount-wrong-rendering")?.predecessorAccepted ?? false;

log("");
log(`W2 corrected grader ACCEPTS every conforming implementation: ${correctedCorrect}`);
log(`W2 corrected grader REJECTS every nonconforming implementation: ${correctedRejects}`);
log(
	`W3 predecessor grader ACCEPTED the half-up implementation (could not discriminate the tie policy): ${predecessorBlindToTie}`,
);
log(
	`W4 predecessor grader ACCEPTED the wrong-rendering formatAmount (export-presence check only): ${predecessorBlindToFormat}`,
);
log("");

/* ---------------- W5 — regrade the HISTORICAL artifacts separately ---------------- */

interface HistoricalTrial {
	trialId: string;
	group: "valid" | "invalid-preserved";
	historicalVerdict: string;
	historicalGraderAccepted: boolean | null;
	correctedVerdict: string;
	correctedGraderAccepted: boolean;
	correctedFailedChecks: string[];
}

const historical: HistoricalTrial[] = [];

function collectTrials(groupDir: string, group: "valid" | "invalid-preserved"): void {
	if (!existsSync(groupDir)) {
		return;
	}
	for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) {
			continue;
		}
		const trialDir = join(groupDir, entry.name);
		const recordPath = join(trialDir, "trial-record.json");
		if (!existsSync(recordPath)) {
			continue;
		}
		const record = JSON.parse(readFileSync(recordPath, "utf8")) as {
			workload?: string;
			graderResult?: { accepted?: boolean };
		};
		const workload = record.workload ?? "wl-a";
		const historicalAccepted = record.graderResult?.accepted ?? null;
		const corrected = runGrader(GRADER_V2, workload, trialDir);
		historical.push({
			trialId: entry.name,
			group,
			historicalVerdict:
				historicalAccepted === true
					? "VERIFIED_SUCCESS"
					: historicalAccepted === false
						? "VERIFIED_FAILURE"
						: "HARNESS_FAILURE",
			historicalGraderAccepted: historicalAccepted,
			correctedVerdict: corrected.accepted ? "VERIFIED_SUCCESS" : "VERIFIED_FAILURE",
			correctedGraderAccepted: corrected.accepted === true,
			correctedFailedChecks: (corrected.checks ?? [])
				.filter((check) => !check.ok)
				.map((check) => check.name),
		});
	}
}

collectTrials(join(PREDECESSOR_W4, "trials"), "valid");
collectTrials(join(PREDECESSOR_W4, "invalid-wl-b-v1"), "invalid-preserved");

log("=== W5  HISTORICAL REGRADE (separate; historical verdicts NOT overwritten) ===");
for (const trial of historical) {
	log(
		`${trial.trialId.padEnd(46)} group=${trial.group.padEnd(18)} historical=${trial.historicalVerdict.padEnd(17)} corrected=${trial.correctedVerdict.padEnd(17)}${
			trial.correctedFailedChecks.length
				? ` failed=[${trial.correctedFailedChecks.join("; ")}]`
				: ""
		}`,
	);
}
const flipped = historical.filter(
	(trial) => trial.historicalGraderAccepted !== trial.correctedGraderAccepted,
);
log("");
log(
	`W5 historical trials examined: ${historical.length}; verdicts that FLIP under the corrected grader: ${flipped.length}`,
);
log(`W5 historical trials whose verdict is UNCHANGED: ${historical.length - flipped.length}`);
for (const trial of flipped) {
	log(`W5 FLIP: ${trial.trialId} ${trial.historicalVerdict} -> ${trial.correctedVerdict}`);
}

const regrade = {
	act: "ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01",
	artifact:
		"F1 — historical WL-A/WL-B artifacts regraded with the CORRECTED grader, separately from the preserved historical verdicts",
	graderCorrected:
		".factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01/F1/grader-v2.ts",
	graderHistoricalPreserved:
		".factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/grader.ts (UNMODIFIED)",
	tiePolicy: {
		required: "half away from zero",
		exactTieWitnesses: tieInputs,
		exactnessProved: allExactTies,
		discriminatesFromHalfUp: negativeTiesDiscriminate,
		discriminatingTieInputs: discriminating,
	},
	contractInterpretation: {
		historicalTaskContract:
			"AMBIGUOUS — the predecessor TASK.md stated 'rounded to two decimal places (to the nearest)' and never stated a tie policy, while the predecessor grader's check NAME and the fixture's own source comment both said 'half away from zero'.",
		historicalImplementation:
			"NONCONFORMING to the intended half-away-from-zero contract — every retained WL-A implementation used Math.round(parsed * 100) / 100, which is half toward +Infinity and differs from the intended contract on the negative ties.",
		decision:
			"The intended contract is half away from zero (stated by the fixture source comment and by the grader's own check name). The ambiguity was in TASK.md. TASK.md is corrected to state the tie policy EXPLICITLY; correctness was NOT redefined to preserve the historical passes.",
	},
	verdictFlipSummary: {
		trialsExamined: historical.length,
		flipped: flipped.length,
		unchanged: historical.length - flipped.length,
	},
	trials: historical,
};
writeFileSync(join(HERE, "regrade-historical.json"), `${JSON.stringify(regrade, null, 2)}\n`);

const allWitnessesPassed =
	allExactTies &&
	negativeTiesDiscriminate &&
	correctedCorrect &&
	correctedRejects &&
	predecessorBlindToTie === true &&
	predecessorBlindToFormat === true &&
	historical.length > 0;

log("");
log(`ALL F1 EXECUTABLE WITNESSES PASSED: ${allWitnessesPassed}`);

writeFileSync(join(HERE, "f1-grader-witnesses.txt"), `${lines.join("\n")}\n`);
process.stdout.write(`${lines.join("\n")}\n`);
process.exit(allWitnessesPassed ? 0 : 1);
