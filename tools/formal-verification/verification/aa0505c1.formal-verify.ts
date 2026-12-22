// ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01
//
// Formal producer receipt for the successor parser-fidelity closure model
// (aa0505c1.parser-fidelity-closure.dfy, which INCLUDES the frozen predecessor
// chain aa02c5.baseline-relative-conservation.dfy -> aa02c3c4c1 ->
// aa02c3c4). Runs repo-pinned Dafny verify + audit, performs the mechanical
// no-bypass static scan on the successor model, checks the REQUIRED successor
// obligation/witness/mutant roster AND the frozen predecessor model digests,
// requires zero errors AND zero timeouts AND a clean audit, and writes a
// machine-readable receipt only when the producer actually executed.
//
// Run from the repository root:
//   AA0505C1_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa0505c1.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const MODEL = join(HERE, "aa0505c1.parser-fidelity-closure.dfy")
const PREDECESSOR_C5 = join(HERE, "aa02c5.baseline-relative-conservation.dfy")
const PREDECESSOR_C4C1 = join(HERE, "aa02c3c4c1.diagnostic-lifecycle.dfy")
const PREDECESSOR_C4 = join(HERE, "aa02c3c4.residual-opaque-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"

/** Frozen predecessor model digests (byte-preservation gate, never rewritten). */
const EXPECTED_PREDECESSOR: ReadonlyArray<{ path: string; sha256: string; label: string }> = [
	{ path: PREDECESSOR_C5, sha256: "e43285864217f9fc80a04c566cb33ab6c0b3caeba13dc3c48d63d9e771f37e14", label: "aa02c5" },
	{ path: PREDECESSOR_C4C1, sha256: "187ea097eda0646f0c85033664a646fd9d694d33911abd865334ea483853286b", label: "aa02c3c4c1" },
	{ path: PREDECESSOR_C4, sha256: "e9bbb6f6aad22acf1084a5e1b3d1b729a04bbbe9568cf6219157136f6168ab1d", label: "aa02c3c4" },
]

/** C1 successor obligation roster — F1..F7 explicit coverage. */
const REQUIRED_SUCCESSOR: ReadonlyArray<string> = [
	// F1 totality of the selected supported abstract projection family
	"F1_ZeroMemberAndExcludedFormsAreExplicitlyRepresented",
	"F1_TotalityOverDeclaredDomain",
	// F2 fidelity of relevant structural evidence
	"F2_AssignmentValueSubstitutionIsReported",
	"F2_StaticAssignmentReportsNoSubstitution",
	"F2_AssignmentOnlyIsConservativeOpaque",
	"F2_UnsupportedStructureRemainsOpaque",
	"F2_IncompleteInputRemainsTruthfulFailure",
	// F3 source binding and provenance
	"F3_ProjectionBindsToItsActualInputSubject",
	"F3_ProvenanceSurvivesFailure",
	// F4 separation of syntax evidence from authorization
	"F4_UncertaintyCannotBePromotedOrAutoDecided",
	"F4_DeterminateParseConfersNoAuthority",
	"F4_MissingResourceAuthoritySurvivesSyntax",
	// F5 governing restriction and compound-member conservation
	"F5_RestrictionSurvivesBenignSibling",
	"F5_CompoundHasSubstIsConserved",
	"F5_HardFloorMemberIsNeverErased",
	// F6 inherited revocation, owner, replay and containment conservation
	"F6_InheritedRevocationConserved",
	"F6_InheritedOwnerInvalidationConserved",
	"F6_InheritedReplayConserved",
	"F6_InheritedContainmentConserved",
	"F6_InheritedContainmentObligationConserved",
	"F6_InheritedPublicationIsNotAdmission",
	// F7 diagnostic non-interference
	"F7_AttributionEnrichmentConfersNoAuthority",
	"F7_EvidenceEnrichmentCannotCreateAuthority",
	// proof-sensitivity mutants
	"M1_EvidenceOmissionMutantIsDetected",
	"M2_FalseDeterminacyMutantGrantsAuthority",
	"M2b_AssignmentOnlyFalseDeterminacyIsDetected",
	"M3_AuthorityConflationMutantIsDetected",
]
const REQUIRED_WITNESSES: ReadonlyArray<string> = [
	"WitnessF1_NormalSupportedInput",
	"WitnessF2_ExcludedZeroMemberForm",
	"WitnessF3_IncompleteStructuralEvidence",
	"WitnessF4_RepairedSubstitutionEvidence",
	"WitnessF5_SeparateMissingAuthority",
	"WitnessF6_AuthorizedControlAllows",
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
	predecessorMismatch.length === 0 &&
	subjectIdentityOk

console.log(`MODEL_SHA256=${modelHash}`)
for (const d of predecessorDigests) {
	console.log(`PREDECESSOR_${d.label.toUpperCase().replace(/[^A-Z0-9]/g, "")}_SHA256=${d.actual} expected=${d.expected} ok=${d.ok}`)
}
console.log(`DAFNY_VERSION=${dafnyVersion}`)
console.log(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount} ERRORS=${errorCount} TIMEOUTS=${timeoutCount}`)
console.log(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings}`)
console.log(`NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`)
console.log(`LEMMA_COUNT=${lemmaCount} WITNESS_METHODS=${witnessCount}`)
console.log(
	`REQUIRED_ROSTER successor=${REQUIRED_SUCCESSOR.length} missingSuccessor=${missingSuccessor.length} witnesses=${REQUIRED_WITNESSES.length} missingWitnesses=${missingWitnesses.length} predecessorMismatch=${predecessorMismatch.length}`,
)
if (missingSuccessor.length > 0) console.log(`MISSING_SUCCESSOR=${missingSuccessor.join(",")}`)
if (missingWitnesses.length > 0) console.log(`MISSING_WITNESSES=${missingWitnesses.join(",")}`)
console.log(`AA0505C1_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

const receiptPath = process.env.AA0505C1_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01",
				producer: "aa0505c1.formal-verify.ts",
				producerSha256: gateSha,
				model: "tools/formal-verification/verification/aa0505c1.parser-fidelity-closure.dfy",
				modelSha256: modelHash,
				predecessors: predecessorDigests,
				dafnyVersion,
				verify: { argv: [DAFNY, ...verifyArgs], exit: verify.status, verified: verifiedCount, errors: errorCount, timeouts: timeoutCount, durationMs: verifyDurationMs },
				audit: { argv: [DAFNY, ...auditArgs], exit: audit.status, findings: auditFindings, durationMs: auditDurationMs },
				noBypassStaticScan: { clean: bypassFindings.length === 0, findings: bypassFindings, checkedTokens: bannedPatterns.map((p) => p.name) },
				requiredRoster: { successor: REQUIRED_SUCCESSOR.length, missingSuccessor, witnesses: REQUIRED_WITNESSES.length, missingWitnesses },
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
