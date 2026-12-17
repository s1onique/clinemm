// ACT-CLINEMM-VTK-TOCA-01-C1 — W4 ADVERSARIAL CONTROLS (M01–M13).
//
// M01–M10 are TARGETED MODEL MUTANTS: each applies ONE mutation to a disposable
// copy of the byte-conserved corrected model (original untouched), requires
// Dafny to report a RECOGNIZED PROOF FAILURE (exit 4 / proof_failed, never parse
// or resolution failure) with a diagnostic INSIDE the named lemma, and — where
// the main harness observes the property — requires the compiled mutant harness
// to produce a semantic row that differs from the pristine baseline on the
// expected scenario. M11–M13 exercise the REAL shared comparator / roster /
// evidence-admission functions used by the formal gate.
//
// Run from the repository root (pinned toolchain on PATH):
//   TOCA_EVIDENCE_OUT=<fresh-dir> bun tools/formal-verification/verification/vtk_toca.mutants.ts
import { spawnSync } from "node:child_process"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"
import {
	compareRows,
	distinctSemanticCount,
	identityFailures,
	pairFailures,
	rowId,
	sha256,
	type RunResult,
} from "./vtk_toca.comparator"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "vtk_toca.terminal-authority.dfy")
const HARNESS = join(HERE, "vtk_toca.execution-harness.dfy")
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const RUN_ENV: NodeJS.ProcessEnv = {
	...process.env,
	NODE_PATH: process.env.NODE_PATH ? `${NODE_MODULES}:${process.env.NODE_PATH}` : NODE_MODULES,
}
const EXPECTED_MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const BUN = process.env.BUN_BIN ?? process.execPath
const MIN_DISTINCT_SEMANTIC = 20
// ACT-CLINEMM-VTK-TOCA-01-C2 — explicit deterministic verification budget (see
// vtk_toca.formal-verify.ts). Keeps a mutant's semantic proof failure from
// being reported as a spurious timeout on a slower subject; timeout is still
// never accepted as a kill.
const VERIFIER_TIME_LIMIT_SECONDS = 120

interface ModelMutant {
	readonly id: string
	readonly property: string
	readonly description: string
	readonly oldText: string
	readonly newText: string
	readonly expectedLemma: string
	/** Main-harness scenario whose semantic output must change (null when the
	 *  property is not exercised by the main harness; the seam discriminator is
	 *  the predecessor actual-seam probe suite recorded separately). */
	readonly expectedScenario: string | null
}

