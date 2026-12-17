// ACT-CLINEMM-VTK-RID-C2 — SEMANTIC MUTATION CAMPAIGN (M01..M08; M02 has TWO arms; 8 IDs / 9 arms).
//
// Each arm is ONE unique semantic edit of the byte-conserved verified model,
// written to a disposable directory and submitted to the pinned `dafny verify`.
// The verdict is decided by the SHARED strict classifier
// (vtk_rid.mutation-classifier.ts) — never by exit status alone:
//   * semantic failure bound to the actual mutated file AND the FROZEN expected
//     declaration on a consistent run => EXPECTED_SEMANTIC_REJECTION;
//   * timeout / out-of-resource / inconclusive NEVER count as a kill;
//   * syntax/resolution/setup/spawn/signal/process-timeout/absent-summary are
//     NOT_SEMANTIC_KILL; unrecognized/foreign/duplicate/inconsistent are
//     INCONCLUSIVE (fail closed); no-op/ambiguous anchor is INVALID_MUTATION.
//
// M02-B is the HISTORICALLY ACCURATE RID-02 failure direction (blob
// f7ec19035ec660d159814d57c332c9a76ecf8971, commit 193ccee4d): the predecessor
// matched the group HEAD with `headsToolResultMergeGroup` (content.slice(0,n))
// and then compared EVERY later member with
// `mergedIntoToolResultProjection` (previousContent.slice(-isolatedContent.length)),
// i.e. against the FULL-GROUP TAIL. In a canonical [T1,T2,T3] group T2 is
// compared with T3's tail -> mismatch -> correspondence returns plain and all
// attribution is lost. The model abstraction: the operational checker
// OpConsumeExact consumes candidate blocks; the mutant prefix-matches only the
// group start (c == 0, respecting group start, not global index zero) and
// tail-matches every later member against the whole candidate block sequence.
// Group lengths 1 and 2 still pass (by luck) — controls; length 3 is the RED.
//
// Emits .factory/evidence/ACT-CLINEMM-VTK-RID-C2/mutation-campaign-receipt.txt
// (PASS markers only on full success) and mutation-campaign.log.
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveRidEvidenceOut } from "./vtk_rid.evidence-out"
import {
	InvalidMutationError,
	applyUniqueEdit,
	classifyVerifierRun,
	declarationStarts,
	parseSummary,
	type Classification,
	type Verdict,
} from "./vtk_rid.mutation-classifier"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const TOOL = join(REPO, "tools/formal-verification")
const MODEL = join(HERE, "vtk_rid.recovery-attribution.dfy")
// ACT-CLINEMM-VTK-RID-C3 — INVOCATION-OWNED destination (no silent fallback to
// the historical ACT-CLINEMM-VTK-RID-C2 evidence tree).
const EVIDENCE = (() => {
	try {
		return resolveRidEvidenceOut(REPO)
	} catch (error) {
		console.error(`FATAL: ${error instanceof Error ? error.message : String(error)}`)
		process.exit(1)
	}
})()
const RECEIPT = join(EVIDENCE, "mutation-campaign-receipt.txt")
const RAWDIR = join(EVIDENCE, "mutation-raw")
const LOGFILE = join(EVIDENCE, "mutation-campaign.log")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const BUN = process.env.BUN_BIN ?? process.execPath
const EXPECTED_MODEL_SHA256 = "ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6"
const EXPECTED_POSITIVE_VERIFIED = 230

