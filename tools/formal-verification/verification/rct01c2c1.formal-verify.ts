// ACT-CLINEMM-RCT-01-C2-C1-C3 — STRICT COMPILED KEYED CORRESPONDENCE RUNNER.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// 1. Verifies tools/formal-verification/verification/rct01c2c1.affected-references.dfy
//    (full RCT model, Dafny 4.11.0) and audits it for forbidden constructs.
// 2. Compiles/runs the VERIFIED model through rct01c2c1.oracle-harness.dfy via the
//    known JS route (`dafny run --target:js`, NODE_PATH = repo formal-verification
//    node_modules) and captures the keyed model rows.
// 3. Independently constructs the production facts for the SAME keys from the
//    REAL frozen production seam (createTwlEvolutionTimelineRecorder /
//    applyEvolutionTimelineBudget) and compares EVERY field.
// 4. Fails closed on: missing row, duplicate row, extra row, wrong TOTAL, audit
//    finding, verify error, or any field mismatch.
// 5. NEGATIVE CONTROLS: an altered model field, a missing key, an extra key and a
//    duplicate key MUST each be detected (a comparator that cannot reject a
//    wrong claim is itself rejected).
//
// The model answer is NEVER taken from production: the model is executed and
// its output compared to independently observed production facts.
//
// Usage:
//   bun rct01c2c1.formal-verify.ts [--receipt <out.json>]
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
	applyEvolutionTimelineBudget,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
	type TwlEvolutionOperationFamily,
	type TwlEvolutionTimelineResult,
	type TwlEvolutionTimelineWindow,
} from "../../../apps/vscode/src/sdk/task-work-ledger/evolution-timeline"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..")
const MODEL = join(HERE, "rct01c2c1.affected-references.dfy")
const HARNESS = join(HERE, "rct01c2c1.oracle-harness.dfy")
const NODE_MODULES = join(REPO, "tools", "formal-verification", "node_modules")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")
const ORACLE_TOTAL = 19

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}
function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

// ---------------------------------------------------------------- model audit
// Any of these constructs would make the verification vacuous or trusted.
const FORBIDDEN: ReadonlyArray<{ readonly name: string; readonly re: RegExp }> = [
	{ name: "assume", re: /\bassume\b/ },
	{ name: "axiom", re: /\baxiom\b/ },
	{ name: "extern", re: /\bextern\b/ },
	{ name: "opaque", re: /\bopaque\b/ },
	{ name: "by_method", re: /\bby\s+method\b/ },
	{ name: "verify_false", re: /\{:verify\s+false\}/ },
	{ name: "axiom_attr", re: /\{:axiom\}/ },
	{ name: "extern_attr", re: /\{:extern\}/ },
]

function auditModel(text: string): string[] {
	const findings: string[] = []
	const lines = text.split("\n")
	for (const { name, re } of FORBIDDEN) {
		for (let i = 0; i < lines.length; i += 1) {
			const line = lines[i]!
			// Ignore pure comment lines (they may legitimately NAME a construct).
			const stripped = line.trim()
			if (stripped.startsWith("//") || stripped.startsWith("/*") || stripped.startsWith("*")) continue
			if (re.test(line)) findings.push(`${name}@${i + 1}`)
		}
	}
	return findings
}

// ------------------------------------------------------- production seam facts
function asWindow(r: TwlEvolutionTimelineResult): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error("expected available window")
	return r
}

// D1 — raw supplied population -> REAL recorder event.
const D1_CASES: ReadonlyArray<{ readonly key: string; readonly raw: readonly string[] }> = [
	{ key: "D1;row=duplicate", raw: ["a", "a"] },
	{ key: "D1;row=reordered-duplicate", raw: ["b", "a", "b", "c"] },
	{ key: "D1;row=blank", raw: ["", "a"] },
	{ key: "D1;row=overlong", raw: ["x".repeat(129), "a"] },
	{ key: "D1;row=astral", raw: ["😀", "a"] },
	{ key: "D1;row=astral-duplicate", raw: ["😀", "😀", "a"] },
	{ key: "D1;row=nine-distinct", raw: ["a", "b", "c", "d", "e", "f", "g", "h", "i"] },
	{ key: "D1;row=empty", raw: [] },
	{ key: "D1;row=reordered", raw: ["e", "d", "c", "b", "a"] },
]

