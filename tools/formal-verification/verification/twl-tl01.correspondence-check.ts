// ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01 (TL01)
// — EXECUTED COMPILED-ORACLE CORRESPONDENCE COMPARATOR.
//
// Compares the COMPILED Dafny oracle rows (twl-tl01.oracle-harness.dfy built to
// JS via `dafny build --target:js` and executed) against the REAL PRODUCTION
// COLLECTOR rows (task-work-ledger.tl01-correspondence.producer.test.ts — a
// vitest harness driving real attached sessions, the real kernel transition
// `recordQualificationEvidence`, the real `observeQualificationRecovery`
// observer and the real `decideCompletionHoldDeadEnd` decision).
//
// The comparator NEVER trusts either stream's own summary. It independently
// derives the closed 288-tuple domain and the REACHABLE (model `WellFormed`)
// subset from the key algebra alone, requires the oracle's own
// `wellformed`/`deadend` columns to agree with that derivation over all 288
// rows, and compares decision/reason/producer/pending/repair EXACTLY over the
// 150 reachable rows the production collector emits.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// Usage:
//   bun twl-tl01.correspondence-check.ts [--oracle <rows>] [--producer <rows>] [--receipt <out.json>]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

// The INDEPENDENT closed domain (defined here, never read from a stream).
const BOOL_VALUES = ["false", "true"] as const
const REQ_VALUES = ["required", "not_required"] as const
const OBS_VALUES = ["pass", "fail", "pending", "unavailable", "none", "attested", "stale", "wrong_subject", "untrusted"] as const

const EXPECTED_DOMAIN = 288
const EXPECTED_REACHABLE = 150
const EXPECTED_PARTITION: Record<string, number> = { incumbent: 104, terminate: 14, continue: 32 }

const ORACLE_PREFIX = "TL01|"
const PRODUCER_PREFIX = "TL01P|"
const ORACLE_BEGIN = "TL01_ROWS_BEGIN"
const ORACLE_END = "TL01_ROWS_END"
const ORACLE_TOTAL = "TL01_TOTAL="
const PRODUCER_BEGIN = "TL01P_ROWS_BEGIN"
const PRODUCER_END = "TL01P_ROWS_END"
const PRODUCER_TOTAL = "TL01P_TOTAL="

type Row = {
	readonly key: string
	readonly hold: string
	readonly req: string
	readonly exec: string
	readonly route: string
	readonly obs: string
	readonly unk: string
	readonly decision: string
	readonly reason: string
	readonly producer: string
	readonly pending: string
	readonly repair: string
	readonly wellformed?: string
	readonly deadend?: string
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}

function keyOf(hold: string, req: string, exec: string, route: string, obs: string, unk: string): string {
	return `hold=${hold};req=${req};exec=${exec};route=${route};obs=${obs};unk=${unk}`
}

// The model's REACHABLE domain (`WellFormed`), recomputed from the key alone.
function reachable(hold: string, req: string, exec: string, route: string, obs: string): boolean {
	const holdOk = hold !== "true" || (req === "required" && obs !== "pass")
	const routeOk = route !== "true" || exec === "true"
	const pendingOk = obs !== "pending" || exec === "true"
	return holdOk && routeOk && pendingOk
}

// The model's `IsKnownDeadEnd`, recomputed from the key alone.
function knownDeadEnd(hold: string, req: string, route: string, obs: string, unk: string): boolean {
	return hold === "true" && req === "required" && unk !== "true" && route !== "true" && obs !== "pass" && obs !== "pending"
}

interface Parsed {
	readonly rows: Row[]
	readonly beginCount: number
	readonly endCount: number
	readonly total: number | null
	readonly malformed: string[]
}

