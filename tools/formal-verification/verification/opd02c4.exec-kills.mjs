// ACT-CLINEMM-OPD-02-C4 (W2b-2) — VERSIONED EXECUTABLE-LEVEL KILL RUNNER.
//
// Versioned successor of the C1 runner
// (.factory/evidence/ACT-CLINEMM-OPD-02-C1-.../w2/exec-kills/execkills.mjs).
// Differences from the predecessor, all deliberate:
//   * REPO is DERIVED from this file's location (no hardcoded foreign clone);
//     the predecessor hardcoded /Volumes/.../clinemm-review, which is a
//     DIFFERENT checkout and must never be built against.
//   * each kill is recorded at FIELD level so the C4 obligation is explicit:
//     E9 must land on the `detail` field of W4-16-rt-reconnaissance, not
//     merely produce any output diff.
//   * scratch lives under the caller-supplied root (kept outside the tracked
//     tree by the caller); the repository bytes are NEVER modified.
// Nothing in the qualifying tree is mutated: each mutant is a single anchor
// edit applied to a scratch COPY of the frozen model.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const [scratchArg, outPath] = process.argv.slice(2)
if (!scratchArg || !outPath) {
	console.error("usage: opd02c4.exec-kills.mjs <scratch-root> <out-summary.json>")
	process.exit(2)
}
const SCRATCH = resolve(scratchArg)

// tools/formal-verification/verification -> repo root (three levels up)
const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const VER = join(REPO, "tools/formal-verification/verification")
const MODEL = "opd02.pause-authority.dfy"
const HARNESS = "opd02c1.compiled-oracle.harness.dfy"
const FROZEN_MODEL_SHA256 = "7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d"
const C2_MODEL_SHA256 = "7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d"
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex")

/** Single-anchor mutations of the frozen model copy, by semantic class. */
const MUTANTS = [
	{
		name: "E1-HOLD_REASON_COLLAPSE",
		semanticClass: "hold reason collapse",
		from: "    else if t == HtHeldObligation then HoldHeldObligation",
		to: "    else if t == HtHeldObligation then HoldOwnerStillRunning",
		intendedRows: ["W4-09-hold-held-obligation"],
		requiredFields: [],
	},
	{
		name: "E2-COPY_PREVIOUS_REASON",
		semanticClass: "copy previous reason",
		from: "    case EvidenceIdentityMissing => DiagnosisIntegrityFault(MissingExpectedOccurrence)",
		to: "    case EvidenceIdentityMissing => Caused(OperatorInterruption)",
		intendedRows: ["W4-29-rt-identity-missing", "A1-06-acq-no-expected-occurrence"],
		requiredFields: [],
	},
	{
		name: "E3-NON_PAUSE_RETAINS_REASON",
		semanticClass: "non-pause clears reason",
		from: "    case ActiveOrTerminal => false",
		to: "    case ActiveOrTerminal => true",
		intendedRows: ["A4-02-published-terminal-clears"],
		requiredFields: [],
	},
	{
		name: "E4-SELECTOR_IDENTITY_IGNORED",
		semanticClass: "selector mismatched sequence",
		from:
			"    if selectedSeq == carrierSeq then d\n    else DiagnosisIntegrityFault(PublicationIdentityMismatch)",
		to: "    d",
		intendedRows: ["A2-02-sel-mismatched-seq"],
		requiredFields: [],
	},
	{
		name: "E5-DECODE_GUESSES_CAUSE",
		semanticClass: "invalid decoder fails closed",
		from: "    case WireUnknownShape => DiagnosisIntegrityFault(KernelExecutionFailure)",
		to: "    case WireUnknownShape => Caused(OperatorCancellation)",
		intendedRows: ["A3-01-dec-unknown-shape"],
		requiredFields: [],
	},
	{
		name: "E6-LATEST_NOT_EXPECTED_IDENTITY",
		semanticClass: "independently expected vs latest identity",
		from:
			"    if MatchCount(snaps, s, o) == 0 then EvidenceNone\n" +
			"    else if MatchCount(snaps, s, o) == 1 then EvidenceUnique(FirstMatch(snaps, s, o).evidence)\n" +
			"    else EvidenceAmbiguous",
		to: "    if |snaps| == 0 then EvidenceNone\n    else EvidenceUnique(snaps[|snaps| - 1].evidence)",
		intendedRows: [
			"A1-02-acq-stale-occurrence-never-binds",
			"A1-03-acq-foreign-session-never-binds",
			"A1-04-acq-duplicate-retained-ambiguous",
			"A1-05-acq-expected-not-latest-identity",
		],
		requiredFields: [],
	},
	{
		name: "E7-REJECTION_PROMOTED_TO_APPLIED",
		semanticClass: "rejection vs applied stop",
		from:
			"    if ev.status != SfAborted then\n" +
			"      DiagnosisIntegrityFault(NoMatchingAppliedTerminal)\n" +
			"    else if ev.outcome != OfApplied then",
		to: "    if ev.outcome != OfApplied then",
		intendedRows: ["W4-33-rt-not-aborted-terminal"],
		requiredFields: [],
	},
	{
		name: "E8-GENERIC_FALLBACK_CAUSE",
		semanticClass: "generic fallback on unrecognized producer",
		from: "    case WOtherToken => DiagnosisIntegrityFault(UnrecognizedProducerToken)",
		to: "    case WOtherToken => Caused(OperatorCancellation)",
		intendedRows: ["W4-42-unknown-writer"],
		requiredFields: [],
	},
	{
		// C4 OBLIGATION: this class must be caught AT THE DETAIL FIELD of its
		// own row, not merely produce some output difference.
		name: "E9-DETAIL_PROJECTION_COLLAPSED",
		semanticClass: "bounded detail projection collapse",
		from: "      case StagnationReconnaissanceExhausted => DetailStagnationReconnaissance",
		to: "      case StagnationReconnaissanceExhausted => DetailStagnationRecovery",
		intendedRows: ["W4-16-rt-reconnaissance"],
		requiredFields: ["detail"],
	},
	{
		name: "E10-RESUMABLE_DROPS_REASON",
		semanticClass: "missing reason on valid resumable commit",
		from: "    case Resumable(_) => true",
		to: "    case Resumable(_) => false",
		intendedRows: ["A4-01-published-resumable-carries"],
		requiredFields: [],
	},
]