function productionD1(raw: readonly string[]): Record<string, string> {
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	rec.recordCommitted({
		reconciled: false,
		transitionId: "t",
		beforeRevision: 0,
		afterRevision: 1,
		family: "select_item",
		affectedRefs: raw,
		affectedStatus: "known",
	})
	const w = asWindow(rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" }))
	const e = w.events[0]!
	return {
		distinctKnown: String(e.affectedRefs.length + e.affectedRefsOmitted),
		admitted: String(e.affectedRefs.length),
		omitted: String(e.affectedRefsOmitted),
		unjoinablePositive: w.coverage.reasons.includes("affected_reference_unjoinable") ? "true" : "false",
		admittedKeyCount: String(e.affectedRefs.length),
	}
}

// D2 — bounded retained summary equality / conflict via two REAL deliveries.
type D2Spec = {
	readonly key: string
	readonly a: {
		readonly before: number
		readonly after: number
		readonly class: string
		readonly family: TwlEvolutionOperationFamily
		readonly raw: readonly string[]
	}
	readonly b: {
		readonly before: number
		readonly after: number
		readonly class: string
		readonly family: TwlEvolutionOperationFamily
		readonly raw: readonly string[]
	}
}
const A8Z1 = ["a", "b", "c", "d", "e", "f", "g", "h", "z1"] as const
const A8Z2 = ["a", "b", "c", "d", "e", "f", "g", "h", "z2"] as const
const N8 = ["a", "b", "c", "d", "e", "f", "g", "h"] as const
const N9 = ["a", "b", "c", "d", "e", "f", "g", "h", "i"] as const
const ACK = "committed_acknowledged"
const REC = "committed_reconciled"
const D2_CASES: readonly D2Spec[] = [
	{
		key: "D2;row=hidden-identity",
		a: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: A8Z1 },
		b: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: A8Z2 },
	},
	{
		key: "D2;row=same-summary",
		a: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: A8Z1 },
		b: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: A8Z1 },
	},
	{
		key: "D2;row=changed-key",
		a: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: ["a", "b"] },
		b: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: ["a", "c"] },
	},
	{
		key: "D2;row=changed-count",
		a: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: N8 },
		b: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: N9 },
	},
	{
		key: "D2;row=changed-endpoint",
		a: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: A8Z1 },
		b: { before: 1, after: 2, class: ACK, family: "decompose_item", raw: A8Z1 },
	},
	{
		key: "D2;row=changed-family",
		a: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: A8Z1 },
		b: { before: 0, after: 1, class: ACK, family: "select_item", raw: A8Z1 },
	},
	{
		key: "D2;row=changed-class",
		a: { before: 0, after: 1, class: ACK, family: "decompose_item", raw: A8Z1 },
		b: { before: 0, after: 1, class: REC, family: "decompose_item", raw: A8Z1 },
	},
]

function productionD2(spec: D2Spec): Record<string, string> {
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
	const deliver = (d: D2Spec["a"]): void => {
		rec.recordCommitted({
			reconciled: d.class === REC,
			transitionId: "t",
			beforeRevision: d.before,
			afterRevision: d.after,
			family: d.family,
			affectedRefs: d.raw,
			affectedStatus: "known",
		})
	}
	deliver(spec.a)
	deliver(spec.b)
	const snapRev = Math.max(spec.a.after, spec.a.before, spec.b.after, spec.b.before) + 1
	const w = asWindow(rec.freeze({ snapshotRevision: snapRev, snapshotOrigin: "live" }))
	const e = w.events[0]!
	const verdict = w.counts.duplicates === 1 ? "duplicate" : w.counts.conflicts === 1 ? "conflict" : "fresh"
	return {
		verdict,
		// production's duplicate classification IS bounded-summary equality; a
		// conflict is bounded-summary inequality.
		summaryEqual: w.counts.duplicates === 1 ? "true" : "false",
		admittedKeyCount: String(e.affectedRefs.length),
		omitted: String(e.affectedRefsOmitted),
	}
}

