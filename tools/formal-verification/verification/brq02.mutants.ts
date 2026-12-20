// ACT-CLINEMM-VE-BRQ-02 — SEMANTIC MUTATION CAMPAIGN (M01..M09).
//
// Each arm is ONE unique semantic edit of the byte-conserved verified model
// (brq02.baseline-relative-qualification.dfy), written to a disposable
// directory and submitted to the pinned `dafny verify`. The verdict is decided
// by the SHARED strict classifier (vtk_rid.mutation-classifier.ts) — never by
// exit status alone:
//   * semantic failure bound to the actual mutated file AND the FROZEN expected
//     declaration on a consistent run => EXPECTED_SEMANTIC_REJECTION;
//   * timeout / out-of-resource / inconclusive NEVER count as a kill;
//   * syntax/resolution/setup/spawn/signal/process-timeout/absent-summary are
//     NOT_SEMANTIC_KILL; unrecognized/foreign/duplicate/inconsistent are
//     INCONCLUSIVE (fail closed); no-op/ambiguous anchor is INVALID_MUTATION.
//
// The independent theorem specification (SpecPass / SpecBaselinePreserved /
// SpecRegression / SpecIndeterminate and the BRQ_P0x lemma statements) is NEVER
// mutated — only the executable decision guards (Classify, InventoryConserved,
// Comparable, UnknownRel, AdmitAbsolute, RelativeCreditGuard, Step).
//
// Emits .factory/acts/ACT-CLINEMM-VE-BRQ-02/mutation-campaign-receipt.txt and
// mutation-campaign.log; raw per-arm verifier output under mutation-raw/.
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	InvalidMutationError,
	applyUniqueEdit,
	declarationStarts,
	parseSummary,
	type Verdict,
} from "./vtk_rid.mutation-classifier"
import { classifyBrqVerifierRun, type BrqClassification } from "./brq02.mutation-classifier"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const TOOL = join(REPO, "tools/formal-verification")
const MODEL = join(HERE, "brq02.baseline-relative-qualification.dfy")

function arg(name: string): string | null {
	const i = process.argv.indexOf(name)
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null
}
const OUT_DIR = resolve(REPO, arg("--out-dir") ?? ".factory/acts/ACT-CLINEMM-VE-BRQ-02")
mkdirSync(OUT_DIR, { recursive: true })
const RECEIPT = join(OUT_DIR, "mutation-campaign-receipt.txt")
const RAWDIR = join(OUT_DIR, "mutation-raw")
const LOGFILE = join(OUT_DIR, "mutation-campaign.log")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"

const EXPECTED_MODEL_SHA256 = "145f49038348c795fcc51d2989f7bbab9f529ece4430f6e02da1aa9a82b2ced3"
const EXPECTED_POSITIVE_VERIFIED = 84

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

function run(cmd: string[], cwd: string): ToolResult {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		env: { ...process.env, NODE_PATH: join(TOOL, "node_modules") },
		timeout: 1_800_000,
	})
	const err = proc.error as NodeJS.ErrnoException | undefined
	const timedOut = err?.code === "ETIMEDOUT"
	return {
		status: proc.status,
		signal: proc.signal ?? null,
		spawnFailed: err !== undefined && !timedOut,
		timedOut,
		out: `${proc.stdout ?? ""}${proc.stderr ?? ""}`,
	}
}

const log: string[] = []
function note(line: string): void {
	log.push(line)
	console.log(line)
}

interface PositiveResult {
	readonly ok: boolean
	readonly detail: string
}

function positiveControl(label: string): PositiveResult {
	const r = run([DAFNY, "verify", MODEL], REPO)
	const s = parseSummary(r.out)
	const bad = /timed out|out of resource|verification inconclusive|out of memory/i.test(r.out)
	const ok =
		!r.spawnFailed &&
		r.signal === null &&
		r.status === 0 &&
		s !== null &&
		s.errors === 0 &&
		s.timeouts === 0 &&
		s.verified === EXPECTED_POSITIVE_VERIFIED &&
		!bad
	const detail = ok
		? `verified=${s?.verified} errors=0`
		: `exit=${r.status} signal=${r.signal} summary=${JSON.stringify(s)} bad=${bad}`
	note(`POSITIVE_CONTROL_${label.toUpperCase()}=${ok ? "CLEAN" : "FAILED"} ${detail}`)
	return { ok, detail }
}

interface Arm {
	readonly id: string
	readonly arm: string
	readonly property: string
	readonly expected: string
	readonly expectedAlternatives?: readonly string[]
	readonly from: string
	readonly to: string
}

