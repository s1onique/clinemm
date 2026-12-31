/**
 * ACT-CLINEMM-OPD-02 — W4 SEMANTIC MUTATION CAMPAIGN (qualification-only).
 *
 * Each mutant is a SINGLE semantic edit applied to a COPY of the verified
 * model `opd02.pause-authority.dfy` in a scratch tree; the repository bytes
 * are NEVER modified. The unmutated baseline is re-verified in the same run,
 * and every mutant must then FAIL verification with an INTENDED SEMANTIC
 * rejection (not a parse/type error) attributed to the named lemma.
 *
 * WHY THE T10 PINS WERE ADDED: before them the T1 totality lemmas pinned each
 * WRITER to its cause, but NOTHING pinned the admitted (origin, authority,
 * reason) TABLE — so M2/M3 (drop or merge a reachable runtime cause) SURVIVED.
 * The campaign found that gap; the pins close it.
 *
 * Usage: bun .../opd02.mutants.ts <scratch-dir> <out-summary.json>
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

const [scratchArg, outPath] = process.argv.slice(2)
if (!scratchArg || !outPath) {
	console.error("usage: bun opd02.mutants.ts <scratch-dir> <out-summary.json>")
	process.exit(2)
}
const SCRATCH = resolve(scratchArg)
mkdirSync(SCRATCH, { recursive: true })

const VER = join(import.meta.dir)
const MODEL = "opd02.pause-authority.dfy"
const DAFNY = process.env.DAFNY_BIN ?? "/run/current-system/sw/bin/dafny"
const sha256 = (buf: Buffer | string) => createHash("sha256").update(buf).digest("hex")

interface Mutant {
	readonly name: string
	/** The ACT mutant category this instance realises. */
	readonly category: string
	readonly from: string
	readonly to: string
	/** The lemma whose postcondition must be the reported failure. */
	readonly expectedLemma: string
}

