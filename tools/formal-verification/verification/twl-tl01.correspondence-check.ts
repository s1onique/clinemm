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

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TWL-TL01-C2 (W3) — ADMISSION-DOMAIN CORRESPONDENCE.
//
// The compiled oracle enumerates the fresh/restore admission domain
// (occurrence x requirement x executor x workspace x demonstration x local
// contract = 64 keys). This comparator INDEPENDENTLY derives that domain and
// its reachable part from the key algebra alone (never from a stream), decodes
// the closed vocabularies, requires exact key uniqueness, and compares every
// safety-relevant column (route, admission, stage, reason, requirement_after).
// ---------------------------------------------------------------------------
const ADM_O_PREFIX = "TL01C2|"
const ADM_P_PREFIX = "TL01C2P|"
const ADM_O_BEGIN = "TL01C2_ROWS_BEGIN"
const ADM_O_END = "TL01C2_ROWS_END"
const ADM_O_TOTAL = "TL01C2_TOTAL="
const ADM_P_BEGIN = "TL01C2P_ROWS_BEGIN"
const ADM_P_END = "TL01C2P_ROWS_END"
const ADM_P_TOTAL = "TL01C2P_TOTAL="
const OCC_VALUES = ["fresh", "restore"] as const
const ADMISSION_VALUES = new Set(["admitted", "refused_fresh_unroutable"])
const STAGE_VALUES = new Set(["dispatched", "refused_before_dispatch"])
const REFUSAL_REASON = "executable_qualification_required_without_applicable_authorized_route"

type AdmRow = {
	readonly key: string
	readonly fields: Record<string, string>
}

function admKeyOf(
	occ: string,
	req: string,
	exec: string,
	ws: string,
	demo: string,
	local: string,
	retexec: string,
	retws: string,
): string {
	return `occ=${occ};req=${req};exec=${exec};ws=${ws};demo=${demo};local=${local};retexec=${retexec};retws=${retws}`
}

/**
 * ACT-CLINEMM-TWL-TL01-C5-R2 (W1) — THE CLOSED ADMISSION DOMAIN.
 *
 * C3 accepted a DECLARED DIVERGENCE for twelve restored keys (local=true with
 * exec=false or ws=false): the model predicted route=false, production recorded
 * route=true. That waiver is GONE. The model now models the INHERITED effective
 * facts, and this comparator independently re-derives the same closed domain
 * from the key algebra alone (never from a stream), with NO divergent partition:
 * every key is compared column-by-column for EXACT equality.
 *
 * The domain well-formedness is the SAME rule the compiled oracle enumerates,
 * and each clause is a consequence of the production seam, not a convenience:
 *   - `retws => retexec`: the workspace root is registered only inside the
 *     executor-registration branch (session-host.ts:5704-5708).
 *   - FRESH inherits nothing: retention is established by an admitted earlier
 *     occurrence of the same session, whose durable ledger makes the next
 *     activation a RESTORE.
 *   - A REQUIRED RESTORE retains BOTH or NEITHER (`retexec == retws`): its
 *     requirement was settled by the first occurrence, which was admitted only
 *     through a route that registered both an executor and a workspace root
 *     (session-host.ts:5121-5127) — `true,true` in the SAME host process
 *     (`disposeTaskWorkLedgerBinding` releases neither registration). A COLD
 *     restore in a RESTARTED host retains NEITHER while the durable ledger
 *     still records the requirement — `false,false`, OBSERVED in
 *     task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts
 *     (`coldExecutor=false;coldWorkspace=false;coldAttached=true;
 *     coldRouteAfterAttach=false`). A PARTIAL retention is what is impossible:
 *     both registrations are established together and lost together.
 *
 * fresh 32 + restore/not_required 48 + restore/required 32 = 112 keys.
 */
function admWellFormed(
	occ: string,
	req: string,
	retexec: string,
	retws: string,
): boolean {
	if (retws === "true" && retexec !== "true") return false
	if (occ === "fresh" && (retexec === "true" || retws === "true")) return false
	if (occ === "restore" && req === "required" && retexec !== retws) return false
	return true
}

