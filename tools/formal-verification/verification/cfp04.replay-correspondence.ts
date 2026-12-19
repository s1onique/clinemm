// ACT-CLINEMM-VTK-CFP-04 — FAIL-CLOSED REPLAY-CORRESPONDENCE RUNNER.
//
// Verification-only tooling: it proves nothing itself. It runs the PINNED Dafny
// toolchain against the CFP-02 kernel (now carrying the CFP-04 prefix-bounded
// refinement) and the executable replay harness, and emits a receipt only when
// every decision passes:
//
//   baseline   `dafny verify` exits 0 with 0 errors and at least the frozen
//              verified floor, classified by the INCUMBENT fail-closed
//              classifier (cfp02.result-classifier.ts).
//   audit      `dafny audit` reports 0 findings; the comment-stripped source of
//              BOTH the kernel and the harness has no assume / axiom /
//              verify false / expect / extern.
//   harness    `dafny translate js --include-runtime` (verification ENABLED,
//              never `--no-verify`) exits 0 in a CLEAN DISPOSABLE output
//              directory; the emitted JavaScript EXECUTES under bun with exit 0
//              and its rows EQUAL the frozen expected rows; an intentionally
//              wrong expectation is DISTINGUISHED (comparator control).
//   M09 / M10  targeted adverse controls over the NEW CFP-04 declarations fail
//              with a GENUINE SEMANTIC proof-obligation error at the frozen
//              expected declaration (never a timeout-only, which the corrected
//              classifier refuses to credit).
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/cfp04.replay-correspondence.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-VTK-CFP-04

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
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
const HARNESS = join(HERE, "cfp04.replay-harness.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun")
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun")

function arg(name: string): string | null {
	const i = process.argv.indexOf(name)
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null
}
const OUT_DIR = resolve(
	REPO,
	arg("--out-dir") ?? "tools/formal-verification/verification",
)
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
	const proc = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		timeout,
		env,
	})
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
const harnessSource = readFileSync(HARNESS, "utf8")
const harnessSha = sha256(harnessSource)
const dafnyVersion = run([DAFNY, "--version"], REPO).out.trim()

// ---------------------------------------------------------------- no-bypass scan
const forbidden = [
	[/\bassume\b/, "assume"],
	[/\{:axiom\}/, "axiom"],
	[/\{:verify\s+false\}/, "verify false"],
	[/\bexpect\b/, "expect"],
	[/\{:extern\}/, "extern"],
] as const
for (const [label, source] of [
	["kernel", modelSource],
	["harness", harnessSource],
] as const) {
	const stripped = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")
	for (const [re, name] of forbidden) {
		check(!re.test(stripped), `NO_BYPASS: forbidden construct '${name}' present in the ${label}`)
	}
}
const audit = run([DAFNY, "audit", MODEL], REPO)
writeFileSync(join(OUT_DIR, "cfp04-dafny-audit.txt"), `${audit.out}\nEXIT=${audit.status}\n`)
check(audit.status === 0, `NO_BYPASS: dafny audit exited ${audit.status}`)
check(
	/0 findings|no findings/i.test(audit.out) || audit.out.trim() === "",
	`NO_BYPASS: dafny audit reported findings: ${audit.out.slice(0, 300)}`,
)

// ---------------------------------------------------------------- baseline
// FROZEN expected proof-declaration set: the CFP-02/CFP-03 declarations PLUS
// the CFP-04 refinement declarations. K01..K06 / M01..M08 declarations stay in
// the set unchanged.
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
	// CFP-04 refinement
	"Lemma_PrefixCommitConservesAuthority",
	"Lemma_PrefixRefusalPreservesState",
	"Lemma_PrefixCommitPreservesValid",
	"Lemma_PrefixStaleRefused",
	"Lemma_EventTraceAppendEvent",
	"Lemma_EventTraceAppendCompaction",
	"Theorem_CFP04_PrefixReplayEquivalence",
	"Cfp04ConcurrencyRecoveryScheduleWitness",
]
const VERIFIED_FLOOR = 49
const kernelDecls = declarationStarts(modelSource).map((d) => d.name)
for (const decl of EXPECTED_PROOF_DECLARATIONS) {
	check(kernelDecls.includes(decl), `BASELINE: expected proof declaration '${decl}' missing from the kernel`)
}
const baseline = run([DAFNY, "verify", "--verification-time-limit:120", MODEL], HERE)
writeFileSync(join(OUT_DIR, "cfp04-dafny-verify.txt"), `${baseline.out}\nEXIT=${baseline.status}\n`)
const baselineClassification = classifyBaselineRun(
	{
		status: baseline.status ?? -1,
		signal: baseline.signal,
		spawnFailed: baseline.spawnFailed,
		out: baseline.out,
	},
	modelSource,
)
const verifiedMatch = /finished with (\d+) verified, (\d+) errors/.exec(baseline.out)
const verifiedCount = verifiedMatch ? Number(verifiedMatch[1]) : -1
const errorCount = verifiedMatch ? Number(verifiedMatch[2]) : -1
check(
	baselineClassification.verdict === "BASELINE_VERIFIED",
	`BASELINE: verdict ${baselineClassification.verdict} (${baselineClassification.reason})`,
)
check(
	verifiedCount >= VERIFIED_FLOOR,
	`BASELINE: verified count ${verifiedCount} below the frozen floor ${VERIFIED_FLOOR}`,
)


