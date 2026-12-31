// ACT-CLINEMM-OPD-02-C1 W2 — executable-level kill campaign helper.
// Applies ONE anchor replacement to a SCRATCH copy of a file and REFUSES when
// the anchor is absent or ambiguous (exactly one occurrence required).
import { readFileSync, writeFileSync } from "node:fs"

const [file, from, to] = process.argv.slice(2)
if (!file || from === undefined || to === undefined) {
	console.error("usage: mutate.mjs <file> <from> <to>")
	process.exit(2)
}
const text = readFileSync(file, "utf8")
const first = text.indexOf(from)
if (first < 0) {
	console.error(`ANCHOR_NOT_FOUND:${file}`)
	process.exit(3)
}
const second = text.indexOf(from, first + from.length)
if (second >= 0) {
	console.error(`ANCHOR_AMBIGUOUS:${file}`)
	process.exit(4)
}
writeFileSync(file, text.slice(0, first) + to + text.slice(first + from.length))
console.log(`mutated ${file}`)
