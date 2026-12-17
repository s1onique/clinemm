// ACT-CLINEMM-VTK-RID-C1 — DISPOSABLE SEMANTIC MUTATION CONTROLS (M01..M08).
//
// Each mutant is generated into a disposable temp directory from the committed
// verified model by ONE semantic edit and submitted to `dafny verify`. A mutant
// is REJECTED only when the verifier's own summary reports semantic errors and
// the named discriminating declaration is among the failed obligations. A
// parse/resolve/setup failure, a no-op edit or an unrelated failure is NEVER
// counted as rejection.
//
// Run from the repository root:
//   bun tools/formal-verification/verification/vtk_rid.mutants.ts
//
// Set DAFNY_BIN to override the dafny executable (default: `dafny` on PATH).

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = join(HERE, "vtk_rid.recovery-attribution.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"

interface Mutant {
	readonly id: string
	readonly property: string
	/** Declaration the frozen contract requires to fail under this mutation. */
	readonly expected: string
	readonly edit: (source: string) => string
}

function replaceOnce(source: string, from: string, to: string): string {
	const i = source.indexOf(from)
	if (i < 0) throw new Error(`mutation anchor not found: ${from.slice(0, 80)}`)
	if (source.indexOf(from, i + 1) >= 0) throw new Error(`mutation anchor ambiguous: ${from.slice(0, 80)}`)
	return source.slice(0, i) + to + source.slice(i + from.length)
}

function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex")
}

const HEAD_ATTRS = `function HeadAttrs(S: seq<Occurrence>, M: seq<Interval>): seq<OptRef>
  decreases |M|
{
  if |M| == 0 then []
  else
    var lo := M[0].lo;
    var a := if lo < |S| && EligibleAttr(S[lo].attr) then AttrRef(S[lo].attr) else NoRef;
    [a] + HeadAttrs(S, M[1..])
}`

const OP_CONSUME_EXACT = `function OpConsumeExact(S: seq<Occurrence>, blocks: seq<Block>, hi: nat, j: nat, c: nat): bool
  decreases if hi > j then hi - j else 0
{
  if j >= hi then
    c == |blocks|
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then
    false
  else
    blocks[c .. c + |S[j].blocks|] == S[j].blocks &&
    OpConsumeExact(S, blocks, hi, j + 1, c + |S[j].blocks|)
}`

const BUILDER_MERGES = `predicate BuilderMerges(prev: HMsg, next: HMsg) {
  next.attr == NoRef &&
  prev.role == User && next.role == User &&
  IsToolResultOnly(prev) &&
  |next.blocks| > 0
}`

const EMIT_FIELDS = `function EmitFields(m: HMsg): seq<WireField> {
  [WFRole(m.role), WFBlocks(m.blocks)]
}`

