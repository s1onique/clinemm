/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18 -- F1 COMPARATOR CORRUPTION CONTROLS
 * (qualification-only; versioned successor of the C17 F5 controls).
 *
 * Generates the required negative controls from the FROZEN F1 baseline raw
 * artifacts (20 rows x 18 compared fields = 360) and asserts the F1 strict
 * comparator rejects each one FOR ITS INTENDED REASON, while the unchanged
 * valid baseline stays 360/360 GREEN. Original raw bytes are re-verified GREEN
 * at the end (no control leaves the baseline corrupted).
 *
 * Usage:
 *   bun .../opd01c9c1c18.f1.comparator-controls.ts <model-raw> <out-dir> <observed.json>...
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [modelRawPath, outDir, ...observedPaths] = process.argv.slice(2);
if (!modelRawPath || !outDir || observedPaths.length === 0) {
	console.error(
		"usage: bun opd01c9c1c18.f1.comparator-controls.ts <model-raw> <out-dir> <observed.json>...",
	);
	process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const COMPARATOR = join(
	import.meta.dir,
	"opd01c9c1c18.f1.strict-correspondence.ts",
);
const modelBase = readFileSync(modelRawPath, "utf8");
const observedDocs = observedPaths.map((p) => readFileSync(p, "utf8"));

/** Textual (non-lossy) merge of the trace payload documents into ONE document. */
function mergeObservedDocs(docs: readonly string[]): string {
	const inners = docs.map((doc) => {
		const t = doc.trim();
		if (!t.startsWith("{") || !t.endsWith("}"))
			throw new Error("observed document is not an object");
		return t.slice(1, -1).trim();
	});
	return `{${inners.join(",")}}`;
}
const observedBase = mergeObservedDocs(observedDocs);

function replaceOnce(text: string, from: string, to: string): string {
	const first = text.indexOf(from);
	if (first < 0) throw new Error(`control anchor not found: ${from}`);
	const second = text.indexOf(from, first + from.length);
	if (second >= 0) throw new Error(`control anchor ambiguous: ${from}`);
	return text.slice(0, first) + to + text.slice(first + from.length);
}

function mutateModelRowField(
	text: string,
	rowId: string,
	field: string,
	nextValue: string,
): string {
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
		if (changed !== 1)
			throw new Error(
				`field ${field} not unique in row ${rowId} (found ${changed})`,
			);
		return next.join("|");
	});
	if (hits !== 1)
		throw new Error(`row ${rowId} not unique in model raw (found ${hits})`);
	return out.join("\n");
}

const ROW = "C18_F1_R1B_04_B_SETTLED";

interface ControlSpec {
	readonly name: string;
	readonly model: string;
	readonly observed: string;
	/** Optional multi-document observed payload (F1 route: one doc per trace). */
	readonly observedDocs?: readonly string[];
	readonly execReceipt?: string;
	readonly expectedExit: number;
	readonly expectedReason: string;
}
const controls: ControlSpec[] = [];

// 00. VALID BASELINE -- must stay GREEN 360/360.
controls.push({
	name: "00-valid-baseline",
	model: modelBase,
	observed: observedBase,
	expectedExit: 0,
	expectedReason: '"green":true',
});