function prepareDir(dir, mutation) {
	rmSync(dir, { recursive: true, force: true })
	mkdirSync(dir, { recursive: true })
	const modelPath = join(dir, MODEL)
	copyFileSync(join(VER, MODEL), modelPath)
	copyFileSync(join(VER, HARNESS), join(dir, HARNESS))
	if (mutation) {
		const text = readFileSync(modelPath, "utf8")
		const first = text.indexOf(mutation.from)
		if (first < 0) throw new Error(`ANCHOR_NOT_FOUND:${mutation.name}`)
		const second = text.indexOf(mutation.from, first + mutation.from.length)
		if (second >= 0) throw new Error(`ANCHOR_AMBIGUOUS:${mutation.name}`)
		writeFileSync(modelPath, text.slice(0, first) + mutation.to + text.slice(first + mutation.from.length))
	}
	return dir
}

function buildAndRun(dir) {
	const build = spawnSync("dafny", ["build", "--target:js", "--no-verify", HARNESS, "-o", "harness.js"], {
		cwd: dir,
		encoding: "utf8",
	})
	writeFileSync(join(dir, "build.log"), `${build.stdout ?? ""}${build.stderr ?? ""}`)
	if (build.status !== 0) {
		return { ok: false, stage: "build", output: `${build.stdout ?? ""}${build.stderr ?? ""}` }
	}
	// The compiled artifact is CommonJS; the repo package.json declares
	// "type":"module", so the .js file would load as ESM. Run the SAME bytes
	// as .cjs.
	copyFileSync(join(dir, "harness.js"), join(dir, "harness.cjs"))
	const run = spawnSync("node", ["harness.cjs"], { cwd: dir, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })
	writeFileSync(join(dir, "rows.txt"), run.stdout ?? "")
	if (run.status !== 0) return { ok: false, stage: "run", output: `${run.stderr ?? ""}` }
	return { ok: true, rows: run.stdout ?? "" }
}

function parseRows(text) {
	const rows = new Map()
	for (const line of text.split("\n")) {
		if (!line.startsWith("ROW\t")) continue
		const parts = line.split("\t")
		rows.set(parts[1], { canon: parts[2] ?? "", detail: parts[3] ?? "", inputKey: parts[4] ?? "" })
	}
	return rows
}

