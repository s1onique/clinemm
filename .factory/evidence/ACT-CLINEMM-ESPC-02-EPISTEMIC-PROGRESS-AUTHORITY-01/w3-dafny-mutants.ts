// ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01 — W3 PROOF-LEVEL MUTANT CONTROLS
//
// Each mutant is applied to an ISOLATED COPY of the verified Dafny model and
// must FAIL its intended proof obligation (a verification error, not a
// syntax/type error). The original model is never modified.
//
// Usage (from the repository root):
//   bun .factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w3-dafny-mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(REPO, "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"

const source = readFileSync(MODEL, "utf8")
const modelSha = createHash("sha256").update(source).digest("hex")

interface Mutant {
	id: string
	intendedObligation: string
	mutate: (s: string) => string
	expectFailingLemma: string[]
}

const mutants: Mutant[] = [
	{
		id: "M1-admit-unsupported-evidence",
		intendedObligation: "F01 authority safety — unauthenticated/foreign evidence must not grant credit",
		expectFailingLemma: ["F01_AuthoritySafety", "F01_NoCreditWithoutEvidence"],
		mutate: (s) =>
			s.replace(
				"predicate Admissible(r: RawObservation) {\n  r.producerAuthenticated && r.scopeBound && r.outcomePositive && r.identities != {}\n}",
				"predicate Admissible(r: RawObservation) {\n  r.scopeBound && r.outcomePositive && r.identities != {}\n}",
			),
	},
	{
		id: "M2-duplicate-buys-credit",
		intendedObligation: "F01/F02 — a duplicate observation must not buy additional novelty credit",
		expectFailingLemma: ["F01_NoCreditWithoutEvidence"],
		mutate: (s) =>
			s.replace(
				"predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  Admissible(r) && r.identities * s.seen == {}\n}",
				"predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  Admissible(r)\n}",
			),
	},
	{
		id: "M3-unlimited-grace",
		intendedObligation: "F04 — never grant grace beyond the finite graceBound",
		expectFailingLemma: ["F04_SingleStepBounds"],
		mutate: (s) =>
			s.replace(
				"predicate ContinuationGranted(s: State, p: Policy) {\n  s.novel < p.graceBound\n}",
				"predicate ContinuationGranted(s: State, p: Policy) {\n  true\n}",
			),
	},
	{
		id: "M4-terminal-below-threshold-or-with-authority",
		intendedObligation: "F08 — termination requires threshold AND exhaustion of corrective authority",
		expectFailingLemma: ["F08_TerminationRequiresThresholdAndExhaustion"],
		mutate: (s) =>
			s.replace(
				"predicate Terminates(s: State, k: RoundKind, p: Policy) {\n  p.enabled && !ProductiveKind(k) && s.streak >= p.threshold && !CorrectiveAvailable(s, p)\n}",
				"predicate Terminates(s: State, k: RoundKind, p: Policy) {\n  p.enabled && !ProductiveKind(k) && !CorrectiveAvailable(s, p)\n}",
			),
	},
	{
		id: "M5-erase-admitted-evidence",
		intendedObligation: "F02 — an admitted observation's identities must be conserved into seen history",
		expectFailingLemma: ["F02_ObservationConservation"],
		mutate: (s) =>
			s.replace(
				"function Advancing(s: State, r: RawObservation): State {\n  State(s.streak, s.episodeCharges, s.runCharges, s.novel + 1,\n        s.seen + r.identities, s.terminated)\n}",
				"function Advancing(s: State, r: RawObservation): State {\n  State(s.streak, s.episodeCharges, s.runCharges, s.novel + 1,\n        s.seen, s.terminated)\n}",
			),
	},
	{
		id: "M6-empty-history-guard-restored",
		intendedObligation: "F05b — the ESPC-02 causal discriminator: the first observation of a run must not be charged",
		expectFailingLemma: ["F05b_FirstObservationAdmitted"],
		mutate: (s) =>
			s.replace(
				"predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  Admissible(r) && r.identities * s.seen == {}\n}",
				"predicate EstablishesNewEvidence(s: State, r: RawObservation) {\n  |s.seen| > 0 && Admissible(r) && r.identities * s.seen == {}\n}",
			),
	},
]

interface Row {
	id: string
	changed: boolean
	intendedObligation: string
	expectedFailingLemmas: string[]
	actualFailingLemmas: string[]
	errorLineCount: number
	intendedFailed: boolean
	dafnyExit: number | null
	summary: string
	outputHead: string
}

// Map each lemma/function declaration to its one-based line span so an error
// line can be attributed to the enclosing declaration.
function declarationSpans(text: string): { name: string; start: number; end: number }[] {
	const decls: { name: string; start: number }[] = []
	const lines = text.split("\n")
	const declRe = /^(lemma|function|predicate|datatype)\s+([A-Za-z0-9_]+)/
	for (let i = 0; i < lines.length; i++) {
		const m = declRe.exec(lines[i]!)
		if (m) decls.push({ name: m[2]!, start: i + 1 })
	}
	const spans = decls.map((d, idx) => ({
		name: d.name,
		start: d.start,
		end: idx + 1 < decls.length ? decls[idx + 1]!.start - 1 : lines.length,
	}))
	return spans
}

const rows: Row[] = []
for (const m of mutants) {
	const mutated = m.mutate(source)
	const dir = mkdtempSync(join(tmpdir(), `espc02-mut-${m.id}-`))
	try {
		const file = join(dir, "model.dfy")
		writeFileSync(file, mutated)
		const proc = spawnSync(DAFNY, ["verify", "--verification-time-limit", "120", file], {
			encoding: "utf8",
			timeout: 600_000,
		})
		const out = `${proc.stdout ?? ""}${proc.stderr ?? ""}`
		const summaryMatch = /Dafny program verifier finished with [^\n]+/.exec(out)
		const summary = summaryMatch?.[0] ?? "(no summary line)"
		const spans = declarationSpans(mutated)
		const errLines = new Set<number>()
		for (const line of out.split("\n")) {
			const em = new RegExp(`${file.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}\\((\\d+),(\\d+)\\): Error`).exec(line)
			if (em) errLines.add(Number(em[1]))
		}
		const failing = new Set<string>()
		for (const ln of errLines) {
			const span = spans.find((s) => ln >= s.start && ln <= s.end)
			if (span) failing.add(span.name)
		}
		const actual = [...failing].sort()
		const intendedFailed = m.expectFailingLemma.some((l) => failing.has(l))
		rows.push({
			id: m.id,
			changed: mutated !== source,
			intendedObligation: m.intendedObligation,
			expectedFailingLemmas: m.expectFailingLemma,
			actualFailingLemmas: actual,
			errorLineCount: errLines.size,
			intendedFailed,
			dafnyExit: proc.status,
			summary,
			outputHead: out.split("\n").filter((l) => l.includes("Error")).slice(0, 4).join(" | "),
		})
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
}

const ok = rows.every((r) => r.changed && r.dafnyExit !== 0 && r.errorLineCount > 0 && r.intendedFailed)
const receipt = { model: "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy", modelSha, rows, ok }
const outPath = join(HERE, "w3-dafny-mutants.receipt.json")
writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n")
console.log(JSON.stringify(receipt, null, 2))
process.exit(ok ? 0 : 1)
