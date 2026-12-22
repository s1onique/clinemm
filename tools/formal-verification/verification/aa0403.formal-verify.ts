// ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01
//
// Formal producer receipt for the AA-04-03 Linux containment-backend model.
// Runs repo-pinned Dafny verify + audit on the model, performs the mechanical
// no-bypass static scan, requires the obligation/witness roster, and REQUIRES
// the proof-sensitivity MUTANT to FAIL verification. Writes a machine-readable
// receipt only when the producer actually executed.
//
// Run from the repository root:
//   AA0403_FORMAL_RECEIPT=<path> bun tools/formal-verification/verification/aa0403.formal-verify.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const MODEL = join(HERE, "aa0403.linux-containment-backend.dfy")
const MUTANT = join(HERE, "aa0403.mutant-containment-fallback.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"

const REQUIRED_LEMMAS: readonly string[] = [
	"H1_BackendStateConfersNoAuthority",
	"H1_AskAndDenySurviveBackendComposition",
	"H1_DiagnosticsAreInert",
	"H2_ProjectionDoesNotExpandOrLoseScope",
	"H2_UnsupportedRequirementIsRefusedNotApproximated",
	"H2_UnsupportedRequirementNeverAdmits",
	"H3_LinuxContainmentRequiresExplicitOptIn",
	"H3_UnreadyOrRejectedBackendNeverCarriesContainment",
	"H3_NoUncontainedFallback",
	"H3_FailureIsNeverSuccessfulAdmission",
	"H4_RevocationAdmitsNothing",
	"H4_DuplicateOrStaleReplayAddsNoAdmission",
	"H4_ContainmentObligationPreservedThroughDispatch",
	"H5_OsWitnessDoesNotConferAuthority",
	"H5_AbstractEquivalenceIsNotOsEnforcement",
	"NC1_BackendSelectionCannotGrantAuthority",
	"NC2_ContainmentDowngradeFallbackIsRejected",
	"NC3_UnsupportedRequirementApproximationIsRejected",
]
const REQUIRED_WITNESSES: readonly string[] = [
	"WitnessS_PositiveLinuxContained",
	"WitnessT_UnreadyOrRejectedRefused",
	"WitnessU_AskDenyAndRevocationConserved",
	"WitnessV_ProjectionConservesAndRefuses",
	"WitnessW_PlatformBoundaryAndInertWitness",
]

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

const source = readFileSync(MODEL, "utf8")
const modelHash = sha256(source)
const mutantSource = readFileSync(MUTANT, "utf8")
const mutantHash = sha256(mutantSource)

const presentLemmas = new Set<string>([...source.matchAll(/^\s*lemma\s+(\w+)/gm)].map((m) => m[1]!))
const presentWitnesses = new Set<string>([...source.matchAll(/^method\s+(Witness\w+)/gm)].map((m) => m[1]!))
const missingLemmas = REQUIRED_LEMMAS.filter((l) => !presentLemmas.has(l))
const missingWitnesses = REQUIRED_WITNESSES.filter((w) => !presentWitnesses.has(w))

function runDafny(args: readonly string[]): { status: number | null; out: string } {
	const r = spawnSync(DAFNY, [...args], { encoding: "utf8", timeout: 900_000 })
	return { status: r.status, out: `${r.stdout ?? ""}\n${r.stderr ?? ""}` }
}

const verify = runDafny(["verify", MODEL])
const vm = /(\d+) verified, (\d+) errors?/.exec(verify.out)
const verifiedCount = vm ? Number(vm[1]) : 0
const errorCount = vm ? Number(vm[2]) : -1
const timeoutCount = (verify.out.match(/timed out/gi) ?? []).length

const audit = runDafny(["audit", MODEL])
const am = /(\d+) findings?/.exec(audit.out)
const auditFindings = am ? Number(am[1]) : -1

// PROOF-SENSITIVITY: the deliberately incorrect mutant MUST fail.
const mutant = runDafny(["verify", MUTANT])
const mutantMm = /(\d+) verified, (\d+) errors?/.exec(mutant.out)
const mutantErrors = mutantMm ? Number(mutantMm[2]) : -1
const mutantRejected = mutant.status !== 0 && mutantErrors > 0

const bannedPatterns: ReadonlyArray<{ name: string; re: RegExp }> = [
	{ name: "assume", re: /\bassume\b/ },
	{ name: "axiom", re: /\{:axiom\b/ },
	{ name: "verify_false", re: /\{:verify\s+false\b/ },
	{ name: "expect", re: /\bexpect\b/ },
	{ name: "verify", re: /\{:verify\b/ },
	{ name: "bodyless", re: /^\s*(?:ghost\s+)?(?:lemma|function\s+method)\s+\w+[^=]*;\s*$/ },
]
const bypassFindings: string[] = []
for (const rawLine of source.split("\n")) {
	const line = rawLine.replace(/\/\/.*$/, "")
	for (const p of bannedPatterns) {
		if (p.re.test(line)) bypassFindings.push(`${p.name}:${line.trim()}`)
	}
}

const dafnyVersion = (spawnSync(DAFNY, ["--version"], { encoding: "utf8" }).stdout ?? "").trim()
const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}
const subjectHead = git(["rev-parse", "HEAD"])
const subjectTree = git(["rev-parse", "HEAD^{tree}"])
const subjectIdentityOk = /^[0-9a-f]{40}$/.test(subjectHead) && /^[0-9a-f]{40}$/.test(subjectTree)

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
	mutantRejected &&
	subjectIdentityOk

console.log(`MODEL_SHA256=${modelHash}`)
console.log(`MUTANT_SHA256=${mutantHash}`)
console.log(`DAFNY_VERSION=${dafnyVersion}`)
console.log(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount} ERRORS=${errorCount} TIMEOUTS=${timeoutCount}`)
console.log(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings}`)
console.log(`NO_BYPASS_STATIC_SCAN=${bypassFindings.length === 0 ? "CLEAN" : "FINDINGS"}`)
console.log(`LEMMA_COUNT=${presentLemmas.size} WITNESS_METHODS=${presentWitnesses.size}`)
console.log(
	`REQUIRED_ROSTER lemmas=${REQUIRED_LEMMAS.length} missing=${missingLemmas.length} witnesses=${REQUIRED_WITNESSES.length} missingWitnesses=${missingWitnesses.length}`,
)
console.log(`PROOF_SENSITIVITY_MUTANT=${mutantRejected ? "REJECTED_AS_REQUIRED" : "VACUOUS_MUTANT_VERIFIED"}`)
console.log(`AA0403_FORMAL_VERIFY=${pass ? "PASS" : "FAIL"}`)

const receiptPath = process.env.AA0403_FORMAL_RECEIPT
if (receiptPath) {
	writeFileSync(
		receiptPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01",
				producer: "aa0403.formal-verify.ts",
				producerSha256: sha256(readFileSync(fileURLToPath(import.meta.url), "utf8")),
				model: "tools/formal-verification/verification/aa0403.linux-containment-backend.dfy",
				modelSha256: modelHash,
				mutant: "tools/formal-verification/verification/aa0403.mutant-containment-fallback.dfy",
				mutantSha256: mutantHash,
				dafnyVersion,
				verify: {
					argv: [DAFNY, "verify", "aa0403.linux-containment-backend.dfy"],
					exit: verify.status,
					verified: verifiedCount,
					errors: errorCount,
					timeouts: timeoutCount,
				},
				audit: {
					argv: [DAFNY, "audit", "aa0403.linux-containment-backend.dfy"],
					exit: audit.status,
					findings: auditFindings,
				},
				noBypassStaticScan: { clean: bypassFindings.length === 0, findings: bypassFindings },
				requiredRoster: {
					lemmas: REQUIRED_LEMMAS.length,
					missingLemmas,
					witnesses: REQUIRED_WITNESSES.length,
					missingWitnesses,
				},
				lemmaCount: presentLemmas.size,
				witnessMethodCount: presentWitnesses.size,
				proofSensitivity: { mutantExit: mutant.status, mutantErrors, rejectedAsRequired: mutantRejected },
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
