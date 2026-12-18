// ACT-CLINEMM-VTK-AA-01-C1 — W3 ADVERSARIAL PROOF-MUTANT CAMPAIGN (M01–M10).
//
// Each mutant applies ONE textual mutation to a DISPOSABLE COPY of the
// byte-conserved model (the source model is never mutated) and requires Dafny
// to REJECT the named lemma with a RECOGNIZED PROOF FAILURE (exit 4, a
// `could not be proved` / `Error` diagnostic inside the named filtered lemma —
// never a parse/resolution failure, never a timeout). The pristine model is
// verified before and after the campaign and its SHA-256 is required to match
// the expected subject hash.
//
// Run from the repository root (pinned Dafny on PATH):
//   bun tools/formal-verification/verification/aa01.mutants.ts
// Optional machine-readable receipt:
//   AA01_MUTANTS_RECEIPT=<path> bun tools/formal-verification/verification/aa01.mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = join(HERE, "aa01.auto-approval-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EXPECTED_MODEL_SHA256 = "7019919eb296bfcfc2041d155b853a68664e6184f81e7de823bb2fa8f6b15766"

interface ProofMutant {
	readonly id: string
	readonly property: string
	readonly description: string
	readonly oldText: string
	readonly newText: string
	readonly expectedLemma: string
}

const MUTANTS: readonly ProofMutant[] = [
	{
		id: "M01",
		property: "authority-context conservation (ALL composition)",
		description: "Compose drops workspace roots + path evidence during manual-base -> ALL composition",
		oldText:
			"      base.workspaceRootsPresent,\n      base.cwdPresent,\n      base.pathEvidence,\n      base.pathBearing,",
		newText: "      false,\n      base.cwdPresent,\n      Missing,\n      base.pathBearing,",
		expectedLemma: "AA01_CompositionConserves",
	},
	{
		id: "M02",
		property: "hard-veto absorption",
		description: "Decide converts an independent hard DENY into an executable AutoGrant",
		oldText: "  if c.denyRule then Deny",
		newText: "  if c.denyRule then AutoGrant",
		expectedLemma: "AA02_HardDenyAbsorbing",
	},
	{
		id: "M03",
		property: "independent operator requirement preserved under ALL",
		description: "Compose erases the separate operator requirement under ALL",
		oldText: "      base.denyRule,\n      base.independentRequirement,",
		newText: "      base.denyRule,\n      false,",
		expectedLemma: "AA02_IndependentRequirementPreserved",
	},
	{
		id: "M04",
		property: "response owner/task/epoch binding",
		description: "ValidResponse accepts a response whose owner is not the live active task/epoch",
		oldText: "  r.ownerTask == st.activeTask && r.ownerEpoch == st.activeEpoch &&\n",
		newText: "",
		expectedLemma: "AA06_StaleBindingInert",
	},
	{
		id: "M05",
		property: "at most one dispatch per occurrence",
		description: "DispatchPermitted forgets the already-dispatched exclusion (retry double-dispatch)",
		oldText: "  o !in st.dispatched &&\n  o !in st.revoked &&",
		newText: "  o !in st.revoked &&",
		expectedLemma: "AA07_AtMostOneDispatch",
	},
	{
		id: "M06",
		property: "pre-dispatch revocation blocks the invalid grant",
		description: "Revoke becomes a no-op before dispatch (revoked grant stays executable)",
		oldText:
			"    st.(revoked := st.revoked + {o},\n       pending := st.pending - {o},\n       autoGranted := st.autoGranted - {o},\n       manualGranted := st.manualGranted - {o})",
		newText: "    st",
		expectedLemma: "AA08_PreDispatchRevokeBlocks",
	},
	{
		id: "M07",
		property: "auto-grant never manufactures own pending",
		description: "AdmitAndDecide registers an own pending manual obligation for an AutoGrant",
		oldText: "  if Decide(c) == AutoGrant then\n    st1.(autoGranted := st1.autoGranted + {o})",
		newText:
			"  if Decide(c) == AutoGrant then\n    st1.(autoGranted := st1.autoGranted + {o}, pending := st1.pending + {o})",
		expectedLemma: "AA04_AutoGrantNoOwnPending",
	},
	{
		id: "M08",
		property: "independent pending survives unrelated auto-dispatch",
		description: "Dispatch clears unrelated pending obligations when an auto occurrence dispatches",
		oldText: "    st.(dispatched := st.dispatched + {o})",
		newText: "    st.(dispatched := st.dispatched + {o}, pending := {})",
		expectedLemma: "AA09_IndependentPendingSurvivesAutoDispatch",
	},
	{
		id: "M09",
		property: "distinct same-text occurrences are never coalesced",
		description: "AdmitAndDecide deduplicates auto-grants by command text instead of occurrence identity",
		oldText: "  if Decide(c) == AutoGrant then\n    st1.(autoGranted := st1.autoGranted + {o})",
		newText:
			"  if Decide(c) == AutoGrant then\n    (if (exists x :: x in st1.autoGranted && x.text == o.text) then st1\n     else st1.(autoGranted := st1.autoGranted + {o}))",
		expectedLemma: "AA07_DistinctSameTextNotCoalesced",
	},
	{
		id: "M10",
		property: "invalid/unknown mandatory facts never become a grant",
		description: "Decide accepts Missing path evidence as present on the path-bearing gate",
		oldText:
			"  else if c.pathBearing && (c.pathEvidence != Present || !c.workspaceRootsPresent || !c.cwdPresent) then",
		newText:
			"  else if c.pathBearing && (c.pathEvidence == Invalid || !c.workspaceRootsPresent || !c.cwdPresent) then",
		expectedLemma: "AA01_MissingEvidenceNeverGrants",
	},
]

