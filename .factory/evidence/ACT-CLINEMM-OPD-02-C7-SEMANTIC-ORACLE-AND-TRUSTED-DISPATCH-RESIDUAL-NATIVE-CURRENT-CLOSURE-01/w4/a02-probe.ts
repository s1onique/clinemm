import { readFileSync } from "node:fs"
import { OPD_SUBJECT_PATHS, validateOpdSourceManifest } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd01c5.source-admission.ts"
const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
const manifest = readFileSync(`${ROOT}/tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json`, "utf8")
const v = validateOpdSourceManifest(manifest, ROOT)
console.log("A02_OK=" + v.ok)
console.log("A02_CHECKED=" + v.checked)
console.log("A02_MISSING=" + v.missing.length + " " + v.missing.join(","))
console.log("A02_EXTRA=" + v.extra.length + " " + v.extra.join(","))
console.log("A02_DUPLICATE=" + v.duplicateKeys.length)
console.log("A02_MALFORMED=" + v.malformedHashes.length)
console.log("A02_MISSINGFILES=" + v.missingFiles.length + " " + v.missingFiles.join(","))
console.log("A02_MISMATCHES=" + v.mismatched.length)
for (const k of v.mismatched) console.log("MISMATCH| " + k + " | " + (OPD_SUBJECT_PATHS as Record<string,string>)[k])
for (const r of v.reasons) console.log("REASON| " + r)
