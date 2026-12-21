// ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01
//
// Formal producer receipt for the literal-argument authority model
// (aa02c3c3c1.literal-argument-authority.dfy). Runs the repo-pinned Dafny
// verify + audit on the byte-bound model, performs the mechanical no-bypass
// static scan (no assume / axiom / disabled verification / expect / bodyless
// declaration), checks the REQUIRED P1..P6 lemma roster (plus the fold
// induction laws and the negative controls) and the REQUIRED non-vacuity
// witness roster, requires zero errors AND zero timeouts AND a clean audit, and
// writes a machine-readable receipt only when the producer actually executed
// and the model hash matches the frozen subject.
//
// Run from the repository root:
//   AA02C3C3C1_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa02c3c3c1.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa02c3c3c1.formal-verify.ts"
const MODEL = join(HERE, "aa02c3c3c1.literal-argument-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EXPECTED_MODEL_SHA256 = "ddba781cda31294e693a5662af9c7c0d5187b76dbf8971a203c0822b638c5827"

/** The REQUIRED P1..P6 lemma roster + fold induction + negative controls. */
const REQUIRED_LEMMAS: ReadonlyArray<string> = [
	// fold induction (program leaf fold)
	"FoldLeavesAuthorizedPrefix",
	"FoldLeavesAuthorizedNegative",
	"FoldLeavesAuthorizedFromAll",
	"FoldLeavesAuthorizedSingle",
	"P1_FoldAuthorizedAllLeaves",
	// P1 — literal argument interpretation is not shell syntax; no authority from
	// syntax/literal status alone
	"P1_LiteralArgumentNotShellOperator",
	"P1_MissingProvenanceKeepsShellOperatorRefusal",
	"P1_NameOpaqueKeepsShellOperatorRefusal",
	"P1_LiteralStatusAloneGrantsNoAuthority",
	"P1_HardFloorPrecedenceSurvivesLiteralConservation",
	"P1_StructuralRefusalPreserved",
	"P1_QualifiedOpaqueAutoAdmissionRequiresBoundDetermination",
	// P2 — incomplete/unavailable/stale/invalid/mismatched provenance or binding
	"P2_DynamicProvenanceRefuses",
	"P2_LegacyProtocolRefuses",
	"P2_ProvenanceLengthMismatchRefuses",
	"P2_MissingProvenanceRefuses",
	"P2_UnboundBindingBlocksPromotion",
	"P2_InvalidIdentityCannotJustifyAutomaticDecision",
	"P2_AbsentDelegationCannotJustifyAutomaticDecision",
	// P3 — truthful governing refusal / hard-deny and uncertainty precedence
	"P3_UnprovenMemberBatchGovernsTruthfully",
	"P3_HardDenyPrecedencePreserved",
	"P3_NonOpaqueAskNotPromotedByLiteralGate",
	// P4 — plan / containment / owner-task grant / revalidation conservation
	"P4_QualifiedLiteralOccurrenceConservesObligations",
	"P4_RevocationBlocksLiteralFamilyAdmission",
	"P4_OwnerSwitchBlocksLiteralFamilyAdmission",
	"P4_UnprovenLiteralOccurrenceCannotAutoAdmit",
	// P5 — completed qualified automatic occurrence: 0 manual, 1 admitted, bound terminal
	"P5_CompletedQualifiedAutomaticOccurrence",
	"P5_DuplicateAdmissionDoesNotDuplicate",
	"P5_TerminalBoundToOccurrence",
	// P6 — equivalent representations cannot amplify authority
	"P6_QuotingRepresentationDoesNotChangeClassification",
	"P6_QuotingRepresentationDoesNotAmplifyAuthority",
	"P6_PreFixQuotingRepresentationEquivalent",
	// negative controls (proof sensitivity)
	"NegativeControl_PreFixLiteralAsOperatorLoadBearing",
	"NegativeControl_UnprovenLiteralStillRefuses",
	"NegativeControl_HardFloorNotBypassedByLiteralGate",
	"NegativeControl_NonEquivalentRepresentationsDiverge",
	"NegativeControl_RevocationGuardLoadBearing",
]

/** The REQUIRED non-vacuity witness roster. */
const REQUIRED_WITNESSES: ReadonlyArray<string> = [
	"WitnessP1QualifiedLiteralFamily",
	"WitnessP2UnprovenLiteralStaysAsk",
	"WitnessP3BatchGovernsTruthfully",
	"WitnessP4QualifiedContainmentConserved",
	"WitnessP5QualifiedAutomaticOccurrence",
	"WitnessP6EquivalentQuotingRepresentation",
]
function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

const source = readFileSync(MODEL, "utf8")
const modelHash = sha256(source)
if (modelHash !== EXPECTED_MODEL_SHA256) {
	console.error(`MODEL_SHA_MISMATCH expected=${EXPECTED_MODEL_SHA256} actual=${modelHash}`)
	process.exit(1)
}

const presentLemmas = new Set([...source.matchAll(/^\s*(?:ghost\s+)?lemma\s+(\w+)/gm)].map((m) => m[1]!))
const presentWitnesses = new Set([...source.matchAll(/^method\s+(Witness\w+)/gm)].map((m) => m[1]!))
const missingLemmas = REQUIRED_LEMMAS.filter((l) => !presentLemmas.has(l))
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
	missingLemmas.length === 0 &&
	missingWitnesses.length === 0 &&
	subjectIdentityOk
console.log(`MODEL_SHA256=${modelHash}`)
console.log(`DAFNY_VERSION=${dafnyVersion}`)
console.log(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount} ERRORS=${errorCount} TIMEOUTS=${timeoutCount}`)
console.log(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings}`)
console.log(`NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`)
console.log(`LEMMA_COUNT=${lemmaCount} WITNESS_METHODS=${witnessCount}`)
console.log(
	`REQUIRED_ROSTER lemmas=${REQUIRED_LEMMAS.length} missing=${missingLemmas.length} witnesses=${REQUIRED_WITNESSES.length} missingWitnesses=${missingWitnesses.length}`,
)
if (missingLemmas.length > 0) console.log(`MISSING_LEMMAS=${missingLemmas.join(",")}`)
if (missingWitnesses.length > 0) console.log(`MISSING_WITNESSES=${missingWitnesses.join(",")}`)
console.log(`AA02C3C3C1_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

const evidenceDir = (process.env.AA02C3C3C1_EVIDENCE_OUT ?? "").trim()
if (evidenceDir.length > 0) {
	const kv = [
		`AA02C3C3C1_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`,
		`AA02C3C3C1_GATE=${GATE}`,
		`AA02C3C3C1_GATE_SHA256=${gateSha}`,
		`AA02C3C3C1_MODEL_SHA256=${modelHash}`,
		`AA02C3C3C1_DAFNY_VERSION=${dafnyVersion}`,
		`AA02C3C3C1_VERIFY_EXIT=${String(verify.status)}`,
		`AA02C3C3C1_VERIFIED=${verifiedCount}`,
		`AA02C3C3C1_ERRORS=${errorCount}`,
		`AA02C3C3C1_TIMEOUTS=${timeoutCount}`,
		`AA02C3C3C1_AUDIT_EXIT=${String(audit.status)}`,
		`AA02C3C3C1_AUDIT_FINDINGS=${auditFindings}`,
		`AA02C3C3C1_NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`,
		`AA02C3C3C1_LEMMA_COUNT=${lemmaCount}`,
		`AA02C3C3C1_WITNESS_METHOD_COUNT=${witnessCount}`,
		`AA02C3C3C1_SUBJECT_HEAD=${subjectHead}`,
		`AA02C3C3C1_SUBJECT_TREE=${subjectTree}`,
	]
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, "formal-verify-receipt.txt"), `${kv.join("\n")}\n`, "utf8")
}

const receiptPath = process.env.AA02C3C3C1_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01",
				producer: "aa02c3c3c1.formal-verify.ts",
				producerSha256: gateSha,
				model: "tools/formal-verification/verification/aa02c3c3c1.literal-argument-authority.dfy",
				modelSha256: modelHash,
				includedModels: [
					"tools/formal-verification/verification/aa02c3c2.batch-authority.dfy",
					"tools/formal-verification/verification/aa02c3c1.composed-lifecycle.dfy",
					"tools/formal-verification/verification/aa02c2.authority-conservation.dfy",
				],
				dafnyVersion,
				cwd: process.cwd(),
				verify: {
					argv: [DAFNY, ...verifyArgs],
					exit: verify.status,
					verified: verifiedCount,
					errors: errorCount,
					timeouts: timeoutCount,
					durationMs: verifyDurationMs,
				},
				audit: {
					argv: [DAFNY, ...auditArgs],
					exit: audit.status,
					findings: auditFindings,
					durationMs: auditDurationMs,
				},
				noBypassStaticScan: {
					clean: bypassFindings.length === 0,
					findings: bypassFindings,
					checkedTokens: bannedPatterns.map((p) => p.name),
				},
				requiredRoster: {
					lemmas: REQUIRED_LEMMAS.length,
					missingLemmas,
					witnesses: REQUIRED_WITNESSES.length,
					missingWitnesses,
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
