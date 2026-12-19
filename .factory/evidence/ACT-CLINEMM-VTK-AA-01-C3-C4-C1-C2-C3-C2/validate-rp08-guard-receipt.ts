/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2 — SCOPE-LOCAL validator for the
 * RP-08 (M08) VERIFIED_ACTUAL_GUARD receipt.
 *
 * Run from the repository root:
 *   bun .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2/validate-rp08-guard-receipt.ts
 *
 * Validates the receipt against the INDEPENDENT expected case set and the
 * actual bytes on disk (never against the receipt's own claims alone). It is a
 * local evidence validator, not a general framework and not a canonical machine
 * join: a PASS here does NOT satisfy the canonical AA01 gate.
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const sha256 = (p: string): string => createHash("sha256").update(readFileSync(p)).digest("hex")

const EXPECTED_CASE_IDS = ["RP08-1", "RP08-2"] as const
const EXPECTED_ASSERTIONS = [
	"RP08_OWNED_PENDING_IDENTITY_CONSERVED",
	"RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION",
	"RP08_OWNED_M_SETTLEMENT_CARDINALITY",
	"RP08_FRESH_POST_SETTLEMENT_ADMISSION",
] as const

const errors: string[] = []
const fail = (msg: string): void => {
	errors.push(msg)
}

const receiptPath = join(HERE, "rp08-actual-guard-receipt.json")
const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as Record<string, any>

if (receipt.actId !== "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2") fail("ACT_ID")
if (receipt.scopeId !== "RP-08-PENDING-CONSERVATION") fail("SCOPE_ID")
if (receipt.proofFamily !== "M08") fail("PROOF_FAMILY")
if (receipt.disposition !== "VERIFIED_ACTUAL_GUARD") fail("DISPOSITION")
if (receipt.concreteMutantKill !== false) fail("CONCRETE_MUTANT_KILL_MUST_BE_FALSE")
if (receipt.runId !== "rp08run1") fail("RUN_ID")
if (!/^[0-9a-f]{40}$/.test(receipt.qualificationSubject?.head ?? "")) fail("SUBJECT_HEAD")
if (!/^[0-9a-f]{40}$/.test(receipt.qualificationSubject?.tree ?? "")) fail("SUBJECT_TREE")

// Digest binding: witness / config / fixture / model / governing source / raw artifacts.
const digestOf = (entry: { file: string; sha256: string }, label: string): void => {
	const p = join(REPO, entry.file)
	if (!existsSync(p)) return fail(`MISSING ${label}: ${entry.file}`)
	const actual = sha256(p)
	if (actual !== entry.sha256) fail(`DIGEST_MISMATCH ${label}: ${entry.file} ${actual} != ${entry.sha256}`)
}
digestOf(receipt.witness, "witness")
digestOf(receipt.config, "config")
digestOf(receipt.fixture, "fixture")
digestOf(receipt.frozenModel, "frozenModel")
digestOf(receipt.rawReport, "rawReport")
digestOf(receipt.eventArtifact, "eventArtifact")
digestOf(receipt.rawLog, "rawLog")
for (const [i, g] of (receipt.governingSource as Array<{ file: string; sha256: string }>).entries()) {
	digestOf(g, `governingSource[${i}]`)
}

// Independent expected case set.
const cases = receipt.cases as string[]
if (cases.length !== EXPECTED_CASE_IDS.length) fail("CASE_COUNT")
for (const id of EXPECTED_CASE_IDS) if (!cases.includes(id)) fail(`MISSING_CASE ${id}`)
const assertions = receipt.namedAssertions as string[]
for (const token of EXPECTED_ASSERTIONS) if (!assertions.includes(token)) fail(`MISSING_ASSERTION ${token}`)

// Raw report: must be zero-skip and fully green.
const report = JSON.parse(readFileSync(join(REPO, receipt.rawReport.file), "utf8")) as Record<string, any>
if (report.numFailedTests !== 0) fail("REPORT_FAILED")
if (report.numPendingTests !== 0) fail("REPORT_PENDING")
if (report.numTodoTests !== 0) fail("REPORT_TODO")
if (report.numPassedTests !== report.numTotalTests) fail("REPORT_NOT_ALL_PASSED")
if (report.numTotalTests !== 12) fail("REPORT_TOTAL")
const titles: string[] = []
for (const tr of report.testResults ?? []) {
	for (const a of tr.assertionResults ?? []) titles.push(String(a.title))
}
for (const id of EXPECTED_CASE_IDS) {
	if (!titles.some((t) => t.startsWith(`${id} `))) fail(`REPORT_MISSING_CASE ${id}`)
}
// Event artifact: both cases GREEN with the declared ordered counts.
const artifact = JSON.parse(readFileSync(join(REPO, receipt.eventArtifact.file), "utf8")) as Record<string, any>
if (artifact.scopeId !== "RP08-PENDING-CONSERVATION") fail("ARTIFACT_SCOPE")
if (artifact.proofFamily !== "M08") fail("ARTIFACT_FAMILY")
const byId = new Map<string, any>((artifact.cases as any[]).map((c) => [String(c.caseId), c]))
for (const id of EXPECTED_CASE_IDS) {
	const c = byId.get(id)
	if (c === undefined) {
		fail(`ARTIFACT_MISSING_CASE ${id}`)
		continue
	}
	if (c.verdict !== "GREEN") fail(`ARTIFACT_VERDICT ${id}`)
	if (!Array.isArray(c.events) || c.events.length === 0) fail(`ARTIFACT_EVENTS ${id}`)
	const seqs = (c.events as Array<{ seq: number }>).map((e) => e.seq)
	for (let i = 1; i < seqs.length; i++) if (seqs[i]! <= seqs[i - 1]!) fail(`ARTIFACT_SEQ_ORDER ${id}`)
	const declared = receipt.observedCounts[id] as Record<string, number>
	for (const [key, value] of Object.entries(declared)) {
		if (key in (c.counts as Record<string, number>) && c.counts[key] !== value) {
			fail(`ARTIFACT_COUNT ${id}.${key}: ${c.counts[key]} != ${value}`)
		}
	}
}
const rp081 = byId.get("RP08-1")
if (rp081 !== undefined) {
	if (rp081.counts.mAdmissions !== 1) fail("RP08_1_M_ADMISSIONS")
	if (rp081.counts.aAdmissions !== 1) fail("RP08_1_A_ADMISSIONS")
	if (rp081.counts.executorInvocations !== 2) fail("RP08_1_EXECUTOR_CARDINALITY")
	if (rp081.counts.preSettlementClaimed !== 0) fail("RP08_1_PRESETTLEMENT_CLAIMED")
	if (rp081.counts.preSettlementRuntimeTurnsStarted !== 1) fail("RP08_1_PRESETTLEMENT_RUNTIME_TURNS")
	const m = rp081.identities?.m
	const a = rp081.identities?.a
	if (typeof m?.approvalRequestId !== "string" || typeof a?.approvalRequestId !== "string") fail("RP08_1_IDENTITIES")
	else if (m.approvalRequestId === a.approvalRequestId) fail("RP08_1_FRESH_IDENTITY_REUSE")
}
const rp082 = byId.get("RP08-2")
if (rp082 !== undefined && rp082.counts.mAdmissions !== 0) fail("RP08_2_NO_CONTROL")

if (errors.length > 0) {
	process.stderr.write(`RP08_GUARD_RECEIPT_INVALID (${errors.length}): ${errors.slice(0, 10).join(" | ")}\n`)
	process.exit(1)
}
process.stdout.write(
	`RP08_GUARD_RECEIPT_VALID scope=RP-08-PENDING-CONSERVATION family=M08 disposition=VERIFIED_ACTUAL_GUARD ` +
		`cases=${EXPECTED_CASE_IDS.join(",")} head=${receipt.qualificationSubject.head} tree=${receipt.qualificationSubject.tree} ` +
		`run=${receipt.runId}\n`,
)

