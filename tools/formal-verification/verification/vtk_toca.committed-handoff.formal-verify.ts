// ACT-CLINEMM-EAC-TOCA-C5-C3-C4 — COMMITTED-HANDOFF SETTLEMENT FORMAL GATE.
//
// This gate is the executable formal qualification producer for the REFINED V2
// committed-handoff settlement model
// (`vtk_toca.committed-handoff-settlement.dfy`). It fails closed on: model
// identity drift, missing pinned toolchain, nonzero/signal/spawn on any child,
// non-empty evidence destination (stale receipt), a nonzero audit finding, a
// banned proof-escape construct, a verifier summary that is not positively
// "N verified, 0 errors", a verified count that differs from the frozen count,
// a MISSING or DUPLICATED required declaration row (L01–L08 / R01–R07), or a
// model that does not actually contain the required declaration.
//
// Unlike the incumbent VTK-TOCA terminal-authority gate this producer does NOT
// compile-and-execute a harness: the V2 model is a hand-written state-machine
// model whose production correspondence is established by the SEPARATE
// correspondence producer (`vtk_toca.committed-handoff.correspondence.ts`). It
// therefore binds NO harness/row markers and never claims them.
//
// On any failure the receipt is written as FAIL and the process exits 1.
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"
import { sha256, statusFailures, versionMatches, type RunResult } from "./vtk_toca.comparator"
import {
	TOCA_HANDOFF_MODEL,
	TOCA_HANDOFF_MODEL_SHA,
	TOCA_HANDOFF_REQUIRED_ROWS as REQUIRED_ROWS,
	TOCA_HANDOFF_VERIFIED as EXPECTED_VERIFIED,
} from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(REPO, TOCA_HANDOFF_MODEL)
const GATE = fileURLToPath(import.meta.url)

const EXPECTED_MODEL_SHA256 = TOCA_HANDOFF_MODEL_SHA
const EXPECTED_DAFNY_VERSION = "4.11.0"
const VERIFIER_TIME_LIMIT_SECONDS = 120
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const INVOCATION_NONCE = randomBytes(16).toString("hex")

