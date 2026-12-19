// ACT-CLINEMM-VTK-CFP-02 — FAIL-CLOSED FORMAL-VERIFY RUNNER for the compaction
// fact-conservation kernel.
//
// Verification-only tooling: it proves nothing itself. It runs the PINNED Dafny
// toolchain against the kernel and adversarially mutated DISPOSABLE copies, and
// emits a receipt only when every decision passes:
//
//   M01 POSITIVE   `dafny verify` exits 0 with the expected verified count and
//                  zero errors, AND the compiled kernel EXECUTES the positive
//                  witness (committed, nonempty authority, changed narrative and
//                  boundary) — the fixture is checked by the kernel, not by an
//                  equality assigned in this script.
//   M02..M08       each mutated disposable copy FAILS verification (non-zero
//                  exit, a real `Error:` diagnostic, NOT a parse/build error)
//                  for the intended property.
//   NO-BYPASS      `dafny audit` is clean and the comment-stripped source has
//                  no assume / axiom / verify false / expect / extern.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/cfp02.formal-verify.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-VTK-CFP-02

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	classifyBaselineRun,
	classifyMutantRun,
	type Cfp03Classification,
	type Cfp03Verdict,
} from "./cfp02.result-classifier"
import { applyUniqueEdit, declarationStarts } from "./vtk_rid.mutation-classifier"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "cfp02.compaction-fact-conservation.dfy")
const HARNESS = join(HERE, "cfp02.execution-harness.dfy")
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun")
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun")

function arg(name: string): string | null {
	const i = process.argv.indexOf(name)
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null
}
const OUT_DIR = resolve(REPO, arg("--out-dir") ?? "tools/formal-verification/verification")
mkdirSync(OUT_DIR, { recursive: true })

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

interface ToolResult {
	readonly status: number | null
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly timedOut: boolean
	readonly out: string
}
function run(
	cmd: string[],
	cwd: string,
	timeout = 1_800_000,
	env: NodeJS.ProcessEnv = process.env,
): ToolResult {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: "utf8", timeout, env })
	const errCode = (proc.error as NodeJS.ErrnoException | undefined)?.code
	const timedOut = errCode === "ETIMEDOUT"
	const spawnFailed = proc.error !== undefined && !timedOut
	return {
		status: proc.status,
		signal: proc.signal ?? null,
		spawnFailed,
		timedOut,
		out: `${proc.stdout ?? ""}${proc.stderr ?? ""}`,
	}
}

// ENVIRONMENT NOTE: this host has bun but no `node` on PATH. `dafny build
// --target:js` emits the generated JavaScript and then spawns `node` (the JS
// backend reports a spawn diagnostic and exits non-zero). The positive-witness
// criterion is therefore the PRODUCED Dafny artifact and its OBSERVED execution;
// the build exit code and its diagnostic are recorded in the receipt, never
// hidden. No hand-written substitute for the Dafny output is used.

const failures: string[] = []
function check(ok: boolean, message: string): void {
	if (!ok) failures.push(message)
}
function errorsFor(prefix: string): string[] {
	return failures.filter((f) => f.startsWith(prefix))
}

// ---------------------------------------------------------------- model identity
const modelSource = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelSource)
const dafnyVersion = run([DAFNY, "--version"], REPO).out.trim()