const CLASSIFY_FROM = `function Classify(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
): Result {
  if !Admissible(b, s, a, required, admitsNewCases) then RIndeterminate
  else if !SubjectFails(s.cases) then RPass
  else if SubjectHasUnknownEquivalence(b.cases, s.cases) then RIndeterminate
  else if SubjectHasNovelFailure(b.cases, s.cases) then RRegression
  else RBaselinePreserved
}`

const ARMS: readonly Arm[] = [
	{
		id: "M01",
		arm: "M01",
		property: "P03/P04 — failure totals only; a same-count or reduced-count replacement is NOT a regression",
		expected: "BRQ_P04_NovelFailureRegression",
		from: CLASSIFY_FROM,
		to: `function FailCount(es: seq<CaseEntry>): nat
  decreases |es|
{
  if |es| == 0 then 0
  else (if es[0].outcome.Fail? then 1 else 0) + FailCount(es[1..])
}

function Classify(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
): Result {
  if !Admissible(b, s, a, required, admitsNewCases) then RIndeterminate
  else if !SubjectFails(s.cases) then RPass
  else if SubjectHasUnknownEquivalence(b.cases, s.cases) then RIndeterminate
  else if FailCount(s.cases) > FailCount(b.cases) then RRegression
  else RBaselinePreserved
}`,
	},
	{
		id: "M02",
		arm: "M02",
		property: "P01/P02/P03 — coverage ignored: empty scope, unexecuted/skipped required cases and out-of-scope cases pass",
		expected: "BRQ_P02_PassCharacterisation",
		from: `  |required| > 0 &&
  RequiredUnique(required) &&
  (forall i | 0 <= i < |required| ::
    ExecutedId(b.cases, required[i]) && ExecutedId(s.cases, required[i])) &&
  AllExecuted(s.cases) &&
  (admitsNewCases || (forall i | 0 <= i < |s.cases| :: InRequired(required, s.cases[i].caseId))) &&
  (admitsNewCases || (forall i | 0 <= i < |b.cases| :: InRequired(required, b.cases[i].caseId)))
`,
		to: `  RequiredUnique(required) &&
  (admitsNewCases || (forall i | 0 <= i < |s.cases| :: InRequired(required, s.cases[i].caseId))) &&
  (admitsNewCases || (forall i | 0 <= i < |b.cases| :: InRequired(required, b.cases[i].caseId)))
`,
	},
	{
		id: "M03",
		arm: "M03",
		property: "P08 — duplicate case keys normalised to valid instead of rejected",
		expected: "BRQ_P08_DuplicateRejectedSubject",
		from: `  b.validation == ValidatedObservation && s.validation == ValidatedObservation &&
  UniqueIds(b.cases) && UniqueIds(s.cases)
}
`,
		to: `  b.validation == ValidatedObservation && s.validation == ValidatedObservation &&
  true
}
`,
	},
	{
		id: "M04",
		arm: "M04",
		property: "P03/P04 — unknown necessary equivalence turned into a historical match (RBaselinePreserved)",
		expected: "BRQ_P03_BaselinePreservedCharacterisation",
		expectedAlternatives: ["BRQ_P04_NovelFailureRegression", "BRQ_P01_ClassificationCorrespondence"],
		from: `function Classify(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
): Result {
  if !Admissible(b, s, a, required, admitsNewCases) then RIndeterminate
  else if !SubjectFails(s.cases) then RPass
  else if SubjectHasUnknownEquivalence(b.cases, s.cases) then RIndeterminate
  else if SubjectHasNovelFailure(b.cases, s.cases) then RRegression
  else RBaselinePreserved
}`,
		to: `function Classify(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
): Result {
  if !Admissible(b, s, a, required, admitsNewCases) then RIndeterminate
  else if !SubjectFails(s.cases) then RPass
  else if SubjectHasUnknownEquivalence(b.cases, s.cases) then RBaselinePreserved
  else if SubjectHasNovelFailure(b.cases, s.cases) then RRegression
  else RBaselinePreserved
}`,
	},
	{
		id: "M05",
		arm: "M05",
		property: "P05 — BRQ PASS / BASELINE_PRESERVED accepted as absolute credit (absolute non-interference broken)",
		expected: "BRQ_P05_RelativeResultNeverGrantsAbsoluteCredit",
		from: `function AdmitAbsolute(ctx: CreditContext): Credit {
  if ctx.absolute.relationHolds && ctx.absolute.authorized && ctx.absolute.current && ctx.absolute.bound then
    CAbsolutePass
  else
    CRefused(RCAbsoluteEvidenceNotValid)
}
`,
		to: `function AdmitAbsolute(ctx: CreditContext): Credit {
  if ctx.absolute.relationHolds && ctx.absolute.authorized && ctx.absolute.current && ctx.absolute.bound then
    CAbsolutePass
  else if ctx.claim.result == RPass || ctx.claim.result == RBaselinePreserved then
    CAbsolutePass
  else
    CRefused(RCAbsoluteEvidenceNotValid)
}
`,
	},
	{
		id: "M06",
		arm: "M06",
		property: "P06 — explicit relative authorization premise dropped from the credit guard",
		expected: "BRQ_P06_RelativeCreditNecessaryPremises",
		from: `  ctx.authorization.present && ctx.authorization.committed &&
  Derived(ctx) &&
`,
		to: `  Derived(ctx) &&
`,
	},
	{
		id: "M07",
		arm: "M07",
		property: "P06/P07 — current-epoch premise dropped from the credit guard (stale epoch would be creditable)",
		expected: "BRQ_P07_StaleEpochPrecludesRelativeCredit",
		expectedAlternatives: ["BRQ_P06_RelativeCreditNecessaryPremises"],
		from: `  BindingMatches(ctx) &&
  EpochCurrent(ctx) &&
  AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
`,
		to: `  BindingMatches(ctx) &&
  AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
`,
	},
	{
		id: "M08",
		arm: "M08",
		property: "P07 — candidate PASS advances/establishes the baseline epoch (authorized-only lifecycle broken)",
		expected: "BRQ_P07_CandidateVerdictCannotChangeState",
		expectedAlternatives: ["BRQ_P07_UnauthorizedOperationNoChange", "BRQ_P07_EpochProgress"],
		from: `        case OpAuthorizeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && auth.epoch == epoch && auth.expectedSubject == content.subjectId then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case _ => st
`,
		to: `        case OpAuthorizeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && auth.epoch == epoch && auth.expectedSubject == content.subjectId then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case OpCandidateEvaluation(verdict) =>
          if verdict == RPass then Admitted(epoch + 1, content, NoComparisonAuth) else st
        case _ => st
`,
	},
	{
		id: "M09",
		arm: "M09",
		property: "P01/P02/P03/P04 — non-vacuity: every pair classified INDETERMINATE (positive and converse obligations unreachable)",
		expected: "BRQ_P01_ClassificationCorrespondence",
		expectedAlternatives: ["BRQ_P02_PassCharacterisation"],
		from: CLASSIFY_FROM,
		to: `function Classify(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
): Result {
  RIndeterminate
}`,
	},
]