// 01. Genuine WRONG EXPECTED value (semantic rejection).
controls.push({
	name: "01-wrong-expected-value",
	model: replaceOnce(
		modelBase,
		`${ROW}|phase=Resumable`,
		`${ROW}|phase=Completed`,
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"phase"',
});

// 02. Genuine WRONG OBSERVED value (semantic rejection).
controls.push({
	name: "02-wrong-observed-value",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{"phase":"Resumable"`,
		`"${ROW}":{"phase":"Completed"`,
	),
	expectedExit: 1,
	expectedReason: '"field":"phase"',
});

// 03. DUPLICATE MODEL FIELD (wrong value immediately before correct value).
controls.push({
	name: "03-duplicate-model-field",
	model: replaceOnce(
		modelBase,
		`${ROW}|phase=Resumable`,
		`${ROW}|phase=Completed|phase=Resumable`,
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "duplicate model field",
});

// 04. DUPLICATE EXPECTED ROW ID.
controls.push({
	name: "04-duplicate-expected-row",
	model: modelBase + `\n${ROW}|phase=Resumable|c8phase=Resumable\n`,
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "duplicate model row id",
});

// 05. DUPLICATE OBSERVED ROW ID (duplicate top-level key, same document).
controls.push({
	name: "05-duplicate-observed-row",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{`,
		`"${ROW}":{"phase":"Idle"},"${ROW}":{`,
	),
	expectedExit: 4,
	expectedReason: "duplicate-json-key",
});

// 06. DUPLICATE OBSERVED ROW ID ACROSS PAYLOAD DOCUMENTS (F1 multi-trace route).
controls.push({
	name: "06-duplicate-observed-row-across-documents",
	model: modelBase,
	observed: "",
	observedDocs: [...observedDocs, observedDocs[0]!],
	expectedExit: 1,
	expectedReason: "duplicate observed row",
});

// 07. DUPLICATE OBSERVED FIELD (duplicate key inside a row object).
controls.push({
	name: "07-duplicate-observed-field",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{"phase":"Resumable"`,
		`"${ROW}":{"phase":"Idle","phase":"Resumable"`,
	),
	expectedExit: 4,
	expectedReason: "duplicate-json-key",
});

// 08. MISSING ROW (model row removed).
controls.push({
	name: "08-missing-model-row",
	model: modelBase
		.split("\n")
		.filter((l) => !l.trim().startsWith(`${ROW}|`))
		.join("\n"),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "missing model row",
});

// 09. EXTRA ROW (observed extra row not in roster).
controls.push({
	name: "09-extra-observed-row",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		'{"C18_F1_R1A_00_A_SETTLED":',
		'{"C18_F1_UNEXPECTED":{"phase":"Idle"},"C18_F1_R1A_00_A_SETTLED":',
	),
	expectedExit: 1,
	expectedReason: "extra observed rows",
});

// 10. MISSING FIELD (model field removed from a required row).
controls.push({
	name: "10-missing-model-field",
	model: replaceOnce(modelBase, `${ROW}|phase=Resumable|`, `${ROW}|`),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "lacks declared field phase",
});

// 11. EXTRA FIELD (model row carries a field outside the declared schema).
controls.push({
	name: "11-extra-model-field",
	model: replaceOnce(
		modelBase,
		`${ROW}|phase=Resumable`,
		`${ROW}|phase=Resumable|rogue=1`,
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "extra field not in declared schema",
});

// 12. MALFORMED RAW PAYLOAD (truncated observed JSON).
controls.push({
	name: "12-malformed-raw-json",
	model: modelBase,
	observed: observedBase.replace(/\}\s*$/, ""),
	expectedExit: 3,
	expectedReason: "malformed-json",
});

// 13. WRONG TYPE (observed field value is a number, not a string).
controls.push({
	name: "13-wrong-type",
	model: modelBase,
	observed: replaceOnce(
		observedBase,
		`"${ROW}":{"phase":"Resumable"`,
		`"${ROW}":{"phase":123`,
	),
	expectedExit: 1,
	expectedReason: "type-invalid",
});

// 14. ZERO ROWS (empty observed object).
controls.push({
	name: "14-zero-rows",
	model: modelBase,
	observed: "{}",
	expectedExit: 1,
	expectedReason: "missing observed row",
});

// 15. OUT-OF-ORDER model rows (first two swapped).
const f1Lines = modelBase
	.split("\n")
	.filter((l) => l.trim().startsWith("C18_F1_"));
const restLines = modelBase
	.split("\n")
	.filter((l) => !l.trim().startsWith("C18_F1_"));
const swapped = [f1Lines[1], f1Lines[0], ...f1Lines.slice(2)];
controls.push({
	name: "15-out-of-order-model-rows",
	model: [...restLines, ...swapped].join("\n"),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: "model row order mismatch",
});

// 16. STALE/WRONG SOURCE IDENTITY (exec receipt declares wrong raw hashes).
const staleReceipt = JSON.stringify({
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18",
	identity: {
		modelRawSha256: "0".repeat(64),
		observedRawSha256: "0".repeat(64),
	},
});
writeFileSync(join(outDir, "stale-identity-receipt.json"), staleReceipt);
controls.push({
	name: "16-stale-source-identity",
	model: modelBase,
	observed: observedBase,
	execReceipt: join(outDir, "stale-identity-receipt.json"),
	expectedExit: 1,
	expectedReason: "stale/wrong source identity",
});

// 17. F1 LOAD-BEARING SEMANTIC MUTANT (reinit dispatch): the model claims the
// reinit PENDING row issued a NEW dispatch (dispatch 1 -> 2). The comparator
// must reject it AT THE `dispatch` FIELD of that row (observed reinit alone
// dispatches nothing).
controls.push({
	name: "17-semantic-mutant-reinit-dispatch",
	model: mutateModelRowField(
		modelBase,
		"C18_F1_R1A_01_REINIT_PENDING",
		"dispatch",
		"2",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"dispatch"',
});

// 18. F1 LOAD-BEARING SEMANTIC MUTANT (abandoned fence): the model claims the
// released abandoned initiation advanced the accepted generation (gen 4 -> 5).
// The comparator must reject it at the `gen` field of that row.
controls.push({
	name: "18-semantic-mutant-abandoned-fence",
	model: mutateModelRowField(
		modelBase,
		"C18_F1_R3_04_ABANDONED_RETURN",
		"gen",
		"5",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"gen"',
});

// 19. F1 LOAD-BEARING SEMANTIC MUTANT (stale rebind): the model claims the
// adversarially re-emitted A start REBOUND the settled successor (ownerRun
// 2 -> 1). The comparator must reject it at the `ownerRun` field of that row.
controls.push({
	name: "19-semantic-mutant-stale-rebind",
	model: mutateModelRowField(
		modelBase,
		"C18_F1_R1B_05_STALE_A_START",
		"ownerRun",
		"1",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"ownerRun"',
});

// 20. F1 LOAD-BEARING SEMANTIC MUTANT (missing subscription): the model claims
// the undelivered NC1 stimulus BOUND an owner. The comparator must reject it at
// the `ownerBound` field of that row.
controls.push({
	name: "20-semantic-mutant-undelivered-bind",
	model: mutateModelRowField(
		modelBase,
		"C18_F1_NC1_01_UNDELIVERED_START",
		"ownerBound",
		"true",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"ownerBound"',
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
	writeFileSync(modelFile, control.model);
	const observedFiles: string[] = [];
	const docs = control.observedDocs ?? [control.observed];
	for (let i = 0; i < docs.length; i += 1) {
		const observedFile = join(cdir, `observed-${i + 1}.json`);
		writeFileSync(observedFile, docs[i]!);
		observedFiles.push(observedFile);
	}
	const receiptFile = join(cdir, "receipt.json");
	const argv = [COMPARATOR, modelFile, receiptFile, ...observedFiles];
	if (control.execReceipt) argv.push("--exec", control.execReceipt);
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

// RE-VERIFY the untouched baseline after every control ran: the original raw
// bytes must still compare 360/360 GREEN (nothing was left corrupted).
const baselineDir = join(outDir, "99-baseline-restored");
mkdirSync(baselineDir, { recursive: true });
const baselineModel = join(baselineDir, "model-raw.txt");
writeFileSync(baselineModel, readFileSync(modelRawPath, "utf8"));
const baselineObserved: string[] = [];
for (let i = 0; i < observedPaths.length; i += 1) {
	const f = join(baselineDir, `observed-${i + 1}.json`);
	writeFileSync(f, readFileSync(observedPaths[i]!, "utf8"));
	baselineObserved.push(f);
}
const baselineReceipt = join(baselineDir, "receipt.json");
const baselineRun = spawnSync(
	process.execPath,
	[COMPARATOR, baselineModel, baselineReceipt, ...baselineObserved],
	{
		encoding: "utf8",
	},
);
const baselineGreen =
	(baselineRun.stdout ?? "").includes('"green":true') &&
	baselineRun.status === 0;
results.push({
	name: "99-baseline-restored-green",
	expectedExit: 0,
	actualExit: baselineRun.status ?? -1,
	expectedReason: '"green":true',
	reasonSeen: baselineGreen,
	ok: baselineGreen,
	stdoutTail: (baselineRun.stdout ?? "").trim().slice(-400),
	stderrTail: (baselineRun.stderr ?? "").trim().slice(-400),
});

const failed = results.filter((r) => !r.ok);
const summary = {
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18",
	controlsTotal: results.length,
	controlsPassed: results.length - failed.length,
	allOk: failed.length === 0,
	baselineRestoredGreen: baselineGreen,
	results,
};
writeFileSync(
	join(outDir, "controls-summary.json"),
	`${JSON.stringify(summary, null, 2)}\n`,
);
console.log(
	`OPD01C9C1C18_COMPARATOR_CONTROLS=${JSON.stringify({
		total: summary.controlsTotal,
		passed: summary.controlsPassed,
		allOk: summary.allOk,
		baselineRestoredGreen: baselineGreen,
		failed: failed.map((r) => r.name),
	})}`,
);
for (const r of results) {
	console.log(
		`  ${r.ok ? "OK  " : "FAIL"} ${r.name}: exit ${r.actualExit} (expected ${r.expectedExit}) reasonSeen=${r.reasonSeen}`,
	);
}
process.exit(failed.length === 0 ? 0 : 1);
