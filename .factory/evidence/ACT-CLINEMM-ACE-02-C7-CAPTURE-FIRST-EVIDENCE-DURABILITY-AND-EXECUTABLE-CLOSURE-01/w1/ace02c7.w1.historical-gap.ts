/**
 * ACE-02-C7 W1 historical-gap discriminator (replayable).
 *
 * Demonstrates, from the FROZEN C6 manifest and the REAL C6 runtime rows, that
 * the four families do not carry the observations the predeclared C7 sheet
 * requires. Nothing here is inferred from expected answers: the script only
 * compares declared/observed field sets and reports the measured C6 values.
 */
const W1 =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/.factory/evidence/ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01/w1";
const C6 = ".factory/evidence/ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";

const sheet = await Bun.file(`${W1}/field-provenance.json`).json();
const manifest = await Bun.file(`${C6}/w2/ace02c6.manifest.json`).json();

const PAIR: Record<string, string> = {
	Q1_N01: "N01_malformed",
	Q2_N06: "N06_foreign_binding",
	Q3_F02: "F02_neutral_legacy",
	Q4_F03: "F03_negative_arms",
};

async function rowsOf(file: string): Promise<Record<string, { family: string; fields: Record<string, unknown> }>> {
	const text = await Bun.file(`${C6}/w2/${file}`).text();
	const out: Record<string, { family: string; fields: Record<string, unknown> }> = {};
	for (const line of text.split("\n").filter(Boolean)) {
		const j = JSON.parse(line) as { key: string; family: string; fields: Record<string, unknown> };
		out[j.key] = { family: j.family, fields: j.fields };
	}
	return out;
}

const runtimeCore = await rowsOf("runtime-core.fresh.jsonl");
const runtimeReceiving = await rowsOf("runtime-receiving.fresh.jsonl");

const families: Record<string, unknown> = {};
for (const [fam, key] of Object.entries(PAIR)) {
	const declared = manifest.rows.find((r: { key: string }) => r.key === key);
	const declaredFields = declared ? Object.keys(declared.fields) : [];
	const required = Object.keys((sheet.families[fam] as { fields: Record<string, unknown> }).fields);
	const core = runtimeCore[key];
	const recv = runtimeReceiving[key];
	const observedFields = [...Object.keys(core?.fields ?? {}), ...Object.keys(recv?.fields ?? {})];

	families[fam] = {
		c6Key: key,
		c6FamilyTag: declared?.family ?? null,
		c6DeclaredFieldCount: declaredFields.length,
		c6DeclaredFields: declaredFields,
		c6ObservedRuntimeRowPresent: {
			runtimeCore: core !== undefined,
			runtimeReceiving: recv !== undefined,
		},
		c6ObservedFields: observedFields,
		c6ObservedValues: { runtimeCore: core?.fields ?? null, runtimeReceiving: recv?.fields ?? null },
		c7RequiredFieldCount: required.length,
		c7RequiredFieldsAbsentFromC6Declaration: required.filter((f) => !declaredFields.includes(f)),
		c7RequiredFieldsAbsentFromC6ObservedRows: required.filter((f) => !observedFields.includes(f)),
		coverageOfC6DeclarationByC7Requirement: declaredFields.filter((f) => required.includes(f)),
	};
}

const out = {
	act: "ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01",
	stage: "W1",
	kind: "historical-gap discriminator (measured)",
	inputs: {
		provenanceSheet: "w1/field-provenance.json",
		c6Manifest: `${C6}/w2/ace02c6.manifest.json`,
		c6RuntimeRows: [`${C6}/w2/runtime-core.fresh.jsonl`, `${C6}/w2/runtime-receiving.fresh.jsonl`],
		c6DeclaredKeyCount: manifest.declaredKeyCount,
		c6DeclaredEntryCount: manifest.declaredEntryCount,
	},
	families,
	finding:
		"Each of the four families lacks the C7-required observations: N01 has no registration-boundary/refusal-class/counter fields at all, N06 has no binding-kind/refusal-boundary/additional-start fields and its single C6 row is a historical approved-ASK, F02 has no arm discriminator or per-arm facts, F03 has no pair discriminator or refusal-class separation.",
};

await Bun.write(`${W1}/historical-gap.json`, JSON.stringify(out, null, 2));
console.log(
	JSON.stringify(
		Object.fromEntries(
			Object.entries(families).map(([k, v]) => {
				const f = v as { c6DeclaredFieldCount: number; c7RequiredFieldCount: number; c7RequiredFieldsAbsentFromC6Declaration: string[] };
				return [k, { declared: f.c6DeclaredFieldCount, required: f.c7RequiredFieldCount, absent: f.c7RequiredFieldsAbsentFromC6Declaration.length }];
			}),
		),
	),
);
