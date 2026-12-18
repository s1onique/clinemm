// ACT-CLINEMM-VTK-AA-01-C2 — formal producer receipt for the REFINED AA-01 model.
//
// Runs the repo-pinned Dafny verify + audit on the byte-bound model, performs
// a mechanical no-bypass static scan (no assume / axiom / disabled verification
// / expect), checks the REQUIRED theorem roster and the REQUIRED non-vacuity
// witness roster, requires zero errors AND zero timeouts AND a clean audit, and
// writes a machine-readable receipt only when the producer actually executed
// and the model hash matches the frozen C2 subject.
//
// Run from the repository root:
//   AA01_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa01.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa01.formal-verify.ts"
const MODEL = join(HERE, "aa01.auto-approval-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EXPECTED_MODEL_SHA256 = "31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3"

/** The AA01–AA10 + trace theorem roster that MUST be present (C2 contract). */
const REQUIRED_LEMMAS: ReadonlyArray<string> = [
	// AA01 context / composition / evidence identity
	"AA01_CompositionConserves",
	"AA01_EvidenceConserved",
	"AA01_AutoGrantUnderValidAll",
	"AA01_StaleOverrideNoAuthority",
	"AA01_ManualBaseAsks",
	"AA01_EvidenceNotBoundNeverGrants",
	"AA01_EvidenceSubstitutionRejected",
	"AA01_NoEvidenceFabrication",
	"AA01_ModelHintCannotDefeatAll",
	"AA01_ModelHintEscalates",
	// AA02 hard deny / blocked requirement / separate authority
	"AA02_HardDenyAbsorbing",
	"AA02_IndependentRequirementBlocked",
	"AA02_DenyNotGrantable",
	"AA02_MissingMandatoryNotGrantable",
	"AA02_BlockedAskRecordsBlocked",
	"AA02_OrdinaryApprovalCannotSatisfyBlocked",
	"AA02_BlockedOrdinaryYesTraceNeverDispatches",
	"AA02_SeparateAuthoritySatisfiesBlocked",
	"AA02_IndependentRequirementNotShadowed",
	"ResidualDecisionIsOrdinaryOrAuto",
	"AA02_CombinedConstraintOrdinaryYesNeverDispatches",
	// AA03 ordinary pending / approval / rejection
	"AA03_OrdinaryManualIsAsk",
	"AA03_ManualCreatesOwnedPending",
	"AA03_ValidApprovalGrants",
	// AA04 admission guards / duplicate admission
	"AA04_AutoGrantNoOwnPending",
	"AA04_DenyRecordsNothing",
	"AA04_DuplicateAdmissionNoAuthority",
	"AA04_StaleAdmissionRefused",
	// AA05 dispatch requires grant
	"AA05_DispatchRequiresValidGrant",
	"AA05_NoGrantNoDispatch",
	// AA06 responses inert / rejection settlement / no revival
	"AA06_MatchingRejectionSettles",
	"AA06_RejectionNotRevivedByLaterApproval",
	"AA06_InvalidResponseInert",
	"AA06_NonAnswerLeavesPendingOpen",
	"AA06_ForeignOccurrenceInert",
	"AA06_StaleBindingInert",
	"AA06_StaleRevisionInert",
	"AA06_ForeignOrStaleRejectionDoesNotCancelPending",
	// AA07 dispatch cardinality / identity / same-text distinctness
	"AA07_KeySubstitutionRefused",
	"AA07_AtMostOneDispatch",
	"AA07_DuplicateAttemptEmitsNoNewEvent",
	"AA07_DistinctSameTextNotCoalesced",
	// AA08 revocation / identity switch
	"AA08_PreDispatchRevokeBlocks",
	"AA08_PreDispatchRevokeClearsPending",
	"AA08_PostDispatchRevokeKeepsDispatch",
	"AA08_RevokedCannotBeReAdmitted",
	"AA08_RejectedCannotBeReAdmitted",
	"AA08_SwitchIdentityBlocksStalePending",
	// AA09 projection / publication
	"AA09_ProjectionIsOwnedPending",
	"AA09_AutoGrantNoProjectedOwnPending",
	"AA09_IndependentPendingSurvivesForeignResponse",
	"AA09_IndependentPendingSurvivesAutoDispatch",
	"AA09_StalePublicationIgnored",
	"AA09_PublicationNeverGrants",
	"AA09_ProjectionConfersNoAuthority",
	// AA10 conditional progress
	"AA10_AutoGrantEnablesDispatch",
	"AA10_DispatchNeedsNoResponse",
	"AA10_ManualApprovalEnablesDispatch",
	// total guarded transition / trace invariant composition
	"InitSatisfiesValid",
	"AdmitRefusedIsNoOp",
	"AdmitPreservesValid",
	"ConsumePreservesValid",
	"SeparatePreservesValid",
	"DispatchPreservesValid",
	"RevokePreservesValid",
	"SwitchIdentityPreservesValid",
	"StepPreservesValid",
	"TracePreservesValid",
	"TraceFromInitialSatisfiesValid",
	"TraceDispatchEventsCarryGrants",
	"TraceDispatchLogAtMostOnePerOccurrence",
	"TraceNoDuplicateDispatchEvent",
	"TraceRejectedOrRevokedNeverDispatches",
]

/** The REQUIRED non-vacuity witness roster (C2 contract). */
const REQUIRED_WITNESSES: ReadonlyArray<string> = [
	"WitnessAutoGrant",
	"WitnessManualWait",
	"WitnessManualApprovalDispatch",
	"WitnessDeny",
	"WitnessPreDispatchRevoke",
	"WitnessRejectionSettlement",
	"WitnessForeignRejectionDoesNotCancelPending",
	"WitnessBlockedRequirementOrdinaryYes",
	"WitnessRequirementSatisfiedSeparately",
	"WitnessSeparateAuthorityResidualOrdinaryNeedsApproval",
	"WitnessCombinedConstraintBlocked",
	"WitnessInvalidAdmissionAfterRevocation",
	"WitnessStaleTaskSwitch",
	"WitnessEqualTextDistinctDispatchEvents",
	"WitnessEvidenceSubstitutionRefused",
	"WitnessIndependentPendingSurvivesDispatch",
	"WitnessHardDenyNoDispatch",
	"WitnessFreshOccurrenceAfterRejection",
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
const trackedDirty = git(["status", "--porcelain", "--untracked-files=no"])
const expectedHead = (process.env.AA01_EXPECTED_SUBJECT_HEAD ?? "").trim()
const expectedTree = (process.env.AA01_EXPECTED_SUBJECT_TREE ?? "").trim()
const subjectOk =
	/^[0-9a-f]{40}$/.test(subjectHead) &&
	/^[0-9a-f]{40}$/.test(subjectTree) &&
	!/^0+$/.test(subjectHead) &&
	!/^0+$/.test(subjectTree) &&
	trackedDirty.length === 0 &&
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
	subjectOk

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
console.log(`AA01_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

// Canonical KEY=VALUE receipt for the registered VTK-AA target gate. It binds
// the exact committed subject, the frozen model, the producer bytes, the
// toolchain and the required lemma/witness rosters. Written ONLY into the
// invocation-owned evidence directory when AA01_EVIDENCE_OUT is set.
const evidenceDir = (process.env.AA01_EVIDENCE_OUT ?? "").trim()
if (evidenceDir.length > 0) {
	const kv = [
		`AA01_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`,
		`AA01_GATE=${GATE}`,
		`AA01_GATE_SHA256=${gateSha}`,
		`AA01_MODEL_SHA256=${modelHash}`,
		`AA01_DAFNY_VERSION=${dafnyVersion}`,
		`AA01_VERIFY_EXIT=${String(verify.status)}`,
		`AA01_VERIFIED=${verifiedCount}`,
		`AA01_ERRORS=${errorCount}`,
		`AA01_TIMEOUTS=${timeoutCount}`,
		`AA01_AUDIT_EXIT=${String(audit.status)}`,
		`AA01_AUDIT_FINDINGS=${auditFindings}`,
		`AA01_NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`,
		`AA01_REQUIRED_LEMMAS=${REQUIRED_LEMMAS.length}`,
		`AA01_MISSING_LEMMAS=${missingLemmas.length}`,
		`AA01_REQUIRED_WITNESSES=${REQUIRED_WITNESSES.length}`,
		`AA01_MISSING_WITNESSES=${missingWitnesses.length}`,
		`AA01_LEMMA_COUNT=${lemmaCount}`,
		`AA01_WITNESS_METHOD_COUNT=${witnessCount}`,
		`AA01_SUBJECT_HEAD=${subjectHead}`,
		`AA01_SUBJECT_TREE=${subjectTree}`,
	]
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, "formal-verify-receipt.txt"), `${kv.join("\n")}\n`, "utf8")
}

const receiptPath = process.env.AA01_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-VTK-AA-01-C3",
				producer: "aa01.formal-verify.ts",
				producerSha256: sha256(readFileSync(fileURLToPath(import.meta.url), "utf8")),
				model: "tools/formal-verification/verification/aa01.auto-approval-authority.dfy",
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
