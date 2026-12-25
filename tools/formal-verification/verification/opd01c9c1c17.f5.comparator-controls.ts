/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17 -- COMPARATOR CORRUPTION CONTROLS
 * (qualification-only; versioned successor of the C15 controls).
 *
 * Generates the required negative controls from the FROZEN F5 baseline raw
 * artifacts and asserts the hardened C17 comparator rejects each one FOR ITS
 * INTENDED REASON, while the unchanged valid baseline stays 405/405 (15x27)
 * GREEN.
 *
 * Usage:
 *   bun .../opd01c9c1c17.f5.comparator-controls.ts <model-raw> <observed.json> <out-dir>
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [modelRawPath, observedPath, outDir] = process.argv.slice(2);
if (!modelRawPath || !observedPath || !outDir) {
	console.error("usage: bun opd01c9c1c17.f5.comparator-controls.ts <model-raw> <observed.json> <out-dir>");
	process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const COMPARATOR = join(import.meta.dir, "opd01c9c1c17.f5.strict-correspondence.ts");
const modelBase = readFileSync(modelRawPath, "utf8");
const observedBase = readFileSync(observedPath, "utf8");

interface ControlSpec {
	readonly name: string;
	readonly model: string;
	readonly observed: string;
	readonly execReceipt?: string;
	readonly expectedExit: number;
	readonly expectedReason: string;
}

/** Replace exactly one occurrence (fails loudly if the anchor is absent/ambiguous). */
function replaceOnce(text: string, from: string, to: string): string {
	const first = text.indexOf(from);
	if (first < 0) throw new Error(`control anchor not found: ${from}`);
	const second = text.indexOf(from, first + from.length);
	if (second >= 0) throw new Error(`control anchor ambiguous: ${from}`);
	return text.slice(0, first) + to + text.slice(first + from.length);
}

/** Mutate one `|field=old` inside the model raw line for a given row id. */
function mutateModelRowField(text: string, rowId: string, field: string, nextValue: string): string {
	const lines = text.split("\n");
	let hits = 0;
	const out = lines.map((line) => {
		if (!line.startsWith(`${rowId}|`)) return line;
		hits += 1;
		const parts = line.split("|");
		let changed = 0;
		const next = parts.map((part) => {
			if (part.startsWith(`${field}=`)) {
				changed += 1;
				return `${field}=${nextValue}`;
			}
			return part;
		});
		if (changed !== 1) throw new Error(`field ${field} not unique in row ${rowId} (found ${changed})`);
		return next.join("|");
	});
	if (hits !== 1) throw new Error(`row ${rowId} not unique in model raw (found ${hits})`);
	return out.join("\n");
}

const ROW = "C17_F5_07_C_SETTLE";
const controls: ControlSpec[] = [];

// 0. VALID BASELINE -- must stay GREEN 405/405.
controls.push({
	name: "00-valid-baseline",
	model: modelBase,
	observed: observedBase,
	expectedExit: 0,
	expectedReason: "\"green\":true",
});

// 1. Genuine WRONG EXPECTED value (semantic rejection).
controls.push({
	name: "01-wrong-expected-value",
	model: replaceOnce(modelBase, `${ROW}|phase=Resumable`, `${ROW}|phase=Completed`),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "\"field\":\"phase\"",
});

// 2. Genuine WRONG OBSERVED value (semantic rejection).
controls.push({
	name: "02-wrong-observed-value",
	model: modelBase,
	observed: replaceOnce(observedBase, `"${ROW}":{"phase":"Resumable"`, `"${ROW}":{"phase":"Completed"`),
	expectedExit: 1,
	expectedReason: "\"field\":\"phase\"",
});

// 3. DUPLICATE MODEL FIELD (wrong value immediately before correct value).
controls.push({
	name: "03-duplicate-model-field",
	model: replaceOnce(modelBase, `${ROW}|phase=Resumable`, `${ROW}|phase=Completed|phase=Resumable`),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "duplicate model field",
});

// 4. DUPLICATE EXPECTED ROW ID.
controls.push({
	name: "04-duplicate-expected-row",
	model: modelBase + `\n${ROW}|phase=Resumable|c8phase=Resumable\n`,
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "duplicate model row id",
});

// 5. DUPLICATE OBSERVED ROW ID (duplicate top-level key).
controls.push({
	name: "05-duplicate-observed-row",
	model: modelBase,
	observed: replaceOnce(observedBase, `"${ROW}":{`, `"${ROW}":{"phase":"Idle"},"${ROW}":{`),
	expectedExit: 4,
	expectedReason: "duplicate-json-key",
});

// 6. DUPLICATE OBSERVED FIELD (duplicate key inside a row object).
controls.push({
	name: "06-duplicate-observed-field",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{"phase":"Resumable"`,
		`"${ROW}":{"phase":"Idle","phase":"Resumable"`,
	),
	expectedExit: 4,
	expectedReason: "duplicate-json-key",
});

// 7. MISSING ROW (model row removed).
controls.push({
	name: "07-missing-model-row",
	model: modelBase.split("\n").filter((l) => !l.trim().startsWith(`${ROW}|`)).join("\n"),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "missing model row",
});

// 8. EXTRA ROW (observed extra row not in roster).
controls.push({
	name: "08-extra-observed-row",
	model: modelBase,
	observed: replaceOnce(observedBase, `{"C17_F5_00_INITIAL":`, `{"C17_F5_UNEXPECTED":{"phase":"Idle"},"C17_F5_00_INITIAL":`),
	expectedExit: 1,
	expectedReason: "extra observed rows",
});

// 9. MISSING FIELD (model field removed from a required row).
controls.push({
	name: "09-missing-model-field",
	model: replaceOnce(modelBase, `${ROW}|phase=Resumable|`, `${ROW}|`),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "lacks declared field phase",
});

// 10. EXTRA FIELD (model row carries a field outside the declared schema).
controls.push({
	name: "10-extra-model-field",
	model: replaceOnce(modelBase, `${ROW}|phase=Resumable`, `${ROW}|phase=Resumable|rogue=1`),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "extra field not in declared schema",
});

// 11. MALFORMED RAW PAYLOAD (truncated observed JSON).
controls.push({
	name: "11-malformed-raw-json",
	model: modelBase,
	observed: observedBase.replace(/\}\s*$/, ""),
	expectedExit: 3,
	expectedReason: "malformed-json",
});

// 12. WRONG TYPE / ENUM (observed field value is a number, not a string).
controls.push({
	name: "12-wrong-type",
	model: modelBase,
	observed: replaceOnce(observedBase, `"${ROW}":{"phase":"Resumable"`, `"${ROW}":{"phase":123`),
	expectedExit: 1,
	expectedReason: "type-invalid",
});

// 13. ZERO ROWS (empty observed object).
controls.push({
	name: "13-zero-rows",
	model: modelBase,
	observed: "{}",
	expectedExit: 1,
	expectedReason: "missing observed row",
});

// 14. OUT-OF-ORDER model rows (first two swapped).
const f5Lines = modelBase.split("\n").filter((l) => l.trim().startsWith("C17_F5_"));
const restLines = modelBase.split("\n").filter((l) => !l.trim().startsWith("C17_F5_"));
const swapped = [f5Lines[1], f5Lines[0], ...f5Lines.slice(2)];
controls.push({
	name: "14-out-of-order-model-rows",
	model: [...restLines, ...swapped].join("\n"),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "model row order mismatch",
});

// 15. STALE/WRONG SOURCE IDENTITY (exec receipt declares a wrong modelRawSha).
const staleReceipt = JSON.stringify({
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17",
	identity: { modelRawSha256: "0".repeat(64), observedRawSha256: "0".repeat(64) },
});
writeFileSync(join(outDir, "stale-identity-receipt.json"), staleReceipt);
controls.push({
	name: "15-stale-source-identity",
	model: modelBase,
	observed: observedBase,
	execReceipt: join(outDir, "stale-identity-receipt.json"),
	expectedExit: 1,
	expectedReason: "stale/wrong source identity",
});

// 16. F5 LOAD-BEARING DUPLICATE DISCRIMINATOR -- a SINGLE affected semantic
// mutant that reaches the intended semantic comparison (NOT an identity
// failure): the duplicate C terminal at row 08 is claimed to add a SECOND
// effective settlement (model `eff` 1 -> 2). The comparator must reject it at
// the `eff` field comparison for that row (observed duplicate = no-op, eff=1).
controls.push({
	name: "16-semantic-mutant-duplicate-adds-settlement",
	model: mutateModelRowField(modelBase, "C17_F5_08_C_DUPLICATE", "eff", "2"),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "\"field\":\"eff\"",
});

// ---------------------------------------------------------------------------
// RUN EVERY CONTROL against the REAL comparator on the REAL raw-input path.
// ---------------------------------------------------------------------------
interface ControlResult {
	name: string;
	expectedExit: number;
	actualExit: number;
	expectedReason: string;
	reasonSeen: boolean;
	ok: boolean;
	stdoutTail: string;
	stderrTail: string;
}
const results: ControlResult[] = [];
for (const control of controls) {
	const cdir = join(outDir, control.name);
	mkdirSync(cdir, { recursive: true });
	const modelFile = join(cdir, "model-raw.txt");
	const observedFile = join(cdir, "observed.json");
	const receiptFile = join(cdir, "receipt.json");
	writeFileSync(modelFile, control.model);
	writeFileSync(observedFile, control.observed);
	const argv = [COMPARATOR, modelFile, observedFile, receiptFile];
	if (control.execReceipt) argv.push(control.execReceipt);
	const run = spawnSync(process.execPath, argv, { encoding: "utf8" });
	const actualExit = run.status ?? -1;
	const combined = `${run.stdout ?? ""}\n${run.stderr ?? ""}`;
	const reasonSeen = combined.includes(control.expectedReason);
	const ok = actualExit === control.expectedExit && reasonSeen;
	results.push({
		name: control.name,
		expectedExit: control.expectedExit,
		actualExit,
		expectedReason: control.expectedReason,
		reasonSeen,
		ok,
		stdoutTail: (run.stdout ?? "").trim().slice(-400),
		stderrTail: (run.stderr ?? "").trim().slice(-400),
	});
}

const failed = results.filter((r) => !r.ok);
const summary = {
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17",
	controlsTotal: results.length,
	controlsPassed: results.length - failed.length,
	allOk: failed.length === 0,
	results,
};
writeFileSync(join(outDir, "controls-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(
	`OPD01C9C1C17_COMPARATOR_CONTROLS=${JSON.stringify({
		total: summary.controlsTotal,
		passed: summary.controlsPassed,
		allOk: summary.allOk,
		failed: failed.map((r) => r.name),
	})}`,
);
for (const r of results) {
	console.log(`  ${r.ok ? "OK  " : "FAIL"} ${r.name}: exit ${r.actualExit} (expected ${r.expectedExit}) reasonSeen=${r.reasonSeen}`);
}
process.exit(failed.length === 0 ? 0 : 1);