// D3 — the REAL two-step rebudget boundary (byte oracle + budget application).
const R05A_ORIGINS = [
	"origin_known_original",
	"origin_earliest_retained",
	"origin_omitted_for_export",
	"origin_no_decomposition_observed",
	"origin_unknown_prior_history",
] as const
const R05A_METADATA_TOKENS = new Set<string>([
	...R05A_ORIGINS,
	"priority_retention_applied",
	"priority_anchors_not_retained",
	"export_byte_budget_omitted",
	"emitted_history_truncated",
])
function r05aOracleBytes(
	base: TwlEvolutionTimelineWindow,
	keepIndices: readonly number[],
	required: { readonly origin: string; readonly priority: string | null },
): number {
	const events = keepIndices.map((i) => base.events[i]!).map((e) => ({ ...e, affectedRefs: [...e.affectedRefs] }))
	const omitted = base.counts.retained - events.length
	const carried = base.coverage.reasons.filter((r) => !R05A_METADATA_TOKENS.has(r))
	const reasons = [
		...new Set([
			...carried,
			"export_byte_budget_omitted",
			"emitted_history_truncated",
			...(required.priority === null ? [] : [required.priority]),
			required.origin,
		]),
	]
	const envelope: TwlEvolutionTimelineWindow = {
		...base,
		events,
		lowerOrdinal: events.length > 0 ? events[0]!.ordinal : null,
		upperOrdinal: events.length > 0 ? events[events.length - 1]!.ordinal : null,
		counts: { ...base.counts, emittedEvents: events.length, omittedForExport: omitted },
		coverage: {
			...base.coverage,
			taskHistory: omitted > 0 && base.coverage.taskHistory === "complete" ? "partial" : base.coverage.taskHistory,
			emittedHistory: omitted > 0 && base.coverage.emittedHistory === "complete" ? "partial" : base.coverage.emittedHistory,
			reasons,
		},
		truncatedForExport: omitted > 0,
	}
	return exactUtf8ByteLength(envelope)
}
function r05aThreeEventWindow(): TwlEvolutionTimelineWindow {
	const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T", exportByteBudget: 128 * 1024 })
	rec.recordCommitted({
		reconciled: false,
		transitionId: "wbd",
		beforeRevision: 0,
		afterRevision: 1,
		family: "propose_breakdown",
		affectedRefs: ["raw0", "raw1", "raw2", "raw3", "raw4", "raw5", "raw6", "raw7"],
	})
	rec.recordCommitted({ reconciled: false, transitionId: "wdec", beforeRevision: 1, afterRevision: 2, family: "decompose_item" })
	rec.recordCommitted({ reconciled: false, transitionId: "wrr", beforeRevision: 2, afterRevision: 3, family: "record_round" })
	return asWindow(rec.freeze({ snapshotRevision: 3, snapshotOrigin: "live" }))
}
function ordsOfResult(r: TwlEvolutionTimelineResult): number[] {
	return r.available === true ? r.events.map((e) => e.ordinal) : []
}
function relationFields(
	universe: readonly number[],
	prev: readonly number[],
	next: readonly number[],
): Record<string, string> {
	const U = new Set(universe)
	const P = new Set(prev)
	const N = new Set(next)
	const subset = next.every((x) => P.has(x))
	const notRestored = universe.every((x) => P.has(x) || !N.has(x))
	const omittedOf = (emitted: Set<number>): number => [...U].filter((x) => !emitted.has(x)).length
	const countNonIncreasing = N.size <= P.size
	const omittedNonDecreasing = omittedOf(P) <= omittedOf(N)
	const conservation = N.size + omittedOf(N) === U.size
	return {
		subset: subset ? "true" : "false",
		priorOmittedNotRestored: notRestored ? "true" : "false",
		countNonIncreasing: countNonIncreasing ? "true" : "false",
		omittedNonDecreasing: omittedNonDecreasing ? "true" : "false",
		conservation: conservation ? "true" : "false",
	}
}
function productionD3(): { rows: Record<string, Record<string, string>>; observed: Record<string, string> } {
	const base = r05aThreeEventWindow()
	const universe = base.events.map((e) => e.ordinal)
	const firstCap = r05aOracleBytes(base, [0, 1], {
		origin: "origin_known_original",
		priority: "priority_retention_applied",
	})
	const first = asWindow(applyEvolutionTimelineBudget(base, firstCap))
	const pass1 = first.events.map((e) => e.ordinal)
	const rebudgetCap = r05aOracleBytes(first, [], {
		origin: "origin_omitted_for_export",
		priority: "priority_anchors_not_retained",
	})
	const pass2 = ordsOfResult(applyEvolutionTimelineBudget(first, rebudgetCap))
	let surviveCap = -1
	let surviveOrds: number[] = []
	for (let cap = rebudgetCap + 1; cap < firstCap; cap += 1) {
		const mid = applyEvolutionTimelineBudget(first, cap)
		if (mid.available === true) {
			const ords = mid.events.map((e) => e.ordinal)
			if (ords.length === 1 && ords[0] === 1) {
				surviveCap = cap
				surviveOrds = ords
				break
			}
		}
	}
	return {
		rows: {
			"D3;row=two-pass-tighter": relationFields(universe, pass1, pass2),
			"D3;row=two-pass-survive": relationFields(universe, pass1, surviveOrds),
			"D3;row=first-pass-subset": relationFields(universe, [], pass1),
		},
		observed: {
			universe: universe.join(","),
			firstCap: String(firstCap),
			pass1: pass1.join(","),
			rebudgetCap: String(rebudgetCap),
			pass2: pass2.join(","),
			surviveCap: String(surviveCap),
			surviveOrds: surviveOrds.join(","),
		},
	}
}

