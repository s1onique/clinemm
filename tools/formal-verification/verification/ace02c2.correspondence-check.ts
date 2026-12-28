/**
 * ACT-CLINEMM-ACE-02-C2 — W3c strict correspondence comparator.
 *
 * ONE normal admission/validation + comparison path. It admits the frozen
 * panel manifest, the fresh Dafny oracle output (`dafny run --target:py`) and
 * the independently captured runtime rows, validates both before comparing,
 * and rejects every declared negative control BY ITS INTENDED CAUSE.
 *
 * Usage: bun ace02c2.correspondence-check.ts <oracle.jsonl> <runtime.jsonl> <manifest.json> [receipt.json]
 */
import { readFileSync, writeFileSync } from "node:fs";

const [ORACLE, RUNTIME, MANIFEST, RECEIPT] = process.argv.slice(2);

class Refusal extends Error {
	constructor(
		readonly cause: string,
		message: string,
	) {
		super(message);
	}
}

const fail = (cause: string, message: string): never => {
	throw new Refusal(cause, message);
};

/** Pre-parse duplicate-JSON-property rejection (a duplicate property is never
 * allowed to silently win). */
function assertNoDuplicateProperties(text: string, label: string): void {
	const stack: Array<Set<string>> = [];
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		if (c === "{") {
			stack.push(new Set<string>());
			i += 1;
			continue;
		}
		if (c === "}") {
			stack.pop();
			i += 1;
			continue;
		}
		if (c === '"') {
			let j = i + 1;
			let raw = "";
			while (j < text.length && text[j] !== '"') {
				raw += text[j] === "\\" ? (text[j + 1] ?? "") : text[j];
				j += text[j] === "\\" ? 2 : 1;
			}
			const after = text.slice(j + 1).match(/^\s*:/);
			const top = stack[stack.length - 1];
			if (after !== null && top !== undefined) {
				if (top.has(raw))
					fail(
						"duplicate_json_property",
						`${label}: duplicate property ${raw}`,
					);
				top.add(raw);
			}
			i = j + 1;
			continue;
		}
		i += 1;
	}
}

interface Row {
	key: string;
	fields: Record<string, string>;
}

function parseRows(text: string, label: string): Row[] {
	assertNoDuplicateProperties(text, label);
	const lines = text.split("\n").filter((l) => l.trim() !== "");
	if (lines.length === 0) fail("empty_output", `${label}: no rows`);
	const rows: Row[] = [];
	for (const line of lines) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch {
			fail("malformed_row", `${label}: not JSON: ${line.slice(0, 60)}`);
		}
		const obj = parsed as { key?: unknown; fields?: unknown };
		if (typeof obj.key !== "string")
			fail("malformed_row", `${label}: row key is not a string`);
		if (
			obj.fields === null ||
			typeof obj.fields !== "object" ||
			Array.isArray(obj.fields)
		) {
			fail("malformed_row", `${label}: row fields is not an object`);
		}
		const fields: Record<string, string> = {};
		for (const [k, v] of Object.entries(
			obj.fields as Record<string, unknown>,
		)) {
			if (typeof v !== "string") {
				fail(
					"wrong_field_type",
					`${label}: field ${k} is not a string (no bool/int coercion)`,
				);
			}
			fields[k] = v as string;
		}
		rows.push({ key: obj.key as string, fields });
	}
	return rows;
}

interface ManifestRow {
	key: string;
	fields: string[];
}

function loadManifest(text: string): ManifestRow[] {
	assertNoDuplicateProperties(text, "manifest");
	const parsed = JSON.parse(text) as { rows?: unknown };
	if (!Array.isArray(parsed.rows))
		fail("manifest_invalid", "manifest.rows is not an array");
	return (parsed.rows as ManifestRow[]).map((r) => ({
		key: r.key,
		fields: r.fields,
	}));
}

