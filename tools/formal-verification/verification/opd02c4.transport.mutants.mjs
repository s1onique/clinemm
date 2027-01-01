/**
 * ACT-CLINEMM-OPD-02-C4 (W2b-2) — T1–T4 NEW SEMANTIC CLASSES (proof level).
 *
 * Each T-class is a SINGLE-ANCHOR semantic edit applied to a SCRATCH copy of
 * the C4 transport relation (opd02c4.transport.dfy) or, for T3, of the
 * included frozen model copy. The repository bytes are NEVER modified.
 *
 * Usage: node opd02c4.transport.mutants.mjs <scratch-root> <out-summary.json>
 *
 * NOTE: these are PROOF-LEVEL kills with a NAMED failing obligation. T1 also
 * has an EXECUTABLE production-ablation half (real wrapper/readback RED) that
 * this runner does not perform.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const [scratchArg, outPath] = process.argv.slice(2)
if (!scratchArg || !outPath) {
	console.error("usage: opd02c4.transport.mutants.mjs <scratch-root> <out-summary.json>")
	process.exit(2)
}
const SCRATCH = resolve(scratchArg)
const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const VER = join(REPO, "tools/formal-verification/verification")
const TRANSPORT = "opd02c4.transport.dfy"
const FROZEN = "opd02.pause-authority.dfy"
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex")

const MUTANTS = [
	{
		name: "T1-CONSERVATION_REMOVED_FOR_RECOGNIZED_LONG_REASON",
		semanticClass: "remove exact-member conservation for a recognized long reason",
		file: TRANSPORT,
		from: "      else if IsConservedKey(k) then ExactConserved(t)",
		to: "      else if false then ExactConserved(t)",
		expectedLemma: "T_C4_1_RecognizedLongTokenSurvives",
	},
	{
		name: "T2-COLLAPSE_DISTINCT_CONTROLPLANE_TOKENS",
		semanticClass: "collapse distinct W4-26/W4-27 tokens despite the same coarse cause",
		file: TRANSPORT,
		from: "    case CtControlPlaneBoundNoSuccessor => RTwlControlPlaneBoundNoSuccessor",
		to: "    case CtControlPlaneBoundNoSuccessor => RTwlControlPlaneBoundNoItem",
		expectedLemma: "T_C4_4_CoarseEqualExactDistinct",
	},
	{
		name: "T3_SELECTED_PUBLICATION_BORROWS_FOREIGN_OCCURRENCE",
		semanticClass: "selected publication borrows a foreign occurrence",
		file: FROZEN,
		from:
			"    if selectedSeq == carrierSeq then d\n    else DiagnosisIntegrityFault(PublicationIdentityMismatch)",
		to: "    d",
		expectedLemma: "T_C4_5_SelectedCannotBorrow",
	},
	{
		name: "T4_NEARMISS_IS_CONSERVED_AS_ADMITTED",
		semanticClass: "permit near-miss / arbitrary long content to be conserved",
		file: TRANSPORT,
		from:
			"    case WsNearMiss(t) =>\n      if k == KeyForbidden then Redacted\n      else if TokenLength(t) > GENERIC_CEILING then Elided(TokenLength(t))\n      else ShortPassthrough",
		to:
			"    case WsNearMiss(t) =>\n      if k == KeyForbidden then Redacted\n      else if IsConservedKey(k) then ExactConserved(t)\n      else if TokenLength(t) > GENERIC_CEILING then Elided(TokenLength(t))\n      else ShortPassthrough",
		expectedLemma: "T_C4_2_NearMissUnderConservedKeyIsElided",
	},
]

function prepare(dir, m) {
	rmSync(dir, { recursive: true, force: true })
	mkdirSync(dir, { recursive: true })
	copyFileSync(join(VER, TRANSPORT), join(dir, TRANSPORT))
	copyFileSync(join(VER, FROZEN), join(dir, FROZEN))
	if (!m) return dir
	const target = join(dir, m.file)
	const text = readFileSync(target, "utf8")
	const first = text.indexOf(m.from)
	if (first < 0) throw new Error(`ANCHOR_NOT_FOUND:${m.name}`)
	const second = text.indexOf(m.from, first + m.from.length)
	if (second >= 0) throw new Error(`ANCHOR_AMBIGUOUS:${m.name}`)
	writeFileSync(target, text.slice(0, first) + m.to + text.slice(first + m.from.length))
	return dir
}

function verify(dir) {
	const r = spawnSync("dafny", ["verify", TRANSPORT], { cwd: dir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
	const out = `${r.stdout ?? ""}${r.stderr ?? ""}`
	writeFileSync(join(dir, "verify.log"), out)
	return { status: r.status, out }
}

/** Map each `lemma <Name>` declaration to the [start,end] line range it spans. */
function lemmaRanges(dir) {
	const lines = readFileSync(join(dir, TRANSPORT), "utf8").split("\n")
	const decls = []
	for (let i = 0; i < lines.length; i += 1) {
		const m = /^\s{2}lemma\s+([A-Za-z0-9_]+)/.exec(lines[i])
		if (m) decls.push({ name: m[1], start: i + 1 })
	}
	for (let i = 0; i < decls.length; i += 1) {
		decls[i].end = i + 1 < decls.length ? decls[i + 1].start - 1 : lines.length
	}
	return decls
}