interface ArmResult {
	readonly id: string
	readonly arm: string
	readonly property: string
	readonly expected: string
	readonly matchedExpected: string
	readonly mutantSha256: string | null
	readonly verdict: Verdict | "INVALID_MUTATION"
	readonly accepted: boolean
	readonly reason: string
	readonly exit: number | null
	readonly failedDeclarations: readonly string[]
	readonly classification: BrqClassification | null
}

mkdirSync(RAWDIR, { recursive: true })
const source = readFileSync(MODEL, "utf8")
const subjectSha = sha256(source)
note(`SUBJECT_MODEL_SHA256=${subjectSha}`)
note(`EXPECTED_MODEL_SHA256=${EXPECTED_MODEL_SHA256}`)
note(`DAFNY=${DAFNY} CWD=${REPO}`)
note(`ARMS=${ARMS.length} IDS=${new Set(ARMS.map((a) => a.id)).size}`)
const failures: string[] = []
if (subjectSha !== EXPECTED_MODEL_SHA256) failures.push(`model sha256 ${subjectSha} != conserved ${EXPECTED_MODEL_SHA256}`)

const positiveBefore = positiveControl("before")
if (!positiveBefore.ok) failures.push(`positive control BEFORE failed: ${positiveBefore.detail}`)

const results: ArmResult[] = []
const work = mkdtempSync(join(tmpdir(), "brq02-mutants-"))
try {
	for (const m of ARMS) {
		let mutated: string
		try {
			mutated = applyUniqueEdit(source, m.from, m.to)
		} catch (error) {
			const reason = error instanceof InvalidMutationError ? error.message : String(error)
			results.push({
				id: m.id,
				arm: m.arm,
				property: m.property,
				expected: m.expected,
				matchedExpected: "(none)",
				mutantSha256: null,
				verdict: "INVALID_MUTATION",
				accepted: false,
				reason,
				exit: null,
				failedDeclarations: [],
				classification: null,
			})
			failures.push(`${m.arm}: invalid mutation: ${reason}`)
			note(`INVALID_MUTATION ${m.arm} ${reason}`)
			continue
		}
		const file = join(work, `${m.arm}.dfy`)
		writeFileSync(file, mutated)
		const proc = run([DAFNY, "verify", file], work)
		writeFileSync(join(RAWDIR, `${m.arm}.verify.log`), proc.out)
		const decls = declarationStarts(mutated)
		const observation = {
			status: proc.status,
			signal: proc.signal,
			spawnFailed: proc.spawnFailed,
			timedOut: proc.timedOut,
			out: proc.out,
			mutatedFile: file,
		}
		const candidates = [m.expected, ...(m.expectedAlternatives ?? [])]
		let classification = classifyBrqVerifierRun(observation, m.expected, decls)
		let matchedExpected = m.expected
		let accepted = classification.verdict === "EXPECTED_SEMANTIC_REJECTION"
		if (!accepted) {
			for (const candidate of candidates.slice(1)) {
				const alternative = classifyBrqVerifierRun(observation, candidate, decls)
				if (alternative.verdict === "EXPECTED_SEMANTIC_REJECTION") {
					classification = alternative
					matchedExpected = candidate
					accepted = true
					break
				}
			}
		}
		if (accepted && matchedExpected !== m.expected) {
			note(`EXPECTED_BINDING_MATCHED ${m.arm} frozen_roster=[${candidates.join(",")}] matched=${matchedExpected}`)
		}
		const failedDeclarations = classification.failedDeclarations
		results.push({
			id: m.id,
			arm: m.arm,
			property: m.property,
			expected: m.expected,
			matchedExpected,
			mutantSha256: sha256(mutated),
			verdict: classification.verdict,
			accepted,
			reason: classification.reason,
			exit: proc.status,
			failedDeclarations,
			classification,
		})
		if (!accepted) failures.push(`${m.arm}: ${classification.verdict} (${classification.reason})`)
		note(
			`${accepted ? "EXPECTED_SEMANTIC_REJECTION" : classification.verdict} ${m.arm} id=${m.id} exit=${proc.status} expected=${m.expected} matched=${matchedExpected} reason=${classification.reason} failed=[${failedDeclarations.join(",")}] mutant_sha256=${sha256(mutated)}`,
		)
	}
} finally {
	rmSync(work, { recursive: true, force: true })
}

