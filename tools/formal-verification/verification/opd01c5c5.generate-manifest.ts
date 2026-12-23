/**
 * ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 —
 * SUCCESSOR MANIFEST GENERATOR.
 *
 * Computes the SOURCE-BOUND digest of every subject in the canonical authority
 * map (`OPD_SUBJECT_PATHS`) from the ACTUAL committed bytes and writes the C5-C5
 * successor manifest. Predecessor manifests are never touched.
 *
 * The generated manifest is a COMMITTED artifact; this script is its
 * reproducible derivation. It binds source identities only — compiled artifact
 * identity is bound separately by the fresh AFV receipt.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { OPD_SUBJECT_PATHS, sha256Hex } from "./opd01c5.source-admission.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const OUT = join(HERE, "opd01c5c5.correspondence.manifest.json")

const subjects: Record<string, string> = {}
for (const key of Object.keys(OPD_SUBJECT_PATHS).sort()) {
	const rel = OPD_SUBJECT_PATHS[key] as string
	subjects[key] = sha256Hex(readFileSync(join(REPO, rel)))
}

const manifest = {
	_act: "ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01",
	_note:
		"SOURCE-BOUND expected hashes (source only; NO hardwired dist hash). Compiled artifact identities are bound by the fresh AFV receipt. Successor of ACT-CLINEMM-OPD-01-C5-C4 (the C5-C1, C5-C2, C5-C3 and C5-C4 manifests are preserved byte-exact). Binds the genuine OPD-owned production delta in production:sdk-session-event-coordinator (C8-C1 terminal-occurrence admission observation + C8-C1-C1 bounded producer/reason attribution projection) together with the NEW dependency module those bytes consume (production:terminal-occurrence-attribution), the successor proof/harness (model:c5c5, oracle:c5c5, driver:c5c5), the 12 successor semantic mutants (mutant:c5c5_m1..m12) and the successor-modified binding files (admission:c5, driver:c5, gate:kernels). Every predecessor evidence file is byte-exact.",
	subjects,
}

writeFileSync(OUT, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")
console.log(`WROTE ${OUT}`)
console.log(`SUBJECTS=${Object.keys(subjects).length}`)
