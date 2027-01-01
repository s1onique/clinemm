// W3 adverse controls for the E01-E18 SUBKEY binding requirements (fresh w3-inv-2).
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import fs from "node:fs"

const EV = process.argv[2]
const AD = `${EV}/adverse-e`
fs.mkdirSync(AD, { recursive: true })
const SUBKEYS = "tools/formal-verification/verification/twl-tl01.e-subkeys.json"
const base = JSON.parse(fs.readFileSync(SUBKEYS, "utf8"))
const receiptRaw = fs.readFileSync(`${EV}/vitest-corpus.json`)
const sha = (b) => createHash("sha256").update(b).digest("hex")
// Must match the checker's deterministic test-OUTCOME ROSTER digest.
const digestOf = (r) => {
	const lines = []
	for (const tr of r.testResults) {
		const file = tr.name.split("/").pop() ?? tr.name
		for (const a of tr.assertionResults) lines.push(`${file}\u0000${a.fullName}\u0000${a.status}`)
	}
	lines.sort()
	return sha(lines.join("\n"))
}

const clone = () => JSON.parse(JSON.stringify(base))
const w = (p, o) => fs.writeFileSync(p, `${JSON.stringify(o, null, 1)}\n`)

const mk = (name, subkeysObj, receiptObj) => {
	const sp = `${AD}/${name}.subkeys.json`
	const rp = `${AD}/${name}.receipt.json`
	if (receiptObj) {
		fs.writeFileSync(rp, JSON.stringify(receiptObj))
		subkeysObj.boundReceiptSha256 = digestOf(receiptObj)
	} else fs.writeFileSync(rp, receiptRaw)
	w(sp, subkeysObj)
	return { sp, rp }
}

const cases = []
const push = (name, subkeysObj, receiptObj, expect) =>
	cases.push({ name, ...mk(name, subkeysObj, receiptObj), expect })

// 1. PATH-ONLY PSEUDO COVERAGE: family carried only by file paths.
{
	const s = clone()
	s.families.E01 = []
	push("path-only-e01", s, null, "PATH_ONLY_PSEUDO_COVERAGE")
}
// 2. Missing subkey family entirely.
{
	const s = clone()
	delete s.families.E07
	push("missing-family-e07", s, null, "SUBKEY_FAMILY_MISSING:E07")
}
// 3. Wrong (nonexistent) test id.
{
	const s = clone()
	s.families.E01[0].testId = "some file > a test that never ran"
	push("wrong-test-id", s, null, "SUBKEY_TEST_NOT_FOUND")
}
// 4. Wrong source file for a real test id.
{
	const s = clone()
	s.families.E03[0].file = "not-the-real-file.test.ts"
	push("wrong-source-file", s, null, "SUBKEY_FILE_MISMATCH")
}
// 5. FAILED subcase (receipt rebind so only the passed requirement fires).
{
	const s = clone()
	const r = JSON.parse(receiptRaw.toString("utf8"))
	const id = s.families.E06[0].testId
	for (const tr of r.testResults) for (const a of tr.assertionResults) if (a.fullName === id) a.status = "failed"
	r.numPassedTests -= 1
	r.numFailedTests += 1
	push("failed-subcase", s, r, "SUBKEY_NOT_PASSED")
}
// 6. SKIPPED subcase.
{
	const s = clone()
	const r = JSON.parse(receiptRaw.toString("utf8"))
	const id = s.families.E12[0].testId
	for (const tr of r.testResults) for (const a of tr.assertionResults) if (a.fullName === id) a.status = "pending"
	r.numPassedTests -= 1
	r.numPendingTests = (r.numPendingTests ?? 0) + 1
	push("skipped-subcase", s, r, "SUBKEY_NOT_PASSED")
}
// 7. Stale receipt: a DIFFERENT (older/other) receipt roster for the same subkey file.
{
	const r = JSON.parse(receiptRaw.toString("utf8"))
	for (const tr of r.testResults) for (const a of tr.assertionResults) if (a.fullName === base.families.E01[0].testId) a.fullName = `${a.fullName} (previous revision)`
	const rp = `${AD}/stale-receipt.receipt.json`
	fs.writeFileSync(rp, JSON.stringify(r))
	cases.push({ name: "stale-receipt", sp: SUBKEYS, rp, expect: "RUNNER_RECEIPT_STALE" })
}
// 8. Unrelated/absent assertion proposition.
{
	const s = clone()
	s.families.E18[0].assertion = "   "
	push("unrelated-assertion", s, null, "SUBKEY_ASSERTION_MISSING")
}
// 9. Tampered counts (receipt rebind isolates the count invariant).
{
	const s = clone()
	const r = JSON.parse(receiptRaw.toString("utf8"))
	r.numTotalTests += 1
	push("tampered-counts", s, r, "RUNNER_COUNT_TAMPER")
}
// 10. Missing modeled key in the ORACLE stream.
{
	const s = clone()
	const op = `${AD}/oracle-missing-key.txt`
	const lines = fs.readFileSync(`${EV}/oracle-rows.txt`, "utf8").split("\n")
	const ros = JSON.parse(fs.readFileSync("tools/formal-verification/verification/twl-tl01.e-roster.json", "utf8"))
	const key = ros.families.find((f) => f.id === "E12").modeledKeys[0]
	fs.writeFileSync(op, lines.filter((l) => !l.startsWith(`TL01|${key}|`)).join("\n"))
	cases.push({ name: "missing-modeled-key", sp: SUBKEYS, rp: `${EV}/vitest-corpus.json`, oracle: op, expect: "ORACLE_ROW_MISSING" })
}

const results = []
for (const c of cases) {
	const out = `${AD}/${c.name}.out.json`
	const args = [
		"tools/formal-verification/verification/twl-tl01.e-roster-check.ts",
		"--oracle",
		c.oracle ?? `${EV}/oracle-rows.txt`,
		"--producer",
		`${EV}/producer-rows.txt`,
		"--admission-producer",
		`${EV}/admission-rows.txt`,
		"--receipt",
		`${EV}/correspondence.json`,
		"--subkeys",
		c.sp,
		"--runner-receipt",
		c.rp,
		"--out",
		out,
	]
	const p = spawnSync("bun", args, { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } })
	let failures = []
	try {
		failures = JSON.parse(fs.readFileSync(out, "utf8")).failures
	} catch {
		/* keep empty */
	}
	const hit = failures.some((f) => String(f).includes(c.expect))
	results.push({ name: c.name, expect: c.expect, exit: p.status, rejected: p.status !== 0, hit, failures: failures.slice(0, 4) })
	console.log(`${p.status !== 0 && hit ? "REJECTED" : "NOT REJECTED"} ${c.name} exit=${p.status} expect=${c.expect} hit=${hit} :: ${failures.slice(0, 3).join(" | ")}`)
}
const bad = results.filter((r) => !(r.rejected && r.hit))
w(`${AD}/adverse-subkeys.json`, { total: results.length, rejected: results.length - bad.length, results })
console.log(`TOTAL ${results.length} rejected ${results.length - bad.length} notRejected ${bad.length}`)
process.exit(bad.length === 0 ? 0 : 1)