const MODEL_MUTANTS: readonly ModelMutant[] = [
	{
		id: "M01",
		property: "generation fence",
		description: "RunEnd ignores capturedGen (stale same-owner RunEnd mutates successor)",
		oldText: "    if capturedGen == st.gen && actor == st.owner then st.(activeRun := false) else st",
		newText: "    if actor == st.owner then st.(activeRun := false) else st",
		expectedLemma: "T01_StaleRunEndIsFrame",
		expectedScenario: "C03-stale-runend-after-successor",
	},
	{
		id: "M02",
		property: "no-progress renewal",
		description: "RecoveryInstruction ignores stagnation eligibility",
		oldText: "    if actor == st.owner && st.stagnationEligible &&\n       st.episodeConsumed < EPISODE_RECOVERY_ALLOWANCE &&\n       st.totalConsumed < ABSOLUTE_RECOVERY_CEILING then",
		newText: "    if actor == st.owner &&\n       st.episodeConsumed < EPISODE_RECOVERY_ALLOWANCE &&\n       st.totalConsumed < ABSOLUTE_RECOVERY_CEILING then",
		expectedLemma: "T02_RecoveryRequiresEligibility",
		expectedScenario: "C24-recovery-no-eligibility",
	},
	{
		id: "M03",
		property: "dedupe",
		description: "PublishIntervention ignores publishedKeys canonical dedupe",
		oldText: "      if CanonicalKey(o, e, r) in st.publishedKeys then\n        st\n      else\n        st.(publishedKeys := st.publishedKeys + {CanonicalKey(o, e, r)},\n           publishes := st.publishes + 1,\n           markerReason := r,\n           phase := Stalled,\n           writer := st.owner)",
		newText: "      st.(publishedKeys := st.publishedKeys + {CanonicalKey(o, e, r)},\n         publishes := st.publishes + 1,\n         markerReason := r,\n         phase := Stalled,\n         writer := st.owner)",
		expectedLemma: "T03_PublishIdempotent",
		expectedScenario: "C06-intervention-idempotent",
	},
	{
		id: "M04",
		property: "foreign correlation",
		description: "Observe ignores observer == recorded obligation owner",
		oldText: "    if job in st.held && job in st.obOwner && observer == st.obOwner[job] && evidenceFor == job &&",
		newText: "    if job in st.held && job in st.obOwner && evidenceFor == job &&",
		expectedLemma: "T04_ForeignOrUncorrelatedSettlementRefused",
		expectedScenario: "C15-distinct-scope-no-transfer",
	},
	{
		id: "M05",
		property: "fabricated evidence",
		description: "Observe ignores retained-receipt requirement (missing evidence can settle)",
		oldText: "       (job in st.receipts || job in st.secondary) && !(job in st.containmentReq) then",
		newText: "       !(job in st.containmentReq) then",
		expectedLemma: "T05_MissingEvidenceCannotFabricate",
		expectedScenario: null,
	},
	{
		id: "M06",
		property: "protected pressure eviction",
		description: "PressureEvict ignores the protected flag",
		oldText: "    if id in st.reservations && !st.reservations[id].isProtected then",
		newText: "    if id in st.reservations then",
		expectedLemma: "T06_ProtectedNotEvictedByPressure",
		expectedScenario: "C30-protected-pressure",
	},
	{
		id: "M07",
		property: "containment discharges debt",
		description: "Observe ignores containment requirement",
		oldText: "       (job in st.receipts || job in st.secondary) && !(job in st.containmentReq) then",
		newText: "       (job in st.receipts || job in st.secondary) then",
		expectedLemma: "T07_ContainmentBlocksPositiveSettlement",
		expectedScenario: "C10-containment-blocks-observe",
	},
	{
		id: "M08",
		property: "denied valid progress renewal",
		description: "Observation progress no longer resets episodeConsumed",
		oldText: "         epoch := st.epoch + 1,\n         episodeConsumed := 0,\n         stagnationEligible := false)\n    else st\n  case StagnationDetected(actor) =>",
		newText: "         epoch := st.epoch + 1,\n         stagnationEligible := false)\n    else st\n  case StagnationDetected(actor) =>",
		expectedLemma: "T08_ProgressResetsEpisode",
		expectedScenario: null,
	},
	{
		id: "M09",
		property: "completion under hold",
		description: "Authorize ignores CompletionAuthorized (empty hold reasons)",
		oldText: "    if actor == st.owner && !st.authorized &&\n       !(Scope(actor, st.gen) in st.completedScopes) &&\n       CompletionAuthorized(st) then",
		newText: "    if actor == st.owner && !st.authorized &&\n       !(Scope(actor, st.gen) in st.completedScopes) then",
		expectedLemma: "T09_AuthorizationRequiresEmptyHolds",
		expectedScenario: "C34-composed-trace",
	},
	{
		id: "M10",
		property: "delayed event guard",
		description: "Reconcile accepts any containment request without the owner/PGID verdict",
		oldText: "  case Reconcile(job, reqOwner, evidencePgid) =>\n    if job in st.containmentReq &&\n       ReconcileVerdict(reqOwner, st.containmentReq[job].owner, evidencePgid, st.containmentReq[job].pgid) == Resolved then\n      st.(containmentReq := st.containmentReq - {job})\n    else st",
		newText: "  case Reconcile(job, reqOwner, evidencePgid) =>\n    if job in st.containmentReq then\n      st.(containmentReq := st.containmentReq - {job})\n    else st",
		expectedLemma: "T07_ReconcileRefusesNonResolved",
		expectedScenario: "C13-reconcile-forged-owner-refused",
	},
]

