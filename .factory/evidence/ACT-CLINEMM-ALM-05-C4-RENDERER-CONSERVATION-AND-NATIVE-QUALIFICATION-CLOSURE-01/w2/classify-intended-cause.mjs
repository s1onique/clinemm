import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const mutantDir = join(here, "mutants")

const INTENDED = {
	M01: "TrustedRefusalProvenance",
	M02: "OccurrenceIsolation",
	M03: "ClosedRefusalDecode",
	M04: "ResultClassDistinct",
	M05: "NoStartClaimSound",
	M06: "OccurrenceExecutionConserved",
	M07: "RefusalNoAutomaticRetry",
	M08: "NoApprovalEscalation",
	M09: "RecoveryCannotAuthorize",
	M10: "FreshAuthorityConserved",
	M11: "EquivalenceRequiresWitness",
	M12: "ObjectiveDeliveryAndContinuation",
	M13: "RefusalProjectionConserved",
	M14: "PresentationClassConserved",
}

const DECL = /^\s*(?:lemma|method|function|predicate|datatype|type|class)\s+([A-Za-z0-9_]+)/

function enclosingDecl(lines, lineNo) {
	for (let i = Math.min(lineNo, lines.length) - 1; i >= 0; i--) {
		const m = DECL.exec(lines[i] ?? "")
		if (m) return m[1]
	}
	return "(none)"
}

const rows = []
let failures = 0
for (const id of Object.keys(INTENDED).sort()) {
	const intended = INTENDED[id]
	const log = readFileSync(join(mutantDir, `${id}.verify.log`), "utf8")
	const src = readFileSync(join(mutantDir, `${id}.dfy`), "utf8").split("\n")
	const errorLines = [...log.matchAll(/\((?:(\d+)),0\): Error:/g)].map((m) => Number(m[1]))
	const related = [...log.matchAll(/\((\d+),(\d+)\): Related location: (.*)/g)].map(
		(m) => `${m[1]}:${m[3].trim()}`,
	)
	const decls = errorLines.map((ln) => `${ln}:${enclosingDecl(src, ln)}`)
	const hit = decls.some((d) => d.endsWith(`:${intended}`))
	if (!hit) failures++
	rows.push(
		`${id}\tintended=${intended}\tintended_lemma_failed=${hit ? "YES" : "NO"}\terrors=${errorLines.length}\tlocations=[${decls.join(", ")}]\trelated=[${related.join(" | ")}]`,
	)
}

const out = [
	"ACT-CLINEMM-ALM-05-C4 (W2) — intended-cause map from the COMPLETE per-mutant verifier output",
	`mutants=14  ids_with_intended_lemma_failure=${14 - failures}  ids_without=${failures}`,
	...rows,
	"",
]
writeFileSync(join(here, "mutant-intended-cause-map.txt"), out.join("\n"))
console.log(out.join("\n"))