/** Failing lemma names, attributed by the reported error LINE numbers. */
function failingLemmas(dir, out) {
	const decls = lemmaRanges(dir)
	const names = new Set()
	const re = /opd02c4\.transport\.dfy\((\d+),\d+\): Error:/g
	for (const m of out.matchAll(re)) {
		const line = Number(m[1])
		const d = decls.find((x) => line >= x.start && line <= x.end)
		if (d) names.add(d.name)
	}
	return [...names]
}

const base = prepare(join(SCRATCH, "baseline"), undefined)
const b = verify(base)
const baselineClean = b.status === 0 && /0 errors/.test(b.out)
console.log(`baseline exit=${b.status} clean=${baselineClean}`)

const results = []
for (const m of MUTANTS) {
	const dir = prepare(join(SCRATCH, m.name), m)
	const v = verify(dir)
	const semanticRejection = /a postcondition could not be proved|assertion might not hold/.test(v.out)
	const syntaxError = /Error: syntax error|parse error/i.test(v.out)
	const failing = failingLemmas(dir, v.out)
	const lemmaReported = failing.includes(m.expectedLemma)
	const killed = v.status !== 0 && semanticRejection && !syntaxError && lemmaReported
	results.push({
		name: m.name,
		semanticClass: m.semanticClass,
		mutatedFile: m.file,
		anchorCount: 1,
		mutantFileSha256: sha256(readFileSync(join(dir, m.file))),
		pristineFileSha256: sha256(readFileSync(join(VER, m.file))),
		expectedLemma: m.expectedLemma,
		exit: v.status,
		semanticRejection,
		syntaxError,
		lemmaReported,
		killed,
		outputTail: v.out.slice(-500),
	})
	console.log(`${killed ? "KILLED" : "SURVIVED"} ${m.name} exit=${v.status} lemma=${lemmaReported}`)
}

const survivors = results.filter((r) => !r.killed)
const summary = {
	actId: "ACT-CLINEMM-OPD-02-C4-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01",
	evidenceClass: "PROOF_LEVEL_NEW_SEMANTIC_CLASS_KILL",
	scope: "T2/T3/T4 fully proof-level; T1 proof-level only (executable production ablation NOT performed here)",
	scratchRoot: SCRATCH,
	repoRoot: REPO,
	baselineClean,
	mutantsTotal: results.length,
	mutantsKilled: results.length - survivors.length,
	allKilled: baselineClean && survivors.length === 0,
	survivors: survivors.map((s) => s.name),
	results,
}
writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`)
console.log(JSON.stringify({ baselineClean, mutantsTotal: summary.mutantsTotal, mutantsKilled: summary.mutantsKilled, allKilled: summary.allKilled }, null, 2))
if (!summary.allKilled) process.exit(1)
