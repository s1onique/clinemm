// ACT-CLINEMM-AA-05-02-SCOPED-INTEGRITY-VERIFICATION-CAPABILITY-01
//
// Formal producer receipt for the successor scoped-integrity-authority model
// (aa0502.scoped-integrity-authority.dfy). Runs repo-pinned Dafny verify +
// audit, performs the mechanical no-bypass static scan on the successor model,
// checks the REQUIRED theorem/witness roster AND the frozen predecessor model
// digests (byte-preservation gate), requires zero errors AND zero timeouts AND
// a clean audit, and writes a machine-readable receipt only when the producer
// actually executed.
//
// Run from the repository root:
//   AA0502_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa0502.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const MODEL = join(HERE, "aa0502.scoped-integrity-authority.dfy")
const PREDECESSOR_C5 = join(HERE, "aa02c5.baseline-relative-conservation.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"

/** Frozen predecessor model digests (byte-preservation gate, never rewritten). */
const EXPECTED_PREDECESSOR: ReadonlyArray<{ path: string; sha256: string; label: string }> = [
	{ path: PREDECESSOR_C5, sha256: "e43285864217f9fc80a04c566cb33ab6c0b3caeba13dc3c48d63d9e771f37e14", label: "aa02c5" },
]

/** AA-05-02 successor theorem roster (stable IDs). */
const REQUIRED_SUCCESSOR: ReadonlyArray<string> = [
	"I1_AuthorityConservation",
	"I1_OperationCreatesNoNewFileGrant",
	"I2_ManifestMemberClosure",
	"I2_ExplicitMemberSamePredicate",
	"I3_FailClosed",
	"I3_MissingProtectionFailsClosed",
	"I3_OutOfScopeFailsClosed",
	"I3_ProtectedResourceFailsClosed",
	"I4_RevocationBlocks",
	"I4_OwnerChangeBlocks",
	"I4_EpochStaleBlocks",
	"I5_ReplayConservation",
	"I5_ReplayAdmitsAtMostOnce",
	"I6_MemberVerifiedRequiresMatchingDigest",
	"I6_AggregateSuccessRequiresAllVerified",
	"I6_PartialNotSuccess",
	"I7_EffectIsReadOnly",
	"I8_ShellOracleUnchanged",
	"I8_TypedCapabilityConfersNoShellAuthority",
	"I9_AuthorizedLifecycle",
]
const REQUIRED_WITNESSES: ReadonlyArray<string> = [
	"WitnessMatching",
	"WitnessMismatch",
	"WitnessValidAuthorization",
	"WitnessDeniedAuthority",
	"WitnessIndeterminateAuthority",
	"WitnessInvalidation",
	"WitnessRepeatedOccurrence",
	"WitnessUnavailableProtection",
]
const REQUIRED_MUTANTS: ReadonlyArray<string> = [
	"Mutant_LossOfScopeIsDetected",
	"Mutant_LossOfGrantValidityIsDetected",
	"Mutant_ResultTruthfulnessIsDetected",
	"Mutant_LifecycleConservationIsDetected",
	"Mutant_ShellPromotionIsDetected",
]

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

const source = readFileSync(MODEL, "utf8")
const modelHash = sha256(source)
const predecessorDigests = EXPECTED_PREDECESSOR.map((p) => {
	const actual = sha256(readFileSync(p.path, "utf8"))
	return { label: p.label, expected: p.sha256, actual, ok: actual === p.sha256 }
})
const predecessorMismatch = predecessorDigests.filter((d) => !d.ok)

const presentLemmas = new Set([...source.matchAll(/^\s*(?:ghost\s+)?lemma\s+(\w+)/gm)].map((m) => m[1]!))
const presentWitnesses = new Set([...source.matchAll(/^method\s+(Witness\w+)/gm)].map((m) => m[1]!))
const missingSuccessor = REQUIRED_SUCCESSOR.filter((l) => !presentLemmas.has(l))
const missingWitnesses = REQUIRED_WITNESSES.filter((w) => !presentWitnesses.has(w))
const missingMutants = REQUIRED_MUTANTS.filter((m) => !presentLemmas.has(m))

const verifyStarted = Date.now()
const verifyArgs = ["verify", MODEL]
const verify = spawnSync(DAFNY, verifyArgs, { encoding: "utf8", timeout: 900_000 })
const verifyOut = `${verify.stdout ?? ""}\n${verify.stderr ?? ""}`
const verifyMatch = /(\d+) verified, (\d+) errors?/.exec(verifyOut)
const verifiedCount = verifyMatch ? Number(verifyMatch[1]) : 0
const errorCount = verifyMatch ? Number(verifyMatch[2]) : -1
const timeoutCount = (verifyOut.match(/timed out/gi) ?? []).length
const verifyDurationMs = Date.now() - verifyStarted

const auditStarted = Date.now()
const auditArgs = ["audit", MODEL]
const audit = spawnSync(DAFNY, auditArgs, { encoding: "utf8", timeout: 900_000 })
const auditOut = `${audit.stdout ?? ""}\n${audit.stderr ?? ""}`
const auditMatch = /(\d+) findings?/.exec(auditOut)
const auditFindings = auditMatch ? Number(auditMatch[1]) : -1
const auditDurationMs = Date.now() - auditStarted

const bannedPatterns: ReadonlyArray<{ name: string; re: RegExp }> = [
	{ name: "assume", re: /\bassume\b/ },
	{ name: "axiom", re: /\{:axiom\b/ },
	{ name: "verify_false", re: /\{:verify\s+false\b/ },
	{ name: "expect", re: /\bexpect\b/ },
	{ name: "verify_needs_review", re: /\{:verify\b/ },
	{ name: "bodyless", re: /^\s*(?:ghost\s+)?(?:lemma|function\s+method)\s+\w+[^=]*;\s*$/ },
]
const bypassFindings: string[] = []
for (const rawLine of source.split("\n")) {
	const line = rawLine.replace(/\/\/.*$/, "")
	for (const pattern of bannedPatterns) {
		if (pattern.re.test(line)) bypassFindings.push(`${pattern.name}:${line.trim()}`)
	}
}
const lemmaCount = (source.match(/^\s*(?:ghost\s+)?lemma\s+\w+/gm) ?? []).length
const witnessCount = (source.match(/^method\s+Witness\w+/gm) ?? []).length

const dafnyVersion = spawnSync(DAFNY, ["--version"], { encoding: "utf8" }).stdout?.trim() ?? ""
const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}
const subjectHead = git(["rev-parse", "HEAD"])
const subjectTree = git(["rev-parse", "HEAD^{tree}"])
const subjectIdentityOk = /^[0-9a-f]{40}$/.test(subjectHead) && /^[0-9a-f]{40}$/.test(subjectTree)
const gateSha = sha256(readFileSync(fileURLToPath(import.meta.url), "utf8"))

const pass =
	verify.status === 0 &&
	errorCount === 0 &&
	timeoutCount === 0 &&
	verifiedCount > 0 &&
	audit.status === 0 &&
	auditFindings === 0 &&
	bypassFindings.length === 0 &&
	missingSuccessor.length === 0 &&
	missingWitnesses.length === 0 &&
	missingMutants.length === 0 &&
	predecessorMismatch.length === 0 &&
	subjectIdentityOk

console.log(`MODEL_SHA256=${modelHash}`)
for (const d of predecessorDigests) console.log(`PREDECESSOR_${d.label.toUpperCase()}_SHA256=${d.actual} expected=${d.expected} ok=${d.ok}`)
console.log(`DAFNY_VERSION=${dafnyVersion}`)
console.log(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount} ERRORS=${errorCount} TIMEOUTS=${timeoutCount}`)
console.log(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings}`)
console.log(`NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`)
console.log(`LEMMA_COUNT=${lemmaCount} WITNESS_METHODS=${witnessCount}`)
console.log(
	`REQUIRED_ROSTER successor=${REQUIRED_SUCCESSOR.length} missingSuccessor=${missingSuccessor.length} witnesses=${REQUIRED_WITNESSES.length} missingWitnesses=${missingWitnesses.length} mutants=${REQUIRED_MUTANTS.length} missingMutants=${missingMutants.length} predecessorMismatch=${predecessorMismatch.length}`,
)
if (missingSuccessor.length > 0) console.log(`MISSING_SUCCESSOR=${missingSuccessor.join(",")}`)
if (missingWitnesses.length > 0) console.log(`MISSING_WITNESSES=${missingWitnesses.join(",")}`)
if (missingMutants.length > 0) console.log(`MISSING_MUTANTS=${missingMutants.join(",")}`)
console.log(`AA0502_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

const receiptPath = process.env.AA0502_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-AA-05-02-SCOPED-INTEGRITY-VERIFICATION-CAPABILITY-01",
				producer: "aa0502.formal-verify.ts",
				producerSha256: gateSha,
				model: "tools/formal-verification/verification/aa0502.scoped-integrity-authority.dfy",
				modelSha256: modelHash,
				predecessors: predecessorDigests,
				dafnyVersion,
				verify: { argv: [DAFNY, ...verifyArgs], exit: verify.status, verified: verifiedCount, errors: errorCount, timeouts: timeoutCount, durationMs: verifyDurationMs },
				audit: { argv: [DAFNY, ...auditArgs], exit: audit.status, findings: auditFindings, durationMs: auditDurationMs },
				noBypassStaticScan: { clean: bypassFindings.length === 0, findings: bypassFindings, checkedTokens: bannedPatterns.map((p) => p.name) },
				requiredRoster: { successor: REQUIRED_SUCCESSOR.length, missingSuccessor, witnesses: REQUIRED_WITNESSES.length, missingWitnesses, mutants: REQUIRED_MUTANTS.length, missingMutants },
				lemmaCount,
				witnessMethodCount: witnessCount,
				subjectHead,
				subjectTree,
				pass,
			},
			null,
			2,
		) + "\n",
		"utf8",
	)
}
process.exit(pass ? 0 : 1)
