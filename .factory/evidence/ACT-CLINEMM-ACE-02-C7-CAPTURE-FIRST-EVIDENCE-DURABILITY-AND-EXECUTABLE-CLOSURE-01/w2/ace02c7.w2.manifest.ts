/** ACE-02-C7 W2a — freeze the versioned C7 qualifying manifest. */
const W2 =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/.factory/evidence/ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01/w2";
const W1 =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/.factory/evidence/ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01/w1";
const REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth";
const C6 = ".factory/evidence/ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";

const c6 = await Bun.file(`${REPO}/${C6}/w2/ace02c6.manifest.json`).json();
const disp = await Bun.file(`${W2}/reconciliation-disposition.json`).json();
const sheet = await Bun.file(`${W1}/field-provenance.json`).json();

// Pairs that C7 explicitly supersedes are NOT reintroduced as qualifying rows.
const superseded = new Set<string>(
	disp.dispositions
		.filter((d: { disposition: string }) => d.disposition === "EXPLICITLY_SUPERSEDED")
		.map((d: { panelKey: string; panelField: string }) => `${d.panelKey}.${d.panelField}`),
);

// 1) Preserved C6 projections (DIRECT_MEASURED + EQUIVALENT_MEASURED).
const preservedRows: Array<{ key: string; family: string; fields: Record<string, string> }> = [];
for (const r of c6.rows) {
	const kept: Record<string, string> = {};
	for (const [f, t] of Object.entries(r.fields)) {
		if (!superseded.has(`${r.key}.${f}`)) kept[f] = t as string;
	}
	if (Object.keys(kept).length > 0) preservedRows.push({ key: r.key, family: r.family, fields: kept });
}

// 2) New C7 observables for the four families (typed from the frozen sheet).
const c7Rows = [
	{ key: "N01_malformed", family: "N01", fields: sheet.families.Q1_N01.fields },
	{ key: "N06_foreign_binding", family: "N06/Q3", fields: sheet.families.Q2_N06.fields },
	{ key: "F02_neutral_legacy", family: "F02", fields: sheet.families.Q3_F02.fields },
	{ key: "F03_negative_arms", family: "F03", fields: sheet.families.Q4_F03.fields },
];

// Unique ownership partition: a (key, field) pair belongs to exactly one row.
const owner = new Map<string, string>();
const rows = [...preservedRows, ...c7Rows];
for (const r of rows) {
	for (const f of Object.keys(r.fields)) {
		const id = `${r.key}.${f}`;
		if (owner.has(id)) throw new Error(`ownership collision: ${id} in ${owner.get(id)} and ${r.key}`);
		owner.set(id, r.key);
	}
}

const declaredEntryCount = owner.size;
const declaredKeyCount = rows.length;

const manifest = {
	act: "ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01",
	schemaVersion: "ace02c7.manifest/1",
	mode: "qualifying",
	qualification:
		"frozen C7 qualifying contract: preserved C6 declared projections plus the four capture-first C7 observation families",
	derivedFrom: {
		c6Manifest: {
			path: `${C6}/w2/ace02c6.manifest.json`,
			sha256: "4a5b72b4488c096e5efd01024c7df558efeec29dd16fe0c49a558f90982dc15f",
		},
		disposition: { path: "w2/reconciliation-disposition.json" },
		provenanceSheet: { path: "w1/field-provenance.json" },
	},
	declaredEntryCount,
	declaredKeyCount,
	ownershipPartition: "unique: every (key,field) declared by exactly one row",
	excludedSupersededPairs: [...superseded].sort(),
	rows,
};
await Bun.write(`${W2}/ace02c7.manifest.json`, JSON.stringify(manifest, null, 2));
console.log(
	JSON.stringify({
		declaredKeyCount,
		declaredEntryCount,
		preservedKeys: preservedRows.length,
		c7NewEntries: c7Rows.reduce((a, r) => a + Object.keys(r.fields).length, 0),
		supersededExcluded: superseded.size,
	}),
);