/**
 * THE TWELVE C3 MISMATCH KEYS (historical identity, expressed in the C5-R2 key
 * shape). `occ=restore;local=true` with `exec=false` or `ws=false`, in the
 * HISTORICAL realization: the producer's first occurrence was the lawful one
 * (executor + workspace root + dedicated profile), so both registrations were
 * retained — `retexec=true;retws=true`. Each of these twelve is now an ordinary
 * member of the closed domain and MUST reject any column change.
 */
const PRIOR_MISMATCH_KEYS: readonly string[] = (() => {
	const keys: string[] = []
	for (const req of REQ_VALUES) {
		for (const exec of BOOL_VALUES) {
			for (const ws of BOOL_VALUES) {
				if (!(exec === "false" || ws === "false")) continue
				for (const demo of BOOL_VALUES) {
					keys.push(admKeyOf("restore", req, exec, ws, demo, "true", "true", "true"))
				}
			}
		}
	}
	return keys
})()

function buildAdmissionDomain(): { domain: Set<string>; reachable: Set<string> } {
	const domain = new Set<string>()
	for (const occ of OCC_VALUES) {
		for (const req of REQ_VALUES) {
			for (const exec of BOOL_VALUES) {
				for (const ws of BOOL_VALUES) {
					for (const demo of BOOL_VALUES) {
						for (const local of BOOL_VALUES) {
							for (const retexec of BOOL_VALUES) {
								for (const retws of BOOL_VALUES) {
									if (!admWellFormed(occ, req, retexec, retws)) continue
									domain.add(admKeyOf(occ, req, exec, ws, demo, local, retexec, retws))
								}
							}
						}
					}
				}
			}
		}
	}
	return { domain, reachable: new Set(domain) }
}

interface AdmParsed {
	readonly rows: AdmRow[]
	readonly beginCount: number
	readonly endCount: number
	readonly total: number | null
	readonly malformed: string[]
}

function parseAdmissionStream(
	text: string,
	prefix: string,
	begin: string,
	end: string,
	totalPrefix: string,
): AdmParsed {
	const rows: AdmRow[] = []
	const malformed: string[] = []
	let beginCount = 0
	let endCount = 0
	let total: number | null = null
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
		// PREFIX|key|route|admission|stage|reason|requirement_after = 7 parts
		if (parts.length !== 7) {
			malformed.push(`field-count(${parts.length}) ${line}`)
			continue
		}
		const key = parts[1]
		const fields: Record<string, string> = {}
		for (let i = 2; i < 7; i += 1) {
			const f = parts[i]
			const eq = f.indexOf("=")
			if (eq <= 0) {
				malformed.push(`field-shape ${line}`)
				continue
			}
			fields[f.slice(0, eq)] = f.slice(eq + 1)
		}
		const want = ["route", "admission", "stage", "reason", "requirement_after"]
		if (want.some((n) => fields[n] === undefined)) {
			malformed.push(`field-missing ${line}`)
			continue
		}
		if (!ADMISSION_VALUES.has(fields.admission)) malformed.push(`vocabulary admission=${fields.admission} ${line}`)
		if (!STAGE_VALUES.has(fields.stage)) malformed.push(`vocabulary stage=${fields.stage} ${line}`)
		rows.push({ key, fields })
	}
	return { rows, beginCount, endCount, total, malformed }
}

interface AdmissionResult {
	readonly ok: boolean
	readonly domain: number
	readonly reachable: number
	readonly comparedRows: number
	readonly mismatches: Array<{ key: string; field: string; oracle: string; producer: string }>
	readonly oracleStructural: string[]
	readonly producerStructural: string[]
	readonly oracleMissing: string[]
	readonly oracleExtra: string[]
	readonly producerMissing: string[]
	readonly producerExtra: string[]
	readonly duplicateKeys: string[]
}

