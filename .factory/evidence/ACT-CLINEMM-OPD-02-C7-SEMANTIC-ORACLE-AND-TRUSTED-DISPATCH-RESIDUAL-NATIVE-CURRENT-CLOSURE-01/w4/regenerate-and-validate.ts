import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { createHash } from "node:crypto"
import { OPD_C7_SUBJECT_PATHS } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd02c7.source-admission.ts"
import { validateOpdC7SourceManifest } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd02c7.source-admission.ts"
import { validateOpdSourceManifest } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd01c5.source-admission.ts"
const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex")
const prev = JSON.parse(readFileSync(`${ROOT}/tools/formal-verification/verification/opd02c7.correspondence.manifest.json`, "utf8"))
const map = OPD_C7_SUBJECT_PATHS as Record<string, string>
const subjects: Record<string, string> = {}
for (const k of Object.keys(map).sort()) {
	const p = `${ROOT}/${map[k]}`
	if (!existsSync(p)) throw new Error(`missing ${p}`)
	subjects[k] = sha(p)
}
prev.subjects = subjects
writeFileSync(`${ROOT}/tools/formal-verification/verification/opd02c7.correspondence.manifest.json`, JSON.stringify(prev, null, 2) + "\n", "utf8")
const text = readFileSync(`${ROOT}/tools/formal-verification/verification/opd02c7.correspondence.manifest.json`, "utf8")
const c7 = validateOpdC7SourceManifest(text, ROOT)
console.log(`SUCCESSOR_C7_MAP ok=${c7.ok} checked=${c7.checked} mismatches=${c7.mismatched.length} missing=${c7.missing.length} extra=${c7.extra.length} duplicate=${c7.duplicateKeys.length} malformed=${c7.malformedHashes.length}`)
const frozen = validateOpdSourceManifest(text, ROOT)
console.log(`SUCCESSOR_UNDER_FROZEN_MAP ok=${frozen.ok} extra=${frozen.extra.length}`)
const incumbentText = readFileSync(`${ROOT}/tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json`, "utf8")
const inc = validateOpdSourceManifest(incumbentText, ROOT)
console.log(`FROZEN_C5C5_UNCHANGED ok=${inc.ok} checked=${inc.checked} mismatches=${inc.mismatched.length}`)