// -------------------------------------- harness: translate (verified) + EXECUTE
const HARNESS_EXPECTED: readonly string[] = [
	"Q02A_PREFIX|outcome=Committed|authority_same=true|transcript_len=5",
	"Q01B_SUCCESSOR|outcome=Committed|transcript_len=6",
	"Q01A_STALE|outcome=Refused(StaleState)|state_unchanged=true",
	"Q03A_CANCELLED|outcome=Refused(Cancelled)|state_unchanged=true",
	"Q02B_INVALID_PREFIX|outcome=Refused(PersistenceFailed)|state_unchanged=true",
	"UNSCOPED|outcome=Refused(PersistenceFailed)|state_unchanged=true",
	"Q05_FINAL|outcome=Committed|authority_same=true|transcript_len=6",
	"REPLAY|authority_equals_event_replay=true|event_count=2|transcript_len=6",
]

const harnessDir = mkdtempSync(join(tmpdir(), "cfp04-harness-"))
let translateExit: number | null = null
let artifactSha: string | null = null
let artifactBytes: number | null = null
let runExit: number | null = null
let harnessRows: string[] = []
let harnessOut = ""
try {
	// TRANSLATION ROUTE: verification stays ENABLED (no --no-verify); the
	// output goes to a CLEAN DISPOSABLE directory, and the emitted artifact is
	// then EXECUTED by bun.
	const translate = run(
		[
			DAFNY,
			"translate",
			"js",
			"--include-runtime",
			HARNESS,
			"-o",
			join(harnessDir, "cfp04witness"),
		],
		HERE,
	)
	harnessOut += `TRANSLATE_EXIT=${translate.status}\n${translate.out}\n`
	translateExit = translate.status
	check(
		translate.status === 0,
		`HARNESS: dafny translate js exited ${translate.status}`,
	)
	const built = join(harnessDir, "cfp04witness.js")
	check(existsSync(built), "HARNESS: translated artifact missing")
	if (existsSync(built)) {
		const bytes = readFileSync(built)
		artifactSha = sha256(bytes)
		artifactBytes = bytes.length
		harnessOut += `ARTIFACT_SHA256=${artifactSha}\nARTIFACT_BYTES=${artifactBytes}\n`
		const executed = run([BUN, built], harnessDir, 120_000)
		harnessOut += `RUN_EXIT=${executed.status}\n${executed.out}\n`
		runExit = executed.status
		check(executed.status === 0, `HARNESS: emitted artifact exited ${executed.status}`)
		harnessRows = executed.out
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.length > 0)
	}
} finally {
	rmSync(harnessDir, { recursive: true, force: true })
}
writeFileSync(join(OUT_DIR, "cfp04-harness-witness.txt"), harnessOut)
check(
	JSON.stringify(harnessRows) === JSON.stringify(HARNESS_EXPECTED),
	`HARNESS: executed rows differ: got ${JSON.stringify(harnessRows)}`,
)
// Comparator negative control: an intentionally wrong expectation is DETECTED.
const wrongExpectation = HARNESS_EXPECTED.map((l) =>
	l.includes("Q01A_STALE") ? l.replace("Refused(StaleState)", "Committed") : l,
)
check(
	JSON.stringify(harnessRows) !== JSON.stringify(wrongExpectation),
	"HARNESS: comparator negative control failed — a wrong expectation was not distinguished",
)