function run(argv: readonly string[], cwd: string): RunResult {
	const r = spawnSync(argv[0], argv.slice(1), { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
	return {
		status: r.status,
		signal: r.signal,
		error: r.error ? r.error.message : null,
		out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}

// ---- invocation-owned evidence destination (fresh, non-stale) -------------
let evidenceDir: string
try {
	evidenceDir = resolveTocaEvidenceOut(REPO)
} catch (e) {
	console.error(`VTK_TOCA_HANDOFF_FORMAL_VERIFY=FAIL\nFAILURE=EVIDENCE_DESTINATION: ${e instanceof Error ? e.message : String(e)}`)
	process.exit(1)
}
const RECEIPT = join(evidenceDir, "formal-verify-receipt.txt")
const LOGFILE = join(evidenceDir, "formal-verify.log")
try {
	if (existsSync(RECEIPT)) rmSync(RECEIPT)
} catch {
	/* destination was validated fresh; removal is defensive */
}

const log: string[] = []
const failures: string[] = []
function note(line: string): void {
	log.push(line)
}

note(`GATE=tools/formal-verification/verification/vtk_toca.committed-handoff.formal-verify.ts`)
note(`INVOCATION_NONCE=${INVOCATION_NONCE}`)
note(`EVIDENCE_DIR=${evidenceDir}`)

// ---- 1. exact model identity ----------------------------------------------
const modelText = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelText)
note(`MODEL=${MODEL}`)
note(`MODEL_SHA256=${modelSha}`)
if (modelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL_IDENTITY: sha256 ${modelSha} != expected ${EXPECTED_MODEL_SHA256}`)
}
const gateSha = sha256(readFileSync(GATE))
note(`GATE_SHA256=${gateSha}`)

// ---- 2. pinned toolchain version equality ---------------------------------
const versionRes = run([DAFNY, "--version"], REPO)
note(`[VERSION exit=${String(versionRes.status)} signal=${String(versionRes.signal)} error=${String(versionRes.error)}]`)
note(versionRes.out.trim())
failures.push(...statusFailures("VERSION", versionRes))
const dafnyVersion = (versionRes.out.trim().split(/\r?\n/)[0] ?? "").trim()
note(`DAFNY_VERSION=${dafnyVersion}`)
if (!versionMatches(dafnyVersion, EXPECTED_DAFNY_VERSION)) {
	failures.push(`VERSION: dafny version "${dafnyVersion}" != pinned "${EXPECTED_DAFNY_VERSION}"`)
}

// ---- 3. required-row declaration roster (presence AND uniqueness) ---------
const declRe = /^\s*(?:least |greatest )?(?:lemma|method|function|predicate)\s+([A-Za-z_][\w']*)/gm
const declared = new Map<string, number>()
for (const m of modelText.matchAll(declRe)) {
	const name = m[1]!
	declared.set(name, (declared.get(name) ?? 0) + 1)
}
const missingRows: string[] = []
const duplicateRows: string[] = []
let totalRequired = 0
const rowCounts: string[] = []
for (const row of REQUIRED_ROWS) {
	let present = 0
	for (const name of row.declarations) {
		totalRequired += 1
		const count = declared.get(name) ?? 0
		if (count === 0) missingRows.push(`${row.rowId}:${name}`)
		else if (count > 1) duplicateRows.push(`${row.rowId}:${name}`)
		else present += 1
	}
	rowCounts.push(`${row.rowId}=${present}/${row.declarations.length}`)
	note(`ROW ${row.rowId} present=${present}/${row.declarations.length}`)
	if (present !== row.declarations.length) {
		failures.push(`REQUIRED_ROW: ${row.rowId} has ${present}/${row.declarations.length} required declarations present`)
	}
}
if (missingRows.length > 0) failures.push(`REQUIRED_ROW_MISSING: ${missingRows.join(",")}`)
if (duplicateRows.length > 0) failures.push(`REQUIRED_ROW_DUPLICATE: ${duplicateRows.join(",")}`)
const lRows = REQUIRED_ROWS.filter((r) => r.rowId.startsWith("L"))
const rRows = REQUIRED_ROWS.filter((r) => r.rowId.startsWith("R"))
const lComplete = lRows.filter((r) => r.declarations.every((n) => (declared.get(n) ?? 0) === 1)).length
const rComplete = rRows.filter((r) => r.declarations.every((n) => (declared.get(n) ?? 0) === 1)).length
note(`REQUIRED_ROWS_L01_L08=${lComplete}/${lRows.length}`)
note(`REQUIRED_ROWS_R01_R07=${rComplete}/${rRows.length}`)
note(`REQUIRED_DECLARATIONS=${totalRequired}`)

// ---- 4. audit: exit/signal/spawn checked AND zero findings required -------
const auditRes = run([DAFNY, "audit", MODEL], REPO)
note(`[AUDIT exit=${String(auditRes.status)} signal=${String(auditRes.signal)} error=${String(auditRes.error)}]`)
note(auditRes.out.trim())
failures.push(...statusFailures("AUDIT", auditRes))
const auditMatch = /Dafny auditor completed with (\d+) findings/.exec(auditRes.out)
const auditFindings = auditMatch ? Number(auditMatch[1]) : null
if (auditFindings === null) failures.push("AUDIT: auditor summary line is missing")
else if (auditFindings !== 0) failures.push(`AUDIT: ${auditFindings} finding(s) reported`)
note(`AUDIT_FINDINGS=${String(auditFindings)}`)

// ---- 5. no-bypass static scan on the model --------------------------------
const banned = [
	{ name: "assume", re: /^\s*assume\b/m },
	{ name: "axiom", re: /^\s*axiom\b/m },
	{ name: "verify-false", re: /\bverify\s+false\b/ },
	{ name: "decreases-star", re: /decreases\s+\*/ },
]
const bypass: string[] = []
for (const b of banned) if (b.re.test(modelText)) bypass.push(b.name)
if (bypass.length > 0) failures.push(`NO_BYPASS_STATIC_SCAN: banned construct(s): ${bypass.join(",")}`)
note(`NO_BYPASS_STATIC_SCAN=${bypass.length === 0 ? "CLEAN" : `DIRTY:${bypass.join(",")}`}`)

// ---- 6. proof verification: exit/signal/spawn and exact count ------------
const verifyRes = run([DAFNY, "verify", `--verification-time-limit:${VERIFIER_TIME_LIMIT_SECONDS}`, MODEL], REPO)
note(`[VERIFY exit=${String(verifyRes.status)} signal=${String(verifyRes.signal)} error=${String(verifyRes.error)}]`)
note(verifyRes.out.trim())
failures.push(...statusFailures("VERIFY", verifyRes))
const verifiedMatch = /(\d+)\s+verified\b/.exec(verifyRes.out)
const errorMatch = /(\d+)\s+error(?:s)?\b/.exec(verifyRes.out)
const verifiedCount = verifiedMatch ? Number(verifiedMatch[1]) : null
const errorCount = errorMatch ? Number(errorMatch[1]) : null
if (verifiedCount === null) failures.push("VERIFY: verified count is missing from verifier output")
else if (verifiedCount !== EXPECTED_VERIFIED) {
	failures.push(`VERIFY: verified ${verifiedCount} != expected ${EXPECTED_VERIFIED}`)
}
if (errorCount !== 0) failures.push(`VERIFY: reported errors ${String(errorCount)}`)
if (/Dafny program verifier did not attempt verification|Timed out|Error:|Bounded assertion/i.test(verifyRes.out)) {
	failures.push("VERIFY: verifier reported a non-clean diagnostic (did-not-attempt/timeout/error/bounded-assertion)")
}
note(`VERIFIED=${String(verifiedCount)}`)
note(`ERRORS=${String(errorCount)}`)
note(`TIMEOUTS=${/Timed out/i.test(verifyRes.out) ? "1" : "0"}`)

// ---- 7. gate-level negative controls (each must be detected) --------------
function omittedDeclarationControl(): boolean {
	const probe = [...REQUIRED_ROWS[0]!.declarations]
	probe[0] = "L01_AbsentDeclarationProbe"
	return probe.some((n) => (declared.get(n) ?? 0) === 0)
}
const controls: readonly { name: string; ok: boolean; receipt: string }[] = [
	{
		name: "nonzero_audit_status_detected",
		ok: statusFailures("AUDIT", { status: 1, signal: null, error: null, out: "" }).length > 0,
		receipt: "CONTROL_NONZERO_AUDIT=DETECTED",
	},
	{
		name: "spawn_error_detected",
		ok: statusFailures("VERIFY", { status: null, signal: null, error: "ENOENT", out: "" }).length > 0,
		receipt: "CONTROL_SPAWN_ERROR=DETECTED",
	},
	{
		name: "wrong_version_rejected",
		ok: !versionMatches("4.10.0", EXPECTED_DAFNY_VERSION),
		receipt: "CONTROL_WRONG_VERSION=REJECTED",
	},
	{
		name: "omitted_required_declaration_detected",
		ok: omittedDeclarationControl(),
		receipt: "CONTROL_OMITTED_REQUIRED_DECLARATION=DETECTED",
	},
]
const controlReceipts: string[] = []
for (const c of controls) {
	note(`CONTROL ${c.name}=${c.ok ? "OK" : "FAILED"}`)
	controlReceipts.push(c.ok ? c.receipt : `CONTROL_${c.name.toUpperCase()}=FAILED`)
	if (!c.ok) failures.push(`CONTROL: ${c.name} did not produce the expected detection/rejection`)
}

// ---- 8. consume-or-fail receipt (FAIL overwrites any earlier receipt) -----
const pass = failures.length === 0
const receiptLines = pass
	? [
			"VTK_TOCA_HANDOFF_FORMAL_VERIFY=PASS",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`GATE_SHA256=${gateSha}`,
			`DAFNY_VERSION=${dafnyVersion}`,
			`VERIFIED=${String(verifiedCount)}`,
			`ERRORS=${String(errorCount)}`,
			"TIMEOUTS=0",
			`AUDIT_FINDINGS=${String(auditFindings)}`,
			"NO_BYPASS_STATIC_SCAN=CLEAN",
			`REQUIRED_DECLARATIONS=${String(totalRequired)}`,
			`REQUIRED_ROWS_L01_L08=${lComplete}/${lRows.length}`,
			`REQUIRED_ROWS_R01_R07=${rComplete}/${rRows.length}`,
			`REQUIRED_ROW_COUNTS=${rowCounts.join(",")}`,
			...controlReceipts,
			"GATE=tools/formal-verification/verification/vtk_toca.committed-handoff.formal-verify.ts",
		]
	: [
			"VTK_TOCA_HANDOFF_FORMAL_VERIFY=FAIL",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`GATE_SHA256=${gateSha}`,
			`REQUIRED_ROW_COUNTS=${rowCounts.join(",")}`,
			...failures.map((f) => `FAILURE=${f}`),
		]
note(`RESULT=${pass ? "PASS" : "FAIL"}`)
writeFileSync(LOGFILE, `${log.join("\n")}\n`)
writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
if (!pass) {
	console.error(`VTK_TOCA_HANDOFF_FORMAL_VERIFY=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}
console.log(`VTK_TOCA_HANDOFF_FORMAL_VERIFY=PASS verified=${String(verifiedCount)}`)
