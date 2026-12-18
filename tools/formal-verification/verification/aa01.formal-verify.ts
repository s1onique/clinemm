// ACT-CLINEMM-VTK-AA-01-C1 — formal producer receipt for the AA-01 model.
//
// Runs the repo-pinned Dafny verify + audit on the byte-bound model, performs
// a mechanical no-bypass static scan (no assume / axiom / disabled verification
// / expect), and writes a machine-readable receipt only when the producer
// actually executed and the model hash matches.
//
// Run from the repository root:
//   AA01_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa01.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = join(HERE, "aa01.auto-approval-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EXPECTED_MODEL_SHA256 = "7019919eb296bfcfc2041d155b853a68664e6184f81e7de823bb2fa8f6b15766"

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

const source = readFileSync(MODEL, "utf8")
const modelHash = sha256(source)
if (modelHash !== EXPECTED_MODEL_SHA256) {
	console.error(`MODEL_SHA_MISMATCH expected=${EXPECTED_MODEL_SHA256} actual=${modelHash}`)
	process.exit(1)
}

const verifyStarted = Date.now()
const verify = spawnSync(DAFNY, ["verify", MODEL], { encoding: "utf8", timeout: 600_000 })
const verifyOut = `${verify.stdout ?? ""}\n${verify.stderr ?? ""}`
const verifyMatch = /(\d+) verified, (\d+) errors?/.exec(verifyOut)
const verifiedCount = verifyMatch ? Number(verifyMatch[1]) : 0
const errorCount = verifyMatch ? Number(verifyMatch[2]) : -1
const timeoutCount = (verifyOut.match(/timed out/gi) ?? []).length

const audit = spawnSync(DAFNY, ["audit", MODEL], { encoding: "utf8", timeout: 600_000 })
const auditOut = `${audit.stdout ?? ""}\n${audit.stderr ?? ""}`
const auditMatch = /(\d+) findings?/.exec(auditOut)
const auditFindings = auditMatch ? Number(auditMatch[1]) : -1

const bannedPatterns: ReadonlyArray<{ name: string; re: RegExp }> = [
	{ name: "assume", re: /\bassume\b/ },
	{ name: "axiom", re: /\{:axiom\b/ },
	{ name: "verify_false", re: /\{:verify\s+false\b/ },
	{ name: "expect", re: /\bexpect\b/ },
]
const bypassFindings: string[] = []
for (const rawLine of source.split("\n")) {
	const line = rawLine.replace(/\/\/.*$/, "")
	for (const pattern of bannedPatterns) {
		if (pattern.re.test(line)) bypassFindings.push(`${pattern.name}:${line.trim()}`)
	}
}
const lemmaCount = (source.match(/^\s*(?:ghost\s+)?lemma\s+\w+/gm) ?? []).length
const witnessCount = (source.match(/^\s*method\s+Witness\w+/gm) ?? []).length

const version = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const dafnyVersion = (version.stdout ?? "").toString().trim()

const pass =
	verify.status === 0 &&
	errorCount === 0 &&
	verifiedCount > 0 &&
	audit.status === 0 &&
	auditFindings === 0 &&
	bypassFindings.length === 0

console.log(`MODEL_SHA256=${modelHash}`)
console.log(`DAFNY_VERSION=${dafnyVersion}`)
console.log(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount} ERRORS=${errorCount} TIMEOUTS=${timeoutCount}`)
console.log(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings}`)
console.log(`NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`)
console.log(`LEMMA_COUNT=${lemmaCount} WITNESS_METHODS=${witnessCount}`)
console.log(`AA01_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

const receiptPath = process.env.AA01_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-VTK-AA-01-C1",
				producer: "aa01.formal-verify.ts",
				model: "tools/formal-verification/verification/aa01.auto-approval-authority.dfy",
				modelSha256: modelHash,
				dafnyVersion,
				verify: {
					exit: verify.status,
					verified: verifiedCount,
					errors: errorCount,
					timeouts: timeoutCount,
					durationMs: Date.now() - verifyStarted,
				},
				audit: { exit: audit.status, findings: auditFindings },
				noBypassStaticScan: {
					clean: bypassFindings.length === 0,
					findings: bypassFindings,
					checkedTokens: bannedPatterns.map((p) => p.name),
				},
				lemmaCount,
				witnessMethodCount: witnessCount,
				pass,
			},
			null,
			2,
		) + "\n",
		"utf8",
	)
}
process.exit(pass ? 0 : 1)
