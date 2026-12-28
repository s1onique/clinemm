/**
 * ACT-CLINEMM-ACE-02-C5 W2a — ROSTER RECONCILIATION (machine-checkable).
 *
 * Reads the ACTUAL frozen C4 artifacts (manifest, both runtime captures, the
 * compiled oracle rows) and derives every set difference, declared-vs-observed
 * type-class agreement and a per-entry C5 disposition. Nothing is hardcoded:
 * every count below is computed from the files named in `sources`.
 *
 * Usage: bun ace02c5.roster-reconciliation.ts [outJson]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const C4 = ".factory/evidence/ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01";
const MANIFEST = "tools/formal-verification/verification/ace02c4.manifest.json";
const CORE = `${C4}/w1/core-panel-capture.jsonl`;
const RECV = `${C4}/w1/receiving-panel-capture.jsonl`;
const ORACLE = `${C4}/w3/ace02c4-oracle.jsonl`;
const W2 =
	".factory/evidence/ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01/w2";
const OUT_SUMMARY = process.argv[2] ?? `${W2}/reconciliation-summary.json`;
const OUT_TSV = process.argv[3] ?? `${W2}/reconciliation.tsv`;

const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

interface ManifestRow {
	key: string;
	family?: string;
	fields?: Record<string, string>;
}

const manifest = JSON.parse(readFileSync(MANIFEST, "utf8")) as {
	rows?: ManifestRow[];
	runtimeReceivingRows?: { rows?: ManifestRow[] };
};
const declaredRows: ManifestRow[] = [
	...(manifest.rows ?? []),
	...(manifest.runtimeReceivingRows?.rows ?? []),
];

function jsonl(path: string): Array<Record<string, unknown>> {
	return readFileSync(path, "utf8")
		.split("\n")
		.filter((l) => l.trim() !== "")
		.map((l) => JSON.parse(l) as Record<string, unknown>);
}

interface Observed {
	family: string;
	value: unknown;
}

const observed = new Map<string, Observed>();
const observedKeys = new Set<string>();
for (const path of [CORE, RECV]) {
	for (const row of jsonl(path)) {
		const key = String(row.key);
		const family = String(row.family ?? "");
		observedKeys.add(key);
		const fields = (row.fields ?? {}) as Record<string, unknown>;
		for (const [name, value] of Object.entries(fields)) {
			observed.set(`${key}\u0000${name}`, { family, value });
		}
	}
}

const oraclePairs = new Set<string>();
for (const row of jsonl(ORACLE)) oraclePairs.add(`${String(row.key)}\u0000${String(row.field)}`);

function typeClass(value: unknown): string {
	if (value === null) return "null";
	if (Array.isArray(value)) {
		const inner = new Set(value.map((v) => typeClass(v)));
		if (inner.size === 1) return `${[...inner][0]}[]`;
		return inner.size === 0 ? "empty[]" : "mixed[]";
	}
	if (typeof value === "boolean") return "bool";
	if (typeof value === "number") return Number.isInteger(value) ? "int" : "float";
	if (typeof value === "string") return "string";
	return typeof value;
}

interface DeclaredEntry {
	panelKey: string;
	panelField: string;
	family: string;
	declaredType: string;
	runtimePresent: boolean;
	runtimeTypeClass: string | null;
	typeAgrees: boolean | null;
	oraclePresent: boolean;
	disposition: string;
}

const declared: DeclaredEntry[] = [];
const declaredIds = new Set<string>();
for (const row of declaredRows) {
	for (const [field, declaredType] of Object.entries(row.fields ?? {})) {
		const id = `${row.key}\u0000${field}`;
		declaredIds.add(id);
		const obs = observed.get(id);
		const runtimeTypeClass = obs === undefined ? null : typeClass(obs.value);
		declared.push({
			panelKey: row.key,
			panelField: field,
			family: row.family ?? "",
			declaredType,
			runtimePresent: obs !== undefined,
			runtimeTypeClass,
			typeAgrees: runtimeTypeClass === null ? null : runtimeTypeClass === declaredType,
			oraclePresent: oraclePairs.has(id),
			disposition: oraclePairs.has(id)
				? obs !== undefined
					? "compared_in_C4" 
					: "declared_missing_in_runtime"
				: "oracle_absent_residual",
		});
	}
}

const runtimeOnly: Array<Record<string, unknown>> = [];
for (const [id, obs] of observed) {
	if (declaredIds.has(id)) continue;
	const [panelKey, panelField] = id.split("\u0000");
	runtimeOnly.push({
		panelKey,
		panelField,
		family: obs.family,
		runtimeTypeClass: typeClass(obs.value),
		oraclePresent: oraclePairs.has(id),
		disposition: "undeclared_in_C4_manifest",
	});
}

const oracleOnly: Array<Record<string, unknown>> = [];
for (const id of oraclePairs) {
	if (declaredIds.has(id)) continue;
	const [panelKey, panelField] = id.split("\u0000");
	oracleOnly.push({
		panelKey,
		panelField,
		disposition: "oracle_pair_undeclared_in_C4_manifest",
	});
}

// ---- classify every declared-vs-observed type disagreement -----------------
// The C4 manifest uses JSON-ish type names (`boolean`, `number`) while the
// observed value classes are `bool` / `int`; an EMPTY array carries no element
// type, so a declared `T[]` cannot be checked against an observed `empty[]`.
const ALIASES: Record<string, string> = { boolean: "bool", number: "int" };
function classifyAgreement(declaredType: string, observedClass: string | null): string {
	if (observedClass === null) return "not_observed";
	if (observedClass === declaredType) return "agree";
	if (observedClass === "empty[]" && declaredType.endsWith("[]")) return "empty_vector_element_type_unobservable";
	if (ALIASES[declaredType] === observedClass) return "vocabulary_alias_only";
	if (ALIASES[observedClass] === declaredType) return "vocabulary_alias_only";
	return "genuine_shape_mismatch";
}
const agreementClasses: Record<string, number> = {};
for (const entry of declared) {
	const cls = classifyAgreement(entry.declaredType, entry.runtimeTypeClass);
	(entry as unknown as Record<string, unknown>).agreementClass = cls;
	agreementClasses[cls] = (agreementClasses[cls] ?? 0) + 1;
}

const c5RequiredIds = new Set<string>([...declaredIds, ...observed.keys(), ...oraclePairs]);

const counts = {
	declaredKeys: declaredRows.length,
	declaredFields: declared.length,
	runtimeKeys: observedKeys.size,
	runtimeFields: observed.size,
	oraclePairs: oraclePairs.size,
	comparedInC4: declared.filter((e) => e.disposition === "compared_in_C4").length,
	oracleAbsentResidual: declared.filter((e) => e.disposition === "oracle_absent_residual").length,
	declaredMissingInRuntime: declared.filter((e) => e.disposition === "declared_missing_in_runtime").length,
	undeclaredRuntimeFields: runtimeOnly.length,
	undeclaredOraclePairs: oracleOnly.length,
	typeClassDisagreements: declared.filter((e) => e.typeAgrees === false).length,
	c5RequiredEntryCount: c5RequiredIds.size,
};

const summary = {
	act: "ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01",
	kind: "roster-reconciliation-summary/1",
	rosterTable: "reconciliation.tsv (section<TAB>panelKey<TAB>panelField<TAB>family<TAB>declaredType<TAB>runtimePresent<TAB>runtimeTypeClass<TAB>agreementClass<TAB>oraclePresent<TAB>disposition)",
	sources: [MANIFEST, CORE, RECV, ORACLE].map((path) => ({ path, sha256: sha(path) })),
	counts,
	agreementClasses,
};
writeFileSync(OUT_SUMMARY, `${JSON.stringify(summary, null, 2)}\n`);

const header = [
	"section",
	"panelKey",
	"panelField",
	"family",
	"declaredType",
	"runtimePresent",
	"runtimeTypeClass",
	"agreementClass",
	"oraclePresent",
	"disposition",
];
const lines: string[] = [header.join("\t")];
for (const e of declared) {
	lines.push(
		[
			"declared",
			e.panelKey,
			e.panelField,
			e.family,
			e.declaredType,
			String(e.runtimePresent),
			e.runtimeTypeClass ?? "-",
			String((e as unknown as Record<string, unknown>).agreementClass ?? "-"),
			String(e.oraclePresent),
			e.disposition,
		].join("\t"),
	);
}
for (const e of runtimeOnly) {
	lines.push(
		[
			"runtimeOnly",
			String(e.panelKey),
			String(e.panelField),
			String(e.family),
			"-",
			"true",
			String(e.runtimeTypeClass),
			"-",
			String(e.oraclePresent),
			String(e.disposition),
		].join("\t"),
	);
}
for (const e of oracleOnly) {
	lines.push(
		[
			"oracleOnly",
			String(e.panelKey),
			String(e.panelField),
			"-",
			"-",
			"false",
			"-",
			"-",
			"true",
			String(e.disposition),
		].join("\t"),
	);
}
writeFileSync(OUT_TSV, `${lines.join("\n")}\n`);
console.log(JSON.stringify(counts, null, 1));
console.log(JSON.stringify(agreementClasses, null, 1));