function compareAdmission(oracleText: string, producerText: string): AdmissionResult {
	const { domain, reachable } = buildAdmissionDomain()
	const o = parseAdmissionStream(oracleText, ADM_O_PREFIX, ADM_O_BEGIN, ADM_O_END, ADM_O_TOTAL)
	const p = parseAdmissionStream(producerText, ADM_P_PREFIX, ADM_P_BEGIN, ADM_P_END, ADM_P_TOTAL)
	const oracleStructural: string[] = []
	const producerStructural: string[] = []
	if (o.beginCount !== 1 || o.endCount !== 1) oracleStructural.push(`markers(begin=${o.beginCount},end=${o.endCount})`)
	if (p.beginCount !== 1 || p.endCount !== 1) producerStructural.push(`markers(begin=${p.beginCount},end=${p.endCount})`)
	if (o.total !== o.rows.length) oracleStructural.push(`total(${o.total})!=rows(${o.rows.length})`)
	if (p.total !== p.rows.length) producerStructural.push(`total(${p.total})!=rows(${p.rows.length})`)
	if (o.rows.length !== domain.size) oracleStructural.push(`denominator(${o.rows.length})!=domain(${domain.size})`)
	if (p.rows.length !== domain.size) producerStructural.push(`denominator(${p.rows.length})!=domain(${domain.size})`)
	oracleStructural.push(...o.malformed)
	producerStructural.push(...p.malformed)
	// SAFETY CONSISTENCY on the oracle (model) side: a refusal MUST be a
	// before-dispatch stop with the exact typed reason and the conserved
	// requirement; an admitted row MUST carry no refusal reason.
	for (const r of o.rows) {
		if (r.fields.admission === "refused_fresh_unroutable") {
			if (r.fields.stage !== "refused_before_dispatch") oracleStructural.push(`refusal-stage ${r.key}`)
			if (r.fields.reason !== REFUSAL_REASON) oracleStructural.push(`refusal-reason ${r.key}=${r.fields.reason}`)
			if (r.fields.requirement_after !== "required") oracleStructural.push(`refusal-requirement ${r.key}`)
		} else if (r.fields.reason !== "") {
			oracleStructural.push(`admitted-with-reason ${r.key}=${r.fields.reason}`)
		}
	}
	const oMap = new Map<string, Record<string, string>>()
	const pMap = new Map<string, Record<string, string>>()
	const duplicateKeys: string[] = []
	for (const r of o.rows) {
		if (oMap.has(r.key)) duplicateKeys.push(`oracle:${r.key}`)
		else oMap.set(r.key, r.fields)
	}
	for (const r of p.rows) {
		if (pMap.has(r.key)) duplicateKeys.push(`producer:${r.key}`)
		else pMap.set(r.key, r.fields)
	}
	const sortedDomain = [...domain].sort()
	const oracleMissing = sortedDomain.filter((k) => !oMap.has(k))
	const oracleExtra = [...oMap.keys()].filter((k) => !domain.has(k)).sort()
	const producerMissing = sortedDomain.filter((k) => !pMap.has(k))
	const producerExtra = [...pMap.keys()].filter((k) => !domain.has(k)).sort()
	const columns = ["route", "admission", "stage", "reason", "requirement_after"]
	const mismatches: Array<{ key: string; field: string; oracle: string; producer: string }> = []
	let comparedRows = 0
	for (const key of sortedDomain) {
		const or = oMap.get(key)
		const pr = pMap.get(key)
		if (!or || !pr) continue
		comparedRows += 1
		// C5-R2: NO WAIVER. Every key in the closed domain is compared on every
		// safety-relevant column for EXACT equality.
		for (const col of columns) {
			if (or[col] !== pr[col]) mismatches.push({ key, field: col, oracle: or[col], producer: pr[col] })
		}
	}
	const ok =
		mismatches.length === 0 &&
		oracleStructural.length === 0 &&
		producerStructural.length === 0 &&
		duplicateKeys.length === 0 &&
		oracleMissing.length === 0 &&
		oracleExtra.length === 0 &&
		producerMissing.length === 0 &&
		producerExtra.length === 0
	return {
		ok,
		domain: domain.size,
		reachable: reachable.size,
		comparedRows,
		mismatches,
		oracleStructural,
		producerStructural,
		oracleMissing,
		oracleExtra,
		producerMissing,
		producerExtra,
		duplicateKeys,
	}
}

function admEditLine(text: string, prefix: string, key: string, fn: (line: string) => string): string {
	return text
		.split("\n")
		.map((l) => (l.startsWith(`${prefix}${key}|`) ? fn(l) : l))
		.join("\n")
}