function diffRows(base, mutant) {
	const differences = []
	if (base.size !== mutant.size) {
		differences.push({ id: "<row-count>", field: "rowCount", baseline: String(base.size), mutant: String(mutant.size) })
	}
	for (const [id, b] of base) {
		const m = mutant.get(id)
		if (m === undefined) {
			differences.push({ id, field: "rowPresent", baseline: "present", mutant: "absent" })
			continue
		}
		for (const field of ["canon", "detail", "inputKey"]) {
			if (b[field] !== m[field]) differences.push({ id, field, baseline: b[field], mutant: m[field] })
		}
	}
	return differences
}

// ── baseline (same run, same scratch root) ──────────────────────────────────
const baselineDir = prepareDir(join(SCRATCH, "baseline"), undefined)
const baseline = buildAndRun(baselineDir)
const baselineClean = baseline.ok
const baselineRows = baseline.ok ? parseRows(baseline.rows) : new Map()

const results = []
for (const mutation of MUTANTS) {
	const dir = prepareDir(join(SCRATCH, mutation.name), mutation)
	const run = buildAndRun(dir)
	if (!run.ok) {
		results.push({
			name: mutation.name,
			semanticClass: mutation.semanticClass,
			killed: false,
			infrastructureFailure: run.stage,
			outputTail: (run.output ?? "").slice(-400),
		})
		continue
	}
	const mutantRows = parseRows(run.rows)
	const differences = diffRows(baselineRows, mutantRows)
	const touched = mutation.intendedRows.filter((id) => differences.some((d) => d.id === id))
	const fieldsAtIntended = mutation.intendedRows.flatMap((id) =>
		differences.filter((d) => d.id === id).map((d) => d.field),
	)
	const requiredSatisfied = mutation.requiredFields.every((f) => fieldsAtIntended.includes(f))
	const killed = differences.length > 0 && touched.length === mutation.intendedRows.length && requiredSatisfied
	results.push({
		name: mutation.name,
		semanticClass: mutation.semanticClass,
		mutantModelSha256: sha256(readFileSync(join(dir, MODEL))),
		frozenModelSha256: sha256(readFileSync(join(VER, MODEL))),
		anchorCount: 1,
		baselineRows: baselineRows.size,
		mutantRows: mutantRows.size,
		differenceCount: differences.length,
		differences,
		intendedRows: mutation.intendedRows,
		intendedRowsTouched: touched,
		requiredFields: mutation.requiredFields,
		fieldsAtIntendedRows: fieldsAtIntended,
		requiredFieldsSatisfied: requiredSatisfied,
		killed,
	})
}

const repoModelSha = sha256(readFileSync(join(VER, MODEL)))
const survivors = results.filter((r) => !r.killed)
const summary = {
	actId: "ACT-CLINEMM-OPD-02-C4-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01",
	evidenceClass: "EXECUTABLE_LEVEL_COMPILED_ORACLE_KILL",
	scratchRoot: SCRATCH,
	repoRoot: REPO,
	baselineClean,
	baselineRows: baselineRows.size,
	frozenModelSha256After: repoModelSha,
	frozenModelSha256Expected: FROZEN_MODEL_SHA256,
	modelBytesUnchanged: repoModelSha === FROZEN_MODEL_SHA256,
	c2ModelSha256Expected: C2_MODEL_SHA256,
	mutantsTotal: results.length,
	mutantsKilled: results.length - survivors.length,
	allKilled: baselineClean && survivors.length === 0,
	survivors: survivors.map((s) => ({ name: s.name, semanticClass: s.semanticClass })),
	results,
}
writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`)
console.log(
	JSON.stringify(
		{
			baselineClean,
			baselineRows: baselineRows.size,
			mutantsTotal: summary.mutantsTotal,
			mutantsKilled: summary.mutantsKilled,
			allKilled: summary.allKilled,
			modelBytesUnchanged: summary.modelBytesUnchanged,
		},
		null,
		2,
	),
)
if (!summary.allKilled) {
	for (const s of survivors) console.error(`SURVIVED: ${s.name} — ${s.semanticClass}`)
	process.exit(1)
}
