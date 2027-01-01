import { readFileSync, existsSync } from "node:fs"
import { createHash } from "node:crypto"
import { OPD_SUBJECT_PATHS } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd01c5.source-admission.ts"
const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex")
const frozenText = readFileSync(`${ROOT}/tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json`, "utf8")
const frozen = JSON.parse(frozenText) as { subjects: Record<string, string> }
const keys = Object.keys(OPD_SUBJECT_PATHS).sort()
const subjects: Record<string, string> = {}
const changed: string[] = []
for (const k of keys) {
	const p = `${ROOT}/${(OPD_SUBJECT_PATHS as Record<string, string>)[k]}`
	if (!existsSync(p)) throw new Error(`missing ${p}`)
	const h = sha(p)
	subjects[k] = h
	if (frozen.subjects[k] !== h) changed.push(`${k}: ${frozen.subjects[k]} -> ${h}`)
}
const c7files: Record<string, string> = {}
for (const f of ["opd02c7.trusted-invocation.ts", "opd02c7.semantic-oracle.ts", "opd02c7.conserved-roster.ts", "ctx01c7.identified-delivery.dfy", "ctx01c7.residual-facts.dfy", "ctx01c7.residual-binding.ts"]) {
	c7files[f] = sha(`${ROOT}/tools/formal-verification/verification/${f}`)
}
const out = {
	_act: "ACT-CLINEMM-OPD-02-C7-SEMANTIC-ORACLE-AND-TRUSTED-DISPATCH-RESIDUAL-NATIVE-CURRENT-CLOSURE-01",
	_note: "VERSIONED C7 SUCCESSOR of opd01c5c5.correspondence.manifest.json (the frozen C5-C5 manifest is preserved byte-exact). Every one of the 56 authority-map subjects is recomputed from the CURRENT committed bytes; the nine subjects that drifted from the frozen C5-C5 expectation are the integrated OPD-02/OPD-03 production deltas adjudicated in w4/a02-mismatch-map.md. This is a source-bound successor manifest only; it does not by itself register a native target.",
	subjects,
	_c7Successor: {
		successorOf: "tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json",
		frozenManifestSha256: sha(`${ROOT}/tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json`),
		changedSubjectCount: changed.length,
		changedSubjects: changed,
		sharedDispatcher: "tools/formal-verification/verification/opd02c7.trusted-invocation.ts",
		c7Artifacts: c7files,
	},
}
const dest = `${ROOT}/tools/formal-verification/verification/opd02c7.correspondence.manifest.json`
import { writeFileSync } from "node:fs"
writeFileSync(dest, JSON.stringify(out, null, 2) + "\n", "utf8")
console.log("written", dest)
console.log("subjects", keys.length, "changed", changed.length)
for (const c of changed) console.log("CHANGED|", c)