function runAdmissionControls(
	oracleText: string,
	producerText: string,
): Array<{ id: string; rejected: boolean; detail: string }> {
	const { reachable } = buildAdmissionDomain()
	const p = parseAdmissionStream(producerText, ADM_P_PREFIX, ADM_P_BEGIN, ADM_P_END, ADM_P_TOTAL)
	const reachKey = p.rows.map((r) => r.key).find((k) => reachable.has(k))
	const reachFields = reachKey ? p.rows.find((r) => r.key === reachKey)?.fields : undefined
	const out: Array<{ id: string; rejected: boolean; detail: string }> = []
	const ctl = (id: string, oracle: string, producer: string, detail: string) =>
		out.push({ id, rejected: !compareAdmission(oracle, producer).ok, detail })
	if (!reachKey || !reachFields) return out
	const reachLine = producerText.split("\n").find((l) => l.startsWith(`${ADM_P_PREFIX}${reachKey}|`)) ?? ""
	// ADM-C01 duplicate key
	ctl("ADM-C01-duplicate-key", oracleText, producerText.replace(reachLine, `${reachLine}\n${reachLine}`), `duplicate ${reachKey}`)
	// ADM-C02 missing key
	ctl(
		"ADM-C02-missing-key",
		oracleText,
		producerText
			.split("\n")
			.filter((l) => l !== reachLine)
			.join("\n"),
		`drop ${reachKey}`,
	)
	// ADM-C03 extra unknown key
	ctl(
		"ADM-C03-extra-key",
		oracleText,
		producerText.replace(
			ADM_P_END,
			`${ADM_P_PREFIX}occ=fresh;req=required;exec=true;ws=true;demo=true;local=true;extra=x|route=true|admission=admitted|stage=dispatched|reason=|requirement_after=required\n${ADM_P_END}`,
		),
		"undeclared key",
	)
	// ADM-C04 wrong occurrence (a reachable key reported with the other occurrence)
	ctl(
		"ADM-C04-wrong-occurrence",
		oracleText,
		producerText.replace(reachLine, reachLine.replace(/occ=(fresh|restore)/, "occ=RESTORED")),
		`occurrence swap on ${reachKey}`,
	)
	// ADM-C05 output mismatch (flip the admission decision)
	ctl(
		"ADM-C05-output-mismatch",
		oracleText,
		producerText.replace(
			reachLine,
			reachLine.replace(
				`admission=${reachFields.admission}`,
				`admission=${reachFields.admission === "admitted" ? "refused_fresh_unroutable" : "admitted"}`,
			),
		),
		`admission flip on ${reachKey}`,
	)
	// ADM-C06 wrong route fact
	ctl(
		"ADM-C06-wrong-route",
		oracleText,
		producerText.replace(
			reachLine,
			reachLine.replace(`route=${reachFields.route}`, `route=${reachFields.route === "true" ? "false" : "true"}`),
		),
		`route flip on ${reachKey}`,
	)
	// ADM-C07 row-count/total mismatch (the reported total no longer matches the
	// row count it summarises — derived from the stream, not a hard-coded count)
	ctl(
		"ADM-C07-total-mismatch",
		oracleText,
		producerText.replace(`${ADM_P_TOTAL}${p.rows.length}`, `${ADM_P_TOTAL}${p.rows.length - 1}`),
		`total changed from ${p.rows.length} to ${p.rows.length - 1}`,
	)
	// ADM-C08 wrong refusal reason (a refused row loses its exact typed reason)
	const refused = p.rows.find((r) => r.fields.admission === "refused_fresh_unroutable")
	if (refused) {
		ctl(
			"ADM-C08-wrong-refusal-reason",
			oracleText,
			admEditLine(producerText, ADM_P_PREFIX, refused.key, (l) => l.replace(`reason=${REFUSAL_REASON}`, "reason=")),
			`reason cleared on ${refused.key}`,
		)
	}
	// ADM-C09 tamper with a non-route column of a RESTORED row (the C3 waiver is
	// gone, so any column change must reject)
	const restoreRow = p.rows.find((r) => r.key.startsWith("occ=restore") && r.fields.requirement_after === "required")
	if (restoreRow) {
		ctl(
			"ADM-C09-restore-column-tamper",
			oracleText,
			admEditLine(producerText, ADM_P_PREFIX, restoreRow.key, (l) =>
				l.replace("requirement_after=required", "requirement_after=not_required"),
			),
			`requirement tamper on ${restoreRow.key}`,
		)
	}
	// ADM-C11..C22 — PER-KEY ADVERSE REJECTION OF THE TWELVE PRIOR MISMATCHES.
	//
	// The twelve C3 keys were `occ=restore;local=true` with `exec=false` or
	// `ws=false`. Each is now an ORDINARY member of the closed domain: flipping
	// its `route` column (either direction) MUST be rejected. A permissive branch
	// anywhere in the comparator would make one of these controls pass silently
	// as "rejected=false", which is exactly what this control set forbids.
	for (const [index, key] of PRIOR_MISMATCH_KEYS.entries()) {
		const fields = p.rows.find((r) => r.key === key)?.fields
		if (!fields) continue
		ctl(
			`ADM-C${String(11 + index)}-prior-mismatch-route-flip:${key}`,
			oracleText,
			admEditLine(producerText, ADM_P_PREFIX, key, (l) =>
				l.replace(`route=${fields.route}`, `route=${fields.route === "true" ? "false" : "true"}`),
			),
			`route flip on prior-mismatch key ${key}`,
		)
	}
	// ADM-C10 oracle-side tamper (a mismatching oracle stream is rejected too)
	ctl(
		"ADM-C10-oracle-tamper",
		admEditLine(oracleText, ADM_O_PREFIX, reachKey, (l) =>
			l.replace(`route=${reachFields.route}`, `route=${reachFields.route === "true" ? "false" : "true"}`),
		),
		producerText,
		`oracle route flip on ${reachKey}`,
	)
	return out
}