// ---------------------------------------------------------------- no-bypass scan
const stripped = modelSource
	.replace(/\/\*[\s\S]*?\*\//g, "")
	.replace(/\/\/[^\n]*/g, "")
const forbidden = [
	[/\bassume\b/, "assume"],
	[/\{:axiom\}/, "axiom"],
	[/\{:verify\s+false\}/, "verify false"],
	[/\bexpect\b/, "expect"],
	[/\{:extern\}/, "extern"],
] as const
for (const [re, name] of forbidden) {
	check(!re.test(stripped), `NO_BYPASS: forbidden construct '${name}' present in the kernel`)
}
const audit = run([DAFNY, "audit", MODEL], REPO)
writeFileSync(join(OUT_DIR, "dafny-audit.txt"), `${audit.out}\nEXIT=${audit.status}\n`)
check(audit.status === 0, `NO_BYPASS: dafny audit exited ${audit.status}`)
check(
	/0 findings|no findings/i.test(audit.out) || audit.out.trim() === "",
	`NO_BYPASS: dafny audit reported findings: ${audit.out.slice(0, 300)}`,
)

// ---------------------------------------------------------------- M01 positive
// FROZEN per-subject expected PROOF SET (theorem identity, not count alone).
// These are the named declarations this kernel must verify; the frozen
// non-zero floor is the verified count of the reviewed subject.
const EXPECTED_PROOF_DECLARATIONS: readonly string[] = [
	"Theorem_K01_K02_Conservation",
	"Theorem_K03_NarrativeIndependent",
	"Lemma_AdmissibleCommits",
	"Lemma_CommittedImpliesAdmissible",
	"Lemma_StaleRefused",
	"Lemma_RevokedNotRevived",
	"Lemma_RegisterNoOverwrite",
	"Lemma_CompactionDoesNotReactivate",
	"Lemma_CommittedPreservesValid",
	"Lemma_CollectKeyRegistered",
	"Lemma_CollectStep",
	"Lemma_CollectExtends",
	"Theorem_K06_CarryForwardAndRepresentation",
	"Lemma_ApplyEventAuthorityMatches",
	"Theorem_K05_ReplayEquivalence",
	"Lemma_ApplyEventAuthoritiesSnoc",
	"NonVacuityWitness",
	"StaleCandidateRefusedWitness",
	"M07_EventProjectionDiscriminator",
]
const VERIFIED_FLOOR = 49
const kernelDecls = declarationStarts(modelSource).map((d) => d.name)
for (const decl of EXPECTED_PROOF_DECLARATIONS) {
	check(kernelDecls.includes(decl), `BASELINE: expected proof declaration '${decl}' missing from the kernel`)
}
const verify = run([DAFNY, "verify", "--verification-time-limit:120", MODEL], HERE)
writeFileSync(join(OUT_DIR, "dafny-verify.txt"), `${verify.out}\nEXIT=${verify.status}\n`)
const baselineClassification = classifyBaselineRun(
	{ status: verify.status ?? -1, signal: verify.signal, spawnFailed: verify.spawnFailed, out: verify.out },
	modelSource,
)
const verifiedMatch = /finished with (\d+) verified, (\d+) errors/.exec(verify.out)
const verifiedCount = verifiedMatch ? Number(verifiedMatch[1]) : -1
const errorCount = verifiedMatch ? Number(verifiedMatch[2]) : -1
check(
	baselineClassification.verdict === "BASELINE_VERIFIED",
	`M01: baseline verdict ${baselineClassification.verdict} (${baselineClassification.reason})`,
)
check(
	verifiedCount >= VERIFIED_FLOOR,
	`M01: verified count ${verifiedCount} below the frozen floor ${VERIFIED_FLOOR}`,
)

const HARNESS_EXPECTED = [
	"WITNESS|outcome=Committed|authority_count=2|authority_same=true|transcript_same=true|narrative_changed=true|boundary_changed=true|carry_forward_before=1|carry_forward_after=1",
	"STALE|outcome=Refused(StaleState)|state_unchanged=true|authority_same=true",
	"CANCELLED|outcome=Refused(Cancelled)|state_unchanged=true",
]

const harnessDir = mkdtempSync(join(tmpdir(), "cfp02-harness-"))
let harnessRows: string[] = []
let harnessOut = ""
let buildExit: number | null = null
try {
	symlinkSync(NODE_MODULES, join(harnessDir, "node_modules"), "dir")
	const build = run([DAFNY, "build", "--target:js", HARNESS, "-o", join(harnessDir, "witness")], HERE)
	harnessOut += `BUILD_EXIT=${build.status}\n${build.out}\n`
	buildExit = build.status
	const built = join(harnessDir, "witness.js")
	check(existsSync(built), "M01: Dafny-computed witness artifact missing")
	if (existsSync(built)) harnessOut += `ARTIFACT_SHA256=${sha256(readFileSync(built))}\n`
	if (existsSync(built)) {
		const executed = run([BUN, built], harnessDir, 120_000)
		harnessOut += `RUN_EXIT=${executed.status}\n${executed.out}\n`
		check(executed.status === 0, `M01: compiled witness exited ${executed.status}`)
		harnessRows = executed.out
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.length > 0)
	}
} finally {
	rmSync(harnessDir, { recursive: true, force: true })
}
writeFileSync(join(OUT_DIR, "harness-witness.txt"), harnessOut)
check(
	JSON.stringify(harnessRows) === JSON.stringify(HARNESS_EXPECTED),
	`M01: executed witness rows differ: got ${JSON.stringify(harnessRows)}`,
)
// Comparator negative control: an intentionally wrong expectation is DETECTED.
const wrongExpectation = HARNESS_EXPECTED.map((l) => l.replace("authority_count=2", "authority_count=3"))
check(
	JSON.stringify(harnessRows) !== JSON.stringify(wrongExpectation),
	"M01: comparator negative control failed — a wrong expectation was not distinguished",
)

