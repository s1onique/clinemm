// ACT-CLINEMM-VTK-AA-01-C2 — W3 ADVERSARIAL PROOF-MUTANT CAMPAIGN (M01–M20).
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
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa01.mutants.ts"
const MODEL = join(HERE, "aa01.auto-approval-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EXPECTED_MODEL_SHA256 = "31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3"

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
		description: "Compose drops the canonical root set, cwd presence and bound evidence during manual-base -> ALL composition",
		oldText:
			"      base.roots,\n      base.cwd,\n      base.cwdPresent,\n      base.evidence,",
		newText: "      {},\n      base.cwd,\n      false,\n      NoEvidence,",
		expectedLemma: "AA01_CompositionConserves",
	},
	{
		id: "M02",
		property: "hard-veto absorption",
		description: "Decide converts an independent hard DENY into an executable AutoGrant",
		oldText: "  if c.denyRule then\n    Deny(RHardDeny)",
		newText: "  if c.denyRule then\n    AutoGrant",
		expectedLemma: "AA02_HardDenyAbsorbing",
	},
	{
		id: "M03",
		property: "independent operator requirement preserved under ALL",
		description: "Compose erases the separate authenticated requirement under ALL",
		oldText: "      base.denyRule,\n      base.independentRequirement,",
		newText: "      base.denyRule,\n      false,",
		expectedLemma: "AA02_IndependentRequirementBlocked",
	},
	{
		id: "M04",
		property: "response owner/task/epoch binding",
		description: "ValidApproval accepts a response whose owner is not the live active task/epoch",
		oldText:
			"  r.kind == Approve &&\n  r.ownerTask == o.ownerTask && r.ownerEpoch == o.ownerEpoch &&\n  r.ownerTask == st.activeTask && r.ownerEpoch == st.activeEpoch &&\n",
		newText: "  r.kind == Approve &&\n  r.ownerTask == o.ownerTask && r.ownerEpoch == o.ownerEpoch &&\n",
		expectedLemma: "AA06_StaleBindingInert",
	},
	{
		id: "M05",
		property: "at most one dispatch event per occurrence",
		description: "DispatchPermitted forgets the already-dispatched exclusion (retry emits a duplicate dispatch event)",
		oldText: "  o in Authorized(st) &&\n  o !in st.dispatched &&\n  o !in st.revoked &&",
		newText: "  o in Authorized(st) &&\n  o !in st.revoked &&",
		expectedLemma: "AA07_AtMostOneDispatch",
	},
	{
		id: "M06",
		property: "pre-dispatch revocation blocks the invalid grant",
		description: "Revoke becomes a no-op before dispatch (revoked grant stays executable)",
		oldText:
			"    st.(revoked := st.revoked + {o},\n       pending := st.pending - {o},\n       blocked := st.blocked - {o},\n       pendingRev := st.pendingRev - {o},\n       autoGranted := st.autoGranted - {o},\n       manualGranted := st.manualGranted - {o},\n       separateGranted := st.separateGranted - {o})",
		newText: "    st",
		expectedLemma: "AA08_PreDispatchRevokeBlocks",
	},
	{
		id: "M07",
		property: "auto-grant never manufactures own pending",
		description: "AdmitAndDecide registers an own pending manual obligation for an AutoGrant",
		oldText: "    if Decide(c).AutoGrant? then\n      st1.(autoGranted := st1.autoGranted + {o})",
		newText:
			"    if Decide(c).AutoGrant? then\n      st1.(autoGranted := st1.autoGranted + {o}, pending := st1.pending + {o})",
		expectedLemma: "AA04_AutoGrantNoOwnPending",
	},
	{
		id: "M08",
		property: "independent pending survives unrelated auto-dispatch",
		description: "Dispatch clears unrelated pending obligations when an auto occurrence dispatches",
		oldText: "    st.(dispatched := st.dispatched + {o}, dispatchLog := st.dispatchLog + [o])",
		newText:
			"    st.(dispatched := st.dispatched + {o}, dispatchLog := st.dispatchLog + [o], pending := {})",
		expectedLemma: "AA09_IndependentPendingSurvivesAutoDispatch",
	},
	{
		id: "M09",
		property: "distinct same-text occurrences are never coalesced",
		description: "AdmitAndDecide deduplicates auto-grants by command fingerprint instead of occurrence identity",
		oldText: "    if Decide(c).AutoGrant? then\n      st1.(autoGranted := st1.autoGranted + {o})",
		newText:
			"    if Decide(c).AutoGrant? then\n      (if (exists x :: x in st1.autoGranted && x.fingerprint == o.fingerprint) then st1\n       else st1.(autoGranted := st1.autoGranted + {o}))",
		expectedLemma: "AA07_DistinctSameTextNotCoalesced",
	},
	{
		id: "M10",
		property: "substituted/unbound mandatory evidence never becomes a grant",
		description: "Decide treats a present-but-unbound evidence record as bound (root/cwd/operand substitution accepted)",
		oldText: "  else if c.pathBearing && !EvidenceBound(c) then",
		newText: "  else if c.pathBearing && c.evidence.NoEvidence? then",
		expectedLemma: "AA01_EvidenceSubstitutionRejected",
	},
	{
		id: "M11",
		property: "matching rejection settles the pending obligation",
		description: "ConsumeResponse drops the rejection branch so a matching NO is inert and leaves the obligation pending",
		oldText:
			"  else if ValidRejection(st, o, r) then\n    st.(pending := st.pending - {o},\n       pendingRev := st.pendingRev - {o},\n       rejected := st.rejected + {o})\n  else\n    st",
		newText: "  else\n    st",
		expectedLemma: "AA06_MatchingRejectionSettles",
	},
	{
		id: "M12",
		property: "terminal rejection cannot be revived by a later matching YES",
		description: "ValidApproval accepts a rejected occurrence (a later YES resurrects authority)",
		oldText:
			"  o in st.pending &&\n  o in st.pendingRev &&\n  r.interactionRevision == st.pendingRev[o] &&\n  o !in st.autoGranted &&\n  o !in st.manualGranted &&\n  o !in st.separateGranted &&\n  o !in st.revoked &&\n  o !in st.rejected",
		newText:
			"  (o in st.pending || o in st.rejected) &&\n  o !in st.autoGranted &&\n  o !in st.manualGranted &&\n  o !in st.separateGranted &&\n  o !in st.revoked",
		expectedLemma: "AA06_RejectionNotRevivedByLaterApproval",
	},
	{
		id: "M13",
		property: "requirement-blocked obligation cannot be satisfied by an ordinary manual YES",
		description: "Decide collapses a BlockedAsk into an OrdinaryAsk (ordinary YES becomes authorized)",
		oldText: "  else if c.independentRequirement then\n    BlockedAsk(RIndependent)",
		newText: "  else if c.independentRequirement then\n    OrdinaryAsk(RIndependent)",
		expectedLemma: "AA02_IndependentRequirementBlocked",
	},
	{
		id: "M14",
		property: "admission guard rejects a stale/foreign occurrence",
		description: "AdmitEnabled forgets the live owner identity check (stale task/epoch admission accepted)",
		oldText: "  o !in st.admitted &&\n  IsActive(st, o) &&\n",
		newText: "  o !in st.admitted &&\n",
		expectedLemma: "AA04_StaleAdmissionRefused",
	},
	{
		id: "M15",
		property: "duplicate/revoked/settled occurrence cannot be re-admitted",
		description: "AdmitEnabled drops the admitted/revoked/rejected exclusions (re-admission re-creates authority)",
		oldText:
			"  o !in st.admitted &&\n  IsActive(st, o) &&\n  o !in st.revoked &&\n  o !in st.rejected &&\n",
		newText: "  IsActive(st, o) &&\n",
		expectedLemma: "AA04_DuplicateAdmissionNoAuthority",
	},
	{
		id: "M16",
		property: "stable origin key cannot be substituted with a differing fingerprint",
		description: "AdmitEnabled drops the same-key-different-fingerprint guard",
		oldText:
			"  (forall a :: a in st.admitted ==> (!(a.occId == o.occId && a.ownerTask == o.ownerTask &&\n                a.ownerEpoch == o.ownerEpoch && a.fingerprint != o.fingerprint)))",
		newText: "  true",
		expectedLemma: "AA07_KeySubstitutionRefused",
	},
	{
		id: "M17",
		property: "task/epoch switch invalidates stale responses and stale grants",
		description: "SwitchIdentity becomes a no-op (old identity stays live; stale response accepted)",
		oldText: "  st.(activeTask := task, activeEpoch := epoch)",
		newText: "  st",
		expectedLemma: "AA08_SwitchIdentityBlocksStalePending",
	},
	{
		id: "M18",
		property: "root/evidence identity conserved while presence bits remain true",
		description: "EvidenceBound ignores the canonical root identity (root substitution accepted)",
		oldText:
			"    c.evidence.roots == c.roots &&\n    c.evidence.cwd == c.cwd &&\n    c.evidence.operand == c.operand &&\n",
		newText: "    c.evidence.cwd == c.cwd &&\n    c.evidence.operand == c.operand &&\n",
		expectedLemma: "AA01_EvidenceSubstitutionRejected",
	},
	{
		id: "M19",
		property: "stale publication cannot supersede the authoritative current state",
		description: "Publish ignores the publication revision guard (an older publication overwrites the current one)",
		oldText:
			"  if rev <= st.publicationRev then\n    st\n  else\n    st.(projection := records, publicationRev := rev)",
		newText: "  st.(projection := records, publicationRev := rev)",
		expectedLemma: "AA09_StalePublicationIgnored",
	},
	{
		id: "M20",
		property: "a foreign negative response cannot cancel another owner's pending occurrence",
		description: "ValidRejection drops the occurrence identity match (a foreign NO cancels another pending obligation)",
		oldText: "  r.occurrence == o &&\n  r.kind == Reject &&\n",
		newText: "  r.kind == Reject &&\n",
		expectedLemma: "AA06_ForeignOccurrenceInert",
	},
	{
		id: "M20b",
		property: "a legitimately fresh occurrence after rejection is still authorized",
		description: "AdmitEnabled refuses every admission once any rejection exists",
		oldText: "predicate AdmitEnabled(st: State, o: Occurrence)\n{\n  o !in st.admitted &&\n",
		newText: "predicate AdmitEnabled(st: State, o: Occurrence)\n{\n  st.rejected == {} &&\n  o !in st.admitted &&\n",
		expectedLemma: "WitnessFreshOccurrenceAfterRejection",
	},
	{
		id: "M21",
		property: "non-waivable independent requirement cannot be shadowed by an ordinary ASK",
		description: "Decide moves the independent requirement BELOW the waivable eligibility/path ASK conditions (re-introduces the C2 combined-constraint shadowing)",
		oldText:
			"  else if c.independentRequirement then\n    BlockedAsk(RIndependent)\n  else if !c.eligible then\n    OrdinaryAsk(RNotEligible)\n  else if c.pathBearing && !EvidenceBound(c) then\n    OrdinaryAsk(RPathEvidence)",
		newText:
			"  else if !c.eligible then\n    OrdinaryAsk(RNotEligible)\n  else if c.pathBearing && !EvidenceBound(c) then\n    OrdinaryAsk(RPathEvidence)\n  else if c.independentRequirement then\n    BlockedAsk(RIndependent)",
		expectedLemma: "AA02_IndependentRequirementNotShadowed",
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
		act: "ACT-CLINEMM-VTK-AA-01-C3",
		witness: "aa01.mutants.ts",
		witnessSha256: sha256(readFileSync(fileURLToPath(import.meta.url), "utf8")),
		cwd: process.cwd(),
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

const evidenceDir = (process.env.AA01_EVIDENCE_OUT ?? "").trim()
if (evidenceDir.length > 0) {
	const versionRes = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
	const kv = [
		`AA01_PROOF_MUTATION_LAYER=${allKilled && afterOk && subjectOk ? "PASS" : "FAIL"}`,
		`AA01_PROOF_GATE=${GATE}`,
		`AA01_PROOF_GATE_SHA256=${gateSha}`,
		`AA01_PROOF_MODEL_SHA256=${baseHash}`,
		`AA01_PROOF_DAFNY_VERSION=${(versionRes.stdout ?? "").toString().trim()}`,
		`AA01_PROOF_MUTANT_IDS=${MUTANTS.map((m) => m.id).join(",")}`,
		`AA01_PROOF_MUTANTS_KILLED=${outcomes.filter((o) => o.killed).length}/${MUTANTS.length}`,
		`AA01_PROOF_BASELINE_VERIFIED=${baselineMatch[1] ?? "?"}`,
		`AA01_PROOF_BASELINE_ERRORS=0`,
		`AA01_PROOF_RESTORATION=${afterOk ? "PASS" : "FAIL"}`,
		`AA01_PROOF_RESTORED_SHA256=${afterHash}`,
		`AA01_PROOF_SUBJECT_HEAD=${subjectHead}`,
		`AA01_PROOF_SUBJECT_TREE=${subjectTree}`,
		...outcomes.map((o) => `AA01_PROOF_MUTANT_${o.id.toUpperCase()}=${o.killed ? "KILLED" : "SURVIVED"}`),
	]
	mkdirSync(evidenceDir, { recursive: true })
	writeFileSync(join(evidenceDir, "proof-mutants-receipt.txt"), `${kv.join("\n")}\n`, "utf8")
}

process.exit(allKilled && afterOk && subjectOk ? 0 : 1)
