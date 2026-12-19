// ACT-CLINEMM-VTK-CFP-05 — FAIL-CLOSED BOUNDED-SELECTION CORRESPONDENCE RUNNER.
//
// Verification-only tooling: it proves nothing itself. It runs the PINNED Dafny
// toolchain against the CFP-02 kernel (now carrying the CFP-05 bounded-selection
// refinement) and the EXECUTABLE selection harness, and emits a receipt only
// when every decision passes:
//
//   baseline    `dafny verify` exits 0 with 0 errors and at least the frozen
//               verified floor (parent CFP-04 floor 76), classified by the
//               INCUMBENT fail-closed classifier (cfp02.result-classifier.ts).
//   audit       `dafny audit` reports 0 findings; comment-stripped source of
//               BOTH kernel and harness has no assume / axiom / verify false /
//               expect / extern.
//   harness     `dafny translate js --include-runtime` (verification ENABLED,
//               never `--no-verify`) exits 0 in a CLEAN DISPOSABLE output
//               directory; the emitted JavaScript EXECUTES under bun with exit
//               0 and its PRODUCED rows EQUAL the frozen expected rows; a
//               deliberately wrong expectation is DISTINGUISHED.
//   M02..M10    PRIOR CFP-02/CFP-04 adverse controls REQUALIFIED verbatim: each
//               fails with a GENUINE SEMANTIC proof-obligation error at its
//               frozen expected declaration.
//   M11..M15    NEW CFP-05 semantic controls (cap removed, wrong side/order,
//               fabricated eligible identity, eligible fact dropped under cap,
//               unconditional availability asserted) each killed ONLY by the
//               expected semantic verifier failure.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/cfp05.selection-correspondence.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-VTK-CFP-05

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
const HARNESS = join(HERE, "cfp05.selection-harness.dfy")
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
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
writeFileSync(join(OUT_DIR, "cfp05-dafny-audit.txt"), `${audit.out}\nEXIT=${audit.status}\n`)
check(audit.status === 0, `NO_BYPASS: dafny audit exited ${audit.status}`)
check(
	/0 findings|no findings/i.test(audit.out) || audit.out.trim() === "",
	`NO_BYPASS: dafny audit reported findings: ${audit.out.slice(0, 300)}`,
)

// ---------------------------------------------------------------- baseline
// FROZEN expected proof-declaration set: CFP-02/03 + CFP-04 + CFP-05.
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
	// CFP-05 bounded selection refinement
	"Lemma_SelectK_Bounded",
	"Lemma_SelectK_ExactUnderCap",
	"Lemma_SelectK_OverCap",
	"Lemma_OverflowPartition",
	"Lemma_SelectedMemberOfEligible",
	"Lemma_OmittedMemberOfEligible",
	"Lemma_OmittedNotSelected",
	"Lemma_AtKPlusOneOmitted",
	"Lemma_EligibleKeysInPrefix",
	"Lemma_EligibleDistinct",
	"Lemma_SelectKDistinct",
	"Lemma_EligibleOfDistinct",
	"Lemma_StepPrefixPreservesValid",
	"Lemma_SelectedBackedByTranscript",
	"Theorem_K11_AuthorityFrame",
	"Theorem_K12_BoundAndExactness",
	"Theorem_K13_OverflowAccounting",
	"Theorem_K13_NarrativeIndependence",
	"Cfp05SequentialCompositionWitness",
	"Theorem_K15_ConditionalAvailability",
	"Theorem_K15_UnconditionalAvailabilityCounterexample",
]
// Parent CFP-04 verified count floor (76). The actual count is recorded, never assumed.
const VERIFIED_FLOOR = 76
const kernelDecls = declarationStarts(modelSource).map((d) => d.name)
for (const decl of EXPECTED_PROOF_DECLARATIONS) {
	check(kernelDecls.includes(decl), `BASELINE: expected proof declaration '${decl}' missing from the kernel`)
}
const baseline = run([DAFNY, "verify", "--verification-time-limit:120", MODEL], HERE)
writeFileSync(join(OUT_DIR, "cfp05-dafny-verify.txt"), `${baseline.out}\nEXIT=${baseline.status}\n`)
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
	"CAP|value=12",
	"UNDER_K|eligible=11|selected=11|omitted=0|exact=true",
	"AT_K|eligible=12|selected=12|omitted=0|exact=true",
	"OVER_K|eligible=13|selected=12|omitted=1|omitted_oldest=true|selected_newest=true",
	"REPLACE|before_selected=2|after_selected=2|evicted_oldest=true|included_new=true|authority_same=true|transcript_len=5",
	"AVAILABILITY|no_fallback=false|with_fallback=true",
]