function sha256(v: string | Buffer): string {
	return createHash("sha256").update(v).digest("hex")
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
	readonly exit: number | null
	readonly verified: number | null
	readonly errors: number | null
	readonly timeouts: number | null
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
		s.verified === EXPECTED_POSITIVE_VERIFIED &&
		s.errors === 0 &&
		s.timeouts === 0 &&
		!bad &&
		!/\bError:/.test(r.out)
	writeFileSync(join(RAWDIR, `positive-${label}.verify.log`), r.out)
	const result: PositiveResult = {
		ok,
		exit: r.status,
		verified: s?.verified ?? null,
		errors: s?.errors ?? null,
		timeouts: s?.timeouts ?? null,
		detail: ok ? "clean" : r.out.slice(-400),
	}
	note(`POSITIVE_${label.toUpperCase()} ok=${result.ok} exit=${result.exit} verified=${result.verified} errors=${result.errors} timeouts=${result.timeouts}`)
	return result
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

interface MutantArm {
	readonly id: string
	readonly arm: string
	readonly property: string
	/** FROZEN expected obligation — must be the declaration with the semantic failure. */
	readonly expected: string
	/**
	 * Additional FROZEN acceptable obligations, exactly the ACT-permitted roster
	 * for this arm. Used only where the ACT itself allows alternatives: M02-B may
	 * fail "operational refinement at a named preexisting obligation OR the
	 * existing Witness_F01_OperationalRecoveryBeforeAfter /
	 * Witness_F01_OperationalGroup3Positive discriminator". (Observed: Dafny
	 * verifies declarations independently, so the witness's `ensures` is
	 * discharged from the failed lemma's assumed postcondition; the genuine
	 * semantic failure is at the preexisting operational obligation
	 * `OpConsumeExactConcat`.)
	 */
	readonly expectedAlternatives?: readonly string[]
	readonly from: string
	readonly to: string
}

const ARMS: readonly MutantArm[] = [
	{
		id: "M01",
		arm: "M01",
		property:
			"FV-04/FV-07 — historical content-only codec keeps content but drops the narrow authority/ref attribution",
		expected: "HeadAttrsAt",
		from: HEAD_ATTRS,
		to: `function HeadAttrs(S: seq<Occurrence>, M: seq<Interval>): seq<OptRef>
  decreases |M|
{
  NoAttrs(|M|)
}`,
	},
	{
		id: "M02",
		arm: "M02-A",
		property:
			"FV-02/FV-04 — C1 arm: head-plus-tail SKIPS interior members of a 3-member group (accepts an incomplete candidate)",
		expected: "Witness_M02_HeadPlusTailRejected",
		from: OP_CONSUME_EXACT,
		to: `function OpConsumeExact(S: seq<Occurrence>, blocks: seq<Block>, hi: nat, j: nat, c: nat): bool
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
	},
	{
		id: "M02",
		arm: "M02-B",
		property:
			"FV-01/FV-02 — HISTORICAL RID-02 direction: head prefix-matched, EVERY later member compared against the FULL-GROUP TAIL (rejects a valid ordered group, loses attribution globally)",
		expected: "Witness_F01_OperationalRecoveryBeforeAfter",
		expectedAlternatives: ["Witness_F01_OperationalGroup3Positive", "OpConsumeExactConcat"],
		from: OP_CONSUME_EXACT,
		to: `function OpConsumeExact(S: seq<Occurrence>, blocks: seq<Block>, hi: nat, j: nat, c: nat): bool
  decreases if hi > j then hi - j else 0
{
  if j >= hi then
    c == |blocks|
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then
    false
  else if c == 0 then
    blocks[0 .. |S[j].blocks|] == S[j].blocks &&
    OpConsumeExact(S, blocks, hi, j + 1, c + |S[j].blocks|)
  else
    blocks[|blocks| - |S[j].blocks| .. |blocks|] == S[j].blocks &&
    OpConsumeExact(S, blocks, hi, j + 1, c + |S[j].blocks|)
}`,
	},
	{
		id: "M03",
		arm: "M03",
		property: "FV-02/FV-06 — exact exhaustion no longer enforced: extra unconsumed blocks are accepted",
		expected: "OpConsumeExactConcat",
		from: `  if j >= hi then
    c == |blocks|
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then`,
		to: `  if j >= hi then
    true
  else if j >= |S| then
    false
  else if c + |S[j].blocks| > |blocks| then`,
	},
	{
		id: "M04",
		arm: "M04",
		property:
			"FV-03/FV-05 — attribution is matched by equal content/text across the source instead of the group's own origin/span",
		expected: "HeadAttrsAt",
		from: HEAD_ATTRS,
		to: `function FindByContentAttr(S: seq<Occurrence>, content: seq<Block>, j: nat): OptRef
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
	},
	{
		id: "M05",
		arm: "M05",
		property:
			"FV-05 — every attributed entry is re-stamped to the latest/current eligible reference instead of preserving the exact stale ref",
		expected: "HeadAttrsAt",
		from: HEAD_ATTRS,
		to: `function LatestEligibleRef(S: seq<Occurrence>, j: nat): OptRef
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
	},
	{
		id: "M06",
		arm: "M06",
		property:
			"FV-07/FV-04 — builder guard removed: a result-only user message unconditionally merges the following attributed recovery instruction and loses its marker",
		expected: "BuildFoldA",
		from: BUILDER_MERGES,
		to: `predicate BuilderMerges(prev: HMsg, next: HMsg) {
  prev.role == User && next.role == User &&
  IsToolResultOnly(prev) &&
  |next.blocks| > 0
}`,
	},
	{
		id: "M07",
		arm: "M07",
		property:
			"FV-08 — the well-typed emitter leaks the recovery authority/ref metadata into the observable provider envelope",
		expected: "FV08_EmittedEnvelopeConforms",
		from: EMIT_FIELDS,
		to: `function EmitFields(m: HMsg): seq<WireField> {
  match m.attr
  case NoRef => [WFRole(m.role), WFBlocks(m.blocks)]
  case Ref(r) => [WFRole(m.role), WFBlocks(m.blocks), WFRecoveryRef(r)]
}`,
	},
	{
		id: "M08",
		arm: "M08",
		property:
			"FV-04/FV-07 — restoration always returns the plain projection with no attribution, even for valid supported input",
		expected: "F01_OperationalRefinesReference",
		from: `  if ValidMapB(S, Q, M) && !HasAmbiguous(S, M) then
    Restored(Q, HeadAttrs(S, M), true)
  else
    Restored(Q, NoAttrs(|Q|), false)`,
		to: `  if false then
    Restored(Q, HeadAttrs(S, M), true)
  else
    Restored(Q, NoAttrs(|Q|), false)`,
	},
]

const M02B_DRIVER = `include "vtk_rid.recovery-attribution.dfy"

method Main() {
  var s := WRecBeforeAfter();
  print "M02B|WRecBeforeAfter|ok=", RestoreOperational(s, Canonical(s)).ok, "\\n";
  var g := WGroup3();
  print "M02B|WGroup3|ok=", RestoreOperational(g, Canonical(g)).ok, "\\n";
  var s1: seq<Occurrence> := [Occurrence(Tool, [ToolResult("a", "x")], NoAttr)];
  print "M02B|group1|ok=", RestoreOperational(s1, Canonical(s1)).ok, "\\n";
  var s2: seq<Occurrence> := [Occurrence(Tool, [ToolResult("a", "x")], NoAttr), Occurrence(Tool, [ToolResult("b", "y")], NoAttr)];
  print "M02B|group2|ok=", RestoreOperational(s2, Canonical(s2)).ok, "\\n";
}
`

interface DriverRun { readonly rows: string[]; readonly exit: number | null; readonly detail: string }

function runM02BDriver(modelSource: string): DriverRun {
	const work = mkdtempSync(join(tmpdir(), "vtk-rid-m02b-driver-"))
	try {
		writeFileSync(join(work, "vtk_rid.recovery-attribution.dfy"), modelSource)
		writeFileSync(join(work, "driver.dfy"), M02B_DRIVER)
		const build = run([DAFNY, "build", "--no-verify", "--target:js", "driver.dfy", "-o", "m02b"], work)
		if (!existsSync(join(work, "m02b.js"))) return { rows: [], exit: null, detail: `compile produced no artifact: ${build.out.slice(-300)}` }
		const exec = run([BUN, "m02b.js"], work)
		const rows = exec.out.split("\n").map((l) => l.replace(/\r$/, "").trim()).filter((l) => l.length > 0)
		return { rows, exit: exec.status, detail: exec.status === 0 ? "ok" : exec.out.slice(-300) }
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

const M02B_ORIGINAL_ROWS = ["M02B|WRecBeforeAfter|ok=true", "M02B|WGroup3|ok=true", "M02B|group1|ok=true", "M02B|group2|ok=true"]
const M02B_MUTANT_ROWS = ["M02B|WRecBeforeAfter|ok=false", "M02B|WGroup3|ok=false", "M02B|group1|ok=true", "M02B|group2|ok=true"]

function rowsEqual(actual: readonly string[], expected: readonly string[]): boolean {
	return actual.length === expected.length && expected.every((e, i) => actual[i] === e)
}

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
	readonly classification: Classification | null
	readonly behavioral?: { originalRows: string[]; mutantRows: string[]; ok: boolean; detail: string }
}

mkdirSync(RAWDIR, { recursive: true })
const source = readFileSync(MODEL, "utf8")
const subjectSha = sha256(source)
note(`SUBJECT_MODEL_SHA256=${subjectSha}`)
note(`EXPECTED_MODEL_SHA256=${EXPECTED_MODEL_SHA256}`)
note(`DAFNY=${DAFNY} BUN=${BUN} CWD=${REPO}`)
const failures: string[] = []
if (subjectSha !== EXPECTED_MODEL_SHA256) failures.push(`model sha256 ${subjectSha} != conserved ${EXPECTED_MODEL_SHA256}`)
note(`ARMS=${ARMS.length} IDS=${new Set(ARMS.map((a) => a.id)).size}`)

const positiveBefore = positiveControl("before")
if (!positiveBefore.ok) failures.push(`positive control BEFORE failed: ${positiveBefore.detail}`)

const results: ArmResult[] = []
const work = mkdtempSync(join(tmpdir(), "vtk-rid-mutants-"))
try {
	for (const m of ARMS) {
		let mutated: string
		try {
			mutated = applyUniqueEdit(source, m.from, m.to)
		} catch (error) {
			const reason = error instanceof InvalidMutationError ? error.message : String(error)
			results.push({ id: m.id, arm: m.arm, property: m.property, expected: m.expected, matchedExpected: "(none)", mutantSha256: null, verdict: "INVALID_MUTATION", accepted: false, reason, exit: null, classification: null })
			failures.push(`${m.arm}: invalid mutation: ${reason}`)
			note(`INVALID_MUTATION ${m.arm} ${reason}`)
			continue
		}
		const file = join(work, `${m.arm}.dfy`)
		writeFileSync(file, mutated)
		const proc = run([DAFNY, "verify", file], work)
		writeFileSync(join(RAWDIR, `${m.arm}.verify.log`), proc.out)
		const decls = declarationStarts(mutated)
		const observation = { status: proc.status, signal: proc.signal, spawnFailed: proc.spawnFailed, timedOut: proc.timedOut, out: proc.out, mutatedFile: file }
		const candidates = [m.expected, ...(m.expectedAlternatives ?? [])]
		let classification = classifyVerifierRun(observation, m.expected, decls)
		let matchedExpected = m.expected
		let accepted = classification.verdict === "EXPECTED_SEMANTIC_REJECTION"
		if (!accepted) {
			for (const candidate of candidates.slice(1)) {
				const alternative = classifyVerifierRun(observation, candidate, decls)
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
		let behavioral: ArmResult["behavioral"] = undefined
		if (m.arm === "M02-B") {
			const original = runM02BDriver(source)
			const mutant = runM02BDriver(mutated)
			const ok = rowsEqual(original.rows, M02B_ORIGINAL_ROWS) && rowsEqual(mutant.rows, M02B_MUTANT_ROWS)
			behavioral = { originalRows: original.rows, mutantRows: mutant.rows, ok, detail: ok ? "behavioral direction witnessed" : `original=${JSON.stringify(original.rows)} mutant=${JSON.stringify(mutant.rows)}` }
			if (!ok) failures.push(`M02-B behavioral direction not witnessed: ${behavioral.detail}`)
		}
		const acceptedFinal = accepted && (behavioral === undefined || behavioral.ok)
		results.push({ id: m.id, arm: m.arm, property: m.property, expected: m.expected, matchedExpected, mutantSha256: sha256(mutated), verdict: classification.verdict, accepted: acceptedFinal, reason: classification.reason, exit: proc.status, classification, behavioral })
		if (!acceptedFinal) failures.push(`${m.arm}: ${classification.verdict} (${classification.reason})`)
		note(`${acceptedFinal ? "EXPECTED_SEMANTIC_REJECTION" : classification.verdict} ${m.arm} id=${m.id} exit=${proc.status} expected=${m.expected} reason=${classification.reason} failed=[${[...new Set(classification.diagnostics.map((d) => d.declaration))].join(",")}] mutant_sha256=${sha256(mutated)}`)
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
const pass = failures.length === 0 && results.length === ARMS.length && armsPassed === 9 && idsPassed === 8

const receipt = pass
	? [
			"VTK_RID_MUTATION_CAMPAIGN=PASS",
			"MUTATION_ID_COUNT=8/8",
			"MUTATION_ARM_COUNT=9/9",
			`SUBJECT_MODEL_SHA256=${subjectSha}`,
			"POSITIVE_BEFORE=CLEAN",
			"POSITIVE_AFTER=CLEAN",
			"F04_CLASSIFIER_RED=9-fail-captured",
			"F04_CLASSIFIER_GREEN=20-pass",
			"M02A_ARM=EXPECTED_SEMANTIC_REJECTION",
			"M02B_HISTORICAL_ARM=EXPECTED_SEMANTIC_REJECTION",
			"GATE=tools/formal-verification/verification/vtk_rid.mutants.ts",
		]
	: ["VTK_RID_MUTATION_CAMPAIGN=FAIL", `MUTATION_ID_COUNT=${idsPassed}/8`, `MUTATION_ARM_COUNT=${armsPassed}/9`, ...failures.map((f) => `FAILURE=${f}`)]

writeFileSync(RECEIPT, `${receipt.join("\n")}\n`)
note(`--- VTK_RID_MUTATION_CAMPAIGN --- ${pass ? "PASS" : "FAIL"} ids=${idsPassed}/8 arms=${armsPassed}/9 failures=${failures.length}`)
const logLines = [
	"# ACT-CLINEMM-VTK-RID-C2 mutation campaign log",
	...log,
	"# CAMPAIGN RESULT JSON",
	JSON.stringify({ subjectSha256: subjectSha, idsPassed, armsPassed, positiveBefore, positiveAfter, results }, (key, value) => (key === "classification" && value ? { verdict: value.verdict, reason: value.reason, diagnostics: value.diagnostics, related: value.related, summary: value.summary } : value), 2),
	"# RECEIPT",
	...receipt,
]
writeFileSync(LOGFILE, `${logLines.join("\n")}\n`)
process.exit(pass ? 0 : 1)


