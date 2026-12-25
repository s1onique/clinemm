/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-14 -- STRICT SEMANTIC CORRESPONDENCE
 * COMPARATOR (qualification-only).
 *
 * The C13 observer roster (opd01c9c1c13.observer-roster.ts) checked the 19
 * observer markers for PRESENCE, JSON SHAPE consistency and selected empty
 * problem arrays. That is a LOG-COVERAGE diagnostic, not a correspondence: a
 * well-formed payload with the WRONG VALUE passes it.
 *
 * This comparator is the executable closure the C14 ACT requires: it compares
 * the transitions the DAFNY MODEL ACTUALLY EXECUTES (the compiled oracle's own
 * stdout, produced fresh) against the REAL observed current-owner state at the
 * production seam, field by field, in an explicitly declared bijective key
 * space. Both sides are parsed from raw artifacts; a same-shape wrong value
 * FAILS.
 *
 * Usage:
 *   bun .../opd01c9c1c14.strict-correspondence.ts <model-raw-stdout> <observed.json> <out-receipt.json>
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const sha256 = (buf: Buffer | string) =>
	createHash("sha256").update(buf).digest("hex");

/** The semantic row roster this comparator REQUIRES (declared, not derived). */
const REQUIRED_ROWS = [
	"C14_F3_ACCEPTED_OWNER_PRE",
	"C14_F3_STALE_REJECTED",
	"C14_F3_MISSING_IDENTITY_REJECTED",
	"C14_F3_FOREIGN_SCOPE_NOOP",
	"C14_F3_GENUINE_ADMITTED",
] as const;

/** The semantic fields compared per row (declared bijection to the harness). */
const COMPARED_FIELDS = [
	"phase",
	"c8phase",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"markerBound",
	"markerInterrupted",
	"markerGen",
	"markerOcc",
	"eff",
	"trInterrupted",
	"trOcc",
	"cause",
	"running",
] as const;

/**
 * Fields the harness prints that are NOT part of the compared semantic set.
 * `stamp` is the model's internal transition counter; the observed `stamp` is
 * the SHARED minter sequence, which the incumbent C11/C13 rows already record
 * as raw evidence only (never equated to the model stamp). Classifying it here
 * is an EXPLICIT declared decision -- not a silent drop.
 */
const DIAGNOSTIC_ONLY_FIELDS = ["stamp"] as const;

const [modelRawPath, observedPath, outPath] = process.argv.slice(2);
if (!modelRawPath || !observedPath || !outPath) {
	console.error(
		"usage: bun opd01c9c1c14.strict-correspondence.ts <model-raw-stdout> <observed.json> <out-receipt.json>",
	);
	process.exit(2);
}

const problems: string[] = [];

/** Parse `ID|k=v|k=v...` model rows into a map. Fails closed on shape. */
function parseModelRows(text: string): Map<string, Record<string, string>> {
	const rows = new Map<string, Record<string, string>>();
	for (const line of text.split("\n")) {
		const trimmed = line.trim();
		if (!trimmed.startsWith("C14_F3_")) continue;
		const parts = trimmed.split("|");
		const id = parts[0];
		if (rows.has(id)) problems.push(`duplicate model row: ${id}`);
		const fields: Record<string, string> = {};
		for (const part of parts.slice(1)) {
			const eq = part.indexOf("=");
			if (eq <= 0) {
				problems.push(`malformed model field in ${id}: ${part}`);
				continue;
			}
			fields[part.slice(0, eq)] = part.slice(eq + 1);
		}
		rows.set(id, fields);
	}
	return rows;
}

const modelRaw = readFileSync(modelRawPath, "utf8");
const modelRows = parseModelRows(modelRaw);

const observedRaw = readFileSync(observedPath, "utf8");
let observed: Record<string, Record<string, string>>;
try {
	observed = JSON.parse(observedRaw) as Record<string, Record<string, string>>;
} catch {
	console.error("FATAL: observed payload is not valid JSON");
	process.exit(3);
}

const mismatches: Array<{
	id: string;
	field: string;
	expected: string | undefined;
	observed: string | undefined;
}> = [];
let compared = 0;
let passed = 0;
const rowResults: Record<string, { compared: number; passed: number }> = {};

for (const id of REQUIRED_ROWS) {
	const expectedRow = modelRows.get(id);
	const observedRow = observed[id];
	if (!expectedRow) {
		problems.push(`missing model row: ${id}`);
		continue;
	}
	if (!observedRow) {
		problems.push(`missing observed row: ${id}`);
		continue;
	}
	let rowCompared = 0;
	let rowPassed = 0;
	for (const field of COMPARED_FIELDS) {
		const e = expectedRow[field];
		const o = observedRow[field];
		rowCompared += 1;
		compared += 1;
		if (e === undefined) problems.push(`model row ${id} lacks field ${field}`);
		if (o === undefined) problems.push(`observed row ${id} lacks field ${field}`);
		if (e === o) {
			rowPassed += 1;
			passed += 1;
		} else {
			mismatches.push({ id, field, expected: e, observed: o });
		}
	}
	rowResults[id] = { compared: rowCompared, passed: rowPassed };
}

// The roster is EXACT: an extra row on either side fails closed.
const extraModelRows = [...modelRows.keys()].filter(
	(id) => !(REQUIRED_ROWS as readonly string[]).includes(id),
);
if (extraModelRows.length > 0) {
	problems.push(`extra model rows not in declared roster: ${extraModelRows.join(", ")}`);
}
const extraObservedRows = Object.keys(observed).filter(
	(id) => !(REQUIRED_ROWS as readonly string[]).includes(id),
);
if (extraObservedRows.length > 0) {
	problems.push(
		`extra observed rows not in declared roster: ${extraObservedRows.join(", ")}`,
	);
}

const missingModelRows = problems.filter((p) => p.startsWith("missing model row")).length;
const green =
	problems.length === 0 &&
	mismatches.length === 0 &&
	compared === REQUIRED_ROWS.length * COMPARED_FIELDS.length;

const receipt = {
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-14",
	required: REQUIRED_ROWS.length,
	executed: REQUIRED_ROWS.length - missingModelRows,
	compared,
	passed,
	green,
	problems,
	mismatches,
	rowResults,
	comparedFields: [...COMPARED_FIELDS],
	diagnosticOnlyFields: [...DIAGNOSTIC_ONLY_FIELDS],
	identity: {
		modelRawSha256: sha256(modelRaw),
		observedRawSha256: sha256(observedRaw),
	},
};
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
console.log(
	`OPD01C9C1C14_STRICT_CORRESPONDENCE=${JSON.stringify({
		required: receipt.required,
		executed: receipt.executed,
		compared: receipt.compared,
		passed: receipt.passed,
		green: receipt.green,
		problems: receipt.problems,
		mismatches: receipt.mismatches.slice(0, 10),
	})}`,
);
process.exit(green ? 0 : 1);