function main(): void {
	const oraclePath = optArg("oracle") ?? "tools/formal-verification/verification/twl-tl01.oracle-rows.txt"
	const producerPath = optArg("producer") ?? "tools/formal-verification/verification/twl-tl01.producer-rows.txt"
	const admissionProducerPath =
		optArg("admission-producer") ??
		"tools/formal-verification/verification/twl-tl01.admission-rows.txt"
	const receiptPath = optArg("receipt")

	const oracleText = readFileSync(oraclePath, "utf8")
	const producerText = readFileSync(producerPath, "utf8")

	const result = compare(oracleText, producerText)
	const controls = runControls(oracleText, producerText)
	const controlsRequired = 17
	const controlsRejected = controls.filter((c) => c.rejected).length
	const controlsOk = controls.length === controlsRequired && controlsRejected === controlsRequired

	// C2 admission-domain stream (collected independently by the real producer).
	const admissionProducerText = readFileSync(admissionProducerPath, "utf8")
	const admission = compareAdmission(oracleText, admissionProducerText)
	const admissionControls = runAdmissionControls(oracleText, admissionProducerText)
	// 10 incumbent admission controls (by fault meaning) + the 12 per-key adverse
	// rejections of the twelve prior C3 mismatches.
	const admissionControlsRequired = 22
	const admissionControlsRejected = admissionControls.filter((c) => c.rejected).length
	const admissionControlsOk =
		admissionControls.length === admissionControlsRequired &&
		admissionControlsRejected === admissionControlsRequired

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
		// C2 admission-domain correspondence (occurrence x requirement x 4 route facts)
		admissionPath: admissionProducerPath,
		admissionSha256: sha256(admissionProducerText),
		admissionDomain: admission.domain,
		admissionReachable: admission.reachable,
		// C5-R2: the twelve previously waived keys are now ordinary domain members.
		admissionDeclaredDivergent: 0,
		admissionPriorMismatchKeys: PRIOR_MISMATCH_KEYS.length,
		admissionComparedRows: admission.comparedRows,
		admissionMismatches: admission.mismatches,
		admissionOracleStructural: admission.oracleStructural,
		admissionProducerStructural: admission.producerStructural,
		admissionOracleMissing: admission.oracleMissing,
		admissionOracleExtra: admission.oracleExtra,
		admissionProducerMissing: admission.producerMissing,
		admissionProducerExtra: admission.producerExtra,
		admissionDuplicateKeys: admission.duplicateKeys,
		admissionOk: admission.ok,
		admissionControlsRequired,
		admissionControlsRejected,
		admissionControls,
		admissionControlsOk,
		error: result.error ?? null,
		ok: result.ok && controlsOk && admission.ok && admissionControlsOk,
	}

	if (receiptPath) {
		writeFileSync(receiptPath, `${JSON.stringify({ summary, controls, admissionControls }, null, 2)}\n`)
	}
	console.log(JSON.stringify(summary))
	if (!summary.ok) {
		process.exit(1)
	}
}

main()