function run(argv: readonly string[], cwd: string): RunResult {
	const r = spawnSync(argv[0], argv.slice(1), {
		cwd,
		encoding: "utf8",
		env: RUN_ENV,
		maxBuffer: 64 * 1024 * 1024,
	})
	return {
		status: r.status,
		signal: r.signal ?? null,
		error: r.error ? r.error.message : null,
		out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}

interface Diagnostic {
	readonly line: number
	readonly text: string
}

interface VerifyClassification {
	readonly status: number | null
	readonly kind: "verified" | "proof_failed" | "frontend_error" | "other"
	readonly verified: number | null
	readonly errors: number | null
	readonly diagnostics: readonly Diagnostic[]
}

/** A mutant kill counts ONLY when Dafny classifies it as a semantic proof
 *  failure (exit 4 + Error diagnostics), never a parse/resolution/timeout. */
function classifyVerify(r: RunResult): VerifyClassification {
	const out = r.out
	const verifiedMatch = /(\d+)\s+verified\b/.exec(out)
	const errorMatch = /(\d+)\s+error(?:s)?\b/.exec(out)
	const verified = verifiedMatch ? Number(verifiedMatch[1]) : null
	const errors = errorMatch ? Number(errorMatch[1]) : null
	const diagnostics: Diagnostic[] = []
	const re = /\((\d+),(\d+)\):\s*Error:\s*(.*)/g
	let m: RegExpExecArray | null
	while ((m = re.exec(out)) !== null) diagnostics.push({ line: Number(m[1]), text: m[3]!.trim() })
	let kind: VerifyClassification["kind"] = "other"
	if (r.status === 0 && errors === 0) kind = "verified"
	else if (/parse errors? detected|resolution\/type errors? detected|CLI: Error|did not attempt verification/i.test(out)) {
		kind = "frontend_error"
	} else if (r.status === 4 && errors !== null && errors > 0 && diagnostics.length > 0) {
		kind = "proof_failed"
	}
	return { status: r.status, kind, verified, errors, diagnostics }
}

/** Line span of a named lemma in the mutant source (1-based inclusive start,
 *  exclusive end), used to require the proof failure to be INSIDE the named
 *  lemma rather than an unrelated obligation. */
function lemmaLineSpan(source: string, lemma: string): { start: number; end: number } | null {
	const lines = source.split("\n")
	let start = -1
	for (let i = 0; i < lines.length; i += 1) {
		if (lines[i]!.startsWith(`lemma ${lemma}(`)) {
			start = i + 1
			break
		}
	}
	if (start < 0) return null
	let end = lines.length
	for (let i = start; i < lines.length; i += 1) {
		if (/^\s*(lemma|theorem)\b/.test(lines[i]!)) {
			end = i
			break
		}
	}
	return { start, end }
}

function parseRows(out: string): string[] {
	return out
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l.startsWith("C"))
}

/** Build and execute the harness in `dir` (model + harness already present).
 *  Both build and execute status/signal/spawn are checked; file existence is
 *  never treated as build success. */
function buildAndRunHarness(dir: string): { rows: string[]; failures: string[] } {
	const failures: string[] = []
	const build = run([DAFNY, "build", "--target:js", "vtk_toca.execution-harness.dfy", "-o", "vtktoca"], dir)
	if (build.status !== 0 || build.signal !== null || build.error !== null) {
		failures.push(
			`build status=${String(build.status)} signal=${String(build.signal)} error=${String(build.error)} tail=${build.out.slice(-400)}`,
		)
		return { rows: [], failures }
	}
	const exec = run([BUN, "vtktoca.js"], dir)
	if (exec.status !== 0 || exec.signal !== null || exec.error !== null) {
		failures.push(
			`exec status=${String(exec.status)} signal=${String(exec.signal)} error=${String(exec.error)} tail=${exec.out.slice(-400)}`,
		)
		return { rows: [], failures }
	}
	return { rows: parseRows(exec.out), failures }
}

