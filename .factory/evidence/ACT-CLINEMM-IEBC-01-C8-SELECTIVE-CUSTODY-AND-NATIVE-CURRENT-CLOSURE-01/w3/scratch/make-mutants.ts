/**
 * ACT-CLINEMM-IEBC-01-C8 W3 — produce the three ISOLATED production adverse
 * mutant copies (P-M06a / P-M06b / P-M06c) from the canonical production
 * module. The canonical source is only READ here; never modified.
 *
 * Each mutant is a copy of apps/vscode/src/sdk/automatic-incident-persistence.ts
 * with (a) ONE targeted semantic mutation and (b) its relative imports
 * rewritten to point back at the CANONICAL sibling modules, so the mutant
 * runs the real production dependencies against a real temp store.
 */
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"

const W3 = ".factory/evidence/ACT-CLINEMM-IEBC-01-C8-SELECTIVE-CUSTODY-AND-NATIVE-CURRENT-CLOSURE-01/w3"
const CANON = "apps/vscode/src/sdk/automatic-incident-persistence.ts"
const canon = readFileSync(CANON, "utf8")
const sha = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")
const PREFIX = '"../../../../../../apps/vscode/src/sdk/'

const rewriteImports = (s: string): string =>
	s.replace(/from "\.\/([^"]+)"/g, (_m, p: string) => `from ${PREFIX}${p}"`)

interface Spec {
	readonly id: string
	readonly from: string
	readonly to: string
}

const SPECS: readonly Spec[] = [
	{
		id: "p-m06a",
		from: "\tfor (const entry of carried) {\n\t\tconst measured = await measureRetainedPrimaryDocumentBytes(context, entry)",
		to: "\tfor (const entry of carried) {\n\t\tconst measured =\n\t\t\tentry.bytesMeasurement === \"MEASURED\"\n\t\t\t\t? { bytes: entry.bytes, revision: entry.revision }\n\t\t\t\t: await measureRetainedPrimaryDocumentBytes(context, entry)",
	},
	{
		id: "p-m06b",
		from: "\t\tif (measured === undefined) {\n\t\t\tallRetainedMeasured = false\n\t\t\treconciled.push({ ...entry, bytesMeasurement: \"UNMEASURED\" })\n\t\t\tcontinue\n\t\t}",
		to: "\t\tif (measured === undefined) {\n\t\t\treconciled.push({ ...entry, bytesMeasurement: \"MEASURED\" })\n\t\t\tcontinue\n\t\t}",
	},
	{
		id: "p-m06c",
		from: "\tconst inventoryComplete = indexRosterTrusted && allRetainedMeasured && !evictionFailed && rosterMatchesStore",
		to: "\tconst inventoryComplete = true",
	},
]

const manifest: Array<Record<string, unknown>> = []

for (const spec of SPECS) {
	const hits = canon.split(spec.from).length - 1
	if (hits !== 1) {
		throw new Error(`${spec.id}: mutation anchor occurs ${hits} times (expected exactly 1)`)
	}
	const mutated = rewriteImports(canon.replace(spec.from, spec.to))
	const dir = `${W3}/scratch/${spec.id}`
	mkdirSync(dir, { recursive: true })
	const outPath = `${dir}/automatic-incident-persistence.ts`
	writeFileSync(outPath, mutated, "utf8")
	manifest.push({
		id: spec.id,
		module: outPath,
		canonicalModule: CANON,
		canonicalSha256: sha(canon),
		mutantSha256: sha(mutated),
		from: spec.from,
		to: spec.to,
	})
	console.log(spec.id, sha(mutated).slice(0, 16), "anchor hits", hits)
}

writeFileSync(`${W3}/scratch/mutants.manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")
console.log("manifest written", manifest.length)
