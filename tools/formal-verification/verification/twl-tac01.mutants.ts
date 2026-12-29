// ACT-CLINEMM-TWL-TAC-01-C4 (c4-mutants) — SEMANTIC MUTATION CAMPAIGN for the
// bounded task-applicability and conversational-completion model.
//
// QUALIFICATION-ONLY. Each mutant is applied to a DISPOSABLE COPY of the
// committed model in a fresh temp directory; the committed source is never
// modified. Dispositions:
//   KILLED_AS_INTENDED — `dafny verify` exits non-zero with a SEMANTIC
//                         verification error in the intended lemma;
//   SURVIVED            — the mutant still verifies (campaign FAILURE);
//   INVALID_MUTANT      — parse/resolution/type failure (NEVER a kill).
// No timeout, not-run or malformed mutant is credited as a kill.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "twl-tac01.task-applicability-and-conversational-completion.dfy")
const INCUMBENT_MODEL = join(HERE, "opd01c1.pause-occurrence-authority.dfy")
const INCUMBENT_MUTANTS = [
	"M1.session_only_lookup",
	"M2.weakened_applied_outcome",
	"M3.always_unavailable",
].map((suffix) => join(HERE, "mutants", `opd01c1_${suffix}.dfy`))
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const EVIDENCE = join(REPO, ".factory/evidence/twl-tac01-c4")

const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex")

interface Mutation {
	readonly id: string
	readonly property: string
	readonly fault: string
	readonly find: string
	readonly replace: string
}