// ------------------------------------------------------- M09 / M10 adverse controls
interface MutationSpec {
	readonly id: string
	readonly property: string
	readonly expectedDeclaration: string
	readonly replacements: ReadonlyArray<readonly [string, string]>
}
const CF_HEAD = [
	"function StepPrefix(s: State, c: Candidate, cancelled: bool): StepResult",
	"  requires ValidConcrete(s)",
	"{",
	"  if cancelled then StepResult(Refused(Cancelled), s)",
	"  else if !ScopeBound(s, c) || !Projectable(s, c) then StepResult(Refused(PersistenceFailed), s)",
	"  else if !FreshBoundary(s, c) then StepResult(Refused(StaleState), s)",
	"  else",
].join("\n")
const MUTATIONS: ReadonlyArray<MutationSpec> = [
	{
		id: "M09",
		property:
			"stale guard removed from the prefix-bounded commit transition (a stale candidate would be admitted)",
		expectedDeclaration: "Lemma_PrefixStaleRefused",
		replacements: [
			[
				CF_HEAD,
				[
					"function StepPrefix(s: State, c: Candidate, cancelled: bool): StepResult",
					"  requires ValidConcrete(s)",
					"{",
					"  if cancelled then StepResult(Refused(Cancelled), s)",
					"  else if !ScopeBound(s, c) || !Projectable(s, c) then StepResult(Refused(PersistenceFailed), s)",
					"  else",
				].join("\n"),
			],
		],
	},
	{
		id: "M10",
		property:
			"prefix-bounded commit drops one required authority fact from the committed state",
		expectedDeclaration: "Lemma_PrefixCommitConservesAuthority",
		replacements: [
			[
				[
					"function Cfp04CommitState(s: State, c: Candidate): State {",
					"  State(s.sessionId, s.authority, s.transcript, Installed(c.boundary), c.narrative, s.iteration, s.consumption)",
					"}",
				].join("\n"),
				[
					"function Cfp04CommitState(s: State, c: Candidate): State {",
					"  State(s.sessionId, s.authority - {Cfp04KeyA}, s.transcript, Installed(c.boundary), c.narrative, s.iteration, s.consumption)",
					"}",
				].join("\n"),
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
const MUTANT_TIME_LIMIT = 60
const mutantResults: MutantResult[] = []
for (const spec of MUTATIONS) {
	let mutated = modelSource
	let applied = true
	let applyError = ""
	try {
		for (const [find, replace] of spec.replacements) {
			mutated = applyUniqueEdit(mutated, find, replace)
		}
	} catch (err) {
		applied = false
		applyError = err instanceof Error ? err.message : String(err)
	}
	const dir = mkdtempSync(join(tmpdir(), `cfp04-${spec.id}-`))
	const path = join(dir, `cfp04.${spec.id}.dfy`)
	let res: ToolResult = {
		status: null,
		signal: null,
		spawnFailed: false,
		timedOut: false,
		out: "",
	}
	let classification: Cfp03Classification
	if (applied) {
		writeFileSync(path, mutated)
		res = run(
			[DAFNY, "verify", `--verification-time-limit:${MUTANT_TIME_LIMIT}`, path],
			HERE,
		)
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
		join(OUT_DIR, `cfp04-mutant-${spec.id}.txt`),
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
	act: "ACT-CLINEMM-VTK-CFP-04",
	model: "tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy",
	model_sha256: modelSha,
	harness: "tools/formal-verification/verification/cfp04.replay-harness.dfy",
	harness_sha256: harnessSha,
	runner_sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
	dafny_version: dafnyVersion,
	effective_options: {
		baseline_verification_time_limit_seconds: 120,
		mutant_verification_time_limit_seconds: MUTANT_TIME_LIMIT,
		harness_translation:
			"dafny translate js --include-runtime (verification ENABLED; no --no-verify)",
		harness_execution: "bun <emitted artifact> in a clean disposable directory",
	},
	expected_proof_declarations: EXPECTED_PROOF_DECLARATIONS,
	verified_floor: VERIFIED_FLOOR,
	baseline: {
		verdict: baselineClassification.verdict,
		verify_exit: baseline.status,
		verified: verifiedCount,
		errors: errorCount,
		audit_exit: audit.status,
		no_bypass_failures: errorsFor("NO_BYPASS"),
	},
	harness_execution: {
		verdict: errorsFor("HARNESS").length === 0 ? "PASS" : "FAIL",
		translate_exit: translateExit,
		artifact_sha256: artifactSha,
		artifact_bytes: artifactBytes,
		run_exit: runExit,
		rows: harnessRows,
		expected_rows: HARNESS_EXPECTED,
		failures: errorsFor("HARNESS"),
	},
	adverse_controls: mutantResults,
	failures,
	overall: failures.length === 0 ? "PASS" : "FAIL",
}
writeFileSync(
	join(OUT_DIR, "cfp04-replay-correspondence-receipt.json"),
	`${JSON.stringify(receipt, null, 2)}\n`,
)
console.log(JSON.stringify(receipt, null, 2))
process.exit(failures.length === 0 ? 0 : 1)