/** Changed scenario IDs between the pristine baseline and a mutant run. */
function changedScenarioIds(baseline: readonly string[], mutant: readonly string[]): string[] {
	const base = new Map(baseline.map((r) => [rowId(r), r]))
	const mut = new Map(mutant.map((r) => [rowId(r), r]))
	return [...base.keys()].filter((id) => mut.get(id) !== base.get(id))
}

// ---- invocation-owned fresh evidence destination --------------------------
let evidenceDir: string
try {
	evidenceDir = resolveTocaEvidenceOut(REPO)
} catch (e) {
	console.error(`VTK_TOCA_MUTANTS=FAIL\nFAILURE=EVIDENCE_DESTINATION: ${e instanceof Error ? e.message : String(e)}`)
	process.exit(1)
}
const RECEIPT = join(evidenceDir, "mutants-receipt.txt")
const LOGFILE = join(evidenceDir, "mutants.log")
const log: string[] = []
const failures: string[] = []
function note(line: string): void {
	log.push(line)
}

note("MUTANTS_RUNNER=tools/formal-verification/verification/vtk_toca.mutants.ts")
note(`MODEL_SHA256_EXPECTED=${EXPECTED_MODEL_SHA256}`)
const modelText = readFileSync(MODEL, "utf8")
const actualModelSha = sha256(modelText)
note(`MODEL_SHA256_ACTUAL=${actualModelSha}`)
if (actualModelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL_IDENTITY: ${actualModelSha} != ${EXPECTED_MODEL_SHA256}`)
}

// Pristine baseline: the UNMUTATED model + harness executed once. Mutant
// harness rows are compared against this freshly-computed baseline.
const baselineDir = mkdtempSync(join(tmpdir(), "toca-mutant-baseline-"))
let baselineRows: string[] = []
try {
	copyFileSync(MODEL, join(baselineDir, "vtk_toca.terminal-authority.dfy"))
	copyFileSync(HARNESS, join(baselineDir, "vtk_toca.execution-harness.dfy"))
	const b = buildAndRunHarness(baselineDir)
	for (const f of b.failures) failures.push(`BASELINE: ${f}`)
	baselineRows = b.rows
} finally {
	rmSync(baselineDir, { recursive: true, force: true })
}
const baselineDistinct = distinctSemanticCount(baselineRows)
note(`BASELINE_ROWS=${baselineRows.length}`)
note(`BASELINE_DISTINCT_SEMANTIC=${baselineDistinct}`)
if (baselineRows.length === 0) failures.push("BASELINE: no rows produced")
if (baselineDistinct < MIN_DISTINCT_SEMANTIC) {
	failures.push(`BASELINE: non-vacuous semantic count ${baselineDistinct} < ${MIN_DISTINCT_SEMANTIC}`)
}

// ---- M01–M10 targeted model mutants ---------------------------------------
let modelKills = 0
for (const mut of MODEL_MUTANTS) {
	const occurrences = modelText.split(mut.oldText).length - 1
	note(`--- ${mut.id} ${mut.property} ---`)
	note(`MUTATION_DESCRIPTION=${mut.description}`)
	note(`MUTATION_OLD=${JSON.stringify(mut.oldText)}`)
	note(`MUTATION_NEW=${JSON.stringify(mut.newText)}`)
	if (occurrences !== 1) {
		failures.push(`${mut.id}: oldText occurrences ${occurrences} != 1`)
		note(`${mut.id}_RESULT=FAIL reason=oldText_occurrences_${occurrences}`)
		continue
	}
	const mutantText = modelText.replace(mut.oldText, mut.newText)
	const mutantSha = sha256(mutantText)
	note(`${mut.id}_MUTANT_SHA256=${mutantSha}`)
	if (mutantSha === EXPECTED_MODEL_SHA256) {
		failures.push(`${mut.id}: mutation did not change model`)
		note(`${mut.id}_RESULT=FAIL reason=no_change`)
		continue
	}
	const span = lemmaLineSpan(mutantText, mut.expectedLemma)
	note(`${mut.id}_EXPECTED_LEMMA=${mut.expectedLemma} span=${span ? `${span.start}-${span.end}` : "MISSING"}`)
	if (span === null) {
		failures.push(`${mut.id}: lemma ${mut.expectedLemma} not found`)
		note(`${mut.id}_RESULT=FAIL reason=lemma_missing`)
		continue
	}
	const dir = mkdtempSync(join(tmpdir(), `toca-mutant-${mut.id}-`))
	let ok = false
	let reason = ""
	try {
		writeFileSync(join(dir, "vtk_toca.terminal-authority.dfy"), mutantText)
		copyFileSync(HARNESS, join(dir, "vtk_toca.execution-harness.dfy"))
		const vr = run([DAFNY, "verify", `--verification-time-limit:${VERIFIER_TIME_LIMIT_SECONDS}`, "vtk_toca.terminal-authority.dfy"], dir)
		const v = classifyVerify(vr)
		const inside = v.diagnostics.filter((d) => d.line >= span.start && d.line < span.end)
		note(
			`${mut.id}_VERIFY exit=${String(v.status)} kind=${v.kind} verified=${String(v.verified)} errors=${String(v.errors)}`,
		)
		for (const d of v.diagnostics) note(`${mut.id}_DIAG line=${d.line} text=${d.text}`)
		note(`${mut.id}_PROOF_FAILURE_INSIDE_LEMMA=${String(inside.length > 0)} count=${inside.length}`)
		let scenarioOk = mut.expectedScenario === null
		if (mut.expectedScenario !== null) {
			const hr = buildAndRunHarness(dir)
			for (const f of hr.failures) note(`${mut.id}_HARNESS_FAILURE=${f}`)
			const changed = changedScenarioIds(baselineRows, hr.rows)
			scenarioOk = hr.failures.length === 0 && changed.includes(mut.expectedScenario)
			note(`${mut.id}_EXPECTED_SCENARIO=${mut.expectedScenario}`)
			note(`${mut.id}_CHANGED_SCENARIOS=${changed.join(",")}`)
			const obs = hr.rows.find((r) => rowId(r) === mut.expectedScenario)
			if (obs) note(`${mut.id}_OBSERVED_SCENARIO_ROW=${obs}`)
		} else {
			note(`${mut.id}_SEAM_DISCRIMINATOR=predecessor actual-seam probes (recorded separately)`)
		}
		note(`${mut.id}_SCENARIO_DISCRIMINATED=${String(scenarioOk)}`)
		ok = v.kind === "proof_failed" && inside.length > 0 && scenarioOk
		reason = ok
			? "semantic_proof_failure_inside_lemma"
			: `kind=${v.kind},inside=${inside.length > 0},scenario=${scenarioOk}`
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
	note(`${mut.id}_RESULT=${ok ? "KILLED" : "FAIL"}`)
	if (ok) modelKills += 1
	else failures.push(`${mut.id}: not killed (${reason})`)
}

// ---- M11 real projection comparator (shared compareRows) -------------------
const tampered = baselineRows.map((r) =>
	r.startsWith("C04-valid-phase-write|") ? r.replace("|phase=Stalled|", "|phase=Streaming|") : r,
)
const tamperChanged = tampered.some((r, i) => r !== baselineRows[i])
const m11Detected = tamperChanged && compareRows(tampered, baselineRows).length > 0
note(`M11_PROJECTION_COMPARATOR=${m11Detected ? "DETECTED" : "FAILED"} tamperChanged=${tamperChanged}`)
if (!m11Detected) failures.push("M11: real comparator did not detect count-preserving intermediate transition")

// ---- M12 real non-vacuity predicates (shared comparator/roster helpers) ----
const m12Empty = compareRows([], baselineRows).length > 0
const m12SamePair = pairFailures(["A|same", "B|same"], [["A", "B"]]).length > 0
const m12DistinctOne = distinctSemanticCount(["A|same", "B|same"]) === 1
const m12Baseline = baselineDistinct >= MIN_DISTINCT_SEMANTIC
const m12Detected = m12Empty && m12SamePair && m12DistinctOne && m12Baseline
note(
	`M12_NON_VACUITY=${m12Detected ? "DETECTED" : "FAILED"} empty=${m12Empty} samePair=${m12SamePair} distinctOne=${m12DistinctOne} baseline=${m12Baseline}`,
)
if (!m12Detected) failures.push("M12: non-vacuity predicates did not detect vacuous inputs")

// ---- M13 real evidence admission + identity binding ------------------------
function staleReceiptRejected(): boolean {
	const dir = mkdtempSync(join(tmpdir(), "toca-mutant-stale-"))
	writeFileSync(join(dir, "formal-verify-receipt.txt"), "VTK_TOCA_FORMAL_VERIFY=PASS\n")
	const prev = process.env.TOCA_EVIDENCE_OUT
	process.env.TOCA_EVIDENCE_OUT = dir
	let rejected = false
	try {
		resolveTocaEvidenceOut(REPO)
	} catch {
		rejected = true
	} finally {
		if (prev === undefined) delete process.env.TOCA_EVIDENCE_OUT
		else process.env.TOCA_EVIDENCE_OUT = prev
		rmSync(dir, { recursive: true, force: true })
	}
	return rejected
}
function frozenPathRejected(): boolean {
	const prev = process.env.TOCA_EVIDENCE_OUT
	process.env.TOCA_EVIDENCE_OUT = ".factory/evidence/ACT-CLINEMM-VTK-TOCA-01/frozen-mutant-probe"
	let rejected = false
	try {
		resolveTocaEvidenceOut(REPO)
	} catch {
		rejected = true
	} finally {
		if (prev === undefined) delete process.env.TOCA_EVIDENCE_OUT
		else process.env.TOCA_EVIDENCE_OUT = prev
	}
	return rejected
}
const m13Stale = staleReceiptRejected()
const m13Frozen = frozenPathRejected()
const m13Identity = identityFailures("model", EXPECTED_MODEL_SHA256, "0".repeat(64)).length > 0
const m13Rejected = m13Stale && m13Frozen && m13Identity
note(
	`M13_STALE_MISMATCHED_RECEIPT=${m13Rejected ? "REJECTED" : "FAILED"} stale=${m13Stale} frozen=${m13Frozen} identity=${m13Identity}`,
)
if (!m13Rejected) failures.push("M13: stale/mismatched receipt admission was not rejected")

// ---- consume-or-fail receipt ----------------------------------------------
note(`MODEL_MUTANTS_KILLED=${modelKills}/${MODEL_MUTANTS.length}`)
const pass = failures.length === 0
note(`RESULT=${pass ? "PASS" : "FAIL"}`)
writeFileSync(LOGFILE, `${log.join("\n")}\n`)
const receiptLines = pass
	? [
			"VTK_TOCA_MUTANTS=PASS",
			`MODEL_SHA256=${actualModelSha}`,
			`MODEL_MUTANTS_KILLED=${modelKills}/${MODEL_MUTANTS.length}`,
			"M11_PROJECTION_COMPARATOR=DETECTED",
			"M12_NON_VACUITY=DETECTED",
			"M13_STALE_MISMATCHED_RECEIPT=REJECTED",
			`BASELINE_ROWS=${baselineRows.length}`,
			`BASELINE_DISTINCT_SEMANTIC=${baselineDistinct}`,
		]
	: ["VTK_TOCA_MUTANTS=FAIL", ...failures.map((f) => `FAILURE=${f}`)]
writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
if (!pass) {
	console.error(`VTK_TOCA_MUTANTS=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}
console.log(`VTK_TOCA_MUTANTS=PASS killed=${modelKills}/${MODEL_MUTANTS.length}`)