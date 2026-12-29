/**
 * ACT-CLINEMM-ACE-02-C6 W2a — derive the concrete typed C6 manifest from the
 * C5 reconciliation, so the comparison DENOMINATOR comes from the declared
 * schema rather than from an observed intersection or an arbitrary target.
 *
 * Input  : the retained C5 reconciliation TSV (the 119-entry accounting).
 * Output : the frozen `ace02c6.manifest.json` (`mode: "qualifying"`) plus a
 *          clearly-labelled selfqual-mode DIAGNOSTIC copy used only to measure
 *          the current gap without claiming qualification.
 *
 * Schema rules (derived, never hand-picked):
 *   - `declared`    rows contribute their declared type, canonically mapped into
 *                   the comparator vocabulary (boolean -> bool, number -> int).
 *   - `runtimeOnly` rows are the previously-required observations that the C4
 *                   manifest omitted; they are DECLARED here, typed from the
 *                   measured runtime type class.
 *   - `oracleOnly`  rows are ORACLE extras that no previously-required
 *                   observation asked for; they are NOT declared (declaring
 *                   them would invent a requirement the C6 oracle does not emit).
 *
 * Usage: bun ace02c6.manifest-from-reconciliation.ts
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const C5_REC =
	".factory/evidence/ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01/w2/reconciliation.tsv";
const OUT_DIR =
	".factory/evidence/ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01/w2";
const OUT_QUALIFYING = `${OUT_DIR}/ace02c6.manifest.json`;
const OUT_DIAGNOSTIC = `${OUT_DIR}/ace02c6.manifest.selfqual-diagnostic.json`;
const OUT_SUMMARY = `${OUT_DIR}/manifest-derivation.json`;

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

/** canonical comparator vocabulary: string | bool | int | null (+ vectors) */
function canonicalType(
	text: string,
	errors: string[],
	where: string,
): string | null {
	if (text.endsWith("[]")) {
		const inner = canonicalType(text.slice(0, -2), errors, where);
		return inner === null ? null : `${inner}[]`;
	}
	if (text === "string") return "string";
	if (text === "boolean" || text === "bool") return "bool";
	if (text === "number" || text === "int") return "int";
	if (text === "null" || text === "object") return "null";
	errors.push(`${where}: unmappable declared type "${text}"`);
	return null;
}

const errors: string[] = [];
const lines = readFileSync(C5_REC, "utf8").split("\n");
const header = (lines[0] ?? "").split("\t");
const col = (name: string): number => header.indexOf(name);
const iSection = col("section");
const iKey = col("panelKey");
const iField = col("panelField");
const iFamily = col("family");
const iDeclared = col("declaredType");
const iRuntimeClass = col("runtimeTypeClass");
if (
	[iSection, iKey, iField, iFamily, iDeclared, iRuntimeClass].some((i) => i < 0)
) {
	throw new Error("reconciliation TSV header shape is not the expected one");
}

interface Row {
	key: string;
	family: string;
	fields: Record<string, string>;
}
const rows = new Map<string, Row>();
const aliasMap: Record<string, string> = {};
let declaredCount = 0;
let runtimeOnlyCount = 0;
let oracleOnlyIgnored = 0;

for (const line of lines.slice(1)) {
	if (line.trim() === "") continue;
	const c = line.split("\t");
	const section = c[iSection] ?? "";
	const key = c[iKey] ?? "";
	const field = c[iField] ?? "";
	const family = c[iFamily] ?? "";
	if (section === "oracleOnly") {
		oracleOnlyIgnored += 1;
		continue;
	}
	let typeText = "";
	if (section === "declared") {
		typeText = c[iDeclared] ?? "";
		declaredCount += 1;
	} else if (section === "runtimeOnly") {
		typeText = c[iRuntimeClass] ?? "";
		runtimeOnlyCount += 1;
	} else {
		errors.push(`unknown section "${section}" for ${key}.${field}`);
		continue;
	}
	const canonical = canonicalType(typeText, errors, `${key}.${field}`);
	if (canonical === null) continue;
	aliasMap[typeText] = canonical;
	const rowKey = `${key}\u0000${family}`;
	const existing = rows.get(rowKey);
	if (existing === undefined) {
		rows.set(rowKey, { key, family, fields: { [field]: canonical } });
	} else {
		if (existing.fields[field] !== undefined) {
			errors.push(`duplicate declared entry ${key}.${field}`);
		}
		existing.fields[field] = canonical;
	}
}

const rowList = [...rows.values()].sort((a, b) =>
	`${a.key}|${a.family}`.localeCompare(`${b.key}|${b.family}`),
);
const entryCount = rowList.reduce(
	(n, r) => n + Object.keys(r.fields).length,
	0,
);

function buildManifest(mode: string, qualification: string) {
	return {
		act: "ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01",
		schemaVersion: "ace02c6.manifest/1",
		mode,
		qualification,
		derivedFrom: { path: C5_REC, sha256: sha(readFileSync(C5_REC)) },
		declaredEntryCount: entryCount,
		declaredKeyCount: rowList.length,
		rows: rowList,
	};
}

mkdirSync(dirname(OUT_QUALIFYING), { recursive: true });
writeFileSync(
	OUT_QUALIFYING,
	`${JSON.stringify(
		buildManifest(
			"qualifying",
			"frozen C6 comparison contract derived from the declared schema of the C5 reconciliation",
		),
		null,
		2,
	)}\n`,
);
writeFileSync(
	OUT_DIAGNOSTIC,
	`${JSON.stringify(
		buildManifest(
			"selfqual",
			"DIAGNOSTIC ONLY — same declared schema in selfqual mode, used to measure the current gap; NOT qualifying evidence",
		),
		null,
		2,
	)}\n`,
);

const summary = {
	act: "ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01",
	kind: "ace02c6.manifest-derivation/1",
	source: { path: C5_REC, sha256: sha(readFileSync(C5_REC)) },
	counts: {
		declaredFields: declaredCount,
		runtimeOnlyFieldsDeclared: runtimeOnlyCount,
		oracleOnlyIgnored,
		declaredEntryCount: entryCount,
		declaredKeyCount: rowList.length,
	},
	typeAliasMap: aliasMap,
	errors,
	frozenManifest: {
		path: OUT_QUALIFYING,
		sha256: sha(readFileSync(OUT_QUALIFYING)),
	},
	diagnosticSelfqualManifest: {
		path: OUT_DIAGNOSTIC,
		sha256: sha(readFileSync(OUT_DIAGNOSTIC)),
	},
};
writeFileSync(OUT_SUMMARY, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary.counts));
if (errors.length > 0) process.exitCode = 1;