/** One normal admission path for BOTH inputs. */
function admit(
	rows: Row[],
	manifest: ManifestRow[],
	label: string,
): Map<string, Record<string, string>> {
	const byKey = new Map<string, Record<string, string>>();
	for (const row of rows) {
		if (byKey.has(row.key))
			fail("duplicate_key", `${label}: duplicate key ${row.key}`);
		byKey.set(row.key, row.fields);
	}
	const expected = manifest.map((m) => m.key);
	const missing = expected.filter((k) => !byKey.has(k));
	if (missing.length > 0)
		fail("missing_key", `${label}: missing keys ${missing.join(",")}`);
	const extra = [...byKey.keys()].filter((k) => !expected.includes(k));
	if (extra.length > 0)
		fail("extra_key", `${label}: unexpected keys ${extra.join(",")}`);
	for (const m of manifest) {
		const got = byKey.get(m.key) as Record<string, string>;
		const gotFields = Object.keys(got);
		const missingFields = m.fields.filter((f) => !gotFields.includes(f));
		if (missingFields.length > 0) {
			fail(
				"missing_field",
				`${label}: ${m.key} missing fields ${missingFields.join(",")}`,
			);
		}
		const extraFields = gotFields.filter((f) => !m.fields.includes(f));
		if (extraFields.length > 0) {
			fail(
				"extra_field",
				`${label}: ${m.key} unexpected fields ${extraFields.join(",")}`,
			);
		}
	}
	return byKey;
}

function compare(
	oracle: Map<string, Record<string, string>>,
	runtime: Map<string, Record<string, string>>,
	manifest: ManifestRow[],
	ablateFieldCompare: boolean,
): { admitted: number; matched: number; failures: string[] } {
	let matched = 0;
	const failures: string[] = [];
	for (const m of manifest) {
		for (const f of m.fields) {
			const o = (oracle.get(m.key) as Record<string, string>)[f] as string;
			const r = (runtime.get(m.key) as Record<string, string>)[f] as string;
			if (o === r || ablateFieldCompare) matched += 1;
			else failures.push(`${m.key}.${f}: oracle=${o} runtime=${r}`);
		}
	}
	return {
		admitted: manifest.reduce((n, m) => n + m.fields.length, 0),
		matched,
		failures,
	};
}

/** Declared adapter for the compiled Dafny oracle stdout: each line is
 * `KEY|field=value|field=value` as printed by the harness Main. No value is
 * rewritten; the adapter only names the row and its exact fields. */
function parseOracleRows(text: string): Row[] {
	const lines = text.split("\n").filter((l) => l.includes("|"));
	if (lines.length === 0) fail("empty_output", "oracle: no rows");
	const rows: Row[] = [];
	for (const line of lines) {
		const parts = line.split("|");
		const key = parts[0] as string;
		const fields: Record<string, string> = {};
		for (const part of parts.slice(1)) {
			const eq = part.indexOf("=");
			if (eq <= 0) fail("malformed_row", `oracle: field without name: ${part}`);
			const name = part.slice(0, eq);
			if (name in fields)
				fail("duplicate_json_property", `oracle: duplicate field ${name}`);
			fields[name] = part.slice(eq + 1);
		}
		rows.push({ key, fields });
	}
	return rows;
}

function run(
	oracleText: string,
	runtimeText: string,
	manifest: ManifestRow[],
	ablate: boolean,
) {
	const oracleRows = oracleText.trimStart().startsWith("{")
		? parseRows(oracleText, "oracle")
		: parseOracleRows(oracleText);
	const oracle = admit(oracleRows, manifest, "oracle");
	const runtime = admit(parseRows(runtimeText, "runtime"), manifest, "runtime");
	return compare(oracle, runtime, manifest, ablate);
}

const manifestText = readFileSync(MANIFEST as string, "utf8");
const manifest = loadManifest(manifestText);
const oracleText = readFileSync(ORACLE as string, "utf8");
const runtimeText = readFileSync(RUNTIME as string, "utf8");
const ablate = process.env.ACE02C2_ABLATE_FIELD_COMPARE === "1";

// ---- normal path -----------------------------------------------------------
const admittedResult = run(oracleText, runtimeText, manifest, ablate);
const normalPass =
	admittedResult.failures.length === 0 &&
	admittedResult.matched === admittedResult.admitted;

// ---- intended-cause negative controls (all on the SAME normal path) --------
const oracleLines = oracleText.split("\n").filter((l) => l.trim() !== "");
const runtimeLines = runtimeText.split("\n").filter((l) => l.trim() !== "");
const oracleRowLines = oracleLines.filter((l) => l.includes("|"));
const firstOracleRow = oracleRowLines[0] as string;
const firstRuntime = runtimeLines[0] as string;

