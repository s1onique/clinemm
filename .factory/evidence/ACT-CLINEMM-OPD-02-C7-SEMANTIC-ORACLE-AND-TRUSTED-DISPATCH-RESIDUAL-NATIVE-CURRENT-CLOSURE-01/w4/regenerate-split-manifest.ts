// ACT-CLINEMM-OPD-02-C7 W4 — SPLIT SUCCESSOR MANIFEST GENERATOR + VALIDATION.
//
// Observed by the real native gate: the FROZEN correspondence driver
// (`opd01c5.formal-verify.ts`) validates `subjects` with the INCUMBENT authority
// map and rejects any key outside it ("extra subject keys not in the authority
// map: c7:..."). The successor manifest is therefore SPLIT on purpose:
//
//   * `subjects`              — the exact 56 INCUMBENT authority keys, digests
//                               recomputed from the CURRENT committed bytes, so the
//                               frozen driver can admit the manifest.
//   * `_c7Successor.subjects` — the 7 C7 qualification artifact bindings, which the
//                               successor admission enforces IN ADDITION.
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { createHash } from "node:crypto"
import {
	OPD_C7_ARTIFACT_PATHS,
	OPD_C7_SUBJECT_PATHS,
	validateOpdC7SourceManifest,
} from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd02c7.source-admission.ts"
import { validateOpdSourceManifest } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/opd01c5.source-admission.ts"

const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
const MANIFEST = `${ROOT}/tools/formal-verification/verification/opd02c7.correspondence.manifest.json`
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex")

const prev = JSON.parse(readFileSync(MANIFEST, "utf8")) as Record<string, unknown>

const subjects: Record<string, string> = {}
for (const k of Object.keys(OPD_C7_SUBJECT_PATHS).sort()) {
	const p = `${ROOT}/${OPD_C7_SUBJECT_PATHS[k] as string}`
	if (!existsSync(p)) throw new Error(`missing ${p}`)
	subjects[k] = sha(p)
}
prev.subjects = subjects

const artifacts: Record<string, string> = {}
for (const k of Object.keys(OPD_C7_ARTIFACT_PATHS).sort()) {
	const p = `${ROOT}/${OPD_C7_ARTIFACT_PATHS[k] as string}`
	if (!existsSync(p)) throw new Error(`missing ${p}`)
	artifacts[k] = sha(p)
}
prev._c7Successor = {
	...((prev._c7Successor as Record<string, unknown> | undefined) ?? {}),
	subjects: artifacts,
}

writeFileSync(MANIFEST, `${JSON.stringify(prev, null, 2)}\n`, "utf8")

const text = readFileSync(MANIFEST, "utf8")
const c7 = validateOpdC7SourceManifest(text, ROOT)
console.log(
	`SUCCESSOR_C7 ok=${c7.ok} checked=${c7.checked} mismatched=${c7.mismatched.length} missing=${c7.missing.length} extra=${c7.extra.length} duplicate=${c7.duplicateKeys.length} malformed=${c7.malformedHashes.length}`,
)
if (!c7.ok) console.log(`SUCCESSOR_C7_REASONS=${c7.reasons.join(" | ")}`)
const inc = validateOpdSourceManifest(text, ROOT)
console.log(
	`SUCCESSOR_UNDER_INCUMBENT ok=${inc.ok} checked=${inc.checked} mismatched=${inc.mismatched.length} extra=${inc.extra.length} missing=${inc.missing.length}`,
)
const frozenText = readFileSync(
	`${ROOT}/tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json`,
	"utf8",
)
const frozen = validateOpdSourceManifest(frozenText, ROOT)
console.log(`FROZEN_C5C5_UNCHANGED ok=${frozen.ok} checked=${frozen.checked} mismatches=${frozen.mismatched.length}`)