const MUTANTS: Mutant[] = [
	{
		id: "M01-CONTENT-ONLY-CODEC-STRIPS-ATTRIBUTION",
		property:
			"FV-04/FV-07 — historical content-only codec keeps content but drops the narrow authority/ref attribution",
		expected: "HeadAttrsAt",
		edit: (s) =>
			replaceOnce(
				s,
				HEAD_ATTRS,
				`function HeadAttrs(S: seq<Occurrence>, M: seq<Interval>): seq<OptRef>
  decreases |M|
{
  NoAttrs(|M|)
}`,
			),
	},
	{
		id: "M02-HEAD-PLUS-TAIL-COMPARISON",
		property:
			"FV-02/FV-04 — historical head-plus-tail comparison: interior members of a 3-member group are skipped instead of consumed in source order",
		expected: "Witness_M02_HeadPlusTailRejected",
		edit: (s) =>
			replaceOnce(
				s,
				OP_CONSUME_EXACT,
				`function OpConsumeExact(S: seq<Occurrence>, blocks: seq<Block>, hi: nat, j: nat, c: nat): bool
  decreases if hi > j then hi - j else 0
{
  if j >= hi then
    c == |blocks|
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then
    false
  else if j == 0 || j == hi - 1 then
    blocks[c .. c + |S[j].blocks|] == S[j].blocks &&
    OpConsumeExact(S, blocks, hi, j + 1, c + |S[j].blocks|)
  else
    OpConsumeExact(S, blocks, hi, j + 1, c)
}`,
			),
	},
	{
		id: "M03-EXACT-EXHAUSTION-REMOVED",
		property:
			"FV-02/FV-06 — exact exhaustion no longer enforced: extra unconsumed blocks are accepted",
		expected: "OpConsumeExactConcat",
		edit: (s) =>
			replaceOnce(
				s,
				`  if j >= hi then
    c == |blocks|
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then`,
				`  if j >= hi then
    true
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then`,
			),
	},
	{
		id: "M04-ATTRIBUTE-BY-EQUAL-CONTENT",
		property:
			"FV-03/FV-05 — attribution is matched by equal content/text across the source instead of the group's own origin/span",
		expected: "HeadAttrsAt",
		edit: (s) =>
			replaceOnce(
				s,
				HEAD_ATTRS,
				`function FindByContentAttr(S: seq<Occurrence>, content: seq<Block>, j: nat): OptRef
  decreases |S| - j
{
  if j >= |S| then NoRef
  else if S[j].blocks == content && EligibleAttr(S[j].attr) then AttrRef(S[j].attr)
  else FindByContentAttr(S, content, j + 1)
}

function HeadAttrs(S: seq<Occurrence>, M: seq<Interval>): seq<OptRef>
  decreases |M|
{
  if |M| == 0 then []
  else
    var content := ConcatBlocks(S, M[0].lo, M[0].hi);
    [FindByContentAttr(S, content, 0)] + HeadAttrs(S, M[1..])
}`,
			),
	},
	{
		id: "M05-RESTAMP-REF-TO-LATEST",
		property:
			"FV-05 — every attributed entry is re-stamped to the latest/current eligible reference instead of preserving the exact stale ref",
		expected: "HeadAttrsAt",
		edit: (s) =>
			replaceOnce(
				s,
				HEAD_ATTRS,
				`function LatestEligibleRef(S: seq<Occurrence>, j: nat): OptRef
  decreases |S| - j
{
  if j >= |S| then NoRef
  else
    var rest := LatestEligibleRef(S, j + 1);
    if rest.Ref? then rest
    else if EligibleAttr(S[j].attr) then AttrRef(S[j].attr)
    else NoRef
}

function HeadAttrs(S: seq<Occurrence>, M: seq<Interval>): seq<OptRef>
  decreases |M|
{
  if |M| == 0 then []
  else
    var lo := M[0].lo;
    var a := if lo < |S| && EligibleAttr(S[lo].attr) then LatestEligibleRef(S, 0) else NoRef;
    [a] + HeadAttrs(S, M[1..])
}`,
			),
	},
	{
		id: "M06-UNCONDITIONAL-USER-AFTER-TOOL-MERGE",
		property:
			"FV-07/FV-04 — builder guard removed: a result-only user message unconditionally merges the following attributed recovery instruction and loses its marker",
		expected: "BuildFoldA",
		edit: (s) =>
			replaceOnce(
				s,
				BUILDER_MERGES,
				`predicate BuilderMerges(prev: HMsg, next: HMsg) {
  prev.role == User && next.role == User &&
  IsToolResultOnly(prev) &&
  |next.blocks| > 0
}`,
			),
	},
	{
		id: "M07-WIRE-LEAKS-RECOVERY-METADATA",
		property:
			"FV-08 — the well-typed emitter leaks the recovery authority/ref metadata into the observable provider envelope",
		expected: "FV08_EmittedEnvelopeConforms",
		edit: (s) =>
			replaceOnce(
				s,
				EMIT_FIELDS,
				`function EmitFields(m: HMsg): seq<WireField> {
  match m.attr
  case NoRef => [WFRole(m.role), WFBlocks(m.blocks)]
  case Ref(r) => [WFRole(m.role), WFBlocks(m.blocks), WFRecoveryRef(r)]
}`,
			),
	},
	{
		id: "M08-ALWAYS-PLAIN-FALLBACK",
		property:
			"FV-04/FV-07 — restoration always returns the plain projection with no attribution, even for valid supported input",
		expected: "F01_OperationalRefinesReference",
		edit: (s) =>
			replaceOnce(
				s,
				`  if ValidMapB(S, Q, M) && !HasAmbiguous(S, M) then
    Restored(Q, HeadAttrs(S, M), true)
  else
    Restored(Q, NoAttrs(|Q|), false)`,
				`  if false then
    Restored(Q, HeadAttrs(S, M), true)
  else
    Restored(Q, NoAttrs(|Q|), false)`,
			),
	},
]