// FAIL-CLOSED line/field parsing (mirrors the incumbent stq01c1 comparator).
function parseStream(
	text: string,
	prefix: string,
	begin: string,
	end: string,
	totalPrefix: string,
	hasModelColumns: boolean,
): Parsed {
	const rows: Row[] = []
	const malformed: string[] = []
	let beginCount = 0
	let endCount = 0
	let total: number | null = null
	// oracle: PREFIX|key|decision|reason|producer|pending|repair|wellformed|deadend = 9 parts
	// producer: PREFIX|key|decision|reason|producer|pending|repair = 7 parts
	const expectFields = hasModelColumns ? 8 : 6
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line === begin) {
			beginCount += 1
			continue
		}
		if (line === end) {
			endCount += 1
			continue
		}
		if (line.startsWith(totalPrefix)) {
			total = Number(line.slice(totalPrefix.length))
			continue
		}
		if (!line.startsWith(prefix)) continue
		const parts = line.split("|")
		if (parts.length !== expectFields + 1) {
			malformed.push(`field-count(${parts.length}) ${line}`)
			continue
		}
		const body = parts[1] ?? ""
		const kv: Record<string, string> = {}
		let bad = false
		for (const seg of body.split(";")) {
			const eq = seg.indexOf("=")
			if (eq < 0) {
				bad = true
				break
			}
			kv[seg.slice(0, eq)] = seg.slice(eq + 1)
		}
		if (
			bad ||
			kv.hold === undefined ||
			kv.req === undefined ||
			kv.exec === undefined ||
			kv.route === undefined ||
			kv.obs === undefined ||
			kv.unk === undefined
		) {
			malformed.push(`key-shape ${line}`)
			continue
		}
		const field = (i: number, name: string): string => {
			const f = parts[i] ?? ""
			if (!f.startsWith(`${name}=`)) {
				malformed.push(`field-${name} ${line}`)
				return ""
			}
			return f.slice(name.length + 1)
		}
		const decision = field(2, "decision")
		const reason = field(3, "reason")
		const producer = field(4, "producer")
		const pending = field(5, "pending")
		const repair = field(6, "repair")
		const wellformed = hasModelColumns ? field(7, "wellformed") : undefined
		const deadend = hasModelColumns ? field(8, "deadend") : undefined
		rows.push({
			key: body,
			hold: kv.hold,
			req: kv.req,
			exec: kv.exec,
			route: kv.route,
			obs: kv.obs,
			unk: kv.unk,
			decision,
			reason,
			producer,
			pending,
			repair,
			wellformed,
			deadend,
		})
	}
	return { rows, beginCount, endCount, total, malformed }
}

interface ComparisonResult {
	readonly ok: boolean
	readonly error?: string
	readonly oracleDenominator: number
	readonly producerDenominator: number
	readonly reachableDenominator: number
	readonly mismatches: Array<{ key: string; field: string; oracle: string; producer: string }>
	readonly oracleMissing: string[]
	readonly oracleExtra: string[]
	readonly oracleDuplicate: string[]
	readonly producerMissing: string[]
	readonly producerExtra: string[]
	readonly producerDuplicate: string[]
	readonly oracleWellformedDisagreements: string[]
	readonly oracleDeadendDisagreements: string[]
	readonly oracleStructural: string[]
	readonly producerStructural: string[]
	readonly oraclePartition: Record<string, number>
	readonly producerPartition: Record<string, number>
	readonly comparedRows: number
}

function buildDomain(): { domainKeys: Set<string>; reachableKeys: Set<string> } {
	const domainKeys = new Set<string>()
	const reachableKeys = new Set<string>()
	for (const hold of BOOL_VALUES) {
		for (const req of REQ_VALUES) {
			for (const exec of BOOL_VALUES) {
				for (const route of BOOL_VALUES) {
					for (const obs of OBS_VALUES) {
						for (const unk of BOOL_VALUES) {
							domainKeys.add(keyOf(hold, req, exec, route, obs, unk))
							if (reachable(hold, req, exec, route, obs)) {
								reachableKeys.add(keyOf(hold, req, exec, route, obs, unk))
							}
						}
					}
				}
			}
		}
	}
	return { domainKeys, reachableKeys }
}

