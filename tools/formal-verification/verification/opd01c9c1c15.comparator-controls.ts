/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-15 -- COMPARATOR CORRUPTION CONTROLS
 * (qualification-only).
 *
 * Generates the required negative controls from the FROZEN C14 baseline raw
 * artifacts and asserts the HARDENED C15 comparator rejects each one FOR ITS
 * INTENDED REASON (not because of an unrelated broken setup), while the
 * unchanged valid baseline stays 85/85 GREEN.
 *
 * Every control exercises the REAL raw-input path and the real exit status.
 * No control is reduced to malformed JSON or a missing-row case unless the
 * control IS the malformed/missing control.
 *
 * Usage:
 *   bun .../opd01c9c1c15.comparator-controls.ts <model-raw> <observed.json> <out-dir>
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [modelRawPath, observedPath, outDir] = process.argv.slice(2);
if (!modelRawPath || !observedPath || !outDir) {
	console.error(
		"usage: bun opd01c9c1c15.comparator-controls.ts <model-raw> <observed.json> <out-dir>",
	);
	process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const COMPARATOR = join(import.meta.dir, "opd01c9c1c15.strict-correspondence.ts");
const modelBase = readFileSync(modelRawPath, "utf8");
const observedBase = readFileSync(observedPath, "utf8");

interface ControlSpec {
	readonly name: string;
	readonly model: string;
	readonly observed: string;
	readonly execReceipt?: string;
	/** Expected non-zero exit code (0 means "valid baseline must PASS"). */
	readonly expectedExit: number;
	/** Substring that MUST appear in stdout/stderr or the rejection receipt. */
	readonly expectedReason: string;
}

const ROW = "C14_F3_GENUINE_ADMITTED";

/** Replace exactly one occurrence (fails loudly if the anchor is absent). */
function replaceOnce(text: string, from: string, to: string): string {
	const first = text.indexOf(from);
	if (first < 0) throw new Error(`control anchor not found: ${from}`);
	const second = text.indexOf(from, first + from.length);
	if (second >= 0) throw new Error(`control anchor ambiguous: ${from}`);
	return text.slice(0, first) + to + text.slice(first + from.length);
}

const controls: ControlSpec[] = [];

// 0. VALID BASELINE -- must stay GREEN 85/85.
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
	model: replaceOnce(
		modelBase,
		`${ROW}|phase=Streaming`,
		`${ROW}|phase=Completed`,
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "\"field\":\"phase\"",
});

// 2. Genuine WRONG OBSERVED value (semantic rejection).
controls.push({
	name: "02-wrong-observed-value",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{"phase":"Streaming"`,
		`"${ROW}":{"phase":"Completed"`,
	),
	expectedExit: 1,
	expectedReason: "\"field\":\"phase\"",
});

// 3. DUPLICATE MODEL FIELD (wrong value immediately before correct value).
controls.push({
	name: "03-duplicate-model-field",
	model: replaceOnce(
		modelBase,
		`${ROW}|phase=Streaming`,
		`${ROW}|phase=Completed|phase=Streaming`,
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "duplicate model field",
});

// 4. DUPLICATE EXPECTED ROW ID.
controls.push({
	name: "04-duplicate-expected-row",
	model: modelBase + `\n${ROW}|phase=Streaming|c8phase=Streaming|ownerBound=true|ownerRun=1|pending=false|gen=2|displacedBound=false|displacedRun=0|stamp=0|markerBound=true|markerInterrupted=true|markerGen=2|markerOcc=1|eff=0|trInterrupted=false|trOcc=0|cause=unavailable|running=false\n`,
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "duplicate model row id",
});

// 5. DUPLICATE OBSERVED ROW ID (duplicate top-level key).
const dupRowObserved = replaceOnce(
	observedBase,
	`"${ROW}":{`,
	`"${ROW}":{"phase":"Completed","c8phase":"Streaming","ownerBound":"true","ownerRun":"1","pending":"false","gen":"2","displacedBound":"false","displacedRun":"0","markerBound":"true","markerInterrupted":"true","markerGen":"2","markerOcc":"1","eff":"0","stamp":"2","trInterrupted":"false","trOcc":"0","cause":"unavailable","running":"false"},"${ROW}":{`,
);
controls.push({
	name: "05-duplicate-observed-row",
	model: modelBase,
	observed: dupRowObserved,
	expectedExit: 4,
	expectedReason: "duplicate-json-key",
});

// 6. DUPLICATE OBSERVED FIELD (duplicate key inside a row object).
controls.push({
	name: "06-duplicate-observed-field",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{"phase":"Streaming"`,
		`"${ROW}":{"phase":"Completed","phase":"Streaming"`,
	),
	expectedExit: 4,
	expectedReason: "duplicate-json-key",
});

// 7. MISSING ROW (model row removed).
const modelMissingRow = modelBase
	.split("\n")
	.filter((l) => !l.trim().startsWith(`${ROW}|`))
	.join("\n");
controls.push({
	name: "07-missing-model-row",
	model: modelMissingRow,
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "missing model row",
});

// 8. EXTRA ROW (observed extra row not in roster).
controls.push({
	name: "08-extra-observed-row",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`{"C14_F3_ACCEPTED_OWNER_PRE":`,
		`{"C14_F3_UNEXPECTED":{"phase":"Streaming"},"C14_F3_ACCEPTED_OWNER_PRE":`,
	),
	expectedExit: 1,
	expectedReason: "extra observed rows",
});

// 9. MISSING FIELD (model field removed from a required row).
controls.push({
	name: "09-missing-model-field",
	model: replaceOnce(
		modelBase,
		`${ROW}|phase=Streaming|`,
		`${ROW}|`,
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "lacks declared field phase",
});

// 10. EXTRA FIELD (model row carries a field outside the declared schema).
controls.push({
	name: "10-extra-model-field",
	model: replaceOnce(
		modelBase,
		`${ROW}|phase=Streaming`,
		`${ROW}|phase=Streaming|rogue=1`,
	),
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
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{"phase":"Streaming"`,
		`"${ROW}":{"phase":123`,
	),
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
const f3Lines = modelBase.split("\n").filter((l) => l.trim().startsWith("C14_F3_"));
const restLines = modelBase.split("\n").filter((l) => !l.trim().startsWith("C14_F3_"));
const swapped = [f3Lines[1], f3Lines[0], ...f3Lines.slice(2)];
const modelOutOfOrder = [...restLines, ...swapped].join("\n");
controls.push({
	name: "14-out-of-order-model-rows",
	model: modelOutOfOrder,
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "model row order mismatch",
});

// 15. STALE/WRONG SOURCE IDENTITY (exec receipt declares a wrong modelRawSha).
const staleReceipt = JSON.stringify({
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-15",
	identity: {
		modelRawSha256: "0".repeat(64),
		observedRawSha256: "0".repeat(64),
	},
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
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-15",
	controlsTotal: results.length,
	controlsPassed: results.length - failed.length,
	allOk: failed.length === 0,
	results,
};
writeFileSync(join(outDir, "controls-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(
	`OPD01C9C1C15_COMPARATOR_CONTROLS=${JSON.stringify({
		total: summary.controlsTotal,
		passed: summary.controlsPassed,
		allOk: summary.allOk,
		failed: failed.map((r) => r.name),
	})}`,
);
for (const r of results) {
	console.log(
		`  ${r.ok ? "OK  " : "FAIL"} ${r.name}: exit ${r.actualExit} (expected ${r.expectedExit}) reasonSeen=${r.reasonSeen}`,
	);
}
process.exit(failed.length === 0 ? 0 : 1);
