/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 -- F4 COMPARATOR CORRUPTION CONTROLS
 * (qualification-only; versioned successor of the C17 F5 controls).
 *
 * Generates the required negative controls from the FROZEN F4 baseline raw
 * artifacts (15 rows x 19 compared fields = 285) and asserts the F4 strict
 * comparator rejects each one FOR ITS INTENDED REASON, while the unchanged
 * valid baseline stays 285/285 GREEN. Original raw bytes are re-verified GREEN
 * at the end (no control leaves the baseline corrupted).
 *
 * Usage:
 *   bun .../opd01c9c1c19.f4.comparator-controls.ts <model-raw> <out-dir> <observed.json>...
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [modelRawPath, outDir, ...observedPaths] = process.argv.slice(2);
if (!modelRawPath || !outDir || observedPaths.length === 0) {
	console.error(
		"usage: bun opd01c9c1c19.f4.comparator-controls.ts <model-raw> <out-dir> <observed.json>...",
	);
	process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const COMPARATOR = join(
	import.meta.dir,
	"opd01c9c1c19.f4.strict-correspondence.ts",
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

const ROW = "C19_F4_R_02_INTERRUPTED_RELEASE";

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

// 00. VALID BASELINE -- must stay GREEN 285/285.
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
		'{"C19_F4_A_00_ORDINARY_DEPOSIT":',
		'{"C19_F4_UNEXPECTED":{"phase":"Idle"},"C19_F4_A_00_ORDINARY_DEPOSIT":',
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
	.filter((l) => l.trim().startsWith("C19_F4_"));
const restLines = modelBase
	.split("\n")
	.filter((l) => !l.trim().startsWith("C19_F4_"));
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
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19",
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

// 17. F4 LOAD-BEARING SEMANTIC MUTANT (wrong terminal-phase authority): the
// model claims the ORDINARY eligible release committed `Completed`. The
// comparator must reject it AT THE `phase` FIELD of that row -- AwaitingFollowup
// is NOT Completed.
controls.push({
	name: "17-semantic-mutant-ordinary-phase-authority",
	model: mutateModelRowField(
		modelBase,
		"C19_F4_A_02_ORDINARY_RELEASE",
		"phase",
		"Completed",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"phase"',
});

// 18. F4 LOAD-BEARING SEMANTIC MUTANT (Error vs Completed misclassification):
// the model claims the NON-RECOVERABLE error committed `Completed`.
controls.push({
	name: "18-semantic-mutant-error-as-completed",
	model: mutateModelRowField(
		modelBase,
		"C19_F4_E_01_NONRECOVERABLE_ERROR",
		"phase",
		"Completed",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"phase"',
});

// 19. F4 LOAD-BEARING SEMANTIC MUTANT (partial promoted as Completed): the
// model claims the PARTIAL/requested-only control committed `Completed`.
controls.push({
	name: "19-semantic-mutant-partial-as-completed",
	model: mutateModelRowField(
		modelBase,
		"C19_F4_CP_01_NO_FALSE_COMPLETED",
		"phase",
		"Completed",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"phase"',
});

// 20. F4 LOAD-BEARING SEMANTIC MUTANT (recoverable becomes terminal): the
// model claims the RECOVERABLE control committed `Error`.
controls.push({
	name: "20-semantic-mutant-recoverable-terminal",
	model: mutateModelRowField(
		modelBase,
		"C19_F4_ER_01_RECOVERABLE_NO_TERMINAL",
		"phase",
		"Error",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"phase"',
});

// 21. F4 LOAD-BEARING SEMANTIC MUTANT (incorrect writer): the model claims the
// interrupted release committed through the ORDINARY writer.
controls.push({
	name: "21-semantic-mutant-wrong-writer",
	model: mutateModelRowField(
		modelBase,
		"C19_F4_R_02_INTERRUPTED_RELEASE",
		"writerTag",
		"session-event-turn-complete-resumable-straggler-preserve",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"writerTag"',
});

// 22. F4 LOAD-BEARING SEMANTIC MUTANT (invented occurrence where absence is
// declared): the model claims the ERROR route carries a source occurrence.
controls.push({
	name: "22-semantic-mutant-invented-error-occurrence",
	model: mutateModelRowField(
		modelBase,
		"C19_F4_E_01_NONRECOVERABLE_ERROR",
		"srcOcc",
		"1",
	),
	observed: observedBase,
	expectedExit: 1,
	expectedReason: '"field":"srcOcc"',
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
// bytes must still compare 285/285 GREEN (nothing was left corrupted).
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
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19",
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
	`OPD01C9C1C19_F4_COMPARATOR_CONTROLS=${JSON.stringify({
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
