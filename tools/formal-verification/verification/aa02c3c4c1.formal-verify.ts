// ACT-CLINEMM-AA-02-C3-C4-C1-REFUSAL-DIAGNOSTIC-AND-COMPOSED-LIFECYCLE-CLOSURE-01
//
// Formal producer receipt for the successor diagnostic-attribution model
// (aa02c3c4c1.diagnostic-lifecycle.dfy, which INCLUDES the frozen parent
// aa02c3c4.residual-opaque-authority.dfy). Runs repo-pinned Dafny verify +
// audit, performs the mechanical no-bypass static scan on the successor model,
// checks the REQUIRED parent + successor lemma/witness rosters, requires zero
// errors AND zero timeouts AND a clean audit, and writes a machine-readable
// receipt only when the producer actually executed and the model hashes match.
//
// Run from the repository root:
//   AA02C3C4C1_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa02c3c4c1.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa02c3c4c1.formal-verify.ts"
const PARENT = join(HERE, "aa02c3c4.residual-opaque-authority.dfy")
const MODEL = join(HERE, "aa02c3c4c1.diagnostic-lifecycle.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EXPECTED_PARENT_SHA256 = "e9bbb6f6aad22acf1084a5e1b3d1b729a04bbbe9568cf6219157136f6168ab1d"
const EXPECTED_MODEL_SHA256 = "187ea097eda0646f0c85033664a646fd9d694d33911abd865334ea483853286b"

/** Parent A..F obligations + NC1/NC2 (inherited via include; must survive). */
const REQUIRED_PARENT: ReadonlyArray<string> = [
	"A1_AutomaticAdmissionRequiresEstablishedAuthority",
	"A1_StructuredPromotionImpliesLeafAuthority",
	"A1_RefusingLeafBlocksPromotion",
	"A2_DiagnosticLabelCannotCreateAuthority",
	"B1_ParseCompletenessAloneIsNotAuthority",
	"B2_NonNeutralRedirectRefuses",
	"B3_CwdCompositionIneligibleRefuses",
	"C1_AuthorizedNeighborCannotEraseAsk",
	"C2_HardDenyDominatesBatch",
	"C3_AggregateSourceIsTruthful",
	"D1_NoAdmissionOutsideGoverningAllow",
	"D2_GenuineAskRequiresOperatorAuthorization",
	"D3_RevocationBlocksAdmission",
	"D4_OwnerInvalidationBlocksAdmission",
	"D5_AtMostOneAdmittedOccurrence",
	"E1_AdmittedOccurrenceCarriesContainment",
	"E2_NoAdmissionMeansNoContainmentObligation",
	"E3_DiagnosticCannotEraseContainment",
	"F1_DiagnosticLabelHasNoSemanticEffect",
	"F2_PresentationCannotHideOutstandingApproval",
	"F3_PresentationCannotAdvanceUnauthorizedLifecycle",
	"NC1_ParseCompletenessFallacyIsRejected",
	"NC2_AggregateAllowImpossibleWithAskMember",
]

/** Successor diagnostic-attribution refinement roster. */
const REQUIRED_SUCCESSOR: ReadonlyArray<string> = [
	"G1_DiagnosticLabelDoesNotChangeClassification",
	"G2_MultiplicityPreserved",
	"G2_PathAndLeafBothPreserved",
	"G3_UnknownWhenParserIncomplete",
	"G3_NoIndeterminateWhenClassified",
	"G4_DiagnosticTextNoSemanticEffect",
	"G4_DiagnosticCannotHideAsk",
	"NC3_PerturbedClassifierIsDetected",
	"NC4_UnknownCannotMasqueradeAsEstablished",
]
const REQUIRED_SUCCESSOR_WITNESSES: ReadonlyArray<string> = [
	"WitnessG_MultiRefusalAttribution",
	"WitnessH_UnknownAttribution",
	"WitnessI_PathGrantDistinction",
]

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

const parentSource = readFileSync(PARENT, "utf8")
const source = readFileSync(MODEL, "utf8")
const parentHash = sha256(parentSource)
const modelHash = sha256(source)
if (parentHash !== EXPECTED_PARENT_SHA256) {
	console.error(`PARENT_SHA_MISMATCH expected=${EXPECTED_PARENT_SHA256} actual=${parentHash}`)
	process.exit(1)
}
if (modelHash !== EXPECTED_MODEL_SHA256) {
	console.error(`MODEL_SHA_MISMATCH expected=${EXPECTED_MODEL_SHA256} actual=${modelHash}`)
	process.exit(1)
}

const presentLemmas = new Set([...source.matchAll(/^\s*(?:ghost\s+)?lemma\s+(\w+)/gm)].map((m) => m[1]!))
const presentWitnesses = new Set([...source.matchAll(/^method\s+(Witness\w+)/gm)].map((m) => m[1]!))
const parentLemmas = new Set([...parentSource.matchAll(/^\s*(?:ghost\s+)?lemma\s+(\w+)/gm)].map((m) => m[1]!))
const missingParent = REQUIRED_PARENT.filter((l) => !parentLemmas.has(l))
const missingSuccessor = REQUIRED_SUCCESSOR.filter((l) => !presentLemmas.has(l))
const missingWitnesses = REQUIRED_SUCCESSOR_WITNESSES.filter((w) => !presentWitnesses.has(w))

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
	missingParent.length === 0 &&
	missingSuccessor.length === 0 &&
	missingWitnesses.length === 0 &&
	subjectIdentityOk
console.log(`PARENT_SHA256=${parentHash}`)
console.log(`MODEL_SHA256=${modelHash}`)
console.log(`DAFNY_VERSION=${dafnyVersion}`)
console.log(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount} ERRORS=${errorCount} TIMEOUTS=${timeoutCount}`)
console.log(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings}`)
console.log(`NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`)
console.log(`LEMMA_COUNT=${lemmaCount} WITNESS_METHODS=${witnessCount}`)
console.log(
	`REQUIRED_ROSTER parent=${REQUIRED_PARENT.length} missingParent=${missingParent.length} successor=${REQUIRED_SUCCESSOR.length} missingSuccessor=${missingSuccessor.length} witnesses=${REQUIRED_SUCCESSOR_WITNESSES.length} missingWitnesses=${missingWitnesses.length}`,
)
if (missingParent.length > 0) console.log(`MISSING_PARENT=${missingParent.join(",")}`)
if (missingSuccessor.length > 0) console.log(`MISSING_SUCCESSOR=${missingSuccessor.join(",")}`)
if (missingWitnesses.length > 0) console.log(`MISSING_WITNESSES=${missingWitnesses.join(",")}`)
console.log(`AA02C3C4C1_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

const receiptPath = process.env.AA02C3C4C1_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-AA-02-C3-C4-C1-REFUSAL-DIAGNOSTIC-AND-COMPOSED-LIFECYCLE-CLOSURE-01",
				producer: "aa02c3c4c1.formal-verify.ts",
				producerSha256: gateSha,
				parentModel: "tools/formal-verification/verification/aa02c3c4.residual-opaque-authority.dfy",
				parentModelSha256: parentHash,
				model: "tools/formal-verification/verification/aa02c3c4c1.diagnostic-lifecycle.dfy",
				modelSha256: modelHash,
				dafnyVersion,
				verify: { argv: [DAFNY, ...verifyArgs], exit: verify.status, verified: verifiedCount, errors: errorCount, timeouts: timeoutCount, durationMs: verifyDurationMs },
				audit: { argv: [DAFNY, ...auditArgs], exit: audit.status, findings: auditFindings, durationMs: auditDurationMs },
				noBypassStaticScan: { clean: bypassFindings.length === 0, findings: bypassFindings, checkedTokens: bannedPatterns.map((p) => p.name) },
				requiredRoster: { parent: REQUIRED_PARENT.length, missingParent, successor: REQUIRED_SUCCESSOR.length, missingSuccessor, witnesses: REQUIRED_SUCCESSOR_WITNESSES.length, missingWitnesses },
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