const MUTATIONS: readonly Mutation[] = [
	{
		id: "TAC-M01",
		property: "F01",
		fault: "an absent per-request grant is treated as ENGINEERING authority",
		find: [
			"      if r.hostAuth then ApplicabilityDecision(Engineering, HostTaskAuthorization)",
			"      else ApplicabilityDecision(Unestablished, UnestablishedDefault)",
		].join("\n"),
		replace: [
			"      if r.hostAuth then ApplicabilityDecision(Engineering, HostTaskAuthorization)",
			"      else ApplicabilityDecision(Engineering, UnestablishedDefault)",
		].join("\n"),
	},
	{
		id: "TAC-M02",
		property: "F01",
		fault: "every task schedules automatic checks regardless of applicability",
		find: "    if d.kind == Engineering then selectedCount else 0",
		replace: "    selectedCount",
	},
	{
		id: "TAC-M03",
		property: "F01",
		fault: "singular/plural selection bypasses the bound engineering grant",
		find: "    if d.kind == Engineering then selectedCount else 0",
		replace: "    if d.kind == Engineering then (if selectedCount == 1 then 1 else 0) else 0",
	},
	{
		id: "TAC-M03a",
		property: "F01/F02",
		fault: "restore re-resolves the request instead of conserving the committed scope",
		find: [
			"    case Just(d) =>",
			"      if Legal(d) then d",
			"      else ApplicabilityDecision(Unestablished, UnestablishedDefault)",
		].join("\n"),
		replace: "    case Just(d) => Resolve(r)",
	},
	{
		id: "TAC-M03b",
		property: "F01",
		fault: "an ownerless (missing) release clears the live binding",
		find: ["    match owned", "    case Nothing => s"].join("\n"),
		replace: ["    match owned", "    case Nothing => AppState(Nothing, s.nextToken)"].join("\n"),
	},
	{
		id: "TAC-M03c",
		property: "F01",
		fault: "a later start overwrites an already-bound grant instead of conserving it",
		find: [
			"    if s.binding.Just? then s",
			"    else AppState(Just(Binding(d, Ownership(0, s.nextToken))), s.nextToken + 1)",
		].join("\n"),
		replace: "    AppState(Just(Binding(d, Ownership(0, s.nextToken))), s.nextToken + 1)",
	},
	{
		id: "TAC-M03d",
		property: "F01",
		fault: "equal-valued distinct owners are treated as the same owner",
		find: "      case Just(b) => if b.owner == o then AppState(Nothing, s.nextToken) else s",
		replace: "      case Just(b) => if b.owner.sid == o.sid then AppState(Nothing, s.nextToken) else s",
	},
	{
		id: "TAC-M04",
		property: "F02",
		fault: "a no-command answer-only scope erases committed obligations",
		find: [
			"  function ObligationsUnderScope(committed: seq<Obligation>, d: ApplicabilityDecision)",
			"      : seq<Obligation> {",
			"    committed",
			"  }",
		].join("\n"),
		replace: [
			"  function ObligationsUnderScope(committed: seq<Obligation>, d: ApplicabilityDecision)",
			"      : seq<Obligation> {",
			"    if d.kind == AnswerOnly then [] else committed",
			"  }",
		].join("\n"),
	},
	{
		id: "TAC-M05",
		property: "F02",
		fault: "qualified completion is admitted with no settled evidence",
		find: "    d.kind == Engineering && evidenceSettled && qualificationSatisfied",
		replace: "    d.kind == Engineering && qualificationSatisfied",
	},
	{
		id: "TAC-M06",
		property: "F03",
		fault: "an unaccepted (intermediate) candidate is admitted as accepted",
		find: "      o.occurrence == refOcc && o.accepted && o.nonempty && o.current &&",
		replace: "      o.occurrence == refOcc && o.nonempty && o.current &&",
	},
	{
		id: "TAC-M07",
		property: "F03/F04",
		fault: "current-ness, owner and epoch are ignored when resolving the accepted occurrence",
		find: [
			"      o.occurrence == refOcc && o.accepted && o.nonempty && o.current &&",
			"      o.owner == reqOwner && o.condition == AnswerDelivery &&",
			"      reqCondition == AnswerDelivery && o.epoch == reqEpoch",
		].join("\n"),
		replace: [
			"      o.occurrence == refOcc && o.accepted && o.nonempty &&",
			"      o.condition == AnswerDelivery && reqCondition == AnswerDelivery",
		].join("\n"),
	},
	{
		id: "TAC-M08",
		property: "F04",
		fault: "a transcript discharges an artifact/machine/engineering condition",
		find: [
			"      o.owner == reqOwner && o.condition == AnswerDelivery &&",
			"      reqCondition == AnswerDelivery && o.epoch == reqEpoch",
		].join("\n"),
		replace: ["      o.owner == reqOwner && o.epoch == reqEpoch"].join("\n"),
	},
	{
		id: "TAC-M08b",
		property: "F04",
		fault: "semantic settlement ignores unresolved mandatory dependencies",
		find: [
			"    q.resolved && q.condition == AnswerDelivery && q.dependenciesSettled &&",
			"    q.actorAuthorized && q.revisionExact",
		].join("\n"),
		replace: [
			"    q.resolved && q.condition == AnswerDelivery &&",
			"    q.actorAuthorized && q.revisionExact",
		].join("\n"),
	},
	{
		id: "TAC-M09",
		property: "F05",
		fault: "unknown stop evidence is projected as completion_hold_dead_end",
		find: "    case Nothing => 0",
		replace: "    case Nothing => 3",
	},
	{
		id: "TAC-M10",
		property: "F05",
		fault: "a later evaluation overwrites the earlier conserved pause cause",
		find: "    if prior != 0 then prior else CauseOf(e)",
		replace: "    CauseOf(e)",
	},
	{
		id: "TAC-M11",
		property: "F05/F06",
		fault: "a controlled non-success publishes a row without the commit",
		find: "    if C10Released(c) && c.committed then 1 else 0",
		replace: "    if C10Released(c) then 1 else 0",
	},
	{
		id: "TAC-M12",
		property: "F07",
		fault: "an optional telemetry disposition changes the authority outcome",
		find: "      AutomaticChecks(d, 2),",
		replace: "      AutomaticChecks(d, if t == TelemetryThrows then 0 else 2),",
	},
]

const MODEL_TEXT = readFileSync(MODEL, "utf8")
const LEMMAS = (() => {
	const out: Array<{ line: number; name: string }> = []
	const lines = MODEL_TEXT.split("\n")
	for (let i = 0; i < lines.length; i++) {
		const m = /^\s*lemma\s+(\w+)/.exec(lines[i])
		if (m) out.push({ line: i + 1, name: m[1] })
	}
	return out
})()

interface VerifyRun {
	readonly exit: number | null
	readonly signal: string | null
	readonly spawnError: boolean
	readonly output: string
}

