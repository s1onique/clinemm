// ACT-CLINEMM-STQ-01-C5 — QUALIFICATION-ONLY oracle output capture helper.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE.
//
// Spawns a freshly compiled Dafny JS oracle and writes its stdout to a durable
// evidence file. It exists because the row output of the bounded W3.2/W3.3
// oracles must be RECORDED verbatim (denominators, row keys, partitions) and a
// shell redirection is not available in this execution environment. It performs
// no comparison and makes no claim: the comparator decides correspondence.
//
// Usage:
//   bun stq01c5.oracle-capture.ts <oracle-artifact.js> <out-file.txt>
import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"

const artifact = process.argv[2]
const outPath = process.argv[3]
if (!artifact || !outPath) {
	console.error("usage: bun stq01c5.oracle-capture.ts <oracle-artifact.js> <out-file.txt>")
	process.exit(2)
}

const bunBin = process.env.BUN_BIN ?? process.execPath
const stdout = execFileSync(bunBin, [artifact], {
	encoding: "utf8",
	maxBuffer: 64 * 1024 * 1024,
})

writeFileSync(outPath, stdout, "utf8")
const lines = stdout.split("\n").filter((l) => l.trim().length > 0)
console.log(`captured ${lines.length} non-empty lines to ${outPath}`)
for (const l of lines) {
	if (l.includes("_TOTAL=") || l.includes("_ADMIT=") || l.includes("_DENY_") || l.includes("_DECISIONS=") || l.includes("_RELEASES=")) {
		console.log(l)
	}
}