const MUTANTS: Mutant[] = [
	{
		name: "M1-DROP_REACHABLE_WRITER",
		category: "drop reachable writer",
		from: "    case WControllerCancelTask => Caused(OperatorInterruption)",
		to: "    case WControllerCancelTask => DiagnosisIntegrityFault(UnrecognizedProducerToken)",
		expectedLemma: "T1_OperatorCancel",
	},
	{
		name: "M2-DROP_REACHABLE_SDK_CAUSE",
		category: "drop reachable SDK cause",
		from: "    else if r == RStagnationReconnaissanceExhausted then Caused(StagnationReconnaissanceExhausted)",
		to: "    else if r == RStagnationReconnaissanceExhausted then DiagnosisIntegrityFault(UnrecognizedProducerToken)",
		expectedLemma: "T10_AdmittedTriplePins",
	},
	{
		name: "M3-MAP_TWO_CAUSES_TOGETHER",
		category: "map two independently meaningful causes together",
		from: "    else if r == RStagnationRecoveryUndelivered then Caused(StagnationRecoveryUndelivered)",
		to: "    else if r == RStagnationRecoveryUndelivered then Caused(StagnationReconnaissanceExhausted)",
		expectedLemma: "T10_AdmittedTriplePins",
	},
	{
		name: "M4-ACCEPT_REQUEST_ONLY",
		category: "accept request-only",
		from: "    else if ev.outcome != OfApplied then",
		to: "    else if ev.outcome == OfApplied then",
		expectedLemma: "T3_NotAppliedNoCause",
	},
	{
		name: "M5-ACCEPT_WRONG_AUTHORITY",
		category: "accept wrong authority",
		from: "        if r == RBoundedRecoveryExhausted then Caused(BoundedRecoveryExhausted)",
		to: "        if r == RBoundedRecoveryExhausted || r == RStagnationRecoveryExhausted then Caused(BoundedRecoveryExhausted)",
		expectedLemma: "T10_UnadmittedTripleIsSpecificFault",
	},
	{
		name: "M6-ACCEPT_FOREIGN_OCCURRENCE",
		category: "accept foreign occurrence",
		from: "      (if snaps[0].session == s && snaps[0].occurrence == o then 1 else 0)",
		to: "      (if snaps[0].occurrence == o then 1 else 0)",
		expectedLemma: "T4_ForeignSessionSameOccurrenceNeverBinds",
	},
	{
		name: "M7-TREAT_DUPLICATE_AS_NEW",
		category: "treat duplicate as new / foreign as duplicate",
		from: "    else EvidenceAmbiguous",
		to: "    else EvidenceUnique(FirstMatch(snaps, s, o).evidence)",
		expectedLemma: "T4_TwoMatchesAmbiguous",
	},
	{
		name: "M8-MISSING_EXPECTED_OCCURRENCE_BINDS",
		category: "use existing evidence instead of independent expected identity",
		from: "    case NoExpectedOccurrence => EvidenceIdentityMissing",
		to: "    case NoExpectedOccurrence => EvidenceNone",
		expectedLemma: "T4_NoExpectedOccurrenceBindsNothing",
	},
	{
		name: "M9-RETAIN_REASON_ON_NON_PAUSE",
		category: "retain reason on non-pause",
		from: "    case ActiveOrTerminal => false",
		to: "    case ActiveOrTerminal => true",
		expectedLemma: "T6_NonResumableHasNoDiagnosis",
	},
	{
		name: "M10-BYPASS_STRICT_DECODER",
		category: "bypass strict decoder",
		from: "    case WireUnknownShape => DiagnosisIntegrityFault(KernelExecutionFailure)",
		to: "    case WireUnknownShape => Caused(OperatorInterruption)",
		expectedLemma: "T8_UnknownWireShapeIsKernelFailure",
	},
	{
		name: "M11-IGNORE_SELECTOR_SEQUENCE",
		category: "ignore selector sequence/identity",
		from: "    if selectedSeq == carrierSeq then d\n    else DiagnosisIntegrityFault(PublicationIdentityMismatch)",
		to: "    d",
		expectedLemma: "T5_MismatchIsSpecificFault",
	},
	{
		name: "M12-PERMIT_RECOVERY_FROM_INTEGRITY_FAULT",
		category: "permit recovery action from integrity fault",
		from: "    ResumeEligible(phase)",
		to: "    ResumeEligible(phase) || d.DiagnosisIntegrityFault?",
		expectedLemma: "T7_DiagnosisCannotChangeRecoveryAuthority",
	},
]

function prepareTree(dir: string, mutant: Mutant | undefined): string {
	rmSync(dir, { recursive: true, force: true })
	mkdirSync(dir, { recursive: true })
	const modelPath = join(dir, MODEL)
	copyFileSync(join(VER, MODEL), modelPath)
	if (mutant) {
		const text = readFileSync(modelPath, "utf8")
		const first = text.indexOf(mutant.from)
		if (first < 0) throw new Error(`mutant anchor not found: ${mutant.name}`)
		const second = text.indexOf(mutant.from, first + mutant.from.length)
		if (second >= 0) throw new Error(`mutant anchor ambiguous: ${mutant.name}`)
		writeFileSync(modelPath, text.slice(0, first) + mutant.to + text.slice(first + mutant.from.length))
	}
	return modelPath
}

function verify(modelPath: string): { exit: number; output: string } {
	const run = spawnSync(DAFNY, ["verify", modelPath], { encoding: "utf8" })
	return { exit: run.status ?? -1, output: `${run.stdout ?? ""}${run.stderr ?? ""}` }
}