interface RunResult {
	readonly status: number | null
	readonly stdout: string
	readonly stderr: string
	readonly durationMs: number
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function runDafny(args: readonly string[]): RunResult {
	const started = Date.now()
	const res = spawnSync(DAFNY, [...args], { encoding: "utf8", timeout: 600_000 })
	return {
		status: res.status,
		stdout: res.stdout ?? "",
		stderr: res.stderr ?? "",
		durationMs: Date.now() - started,
	}
}

interface MutantOutcome {
	readonly id: string
	readonly property: string
	readonly expectedLemma: string
	readonly killed: boolean
	readonly reason: string
	readonly command: string
}

const baseSource = readFileSync(MODEL, "utf8")
const baseHash = sha256(baseSource)
if (baseHash !== EXPECTED_MODEL_SHA256) {
	console.error(`BASELINE_SHA_MISMATCH expected=${EXPECTED_MODEL_SHA256} actual=${baseHash}`)
	process.exit(1)
}

const baseline = runDafny(["verify", MODEL])
const baselineOut = `${baseline.stdout}\n${baseline.stderr}`
const baselineMatch = /(\d+) verified, (\d+) errors?/.exec(baselineOut)
if (baseline.status !== 0 || !baselineMatch || Number(baselineMatch[2]) !== 0) {
	console.error(`BASELINE_VERIFY_FAILED status=${baseline.status}`)
	console.error(baselineOut.slice(-2000))
	process.exit(1)
}
console.log(`BASELINE_VERIFY=PASS verified=${baselineMatch[1]} errors=0 sha256=${baseHash}`)

const workDir = mkdtempSync(join(tmpdir(), "aa01-mutants-"))
const outcomes: MutantOutcome[] = []
try {
	for (const mutant of MUTANTS) {
		const occurrences = baseSource.split(mutant.oldText).length - 1
		if (occurrences !== 1) {
			outcomes.push({
				id: mutant.id,
				property: mutant.property,
				expectedLemma: mutant.expectedLemma,
				killed: false,
				reason: `mutation target matched ${occurrences} times (expected exactly 1)`,
				command: "n/a",
			})
			console.log(`MUTANT ${mutant.id} ERROR target-not-unique matches=${occurrences}`)
			continue
		}
		const mutantSource = baseSource.replace(mutant.oldText, mutant.newText)
		const mutantPath = join(workDir, `${mutant.id}.dfy`)
		writeFileSync(mutantPath, mutantSource, "utf8")
		const args = ["verify", `--filter-symbol=${mutant.expectedLemma}.`, mutantPath]
		const res = runDafny(args)
		const out = `${res.stdout}\n${res.stderr}`
		const parseOrResolution =
			/unexpected token|parser error|resolution error|type error|Duplicate declaration/i.test(out)
		const proofFailure = /could not be proved|assertion might not hold/i.test(out)
		const errorMatch = /(\d+) verified, (\d+) errors?/.exec(out)
		const errorCount = errorMatch ? Number(errorMatch[2]) : 0
		const timeout = res.status === null || /timed out/i.test(out)
		const killed =
			res.status === 4 && errorCount >= 1 && proofFailure && !parseOrResolution && !timeout
		const reason = killed
			? `proof_failed expectedLemma=${mutant.expectedLemma} errors=${errorCount} status=4`
			: `not_killed status=${String(res.status)} errors=${errorCount} parseOrResolution=${parseOrResolution} timeout=${String(timeout)}`
		outcomes.push({
			id: mutant.id,
			property: mutant.property,
			expectedLemma: mutant.expectedLemma,
			killed,
			reason,
			command: `${DAFNY} ${args.join(" ")}`,
		})
		console.log(`MUTANT ${mutant.id} ${killed ? "KILLED" : "SURVIVED"} ${reason}`)
	}
} finally {
	rmSync(workDir, { recursive: true, force: true })
}

const afterSource = readFileSync(MODEL, "utf8")
const afterHash = sha256(afterSource)
const restorationOk = afterHash === baseHash
const afterBaseline = runDafny(["verify", MODEL])
const afterOut = `${afterBaseline.stdout}\n${afterBaseline.stderr}`
const afterMatch = /(\d+) verified, (\d+) errors?/.exec(afterOut)
const afterOk =
	afterBaseline.status === 0 && !!afterMatch && Number(afterMatch[2]) === 0 && restorationOk
console.log(
	`RESTORATION ${afterOk ? "PASS" : "FAIL"} sha256=${afterHash} verified=${afterMatch?.[1] ?? "?"} errors=${afterMatch?.[2] ?? "?"}`,
)

const allKilled = outcomes.length === MUTANTS.length && outcomes.every((o) => o.killed)
const receiptPath = process.env.AA01_MUTANTS_RECEIPT
if (receiptPath) {
	const versionRes = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
	const receipt = {
		act: "ACT-CLINEMM-VTK-AA-01-C1",
		witness: "aa01.mutants.ts",
		model: "tools/formal-verification/verification/aa01.auto-approval-authority.dfy",
		modelSha256: baseHash,
		dafnyVersion: (versionRes.stdout ?? "").toString().trim(),
		baseline: {
			verified: Number(baselineMatch[1]),
			errors: 0,
			exit: baseline.status,
		},
		restoration: { sha256: afterHash, ok: afterOk },
		mutants: outcomes,
		allKilled,
	}
	writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
}

console.log(
	`AA01_PROOF_MUTANTS=${allKilled && afterOk ? "PASS" : "FAIL"} killed=${outcomes.filter((o) => o.killed).length}/${MUTANTS.length}`,
)
process.exit(allKilled && afterOk ? 0 : 1)