const harnessDir = mkdtempSync(join(tmpdir(), "cfp05-harness-"))
let translateExit: number | null = null
let artifactSha: string | null = null
let artifactBytes: number | null = null
let runExit: number | null = null
let harnessRows: string[] = []
let harnessOut = ""
try {
	symlinkSync(NODE_MODULES, join(harnessDir, "node_modules"), "dir")
	const translate = run(
		[DAFNY, "translate", "js", "--include-runtime", HARNESS, "-o", join(harnessDir, "cfp05witness")],
		HERE,
	)
	harnessOut += `TRANSLATE_EXIT=${translate.status}\n${translate.out}\n`
	translateExit = translate.status
	check(translate.status === 0, `HARNESS: dafny translate js exited ${translate.status}`)
	const built = join(harnessDir, "cfp05witness.js")
	check(existsSync(built), "HARNESS: translated artifact missing")
	if (existsSync(built)) {
		const bytes = readFileSync(built)
		artifactSha = sha256(bytes)
		artifactBytes = bytes.length
		harnessOut += `ARTIFACT_PATH=cfp05witness.js (clean disposable directory)\nARTIFACT_SHA256=${artifactSha}\nARTIFACT_BYTES=${artifactBytes}\n`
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
writeFileSync(join(OUT_DIR, "cfp05-harness-witness.txt"), harnessOut)
check(
	JSON.stringify(harnessRows) === JSON.stringify(HARNESS_EXPECTED),
	`HARNESS: executed rows differ: got ${JSON.stringify(harnessRows)}`,
)
// Comparator negative control: an intentionally wrong expectation is DETECTED.
const wrongExpectation = HARNESS_EXPECTED.map((l) =>
	l.includes("OVER_K") ? l.replace("omitted=1", "omitted=2") : l,
)
check(
	JSON.stringify(harnessRows) !== JSON.stringify(wrongExpectation),
	"HARNESS: comparator negative control failed — a wrong expectation was not distinguished",
)

// --------------------------------------------------- adverse semantic controls
interface MutationSpec {
	readonly id: string
	readonly group: "PRIOR_REQUALIFY" | "CFP05_NEW"
	readonly property: string
	/** The frozen declaration the intended semantic failure MUST bind to. */
	readonly expectedDeclaration: string
	readonly replacements: ReadonlyArray<readonly [string, string]>
	readonly append?: string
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
	// ---- PRIOR CFP-02 M02..M08 controls, requalified verbatim ----
	{
		id: "M02",
		group: "PRIOR_REQUALIFY",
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
		group: "PRIOR_REQUALIFY",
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
		group: "PRIOR_REQUALIFY",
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
		group: "PRIOR_REQUALIFY",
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
		group: "PRIOR_REQUALIFY",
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
		group: "PRIOR_REQUALIFY",
		property: "event trace replay — omit authorized events from the modeled trace projection",
		expectedDeclaration: "M07_EventProjectionDiscriminator",
		replacements: [["    case AuthorityEventEntry(e) => rest + [e]", "    case AuthorityEventEntry(e) => rest"]],
	},
	{
		id: "M08",
		group: "PRIOR_REQUALIFY",
		property: "refusal atomicity — a refused stale compaction installs the unauthorized candidate",
		expectedDeclaration: "Lemma_StaleRefused",
		replacements: [
			[
				"    StepResult(Refused(StaleState), s)\n",
				"    StepResult(Refused(StaleState), State(s.sessionId, s.authority, s.transcript, Installed(c.boundary), c.narrative, s.iteration, s.consumption))\n",
			],
		],
	},
	// ---- PRIOR CFP-04 M09..M10 controls, requalified verbatim ----
	{
		id: "M09",
		group: "PRIOR_REQUALIFY",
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
		group: "PRIOR_REQUALIFY",
		property: "prefix-bounded commit drops one required authority fact from the committed state",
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
	// ---- NEW CFP-05 targeted semantic controls ----
	{
		id: "M11",
		group: "CFP05_NEW",
		property: "cap removed — SelectK returns EVERY eligible record (no bounded selection)",
		expectedDeclaration: "Lemma_SelectK_Bounded",
		replacements: [
			[
				"function SelectK(es: seq<FactKey>, k: nat): seq<FactKey> {\n  if |es| <= k then es else es[|es| - k ..]\n}",
				"function SelectK(es: seq<FactKey>, k: nat): seq<FactKey> {\n  es\n}",
			],
		],
	},
	{
		id: "M12",
		group: "CFP05_NEW",
		property: "wrong side/order — SelectK keeps the OLDEST k eligible records instead of the newest k",
		expectedDeclaration: "Lemma_SelectK_OverCap",
		replacements: [
			[
				"  if |es| <= k then es else es[|es| - k ..]",
				"  if |es| <= k then es else es[.. k]",
			],
		],
	},
	{
		id: "M13",
		group: "CFP05_NEW",
		property: "fabrication permitted — EligibleOutcomes invents an unregistered eligible identity",
		expectedDeclaration: "Lemma_EligibleKeysInPrefix",
		replacements: [
			[
				"    if |RegisteredKeys(t[count - 1])| == 1\n    then rest + RegisteredKeys(t[count - 1])\n    else rest",
				'    if |RegisteredKeys(t[count - 1])| == 1\n    then rest + [FactKey(EvidenceAndVerification, "cfp05-fabricated", "fabricated")]\n    else rest',
			],
		],
	},
	{
		id: "M14",
		group: "CFP05_NEW",
		property: "eligible fact dropped under the cap — SelectK returns [] when |es| <= k",
		expectedDeclaration: "Lemma_SelectK_ExactUnderCap",
		replacements: [
			[
				"  if |es| <= k then es else es[|es| - k ..]",
				"  if |es| <= k then [] else es[|es| - k ..]",
			],
		],
	},
	{
		id: "M15",
		group: "CFP05_NEW",
		property: "unconditional availability wrongly concluded — AvailableFor is defined as true",
		expectedDeclaration: "Theorem_K15_UnconditionalAvailabilityCounterexample",
		replacements: [
			[
				"  forall r: FactKey :: r in required ==> (r in selected || r in tail || r in fallback)",
				"  true",
			],
		],
	},
]



interface MutantResult {
	readonly id: string
	readonly group: "PRIOR_REQUALIFY" | "CFP05_NEW"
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
		if (spec.append) mutated += spec.append
	} catch (err) {
		applied = false
		applyError = err instanceof Error ? err.message : String(err)
	}
	const dir = mkdtempSync(join(tmpdir(), `cfp05-${spec.id}-`))
	const path = join(dir, `cfp05.${spec.id}.dfy`)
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
		join(OUT_DIR, `cfp05-mutant-${spec.id}.txt`),
		`EXIT=${res.status}\nVERDICT=${classification.verdict}\nREASON=${classification.reason}\n${res.out}\n`,
	)
	rmSync(dir, { recursive: true, force: true })
	mutantResults.push({
		id: spec.id,
		group: spec.group,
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
	act: "ACT-CLINEMM-VTK-CFP-05",
	model: "tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy",
	model_sha256: modelSha,
	harness: "tools/formal-verification/verification/cfp05.selection-harness.dfy",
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
	prior_proof_regression_floor: VERIFIED_FLOOR,
	baseline: {
		verdict: baselineClassification.verdict,
		verify_exit: baseline.status,
		verified: verifiedCount,
		errors: errorCount,
		audit_exit: audit.status,
		no_bypass_failures: errorsFor("NO_BYPASS"),
	},
	m01_positive: {
		verdict: errorsFor("HARNESS").length === 0 && errorsFor("BASELINE").length === 0 ? "PASS" : "FAIL",
		failures: [...errorsFor("HARNESS"), ...errorsFor("BASELINE")],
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
	requalified_prior_controls: mutantResults.filter((m) => m.group === "PRIOR_REQUALIFY").map((m) => m.id),
	new_cfp05_controls: mutantResults.filter((m) => m.group === "CFP05_NEW").map((m) => m.id),
	failures,
	overall: failures.length === 0 ? "PASS" : "FAIL",
}
writeFileSync(
	join(OUT_DIR, "cfp05-selection-correspondence-receipt.json"),
	`${JSON.stringify(receipt, null, 2)}\n`,
)
console.log(JSON.stringify(receipt, null, 2))
process.exit(failures.length === 0 ? 0 : 1)