// ------------------------------------------------------- M02..M08 adverse mutants
interface MutationSpec {
	readonly id: string
	readonly property: string
	/** The frozen declaration the intended semantic failure MUST bind to. */
	readonly expectedDeclaration: string
	readonly replacements: ReadonlyArray<readonly [string, string]>
	readonly append?: string
}
const MUTATIONS: ReadonlyArray<MutationSpec> = [
	{
		id: "M02",
		property: "conservation — drop one required fact from the committed projection",
		expectedDeclaration: "Theorem_K01_K02_Conservation",
		replacements: [
			[
				"        authority := s.authority,\n        transcript := s.transcript,\n        boundary := Installed(c.boundary),",
				"        authority := s.authority - {ExKey2},\n        transcript := s.transcript,\n        boundary := Installed(c.boundary),",
			],
		],
	},
	{
		id: "M03",
		property: "integrity — replace a preserved fact value while retaining key, scope and count",
		expectedDeclaration: "Theorem_K01_K02_Conservation",
		replacements: [
			[
				"        authority := s.authority,\n        transcript := s.transcript,",
				'        authority := (if ExKey1 in s.authority then s.authority[ExKey1 := Fact("mutated", Active, "x", 1)] else s.authority),\n        transcript := s.transcript,',
			],
		],
	},
	{
		id: "M04",
		property: "non-fabrication — promote a narrative-derived claim into registered authority",
		expectedDeclaration: "Theorem_K01_K02_Conservation",
		replacements: [
			[
				"        authority := s.authority,\n        transcript := s.transcript,",
				'        authority := s.authority[FactKey(NarrativeSummaryProse, s.sessionId, "narrative") := Fact(NarrativeText(c.narrative), Active, "narrative", 0)],\n        transcript := s.transcript,',
			],
		],
		append: '\nfunction NarrativeText(n: seq<Message>): string { if |n| == 0 then "" else n[0].content }\n',
	},
	{
		id: "M05",
		property: "stale candidate admitted — the stale guard is removed",
		expectedDeclaration: "Lemma_StaleRefused",
		replacements: [
			[
				"  else if !FreshBoundary(s, c) then\n    StepResult(Refused(StaleState), s)\n  else\n",
				"  else\n",
			],
		],
	},
	{
		id: "M06",
		property: "scope/projection guard removed — mismatched scope or wrong cutoff/prefix admitted",
		expectedDeclaration: "Lemma_AdmissibleCommits",
		replacements: [
			[
				"  else if !ScopeBound(s, c) || !Projectable(s, c) then\n    StepResult(Refused(PersistenceFailed), s)\n  else if !FreshBoundary(s, c) then\n    StepResult(Refused(StaleState), s)\n  else\n",
				"  else if !FreshBoundary(s, c) then\n    StepResult(Refused(StaleState), s)\n  else\n",
			],
		],
	},
	{
		id: "M07",
		property: "event trace replay — omit authorized events from the modeled trace projection",
		expectedDeclaration: "M07_EventProjectionDiscriminator",
		replacements: [
			["    case AuthorityEventEntry(e) => rest + [e]", "    case AuthorityEventEntry(e) => rest"],
		],
	},
	{
		id: "M08",
		property: "refusal atomicity — a refused stale compaction installs the unauthorized candidate",
		expectedDeclaration: "Lemma_StaleRefused",
		replacements: [
			[
				"    StepResult(Refused(StaleState), s)\n",
				"    StepResult(Refused(StaleState), State(s.sessionId, s.authority, s.transcript, Installed(c.boundary), c.narrative, s.iteration, s.consumption))\n",
			],
		],
	},
]

