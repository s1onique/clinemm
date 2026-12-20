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

const EXPECTED_MODEL_SHA256 = "7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8"
const EXPECTED_POSITIVE_VERIFIED = 127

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
		expectedAlternatives: ["BRQ_P01_ClassificationCorrespondence", "BRQ_P03_BaselinePreservedCharacterisation"],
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
		expectedAlternatives: ["BRQ_P01_ClassificationCorrespondence", "C1_P03_BaselineInventoryAuthoritative"],
		from: `  |required| > 0 &&
  RequiredUnique(required) &&
  // no unexplained extra baseline case: every baseline case belongs to required
  (forall i | 0 <= i < |b.cases| :: InRequired(required, b.cases[i].caseId)) &&
  // every required case exists and is executed in the baseline
  (forall i | 0 <= i < |required| :: ExecutedId(b.cases, required[i])) &&
  AllExecuted(b.cases) &&
  // every required case is executed in the candidate
  (forall i | 0 <= i < |required| :: ExecutedId(s.cases, required[i])) &&
  AllExecuted(s.cases) &&
  // closed inventory: every candidate case is in the required universe;
  // authorized expansion: additional candidate cases are allowed (additive only)
  (admitsNewCases || (forall i | 0 <= i < |s.cases| :: InRequired(required, s.cases[i].caseId)))
}`,
		to: `  RequiredUnique(required) &&
  (admitsNewCases || (forall i | 0 <= i < |s.cases| :: InRequired(required, s.cases[i].caseId)))
}`,
	},
	{
		id: "M03",
		arm: "M03",
		property: "P08 — duplicate case keys normalised to valid instead of rejected",
		expected: "BRQ_P08_DuplicateRejectedSubject",
		expectedAlternatives: ["BRQ_P08_DuplicateRejectedBaseline", "BRQ_P01_ClassificationCorrespondence"],
		from: `  b.validation == ValidatedObservation && s.validation == ValidatedObservation &&
  UniqueIds(b.cases) && UniqueIds(s.cases)
}`,
		to: `  b.validation == ValidatedObservation && s.validation == ValidatedObservation &&
  true
}`,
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
		expectedAlternatives: ["C1_P06_NoRelativeEvidenceGrantsAbsolute", "BRQ_P05_AbsoluteCreditConservation"],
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
		expectedAlternatives: ["C1_P06_AuthorizedFactsGiveCredit", "C1_P06_GuardGivesCredit"],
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
		expectedAlternatives: ["BRQ_P06_RelativeCreditNecessaryPremises", "C1_P01_BadEpochOrBaselineNoCredit", "C1_P01_NoCurrentComparisonNoCredit"],
		from: `  Derived(ctx) &&
  EpochCurrent(ctx) &&
  BaselineObservationMatches(ctx) &&
`,
		to: `  Derived(ctx) &&
  BaselineObservationMatches(ctx) &&
`,
	},
	{
		id: "M08",
		arm: "M08",
		property: "P07 — candidate PASS advances/establishes the baseline epoch (authorized-only lifecycle broken)",
		expected: "BRQ_P07_CandidateVerdictCannotChangeState",
		expectedAlternatives: ["BRQ_P07_UnauthorizedOperationNoChange", "BRQ_P07_EpochProgress", "C1_P02_CandidateVerdictCannotAuthorizeOrAdvance"],
		from: `        case OpAuthorizeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && cmp.NoComparisonAuth? &&
             ComparisonAuthWellFormed(content, epoch, auth) then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case OpSupersedeComparison(auth, authorized, hostOperator) =>
`,
		to: `        case OpAuthorizeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && cmp.NoComparisonAuth? &&
             ComparisonAuthWellFormed(content, epoch, auth) then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case OpCandidateEvaluation(verdict) =>
          if verdict == RPass then Admitted(epoch + 1, content, NoComparisonAuth) else st
        case OpSupersedeComparison(auth, authorized, hostOperator) =>
`,
	},
	{
		id: "M09",
		arm: "M09",
		property: "P01/P02/P03/P04 — non-vacuity: every pair classified INDETERMINATE (positive and converse obligations unreachable)",
		expected: "BRQ_P01_ClassificationCorrespondence",
		expectedAlternatives: ["BRQ_P02_PassCharacterisation", "BRQ_P03_BaselinePreservedCharacterisation"],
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

	{
		id: "C1-M01",
		arm: "C1-M01",
		property: "C1-P01 — current comparison binding guard dropped: a stale/absent stored comparison would be creditable",
		expected: "C1_P01_NoCurrentComparisonNoCredit",
		expectedAlternatives: ["C1_P02_SupersededAuthorizationRefused", "C1_P01_CreditableReferencesStoredAuthority", "BRQ_P06_RelativeCreditNecessaryPremises"],
		from: `predicate EpochCurrent(ctx: CreditContext) {
  CurrentComparisonMatches(ctx) && EpochAndBaselineCurrent(ctx)
}
`,
		to: `predicate EpochCurrent(ctx: CreditContext) {
  EpochAndBaselineCurrent(ctx)
}
`,
	},
	{
		id: "C1-M02",
		arm: "C1-M02",
		property: "C1-P02 — wrong candidate-vs-baseline comparison restored (authorize requires candidate == baseline)",
		expected: "C1_P02_EstablishThenAuthorizeDistinctCandidate",
		expectedAlternatives: ["BRQ_P07_ComparisonAuthorizationBoundToEpoch", "C1_P06_AuthorizedFactsGiveCredit"],
		from: `        case OpAuthorizeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && cmp.NoComparisonAuth? &&
             ComparisonAuthWellFormed(content, epoch, auth) then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case OpSupersedeComparison(auth, authorized, hostOperator) =>
`,
		to: `        case OpAuthorizeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && cmp.NoComparisonAuth? &&
             ComparisonAuthWellFormed(content, epoch, auth) &&
             auth.scope.currentSubject == content.subjectId then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case OpSupersedeComparison(auth, authorized, hostOperator) =>
`,
	},
	{
		id: "C1-M03",
		arm: "C1-M03",
		property: "C1-P01 — immutable baseline observation identity ignored (same source substitutes for the established observation)",
		expected: "C1_P01_CreditableReferencesStoredAuthority",
		expectedAlternatives: ["C1_P01_NoCurrentComparisonNoCredit", "BRQ_P07_StaleEpochPrecludesRelativeCredit"],
		from: `predicate BaselineObservationMatches(ctx: CreditContext) {
  ctx.baseline.obsId == ctx.authorization.auth.baselineObsId
}
`,
		to: `predicate BaselineObservationMatches(ctx: CreditContext) {
  ctx.baseline.subjectId == ctx.authorization.auth.scope.baselineSubject
}
`,
	},
	{
		id: "C1-M03B",
		arm: "C1-M03B",
		property: "C1-P02 — current comparison revision ignored (stored comparison identity compared by scope only)",
		expected: "C1_P02_SupersededAuthorizationRefused",
		expectedAlternatives: ["C1_P01_CreditableReferencesStoredAuthority", "C1_P01_NoCurrentComparisonNoCredit"],
		from: `predicate CurrentComparisonMatches(ctx: CreditContext) {
  ctx.state.Admitted? &&
  ctx.state.comparison.ComparisonAuthorized? &&
  ctx.authorization.auth == ctx.state.comparison.auth
}
`,
		to: `predicate CurrentComparisonMatches(ctx: CreditContext) {
  ctx.state.Admitted? &&
  ctx.state.comparison.ComparisonAuthorized? &&
  ctx.authorization.auth.scope == ctx.state.comparison.auth.scope
}
`,
	},


	{
		id: "C1-M04",
		arm: "C1-M04",
		property: "C1-P03 — independent required-case selection allowed (baseline-authoritative inventory conjunct dropped)",
		expected: "C1_P03_BaselineInventoryAuthoritative",
		expectedAlternatives: ["C1_P03_CreditRequiresAuthorizedInventory", "BRQ_P03_BaselinePreservedCharacterisation", "BRQ_P02_PassCharacterisation"],
		from: `  // no unexplained extra baseline case: every baseline case belongs to required
  (forall i | 0 <= i < |b.cases| :: InRequired(required, b.cases[i].caseId)) &&
  // every required case exists and is executed in the baseline
  (forall i | 0 <= i < |required| :: ExecutedId(b.cases, required[i])) &&
`,
		to: `  // every required case exists and is executed in the baseline
  (forall i | 0 <= i < |required| :: ExecutedId(b.cases, required[i])) &&
`,
	},
	{
		id: "C1-M04B",
		arm: "C1-M04B",
		property: "C1-P03 — authorized expansion policy ignored (derived result always uses admitsNewCases=true)",
		expected: "C1_P01_CreditableReferencesStoredAuthority",
		expectedAlternatives: ["C1_P03_CreditRequiresAuthorizedInventory", "C1_P06_CreditImpliesIndependentSpec"],
		from: `function DerivedResult(ctx: CreditContext): Result {
  Classify(ctx.baseline, ctx.subject, AuthAuthority(ctx).scope,
    AuthAuthority(ctx).required, AuthAuthority(ctx).admitsNewCases)
}
`,
		to: `function DerivedResult(ctx: CreditContext): Result {
  Classify(ctx.baseline, ctx.subject, AuthAuthority(ctx).scope,
    AuthAuthority(ctx).required, true)
}
`,
	},
	{
		id: "C1-M05",
		arm: "C1-M05",
		property: "C1-P04 — terminal/result consistency removed (any TermExit accepted, contradiction admitted)",
		expected: "C1_P04_ExitResultMismatchIndeterminate",
		expectedAlternatives: ["C1_P04_CleanExitMismatchIndeterminate", "C1_P04_SubjectTerminalContradictionIndeterminate"],
		from: `predicate TerminalConsistent(t: TerminalState, es: seq<CaseEntry>) {
  match t
  case TermExit(code) => if HasExecutedFailure(es) then code == 1 else code == 0
  case _ => false
}
`,
		to: `predicate TerminalConsistent(t: TerminalState, es: seq<CaseEntry>) {
  t.TermExit?
}
`,
	},
	{
		id: "C1-M06",
		arm: "C1-M06",
		property: "C1-P06 — authorize everything: the entire relative credit guard bypassed",
		expected: "C1_P01_NoCurrentComparisonNoCredit",
		expectedAlternatives: ["C1_P01_BadEpochOrBaselineNoCredit", "BRQ_P06_UnboundClaimRefused", "C1_P02_SupersededAuthorizationRefused", "BRQ_P07_StaleEpochPrecludesRelativeCredit"],
		from: `predicate RelativeCreditGuard(ctx: CreditContext) {
  ctx.authorization.present && ctx.authorization.committed &&
  Derived(ctx) &&
  EpochCurrent(ctx) &&
  BaselineObservationMatches(ctx) &&
  MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.auth.scope) &&
  BindingMatches(ctx) &&
  AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
  AssuranceSatisfied(ctx.authorization.auth.requiredAssurance, ctx.authorization.providedAssurance) &&
  EligibleResult(ctx.claim.result)
}
`,
		to: `predicate RelativeCreditGuard(ctx: CreditContext) {
  true
}
`,
	},
	{
		id: "C1-M06B",
		arm: "C1-M06B",
		property: "C1-P06 — refuse everything: non-vacuity broken (no admitted authorized comparison can receive credit)",
		expected: "C1_P06_AuthorizedFactsGiveCredit",
		expectedAlternatives: ["C1_P06_GuardGivesCredit"],
		from: `predicate RelativeCreditGuard(ctx: CreditContext) {
  ctx.authorization.present && ctx.authorization.committed &&
  Derived(ctx) &&
  EpochCurrent(ctx) &&
  BaselineObservationMatches(ctx) &&
  MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.auth.scope) &&
  BindingMatches(ctx) &&
  AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
  AssuranceSatisfied(ctx.authorization.auth.requiredAssurance, ctx.authorization.providedAssurance) &&
  EligibleResult(ctx.claim.result)
}
`,
		to: `predicate RelativeCreditGuard(ctx: CreditContext) {
  false
}
`,
	},
	{
		id: "C1-M06C",
		arm: "C1-M06C",
		property: "C1-P06 — absolute-credit non-interference weakened (absolute branch depends on a relative input)",
		expected: "BRQ_P05_AbsoluteCreditConservation",
		expectedAlternatives: ["C1_P06_AbsoluteNonInterference", "BRQ_P05_ValidAbsoluteReceiptSufficient"],
		from: `function AdmitAbsolute(ctx: CreditContext): Credit {
  if ctx.absolute.relationHolds && ctx.absolute.authorized && ctx.absolute.current && ctx.absolute.bound then
    CAbsolutePass
  else
    CRefused(RCAbsoluteEvidenceNotValid)
}
`,
		to: `function AdmitAbsolute(ctx: CreditContext): Credit {
  if ctx.absolute.relationHolds && ctx.absolute.authorized && ctx.absolute.current && ctx.absolute.bound && ctx.authorization.present then
    CAbsolutePass
  else
    CRefused(RCAbsoluteEvidenceNotValid)
}
`,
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
