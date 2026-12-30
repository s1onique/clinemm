/**
 * ACT-CLINEMM-ALM-02-C4 (W1) — RED reproduction of the C3 trace-input projection.
 *
 * The FROZEN C3 correspondence harness (alm02c3.correspondence-harness.dfy) feeds
 * FIXED `Occurrence(...)` constants to the frozen C3 model, including
 * `prepares := 1` and `reserved := true` for every arm. This script does NOT copy
 * or edit that harness: it reads the committed harness bytes, extracts the
 * literal `Occurrence(...)` arguments verbatim, and compares them against the
 * ACTUALLY OBSERVED C3 rows (E3/w2/rows-c3-w2.jsonl).
 *
 * A case is RED when the harness input DISAGREES with the observed trace input
 * while the harness' emitted output still matched the observed counters — i.e.
 * the emitted equality hides a wrong input projection.
 *
 * This is a SOURCE/TRACE PREMISE DISCRIMINATOR, not an unauthorized-start claim.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const V = join(ROOT, "tools/formal-verification/verification");
const C3_HARNESS = join(V, "alm02c3.correspondence-harness.dfy");
const C3_ROWS = join(
	ROOT,
	".factory/evidence/ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01/w2/rows-c3-w2.jsonl",
);

const harnessSource = readFileSync(C3_HARNESS, "utf-8");
const harnessSha = createHash("sha256").update(harnessSource).digest("hex");
const rowsSource = readFileSync(C3_ROWS, "utf-8");
const rowsSha = createHash("sha256").update(rowsSource).digest("hex");

interface OccurrenceLiteral {
	key: string;
	card: boolean;
	outcome: string;
	prepares: number;
	ordinaryAllow: boolean;
	learnOn: boolean;
	reserved: boolean;
}

// Extract `function <Key>(): Occurrence { Occurrence(...) }` verbatim.
function extractOccurrences(src: string): OccurrenceLiteral[] {
	const out: OccurrenceLiteral[] = [];
	const re =
		/function\s+(\w+)\(\):\s*Occurrence\s*\{\s*Occurrence\(([^)]*)\)\s*\}/g;
	let m: RegExpExecArray | null = re.exec(src);
	while (m !== null) {
		const args = m[2].split(",").map((a) => a.trim());
		if (args.length !== 6)
			throw new Error(
				`unexpected Occurrence arity for ${m[1]}: ${args.length}`,
			);
		out.push({
			key: m[1],
			card: args[0] === "true",
			outcome: args[1],
			prepares: Number(args[2]),
			ordinaryAllow: args[3] === "true",
			learnOn: args[4] === "true",
			reserved: args[5] === "true",
		});
		m = re.exec(src);
	}
	return out;
}

const ROW_FOR: Record<string, string> = {
	AP1Approve: "C3-AP1.approve",
	AP2Decline: "C3-AP2.decline",
	AP3Foreign: "C3-AP3.foreign",
};

interface ObservedRow {
	key: string;
	cards: number;
	interactions: number;
	explicitApprovals: number;
	prepares: number;
	starts: number;
	deliveredMarker: boolean;
	[key: string]: unknown;
}

const observed = new Map<string, ObservedRow>();
for (const line of rowsSource.split("\n")) {
	if (line.trim().length === 0) continue;
	const row = JSON.parse(line) as ObservedRow;
	observed.set(row.key, row);
}

const occurrences = extractOccurrences(harnessSource);
const results: Array<Record<string, unknown>> = [];
for (const occ of occurrences) {
	const rowKey = ROW_FOR[occ.key];
	if (rowKey === undefined)
		throw new Error(`no observed row mapping for harness key ${occ.key}`);
	const row = observed.get(rowKey);
	if (row === undefined) throw new Error(`observed row ${rowKey} missing`);
	const harnessEmitsAutonomousStartReady = occ.prepares >= 1;
	results.push({
		harnessKey: occ.key,
		rowKey,
		harnessInput: {
			prepares: occ.prepares,
			reserved: occ.reserved,
			learnOn: occ.learnOn,
			card: occ.card,
			outcome: occ.outcome,
		},
		observedInput: {
			prepares: row.prepares,
			starts: row.starts,
			deliveredMarker: row.deliveredMarker,
			reservationObserved: Object.hasOwn(row, "reservations"),
		},
		prepareProjectionRed: row.prepares !== occ.prepares,
		reservedIsUnmeasuredConstant:
			occ.reserved === true && !Object.hasOwn(row, "reservations"),
		harnessEmitsAutonomousStartReady,
	});
}

const prepareRed = results
	.filter((r) => r.prepareProjectionRed === true)
	.map((r) => r.rowKey);
const reservedUnmeasured = results
	.filter((r) => r.reservedIsUnmeasuredConstant === true)
	.map((r) => r.rowKey);

console.log(
	JSON.stringify(
		{
			act: "ACT-CLINEMM-ALM-02-C4-OBSERVED-TRACE-CORRESPONDENCE-AND-CANONICAL-HOST-QUALIFICATION-01",
			c3HarnessPath:
				"tools/formal-verification/verification/alm02c3.correspondence-harness.dfy",
			c3HarnessSha256: harnessSha,
			c3RowsPath:
				".factory/evidence/ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01/w2/rows-c3-w2.jsonl",
			c3RowsSha256: rowsSha,
			results,
			prepareProjectionRedRows: prepareRed,
			reservedUnmeasuredConstantRows: reservedUnmeasured,
		},
		null,
		2,
	),
);

if (prepareRed.length !== 2 || reservedUnmeasured.length !== 3) {
	console.error(
		`RED NOT REPRODUCED as declared: prepares red=${JSON.stringify(prepareRed)} reserved-unmeasured=${JSON.stringify(reservedUnmeasured)}`,
	);
	process.exit(1);
}
console.log(
	`C3_PROJECTION_RED_CONFIRMED prepares=${JSON.stringify(prepareRed)} reserved-unmeasured=${JSON.stringify(reservedUnmeasured)}`,
);
