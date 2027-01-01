import { readFileSync } from "node:fs"
import { validateOpdSourceManifest } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd01c5.source-admission.ts"
const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
for (const [label, rel] of [["FROZEN_C5C5", "tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json"], ["SUCCESSOR_C7", "tools/formal-verification/verification/opd02c7.correspondence.manifest.json"]] as const) {
	const text = readFileSync(`${ROOT}/${rel}`, "utf8")
	const v = validateOpdSourceManifest(text, ROOT)
	console.log(`${label} ok=${v.ok} checked=${v.checked} mismatches=${v.mismatched.length} missing=${v.missing.length} extra=${v.extra.length} duplicate=${v.duplicateKeys.length} malformed=${v.malformedHashes.length} missingFiles=${v.missingFiles.length}`)
}
