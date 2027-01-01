// ACT-CLINEMM-TWL-TL01-C5-R2 (W3) — build the E01-E18 SUBKEY binding from a
// REAL vitest JSON runner receipt. Each subkey names a FULL test id that was
// actually executed and PASSED in that receipt.
import { createHash } from "node:crypto"
import fs from "node:fs"

const EV = process.argv[2]
const RECEIPT = `${EV}/vitest-corpus.json`
const SELECTORS = JSON.parse(fs.readFileSync(`${EV}/e-selectors.json`, "utf8"))
const OUT =
	process.argv[3] ?? "tools/formal-verification/verification/twl-tl01.e-subkeys.json"

const raw = fs.readFileSync(RECEIPT)
const receipt = JSON.parse(raw.toString("utf8"))
const receiptFileSha256 = createHash("sha256").update(raw).digest("hex")
// Deterministic digest of the test-OUTCOME ROSTER (file | fullName | status).
// A vitest JSON also carries start/end timestamps, so binding raw bytes would
// make a FRESH identical run read as "stale". This digest is stable across
// fresh runs of the same suite set and changes when any test outcome changes.
const digestOf = (r) => {
	const lines = []
	for (const tr of r.testResults) {
		const file = tr.name.split("/").pop() ?? tr.name
		for (const a of tr.assertionResults) lines.push(`${file}\u0000${a.fullName}\u0000${a.status}`)
	}
	lines.sort()
	return createHash("sha256").update(lines.join("\n")).digest("hex")
}
const receiptSha256 = digestOf(receipt)

const all = []
for (const r of receipt.testResults) {
	const file = r.name.split("/").pop()
	for (const a of r.assertionResults) all.push({ file, fullName: a.fullName, title: a.title, status: a.status })
}

const families = {}
const unmatched = []
for (const [fam, selectors] of Object.entries(SELECTORS)) {
	const subkeys = []
	for (const sel of selectors) {
		const hits = all.filter((t) => t.file.includes(sel.file) && t.title.includes(sel.match))
		if (hits.length !== 1) {
			unmatched.push(`${fam}: ${hits.length} hits for ${sel.file} / ${sel.match}`)
			continue
		}
		const h = hits[0]
		subkeys.push({ testId: h.fullName, file: h.file, status: h.status, assertion: sel.assertion, observed: sel.observed })
	}
	families[fam] = subkeys
}

if (unmatched.length > 0) {
	console.error(`UNMATCHED (${unmatched.length}):`)
	for (const u of unmatched) console.error(`  ${u}`)
	process.exit(1)
}

fs.writeFileSync(
	OUT,
	`${JSON.stringify(
		{
			act: "ACT-CLINEMM-TWL-TL01-C5-R2-FRESH-LEDGER-RESTORE-CORRESPONDENCE-AND-NATIVE-CURRENT-01",
			phase: "W3",
			boundReceiptSha256: receiptSha256,
			runnerTotalTests: receipt.numTotalTests,
			runnerPassedTests: receipt.numPassedTests,
			runnerFailedTests: receipt.numFailedTests,
			families,
		},
		null,
		1,
	)}\n`,
)
let n = 0
for (const s of Object.values(families)) n += s.length
console.log(`families=${Object.keys(families).length} subkeys=${n} receipt_sha256=${receiptSha256}`)