function compare(oracleText: string, producerText: string): ComparisonResult {
	const { domainKeys, reachableKeys } = buildDomain()
	const oracle = parseStream(oracleText, ORACLE_PREFIX, ORACLE_BEGIN, ORACLE_END, ORACLE_TOTAL, true)
	const producer = parseStream(producerText, PRODUCER_PREFIX, PRODUCER_BEGIN, PRODUCER_END, PRODUCER_TOTAL, false)

	const oracleStructural: string[] = []
	if (oracle.beginCount !== 1 || oracle.endCount !== 1) {
		oracleStructural.push(`begin/end=${oracle.beginCount}/${oracle.endCount}`)
	}
	if (oracle.total === null || oracle.total !== EXPECTED_DOMAIN || oracle.rows.length !== EXPECTED_DOMAIN) {
		oracleStructural.push(`total=${oracle.total ?? "missing"} rows=${oracle.rows.length} expected=${EXPECTED_DOMAIN}`)
	}
	if (oracle.malformed.length > 0) oracleStructural.push(`malformed=${oracle.malformed.length}`)

	const producerStructural: string[] = []
	if (producer.beginCount !== 1 || producer.endCount !== 1) {
		producerStructural.push(`begin/end=${producer.beginCount}/${producer.endCount}`)
	}
	if (producer.total === null || producer.total !== EXPECTED_REACHABLE || producer.rows.length !== EXPECTED_REACHABLE) {
		producerStructural.push(`total=${producer.total ?? "missing"} rows=${producer.rows.length} expected=${EXPECTED_REACHABLE}`)
	}
	if (producer.malformed.length > 0) producerStructural.push(`malformed=${producer.malformed.length}`)

	const indexRows = (rows: Row[], domain: Set<string>) => {
		const byKey = new Map<string, Row>()
		const duplicate: string[] = []
		const extra: string[] = []
		for (const row of rows) {
			if (byKey.has(row.key)) duplicate.push(row.key)
			else byKey.set(row.key, row)
			if (!domain.has(row.key)) extra.push(row.key)
		}
		return { byKey, duplicate, extra }
	}
	const oracleIdx = indexRows(oracle.rows, domainKeys)
	const producerIdx = indexRows(producer.rows, reachableKeys)
	const oracleMissing = [...domainKeys].filter((k) => !oracleIdx.byKey.has(k))
	const producerMissing = [...reachableKeys].filter((k) => !producerIdx.byKey.has(k))

	// The oracle's OWN model columns must agree with our independent derivation.
	const oracleWellformedDisagreements: string[] = []
	const oracleDeadendDisagreements: string[] = []
	for (const row of oracle.rows) {
		const expectedWf = reachable(row.hold, row.req, row.exec, row.route, row.obs) ? "true" : "false"
		if (row.wellformed !== expectedWf) oracleWellformedDisagreements.push(row.key)
		const expectedDe = knownDeadEnd(row.hold, row.req, row.route, row.obs, row.unk) ? "true" : "false"
		if (row.deadend !== expectedDe) oracleDeadendDisagreements.push(row.key)
	}

	const FIELDS = ["decision", "reason", "producer", "pending", "repair"] as const
	const mismatches: ComparisonResult["mismatches"] = []
	const oraclePartition: Record<string, number> = {}
	const producerPartition: Record<string, number> = {}
	let comparedRows = 0
	for (const key of reachableKeys) {
		const o = oracleIdx.byKey.get(key)
		const p = producerIdx.byKey.get(key)
		if (!o || !p) continue
		comparedRows += 1
		for (const field of FIELDS) {
			if (o[field] !== p[field]) {
				mismatches.push({ key, field, oracle: o[field], producer: p[field] })
			}
		}
		oraclePartition[o.decision] = (oraclePartition[o.decision] ?? 0) + 1
		producerPartition[p.decision] = (producerPartition[p.decision] ?? 0) + 1
	}

	const partitionOk = Object.entries(EXPECTED_PARTITION).every(
		([k, n]) => oraclePartition[k] === n && producerPartition[k] === n,
	)

	const ok =
		oracleStructural.length === 0 &&
		producerStructural.length === 0 &&
		oracleMissing.length === 0 &&
		oracleIdx.extra.length === 0 &&
		oracleIdx.duplicate.length === 0 &&
		producerMissing.length === 0 &&
		producerIdx.extra.length === 0 &&
		producerIdx.duplicate.length === 0 &&
		oracleWellformedDisagreements.length === 0 &&
		oracleDeadendDisagreements.length === 0 &&
		mismatches.length === 0 &&
		partitionOk &&
		comparedRows === EXPECTED_REACHABLE

	return {
		ok,
		error: ok
			? undefined
			: `mismatches=${mismatches.length} oracleStructural=${oracleStructural.join(",")} producerStructural=${producerStructural.join(",")} oracleMissing=${oracleMissing.length} oracleExtra=${oracleIdx.extra.length} oracleDuplicate=${oracleIdx.duplicate.length} producerMissing=${producerMissing.length} producerExtra=${producerIdx.extra.length} producerDuplicate=${producerIdx.duplicate.length} wfDisagree=${oracleWellformedDisagreements.length} deDisagree=${oracleDeadendDisagreements.length} partitionOk=${partitionOk} compared=${comparedRows}`,
		oracleDenominator: oracle.rows.length,
		producerDenominator: producer.rows.length,
		reachableDenominator: reachableKeys.size,
		mismatches,
		oracleMissing,
		oracleExtra: oracleIdx.extra,
		oracleDuplicate: oracleIdx.duplicate,
		producerMissing,
		producerExtra: producerIdx.extra,
		producerDuplicate: producerIdx.duplicate,
		oracleWellformedDisagreements,
		oracleDeadendDisagreements,
		oracleStructural,
		producerStructural,
		oraclePartition,
		producerPartition,
		comparedRows,
	}
}