interface DeclStart {
	readonly name: string
	readonly line: number
}

function declarationStarts(source: string): DeclStart[] {
	const out: DeclStart[] = []
	const lines = source.split("\n")
	for (let i = 0; i < lines.length; i++) {
		const m =
			/^(?:ghost\s+)?(?:function\s+method|function|predicate|method|lemma|datatype|type|const|class)\s+([A-Za-z0-9_]+)/.exec(
				lines[i],
			)
		if (m) out.push({ name: m[1], line: i + 1 })
	}
	return out
}

function enclosingDeclaration(decls: DeclStart[], line: number): string {
	let name = "(top-level)"
	for (const d of decls) {
		if (d.line <= line) name = d.name
		else break
	}
	return name
}

interface MutantResult {
	id: string
	property: string
	expected: string
	mutantSha256: string
	subjectSha256: string
	exit: number | null
	verified: number | null
	errors: number | null
	setupFailure: boolean
	rejected: boolean
	expectedRejected: boolean
	failedDeclarationCount: number
	failedDeclarations: string[]
	diagnostics: string[]
}
const work = mkdtempSync(join(tmpdir(), "vtk-rid-mutants-"))
const source = readFileSync(MODEL, "utf8")
const subjectSha256 = sha256(source)
const results: MutantResult[] = []
try {
	for (const m of MUTANTS) {
		const mutated = m.edit(source)
		if (mutated === source) throw new Error(`${m.id}: mutation is a no-op`)
		const file = join(work, `${m.id}.dfy`)
		writeFileSync(file, mutated)
		const decls = declarationStarts(mutated)
		const proc = spawnSync(DAFNY, ["verify", file], { encoding: "utf8", timeout: 1_800_000 })
		const out = `${proc.stdout ?? ""}\n${proc.stderr ?? ""}`
		const summary = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(out)
		const verified = summary ? Number(summary[1]) : null
		const errors = summary ? Number(summary[2]) : null
		const setupFailure = summary === null
		const errorLines: number[] = []
		const token = /\((\d+),\d+\):\s*Error/g
		let t: RegExpExecArray | null
		while ((t = token.exec(out)) !== null) errorLines.push(Number(t[1]))
		const failedDeclarations = Array.from(new Set(errorLines.map((l) => enclosingDeclaration(decls, l))))
		const diagnostics = out
			.split("\n")
			.filter((l) => l.includes("Error"))
			.map((l) => l.replace(/^.*?\((\d+),\d+\)/, "($1,*)").trim())
			.slice(0, 12)
		const rejected = !setupFailure && errors !== null && errors > 0 && (proc.status ?? 0) !== 0
		const expectedRejected = rejected && failedDeclarations.includes(m.expected)
		results.push({
			id: m.id,
			property: m.property,
			expected: m.expected,
			mutantSha256: sha256(mutated),
			subjectSha256,
			exit: proc.status,
			verified,
			errors,
			setupFailure,
			rejected,
			expectedRejected,
			failedDeclarationCount: failedDeclarations.length,
			failedDeclarations,
			diagnostics,
		})
		console.log(
			`${expectedRejected ? "REJECTED" : rejected ? "REJECTED_OTHER" : setupFailure ? "SETUP_FAILURE" : "NOT_REJECTED"} ` +
				`${m.id} exit=${proc.status} verified=${verified ?? "?"} errors=${errors ?? "?"} ` +
				`expected=${m.expected} failed=[${failedDeclarations.slice(0, 8).join(",")}${failedDeclarations.length > 8 ? ",…" : ""}]`,
		)
	}
} finally {
	rmSync(work, { recursive: true, force: true })
}

const ok = results.every((r) => r.expectedRejected)
console.log(
	`--- VTK_RID_MUTATION_CAMPAIGN --- mutants=${results.length} rejected=${results.filter((r) => r.rejected).length} expected_rejected=${results.filter((r) => r.expectedRejected).length} subject_sha256=${subjectSha256}`,
)
if (process.argv.includes("--json")) {
	console.log(JSON.stringify({ subjectSha256, results }, null, 2))
}
process.exit(ok ? 0 : 1)