// --------------------------------------------------------------- keyed compare
interface OracleRow {
	readonly key: string
	readonly fields: Record<string, string>
}
function parseOracle(text: string): {
	rows: OracleRow[]
	beginCount: number
	endCount: number
	total: number | null
	error?: string
} {
	const rows: OracleRow[] = []
	let beginCount = 0
	let endCount = 0
	let total: number | null = null
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		if (line === "RCT01C2C1_ROWS_BEGIN") {
			beginCount += 1
			continue
		}
		if (line === "RCT01C2C1_ROWS_END") {
			endCount += 1
			continue
		}
		if (line.startsWith("RCT01C2C1_TOTAL=")) {
			total = Number(line.slice("RCT01C2C1_TOTAL=".length))
			continue
		}
		if (!line.startsWith("RCT01C2C1|")) continue
		const parts = line.split("|")
		if (parts.length < 3) return { rows, beginCount, endCount, total, error: `malformed row: ${line}` }
		const key = parts[1]!
		const fields: Record<string, string> = {}
		for (const seg of parts.slice(2)) {
			const eq = seg.indexOf("=")
			if (eq <= 0) return { rows, beginCount, endCount, total, error: `malformed field '${seg}': ${line}` }
			fields[seg.slice(0, eq)] = seg.slice(eq + 1)
		}
		rows.push({ key, fields })
	}
	return { rows, beginCount, endCount, total }
}
interface CompareResult {
	readonly ok: boolean
	readonly mismatches: number
	readonly missingKeys: readonly string[]
	readonly extraKeys: readonly string[]
	readonly duplicateKeys: readonly string[]
	readonly error?: string
	readonly rows: readonly {
		readonly key: string
		readonly model: Record<string, string>
		readonly production: Record<string, string>
		readonly match: boolean
	}[]
}
function compareRows(rows: readonly OracleRow[], expected: Record<string, Record<string, string>>): CompareResult {
	const byKey = new Map<string, OracleRow>()
	const duplicateKeys: string[] = []
	const extraKeys: string[] = []
	const expectedKeys = new Set(Object.keys(expected))
	for (const row of rows) {
		if (byKey.has(row.key)) duplicateKeys.push(row.key)
		else byKey.set(row.key, row)
		if (!expectedKeys.has(row.key)) extraKeys.push(row.key)
	}
	const missingKeys = [...expectedKeys].filter((k) => !byKey.has(k))
	const compared: Array<{
		key: string
		model: Record<string, string>
		production: Record<string, string>
		match: boolean
	}> = []
	let mismatches = 0
	for (const key of expectedKeys) {
		const row = byKey.get(key)
		const production = expected[key]!
		const model = row?.fields ?? {}
		const modelKeys = Object.keys(model).sort()
		const prodKeys = Object.keys(production).sort()
		const sameShape = modelKeys.length === prodKeys.length && modelKeys.every((k, i) => k === prodKeys[i])
		const match = sameShape && prodKeys.every((k) => model[k] === production[k])
		if (!match) mismatches += 1
		compared.push({ key, model, production, match })
	}
	const ok = mismatches === 0 && missingKeys.length === 0 && extraKeys.length === 0 && duplicateKeys.length === 0
	const error = ok
		? undefined
		: `mismatches=${mismatches} missing=${missingKeys.join(",") || "-"} extra=${extraKeys.join(",") || "-"} duplicate=${duplicateKeys.join(",") || "-"}`
	return { ok, mismatches, missingKeys, extraKeys, duplicateKeys, error, rows: compared }
}