// ---------------------------------------------------------------------------
// Perturbation helpers (for the rejecting controls)
// ---------------------------------------------------------------------------
function rowIndexes(lines: string[], prefix: string): number[] {
	const idx: number[] = []
	for (let i = 0; i < lines.length; i += 1) {
		if ((lines[i] ?? "").trim().startsWith(prefix)) idx.push(i)
	}
	return idx
}

// Edit (or drop, when fn returns null) the KEY-th row line of the stream.
function editRow(text: string, prefix: string, keyIndex: number, fn: (line: string) => string | null): string {
	const lines = text.split("\n")
	const idx = rowIndexes(lines, prefix)
	const target = idx[keyIndex]
	if (target === undefined) return text
	const replacement = fn((lines[target] ?? "").trim())
	if (replacement === null) lines.splice(target, 1)
	else lines[target] = replacement
	return lines.join("\n")
}

// Edit the row whose key body equals `key`.
function editByKey(text: string, prefix: string, key: string, fn: (line: string) => string): string {
	return text
		.split("\n")
		.map((line) => {
			const t = line.trim()
			if (!t.startsWith(prefix)) return line
			const parts = t.split("|")
			if ((parts[1] ?? "") !== key) return line
			return fn(t)
		})
		.join("\n")
}

function addRow(text: string, prefix: string, line: string): string {
	const lines = text.split("\n")
	const idx = rowIndexes(lines, prefix)
	const at = idx.length > 0 ? (idx[idx.length - 1] ?? 0) + 1 : 0
	lines.splice(at, 0, line)
	return lines.join("\n")
}

function dropAllRows(text: string, prefix: string): string {
	return text
		.split("\n")
		.filter((line) => !line.trim().startsWith(prefix))
		.join("\n")
}