interface MutantResult {
	readonly id: string
	readonly property: string
	readonly expected_declaration: string
	readonly applied: boolean
	readonly exit: number | null
	readonly verdict: Cfp03Verdict
	readonly reason: string
	readonly semantic_declarations: readonly string[]
	readonly verified: number | null
	readonly errors: number | null
	readonly timeouts: number | null
	readonly mixed_with_timeout: boolean
	readonly only_timeout_at_expected: boolean
	readonly diagnostic: string
}
// Mutants use a bounded per-declaration time limit so collateral timeouts are
// cheap; a timeout is NEVER credited as an intended rejection, and the intended
// semantic failures resolve well within it. The baseline keeps the full limit.
const MUTANT_TIME_LIMIT = 30
const mutantResults: MutantResult[] = []
for (const spec of MUTATIONS) {
	let mutated = modelSource
	let applied = true
	let applyError = ""
	try {
		for (const [find, replace] of spec.replacements) {
			mutated = applyUniqueEdit(mutated, find, replace)
		}
		if (spec.append) mutated += spec.append
	} catch (err) {
		applied = false
		applyError = err instanceof Error ? err.message : String(err)
	}
	const dir = mkdtempSync(join(tmpdir(), `cfp02-${spec.id}-`))
	const path = join(dir, `cfp02.${spec.id}.dfy`)
	let res: ToolResult = { status: null, signal: null, spawnFailed: false, timedOut: false, out: "" }
	let classification: Cfp03Classification
	if (applied) {
		writeFileSync(path, mutated)
		res = run([DAFNY, "verify", `--verification-time-limit:${MUTANT_TIME_LIMIT}`, path], HERE)
		classification = classifyMutantRun(
			{
				status: res.status,
				signal: res.signal,
				spawnFailed: res.spawnFailed,
				timedOut: res.timedOut,
				out: res.out,
				mutatedFile: path,
			},
			spec.expectedDeclaration,
			declarationStarts(mutated),
		)
	} else {
		classification = {
			verdict: "INVALID_INPUT",
			reason: applyError || "mutation recipe did not apply",
			expectedDeclaration: spec.expectedDeclaration,
			semanticDeclarations: [],
			verified: null,
			errors: null,
			timeouts: null,
			mixedWithTimeout: false,
			onlyTimeoutAtExpected: false,
		}
	}
	const diagLines = res.out
		.split("\n")
		.filter((l) => /Error|Related location|verified,/.test(l))
		.slice(0, 12)
	writeFileSync(
		join(OUT_DIR, `mutant-${spec.id}.txt`),
		`EXIT=${res.status}\nVERDICT=${classification.verdict}\nREASON=${classification.reason}\n${res.out}\n`,
	)
	rmSync(dir, { recursive: true, force: true })
	mutantResults.push({
		id: spec.id,
		property: spec.property,
		expected_declaration: spec.expectedDeclaration,
		applied,
		exit: res.status,
		verdict: classification.verdict,
		reason: classification.reason,
		semantic_declarations: classification.semanticDeclarations,
		verified: classification.verified,
		errors: classification.errors,
		timeouts: classification.timeouts,
		mixed_with_timeout: classification.mixedWithTimeout,
		only_timeout_at_expected: classification.onlyTimeoutAtExpected,
		diagnostic: diagLines.join("\n"),
	})
	check(applied, `${spec.id}: mutation recipe did not apply (${applyError})`)
	check(
		classification.verdict === "EXPECTED_PROPERTY_REJECTED",
		`${spec.id}: control verdict ${classification.verdict} (expected EXPECTED_PROPERTY_REJECTED; ${classification.reason})`,
	)
}

// ---------------------------------------------------------------------- receipt
const receipt = {
	act: "ACT-CLINEMM-VTK-CFP-03",
	model: "tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy",
	model_sha256: modelSha,
	runner_sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
	dafny_version: dafnyVersion,
	effective_options: {
		baseline_verification_time_limit_seconds: 120,
		mutant_verification_time_limit_seconds: MUTANT_TIME_LIMIT,
	},
	verifier_version: dafnyVersion,
	expected_proof_declarations: EXPECTED_PROOF_DECLARATIONS,
	verified_floor: VERIFIED_FLOOR,
	baseline: {
		verdict: baselineClassification.verdict,
		verify_exit: verify.status,
		verified: verifiedCount,
		errors: errorCount,
		audit_exit: audit.status,
		no_bypass_failures: errorsFor("NO_BYPASS"),
	},
	m01_positive: {
		verdict: errorsFor("M01").length === 0 ? "PASS" : "FAIL",
		failures: errorsFor("M01"),
		harness_build_exit: buildExit,
		harness_environment_note:
			"host has bun and no node on PATH; the Dafny JS backend emits the artifact then reports a node spawn diagnostic; the criterion is the produced artifact plus its observed execution",
		harness_rows: harnessRows,
		expected_rows: HARNESS_EXPECTED,
	},
	adverse_controls: mutantResults,
	failures,
	overall: failures.length === 0 ? "PASS" : "FAIL",
}
writeFileSync(join(OUT_DIR, "cfp02-formal-verify-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`)
console.log(JSON.stringify(receipt, null, 2))
process.exit(failures.length === 0 ? 0 : 1)