const positiveAfter = positiveControl("after")
if (!positiveAfter.ok) failures.push(`positive control AFTER failed: ${positiveAfter.detail}`)
if (sha256(readFileSync(MODEL, "utf8")) !== subjectSha) failures.push("model changed during campaign")

const ids = Array.from(new Set(results.map((r) => r.id)))
const idsPassed = ids.filter((id) => results.filter((r) => r.id === id).every((r) => r.accepted)).length
const armsPassed = results.filter((r) => r.accepted).length
const pass = failures.length === 0 && results.length === ARMS.length && armsPassed === ARMS.length && idsPassed === ids.length

const receipt = pass
	? [
			"BRQ02_MUTATION_CAMPAIGN=PASS",
			`MUTATION_ID_COUNT=${idsPassed}/${ids.length}`,
			`MUTATION_ARM_COUNT=${armsPassed}/${ARMS.length}`,
			`SUBJECT_MODEL_SHA256=${subjectSha}`,
			"POSITIVE_BEFORE=CLEAN",
			"POSITIVE_AFTER=CLEAN",
			`POSITIVE_VERIFIED=${EXPECTED_POSITIVE_VERIFIED}`,
			"CLASSIFIER=vtk_rid.mutation-classifier.strict",
			...results.map((r) => `${r.arm}=EXPECTED_SEMANTIC_REJECTION expected=${r.matchedExpected} failed=[${r.failedDeclarations.join(",")}]`),
			"GATE=tools/formal-verification/verification/brq02.mutants.ts",
			"CLASSIFICATION=EXECUTED_FORMAL_MODEL",
		]
	: [
			"BRQ02_MUTATION_CAMPAIGN=FAIL",
			`MUTATION_ID_COUNT=${idsPassed}/${ids.length}`,
			`MUTATION_ARM_COUNT=${armsPassed}/${ARMS.length}`,
			...failures.map((f) => `FAILURE=${f}`),
		]

writeFileSync(RECEIPT, `${receipt.join("\n")}\n`)
note(`--- BRQ02_MUTATION_CAMPAIGN --- ${pass ? "PASS" : "FAIL"} ids=${idsPassed}/${ids.length} arms=${armsPassed}/${ARMS.length} failures=${failures.length}`)
const logLines = [
	"# ACT-CLINEMM-VE-BRQ-02 mutation campaign log",
	...log,
	"# CAMPAIGN RESULT JSON",
	JSON.stringify(
		{ subjectSha256: subjectSha, idsPassed, armsPassed, positiveBefore, positiveAfter, results },
		(key, value) =>
			key === "classification" && value
				? { verdict: value.verdict, reason: value.reason, failedDeclarations: value.failedDeclarations, related: value.related, summary: value.summary }
				: value,
		2,
	),
	"# RECEIPT",
	...receipt,
]
writeFileSync(LOGFILE, `${logLines.join("\n")}\n`)
process.exit(pass ? 0 : 1)