function main(): void {
	const receiptPath = optArg("receipt")
	const modelText = readFileSync(MODEL, "utf8")
	const harnessText = readFileSync(HARNESS, "utf8")

	// 1. verify the full model (pinned Dafny 4.11.0)
	const verify = spawnSync(DAFNY, ["verify", "--verification-time-limit", "180", MODEL], { encoding: "utf8" })
	const verifyText = `${verify.stdout ?? ""}${verify.stderr ?? ""}`
	const verifyMatch = /Dafny program verifier finished with (\d+) verified, (\d+) errors/.exec(verifyText)
	const verifiedCount = verifyMatch ? Number(verifyMatch[1]) : 0
	const errorCount = verifyMatch ? Number(verifyMatch[2]) : -1
	const verifyPass = verify.status === 0 && verifyMatch !== null && errorCount === 0 && verifiedCount > 0
	const dafnyVersion = (spawnSync(DAFNY, ["--version"], { encoding: "utf8" }).stdout ?? "").trim()

	// 2. audit the model source for forbidden/trusted constructs
	const auditFindings = auditModel(modelText)

	// 3. compile + run the verified model through the compiled oracle (JS route)
	const oracleRun = spawnSync(DAFNY, ["run", "--target:js", HARNESS], {
		encoding: "utf8",
		env: {
			...process.env,
			NODE_PATH: NODE_MODULES,
			PATH: `/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH ?? ""}`,
		},
	})
	const oracleStdout = oracleRun.stdout ?? ""
	const oracleStderr = oracleRun.stderr ?? ""
	const oracleRan =
		oracleRun.status === 0 &&
		oracleStdout.includes("RCT01C2C1_ROWS_BEGIN") &&
		oracleStdout.includes("RCT01C2C1_ROWS_END")
	const parsed = parseOracle(oracleStdout)

	// 4. INDEPENDENT production facts for the same keys
	const expected: Record<string, Record<string, string>> = {}
	for (const c of D1_CASES) expected[c.key] = productionD1(c.raw)
	for (const c of D2_CASES) expected[c.key] = productionD2(c)
	const d3 = productionD3()
	for (const k of Object.keys(d3.rows)) expected[k] = d3.rows[k]!

	// 5. compare + structure
	const result = compareRows(parsed.rows, expected)
	const structurePass =
		parsed.error === undefined &&
		parsed.beginCount === 1 &&
		parsed.endCount === 1 &&
		parsed.total === ORACLE_TOTAL &&
		parsed.rows.length === ORACLE_TOTAL
	const compareOk = result.ok && structurePass && parsed.error === undefined

	// 6. NEGATIVE CONTROLS — each perturbation MUST be rejected
	const cloneRows = (): OracleRow[] => parsed.rows.map((r) => ({ key: r.key, fields: { ...r.fields } }))
	const alteredRows = cloneRows()
	const alteredTarget = alteredRows.find((r) => r.key === "D1;row=duplicate")
	if (alteredTarget) alteredTarget.fields.distinctKnown = "2"
	const altered = compareRows(alteredRows, expected)
	const missingRows = cloneRows().filter((r) => r.key !== "D1;row=duplicate")
	const missing = compareRows(missingRows, expected)
	const firstRow = cloneRows()[0]
	const extraRows = [...cloneRows(), { key: "D1;row=spurious", fields: { distinctKnown: "1" } }]
	const extra = compareRows(extraRows, expected)
	const duplicateRows = firstRow ? [...cloneRows(), { key: firstRow.key, fields: { ...firstRow.fields } }] : cloneRows()
	const duplicate = compareRows(duplicateRows, expected)
	const negativeControls = {
		alteredFieldDetected: altered.ok === false && altered.mismatches >= 1,
		missingKeyDetected: missing.ok === false && missing.missingKeys.length >= 1,
		extraKeyDetected: extra.ok === false && extra.extraKeys.length >= 1,
		duplicateKeyDetected: duplicate.ok === false && duplicate.duplicateKeys.length >= 1,
	}
	const negativeControlsPass = Object.values(negativeControls).every((v) => v === true)

	const ok = verifyPass && auditFindings.length === 0 && oracleRan && compareOk && negativeControlsPass

	const summary = {
		runner: "rct01c2c1.formal-verify.ts",
		modelPath: MODEL,
		modelSha256: sha256(modelText),
		harnessSha256: sha256(harnessText),
		dafnyVersion,
		verify: { summary: verifyText.trim().split("\n").pop() ?? "", verifiedCount, errorCount, pass: verifyPass },
		audit: { findings: auditFindings, pass: auditFindings.length === 0 },
		oracle: {
			ran: oracleRan,
			exitStatus: oracleRun.status,
			beginCount: parsed.beginCount,
			endCount: parsed.endCount,
			total: parsed.total,
			rowCount: parsed.rows.length,
			stdoutSha256: sha256(oracleStdout),
			stderrTail: oracleStderr.slice(-400),
			structurePass,
			parseError: parsed.error ?? null,
		},
		compared: result.rows.length,
		mismatches: result.mismatches,
		missingKeys: result.missingKeys,
		extraKeys: result.extraKeys,
		duplicateKeys: result.duplicateKeys,
		error: result.error ?? null,
		negativeControls,
		negativeControlsPass,
		productionFacts: { observedD3: d3.observed },
		ok,
	}
	if (receiptPath) {
		writeFileSync(receiptPath, `${JSON.stringify({ summary, rows: result.rows }, null, 2)}\n`)
	}
	console.log(JSON.stringify(summary))
	if (!ok) process.exit(1)
}

main()