interface ControlResult {
	readonly id: string
	readonly stream: "oracle" | "producer" | "causal"
	readonly kind: string
	readonly rejected: boolean
	readonly detail: string
}

const WRONG_DECISION_FLIP = "hold=true;req=required;exec=true;route=false;obs=unavailable;unk=false"
const UNKNOWN_AS_NO_ROUTE = "hold=true;req=required;exec=true;route=false;obs=unavailable;unk=true"
const HELD_AS_TERMINAL = "hold=false;req=required;exec=true;route=false;obs=unavailable;unk=false"

// The 12 PAIRED STREAM CONTROLS (6 kinds x 2 streams) and the causal controls.
// Every control must be REJECTED by the comparator: a comparator that cannot
// detect a wrong claim is itself rejected.
function runControls(oracleText: string, producerText: string): ControlResult[] {
	const out: ControlResult[] = []
	const push = (id: string, stream: ControlResult["stream"], kind: string, r: ComparisonResult) => {
		out.push({ id, stream, kind, rejected: !r.ok, detail: r.error ?? "accepted" })
	}
	const firstRow = (text: string, prefix: string): string | undefined =>
		text
			.split("\n")
			.map((l) => l.trim())
			.find((l) => l.startsWith(prefix))

	// ---- 6 ORACLE-side controls -------------------------------------------------
	push(
		"oracle-missing",
		"oracle",
		"missing",
		compare(
			editRow(oracleText, ORACLE_PREFIX, 0, () => null),
			producerText,
		),
	)
	const oracleRow = firstRow(oracleText, ORACLE_PREFIX)
	if (oracleRow !== undefined) {
		push(
			"oracle-extra",
			"oracle",
			"extra",
			compare(addRow(oracleText, ORACLE_PREFIX, oracleRow.replace("req=required", "req=legacy")), producerText),
		)
		push("oracle-duplicate", "oracle", "duplicate", compare(addRow(oracleText, ORACLE_PREFIX, oracleRow), producerText))
		push(
			"oracle-stale-foreign-identity",
			"oracle",
			"stale_foreign_identity",
			compare(
				editRow(oracleText, ORACLE_PREFIX, 0, (l) => l.replace("hold=false;", "hold=false;subject=foreign;")),
				producerText,
			),
		)
	}
	push("oracle-empty", "oracle", "empty", compare(dropAllRows(oracleText, ORACLE_PREFIX), producerText))
	push(
		"oracle-wrong-decision",
		"oracle",
		"wrong_decision_effect",
		compare(
			editByKey(oracleText, ORACLE_PREFIX, WRONG_DECISION_FLIP, (l) =>
				l
					.replace("decision=terminate", "decision=continue")
					.replace("reason=twl_qualification_unproven:executable_qualification_unproven", "reason=qualification_producer_available"),
			),
			producerText,
		),
	)

	// ---- 6 PRODUCER-side controls ----------------------------------------------
	push(
		"producer-missing",
		"producer",
		"missing",
		compare(
			oracleText,
			editRow(producerText, PRODUCER_PREFIX, 0, () => null),
		),
	)
	const producerRow = firstRow(producerText, PRODUCER_PREFIX)
	if (producerRow !== undefined) {
		push(
			"producer-extra",
			"producer",
			"extra",
			compare(oracleText, addRow(producerText, PRODUCER_PREFIX, producerRow.replace("req=required", "req=legacy"))),
		)
		push("producer-duplicate", "producer", "duplicate", compare(oracleText, addRow(producerText, PRODUCER_PREFIX, producerRow)))
		push(
			"producer-stale-foreign-identity",
			"producer",
			"stale_foreign_identity",
			compare(
				oracleText,
				editRow(producerText, PRODUCER_PREFIX, 0, (l) => l.replace("hold=false;", "hold=false;subject=foreign;")),
			),
		)
	}
	push("producer-empty", "producer", "empty", compare(oracleText, dropAllRows(producerText, PRODUCER_PREFIX)))
	push(
		"producer-wrong-decision",
		"producer",
		"wrong_decision_effect",
		compare(
			oracleText,
			editByKey(producerText, PRODUCER_PREFIX, WRONG_DECISION_FLIP, (l) =>
				l
					.replace("decision=terminate", "decision=continue")
					.replace("reason=twl_qualification_unproven:executable_qualification_unproven", "reason=qualification_producer_available"),
			),
		),
	)

	// ---- CAUSAL controls -------------------------------------------------------
	push("causal-swapped-artifact-subject", "causal", "swapped_artifact_subject", compare(producerText, oracleText))
	push(
		"causal-false-summary",
		"causal",
		"false_summary",
		compare(oracleText.replace(`${ORACLE_TOTAL}288`, `${ORACLE_TOTAL}999`), producerText),
	)
	push("causal-failed-subprocess", "causal", "failed_subprocess", compare("", producerText))
	push(
		"causal-unknown-as-no-route",
		"causal",
		"unknown_as_no_route",
		compare(
			oracleText,
			editByKey(producerText, PRODUCER_PREFIX, UNKNOWN_AS_NO_ROUTE, (l) =>
				l
					.replace("decision=continue", "decision=terminate")
					.replace("reason=qualification_recovery_unknown", "reason=twl_qualification_unproven:executable_qualification_unproven"),
			),
		),
	)
	push(
		"causal-held-as-terminal-qualified-success",
		"causal",
		"held_as_terminal_qualified_success",
		compare(
			oracleText,
			editByKey(producerText, PRODUCER_PREFIX, HELD_AS_TERMINAL, (l) =>
				l.replace("decision=incumbent", "decision=terminate").replace("reason=", "reason=twl_qualification_unproven:executable_qualification_unproven"),
			),
		),
	)
	return out
}