function expectRefusal(
	name: string,
	intendedCause: string,
	oracleCase: string,
	runtimeCase: string,
	expectedCauseOverride?: string,
): {
	name: string;
	intendedCause: string;
	observedCause: string;
	rejected: boolean;
} {
	const want = expectedCauseOverride ?? intendedCause;
	try {
		const r = run(oracleCase, runtimeCase, manifest, ablate);
		if (r.failures.length === 0) {
			return {
				name,
				intendedCause,
				observedCause: "ACCEPTED",
				rejected: false,
			};
		}
		return {
			name,
			intendedCause,
			observedCause: "value_mismatch",
			rejected: want === "value_mismatch",
		};
	} catch (e) {
		if (e instanceof Refusal) {
			return {
				name,
				intendedCause,
				observedCause: e.cause,
				rejected: e.cause === want,
			};
		}
		throw e;
	}
}

const controls = [
	expectRefusal(
		"missing_key",
		"missing_key",
		oracleRowLines.slice(1).join("\n"),
		runtimeText,
	),
	expectRefusal(
		"extra_key",
		"extra_key",
		oracleText,
		`${runtimeText.trim()}\n{"key":"ZZ","fields":{}}\n`,
	),
	expectRefusal(
		"duplicate_row",
		"duplicate_key",
		`${oracleText.trim()}\n${firstOracleRow}\n`,
		runtimeText,
	),
	expectRefusal(
		"duplicate_json_property",
		"duplicate_json_property",
		oracleText,
		runtimeText.replace(
			firstRuntime,
			`${firstRuntime.slice(0, -1)},"key":"${JSON.parse(firstRuntime).key}"}`,
		),
	),
	expectRefusal(
		"absent_versus_explicit_false",
		"missing_field",
		oracleText,
		runtimeText.replace(
			firstRuntime,
			firstRuntime.replace(/"v1":"[^"]*"/, '"v1_absent":"false"'),
		),
	),
	expectRefusal(
		"wrong_boolean_integer_type",
		"wrong_field_type",
		oracleText,
		runtimeText.replace(
			firstRuntime,
			firstRuntime.replace(/"dispatch":"[^"]*"/, '"dispatch":true'),
		),
	),
	expectRefusal(
		"changed_exact_argv_same_display",
		"value_mismatch",
		oracleText,
		runtimeText.replace(
			"ask/host_mode_all_argv_projection_indeterminate",
			"allow/host_mode_all",
		),
		"value_mismatch",
	),
	expectRefusal(
		"q1_q2_promotion_drift",
		"value_mismatch",
		oracleText.replace("|Rcausal=1", "|Rcausal=0"),
		runtimeText,
		"value_mismatch",
	),
	expectRefusal(
		"changed_start_causal_field",
		"value_mismatch",
		oracleText,
		runtimeText.replace('"prepareFail":"refuse"', '"prepareFail":"dispatch"'),
		"value_mismatch",
	),
	expectRefusal(
		"swapped_receiving_occurrence",
		"value_mismatch",
		oracleText,
		runtimeText.replace('"duplicate":"refuse"', '"duplicate":"dispatch"'),
		"value_mismatch",
	),
];

const rejectedCorrectly = controls.filter((c) => c.rejected).length;
const receipt = {
	manifest: MANIFEST,
	oracle: ORACLE,
	runtime: RUNTIME,
	ablateFieldCompare: ablate,
	normal: {
		admittedKeys: manifest.length,
		admittedFields: admittedResult.admitted,
		matchedFields: admittedResult.matched,
		failures: admittedResult.failures,
		pass: normalPass,
	},
	controls,
	controlsTotal: controls.length,
	controlsRejectedByIntendedCause: rejectedCorrectly,
};
if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
console.log(
	JSON.stringify({
		normalPass,
		admittedFields: admittedResult.admitted,
		matchedFields: admittedResult.matched,
		controlsTotal: controls.length,
		rejectedCorrectly,
		ablate,
	}),
);
process.exit(normalPass && rejectedCorrectly === controls.length ? 0 : 1);
