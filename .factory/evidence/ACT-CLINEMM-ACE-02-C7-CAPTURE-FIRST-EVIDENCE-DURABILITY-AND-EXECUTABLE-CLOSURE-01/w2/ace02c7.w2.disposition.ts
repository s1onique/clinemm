/** ACE-02-C7 W2a — total 119-pair historical reconciliation disposition. */
const W2 =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/.factory/evidence/ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01/w2";
const REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth";
const C5 = ".factory/evidence/ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01";
const C6 = ".factory/evidence/ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";

const tsv = (await Bun.file(`${REPO}/${C5}/w2/reconciliation.tsv`).text()).split("\n").filter(Boolean);
const head = tsv[0].split("\t");
const rows = tsv.slice(1).map((l) => {
	const c = l.split("\t");
	const o: Record<string, string> = {};
	head.forEach((k, i) => (o[k] = c[i]));
	return o;
});

const c6 = await Bun.file(`${REPO}/${C6}/w2/ace02c6.manifest.json`).json();
const c6Pairs = new Set<string>();
for (const r of c6.rows) for (const f of Object.keys(r.fields)) c6Pairs.add(`${r.key}.${f}`);

const a = await Bun.file(`${W2}/explicit-dispositions.a.json`).json();
const b = await Bun.file(`${W2}/explicit-dispositions.b.json`).json();
const EXPLICIT: Record<string, [string, string, string]> = { ...a, ...b };

const out = rows.map((r) => {
	const pair = `${r.panelKey}.${r.panelField}`;
	const ex = EXPLICIT[pair];
	const inC6 = c6Pairs.has(pair);
	const base = {
		section: r.section,
		panelKey: r.panelKey,
		panelField: r.panelField,
		family: r.family,
		historicalDisposition: r.disposition,
		c6Declared: inC6,
	};
	if (ex) {
		return { ...base, disposition: ex[0], successor: ex[1], reason: ex[2] };
	}
	return {
		...base,
		disposition: inC6 ? "DIRECT_MEASURED" : "REQUIRED_MISSING",
		successor: inC6 ? "preserved unchanged C6 declared projection" : "<none>",
		reason: inC6
			? "C6 declared and measured projection is preserved unchanged by C7."
			: "Not declared in C6 and not explicitly dispositioned.",
	};
});

const counts: Record<string, number> = {};
for (const o of out) counts[o.disposition] = (counts[o.disposition] || 0) + 1;

const doc = {
	act: "ACT-CLINEMM-ACE-02-C7-CAPTURE-FIRST-EVIDENCE-DURABILITY-AND-EXECUTABLE-CLOSURE-01",
	stage: "W2a",
	kind: "total 119-pair historical reconciliation disposition",
	sources: {
		reconciliation:
			"C5/w2/reconciliation.tsv (119 pairs; sha256 b5646dc966ad148a0b386f71bbbed7709e1bd593a507bd1defc9437de60e218e)",
		c6Manifest: "C6/w2/ace02c6.manifest.json (113 declared entries / 24 keys)",
		c7Sheet: "w1/field-provenance.json",
		explicitDispositionSets: [
			"w2/explicit-dispositions.a.json",
			"w2/explicit-dispositions.b.json",
		],
	},
	oracleOnlyPairs: out.filter((o) => o.section === "oracleOnly").map((o) => `${o.panelKey}.${o.panelField}`),
	counts: { total: out.length, ...counts },
	dispositions: out,
};
await Bun.write(`${W2}/reconciliation-disposition.json`, JSON.stringify(doc, null, 2));
console.log(JSON.stringify({ total: out.length, counts, oracleOnly: doc.oracleOnlyPairs }));