// Lemma spans (Dafny reports line numbers, never lemma names).
const modelText = readFileSync(join(VER, MODEL), "utf8")
const lemmaStarts: Array<{ name: string; line: number }> = []
for (const [index, text] of modelText.split("\n").entries()) {
	const m = /^\s*lemma\s+(\w+)\s*\(/.exec(text)
	if (m) lemmaStarts.push({ name: m[1]!, line: index + 1 })
}
const lemmaOfLine = (line: number): string | undefined => {
	let owner: string | undefined
	for (const l of lemmaStarts) {
		if (l.line <= line) owner = l.name
		else break
	}
	return owner
}

// --- unmutated baseline on the SAME scratch path (must verify clean) --------
const baselineDir = join(SCRATCH, "baseline")
const baselineModel = prepareTree(baselineDir, undefined)
const baseline = verify(baselineModel)
const baselineClean = baseline.exit === 0 && !/Error:/.test(baseline.output)

interface MutantResult {
	name: string
	category: string
	expectedLemma: string
	exit: number
	syntaxError: boolean
	semanticRejection: boolean
	failingLemmas: string[]
	lemmaReported: boolean
	ok: boolean
	outputTail: string
}

const results: MutantResult[] = []
for (const mutant of MUTANTS) {
	const dir = join(SCRATCH, mutant.name)
	const modelPath = prepareTree(dir, mutant)
	const run = verify(modelPath)
	const syntaxError =
		/parse errors detected|resolution\/type errors|Error: this symbol not expected|does not exist/.test(run.output)
	const semanticRejection =
		!syntaxError && /Error: (a postcondition could not be proved|a precondition|assertion)/.test(run.output)
	const relatedLines = [...run.output.matchAll(/\.dfy\((\d+),\d+\): Related location/g)].map((m) => Number(m[1]))
	// An ASSERTION failure is reported AT the assertion line inside the lemma
	// body (never as a "Related location"), so the error lines themselves are
	// mapped too — otherwise a lemma whose proof fails on its own assertion is
	// invisible to attribution.
	const errorLines = [...run.output.matchAll(/\.dfy\((\d+),\d+\): Error:/g)].map((m) => Number(m[1]))
	const failingLemmas = [
		...new Set(
			[...relatedLines, ...errorLines].map(lemmaOfLine).filter((n): n is string => n !== undefined),
		),
	]
	const lemmaReported = failingLemmas.includes(mutant.expectedLemma)
	const ok = run.exit !== 0 && semanticRejection && lemmaReported && !syntaxError
	results.push({
		name: mutant.name,
		category: mutant.category,
		expectedLemma: mutant.expectedLemma,
		exit: run.exit,
		syntaxError,
		semanticRejection,
		failingLemmas,
		lemmaReported,
		ok,
		outputTail: run.output.trim().slice(-500),
	})
}

// --- restore: repository bytes must be EXACTLY unchanged -------------------
const repoModelSha = sha256(readFileSync(join(VER, MODEL)))

const failed = results.filter((r) => !r.ok)
const summary = {
	actId: "ACT-CLINEMM-OPD-02-TOTAL-TYPED-PAUSE-AUTHORITY-01",
	model: `tools/formal-verification/verification/${MODEL}`,
	modelSha256: repoModelSha,
	baselineClean,
	baselineOutputTail: baseline.output.trim().slice(-300),
	mutantsTotal: results.length,
	mutantsKilled: results.length - failed.length,
	allKilled: failed.length === 0 && baselineClean,
	survivors: failed.map((r) => ({ name: r.name, category: r.category, outputTail: r.outputTail })),
	results,
}
writeFileSync(outPath, JSON.stringify(summary, null, 2) + "\n")
console.log(
	JSON.stringify(
		{
			mutantsTotal: summary.mutantsTotal,
			mutantsKilled: summary.mutantsKilled,
			baselineClean,
			allKilled: summary.allKilled,
		},
		null,
		2,
	),
)
if (!summary.allKilled) {
	for (const s of summary.survivors) console.error(`SURVIVED: ${s.name} — ${s.category}\n${s.outputTail}`)
	process.exit(1)
}
