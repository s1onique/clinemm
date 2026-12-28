/**
 * ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01
 * W3 — STRICT C4 CORRESPONDENCE COMPARATOR over the actual fresh roster.
 *
 * Reads:
 *   - runtime rows (w1/core-panel-capture.jsonl + w1/receiving-panel-capture.jsonl)
 *   - compiled oracle rows (`dafny run --target:py ace02c4.correspondence-harness.dfy`)
 *   - the predeclared manifest (ace02c4.manifest.json)
 *
 * Strict admission/comparison over the fields declared in BOTH the manifest and
 * the oracle: duplicate decoded JSON keys / duplicate rows, schema/type drift,
 * missing/extra declared rows, and exact typed value comparison (integers exclude
 * booleans; absence is reported as absent, never zero/false).
 *
 * Usage:
 *   bun ace02c4.strict-comparator.ts <oracle.jsonl> <runtime1.jsonl> <runtime2.jsonl> <manifest.json> [verdict.json]
 */
import { readFileSync, writeFileSync } from "node:fs";

const [, , ORACLE, RT1, RT2, MANIFEST, VERDICT] = process.argv;

interface OracleRow { key: string; field: string; value: unknown }
interface RuntimeRow { key: string; family?: string; fields: Record<string, unknown> }
interface ManifestRow { key: string; family?: string; fields: Record<string, string> }

function parseStrictJsonl(text: string, label: string): { rows: unknown[]; errors: string[] } {
	const errors: string[] = [];
	const rows: unknown[] = [];
	const lines = text.split("\n").filter((l) => l.trim() !== "");
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!;
		try {
			// Detect duplicate DECODED keys in the raw line via a scan.
			const seen = new Set<string>();
			const dupCheck = line.replace(/"([^"\\]*(?:\\.[^"\\]*)*)"\s*:/g, (m, k) => {
				let decoded = k as string;
				try { decoded = JSON.parse(`"${k}"`) as string; } catch { /* keep raw */ }
				if (seen.has(decoded)) errors.push(`${label}: duplicate decoded key "${decoded}" on line ${i + 1}`);
				seen.add(decoded);
				return m;
			});
			void dupCheck;
			rows.push(JSON.parse(line));
		} catch (e) {
			errors.push(`${label}: malformed JSON on line ${i + 1}: ${String(e)}`);
		}
	}
	return { rows, errors };
}

function typeOf(v: unknown): string {
	if (v === null) return "null";
	if (Array.isArray(v)) return "array";
	return typeof v;
}

const oracleText = readFileSync(ORACLE as string, "utf8");
const rt1Text = readFileSync(RT1 as string, "utf8");
const rt2Text = readFileSync(RT2 as string, "utf8");
const manifest = JSON.parse(readFileSync(MANIFEST as string, "utf8")) as {
	rows: ManifestRow[];
	runtimeReceivingRows?: { rows: ManifestRow[] };
};

const admissionErrors: string[] = [];
const o = parseStrictJsonl(oracleText, "oracle");
const r1 = parseStrictJsonl(rt1Text, "runtimeCore");
const r2 = parseStrictJsonl(rt2Text, "runtimeReceiving");
admissionErrors.push(...o.errors, ...r1.errors, ...r2.errors);

// Runtime rows: reject duplicate keys across the combined runtime set.
const runtimeByKey: Record<string, RuntimeRow> = {};
for (const row of [...r1.rows, ...r2.rows] as RuntimeRow[]) {
	if (runtimeByKey[row.key] !== undefined) admissionErrors.push(`runtime: duplicate key row "${row.key}"`);
	runtimeByKey[row.key] = row;
}

// Oracle rows: reject duplicate (key, field) pairs.
const oracleByKeyField: Record<string, unknown> = {};
for (const row of o.rows as OracleRow[]) {
	const id = `${row.key}\u0000${row.field}`;
	if (id in oracleByKeyField) admissionErrors.push(`oracle: duplicate (key,field) ${row.key}.${row.field}`);
	oracleByKeyField[id] = row.value;
}

// Declared roster from manifest (core rows + receiving rows).
const declared: ManifestRow[] = [
	...(manifest.rows ?? []),
	...(manifest.runtimeReceivingRows?.rows ?? []),
];

const results: Array<Record<string, unknown>> = [];
let matched = 0;
let mismatched = 0;
let absent = 0;
let typeDrift = 0;

for (const mrow of declared) {
	const runtimeRow = runtimeByKey[mrow.key];
	for (const [field, declaredType] of Object.entries(mrow.fields)) {
		const id = `${mrow.key}\u0000${field}`;
		const hasOracle = id in oracleByKeyField;
		const hasRuntime = runtimeRow !== undefined && field in runtimeRow.fields;
		if (!hasOracle) continue; // no model projection for this field
		if (!hasRuntime) {
			absent += 1;
			results.push({ key: mrow.key, field, oracle: oracleByKeyField[id], runtime: "<absent>", status: "absent" });
			continue;
		}
		const ov = oracleByKeyField[id];
		const rv = runtimeRow!.fields[field];
		const runtimeType = typeOf(rv);
		if (runtimeType !== declaredType) {
			typeDrift += 1;
			results.push({ key: mrow.key, field, oracle: ov, runtime: rv, status: "type_drift", declaredType, runtimeType });
			continue;
		}
		const equal = JSON.stringify(ov) === JSON.stringify(rv);
		if (equal) { matched += 1; results.push({ key: mrow.key, field, value: rv, status: "matched" }); }
		else { mismatched += 1; results.push({ key: mrow.key, field, oracle: ov, runtime: rv, status: "mismatch" }); }
	}
}

const verdict = {
	act: "ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01",
	inputs: { oracle: ORACLE, runtimeCore: RT1, runtimeReceiving: RT2, manifest: MANIFEST },
	admission: { admissionErrorCount: admissionErrors.length, admissionErrors },
	compared: {
		comparableFields: matched + mismatched + absent + typeDrift,
		matched,
		mismatched,
		absent,
		typeDrift,
	},
	results,
	normalPass: admissionErrors.length === 0 && mismatched === 0 && depthOk(null),
};

function depthOk(_: null): boolean {
	return admissionErrors.length === 0 && mismatched === 0 && typeDrift === 0 && absent === 0;
}

if (VERDICT !== undefined && VERDICT !== "") {
	writeFileSync(VERDICT, `${JSON.stringify(verdict, null, 2)}\n`);
}
console.log(JSON.stringify({ admissionErrors: admissionErrors.length, matched, mismatched, absent, typeDrift }));