function verify(path: string, cwd: string): VerifyRun {
	const r = spawnSync(DAFNY, ["verify", path], {
		encoding: "utf8",
		cwd,
		timeout: 1_800_000,
	})
	return {
		exit: r.status,
		signal: r.signal,
		spawnError: r.error !== undefined,
		output: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}

interface Parsed {
	readonly verified: number
	readonly errors: number
	readonly summary: string
	readonly invalid: boolean
	readonly errorLines: readonly number[]
}

function parse(output: string): Parsed {
	// Dafny prints "N errors" for N != 1 and "1 error" (SINGULAR) for N == 1.
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(output)
	const invalid = /(parse errors? detected|resolution\/type errors? detected|type errors? detected)/.test(output)
	const errorLines = [...output.matchAll(/\.dfy\((\d+),\d+\): Error:/g)].map((x) => Number(x[1]))
	return {
		verified: m ? Number(m[1]) : -1,
		errors: m ? Number(m[2]) : errorLines.length > 0 ? errorLines.length : -1,
		summary: m ? m[0] : "(no verifier summary)",
		invalid,
		errorLines,
	}
}

function lemmaFor(line: number): string {
	let name = "(top level)"
	for (const l of LEMMAS) {
		if (l.line <= line) name = l.name
		else break
	}
	return name
}

interface MutantRecord {
	readonly id: string
	readonly property: string
	readonly fault: string
	readonly disposition: "KILLED_AS_INTENDED" | "SURVIVED" | "INVALID_MUTANT" | "NOT_RUN_OR_TIMEOUT"
	readonly exit: number | null
	readonly verified: number
	readonly errors: number
	readonly summary: string
	readonly failingLemmas: readonly string[]
	readonly mutantSha256: string
	readonly findOccurrences: number
}

const results: MutantRecord[] = []
const RAW_DIR = join(EVIDENCE, "mutants", "raw")
mkdirSync(RAW_DIR, { recursive: true })

function classify(run: VerifyRun, parsed: Parsed): MutantRecord["disposition"] {
	if (run.spawnError || run.signal !== null) return "NOT_RUN_OR_TIMEOUT"
	if (parsed.invalid) return "INVALID_MUTANT"
	if (parsed.errors > 0) return "KILLED_AS_INTENDED"
	return "SURVIVED"
}

// ---------------------------------------------------------------- clean baseline
const baselineRun = verify(MODEL, HERE)
const baseline = parse(baselineRun.output)
writeFileSync(join(RAW_DIR, "_baseline.txt"), baselineRun.output, "utf8")
const baselineOk = baselineRun.exit === 0 && baseline.errors === 0 && !baseline.invalid
console.log(
	`BASELINE ${baselineOk ? "CLEAN" : "NOT_CLEAN"} exit=${baselineRun.exit} ${baseline.summary} modelSha256=${sha256(MODEL_TEXT)}`,
)

// ---------------------------------------------------------------- TAC mutants
for (const m of MUTATIONS) {
	const occurrences = MODEL_TEXT.split(m.find).length - 1
	if (occurrences !== 1) {
		throw new Error(`mutation ${m.id}: find text matched ${occurrences} times (must be exactly 1)`)
	}
	const dir = mkdtempSync(join(tmpdir(), `twl-tac01-${m.id}-`))
	try {
		const mutantText = MODEL_TEXT.replace(m.find, m.replace)
		const mutantPath = join(dir, `${m.id}.dfy`)
		writeFileSync(mutantPath, mutantText, "utf8")
		const run = verify(mutantPath, dir)
		const parsed = parse(run.output)
		const disposition = classify(run, parsed)
		const failing = [...new Set(parsed.errorLines.map(lemmaFor))]
		writeFileSync(join(RAW_DIR, `${m.id}.txt`), run.output, "utf8")
		results.push({
			id: m.id,
			property: m.property,
			fault: m.fault,
			disposition,
			exit: run.exit,
			verified: parsed.verified,
			errors: parsed.errors,
			summary: parsed.summary,
			failingLemmas: failing,
			mutantSha256: sha256(mutantText),
			findOccurrences: occurrences,
		})
		console.log(
			`${m.id} [${m.property}] ${disposition} exit=${run.exit} ${parsed.summary} failing=${failing.join(",") || "-"}`,
		)
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
}

// ---------------------------------------------------------------- incumbent OPD controls
// The three incumbent adverse controls for the R03 pause-occurrence model are
// conserved and RE-RUN on isolated copies; each must still be REJECTED.
interface IncumbentRecord {
	readonly name: string
	readonly disposition: "REJECTED_AS_INTENDED" | "VERIFIED_UNEXPECTEDLY" | "INVALID_CONTROL" | "NOT_RUN_OR_TIMEOUT"
	readonly exit: number | null
	readonly errors: number
	readonly summary: string
	readonly sha256: string
}

const incumbentResults: IncumbentRecord[] = []
for (const mutant of INCUMBENT_MUTANTS) {
	const dir = mkdtempSync(join(tmpdir(), "twl-tac01-incumbent-"))
	try {
		const mutantsDir = join(dir, "mutants")
		mkdirSync(mutantsDir, { recursive: true })
		copyFileSync(INCUMBENT_MODEL, join(dir, "opd01c1.pause-occurrence-authority.dfy"))
		const base = mutant.slice(mutant.lastIndexOf("/") + 1)
		copyFileSync(mutant, join(mutantsDir, base))
		const run = verify(join(mutantsDir, base), dir)
		const parsed = parse(run.output)
		const disposition: IncumbentRecord["disposition"] =
			run.spawnError || run.signal !== null
				? "NOT_RUN_OR_TIMEOUT"
				: parsed.invalid
					? "INVALID_CONTROL"
					: parsed.errors > 0
						? "REJECTED_AS_INTENDED"
						: "VERIFIED_UNEXPECTEDLY"
		writeFileSync(join(RAW_DIR, `incumbent-${base}.txt`), run.output, "utf8")
		incumbentResults.push({
			name: base,
			disposition,
			exit: run.exit,
			errors: parsed.errors,
			summary: parsed.summary,
			sha256: sha256(readFileSync(mutant)),
		})
		console.log(`INCUMBENT ${base} ${disposition} exit=${run.exit} ${parsed.summary}`)
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
}

// ---------------------------------------------------------------- receipt
const killed = results.filter((r) => r.disposition === "KILLED_AS_INTENDED")
const survived = results.filter((r) => r.disposition === "SURVIVED")
const invalid = results.filter((r) => r.disposition === "INVALID_MUTANT")
const notRun = results.filter((r) => r.disposition === "NOT_RUN_OR_TIMEOUT")
const incumbentBad = incumbentResults.filter((r) => r.disposition !== "REJECTED_AS_INTENDED")

const dafnyVersion = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const receipt = {
	act: "ACT-CLINEMM-TWL-TAC-01-C4",
	item: "c4-mutants",
	tool: { dafny: (dafnyVersion.stdout ?? "").trim() },
	subject: {
		model: "tools/formal-verification/verification/twl-tac01.task-applicability-and-conversational-completion.dfy",
		modelSha256: sha256(MODEL_TEXT),
		incumbentModel: "tools/formal-verification/verification/opd01c1.pause-occurrence-authority.dfy",
		incumbentModelSha256: sha256(readFileSync(INCUMBENT_MODEL)),
	},
	baseline: {
		clean: baselineOk,
		exit: baselineRun.exit,
		verified: baseline.verified,
		errors: baseline.errors,
		summary: baseline.summary,
	},
	totals: {
		mutants: results.length,
		killed: killed.length,
		survived: survived.length,
		invalid: invalid.length,
		notRunOrTimeout: notRun.length,
		incumbents: incumbentResults.length,
		incumbentsRejected: incumbentResults.length - incumbentBad.length,
	},
	mutants: results,
	incumbents: incumbentResults,
}
writeFileSync(join(EVIDENCE, "mutants-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`, "utf8")

const failed = survived.length + invalid.length + notRun.length + incumbentBad.length
console.log(
	`\nTOTAL mutants=${results.length} killed=${killed.length} survived=${survived.length} invalid=${invalid.length} notRunOrTimeout=${notRun.length}`,
)
console.log(
	`INCUMBENTS total=${incumbentResults.length} rejected=${incumbentResults.length - incumbentBad.length}`,
)
console.log(`byLemma=${[...new Set(killed.flatMap((r) => r.failingLemmas))].sort().join(",")}`)
process.exit(baselineOk && failed === 0 ? 0 : 1)