function main(): void {
	const oraclePath = optArg("oracle") ?? "tools/formal-verification/verification/twl-tl01.oracle-rows.txt"
	const producerPath = optArg("producer") ?? "tools/formal-verification/verification/twl-tl01.producer-rows.txt"
	const receiptPath = optArg("receipt")

	const oracleText = readFileSync(oraclePath, "utf8")
	const producerText = readFileSync(producerPath, "utf8")

	const result = compare(oracleText, producerText)
	const controls = runControls(oracleText, producerText)
	const controlsRequired = 17
	const controlsRejected = controls.filter((c) => c.rejected).length
	const controlsOk = controls.length === controlsRequired && controlsRejected === controlsRequired

	const summary = {
		comparator: "twl-tl01.correspondence-check.ts",
		oraclePath,
		producerPath,
		oracleSha256: sha256(oracleText),
		producerSha256: sha256(producerText),
		oracleDenominator: result.oracleDenominator,
		producerDenominator: result.producerDenominator,
		reachableDenominator: result.reachableDenominator,
		comparedRows: result.comparedRows,
		mismatchCount: result.mismatches.length,
		mismatches: result.mismatches,
		oracleMissing: result.oracleMissing,
		oracleExtra: result.oracleExtra,
		oracleDuplicate: result.oracleDuplicate,
		producerMissing: result.producerMissing,
		producerExtra: result.producerExtra,
		producerDuplicate: result.producerDuplicate,
		oracleWellformedDisagreements: result.oracleWellformedDisagreements,
		oracleDeadendDisagreements: result.oracleDeadendDisagreements,
		oraclePartition: result.oraclePartition,
		producerPartition: result.producerPartition,
		controlsRequired,
		controlsRejected,
		controls,
		error: result.error ?? null,
		ok: result.ok && controlsOk,
	}

	if (receiptPath) {
		writeFileSync(receiptPath, `${JSON.stringify({ summary, controls }, null, 2)}\n`)
	}
	console.log(JSON.stringify(summary))
	if (!summary.ok) {
		process.exit(1)
	}
}

main()
