// ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01
// ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01:
//   the model now separates task identity validity from delegation
//   applicability (F6 bounded to the production authority boundary) and the
//   frozen subject hash + F1..F7 roster follow that edit.
//
// Formal producer receipt for the bounded authority-conservation decision
// contract (aa02c2.authority-conservation.dfy). Runs the repo-pinned Dafny
// verify + audit on the byte-bound model, performs a mechanical no-bypass
// static scan (no assume / axiom / disabled verification / expect), checks the
// REQUIRED F1..F7 lemma roster and the REQUIRED non-vacuity witness roster,
// requires zero errors AND zero timeouts AND a clean audit, and writes a
// machine-readable receipt only when the producer actually executed and the
// model hash matches the frozen subject.
//
// Run from the repository root:
//   AA02C2_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa02c2.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa02c2.formal-verify.ts"
const MODEL = join(HERE, "aa02c2.authority-conservation.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EXPECTED_MODEL_SHA256 = "fc72784e242d8751878d33adbdaade06dc9c33780053ade17da13973619b01d2"

/** The REQUIRED F1..F7 + discriminator lemma roster. */
const REQUIRED_LEMMAS: ReadonlyArray<string> = [
	"F1_AuthorityNonExpansion",
	// ACT-CLINEMM-AA-02-C3 refined the C2 corollary: an opaque rendering is
	// never auto-admitted WITHOUT a complete, source-bound structured
	// determination; admission requires BOTH mode ALL and the determination.
	"F1_OpaqueNeverAutoAdmitsWithoutDetermination",
	"F1_OpaqueAutoAdmitRequiresDetermination",
	"F2_HardDenyAbsorbing",
	"F2_HardDenyAllModes",
	"F3_UnknownAuthoritySafety",
	"F4_ValidGrantPreserved",
	"F5_AdmissionSafety",
	"F6_InvalidIdentityDelegationNotApplied",
	"F6_AbsentDelegationBaseAuthority",
	"F6_ValidDelegationApplies",
	"F6_InvalidIdentityNoAutomaticAdmission",
	"F6_IdentityAndDelegationAreDistinct",
	"F7_DecisionCongruence",
	"Discriminator_LegacyOpaqueExpansion",
	"Discriminator_DeterminateGrantConserved",
	"Discriminator_ModeAllOpaqueDeterminationEquivalence",
]

/** The REQUIRED non-vacuity witness roster. */
const REQUIRED_WITNESSES: ReadonlyArray<string> = [
	"WitnessDeterminateInWorkspace",
	"WitnessOpaqueDegradesToAsk",
	"WitnessHardDenyRefused",
	"WitnessValidTaskDelegationApplies",
	"WitnessAbsentDelegationBasePolicy",
	"WitnessInvalidIdentityNotApplied",
	"WitnessExplicitApprovalResolvesAsk",
	"WitnessModeAllOpaqueQualifiedPromotion",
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

const presentLemmas = new Set(
	[...source.matchAll(/^\s*(?:ghost\s+)?lemma\s+(\w+)/gm)].map((m) => m[1]!),
)
const presentWitnesses = new Set([...source.matchAll(/^\s*method\s+(Witness\w+)/gm)].map((m) => m[1]!))
const missingLemmas = REQUIRED_LEMMAS.filter((l) => !presentLemmas.has(l))
const missingWitnesses = REQUIRED_WITNESSES.filter((w) => !presentWitnesses.has(w))

const verifyStarted = Date.now()
const verifyArgs = ["verify", MODEL]
const verify = spawnSync(DAFNY, verifyArgs, { encoding: "utf8", timeout: 600_000 })
const verifyOut = `${verify.stdout ?? ""}\n${verify.stderr ?? ""}`
const verifyMatch = /(\d+) verified, (\d+) errors?/.exec(verifyOut)
const verifiedCount = verifyMatch ? Number(verifyMatch[1]) : 0
const errorCount = verifyMatch ? Number(verifyMatch[2]) : -1
const timeoutCount = (verifyOut.match(/timed out/gi) ?? []).length
const verifyDurationMs = Date.now() - verifyStarted

const auditStarted = Date.now()
const auditArgs = ["audit", MODEL]
const audit = spawnSync(DAFNY, auditArgs, { encoding: "utf8", timeout: 600_000 })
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
const witnessCount = (source.match(/^\s*method\s+Witness\w+/gm) ?? []).length

const version = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const dafnyVersion = (version.stdout ?? "").toString().trim()

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}
const subjectHead = git(["rev-parse", "HEAD"])
const subjectTree = git(["rev-parse", "HEAD^{tree}"])
const expectedHead = (process.env.AA02C2_EXPECTED_SUBJECT_HEAD ?? "").trim()
const expectedTree = (process.env.AA02C2_EXPECTED_SUBJECT_TREE ?? "").trim()
// Subject identity is RECORDED for the receipt; the committed subject is checked
// at settlement. A dirty tracked tree does NOT fail the proof itself.
const subjectIdentityOk =
	/^[0-9a-f]{40}$/.test(subjectHead) &&
	/^[0-9a-f]{40}$/.test(subjectTree) &&
	!/^0+$/.test(subjectHead) &&
	!/^0+$/.test(subjectTree) &&
	(expectedHead.length === 0 || expectedHead === subjectHead) &&
	(expectedTree.length === 0 || expectedTree === subjectTree)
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
console.log(`AA02C2_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

const evidenceDir = (process.env.AA02C2_EVIDENCE_OUT ?? "").trim()
if (evidenceDir.length > 0) {
	const kv = [
		`AA02C2_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`,
		`AA02C2_GATE=${GATE}`,
		`AA02C2_GATE_SHA256=${gateSha}`,
		`AA02C2_MODEL_SHA256=${modelHash}`,
		`AA02C2_DAFNY_VERSION=${dafnyVersion}`,
		`AA02C2_VERIFY_EXIT=${String(verify.status)}`,
		`AA02C2_VERIFIED=${verifiedCount}`,
		`AA02C2_ERRORS=${errorCount}`,
		`AA02C2_TIMEOUTS=${timeoutCount}`,
		`AA02C2_AUDIT_EXIT=${String(audit.status)}`,
		`AA02C2_AUDIT_FINDINGS=${auditFindings}`,
		`AA02C2_NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`,
		`AA02C2_LEMMA_COUNT=${lemmaCount}`,
		`AA02C2_WITNESS_METHOD_COUNT=${witnessCount}`,
		`AA02C2_SUBJECT_HEAD=${subjectHead}`,
		`AA02C2_SUBJECT_TREE=${subjectTree}`,
	]
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, "formal-verify-receipt.txt"), `${kv.join("\n")}\n`, "utf8")
}

const receiptPath = process.env.AA02C2_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01 + ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01",
				producer: "aa02c2.formal-verify.ts",
				producerSha256: gateSha,
				model: "tools/formal-verification/verification/aa02c2.authority-conservation.dfy",
				modelSha256: modelHash,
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
